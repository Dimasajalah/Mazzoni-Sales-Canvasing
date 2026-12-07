<?php

namespace Tests\Feature;

use App\Models\Customer;
use App\Services\Epicor\EpicorClient;
use App\Services\Epicor\EpicorCustomerGroupService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Mockery;
use Tests\TestCase;

class SyncCustomersNpwpTest extends TestCase
{
    use RefreshDatabase;

    public function test_npwp_is_read_from_epicor_resale_id_without_wiping_local_value(): void
    {
        Customer::create(['customer_code' => 'C2', 'name' => 'Dua', 'active' => true, 'npwp' => '77.777.777.7-777.777', 'sync_status' => 'SYNCED']);

        $rows = array_map(fn($r) => $r + ['Customer_EMailAddress' => '', 'Customer_City' => null, 'Customer_PhoneNum' => null], [
            ['Customer_CustID' => 'C1', 'Customer_Name' => 'Satu', 'Customer_ResaleID' => ' 11.111.111.1-111.111 '],
            ['Customer_CustID' => 'C2', 'Customer_Name' => 'Dua', 'Customer_ResaleID' => ''],
            ['Customer_CustID' => 'C3', 'Customer_Name' => 'Tiga', 'Customer_ResaleID' => ''],
        ]);
        $client = Mockery::mock(EpicorClient::class);
        $client->shouldReceive('getBaq')->andReturn($rows);
        $this->app->instance(EpicorClient::class, $client);
        $groups = Mockery::mock(EpicorCustomerGroupService::class);
        $groups->shouldReceive('all')->andReturn([]);
        $this->app->instance(EpicorCustomerGroupService::class, $groups);

        $this->artisan('epicor:sync-customers')->assertSuccessful();

        $this->assertSame('11.111.111.1-111.111', Customer::where('customer_code', 'C1')->value('npwp'));
        $this->assertSame('77.777.777.7-777.777', Customer::where('customer_code', 'C2')->value('npwp'));
        $this->assertNull(Customer::where('customer_code', 'C3')->value('npwp'));
    }
}