<?php

namespace App\Console\Commands;

use App\Models\Lead;
use App\Services\Epicor\EpicorCustomerService;
use App\Services\LeadService;
use Illuminate\Console\Command;

class PushLeadToEpicor extends Command
{
    protected $signature = 'epicor:push-lead {ref : id Lead atau kode customer lead} {--apply : benar-benar menulis ke Epicor (tanpa ini hanya simulasi)}';

    protected $description = 'Kirim satu Lead ke Customer Entry Epicor sebagai Suspect. Tanpa --apply hanya simulasi.';

    public function handle(EpicorCustomerService $svc, LeadService $leads): int
    {
        $ref = trim((string) $this->argument('ref'));
        $lead = ctype_digit($ref)
            ? Lead::find((int) $ref)
            : Lead::whereRaw('upper(customer_code) = ?', [mb_strtoupper($ref)])->first();

        if (! $lead) {
            $this->error('Lead tidak ditemukan.');

            return self::FAILURE;
        }

        if ($lead->customer_id) {
            $this->warn('Lead ini sudah punya Customer lokal. Pakai epicor:push-customer untuk customer-nya.');

            return self::FAILURE;
        }

        try {
            $customer = $leads->epicorCustomerFromLead($lead);
            $payload = $svc->payload($customer);
            $exists = $svc->findByCustId($payload['CustID']);
        } catch (\Throwable $e) {
            $this->error($e->getMessage());

            return self::FAILURE;
        }

        $this->info("Lead #{$lead->id} akan dikirim ke Epicor:");
        foreach ($payload as $k => $v) {
            $this->line("  {$k} = {$v}");
        }
        $this->line('CustID sudah ada di Epicor: ' . ($exists ? 'YA (CustNum ' . $exists['CustNum'] . ')' : 'tidak'));

        if (! $this->option('apply')) {
            $this->warn('Simulasi saja. Tambahkan --apply untuk menulis ke Epicor.');

            return self::SUCCESS;
        }

        try {
            $r = $svc->create($customer);
        } catch (\Throwable $e) {
            $lead->update(['epicor_sync_status' => 'FAILED', 'epicor_sync_error' => mb_substr($e->getMessage(), 0, 500)]);
            $this->error('Gagal: ' . $e->getMessage());

            return self::FAILURE;
        }

        $lead->update(['epicor_customer_num' => (string) $r['custNum'], 'epicor_sync_status' => 'SYNCED', 'epicor_sync_error' => null]);
        $this->info(($r['created'] ? 'Customer dibuat di Epicor' : 'Customer sudah ada di Epicor') . ', CustNum ' . $r['custNum']);

        return self::SUCCESS;
    }
}