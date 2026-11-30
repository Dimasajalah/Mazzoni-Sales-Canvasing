<?php
namespace App\Services\CashAdvance;

/** Sumber data Cash Receipt Posted untuk notifikasi (FDD 4.4 B05 badge, B09 titik oranye). */
interface PettyCashReceiptNotifSource
{
    /** @return array<int, array{reference_num:string, cash_document:string, amount:float, date:string, legal_number:?string}> */
    public function receipts(string $salesId): array;
}