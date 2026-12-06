<?php

namespace App\Console\Commands;

use App\Services\Epicor\EpicorClient;
use App\Services\Epicor\EpicorCustomerService;
use Illuminate\Console\Command;
use Throwable;

class EpicorCekTabel extends Command
{
    /**
     * php artisan epicor:cek-tabel CUST-111 csfid|nitku
     * Hanya membaca. Menampilkan semua tabel hasil Erp.BO.CustomerSvc/GetByID beserta jumlah barisnya,
     * dan kolom yang namanya cocok dengan pola (regex, tanpa pembeda huruf besar-kecil).
     */
    protected $signature = 'epicor:cek-tabel {custId : Customer ID di Epicor} {pola=csfid|nitku : regex nama kolom}';

    protected $description = 'Baca saja: daftar tabel hasil GetByID Customer dan kolom yang cocok dengan pola';

    public function handle(EpicorClient $client, EpicorCustomerService $svc): int
    {
        $custId = trim((string) $this->argument('custId'));
        $pola = '/' . str_replace('/', '\/', (string) $this->argument('pola')) . '/i';

        try {
            $found = $svc->findByCustId($custId);
            if (! $found) {
                $this->error("Customer {$custId} tidak ada di Epicor.");

                return self::FAILURE;
            }
            $res = $client->callService('Erp.BO.CustomerSvc', 'GetByID', ['custNum' => (int) $found['CustNum']]);
        } catch (Throwable $e) {
            $this->error($e->getMessage());

            return self::FAILURE;
        }

        foreach ((array) ($res['returnObj'] ?? []) as $table => $rows) {
            if (! is_array($rows)) {
                $this->line(sprintf('%s (bukan tabel)', $table));

                continue;
            }
            $this->line(sprintf('%s: %d baris', $table, count($rows)));
            $cols = [];
            foreach ($rows as $row) {
                if (is_array($row)) {
                    foreach ($row as $col => $val) {
                        $cols[$col] = $val;
                    }
                }
            }
            foreach ($cols as $col => $val) {
                if (preg_match($pola, (string) $col)) {
                    $this->line(sprintf('    %s = %s', $col, json_encode($val, JSON_UNESCAPED_UNICODE)));
                }
            }
        }

        return self::SUCCESS;
    }
}