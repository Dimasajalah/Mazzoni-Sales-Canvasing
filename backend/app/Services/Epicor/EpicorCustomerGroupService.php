<?php
// backend/app/Services/Epicor/EpicorCustomerGroupService.php

namespace App\Services\Epicor;

use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Log;

/** Daftar Customer Group Epicor (Erp.BO.CustGrupSvc) untuk dropdown Customer Group di New Lead. */
class EpicorCustomerGroupService
{
    private const CACHE_KEY = 'epicor.customer_groups';
    private const CACHE_SECONDS = 60;

    public function __construct(private readonly EpicorClient $client) {}

    /** @return array<int, array{code: string, name: string, sales_cat: string}> */
    public function all(): array
    {
        $cached = Cache::get(self::CACHE_KEY);
        if (is_array($cached) && $cached !== []) {
            return $cached;
        }

        $r = $this->client->callService('Erp.BO.CustGrupSvc', 'GetList', ['whereClause' => '', 'pageSize' => 500, 'absolutePage' => 1]);
        $obj = (array) ($r['returnObj'] ?? []);
        $rows = $obj['CustGrupList'] ?? collect($obj)->first(fn($v) => is_array($v) && isset($v[0]) && is_array($v[0])) ?? [];

        $list = collect($rows)
            ->map(function ($x) {
                $code = (string) ($x['GroupCode'] ?? '');
                $desc = trim((string) ($x['GroupDesc'] ?? $x['Description'] ?? ''));

                return [
                    'code' => $code,
                    'name' => $desc !== '' ? $desc : $code,
                    'sales_cat' => (string) ($x['SalesCatID'] ?? ''),
                ];
            })
            ->filter(fn($g) => $g['code'] !== '')
            ->unique('name')
            ->sortBy('name', SORT_NATURAL | SORT_FLAG_CASE)
            ->values()
            ->all();

        if ($rows !== [] && $list === []) {
            Log::warning('Customer Group Epicor ada isinya tapi kolom GroupCode tidak ditemukan', ['kolom' => array_keys((array) ($rows[0] ?? []))]);
        }

        if ($list !== []) {
            Cache::put(self::CACHE_KEY, $list, self::CACHE_SECONDS);
        }

        return $list;
    }
}