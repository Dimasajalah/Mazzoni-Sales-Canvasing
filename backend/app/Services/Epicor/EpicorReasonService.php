<?php

namespace App\Services\Epicor;

use Illuminate\Support\Facades\Cache;

/** Reason Code task (Next/Win/Lose): dibaca dari Epicor (Erp.BO.ReasonSvc), bukan hardcode. */
class EpicorReasonService
{
    /** Conclusion -> ReasonType Epicor. Terbukti: T = Next (REVSMPL1-6, SMPLC, SMPLDEL, TERTARIK), W = Win, L = Lose. */
    private const TYPE = ['NEXT' => 'T', 'WIN' => 'W', 'LOSE' => 'L'];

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
            ->map(function ($r) {
                $code = (string) $r['ReasonCode'];
                $desc = trim((string) ($r['Description'] ?? ''));

                return [
                    'value' => $code,
                    'label' => $desc !== '' && strcasecmp($desc, $code) !== 0 ? $code . ' — ' . $desc : $code,
                ];
            })
            ->values()
            ->all();
    }

    /** Kode ada di master Reason Epicor untuk Conclusion itu? Dibaca dari cache 10 menit. */
    public function isValid(string $conclusion, string $code): bool
    {
        $codes = Cache::remember('epicor.reasons.' . $conclusion, 600, fn () => array_column($this->forConclusion($conclusion), 'value'));

        return in_array($code, $codes, true);
    }
}