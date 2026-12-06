<?php

namespace Tests\Feature;

use App\Models\Customer;
use App\Models\Lead;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class CustomersBackfillCountryTest extends TestCase
{
    use RefreshDatabase;

    public function test_backfill_reports_and_saves_blank_country_from_the_lead(): void
    {
        $user = User::factory()->create(['role' => 'sales', 'active' => true]);
        $customer = Customer::create(['customer_code' => 'BF01', 'name' => 'BF', 'active' => true, 'country' => null, 'sync_status' => 'PENDING']);
        Lead::create([
            'business_name' => 'BF', 'customer_code' => 'bf01', 'customer_id' => $customer->id,
            'salesperson_id' => $user->id, 'register_date' => now()->toDateString(),
        ]);

        $this->artisan('customers:backfill-from-lead')->expectsOutputToContain('1 customer berubah')->assertSuccessful();
        $this->assertNull($customer->fresh()->country);

        $this->artisan('customers:backfill-from-lead --apply')->assertSuccessful();
        $this->assertSame('Indonesia', $customer->fresh()->country);
    }
}