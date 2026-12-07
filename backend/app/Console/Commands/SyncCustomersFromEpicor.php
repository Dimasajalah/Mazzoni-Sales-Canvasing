<?php
//backend/app/Console/Commands/SyncCustomersFromEpicor.php
namespace App\Console\Commands;

use App\Models\Customer;
use App\Models\User;
use App\Services\Epicor\EpicorClient;
use App\Services\Epicor\EpicorCustomerGroupService;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Schema;
use Throwable;

class SyncCustomersFromEpicor extends Command
{
    /**
     * php artisan epicor:sync-customers
     * php artisan epicor:sync-customers --dry-run
     * php artisan epicor:sync-customers --baq=BMT_Customer_Journey2 --dry-run
     */
    protected $signature = 'epicor:sync-customers
                            {--dry-run : Tampilkan hasil tanpa menyimpan ke database}
                            {--baq= : Nama BAQ Customer (bawaan: EPICOR_CUSTOMER_BAQ, lalu zIWCustomer)}';

    protected $description = 'Sync data Customer dari Epicor BAQ ke tabel customers lokal';

    private const BAQ_ID = 'zIWCustomer';

    public function handle(EpicorClient $client, EpicorCustomerGroupService $groups): int
    {
        $dryRun = (bool) $this->option('dry-run');
        $baqId = (string) ($this->option('baq') ?: config('services.epicor.customer_baq', self::BAQ_ID));

        $this->info('Mengambil data dari Epicor BAQ: ' . $baqId);

        try {
            $rows = $client->getBaq($baqId);
        } catch (Throwable $e) {
            $this->error('Gagal mengambil data dari Epicor: ' . $e->getMessage());
            Log::error('SyncCustomersFromEpicor: gagal fetch BAQ', ['baq' => $baqId, 'error' => $e->getMessage()]);

            return self::FAILURE;
        }

        $total = count($rows);
        $this->info("Diterima {$total} record dari Epicor.");

        if ($total === 0) {
            $this->warn('Tidak ada data untuk disinkronkan.');

            return self::SUCCESS;
        }

        $created = 0;
        $updated = 0;
        $skipped = 0;
        $unmatchedSalesReps = [];

        $hasGroupColumn = Schema::hasColumn('customers', 'customer_group');
        $hasTerritoryColumn = Schema::hasColumn('customers', 'territory');
        $hasTypeColumn = Schema::hasColumn('customers', 'customer_type');
        $termsCols = array_values(array_filter(['payment_terms', 'currency'], fn($c) => Schema::hasColumn('customers', $c)));
        $detailCols = array_values(array_filter(['kelurahan', 'kecamatan', 'postal_code'], fn($c) => Schema::hasColumn('customers', $c)));

        $groupNames = $this->groupNamesByCode($groups);

        $bar = $this->output->createProgressBar($total);
        $bar->start();

        foreach ($rows as $row) {
            $customerCode = trim((string) ($row['Customer_CustID'] ?? ''));

            // Baris tanpa Customer ID dilewati — tidak ada natural key untuk sync
            if ($customerCode === '') {
                $skipped++;
                $bar->advance();
                continue;
            }

            $salespersonId = $this->resolveSalespersonId(
                $row['Customer_SalesRepCode'] ?? null,
                $row['SalesRep_Name'] ?? null,
                $unmatchedSalesReps
            );

            if ($salespersonId === null) {
                $existingRow = Customer::where('customer_code', $customerCode)->first();
                $salespersonId = $existingRow?->salesperson_id;
            }

            // FDD 4.2: Address 1 = Customer.Address1 saja (Address 2 dan 3 menjadi Kelurahan dan Kecamatan).
            $address = filled($row['Customer_Address1'] ?? null) ? trim((string) $row['Customer_Address1']) : null;

            $attributes = [
                'name'                 => $row['Customer_Name'] ?? $customerCode,
                'address'              => $address,
                'city'                 => $row['Customer_City'] ?? null,
                'phone'                => $row['Customer_PhoneNum'] ?? null,
                'email'                => $row['Customer_EMailAddress'] ?: null,
                'salesperson_id'       => $salespersonId,
                'active'               => true,
                'credit_hold'          => (bool) ($row['Customer_CreditHold'] ?? false),
                'credit_limit'         => (float) ($row['Customer_CreditLimit'] ?? 0),
                'epicor_customer_num'  => $row['Customer_CustNum'] ?? null,
                'external_system'      => 'epicor',
                'external_id'          => $row['Customer_SysRowID'] ?? null,
                'sync_status'          => 'SYNCED',
                'last_sync_at'         => now(),
            ];

            // FDD Journey to Order 4.1: Customer.State -> Province, Customer.GroupCode -> Customer Group.
            // Hanya diisi bila BAQ mengirim kuncinya, supaya data lokal tidak terhapus kalau BAQ belum memuat kolom itu.
            if (array_key_exists('Customer_State', $row)) {
                $attributes['province'] = filled($row['Customer_State']) ? $row['Customer_State'] : null;
            }
            if ($hasGroupColumn && array_key_exists('Customer_GroupCode', $row)) {
                $attributes['customer_group'] = $this->groupLabel($row, $groupNames);
            }

            // FDD 2.2: Customer.TerritoryID -> Territory. Dasar kepemilikan Customer belum diputuskan (FDD 5.2),
            // jadi nilainya hanya disimpan dan tidak dipakai menyaring daftar.
            if ($hasTerritoryColumn && array_key_exists('Customer_TerritoryID', $row)) {
                $attributes['territory'] = filled($row['Customer_TerritoryID']) ? trim((string) $row['Customer_TerritoryID']) : null;
            }

            // FDD 4.2 B02: Customer.CustomerType -> chip Tipe. Disimpan sebagai kode Epicor (CUS, PRO, SUS).
            if ($hasTypeColumn && array_key_exists('Customer_CustomerType', $row)) {
                $attributes['customer_type'] = filled($row['Customer_CustomerType']) ? trim((string) $row['Customer_CustomerType']) : null;
            }

            // FDD 4.2: NIK, Salesperson, Country, Min Shelf Life; FDD 4.3: Saldo Claim. Hanya diisi bila BAQ mengirim kuncinya.
            if (array_key_exists('Customer_NIKNum_c', $row)) {
                $attributes['nik_pic'] = filled($row['Customer_NIKNum_c']) ? trim((string) $row['Customer_NIKNum_c']) : null;
            }
            // NPWP = Customer.ResaleID (Tax ID di kartu Indonesia). Epicor yang terisi dibaca ke app; yang kosong tidak menghapus NPWP lokal.
            if (filled($row['Customer_ResaleID'] ?? null)) {
                $attributes['npwp'] = trim((string) $row['Customer_ResaleID']);
            }
            if (array_key_exists('Customer_BMT_ClaimValue_c', $row)) {
                $attributes['claim_balance'] = (float) ($row['Customer_BMT_ClaimValue_c'] ?? 0);
            }
            if (array_key_exists('Customer_MinShelfLife_c', $row)) {
                $attributes['min_shelf_life_days'] = (int) ($row['Customer_MinShelfLife_c'] ?? 0);
            }
            if (filled($row['SalesRep_Name'] ?? null)) {
                $attributes['salesperson_name'] = trim((string) $row['SalesRep_Name']);
            }
            if (array_key_exists('Customer_Country', $row)) {
                $attributes['country'] = filled($row['Customer_Country']) ? trim((string) $row['Customer_Country']) : null;
            }

            // FDD 4.3 Credit Total = TotOpenCredit dari Erp.BO.CustomerSvc/GetByID (terbukti sama dengan layar Epicor).
            // Gagal untuk satu customer tidak menghentikan sync; nilai lama dipertahankan.
            if (filled($row['Customer_CustNum'] ?? null)) {
                try {
                    $custRow = $client->getCustomerByID((int) $row['Customer_CustNum']);
                    if ($custRow !== null && array_key_exists('TotOpenCredit', $custRow)) {
                        $attributes['credit_total'] = (float) $custRow['TotOpenCredit'];
                    }
                    if ($custRow !== null) {
                        foreach (['territory_desc' => 'TerritoryTerritoryDesc', 'terms_desc' => 'TermsDescription'] as $col => $key) {
                            if (array_key_exists($key, $custRow)) {
                                $attributes[$col] = filled($custRow[$key]) ? trim((string) $custRow[$key]) : null;
                            }
                        }
                    }
                } catch (Throwable $e) {
                    Log::warning('SyncCustomersFromEpicor: gagal ambil TotOpenCredit', [
                        'customer' => $customerCode,
                        'error' => $e->getMessage(),
                    ]);
                }
            }

            // FDD 4.3: Customer.TermsCode -> Terms, Customer.CurrencyCode -> Currency. Hanya dibaca di aplikasi, tampil sebagai kode.
            foreach (['payment_terms' => 'Customer_TermsCode', 'currency' => 'Customer_CurrencyCode'] as $col => $key) {
                if (array_key_exists($key, $row) && in_array($col, $termsCols, true)) {
                    $attributes[$col] = filled($row[$key]) ? trim((string) $row[$key]) : null;
                }
            }

            // FDD 3.1.7 / 4.2: Address 2 = Kelurahan, Address 3 = Kecamatan, ZIP = Postal Code.
            foreach (['kelurahan' => 'Customer_Address2', 'kecamatan' => 'Customer_Address3', 'postal_code' => 'Customer_Zip'] as $col => $key) {
                if (array_key_exists($key, $row) && in_array($col, $detailCols, true)) {
                    $attributes[$col] = filled($row[$key]) ? trim((string) $row[$key]) : null;
                }
            }

            if ($dryRun) {
                $this->newLine();
                $this->line("[{$customerCode}] " . json_encode($attributes, JSON_UNESCAPED_UNICODE));
                $bar->advance();
                continue;
            }

            $existing = Customer::where('customer_code', $customerCode)->first();
            if (! $existing && filled($row['Customer_CustNum'] ?? null)) {
                $existing = Customer::where('epicor_customer_num', (string) $row['Customer_CustNum'])->orderBy('id')->first();
            }

            if ($existing) {
                $existing->update(['customer_code' => $customerCode] + $attributes);
                $updated++;
            } else {
                Customer::create(['customer_code' => $customerCode] + $attributes);
                $created++;
            }
            $bar->advance();
        }

        $bar->finish();
        $this->newLine(2);

        if ($dryRun) {
            $this->info("Dry-run selesai. {$total} record diproses, {$skipped} dilewati (tanpa Customer ID).");

            return self::SUCCESS;
        }

        $this->info("Sync selesai: {$created} dibuat, {$updated} diperbarui, {$skipped} dilewati.");

        if (! empty($unmatchedSalesReps)) {
            $unique = array_unique($unmatchedSalesReps);
            $this->warn(
                'Sales rep tidak ditemukan di tabel users untuk kode: ' . implode(', ', $unique)
            );
            Log::warning('SyncCustomersFromEpicor: sales rep tidak ditemukan', ['codes' => $unique]);
        }

        return self::SUCCESS;
    }

    /**
     * Coba resolve salesperson_id lokal dari kode/nama sales rep Epicor.
     * Mengembalikan null (tanpa error) kalau tidak ketemu, dan mencatat kode yang tidak match.
     */
    private function resolveSalespersonId(?string $code, ?string $name, array &$unmatched): ?int
    {
        $code = trim((string) $code);
        $name = trim((string) $name);

        if ($code === '' && $name === '') {
            return null;
        }

        // Prioritas 1: cocokkan lewat kolom salesperson_code (harus sama persis dengan kode sales rep di Epicor)
        if ($code !== '') {
            $user = User::where('salesperson_code', $code)->first();
            if ($user) {
                return $user->id;
            }
        }

        // Fallback: cocokkan lewat nama (kurang akurat, hanya jaga-jaga)
        if ($name !== '') {
            $user = User::where('name', $name)->first();
            if ($user) {
                return $user->id;
            }
        }

        if ($code !== '') {
            $unmatched[] = $code;
        }

        return null;
    }

    /** @return array<string, string> kode grup huruf kecil => nama grup di Epicor */
    private function groupNamesByCode(EpicorCustomerGroupService $groups): array
    {
        try {
            return collect($groups->all())
                ->mapWithKeys(fn($g) => [mb_strtolower((string) $g['code']) => (string) $g['name']])
                ->all();
        } catch (Throwable $e) {
            Log::warning('SyncCustomersFromEpicor: daftar Customer Group Epicor gagal dibaca, kode grup disimpan apa adanya', ['error' => $e->getMessage()]);

            return [];
        }
    }

    /** Customer Group disimpan sebagai nama (sama dengan dropdown New Lead), bukan kode Epicor. */
    private function groupLabel(array $row, array $groupNames): ?string
    {
        $code = trim((string) ($row['Customer_GroupCode'] ?? ''));
        if ($code === '') {
            return null;
        }
        $name = $groupNames[mb_strtolower($code)] ?? trim((string) ($row['CustGrup_GroupDesc'] ?? ''));

        return $name !== '' ? $name : $code;
    }
}