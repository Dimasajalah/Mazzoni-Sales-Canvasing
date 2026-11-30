<?php
// backend/app/Console/Commands/BackfillCashAdvanceNotifications.php
namespace App\Console\Commands;

use App\Models\Notification;
use App\Models\SalesCashDeskMap;
use App\Models\User;
use App\Services\Epicor\EpicorClient;
use Illuminate\Console\Command;

class BackfillCashAdvanceNotifications extends Command
{
    protected $signature = 'cash-advance:backfill-notifications {--days=3}';

    protected $description = 'Isi notifikasi (pengeluaran & pemasukan) untuk dokumen Cash Advance N hari terakhir yang belum sempat tercatat.';

    public function handle(EpicorClient $client): int
    {
        $days = (int) $this->option('days');
        $since = now()->subDays($days)->startOfDay();

        $maps = SalesCashDeskMap::where('active', true)->get(['sales_username', 'cash_desk_id']);
        $created = 0;
        $skipped = 0;

        foreach ($maps as $map) {
            $userId = User::where('username', $map->sales_username)->value('id');
            if (! $userId) {
                continue;
            }

            $rows = $client->getBaqWithParams('BMT_PettyCash_Docs', ['CashDeskID' => $map->cash_desk_id]);

            foreach ($rows as $r) {
                $createDate = (string) ($r['PCashDoc_CreateDate'] ?? '');
                if ($createDate === '' || \Carbon\Carbon::parse($createDate)->lt($since)) {
                    continue;
                }

                $refNum = $r['PCashDoc_ReferenceNum'] ?? null;
                $direction = $r['PCashDoc_Direction'] ?? '';
                $docKey = "{$map->cash_desk_id}-{$direction}-{$refNum}";

                if (Notification::where('type', 'cash_advance')->whereJsonContains('data->doc_key', $docKey)->exists()) {
                    $skipped++;
                    continue;
                }

                $amount = number_format((float) ($r['PCashDoc_CashAmt'] ?? 0), 0, ',', '.');
                $docRef = (string) (($r['PCashDoc_LegalNumber'] ?? '') ?: $refNum);
                $isReceipt = $direction === 'CR';

                Notification::create([
                    'user_id' => $userId,
                    'title' => $isReceipt ? 'Dana Masuk' : 'Pengeluaran Tercatat',
                    'body' => $isReceipt
                        ? "Rp {$amount} diterima — Dok. {$docRef}."
                        : "Rp {$amount} (".($r['PCashDoc_OprTypeCode'] ?? '').") — Dok. {$docRef} berhasil dicatat.",
                    'type' => 'cash_advance',
                    'data' => ['route' => '/cash-advance', 'doc_key' => $docKey],
                    'created_at' => $createDate,
                    'updated_at' => $createDate,
                ]);
                $created++;
            }
        }

        $this->info("Selesai: {$created} notifikasi baru, {$skipped} dilewati (sudah ada).");

        return self::SUCCESS;
    }
}