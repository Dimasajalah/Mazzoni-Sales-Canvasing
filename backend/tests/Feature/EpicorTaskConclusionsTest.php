<?php

namespace Tests\Feature;

use App\Models\Lead;
use App\Models\LeadTask;
use App\Models\Quote;
use App\Models\TaskSet;
use App\Models\TaskTemplate;
use App\Services\Epicor\EpicorClient;
use App\Services\Epicor\EpicorTaskService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Mockery;
use Tests\TestCase;

/** Pilihan Conclusion task mengikuti Task.ConclusionList di Epicor (format "KODE`Desk~KODE`Desk"). */
class EpicorTaskConclusionsTest extends TestCase
{
    use RefreshDatabase;

    private int $n = 0;

    private function openTask(bool $withQuote = true): LeadTask
    {
        $this->n++;
        $set = TaskSet::where('code', 'B2C')->firstOrFail();
        $tpl = TaskTemplate::where('task_set_id', $set->id)->where('code', 'JB2C')->firstOrFail();
        $lead = Lead::create(['business_name' => 'Toko Baru', 'customer_code' => 'tokobaru' . $this->n, 'task_set_id' => $set->id]);
        if ($withQuote) {
            Quote::forceCreate(['quote_number' => 'Q-TEST-' . $this->n, 'lead_id' => $lead->id, 'epicor_quote_num' => '10054', 'entry_date' => now()->toDateString()]);
        }

        return LeadTask::create([
            'lead_id' => $lead->id, 'task_template_id' => $tpl->id, 'seq' => $tpl->seq, 'code' => $tpl->code,
            'name' => $tpl->name, 'task_type' => $tpl->task_type, 'stage' => $tpl->stage, 'pipeline_step' => $tpl->pipeline_step ?? 'journey', 'status' => LeadTask::OPEN,
        ]);
    }

    private function service(?string $conclusionList): EpicorTaskService
    {
        $client = Mockery::mock(EpicorClient::class);
        $client->shouldReceive('callService')
            ->with('Erp.BO.TaskSvc', 'GetList', Mockery::any())
            ->andReturn(['returnObj' => ['TaskList' => [['TaskID' => 'JB2C', 'TaskSeqNum' => 1, 'Complete' => false]]]]);
        $client->shouldReceive('callService')
            ->with('Erp.BO.TaskSvc', 'GetByID', Mockery::any())
            ->andReturn(['returnObj' => ['Task' => [['ConclusionList' => $conclusionList]]]]);

        return new EpicorTaskService($client);
    }

    public function test_single_next_choice_is_parsed(): void
    {
        $this->assertSame(['NEXT'], $this->service('NEXT`Next')->conclusionsForLeadTask($this->openTask()));
    }

    public function test_win_and_lose_choices_are_parsed(): void
    {
        $this->assertSame(['WIN', 'LOSE'], $this->service('WIN`Win~LOSE`Lose')->conclusionsForLeadTask($this->openTask()));
    }

    public function test_unknown_when_list_empty_or_no_quote(): void
    {
        $this->assertNull($this->service('')->conclusionsForLeadTask($this->openTask()));
        $this->assertNull($this->service('NEXT`Next')->conclusionsForLeadTask($this->openTask(false)));
    }

    public function test_unknown_when_epicor_fails(): void
    {
        $client = Mockery::mock(EpicorClient::class);
        $client->shouldReceive('callService')->andThrow(new \RuntimeException('Epicor mati'));

        $this->assertNull((new EpicorTaskService($client))->conclusionsForLeadTask($this->openTask()));
    }
}