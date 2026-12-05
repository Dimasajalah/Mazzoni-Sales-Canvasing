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
use Illuminate\Validation\ValidationException;
use Mockery;
use Tests\TestCase;

/** Task yang sudah selesai di Epicor tidak boleh membuat penyimpanan lokal gagal terus-menerus. */
class EpicorTaskAlreadyCompleteTest extends TestCase
{
    use RefreshDatabase;

    private function openTask(): LeadTask
    {
        $set = TaskSet::where('code', 'B2C')->firstOrFail();
        $tpl = TaskTemplate::where('task_set_id', $set->id)->where('code', 'JB2C')->firstOrFail();
        $lead = Lead::create(['business_name' => 'Toko Baru', 'customer_code' => 'tokobaru1', 'task_set_id' => $set->id]);
        Quote::forceCreate(['quote_number' => 'Q-TEST-1', 'lead_id' => $lead->id, 'epicor_quote_num' => '10054', 'entry_date' => now()->toDateString()]);

        return LeadTask::create([
            'lead_id' => $lead->id, 'task_template_id' => $tpl->id, 'seq' => $tpl->seq, 'code' => $tpl->code,
            'name' => $tpl->name, 'task_type' => $tpl->task_type, 'stage' => $tpl->stage, 'pipeline_step' => $tpl->pipeline_step ?? 'journey', 'status' => LeadTask::OPEN,
        ]);
    }

    private function service(array $list, bool $expectUpdate): EpicorTaskService
    {
        $client = Mockery::mock(EpicorClient::class);
        $client->shouldReceive('callService')
            ->with('Erp.BO.TaskSvc', 'GetList', Mockery::any())
            ->andReturn(['returnObj' => ['TaskList' => $list]]);
        if (! $expectUpdate) {
            $client->shouldNotReceive('callService')->with('Erp.BO.TaskSvc', 'Update', Mockery::any());
        }

        return new EpicorTaskService($client);
    }

    public function test_task_already_completed_in_epicor_is_accepted(): void
    {
        $task = $this->openTask();
        $svc = $this->service([['TaskID' => 'JB2C', 'TaskSeqNum' => 1, 'Complete' => true]], false);

        $svc->completeForLeadTask($task, 'NEXT', 'TRTK', null, null, 'VRFKSNOO');

        $this->addToAssertionCount(1);
    }

    public function test_task_missing_in_epicor_still_fails(): void
    {
        $task = $this->openTask();
        $svc = $this->service([], false);

        $this->expectException(ValidationException::class);
        $svc->completeForLeadTask($task, 'NEXT', 'TRTK', null, null, 'VRFKSNOO');
    }
}