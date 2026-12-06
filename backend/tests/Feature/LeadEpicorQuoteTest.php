<?php

namespace Tests\Feature;

use App\Models\Lead;
use App\Models\LeadTask;
use App\Models\Quote;
use App\Models\TaskSet;
use App\Models\TaskTemplate;
use App\Models\User;
use App\Services\Epicor\EpicorQuoteHeaderService;
use App\Services\Epicor\EpicorQuoteService;
use App\Services\Epicor\EpicorSalesRepService;
use App\Services\LeadService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Mockery;
use Tests\TestCase;

/** Lead dari New Lead mendapat Quote Epicor setelah customer-nya ada di Epicor. */
class LeadEpicorQuoteTest extends TestCase
{
    use RefreshDatabase;

    private function fakeEpicor(?string $expectedSet): void
    {
        $quotes = Mockery::mock(EpicorQuoteService::class)->makePartial();
        $quotes->shouldReceive('createLeadQuote')
            ->andReturnUsing(function ($custId, $set) use ($expectedSet) {
                $this->assertSame('NEWLEAD01', $custId);
                $this->assertSame($expectedSet, $set);

                return ['quote_num' => 10050, 'current_stage' => 'LEAD', 'active_task_id' => null, 'task_set_id' => $set];
            });
        $this->app->instance(EpicorQuoteService::class, $quotes);

        $rep = Mockery::mock(EpicorSalesRepService::class);
        $rep->shouldReceive('codeForName')->andReturn(null);
        $this->app->instance(EpicorSalesRepService::class, $rep);

        $header = Mockery::mock(EpicorQuoteHeaderService::class);
        $header->shouldReceive('push')->andReturnNull();
        $header->shouldReceive('pull')->andReturnNull();
        $this->app->instance(EpicorQuoteHeaderService::class, $header);
    }

    private function lead(string $setCode, ?string $custNum): Lead
    {
        $user = User::factory()->create(['role' => 'sales', 'active' => true]);

        return Lead::create([
            'business_name' => 'Toko Baru', 'customer_code' => 'newlead01',
            'task_set_id' => TaskSet::where('code', $setCode)->firstOrFail()->id,
            'salesperson_id' => $user->id, 'register_date' => now()->toDateString(),
            'epicor_customer_num' => $custNum,
        ]);
    }

    public function test_b2c_lead_gets_epicor_quote_with_b2c_task_set(): void
    {
        $this->fakeEpicor('B2C');
        $lead = $this->lead('B2C', '77');

        $quote = app(LeadService::class)->ensureEpicorQuote($lead);

        $this->assertSame(10050, (int) $quote->epicor_quote_num);
        $this->assertSame($lead->id, $quote->lead_id);
        $this->assertSame(1, Quote::where('lead_id', $lead->id)->count());
    }

    public function test_b2b_lead_gets_epicor_quote_and_is_idempotent(): void
    {
        $this->fakeEpicor('B2B F');
        $lead = $this->lead('B2B', '77');

        $first = app(LeadService::class)->ensureEpicorQuote($lead);
        $again = app(LeadService::class)->ensureEpicorQuote($lead);

        $this->assertSame($first->id, $again->id);
        $this->assertSame(1, Quote::where('lead_id', $lead->id)->count());
    }

    public function test_existing_local_quote_without_number_gets_the_epicor_number(): void
    {
        $this->fakeEpicor('B2B F');
        $lead = $this->lead('B2B', '77');
        $local = app(\App\Services\QuoteService::class)->create(['lead_id' => $lead->id], [], User::find($lead->salesperson_id));

        $quote = app(LeadService::class)->ensureEpicorQuote($lead);

        $this->assertSame($local->id, $quote->id);
        $this->assertSame(10050, (int) $quote->epicor_quote_num);
        $this->assertSame(1, Quote::where('lead_id', $lead->id)->count());
    }

    public function test_nothing_is_created_before_the_customer_exists_in_epicor(): void
    {
        $this->fakeEpicor('B2B F');
        $lead = $this->lead('B2B', null);

        $this->assertNull(app(LeadService::class)->ensureEpicorQuote($lead));
        $this->assertSame(0, Quote::where('lead_id', $lead->id)->count());
    }

    public function test_sample_numbering_counts_only_give_sample_tasks(): void
    {
        $lead = $this->lead('B2C', null);
        $set = TaskSet::where('code', 'B2C')->firstOrFail();
        $make = function (string $code) use ($lead, $set) {
            $t = TaskTemplate::where('task_set_id', $set->id)->where('code', $code)->first();
            if (! $t) {
                $this->markTestSkipped("template {$code} belum ada di database uji");
            }

            return LeadTask::create([
                'lead_id' => $lead->id, 'task_template_id' => $t->id, 'seq' => $t->seq, 'name' => $t->name,
                'task_type' => $t->task_type, 'stage' => $t->stage, 'pipeline_step' => $t->pipeline_step,
            ])->fresh()->code;
        };

        $this->assertSame('GIVESMPL1', $make('GIVESMPL1'));
        $make('DELSMPL1');
        $make('FBSMPL1');
        $this->assertSame('GIVESMPL2', $make('GIVESMPL1'));
    }

    public function test_b2b_templates_follow_the_epicor_task_set_order(): void
    {
        $b2b = TaskSet::where('code', 'B2B')->firstOrFail();
        $codes = TaskTemplate::where('task_set_id', $b2b->id)->where('active', true)->orderBy('seq')->pluck('seq', 'code')->all();

        $this->assertSame(
            ['BRANDAW', 'VRFKSNOO', 'GIVESMPL1', 'DELSMPL1', 'FBSMPL1', 'GIVESMPL2', 'DELSMPL2', 'FBSMPL2', 'CREATEQ', 'SENDQ', 'QRSLT'],
            array_keys($codes)
        );
        $this->assertSame(['BRANDAW' => 20, 'VRFKSNOO' => 30, 'GIVESMPL1' => 40, 'CREATEQ' => 100, 'SENDQ' => 110, 'QRSLT' => 120], array_intersect_key($codes, array_flip(['BRANDAW', 'VRFKSNOO', 'GIVESMPL1', 'CREATEQ', 'SENDQ', 'QRSLT'])));
    }
    public function test_quote_is_made_when_customer_was_linked_before_lead_got_epicor_number(): void
    {
        $this->fakeEpicor('B2C');
        $lead = $this->lead('B2C', '77');
        $customer = \App\Models\Customer::create([
            'customer_code' => 'NEWLEAD01', 'name' => 'Toko Baru', 'active' => true,
            'epicor_customer_num' => null, 'sync_status' => 'FAILED',
        ]);
        $lead->update(['customer_id' => $customer->id]);

        $quote = app(LeadService::class)->ensureEpicorQuote($lead->fresh());

        $this->assertSame(10050, (int) $quote->epicor_quote_num);
        $customer->refresh();
        $this->assertSame('77', (string) $customer->epicor_customer_num);
        $this->assertSame('SYNCED', $customer->sync_status);
    }

    public function test_create_opportunity_is_refused_while_customer_has_no_epicor_number(): void
    {
        $this->fakeEpicor('B2C');
        $user = User::factory()->create(['role' => 'sales', 'active' => true]);
        $customer = \App\Models\Customer::create([
            'customer_code' => 'NEWLEAD01', 'name' => 'Toko Baru', 'active' => true,
            'epicor_customer_num' => null, 'sync_status' => 'PENDING',
        ]);

        try {
            app(LeadService::class)->create([
                'customer_id' => $customer->id,
                'task_set_id' => TaskSet::where('code', 'B2C')->firstOrFail()->id,
            ], $user);
            $this->fail('Harus ditolak');
        } catch (\Illuminate\Validation\ValidationException $e) {
            $this->assertArrayHasKey('epicor', $e->errors());
        }

        $this->assertSame(0, Lead::count());
    }

    public function test_create_opportunity_makes_quote_when_number_can_be_taken_from_earlier_lead(): void
    {
        $this->fakeEpicor('B2C');
        $earlier = $this->lead('B2C', '77');
        $customer = \App\Models\Customer::create([
            'customer_code' => 'NEWLEAD01', 'name' => 'Toko Baru', 'active' => true,
            'epicor_customer_num' => null, 'sync_status' => 'FAILED',
        ]);
        $earlier->update(['customer_id' => $customer->id]);
        $user = User::factory()->create(['role' => 'sales', 'active' => true]);

        $lead = app(LeadService::class)->create([
            'customer_id' => $customer->id,
            'task_set_id' => TaskSet::where('code', 'B2C')->firstOrFail()->id,
        ], $user);

        $this->assertSame(10050, (int) Quote::where('lead_id', $lead->id)->value('epicor_quote_num'));
        $this->assertSame('77', (string) $customer->fresh()->epicor_customer_num);
    }
}