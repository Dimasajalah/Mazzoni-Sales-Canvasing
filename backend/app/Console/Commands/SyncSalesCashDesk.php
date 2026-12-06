<?php
// backend/app/Console/Commands/SyncSalesCashDesk.php
namespace App\Console\Commands;

use App\Models\SalesCashDeskMap;
use App\Models\User;
use App\Services\Epicor\EpicorClient;
use Illuminate\Console\Command;
use Illuminate\Support\Str;

class SyncSalesCashDesk extends Command
{
    /**
     * php artisan petty-cash:sync-desks                                    (hanya membaca dan meringkas)
     * php artisan petty-cash:sync-desks --apply                            (simpan mapping untuk user yang sudah ada)
     * php artisan petty-cash:sync-desks --apply --create-users             (+ bikin user baru untuk desk yang belum ada orangnya, password default)
     * php artisan petty-cash:sync-desks --apply --create-users --password=Xxx (password awal custom)
     */
    protected $signature = 'petty-cash:sync-desks
        {--apply : Tulis mapping ke database}
        {--create-users : Buat user baru (role sales) untuk desk yang belum punya pasangan user}
        {--password= : Password awal untuk user baru (default: Mazzoni2026!)}';

    protected $description = 'Cocokkan semua Petty Cash Desk Epicor ke sales (users.name); opsional bikin user baru untuk desk yang belum ada orangnya.';

    public function handle(): int
    {
        $client = EpicorClient::forPettyCash();
        $apply = (bool) $this->option('apply');
        $createUsers = (bool) $this->option('create-users');
        $defaultPassword = (string) ($this->option('password') ?: 'Mazzoni2026!');

        $this->info('Mengambil daftar Cash Desk dari Epicor...');
        $desks = $client->searchCashDesks();
        $desks = array_values(array_filter($desks, fn ($d) => ! ($d['Inactive'] ?? false)));

        $salesUsers = User::where('role', 'sales')->get(['id', 'name', 'username']);

        $matched = [];
        $toCreate = [];

        foreach ($desks as $desk) {
            $user = $salesUsers->first(fn ($u) => trim(mb_strtolower($u->name)) === trim(mb_strtolower($desk['Name'])));

            if ($user) {
                $matched[] = ['desk' => $desk, 'user' => $user];
            } else {
                $toCreate[] = $desk;
            }
        }

        if ($matched) {
            $this->info('Desk dengan user yang sudah ada (nama cocok):');
            $this->table(
                ['CashDeskID', 'Nama Desk (Epicor)', 'Username Sales', 'Nama User (App)'],
                collect($matched)->map(fn ($m) => [$m['desk']['CashDeskID'], $m['desk']['Name'], $m['user']->username, $m['user']->name])
            );
        }

        if ($toCreate) {
            $this->warn($createUsers
                ? 'Desk berikut akan dibuatkan user baru (role: sales):'
                : 'Desk tanpa user (jalankan dengan --create-users untuk membuat otomatis):');
            $this->table(['CashDeskID', 'Nama Desk (Epicor)'], collect($toCreate)->map(fn ($d) => [$d['CashDeskID'], $d['Name']]));
        }

        if (! $apply) {
            $this->info('Tanpa --apply, tidak ada yang ditulis. Jalankan ulang dengan --apply untuk menyimpan.');

            return self::SUCCESS;
        }

        $createdCount = 0;
        if ($createUsers) {
            foreach ($toCreate as $desk) {
                $username = $this->uniqueUsername($desk['Name']);
                $user = User::create([
                    'name' => $desk['Name'],
                    'username' => $username,
                    'email' => "{$username}@mazzoni.local",
                    'password' => $defaultPassword, // User model otomatis hash via cast/mutator bawaan Laravel
                    'role' => 'sales',
                    'sales_type' => User::SALES_ORDER,
                    'active' => true,
                ]);
                $matched[] = ['desk' => $desk, 'user' => $user];
                $createdCount++;
            }
            if ($createdCount) {
                $this->info("{$createdCount} user baru dibuat, password awal: {$defaultPassword} (segera informasikan & minta diganti).");
            }
        }

        foreach ($matched as $m) {
            SalesCashDeskMap::updateOrCreate(
                ['sales_username' => $m['user']->username],
                ['cash_desk_id' => $m['desk']['CashDeskID'], 'active' => true],
            );
        }

        $this->info(count($matched) . ' mapping disimpan/diperbarui.');

        return self::SUCCESS;
    }

    private function uniqueUsername(string $name): string
    {
        $base = Str::of($name)->lower()->ascii()->replaceMatches('/[^a-z0-9]+/', '.')->trim('.')->value();
        $username = $base;
        $i = 1;
        while (User::where('username', $username)->exists()) {
            $username = "{$base}{$i}";
            $i++;
        }

        return $username;
    }
}