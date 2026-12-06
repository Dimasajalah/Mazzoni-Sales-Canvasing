<?php

namespace Tests\Feature;

use App\Models\Customer;
use App\Services\Epicor\EpicorClient;
use App\Services\Epicor\EpicorCustomerGroupService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Mockery;
use Tests\TestCase;

class SyncCustomersGroupNameTest extends TestCase
{
    use RefreshDatabase;

    private function sync(array $rows, array $groups): void
    {
        $client = Mockery::mock(EpicorClient::class);
        $rows = array_map(fn($r) => $r + ['Customer_EMailAddress' => '', 'Customer_City' => null, 'Customer_PhoneNum' => null], $rows);
        $client->shouldReceive('getBaq')->andReturn($rows);
        $this->app->instance(EpicorClient::class, $client);

        $svc = Mockery::mock(EpicorCustomerGroupService::class);
        $svc->shouldReceive('all')->andReturn($groups);
        $this->app->instance(EpicorCustomerGroupService::class, $svc);

        $this->artisan('epicor:sync-customers')->assertSuccessful();
    }

    public function test_group_code_is_stored_as_group_name(): void
    {
        $this->sync(
            [
                ['Customer_CustID' => 'C1', 'Customer_Name' => 'Satu', 'Customer_GroupCode' => 'HIN'],
                ['Customer_CustID' => 'C2', 'Customer_Name' => 'Dua', 'Customer_GroupCode' => 'ZZZ', 'CustGrup_GroupDesc' => 'Grup Baru'],
                ['Customer_CustID' => 'C3', 'Customer_Name' => 'Tiga', 'Customer_GroupCode' => 'QQQ'],
                ['Customer_CustID' => 'C4', 'Customer_Name' => 'Empat', 'Customer_GroupCode' => ''],
            ],
            [['code' => 'HIN', 'name' => 'Home Industry', 'sales_cat' => '']],
        );

        $this->assertSame('Home Industry', Customer::where('customer_code', 'C1')->value('customer_group'));
        $this->assertSame('Grup Baru', Customer::where('customer_code', 'C2')->value('customer_group'));
        $this->assertSame('QQQ', Customer::where('customer_code', 'C3')->value('customer_group'));
        $this->assertNull(Customer::where('customer_code', 'C4')->value('customer_group'));
    }
}