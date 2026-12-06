<?php

namespace Tests\Feature;

use App\Models\Customer;
use App\Models\Lead;
use App\Models\User;
use App\Services\Epicor\EpicorClient;
use App\Services\Epicor\EpicorCustomerGroupService;
use App\Services\Epicor\EpicorCustomerService;
use App\Services\Epicor\EpicorSalesRepService;
use App\Services\LeadService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Mockery;
use Tests\TestCase;

/** Customer yang dibentuk dari lead membawa NIK, Salesperson, Territory, Kelurahan/Kecamatan, dan nilai dari Epicor. */
class CustomerFromLeadEpicorTest extends TestCase
{
    use RefreshDatabase;

    private function lead(?string $custNum): Lead
    {
        $user = User::factory()->create(['role' => 'sales', 'active' => true, 'name' => 'Anisa Nur']);

        return Lead::create([
            'business_name' => 'Toko Maju', 'customer_code' => 'tkmaju01', 'ktp' => '3374010101010001',
            'address' => 'Jl. Melati 5, Tlogosari, KEC. Pedurungan, Semarang, Jawa Tengah 50192, Indonesia',
            'task_set_id' => null, 'salesperson_id' => $user->id, 'register_date' => now()->toDateString(),
            'epicor_customer_num' => $custNum,
        ]);
    }

    private function fakeEpicor(?array $row): void
    {
        $svc = Mockery::mock(EpicorCustomerService::class, [Mockery::mock(EpicorClient::class), Mockery::mock(EpicorCustomerGroupService::class)])->makePartial();
        $svc->shouldReceive('fetch')->andReturn($row);
        $this->app->instance(EpicorCustomerService::class, $svc);
    }

    public function test_customer_from_lead_gets_nik_salesperson_territory_and_split_address(): void
    {
        $this->fakeEpicor(null);
        $customer = app(LeadService::class)->ensureCustomer($this->lead(null));

        $this->assertSame('3374010101010001', $customer->nik_pic);
        $this->assertSame('Anisa Nur', $customer->salesperson_name);
        $this->assertSame(config('epicor_customer.defaults.TerritoryID'), $customer->territory);
        $this->assertSame('TLOGOSARI', $customer->kelurahan);
        $this->assertSame('PEDURUNGAN', $customer->kecamatan);
    }

    public function test_values_filled_by_epicor_are_copied_to_the_customer(): void
    {
        $this->fakeEpicor(['CreditHold' => true, 'TerritoryID' => 'JBD09', 'Address2' => 'KEL EPICOR', 'Address3' => 'KEC EPICOR', 'Zip' => '50192', 'NIKNum_c' => '9999']);
        $customer = app(LeadService::class)->ensureCustomer($this->lead('77'));

        $this->assertTrue($customer->credit_hold);
        $this->assertSame('JBD09', $customer->territory);
        $this->assertSame('KEL EPICOR', $customer->kelurahan);
        $this->assertSame('KEC EPICOR', $customer->kecamatan);
        $this->assertSame('9999', $customer->nik_pic);
    }

    public function test_potential_value_photo_register_date_and_npwp_are_copied_from_the_lead(): void
    {
        $this->fakeEpicor(null);
        $lead = $this->lead(null);
        $lead->update(['estimated_value' => 2500000, 'store_photo_path' => 'leads/foto.jpg', 'npwp' => '12.345.678.9-012.000']);

        $customer = app(LeadService::class)->ensureCustomer($lead->fresh());

        $this->assertEquals(2500000, $customer->estimated_potential_value);
        $this->assertSame('leads/foto.jpg', $customer->store_photo_path);
        $this->assertNotNull($customer->store_photo_taken_at);
        $this->assertSame('12.345.678.9-012.000', $customer->npwp);
        $this->assertNotNull($customer->register_date);
    }

    public function test_synced_customer_keeps_its_own_values_and_only_blanks_are_filled(): void
    {
        $this->fakeEpicor(null);
        $synced = Customer::create(['customer_code' => 'TKMAJU01', 'name' => 'TOKO MAJU', 'epicor_customer_num' => '17958', 'npwp' => '11.111', 'active' => true]);
        $lead = $this->lead('17958');
        $lead->update(['estimated_value' => 900000, 'npwp' => '99.999']);

        app(LeadService::class)->ensureCustomer($lead->fresh());

        $this->assertEquals(900000, $synced->fresh()->estimated_potential_value);
        $this->assertSame('11.111', $synced->fresh()->npwp);
    }

    public function test_journey_task_set_follows_the_lead_task_set(): void
    {
        $this->fakeEpicor(null);
        $lead = $this->lead(null);
        $lead->update(['task_set_id' => \App\Models\TaskSet::where('code', 'B2C')->firstOrFail()->id]);

        $customer = app(LeadService::class)->ensureCustomer($lead->fresh());

        $this->assertSame(strtoupper(\App\Models\TaskSet::where('code', 'B2C')->value('name')), $customer->journey_task_set);
        $this->assertFalse((bool) $customer->is_b2b);
    }

    public function test_lead_links_to_the_customer_already_synced_from_epicor(): void
    {
        $this->fakeEpicor(null);
        $synced = Customer::create(['customer_code' => 'TKMAJU01', 'name' => 'TOKO MAJU', 'epicor_customer_num' => '17958', 'sync_status' => 'SYNCED', 'active' => true]);
        $lead = $this->lead('17958');

        $customer = app(LeadService::class)->ensureCustomer($lead);

        $this->assertSame($synced->id, $customer->id);
        $this->assertSame($synced->id, $lead->fresh()->customer_id);
        $this->assertSame(1, Customer::count());
    }

    public function test_epicor_payload_carries_the_nik(): void
    {
        $rep = Mockery::mock(EpicorSalesRepService::class);
        $rep->shouldReceive('codeForName')->andReturn(null);
        $this->app->instance(EpicorSalesRepService::class, $rep);
        $groups = Mockery::mock(EpicorCustomerGroupService::class);
        $groups->shouldReceive('all')->andReturn([]);

        $svc = new EpicorCustomerService(Mockery::mock(EpicorClient::class), $groups);
        $payload = $svc->payload(new Customer(['customer_code' => 'TKMAJU01', 'name' => 'Toko Maju', 'nik_pic' => '3374010101010001']));

        $this->assertSame('3374010101010001', $payload['NIKNum_c']);
    }

    public function test_country_is_copied_from_the_lead_and_defaults_to_indonesia(): void
    {
        $this->fakeEpicor(null);
        $lead = $this->lead(null);
        $lead->update(['country' => 'Malaysia']);
        $customer = app(LeadService::class)->ensureCustomer($lead->fresh());
        $this->assertSame('Malaysia', $customer->country);

        $bare = \App\Models\Customer::create(['customer_code' => 'KOSONG01', 'name' => 'Kosong', 'active' => true, 'sync_status' => 'SYNCED']);
        $lead->update(['customer_id' => $bare->id, 'country' => 'Indonesia']);
        app(LeadService::class)->fillCustomerFromLead($bare, $lead->fresh());
        $this->assertSame('Indonesia', $bare->fresh()->country);
    }

    public function test_epicor_payload_carries_npwp_as_resale_id_and_retries_without_it_when_rejected(): void
    {
        $rep = Mockery::mock(EpicorSalesRepService::class);
        $rep->shouldReceive('codeForName')->andReturn(null);
        $this->app->instance(EpicorSalesRepService::class, $rep);
        $groups = Mockery::mock(EpicorCustomerGroupService::class);
        $groups->shouldReceive('all')->andReturn([]);

        $customer = new Customer(['customer_code' => 'TKMAJU01', 'name' => 'Toko Maju', 'npwp' => ' 99.999.999.9-999.999 ']);
        $client = Mockery::mock(EpicorClient::class);
        $svc = new EpicorCustomerService($client, $groups);
        $this->assertSame('99.999.999.9-999.999', $svc->payload($customer)['ResaleID']);
        $this->assertArrayNotHasKey('ResaleID', $svc->payload(new Customer(['customer_code' => 'TKMAJU02', 'name' => 'Tanpa Npwp'])));

        $calls = [];
        $client->shouldReceive('callService')->with('Erp.BO.CustomerSvc', 'GetList', Mockery::any())->andReturn(['returnObj' => ['CustomerList' => []]]);
        $client->shouldReceive('callService')->with('Erp.BO.CustomerSvc', 'Customers', Mockery::any())->andReturnUsing(function ($s, $m, $body) use (&$calls) {
            $calls[] = array_key_exists('ResaleID', $body);
            if (count($calls) === 1) {
                throw new \RuntimeException('ditolak');
            }

            return ['CustNum' => 321];
        });

        $this->assertSame(321, $svc->create($customer)['custNum']);
        $this->assertSame([true, false], $calls);
    }

    public function test_customer_built_from_a_new_lead_carries_npwp_and_country_to_the_epicor_payload(): void
    {
        $rep = Mockery::mock(EpicorSalesRepService::class);
        $rep->shouldReceive('codeForName')->andReturn(null);
        $this->app->instance(EpicorSalesRepService::class, $rep);
        $groups = Mockery::mock(EpicorCustomerGroupService::class);
        $groups->shouldReceive('all')->andReturn([]);

        $lead = $this->lead(null);
        $lead->update(['npwp' => '11.111.111.1-111.111']);
        $customer = app(LeadService::class)->epicorCustomerFromLead($lead->fresh());
        $payload = (new EpicorCustomerService(Mockery::mock(EpicorClient::class), $groups))->payload($customer);

        $this->assertSame('11.111.111.1-111.111', $payload['ResaleID']);
        $this->assertSame('Indonesia', $payload['Country']);
    }

    public function test_nitku_is_sent_to_epicor_and_dropped_on_retry_when_rejected(): void
    {
        $rep = Mockery::mock(EpicorSalesRepService::class);
        $rep->shouldReceive('codeForName')->andReturn(null);
        $this->app->instance(EpicorSalesRepService::class, $rep);
        $groups = Mockery::mock(EpicorCustomerGroupService::class);
        $groups->shouldReceive('all')->andReturn([]);

        $customer = new Customer(['customer_code' => 'TKMAJU01', 'name' => 'Toko Maju', 'nitku' => ' 0123456789012345000000 ']);
        $client = Mockery::mock(EpicorClient::class);
        $svc = new EpicorCustomerService($client, $groups);
        $this->assertSame('0123456789012345000000', $svc->payload($customer)['Csfid_Customer_NITKU']);
        $this->assertArrayNotHasKey('Csfid_Customer_NITKU', $svc->payload(new Customer(['customer_code' => 'TKMAJU02', 'name' => 'Tanpa Nitku'])));

        $calls = [];
        $client->shouldReceive('callService')->with('Erp.BO.CustomerSvc', 'GetList', Mockery::any())->andReturn(['returnObj' => ['CustomerList' => []]]);
        $client->shouldReceive('callService')->with('Erp.BO.CustomerSvc', 'Customers', Mockery::any())->andReturnUsing(function ($s, $m, $body) use (&$calls) {
            $calls[] = array_key_exists('Csfid_Customer_NITKU', $body);
            if (count($calls) === 1) {
                throw new \RuntimeException('ditolak');
            }

            return ['CustNum' => 322];
        });

        $this->assertSame(322, $svc->create($customer)['custNum']);
        $this->assertSame([true, false], $calls);
    }

    public function test_nitku_from_new_lead_reaches_the_customer_and_the_epicor_payload(): void
    {
        $rep = Mockery::mock(EpicorSalesRepService::class);
        $rep->shouldReceive('codeForName')->andReturn(null);
        $this->app->instance(EpicorSalesRepService::class, $rep);
        $groups = Mockery::mock(EpicorCustomerGroupService::class);
        $groups->shouldReceive('all')->andReturn([]);

        $this->fakeEpicor(null);
        $lead = $this->lead(null);
        $lead->update(['nitku' => '5555555555555555000000']);
        $this->assertSame('5555555555555555000000', app(LeadService::class)->ensureCustomer($lead->fresh())->nitku);

        $built = app(LeadService::class)->epicorCustomerFromLead($lead->fresh());
        $payload = (new EpicorCustomerService(Mockery::mock(EpicorClient::class), $groups))->payload($built);
        $this->assertSame('5555555555555555000000', $payload['Csfid_Customer_NITKU']);
    }
}