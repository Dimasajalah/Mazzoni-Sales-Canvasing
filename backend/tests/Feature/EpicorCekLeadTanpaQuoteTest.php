<?php

namespace Tests\Feature;

use App\Models\Lead;
use App\Models\Quote;
use App\Models\TaskSet;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class EpicorCekLeadTanpaQuoteTest extends TestCase
{
    use RefreshDatabase;

    public function test_lists_only_leads_without_epicor_quote_and_changes_nothing(): void
    {
        $user = User::factory()->create(['role' => 'sales', 'active' => true]);
        $set = TaskSet::where('code', 'B2C')->firstOrFail();
        $make = fn (string $code, ?string $num) => Lead::create([
            'business_name' => 'Toko ' . $code, 'customer_code' => $code, 'task_set_id' => $set->id,
            'salesperson_id' => $user->id, 'register_date' => now()->toDateString(), 'epicor_customer_num' => $num,
        ]);
        $withQuote = $make('A1', '10');
        Quote::create(['quote_number' => 'Q-T1', 'entry_date' => now()->toDateString(), 'lead_id' => $withQuote->id, 'epicor_quote_num' => 10001, 'sync_status' => 'SYNCED']);
        $make('B2', '11');
        $make('C3', null);

        $this->artisan('epicor:cek-lead-tanpa-quote')
            ->expectsOutputToContain('2 Lead belum punya Quote Epicor.')
            ->assertSuccessful();

        $this->assertSame(1, Quote::count());
    }
}