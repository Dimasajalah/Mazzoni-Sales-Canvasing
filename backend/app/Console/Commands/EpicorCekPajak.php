<?php

namespace App\Console\Commands;

use App\Services\Epicor\EpicorClient;
use App\Services\Epicor\EpicorCustomerService;
use Illuminate\Console\Command;
use Throwable;

class EpicorCekPajak extends Command
{
    /**
     * php artisan epicor:cek-pajak CUST-111 MULYA
     * Hanya membaca. Menampilkan kolom Customer Epicor yang berhubungan dengan pajak/NPWP
     * (nama kolom dan isinya), untuk menemukan kolom tempat NPWP disimpan.
     */
    protected $signature = 'epicor:cek-pajak {codes* : Customer ID di Epicor}';

    protected $description = 'Baca saja: tampilkan kolom pajak/NPWP pada Customer Epicor';

    private const POLA = '/tax|npwp|resale|regist|vat|fiscal|nitku|npwp|tin/i';

    public function handle(EpicorClient $client, EpicorCustomerService $svc): int
    {
        foreach ((array) $this->argument('codes') as $code) {
            $code = trim((string) $code);
            $this->info("=== {$code}");

            try {
                $found = $svc->findByCustId($code);
                $row = $found ? $client->getCustomerByID((int) $found['CustNum']) : null;
            } catch (Throwable $e) {
                $this->error($e->getMessage());

                continue;
            }

            if (! $row) {
                $this->line('  tidak ada di Epicor');

                continue;
            }

            $dicari = 0;
            foreach ($row as $k => $v) {
                if (preg_match(self::POLA, (string) $k) && ! is_array($v)) {
                    $dicari++;
                    $this->line(sprintf('  %-34s %s', $k, json_encode($v, JSON_UNESCAPED_UNICODE)));
                }
            }
            if ($dicari === 0) {
                $this->line('  tidak ada kolom bernama pajak di baris ini');
            }
        }

        return self::SUCCESS;
    }
}