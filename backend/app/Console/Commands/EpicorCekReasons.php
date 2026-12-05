<?php
// backend/app/Console/Commands/EpicorCekReasons.php
namespace App\Console\Commands;

use App\Services\Epicor\EpicorClient;
use Illuminate\Console\Command;

class EpicorCekReasons extends Command
{
    /**
     * php artisan epicor:cek-reasons
     * Hanya membaca. Mencetak seluruh master Reason Epicor (Erp.BO.ReasonSvc) dan tipenya.
     */
    protected $signature = 'epicor:cek-reasons';

    protected $description = 'Baca saja: seluruh Reason Code di Epicor beserta tipenya';

    public function handle(EpicorClient $client): int
    {
        $res = $client->callService('Erp.BO.ReasonSvc', 'GetList', [
            'whereClause' => '',
            'pageSize' => 500,
            'absolutePage' => 1,
        ]);

        $rows = $res['returnObj']['ReasonList'] ?? [];
        if ($rows === []) {
            $this->warn('Tidak ada Reason yang dikembalikan');

            return self::SUCCESS;
        }

        $this->line('Kolom pertama: ' . implode(', ', array_keys($rows[0])));

        foreach (collect($rows)->groupBy(fn ($r) => (string) ($r['ReasonType'] ?? '?')) as $type => $group) {
            $this->info("ReasonType {$type} ({$group->count()})");
            foreach ($group as $r) {
                $this->line('  ' . ($r['ReasonCode'] ?? '-') . ' | ' . ($r['Description'] ?? '-'));
            }
        }

        return self::SUCCESS;
    }
}