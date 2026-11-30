<?php
// backend/app/Services/Epicor/EpicorPartService.php

namespace App\Services\Epicor;

/** Part dari master Epicor (FDD 4.10 B06/B07/B09): hanya Part aktif, boleh disaring Product Group (ProdCode). */
class EpicorPartService
{
    private const SVC = 'Erp.BO.PartSvc';

    public function __construct(private readonly EpicorClient $client) {}

    public function search(?string $prodCode = null, int $limit = 50): array
    {
        $where = 'InActive = false';
        if (filled($prodCode)) {
            $where .= " AND ProdCode = '" . $this->esc($prodCode) . "'";
        }

        return $this->rows($this->client->callService(self::SVC, 'GetList', [
            'whereClause' => $where, 'pageSize' => $limit, 'absolutePage' => 1,
        ]));
    }

    public function find(string $partNum): ?array
    {
        $partNum = trim($partNum);
        if ($partNum === '') {
            return null;
        }

        $r = $this->client->callService(self::SVC, 'GetList', [
            'whereClause' => "InActive = false AND PartNum = '" . $this->esc($partNum) . "'",
            'pageSize' => 1, 'absolutePage' => 1,
        ]);

        return $this->rows($r)[0] ?? null;
    }

    private function rows(array $r): array
    {
        return array_map(fn($x) => [
            'part_num' => (string) $x['PartNum'],
            'description' => (string) ($x['PartDescription'] ?? ''),
            'product_group' => (string) ($x['ProdCode'] ?? ''),
            'uom' => (string) ($x['IUM'] ?? ''),
            'type_code' => (string) ($x['TypeCode'] ?? ''),
        ], $r['returnObj']['PartList'] ?? []);
    }

    private function esc(string $v): string
    {
        return str_replace("'", "''", trim($v));
    }
}