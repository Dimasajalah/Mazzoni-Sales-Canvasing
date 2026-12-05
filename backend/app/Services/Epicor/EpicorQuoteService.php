<?php
// backend/app/Services/Epicor/EpicorQuoteService.php

namespace App\Services\Epicor;

use RuntimeException;

/**
 * Membuat Quote Header di Epicor untuk Create Opportunity (FDD 2.4 dan 3.3).
 * Urutan sudah dibuktikan lewat epicor:test-create-quote (Quote 10026, stage LEAD, task aktif JB2B).
 */
class EpicorQuoteService
{
    /** Marketing Event wajib valid saat Update; 1 = Mandalika pada Campaign DEFAULT (acuan Quote 10021 dan 10022). */
    public const DEFAULT_EVENT_SEQ = 1;

    /** Pemetaan Task Set lokal -> TaskSetID Epicor. Yang tidak terdaftar dikerjakan lokal. */
    private const TASK_SET_MAP = [
        'B2B' => 'B2B F',
        'B2C' => 'B2C',
    ];

    public function epicorTaskSetFor(?string $localCode): ?string
    {
        return self::TASK_SET_MAP[$localCode] ?? null;
    }

    public function __construct(private readonly EpicorClient $client)
    {
    }

    /**
     * @param  string  $custId      Customer.CustID di Epicor (mis. Cust-3729)
     * @param  string  $taskSetId   TaskSetID Epicor (mis. "B2B F")
     * @return array{quote_num:int, current_stage:?string, active_task_id:?string, task_set_id:?string}
     */
    public function createLeadQuote(string $custId, string $taskSetId, int $eventSeq = self::DEFAULT_EVENT_SEQ): array
    {
        $new = $this->client->callService('Erp.BO.QuoteSvc', 'GetNewQuoteHed', ['ds' => []]);
        $ds = $new['parameters']['ds'] ?? null;

        if (! is_array($ds) || empty($ds['QuoteHed'][0])) {
            throw new RuntimeException('Epicor GetNewQuoteHed tidak mengembalikan baris QuoteHed.');
        }

        // Customer dipilih lewat ID; Epicor lalu mengisi CustNum, nama, Terms, Bill To, dsb.
        $ds['QuoteHed'][0]['CustomerCustID'] = $custId;
        $changed = $this->client->callService('Erp.BO.QuoteSvc', 'QuoteHedCustomerCustIDAfterChange', ['ds' => $ds]);
        $ds = $changed['parameters']['ds'] ?? $ds;

        $changed = $this->client->callService('Erp.BO.QuoteSvc', 'OnChangeMktgCamp', [
            'mktgCampID' => $ds['QuoteHed'][0]['MktgCampaignID'] ?? 'DEFAULT',
            'ds' => $ds,
        ]);
        $ds = $changed['parameters']['ds'] ?? $ds;

        $ds['QuoteHed'][0]['MktgEvntSeq'] = $eventSeq;
        $ds['QuoteHed'][0]['TaskSetID'] = $taskSetId;
        $ds['QuoteHed'][0]['RowMod'] = 'A';

        $saved = $this->client->callService('Erp.BO.QuoteSvc', 'Update', ['ds' => $ds]);
        $head = $saved['parameters']['ds']['QuoteHed'][0] ?? [];
        $quoteNum = (int) ($head['QuoteNum'] ?? 0);

        if ($quoteNum <= 0) {
            throw new RuntimeException('Epicor tidak mengembalikan QuoteNum setelah Update.');
        }

        return [
            'quote_num' => $quoteNum,
            'current_stage' => $head['CurrentStage'] ?? null,
            'active_task_id' => $head['ActiveTaskID'] ?? null,
            'task_set_id' => $head['TaskSetID'] ?? null,
        ];
    }
}