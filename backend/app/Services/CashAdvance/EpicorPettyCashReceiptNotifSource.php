<?php
namespace App\Services\CashAdvance;

use App\Services\Epicor\EpicorClient;

/** BAQ BMT_PettyCash_ReceiptNotif (FDD 4.4 B05/B09), Cash Receipt Posted per desk. */
class EpicorPettyCashReceiptNotifSource implements PettyCashReceiptNotifSource
{
    public function __construct(private readonly EpicorClient $client)
    {
    }

    public function receipts(string $salesId): array
    {
        $cashDeskId = $this->resolveCashDeskId($salesId);
        if ($cashDeskId === null) {
            return [];
        }

        $rows = $this->client->getBaqWithParams('BMT_PettyCash_ReceiptNotif', ['CashDeskID' => $cashDeskId]);

        return collect($rows)
            ->map(fn ($r) => [
                'reference_num' => (string) ($r['PCashDoc_ReferenceNum'] ?? ''),
                'cash_document' => 'CD-'.str_pad((string) ($r['PCashDoc_ReferenceNum'] ?? ''), 4, '0', STR_PAD_LEFT),
                'amount' => (float) ($r['PCashDoc_CashAmt'] ?? 0),
                'date' => substr((string) ($r['PCashDoc_CreateDate'] ?? ''), 0, 10),
                'legal_number' => ($r['PCashDoc_LegalNumber'] ?? '') !== '' ? $r['PCashDoc_LegalNumber'] : null,
            ])
            ->sortByDesc('date')
            ->values()
            ->all();
    }

    private function resolveCashDeskId(string $salesId): ?string
    {
        return \App\Models\SalesCashDeskMap::where('sales_username', $salesId)->where('active', true)->value('cash_desk_id');
    }
}