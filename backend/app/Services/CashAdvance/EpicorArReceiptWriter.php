<?php
// backend/app/Services/CashAdvance/EpicorArReceiptWriter.php
namespace App\Services\CashAdvance;

use App\Models\SalesCashDeskMap;
use App\Services\Epicor\EpicorClient;

/**
 * Kirim pembayaran AR dari app ke Epicor sebagai Cash Receipt lewat Petty Cash desk sales.
 * Alur TERBUKTI lewat tes manual 1 Des 2026 (dokumen Rizki/22 dan Rizki/23):
 *   PCashEntrySvc: GetNewPCashDocByType(CR-DOC) -> OnChangePCashDocOprType -> OnChangePCashDocCustID
 *                  -> PreUpdate -> Update -> CreateLine(ARInvoiceReceipt)
 *   CashRecSvc:    GetByID -> GetNewCashDtl -> GetDtlInvoiceInfo -> GetDtlTranAmtInfo -> LeaveCashHead -> UpdateMaster
 * Group (PCn) dan HeadNum dibuat Epicor sendiri oleh CreateLine; nominal header dan Linked Documents terhitung otomatis.
 * Dokumen dibiarkan UNPOSTED -- finance yang memposting di Epicor.
 */
class EpicorArReceiptWriter
{
    private const PE = 'Erp.BO.PCashEntrySvc';
    private const CR = 'Erp.BO.CashRecSvc';

    public function __construct(private readonly EpicorClient $epicor)
    {
    }

    /**
     * @return array{desk_id:string, reference_num:int, cash_document:string, group_id:string, head_num:int}
     * @throws CashDeskNotConfiguredException  sales belum dipetakan ke Cash Desk
     * @throws ArReceiptSyncException          gagal di tengah rantai (membawa desk/ref kalau dokumen sudah terbentuk)
     */
    public function send(
        string $salesUsername,
        string $custId,
        int $invoiceNum,
        float $amount,
        ?string $comment = null,
        ?string $resumeDesk = null,
        ?int $resumeRef = null,
    ): array {
        $map = SalesCashDeskMap::where('sales_username', $salesUsername)->where('active', true)->first();
        if (! $map || ! $map->cash_desk_id) {
            throw new CashDeskNotConfiguredException();
        }

        $desk = (string) $map->cash_desk_id;
        $client = $this->clientFor($map);
        // Lanjutkan dokumen yang sudah ada hanya kalau desk-nya masih sama.
        $ref = ($resumeRef && $resumeDesk === $desk) ? $resumeRef : null;

        try {
            if ($ref === null) {
                $ref = $this->createDocument($client, $desk, $custId, $comment);
            }

            $head = $this->findHead($client, $desk, $ref);
            if (! $head) {
                $client->callService(self::PE, 'CreateLine', [
                    'ipCashDeskID' => $desk,
                    'ipReferenceNum' => $ref,
                    'ipLineType' => 'ARInvoiceReceipt',
                ]);
                $head = $this->findHead($client, $desk, $ref);
                if (! $head) {
                    throw new \RuntimeException('Cash Receipt tidak ditemukan di Epicor setelah CreateLine.');
                }
            }
            $group = (string) $head['GroupID'];
            $headNum = (int) $head['HeadNum'];

            $r = $client->callService(self::CR, 'GetByID', ['groupID' => $group, 'headNum' => $headNum]);
            $ds = $r['returnObj'] ?? null;
            if (! is_array($ds)) {
                throw new \RuntimeException('Respons CashRecSvc/GetByID tidak berisi data.');
            }

            // Kalau baris invoice sudah ada (retry setelah gagal di langkah verifikasi), jangan ditambah dobel.
            if (count($ds['CashDtl'] ?? []) === 0) {
                $ds = $this->step($client, 'GetNewCashDtl', ['ds' => $ds, 'groupID' => $group, 'headNum' => $headNum, 'invoiceNum' => $invoiceNum]);
                $ds = $this->step($client, 'GetDtlInvoiceInfo', ['invoiceNum' => $invoiceNum, 'ds' => $ds]);
                $ds = $this->step($client, 'GetDtlTranAmtInfo', ['docTranAmt' => $amount, 'docWriteOffAmount' => 0, 'ds' => $ds]);
                $ds = $this->step($client, 'LeaveCashHead', ['groupID' => $group, 'headNum' => $headNum, 'onAccount' => false, 'ds' => $ds]);
                $client->callService(self::CR, 'UpdateMaster', [
                    'ds' => $ds,
                    'ipGroupID' => $group,
                    'ipTableName' => 'CashDtl',
                    'updGroupTotals' => true,
                    'ipIgnoreValidation' => 0,
                ]);
            }

            // Verifikasi: nominal dokumen Petty Cash harus sama dengan yang dikirim.
            $d = $client->callService(self::PE, 'GetByID', ['cashDeskID' => $desk, 'referenceNum' => $ref]);
            $doc = $d['returnObj']['PCashDoc'][0] ?? [];
            if (abs((float) ($doc['CashAmt'] ?? 0) - $amount) > 0.01) {
                throw new \RuntimeException('Nominal dokumen Epicor (' . ($doc['CashAmt'] ?? '?') . ') tidak sama dengan pembayaran (' . $amount . ').');
            }

            return [
                'desk_id' => $desk,
                'reference_num' => $ref,
                'cash_document' => 'CD-' . str_pad((string) $ref, 4, '0', STR_PAD_LEFT),
                'group_id' => $group,
                'head_num' => $headNum,
            ];
        } catch (\Throwable $e) {
            throw new ArReceiptSyncException($e->getMessage(), $desk, $ref, $e);
        }
    }

    /** Langkah 1-5: dokumen Petty Cash Cash Receipt (Receipt Cust) untuk customer. Ulangi dengan nomor baru kalau ReferenceNum keburu terpakai (sama seperti Cash Issue). */
    private function createDocument(EpicorClient $client, string $desk, string $custId, ?string $comment): int
    {
        $max = 3;
        for ($attempt = 1; $attempt <= $max; $attempt++) {
            try {
                $r = $client->callService(self::PE, 'GetNewPCashDocByType', [
                    'inCashDeskID' => $desk,
                    'inNewType' => 'CR-DOC',
                    'ds' => $this->emptyDs(),
                ]);
                $ds = $r['parameters']['ds'] ?? null;
                if (! is_array($ds) || empty($ds['PCashDoc'][0])) {
                    throw new \RuntimeException('Respons GetNewPCashDocByType tidak berisi baris PCashDoc.');
                }

                $ds = $this->step($client, 'OnChangePCashDocOprType', ['ipOprTypeCode' => (string) config('cash_advance.ar_receipt.operation_type', 'Receipt Cust'), 'ds' => $ds], self::PE);
                $ds = $this->step($client, 'OnChangePCashDocCustID', ['ipCustomerID' => $custId, 'ds' => $ds], self::PE);

                if ($comment) {
                    $ds['PCashDoc'][0]['Comment'] = $comment;
                }

                $ds = $this->step($client, 'PreUpdate', ['ds' => $ds], self::PE);
                $u = $client->callService(self::PE, 'Update', ['ds' => $ds]);

                $saved = $u['parameters']['ds']['PCashDoc'][0] ?? null;
                if (! is_array($saved) || empty($saved['ReferenceNum'])) {
                    throw new \RuntimeException('Respons Update tidak berisi baris PCashDoc.');
                }

                return (int) $saved['ReferenceNum'];
            } catch (\RuntimeException $e) {
                $dup = str_contains($e->getMessage(), 'DuplicateRecordException') || str_contains($e->getMessage(), 'duplicate entry');
                if (! $dup || $attempt === $max) {
                    throw $e;
                }
            }
        }

        throw new \RuntimeException('Gagal membuat dokumen Cash Receipt.'); // tidak tercapai
    }

    /** Receipt (CashHead) yang terkait dokumen Petty Cash desk/ref, kalau sudah ada. */
    private function findHead(EpicorClient $client, string $desk, int $ref): ?array
    {
        $r = $client->callService(self::CR, 'GetList', [
            'whereClause' => "PCashDeskID = '" . str_replace("'", "''", $desk) . "' and PCashRefNum = " . $ref,
            'pageSize' => 5,
            'absolutePage' => 1,
        ]);

        return $r['returnObj']['CashHeadList'][0] ?? null;
    }

    /** Panggil satu method dan kembalikan dataset hasilnya (parameters.ds). */
    private function step(EpicorClient $client, string $method, array $body, string $service = self::CR): array
    {
        $r = $client->callService($service, $method, $body);
        $ds = $r['parameters']['ds'] ?? null;
        if (! is_array($ds)) {
            throw new \RuntimeException("Respons {$service}/{$method} tidak berisi dataset.");
        }

        return $ds;
    }

    /** Pakai login Epicor sales sendiri hanya kalau diaktifkan; default akun servis .env (hak akses CashRec belum tentu dimiliki user sales). */
    private function clientFor(SalesCashDeskMap $map): EpicorClient
    {
        if (config('cash_advance.ar_receipt.use_sales_credentials') && $map->epicor_username && $map->epicor_password) {
            return $this->epicor->withCredentials($map->epicor_username, $map->epicor_password);
        }

        return $this->epicor;
    }

    private function emptyDs(): array
    {
        return [
            'BankTran' => [], 'BankTranTaxDtl' => [], 'BankTranTGLC' => [], 'LegalNumGenOpts' => [],
            'PCashDoc' => [], 'PCashDocAttch' => [], 'PCashDocLinked' => [], 'PCashDocTGLC' => [],
        ];
    }
}