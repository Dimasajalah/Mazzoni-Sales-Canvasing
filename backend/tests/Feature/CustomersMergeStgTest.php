<?php

namespace Tests\Feature;

use App\Models\Customer;
use App\Models\Lead;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class CustomersMergeStgTest extends TestCase
{
    use RefreshDatabase;

    private function makePair(): array
    {
        $keep = Customer::create(['customer_code' => 'TESNIK01', 'name' => 'TES NIK', 'epicor_customer_num' => '17958', 'active' => true]);
        $dup = Customer::create(['customer_code' => 'CUST-STG-2026-000031', 'name' => 'TES NIK', 'epicor_customer_num' => '17958', 'nik_pic' => '9065560987693421', 'active' => true]);
        $lead = Lead::create(['business_name' => 'TES NIK', 'customer_code' => 'TESNIK01', 'customer_id' => $dup->id]);

        return [$keep, $dup, $lead];
    }

    public function test_dry_run_changes_nothing(): void
    {
        [, $dup, $lead] = $this->makePair();

        $this->artisan('customers:merge-stg')->assertSuccessful();

        $this->assertNotNull(Customer::find($dup->id));
        $this->assertSame($dup->id, $lead->fresh()->customer_id);
    }

    public function test_apply_moves_links_and_removes_duplicate(): void
    {
        [$keep, $dup, $lead] = $this->makePair();

        $this->artisan('customers:merge-stg', ['--apply' => true])->assertSuccessful();

        $this->assertNull(Customer::find($dup->id));
        $this->assertSame($keep->id, $lead->fresh()->customer_id);
        $this->assertSame('9065560987693421', $keep->fresh()->nik_pic);
    }
}