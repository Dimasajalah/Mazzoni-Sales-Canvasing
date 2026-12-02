<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class ListSalesAccounts extends Command
{
    protected $signature = 'sales:accounts {--table=users : Nama tabel akun app} {--search= : Filter teks}';
    protected $description = 'Daftar username akun sales di app mobile beserta desk petty cash-nya (tanpa password)';

    public function handle(): int
    {
        $table = $this->option('table');
        if (! Schema::hasTable($table)) {
            $this->error("Tabel '{$table}' tidak ada. Coba --table=<nama tabel akun>.");
            return self::FAILURE;
        }

        $safe = ['id', 'name', 'username', 'email', 'role', 'active', 'is_active'];
        $cols = array_values(array_intersect($safe, Schema::getColumnListing($table)));
        if (! $cols) {
            $this->error('Tidak ada kolom aman yang dikenali. Kolom tabel: ' . implode(', ', Schema::getColumnListing($table)));
            return self::FAILURE;
        }

        $query = DB::table($table)->select($cols);
        if ($s = $this->option('search')) {
            $query->where(function ($q) use ($cols, $s) {
                foreach (array_intersect($cols, ['name', 'username', 'email']) as $c) {
                    $q->orWhere($c, 'like', "%{$s}%");
                }
            });
        }

        $desks = Schema::hasTable('sales_cash_desk_map')
            ? DB::table('sales_cash_desk_map')->pluck('cash_desk_id', 'sales_username')->all()
            : [];

        $rows = $query->get()->map(function ($r) use ($desks) {
            $row = (array) $r;
            $row['cash_desk'] = $desks[$row['username'] ?? ''] ?? '-';
            return $row;
        })->all();

        $this->table(array_merge($cols, ['cash_desk']), $rows);
        $this->info(count($rows) . ' akun.');
        return self::SUCCESS;
    }
}