<?php

namespace Tests\Feature;

use App\Models\Customer;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class CustomersCekCountryTest extends TestCase
{
    use RefreshDatabase;

    public function test_counts_customers_with_blank_country_without_changing_anything(): void
    {
        Customer::create(['customer_code' => 'A1', 'name' => 'A', 'active' => true, 'country' => 'Indonesia', 'sync_status' => 'SYNCED']);
        Customer::create(['customer_code' => 'B2', 'name' => 'B', 'active' => true, 'country' => null, 'sync_status' => 'SYNCED']);

        $this->artisan('customers:cek-country')
            ->expectsOutputToContain('Country kosong: 1')
            ->assertSuccessful();

        $this->assertNull(Customer::where('customer_code', 'B2')->value('country'));
    }
}