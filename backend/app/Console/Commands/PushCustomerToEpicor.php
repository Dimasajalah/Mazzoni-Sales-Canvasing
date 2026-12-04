<?php
// backend/app/Console/Commands/PushCustomerToEpicor.php

namespace App\Console\Commands;

use App\Models\Customer;
use App\Services\Epicor\EpicorCustomerService;
use Illuminate\Console\Command;

class PushCustomerToEpicor extends Command
{
    protected $signature = 'epicor:push-customer {id : id Customer lokal} {--apply : benar-benar menulis ke Epicor (tanpa ini hanya simulasi)} {--only= : kolom yang dikirim, dipisah koma (diagnosa)}';

    protected $description = 'Kirim satu Customer lokal ke Epicor (CustomerSvc). Tanpa --apply hanya menampilkan data yang akan dikirim.';

    public function handle(EpicorCustomerService $svc): int
    {
        $customer = Customer::find($this->argument('id'));
        if (! $customer) {
            $this->error('Customer lokal tidak ditemukan.');

            return self::FAILURE;
        }

        try {
            $payload = $svc->payload($customer);
            $exists = $svc->findByCustId($payload['CustID']);
        } catch (\Throwable $e) {
            $this->error($e->getMessage());

            return self::FAILURE;
        }

        $this->info('Data yang akan dikirim ke Epicor:');
        foreach ($payload as $k => $v) {
            $this->line("  {$k} = {$v}");
        }
        $this->line('CustID sudah ada di Epicor: ' . ($exists ? 'YA (CustNum ' . $exists['CustNum'] . ')' : 'tidak'));

        if (! $this->option('apply')) {
            $this->warn('Simulasi saja. Tambahkan --apply untuk menulis ke Epicor.');

            return self::SUCCESS;
        }

        try {
            $only = $this->option('only') ? array_map('trim', explode(',', (string) $this->option('only'))) : null;
            $r = $svc->create($customer, $only);
        } catch (\Throwable $e) {
            $customer->update(['sync_status' => 'FAILED']);
            $this->error('Gagal: ' . $e->getMessage());
            $this->warn('Jika Epicor time-out, JANGAN diulang dulu: cek di layar Customer Epicor apakah CustID sudah ada.');

            return self::FAILURE;
        }

        $customer->update(['epicor_customer_num' => (string) $r['custNum'], 'sync_status' => 'SYNCED', 'last_sync_at' => now()]);
        $this->info(($r['created'] ? 'Customer dibuat di Epicor' : 'Customer sudah ada di Epicor') . ', CustNum ' . $r['custNum']);

        return self::SUCCESS;
    }
}