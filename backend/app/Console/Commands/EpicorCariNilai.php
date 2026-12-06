<?php

namespace App\Console\Commands;

use App\Services\Epicor\EpicorClient;
use App\Services\Epicor\EpicorCustomerService;
use Illuminate\Console\Command;
use Throwable;

class EpicorCariNilai extends Command
{
    /**
     * php artisan epicor:cari-nilai CUST-111 9999
     * Hanya membaca. Mencari nilai di SEMUA tabel hasil Erp.BO.CustomerSvc/GetByID dan menampilkan
     * nama tabel + kolom yang isinya mengandung nilai itu (untuk menemukan kolom sebuah field di layar Epicor).
     */
    protected $signature = 'epicor:cari-nilai {custId : Customer ID di Epicor} {nilai : potongan nilai yang dicari}';

    protected $description = 'Baca saja: cari kolom Customer Epicor yang berisi nilai tertentu';

    public function handle(EpicorClient $client, EpicorCustomerService $svc): int
    {
        $custId = trim((string) $this->argument('custId'));
        $nilai = (string) $this->argument('nilai');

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

        $hits = [];
        foreach ((array) ($res['returnObj'] ?? []) as $table => $rows) {
            if (! is_array($rows)) {
                continue;
            }
            foreach ($rows as $i => $row) {
                if (! is_array($row)) {
                    continue;
                }
                foreach ($row as $col => $val) {
                    if (is_scalar($val) && $val !== '' && str_contains((string) $val, $nilai)) {
                        $hits[] = sprintf('  %s[%s].%s = %s', $table, $i, $col, json_encode($val, JSON_UNESCAPED_UNICODE));
                    }
                }
            }
        }

        if ($hits === []) {
            $this->warn("Nilai '{$nilai}' tidak ditemukan di tabel mana pun hasil GetByID.");

            return self::SUCCESS;
        }

        $this->info(count($hits) . ' kolom berisi nilai itu:');
        foreach ($hits as $h) {
            $this->line($h);
        }

        return self::SUCCESS;
    }
}