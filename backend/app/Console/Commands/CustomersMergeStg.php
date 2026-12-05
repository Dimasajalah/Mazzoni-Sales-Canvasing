<?php
// backend/app/Console/Commands/CustomersMergeStg.php
namespace App\Console\Commands;

use App\Models\Customer;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Throwable;

class CustomersMergeStg extends Command
{
    /**
     * php artisan customers:merge-stg
     * php artisan customers:merge-stg --apply
     * Tanpa --apply hanya menampilkan rencana. Customer berkode CUST-STG-* yang CustNum Epicor-nya sama dengan
     * customer lain (hasil sync) dianggap duplikat: semua data yang menunjuk ke dia dipindah ke customer aslinya,
     * lalu duplikatnya dihapus.
     */
    protected $signature = 'customers:merge-stg {--apply : Jalankan penggabungan (tanpa ini hanya rencana)}';

    protected $description = 'Gabungkan customer duplikat berkode CUST-STG-* ke customer asli dengan CustNum Epicor yang sama';

    public function handle(): int
    {
        $apply = (bool) $this->option('apply');

        $dups = Customer::query()
            ->where('customer_code', 'like', 'CUST-STG-%')
            ->whereNotNull('epicor_customer_num')
            ->orderBy('id')
            ->get();

        $tables = collect(Schema::getTableListing())
            ->map(fn($t) => str_contains($t, '.') ? substr($t, strrpos($t, '.') + 1) : $t)
            ->filter(fn($t) => $t !== 'customers' && Schema::hasColumn($t, 'customer_id'))
            ->values();

        $found = 0;

        foreach ($dups as $dup) {
            $keep = Customer::query()
                ->where('epicor_customer_num', $dup->epicor_customer_num)
                ->where('id', '!=', $dup->id)
                ->where('customer_code', 'not like', 'CUST-STG-%')
                ->orderBy('id')
                ->first();

            if (! $keep) {
                continue;
            }

            $found++;
            $this->info("Duplikat id={$dup->id} {$dup->customer_code} -> asli id={$keep->id} {$keep->customer_code} (CustNum {$dup->epicor_customer_num})");

            foreach ($tables as $t) {
                $n = DB::table($t)->where('customer_id', $dup->id)->count();
                if ($n > 0) {
                    $this->line("  {$t}: {$n} baris");
                }
            }

            if (! $apply) {
                continue;
            }

            try {
                DB::transaction(function () use ($tables, $dup, $keep) {
                    foreach ($tables as $t) {
                        DB::table($t)->where('customer_id', $dup->id)->update(['customer_id' => $keep->id]);
                    }

                    $fill = [];
                    foreach (['nik_pic', 'npwp', 'phone', 'email', 'latitude', 'longitude', 'estimated_potential_value', 'store_photo_path'] as $col) {
                        if (Schema::hasColumn('customers', $col) && blank($keep->{$col}) && filled($dup->{$col})) {
                            $fill[$col] = $dup->{$col};
                        }
                    }
                    if ($fill) {
                        $keep->update($fill);
                    }

                    $dup->delete();
                });
                $this->info('  selesai digabung');
            } catch (Throwable $e) {
                $this->error('  gagal, dibatalkan: ' . $e->getMessage());
            }
        }

        if ($found === 0) {
            $this->info('Tidak ada duplikat CUST-STG yang punya customer asli dengan CustNum sama.');
        } elseif (! $apply) {
            $this->warn("{$found} duplikat ditemukan. Jalankan ulang dengan --apply untuk menggabungkan.");
        }

        return self::SUCCESS;
    }
}