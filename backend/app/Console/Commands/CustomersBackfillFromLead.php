<?php
// backend/app/Console/Commands/CustomersBackfillFromLead.php
namespace App\Console\Commands;

use App\Models\Customer;
use App\Models\Lead;
use App\Services\LeadService;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

class CustomersBackfillFromLead extends Command
{
    /**
     * php artisan customers:backfill-from-lead
     * php artisan customers:backfill-from-lead --apply
     * Tanpa --apply hanya menampilkan apa yang akan berubah (semua perubahan di-rollback).
     */
    protected $signature = 'customers:backfill-from-lead {--apply : Simpan perubahan}';

    protected $description = 'Salin potensi nilai, foto toko, tanggal daftar, NPWP, Country dan Journey Task Set dari lead ke customer yang sudah ada';

    public function handle(LeadService $service): int
    {
        $apply = (bool) $this->option('apply');
        $changed = 0;

        $customerIds = Lead::query()->whereNotNull('customer_id')->distinct()->pluck('customer_id');

        foreach (Customer::query()->whereIn('id', $customerIds)->orderBy('id')->get() as $customer) {
            $before = $customer->only([
                'estimated_potential_value', 'store_photo_path', 'register_date', 'npwp', 'nitku', 'journey_task_set', 'country',
            ]);

            DB::beginTransaction();
            try {
                $leads = Lead::query()->with('taskSet')->where('customer_id', $customer->id)->orderBy('id')->get();
                foreach ($leads as $lead) {
                    $service->fillCustomerFromLead($customer, $lead);
                }
                $after = $customer->fresh()->only(array_keys($before));
                $diff = array_filter($after, fn ($v, $k) => (string) $v !== (string) $before[$k], ARRAY_FILTER_USE_BOTH);

                if ($diff !== []) {
                    $changed++;
                    $this->line("{$customer->customer_code} (id {$customer->id}) {$customer->name}: " . implode(', ', array_keys($diff)));
                }

                if ($apply) {
                    DB::commit();
                } else {
                    DB::rollBack();
                }
            } catch (\Throwable $e) {
                DB::rollBack();
                $this->error("{$customer->customer_code}: " . $e->getMessage());
            }
        }

        $this->info(($apply ? 'Disimpan' : 'Dry-run (belum disimpan)') . ": {$changed} customer berubah");

        return self::SUCCESS;
    }
}