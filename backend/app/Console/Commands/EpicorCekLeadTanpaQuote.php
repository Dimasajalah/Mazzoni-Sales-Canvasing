<?php

namespace App\Console\Commands;

use App\Models\Customer;
use App\Models\Lead;
use App\Models\TaskSet;
use App\Services\Epicor\EpicorQuoteService;
use Illuminate\Console\Command;

class EpicorCekLeadTanpaQuote extends Command
{
    protected $signature = 'epicor:cek-lead-tanpa-quote';

    protected $description = 'Daftar Lead yang belum punya nomor Quote Epicor (hanya baca, tidak mengubah apa pun).';

    public function handle(EpicorQuoteService $quotes): int
    {
        $rows = [];
        $leads = Lead::whereNotNull('task_set_id')
            ->whereDoesntHave('quotes', fn ($q) => $q->whereNotNull('epicor_quote_num')->where('epicor_quote_num', '!=', ''))
            ->orderBy('id')
            ->get();

        foreach ($leads as $lead) {
            $customer = $lead->customer_id ? Customer::find($lead->customer_id) : null;
            $custNum = ($customer ? $customer->epicor_customer_num : null) ?: $lead->epicor_customer_num;
            $set = $quotes->epicorTaskSetFor(TaskSet::whereKey($lead->task_set_id)->value('code'));

            if ($set === null) {
                $status = 'Task Set tanpa padanan Epicor (lokal)';
            } elseif (blank($custNum)) {
                $status = 'customer belum ada di Epicor';
            } else {
                $status = 'BISA dibuatkan: epicor:quote-lead ' . $lead->id . ' --apply';
            }

            $rows[] = [$lead->id, $lead->business_name, $lead->customer_code, $lead->created_at?->format('Y-m-d H:i'), $custNum ?: '-', $status];
        }

        if ($rows === []) {
            $this->info('Semua Lead sudah punya nomor Quote Epicor.');

            return self::SUCCESS;
        }

        $this->table(['Lead', 'Nama', 'Kode', 'Dibuat (UTC)', 'Cust Epicor', 'Status'], $rows);
        $this->line(count($rows) . ' Lead belum punya Quote Epicor.');

        return self::SUCCESS;
    }
}