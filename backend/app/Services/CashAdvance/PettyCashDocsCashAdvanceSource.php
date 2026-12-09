<?php
//backend/app/Services/CashAdvance/PettyCashDocsCashAdvanceSource.php
namespace App\Services\CashAdvance;

use App\Models\Payment;
use App\Models\SalesCashDeskMap;
use App\Services\Epicor\EpicorClient;

/**
 * Sumber notifikasi "terima transfer kas" yang reuse BAQ BMT_PettyCash_Docs (sudah terbukti jalan
 * lewat EpicorPettyCashDashboardSource) -- pengganti BAQ MZN_CashAdvanceIssued yang ternyata belum
 * ada di Epicor (404 saat dicoba 2026-11-03). Loop ke semua desk aktif di SalesCashDeskMap, ambil
 * baris arah CR (uang masuk) per desk. "recipient" diisi dari sales_username yang sudah kita tau
 * pasti (bukan ditebak dari nama kolom Epicor seperti versi lama) -- lebih akurat, dan tidak perlu
 * BAQ/UD field tambahan di Epicor.
 */
class PettyCashDocsCashAdvanceSource implements CashAdvanceSource
{
    public function __construct(private readonly EpicorClient $client)
    {
    }

    public function fetch(): array
    {
        $byDesk = SalesCashDeskMap::where('active', true)->get(['sales_username', 'cash_desk_id'])->groupBy('cash_desk_id');

        $rows = [];
        foreach ($byDesk as $deskId => $deskMaps) {
            $deskId = (string) $deskId;
            $docs = $this->client->getBaqWithParams(
                'BMT_PettyCash_Docs',
                ['CashDeskID' => $deskId],
                "PCashDoc_Direction eq 'CR' and PCashDoc_Posted eq true", // FDD 4.3-B01: hanya Posted true yang bikin notifikasi
            );

            // Desk bersama (dipakai banyak akun): penerima = sales yang menginput pembayaran customer itu;
            // dokumen tanpa pemilik jatuh ke pemilik desk. Desk satu akun: penerima = akun itu.
            $shared = $deskMaps->count() > 1;
            $payers = $shared ? $this->paymentOwners($deskId) : [];
            $fallback = (string) (config('cash_advance.desk_owners')[$deskId] ?? $deskMaps->first()->sales_username);

            foreach ($docs as $r) {
                $refNum = $r['PCashDoc_ReferenceNum'] ?? null;
                $createDate = (string) ($r['PCashDoc_CreateDate'] ?? '');

                $rows[] = [
                    'doc_key' => $deskId.'-'.$refNum,
                    'cash_desk_id' => $deskId,
                    'cash_desk_to' => null,
                    'cash_desk_to_name' => null,
                    'reference_num' => is_numeric($refNum) ? (int) $refNum : null,
                    'legal_number' => ($r['PCashDoc_LegalNumber'] ?? '') !== '' ? $r['PCashDoc_LegalNumber'] : null,
                    'apply_date' => $createDate !== '' ? substr($createDate, 0, 10) : null,
                    'amount' => (float) ($r['PCashDoc_CashAmt'] ?? 0),
                    'currency' => 'IDR',
                    'recipient' => $shared ? ($payers[(int) $refNum] ?? $fallback) : (string) $deskMaps->first()->sales_username,
                ];
            }
        }

        return $rows;
    }

    /** @return array<int,string> ReferenceNum Cash Receipt => username sales yang menginput pembayarannya */
    private function paymentOwners(string $deskId): array
    {
        return Payment::where('epicor_cash_desk_id', $deskId)
            ->whereNotNull('epicor_reference_num')
            ->with('salesperson:id,username')
            ->get()
            ->filter(fn ($p) => $p->salesperson?->username)
            ->mapWithKeys(fn ($p) => [(int) $p->epicor_reference_num => (string) $p->salesperson->username])
            ->all();
    }
}