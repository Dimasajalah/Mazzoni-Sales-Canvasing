<?php

namespace App\Console\Commands;

use App\Models\Customer;
use Illuminate\Console\Command;

class CustomersCekCountry extends Command
{
    protected $signature = 'customers:cek-country';

    protected $description = 'Daftar customer yang kolom Country-nya kosong (hanya baca, tidak mengubah apa pun).';

    public function handle(): int
    {
        $blank = Customer::where(fn ($q) => $q->whereNull('country')->orWhere('country', ''))->orderBy('id');
        $rows = $blank->get()->map(fn (Customer $c) => [
            $c->id,
            $c->customer_code,
            $c->name,
            $c->epicor_customer_num ?: '-',
            $c->sync_status,
            \App\Models\Lead::where('customer_id', $c->id)->exists() ? 'ya' : 'tidak',
        ])->all();

        $this->line('Total customer: ' . Customer::count());
        $this->line('Country kosong: ' . count($rows));
        if ($rows !== []) {
            $this->table(['ID', 'Kode', 'Nama', 'Cust Epicor', 'Sync', 'Punya lead'], array_slice($rows, 0, 40));
        }

        return self::SUCCESS;
    }
}