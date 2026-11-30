<?php
namespace App\Services\CashAdvance;

/** Staging: belum ada data tiruan Cash Receipt untuk notifikasi -- selalu kosong. */
class StagingPettyCashReceiptNotifSource implements PettyCashReceiptNotifSource
{
    public function receipts(string $salesId): array
    {
        return [];
    }
}