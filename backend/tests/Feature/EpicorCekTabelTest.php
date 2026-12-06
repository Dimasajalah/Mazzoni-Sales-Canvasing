<?php

namespace Tests\Feature;

use App\Services\Epicor\EpicorClient;
use Mockery;
use Tests\TestCase;

class EpicorCekTabelTest extends TestCase
{
    public function test_lists_tables_and_matching_columns_without_writing(): void
    {
        $client = Mockery::mock(EpicorClient::class);
        $client->shouldReceive('callService')->with('Erp.BO.CustomerSvc', 'GetList', Mockery::any())
            ->andReturn(['returnObj' => ['CustomerList' => [['CustNum' => 9, 'CustID' => 'C1']]]]);
        $client->shouldReceive('callService')->with('Erp.BO.CustomerSvc', 'GetByID', ['custNum' => 9])
            ->andReturn(['returnObj' => [
                'Customer' => [['CustID' => 'C1', 'Name' => 'X']],
                'CustomerExt' => [['Csfid_Customer_NITKU' => '123']],
            ]]);
        $this->app->instance(EpicorClient::class, $client);

        $this->artisan('epicor:cek-tabel', ['custId' => 'C1'])
            ->expectsOutputToContain('Customer: 1 baris')
            ->expectsOutputToContain('CustomerExt: 1 baris')
            ->expectsOutputToContain('Csfid_Customer_NITKU = "123"')
            ->assertSuccessful();
    }
}