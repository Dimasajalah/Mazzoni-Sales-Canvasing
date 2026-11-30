<?php
// backend/app/Services/Epicor/EpicorSalesRepService.php

namespace App\Services\Epicor;

use Illuminate\Support\Facades\Cache;

/** Daftar SalesRep Epicor (Erp.BO.SalesRepSvc) untuk dropdown Primary Salesperson (FDD 4.5 B11 / 4.6 B01). */
class EpicorSalesRepService
{
    public function __construct(private readonly EpicorClient $client) {}

    /** @return array<int, array{code: string, name: string}> */
    public function all(): array
    {
        $list = Cache::get('epicor.salesreps');
        if (is_array($list) && $list !== []) {
            return $list;
        }

        $r = $this->client->callService('Erp.BO.SalesRepSvc', 'GetList', ['whereClause' => '', 'pageSize' => 500, 'absolutePage' => 1]);
        $list = collect($r['returnObj']['SalesRepList'] ?? [])
            ->map(fn($x) => ['code' => (string) $x['SalesRepCode'], 'name' => (string) ($x['Name'] ?? '')])
            ->sortBy('name', SORT_NATURAL | SORT_FLAG_CASE)
            ->values()
            ->all();

        if ($list !== []) {
            Cache::put('epicor.salesreps', $list, 86400);
        }

        return $list;
    }

    public function nameOf(string $code): ?string
    {
        foreach ($this->all() as $r) {
            if ($r['code'] === $code) {
                return $r['name'];
            }
        }

        return null;
    }

    /** Cocokkan nama user aplikasi ke SalesRep Epicor (nama sama persis, tanpa membedakan huruf besar kecil). */
    public function codeForName(?string $name): ?string
    {
        $n = mb_strtolower(trim((string) $name));
        if ($n === '') {
            return null;
        }
        foreach ($this->all() as $r) {
            if (mb_strtolower(trim($r['name'])) === $n) {
                return $r['code'];
            }
        }

        return null;
    }
}