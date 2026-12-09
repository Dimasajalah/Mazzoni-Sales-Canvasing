<?php
//backend/app/Services/CashAdvance/EpicorPettyCashDashboardSource.php
namespace App\Services\CashAdvance;

use App\Models\User;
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

    public function __construct(private readonly EpicorClient $client, private readonly CashAdvanceOwnership $ownership) {}

    /** Semua dokumen desk dari BMT_PettyCash_Docs, sudah disaring ke dokumen milik sales ini. */
    private function ownDocs(string $salesId, string $cashDeskId): array
    {
        return $this->ownership->filter(
            $this->client->getBaqWithParams('BMT_PettyCash_Docs', ['CashDeskID' => $cashDeskId]),
            $salesId,
            $cashDeskId,
        );
    }

    public function summary(string $salesId, string $month): ?array
    {
        $cashDeskId = $this->resolveCashDeskId($salesId);
        if ($cashDeskId === null) {
            return null; // E-01
        }

        $summaryRows = $this->client->getBaqWithParams('BMT_PettyCash_Summary', ['CashDeskID' => $cashDeskId]);
        if (! $summaryRows) {
            return ['cash_desk' => $cashDeskId, 'balance' => 0.0, 'total_issue' => 0.0, 'total_receipt' => 0.0, 'total_issue_all' => 0.0];
        }

        $rows = $this->ownDocs($salesId, $cashDeskId);
        $isDeskOwner = $this->ownership->isDeskOwner($salesId, $cashDeskId);

        // Saldo awal desk hanya milik pemilik desk; sales lain mulai dari 0 dan hanya menghitung dokumennya sendiri.
        $balance = $isDeskOwner ? (float) ($summaryRows[0]['PCashDesk_InitTotalBal'] ?? 0) : 0.0;
        $cashDeskName = $isDeskOwner
            ? ($summaryRows[0]['PCashDesk_BMT_WorkForceID_c'] ?? $cashDeskId) // FDD 4.4-B01: WorkforceID, bukan nama desk
            : (User::where('username', $salesId)->value('name') ?: $cashDeskId);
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

        $rows = $this->ownDocs($salesId, $cashDeskId);

        $totals = [];
        foreach ($rows as $r) {
            if (! $this->inMonth($r['PCashDoc_CreateDate'] ?? null, $month)) {
                continue;
            }
            if (($r['PCashDoc_Direction'] ?? 'CI') !== 'CI') {
                continue; // kategori hanya untuk Cash Issue
            }
            $op = (string) ($r['PCashDoc_OprTypeCode'] ?? '');
            if ($op === '') {
                continue;
            }
            $totals[$op]['doc_count'] = ($totals[$op]['doc_count'] ?? 0) + 1;
            $totals[$op]['total'] = ($totals[$op]['total'] ?? 0) + (float) ($r['PCashDoc_CashAmt'] ?? 0);
        }

        // Daftar kategori = Operation Type Cash Issue yang aktif di desk ini (dibaca dari Epicor), bukan daftar tetap.
        $types = $this->issueOperationTypes($cashDeskId);
        foreach (array_keys($totals) as $code) {
            $types[$code] ??= $code; // dokumen lama dari tipe yang kini dimatikan tetap tampil
        }

        $iconOverrides = (array) config('cash_advance.opr_type_icons', []);

        $issue = collect($types)->map(function ($description, $code) use ($totals, $iconOverrides) {
            $def = self::CATEGORY_DEFS[$code] ?? null; // CATEGORY_DEFS kini hanya tampilan khusus (nama/ikon/urutan)

            return [
                'operation_type' => (string) $code,
                'direction' => 'CI',
                'display_name' => $def['display_name'] ?? $this->prettyName((string) $description),
                'icon' => $def['icon'] ?? 'auto',
                'icon_name' => $iconOverrides[$code] ?? null,
                'sort_order' => $def['sort_order'] ?? 100,
                'doc_count' => $totals[$code]['doc_count'] ?? 0,
                'total' => $totals[$code]['total'] ?? 0,
            ];
        })->sortBy([['sort_order', 'asc'], ['display_name', 'asc']])->values()->all();
        
        return array_merge($issue, $this->receiptCategories($cashDeskId, $month, $iconOverrides, $rows));
    }

    
    private function receiptCategories(string $cashDeskId, string $month, array $iconOverrides, array $docs): array
    {
        $rows = array_filter($docs, fn($r) => ($r['PCashDoc_Direction'] ?? '') === 'CR' && $this->isPosted($r));

        $totals = [];
        foreach ($rows as $r) {
            if (! $this->inMonth($r['PCashDoc_CreateDate'] ?? null, $month)) {
                continue;
            }
            $op = (string) ($r['PCashDoc_OprTypeCode'] ?? '');
            if ($op === '') {
                continue;
            }
            $totals[$op]['doc_count'] = ($totals[$op]['doc_count'] ?? 0) + 1;
            $totals[$op]['total'] = ($totals[$op]['total'] ?? 0) + (float) ($r['PCashDoc_CashAmt'] ?? 0);
        }

        $types = $this->issueOperationTypes($cashDeskId, 'CR');
        foreach (array_keys($totals) as $code) {
            $types[$code] ??= $code;
        }

        return collect($types)->map(function ($description, $code) use ($totals, $iconOverrides) {
            return [
                'operation_type' => (string) $code,
                'direction' => 'CR',
                'display_name' => $this->prettyName((string) $description),
                'icon' => 'auto',
                'icon_name' => $iconOverrides[$code] ?? null,
                'sort_order' => 100,
                'doc_count' => $totals[$code]['doc_count'] ?? 0,
                'total' => $totals[$code]['total'] ?? 0,
            ];
        })->sortBy('display_name')->values()->all();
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
        if ($operationType) {
            $filter .= " and PCashDoc_OprTypeCode eq '" . str_replace("'", "''", $operationType) . "'";
        }

        $rows = $this->ownership->filter($this->client->getBaqWithParams('BMT_PettyCash_Docs', ['CashDeskID' => $cashDeskId], $filter), $salesId, $cashDeskId);

        return collect($rows)
            ->filter(fn($r) => $this->inMonth($r['PCashDoc_CreateDate'] ?? null, $month))
            ->map(fn($r) => [
                'creation_date' => substr((string) ($r['PCashDoc_CreateDate'] ?? ''), 0, 10),
                'cash_document' => 'CD-' . str_pad((string) ($r['PCashDoc_ReferenceNum'] ?? ''), 4, '0', STR_PAD_LEFT),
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
        $own = collect($this->ownership->filter($this->client->getBaqWithParams('BMT_PettyCash_Docs', ['CashDeskID' => $cashDeskId], "PCashDoc_Direction eq 'CI'"), $salesId, $cashDeskId))
            ->first(fn($r) => (int) ($r['PCashDoc_ReferenceNum'] ?? 0) === $ref);
        if (! $own) {
            return null;
        }

        $ds = $this->fetchDocument($cashDeskId, $ref);
        $p = $ds['PCashDoc'][0] ?? null;
        if (! is_array($p)) {
            return null;
        }

        $op = (string) ($p['OprTypeCode'] ?? '');
        $desc = $this->issueOperationTypes($cashDeskId)[$op] ?? $op;
        [$comment, $customer] = $this->splitComment((string) ($p['Comment'] ?? ''));

        return [
            'cash_document' => 'CD-' . str_pad((string) $ref, 4, '0', STR_PAD_LEFT),
            'legal_number' => ($p['LegalNumber'] ?? '') !== '' ? $p['LegalNumber'] : null,
            'creation_date' => substr((string) ($p['CreateDate'] ?? ''), 0, 10),
            'operation_type' => $op,
            'display_name' => self::CATEGORY_DEFS[$op]['display_name'] ?? $this->prettyName($desc),
            'icon' => self::CATEGORY_DEFS[$op]['icon'] ?? 'other',
            'amount' => (float) ($p['CashAmt'] ?? 0),
            'posted' => $this->isPosted(['PCashDoc_Posted' => $p['Posted'] ?? false]),
            'customer' => $customer,
            'comment' => $comment,
            'attachments' => collect($ds['PCashDocAttch'] ?? [])
                ->map(fn($a) => (string) ($a['FileName'] ?? ''))
                ->when(($p['BMT_ImageName_c'] ?? '') !== '', fn($c) => $c->prepend((string) $p['BMT_ImageName_c']))
                ->map(fn($f) => ['name' => basename(str_replace('\\', '/', $f))])
                ->filter(fn($a) => $a['name'] !== '')
                ->unique('name')
                ->values()
                ->all(),
        ];
    }

    /** Erp.BO.PCashEntrySvc/GetByID: baris PCashDoc + lampiran PCashDocAttch (terbukti lewat probe 30 Nov 2026). */
    private function fetchDocument(string $cashDeskId, int $ref): array
    {
        $c = (array) config('cash_advance.epicor');
        $url = rtrim((string) $c['base_url'], '/') . '/api/v2/odata/' . rawurlencode((string) $c['company']) . '/Erp.BO.PCashEntrySvc/GetByID';

        $response = \Illuminate\Support\Facades\Http::withBasicAuth((string) $c['username'], (string) $c['password'])
            ->withOptions(['verify' => filter_var($c['verify_ssl'] ?? true, FILTER_VALIDATE_BOOLEAN)])
            ->withHeaders(['x-api-key' => (string) $c['api_key']])
            ->acceptJson()
            ->timeout((int) ($c['timeout'] ?? 30))
            ->post($url, ['cashDeskID' => $cashDeskId, 'referenceNum' => $ref]);

        if ($response->failed()) {
            throw new \RuntimeException('Epicor menolak GetByID Cash Issue (HTTP ' . $response->status() . ')');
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

    
    /**
     * Operation Type Cash Issue yang aktif untuk desk ini, dari BAQ BMT_PettyCash_OprType (PCashDeskOpr + PCashOprType).
     * Tipe baru yang di-enable Finance di desk langsung ikut tampil, tanpa ubah kode.
     *
     * @return array<string,string> kode => deskripsi
     */
    private function issueOperationTypes(string $cashDeskId, string $direction = 'CI'): array
    {
        try {
            return \Illuminate\Support\Facades\Cache::remember(
                "ca_opr_types:{$cashDeskId}:{$direction}",
                (int) config('cash_advance.opr_type_cache_seconds', 60),
                function () use ($cashDeskId, $direction) {
                    $rows = $this->client->getBaqWithParams((string) config('cash_advance.dashboard_baq.opr_type'), ['CashDeskID' => $cashDeskId]);
                    $cols = (array) config('cash_advance.opr_type_columns');

                    $out = [];
                    foreach ($rows as $r) {
                        $code = (string) $this->pick($r, $cols['code']);
                        $enabled = $this->pick($r, $cols['enabled']);
                        $enabledOk = $enabled === null || (is_bool($enabled) ? $enabled : strtolower((string) $enabled) === 'true');
                        if ($code === '' || (string) $this->pick($r, $cols['direction']) !== $direction || ! $enabledOk) {
                            continue;
                        }
                        $out[$code] = (string) $this->pick($r, $cols['description']) ?: $code;
                    }

                    if ($rows && ! $out) {
                        \Illuminate\Support\Facades\Log::warning('BAQ Operation Type ada isinya tapi tidak ada kolom yang cocok', ['kolom_dari_epicor' => array_keys($rows[0])]);
                    }

                    return $out;
                }
            );
        } catch (\Throwable $e) {
            \Illuminate\Support\Facades\Log::warning('Daftar Operation Type dari Epicor gagal dimuat, pakai daftar bawaan', ['error' => $e->getMessage()]);

            return $direction === 'CI' ? collect(self::CATEGORY_DEFS)->map(fn($d) => $d['display_name'])->all() : [];
        }
    }

    private function pick(array $row, array $candidates): mixed
    {
        foreach ($candidates as $key) {
            if (array_key_exists($key, $row)) {
                return $row[$key];
            }
        }

        return null;
    }

    /** "Biaya Sewa Kendaraaan Sales" -> "Sewa Kendaraaan" (buang awalan "Biaya " dan akhiran " Sales"). */
    private function prettyName(string $raw): string
    {
        $name = trim((string) preg_replace(['/^\s*biaya\s+/i', '/\s+sales\s*$/i'], '', $raw));

        return $name === '' ? $raw : mb_convert_case($name, MB_CASE_TITLE);
    }
}