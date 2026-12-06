<?php
// backend/app/Console/Commands/VisitCekLead.php
namespace App\Console\Commands;

use App\Models\Customer;
use App\Models\Lead;
use App\Models\Quote;
use App\Models\Visit;
use Illuminate\Console\Command;

class VisitCekLead extends Command
{
    /**
     * php artisan visit:cek-lead 10053
     * Hanya membaca. Argumen: nomor Epicor Quote (opportunity) atau ID lead lokal.
     */
    protected $signature = 'visit:cek-lead {ref : Nomor opportunity (Epicor Quote) atau ID lead}';

    protected $description = 'Baca saja: lead, customer yang cocok, dan kunjungan (check-in) yang tercatat untuknya';

    public function handle(): int
    {
        $ref = (string) $this->argument('ref');

        $leadId = Quote::query()->where('epicor_quote_num', $ref)->value('lead_id');
        $lead = $leadId ? Lead::query()->find($leadId) : Lead::query()->find($ref);

        if (! $lead) {
            $this->error("Lead {$ref} tidak ditemukan");

            return self::FAILURE;
        }

        $quoteNum = Quote::query()->where('lead_id', $lead->id)->whereNotNull('epicor_quote_num')->latest('id')->value('epicor_quote_num');
        $this->info("Lead id={$lead->id} quote=" . ($quoteNum ?? '-'));
        $this->line('  nama           : ' . $lead->business_name);
        $this->line('  customer_code  : ' . ($lead->customer_code ?? '-'));
        $this->line('  customer_id    : ' . ($lead->customer_id ?? 'KOSONG'));
        $this->line('  salesperson_id : ' . ($lead->salesperson_id ?? '-'));
        $this->line('  dibuat         : ' . ($lead->created_at ?? '-'));
        $this->line('  epicor_cust_num: ' . ($lead->epicor_customer_num ?? 'KOSONG'));
        $this->line('  sync_status    : ' . ($lead->epicor_sync_status ?? '-'));
        $this->line('  sync_error     : ' . ($lead->epicor_sync_error ?? '-'));

        $code = strtoupper(trim((string) $lead->customer_code));
        $customers = Customer::query()
            ->when($code !== '', fn($q) => $q->whereRaw('UPPER(customer_code) = ?', [$code]))
            ->get();

        $this->info('Customer lokal dengan kode yang sama: ' . $customers->count());
        foreach ($customers as $c) {
            $this->line("  customer id={$c->id} code={$c->customer_code} nama={$c->name}");
        }

        $ids = $customers->pluck('id')->all();
        $visits = Visit::query()
            ->where(function ($q) use ($lead, $ids) {
                $q->where('lead_id', $lead->id);
                if ($lead->customer_id) {
                    $q->orWhere('customer_id', $lead->customer_id);
                }
                if ($ids) {
                    $q->orWhereIn('customer_id', $ids);
                }
            })
            ->orderByDesc('checkin_at')
            ->limit(10)
            ->get();

        $this->info('Kunjungan terkait (maks 10 terbaru): ' . $visits->count());
        foreach ($visits as $v) {
            $this->line("  visit id={$v->id} lead_id=" . ($v->lead_id ?? '-') . ' customer_id=' . ($v->customer_id ?? '-') . " checkin_at={$v->checkin_at} checkout_at=" . ($v->checkout_at ?? '-'));
        }

        $this->info('5 kunjungan terbaru (siapa pun):');
        foreach (Visit::query()->orderByDesc('checkin_at')->limit(5)->get() as $v) {
            $this->line("  visit id={$v->id} lead_id=" . ($v->lead_id ?? '-') . ' customer_id=' . ($v->customer_id ?? '-') . " checkin_at={$v->checkin_at}");
        }

        return self::SUCCESS;
    }
}