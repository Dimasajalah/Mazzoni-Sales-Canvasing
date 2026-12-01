<?php
// backend/app/Console/Commands/SyncPaymentsToEpicor.php
namespace App\Console\Commands;

use App\Jobs\SyncPaymentToEpicor;
use App\Models\Payment;
use App\Services\CashAdvance\EpicorArReceiptWriter;
use Illuminate\Console\Command;

class SyncPaymentsToEpicor extends Command
{
    protected $signature = 'payments:sync-epicor {--id= : ID payment tertentu} {--skipped : coba ulang juga yang berstatus skipped} {--limit=50}';
    protected $description = 'Kirim ulang pembayaran AR yang belum sampai ke Epicor sebagai Cash Receipt';

    public function handle(EpicorArReceiptWriter $writer): int
    {
        if (! config('cash_advance.ar_receipt.enabled')) {
            $this->warn('Sinkron AR ke Epicor belum aktif (AR_RECEIPT_EPICOR_SYNC=false).');

            return self::SUCCESS;
        }

        // Pulihkan yang menggantung (proses mati di tengah jalan).
        Payment::where('epicor_sync_status', 'syncing')->where('updated_at', '<', now()->subMinutes(10))->update(['epicor_sync_status' => 'failed']);

        $id = $this->option('id');
        if ($this->option('skipped')) {
            Payment::where('epicor_sync_status', 'skipped')->when($id, fn ($q) => $q->whereKey($id))->update(['epicor_sync_status' => 'pending']);
        }

        $rows = Payment::whereIn('epicor_sync_status', ['pending', 'failed'])
            ->when($id, fn ($q) => $q->whereKey($id))
            ->orderBy('id')->limit((int) $this->option('limit'))->get();

        foreach ($rows as $p) {
            (new SyncPaymentToEpicor($p->id))->handle($writer);
            $p->refresh();
            $this->line("#{$p->id}: {$p->epicor_sync_status}" . ($p->epicor_error ? ' — ' . $p->epicor_error : ''));
        }

        $this->info($rows->count() . ' pembayaran diproses.');

        return self::SUCCESS;
    }
}