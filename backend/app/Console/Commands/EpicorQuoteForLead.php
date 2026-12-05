<?php

namespace App\Console\Commands;

use App\Models\Lead;
use App\Models\Quote;
use App\Services\LeadService;
use Illuminate\Console\Command;

class EpicorQuoteForLead extends Command
{
    protected $signature = 'epicor:quote-lead {ref : id Lead atau kode customer lead} {--apply : benar-benar membuat Quote di Epicor (tanpa ini hanya simulasi)}';

    protected $description = 'Buat Quote Epicor (stage Lead) untuk Lead yang belum punya nomor Quote Epicor. Tanpa --apply hanya simulasi.';

    public function handle(LeadService $leads): int
    {
        $ref = trim((string) $this->argument('ref'));
        $lead = ctype_digit($ref)
            ? Lead::find((int) $ref)
            : Lead::whereRaw('upper(customer_code) = ?', [mb_strtoupper($ref)])->first();

        if (! $lead) {
            $this->error('Lead tidak ditemukan.');

            return self::FAILURE;
        }

        $quote = Quote::where('lead_id', $lead->id)->latest('id')->first();
        $this->line("Lead #{$lead->id} {$lead->business_name}");
        $this->line('Task Set id: ' . ($lead->task_set_id ?? '-'));
        $this->line('Customer Epicor: ' . ($lead->customer_id ? 'lewat Customer lokal' : ($lead->epicor_customer_num ?: 'belum ada')));
        $this->line('Quote lokal: ' . ($quote ? ($quote->epicor_quote_num ?: 'ada, belum bernomor Epicor') : 'belum ada'));

        if ($quote && filled($quote->epicor_quote_num)) {
            $this->warn('Lead ini sudah punya Quote Epicor ' . $quote->epicor_quote_num . '. Tidak ada yang dibuat.');

            return self::SUCCESS;
        }

        if (! $this->option('apply')) {
            $this->warn('Simulasi saja. Tambahkan --apply untuk membuat Quote di Epicor.');

            return self::SUCCESS;
        }

        try {
            $made = $leads->ensureEpicorQuote($lead);
        } catch (\Throwable $e) {
            $this->error('Gagal: ' . $e->getMessage());

            return self::FAILURE;
        }

        if (! $made) {
            $this->warn('Belum bisa dibuat: Task Set tanpa padanan di Epicor, customer belum ada di Epicor, atau salesperson tidak ditemukan.');

            return self::FAILURE;
        }

        $this->info('Quote Epicor ' . $made->epicor_quote_num . ' dibuat dan tertaut ke Lead.');

        return self::SUCCESS;
    }
}