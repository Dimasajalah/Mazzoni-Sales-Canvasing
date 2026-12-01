<?php
//backend/app/Services/CashAdvance/PettyCashReceiptNotifService.php
namespace App\Services\CashAdvance;

use App\Models\PettyCashReceiptView;
use App\Models\User;

/** Notifikasi Cash Receipt (FDD 4.4 B05 badge tab Pemasukan, B09 titik oranye ikon lonceng). */
class PettyCashReceiptNotifService
{
    public function __construct(private readonly ?PettyCashReceiptNotifSource $source = null)
    {
    }

    /** @return array{items:array, unread_count:int} */
    public function forUser(User $user): array
    {
        $salesId = $this->salesId($user);
        $receipts = $this->source()->receipts($salesId);

        $viewed = PettyCashReceiptView::where('sales_username', $salesId)->pluck('reference_num')->flip();

        $items = array_map(fn ($r) => $r + ['viewed' => $viewed->has($r['reference_num'])], $receipts);
        $unread = count(array_filter($items, fn ($r) => ! $r['viewed']));

        return ['items' => $items, 'unread_count' => $unread];
    }

    public function markAllViewed(User $user): void
    {
        $salesId = $this->salesId($user);

        foreach ($this->source()->receipts($salesId) as $r) {
            PettyCashReceiptView::updateOrCreate(
                ['sales_username' => $salesId, 'reference_num' => $r['reference_num']],
                ['viewed_at' => now()],
            );
        }
    }

    private function salesId(User $user): string
    {
        return (string) ($user->username ?: $user->email);
    }

    private function source(): PettyCashReceiptNotifSource
    {
        if ($this->source) {
            return $this->source;
        }

        return config('cash_advance.source') === 'epicor'
            ? app(EpicorPettyCashReceiptNotifSource::class)
            : new StagingPettyCashReceiptNotifSource();
    }
}