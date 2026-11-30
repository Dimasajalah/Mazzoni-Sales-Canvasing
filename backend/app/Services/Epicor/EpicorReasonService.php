<?php

namespace App\Services\Epicor;

/** Reason Code Win/Lose untuk Task Quote Result (FDD 4.9 B03): dibaca dari Epicor, bukan hardcode. */
class EpicorReasonService
{
    /** Conclusion -> ReasonType Epicor. Dugaan: W = Win, L = Lose (dibuktikan saat Save Win/Lose). */
    private const TYPE = ['WIN' => 'W', 'LOSE' => 'L'];

    public function __construct(private readonly EpicorClient $client) {}

    /** @return list<array{value:string,label:string}> */
    public function forConclusion(string $conclusion): array
    {
        $type = self::TYPE[$conclusion] ?? null;
        if ($type === null) {
            return [];
        }

        $rows = $this->client->callService('Erp.BO.ReasonSvc', 'GetList', [
            'whereClause' => "ReasonType = '" . $type . "'",
            'pageSize' => 200,
            'absolutePage' => 1,
        ])['returnObj']['ReasonList'] ?? [];

        return collect($rows)
            ->map(fn ($r) => [
                'value' => (string) $r['ReasonCode'],
                'label' => filled($r['Description'] ?? null) ? (string) $r['Description'] : (string) $r['ReasonCode'],
            ])
            ->values()
            ->all();
    }
}