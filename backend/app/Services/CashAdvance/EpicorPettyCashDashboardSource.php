<?php
//backend/app/Services/CashAdvance/EpicorPettyCashDashboardSource.php
namespace App\Services\CashAdvance;

use App\Services\Epicor\EpicorClient;

/**
 * BAQ BMT_PettyCash_Summary / _Category / _Docs (FDD Cash Advance 2.4), dikonfirmasi lewat tes
 * manual 29-30 Okt 2026. Versi ini SEBELUM logika Posted/Direction FDD revisi 1-5 diterapkan --
 * balik ke sini atas permintaan user 2026-11-03 karena tampilan di app dianggap tidak sesuai.
 * Semua Cash Issue (Posted maupun belum) dihitung sama rata, tidak ada pemisahan.
 */
class EpicorPettyCashDashboardSource implements PettyCashDashboardSource
{
    /** @var array<string, array{display_name:string, icon:string, sort_order:int}> keyed PCashDoc_OprTypeCode */
    private const CATEGORY_DEFS = [
        'BIAYA INAP' => ['display_name' => 'Hotel', 'icon' => 'hotel', 'sort_order' => 1],
        'BIAYA BBM' => ['display_name' => 'Bensin', 'icon' => 'fuel', 'sort_order' => 2],
        'BIAYA MAKAN' => ['display_name' => 'Makan & Minum', 'icon' => 'food', 'sort_order' => 3],
        'BIAYA TOL' => ['display_name' => 'Tol', 'icon' => 'toll', 'sort_order' => 4],
        'BIAYA PARKIR' => ['display_name' => 'Parkir', 'icon' => 'parking', 'sort_order' => 5],
        'BIAYA LAIN' => ['display_name' => 'Lain-lain', 'icon' => 'other', 'sort_order' => 6],
    ];

    public function __construct(private readonly EpicorClient $client)
    {
    }

    public function summary(string $salesId, string $month): ?array
    {
        $cashDeskId = $this->resolveCashDeskId($salesId);
        if ($cashDeskId === null) {
            return null; // E-01
        }

        $rows = $this->client->getBaqWithParams('BMT_PettyCash_Summary', ['CashDeskID' => $cashDeskId]);
        if (! $rows) {
            return ['cash_desk' => $cashDeskId, 'balance' => 0.0, 'total_issue' => 0.0, 'total_receipt' => 0.0, 'total_issue_all' => 0.0];
        }

        $balance = (float) ($rows[0]['PCashDesk_InitTotalBal'] ?? 0);
        $cashDeskName = $rows[0]['PCashDesk_BMT_WorkForceID_c'] ?? $cashDeskId; // FDD 4.4-B01: WorkforceID, bukan nama desk
        $totalIssuePosted = 0.0;   // B03
        $totalReceiptPosted = 0.0; // B04
        $totalIssueAll = 0.0;      // B10

        foreach ($rows as $r) {
            $amt = (float) ($r['PCashDoc_CashAmt'] ?? 0);
            $dir = $r['PCashDoc_Direction'] ?? '';
            $posted = $this->isPosted($r);

            // Saldo (B02): seluruh riwayat, hanya dokumen Posted.
            if ($posted) {
                $balance += $dir === 'CR' ? $amt : -$amt;
            }

            if (! $this->inMonth($r['PCashDoc_CreateDate'] ?? null, $month)) {
                continue;
            }

            if ($dir === 'CI') {
                $totalIssueAll += $amt;        // B10: semua Cash Issue bulan ini
                if ($posted) {
                    $totalIssuePosted += $amt; // B03: hanya yang Posted
                }
            } elseif ($dir === 'CR' && $posted) {
                $totalReceiptPosted += $amt;   // B04: hanya Cash Receipt Posted
            }
        }

        return [
            'cash_desk' => $cashDeskName,
            'cash_desk_name' => $cashDeskName,
            'balance' => round($balance, 2),
            'total_issue' => round($totalIssuePosted, 2),
            'total_receipt' => round($totalReceiptPosted, 2),
            'total_issue_all' => round($totalIssueAll, 2),
        ];
    }

    private function isPosted(array $r): bool
    {
        $v = $r['PCashDoc_Posted'] ?? false;

        return is_bool($v) ? $v : strtolower((string) $v) === 'true';
    }

    public function categories(string $salesId, string $month): array
    {
        $cashDeskId = $this->resolveCashDeskId($salesId);
        if ($cashDeskId === null) {
            return [];
        }

        $rows = $this->client->getBaqWithParams('BMT_PettyCash_Category', ['CashDeskID' => $cashDeskId]);

        $totals = [];
        foreach ($rows as $r) {
            if (! $this->inMonth($r['PCashDoc_CreateDate'] ?? null, $month)) {
                continue;
            }
            $op = (string) ($r['PCashDoc_OprTypeCode'] ?? '');
            if ($op === '') {
                continue;
            }
            // FDD 4.4-B07 / 4.6-B02: Operation Type di luar UD01 masuk ke baris Lain-lain, bukan baris baru.
            $bucket = isset(self::CATEGORY_DEFS[$op]) ? $op : 'BIAYA LAIN';
            $totals[$bucket]['doc_count'] = ($totals[$bucket]['doc_count'] ?? 0) + 1;
            $totals[$bucket]['total'] = ($totals[$bucket]['total'] ?? 0) + (float) ($r['PCashDoc_CashAmt'] ?? 0);
        }

        return collect(self::CATEGORY_DEFS)->map(fn ($def, $op) => [
            'operation_type' => $op,
            'display_name' => $def['display_name'],
            'icon' => $def['icon'],
            'sort_order' => $def['sort_order'],
            'doc_count' => $totals[$op]['doc_count'] ?? 0,
            'total' => $totals[$op]['total'] ?? 0,
        ])->sortBy('sort_order')->values()->all();
    }

    public function documents(string $salesId, string $month, string $direction, ?string $operationType = null): array
    {
        $cashDeskId = $this->resolveCashDeskId($salesId);
        if ($cashDeskId === null) {
            return [];
        }

        $dir = $direction === 'receipt' ? 'CR' : 'CI';
        $filter = "PCashDoc_Direction eq '{$dir}'";
        if ($direction === 'receipt') {
            $filter .= ' and PCashDoc_Posted eq true'; // FDD 4.5-B07: Cash Receipt wajib Posted
        }
        if ($operationType === 'BIAYA LAIN') {
            // FDD 4.6-B02: Lain-lain = kode BIAYA LAIN + semua Operation Type di luar UD01
            $otherKnown = array_diff(array_keys(self::CATEGORY_DEFS), ['BIAYA LAIN']);
            $notIn = collect($otherKnown)
                ->map(fn ($op) => "PCashDoc_OprTypeCode ne '".str_replace("'", "''", $op)."'")
                ->implode(' and ');
            $filter .= " and ({$notIn})";
        } elseif ($operationType) {
            $filter .= " and PCashDoc_OprTypeCode eq '".str_replace("'", "''", $operationType)."'";
        }

        $rows = $this->client->getBaqWithParams('BMT_PettyCash_Docs', ['CashDeskID' => $cashDeskId], $filter);

        return collect($rows)
            ->filter(fn ($r) => $this->inMonth($r['PCashDoc_CreateDate'] ?? null, $month))
            ->map(fn ($r) => [
                'creation_date' => substr((string) ($r['PCashDoc_CreateDate'] ?? ''), 0, 10),
                'cash_document' => 'CD-'.str_pad((string) ($r['PCashDoc_ReferenceNum'] ?? ''), 4, '0', STR_PAD_LEFT),
                'legal_number' => ($r['PCashDoc_LegalNumber'] ?? '') !== '' ? $r['PCashDoc_LegalNumber'] : null,
                'amount' => (float) ($r['PCashDoc_CashAmt'] ?? 0),
                'posted' => $this->isPosted($r), // FDD 4.6-B04
            ])
            ->sortByDesc('creation_date')
            ->values()
            ->all();
            }

            public function document(string $salesId, string $cashDocument): ?array
            {
                $cashDeskId = $this->resolveCashDeskId($salesId);
                if ($cashDeskId === null || ! preg_match('/^CD-(\d+)$/', $cashDocument, $m)) {
                    return null;
                }
                $ref = (int) $m[1];
        
                // Kepemilikan: dokumen harus ada di daftar Cash Issue milik desk user ini.
                $own = collect($this->client->getBaqWithParams('BMT_PettyCash_Docs', ['CashDeskID' => $cashDeskId], "PCashDoc_Direction eq 'CI'"))
                    ->first(fn ($r) => (int) ($r['PCashDoc_ReferenceNum'] ?? 0) === $ref);
                if (! $own) {
                    return null;
                }
        
                $ds = $this->fetchDocument($cashDeskId, $ref);
                $p = $ds['PCashDoc'][0] ?? null;
                if (! is_array($p)) {
                    return null;
                }
        
                $code = (string) ($p['OprTypeCode'] ?? '');
                $op = isset(self::CATEGORY_DEFS[$code]) ? $code : 'BIAYA LAIN'; // sama dengan aturan kategori Lain-lain
                [$comment, $customer] = $this->splitComment((string) ($p['Comment'] ?? ''));
        
                return [
                    'cash_document' => 'CD-'.str_pad((string) $ref, 4, '0', STR_PAD_LEFT),
                    'legal_number' => ($p['LegalNumber'] ?? '') !== '' ? $p['LegalNumber'] : null,
                    'creation_date' => substr((string) ($p['CreateDate'] ?? ''), 0, 10),
                    'operation_type' => $op,
                    'display_name' => self::CATEGORY_DEFS[$op]['display_name'],
                    'icon' => self::CATEGORY_DEFS[$op]['icon'],
                    'amount' => (float) ($p['CashAmt'] ?? 0),
                    'posted' => $this->isPosted(['PCashDoc_Posted' => $p['Posted'] ?? false]),
                    'customer' => $customer,
                    'comment' => $comment,
                    'attachments' => collect($ds['PCashDocAttch'] ?? [])
                        ->map(fn ($a) => ['name' => basename(str_replace('\\', '/', (string) ($a['FileName'] ?? '')))])
                        ->values()
                        ->all(),
                ];
            }
        
            /** Erp.BO.PCashEntrySvc/GetByID: baris PCashDoc + lampiran PCashDocAttch (terbukti lewat probe 30 Nov 2026). */
            private function fetchDocument(string $cashDeskId, int $ref): array
            {
                $c = (array) config('cash_advance.epicor');
                $url = rtrim((string) $c['base_url'], '/').'/api/v2/odata/'.rawurlencode((string) $c['company']).'/Erp.BO.PCashEntrySvc/GetByID';
        
                $response = \Illuminate\Support\Facades\Http::withBasicAuth((string) $c['username'], (string) $c['password'])
                    ->withOptions(['verify' => filter_var($c['verify_ssl'] ?? true, FILTER_VALIDATE_BOOLEAN)])
                    ->withHeaders(['x-api-key' => (string) $c['api_key']])
                    ->acceptJson()
                    ->timeout((int) ($c['timeout'] ?? 30))
                    ->post($url, ['cashDeskID' => $cashDeskId, 'referenceNum' => $ref]);
        
                if ($response->failed()) {
                    throw new \RuntimeException('Epicor menolak GetByID Cash Issue (HTTP '.$response->status().')');
                }
        
                return (array) $response->json('returnObj', []);
            }
        
            /** Pisahkan baris "Customer: <id> - <nama>" yang ditambahkan EpicorPettyCashIssueWriter::buildComment. */
            private function splitComment(string $raw): array
            {
                if (! preg_match('/^(.*?)\R?Customer:\s*(.+)$/s', $raw, $m)) {
                    return [trim($raw), null];
                }
                $ref = trim($m[2]);
                $customer = preg_match('/^(\d+)\s*-\s*(.+)$/', $ref, $p)
                    ? ['id' => (int) $p[1], 'name' => trim($p[2])]
                    : ['id' => null, 'name' => $ref];
        
                return [trim($m[1]), $customer];
            }
        
            private function inMonth(?string $isoDate, string $month): bool
    {
        return $isoDate !== null && str_starts_with($isoDate, $month);
    }

    private function resolveCashDeskId(string $salesId): ?string
    {
        return \App\Models\SalesCashDeskMap::where('sales_username', $salesId)->where('active', true)->value('cash_desk_id');
    }
}