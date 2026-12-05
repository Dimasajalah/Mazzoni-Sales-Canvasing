<?php

namespace Tests\Feature;

use App\Services\Epicor\EpicorClient;
use App\Services\Epicor\EpicorReasonService;
use Illuminate\Support\Facades\Cache;
use Mockery;
use Tests\TestCase;

/** Reason Code task mengikuti master Epicor: Next = tipe T, Win = W, Lose = L. */
class EpicorTaskReasonTest extends TestCase
{
    private function service(string $expectedType, array $rows): EpicorReasonService
    {
        $client = Mockery::mock(EpicorClient::class);
        $client->shouldReceive('callService')
            ->once()
            ->with('Erp.BO.ReasonSvc', 'GetList', Mockery::on(fn ($b) => str_contains($b['whereClause'], "'{$expectedType}'")))
            ->andReturn(['returnObj' => ['ReasonList' => $rows]]);

        return new EpicorReasonService($client);
    }

    public function test_next_reads_type_t_with_code_and_description_labels(): void
    {
        $svc = $this->service('T', [
            ['ReasonCode' => 'TERTARIK', 'Description' => 'TERTARIK'],
            ['ReasonCode' => 'SMPLC', 'Description' => 'Sample Cocok'],
        ]);

        $this->assertSame([
            ['value' => 'TERTARIK', 'label' => 'TERTARIK'],
            ['value' => 'SMPLC', 'label' => 'SMPLC — Sample Cocok'],
        ], $svc->forConclusion('NEXT'));
    }

    public function test_win_and_lose_use_types_w_and_l(): void
    {
        $this->assertSame('INT', $this->service('W', [['ReasonCode' => 'INT', 'Description' => 'Interest']])->forConclusion('WIN')[0]['value']);
        $this->assertSame('BRAND', $this->service('L', [['ReasonCode' => 'BRAND', 'Description' => 'BRAND']])->forConclusion('LOSE')[0]['value']);
    }

    public function test_is_valid_only_accepts_codes_in_epicor_master(): void
    {
        Cache::forget('epicor.reasons.NEXT');
        $svc = $this->service('T', [['ReasonCode' => 'SMPLDEL', 'Description' => 'Sample Diberikan']]);

        $this->assertTrue($svc->isValid('NEXT', 'SMPLDEL'));
        $this->assertFalse($svc->isValid('NEXT', 'Sample Cocok'));
        Cache::forget('epicor.reasons.NEXT');
    }
}