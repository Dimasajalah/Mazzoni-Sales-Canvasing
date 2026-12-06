<?php

namespace Tests\Feature;

use App\Services\Epicor\EpicorClient;
use App\Services\Epicor\EpicorCustomerService;
use Mockery;
use Tests\TestCase;

class EpicorCariNilaiTest extends TestCase
{
    public function test_prints_table_and_column_that_hold_the_value(): void
    {
        $client = Mockery::mock(EpicorClient::class);
        $client->shouldReceive('callService')->with('Erp.BO.CustomerSvc', 'GetByID', ['custNum' => 7])->andReturn([
            'returnObj' => [
                'Customer' => [['CustID' => 'X1', 'Name' => 'A', 'Other' => '']],
                'CustomerUD' => [['NPWP_c' => '99.999.999.9']],
            ],
        ]);
        $svc = Mockery::mock(EpicorCustomerService::class);
        $svc->shouldReceive('findByCustId')->with('X1')->andReturn(['CustNum' => 7]);
        $this->app->instance(EpicorClient::class, $client);
        $this->app->instance(EpicorCustomerService::class, $svc);

        $this->artisan('epicor:cari-nilai', ['custId' => 'X1', 'nilai' => '99.999'])
            ->expectsOutputToContain('CustomerUD[0].NPWP_c')
            ->assertSuccessful();
    }
}