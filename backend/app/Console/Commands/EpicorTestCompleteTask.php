<?php

namespace App\Console\Commands;

use App\Services\Epicor\EpicorClient;
use Illuminate\Console\Command;

class EpicorTestCompleteTask extends Command
{
    protected $signature = 'epicor:test-complete-task {quoteNum} {taskId} {taskSeq} {--reason=TERTARIK} {--status=Approve} {--comment=} {--confirm}';

    protected $description = 'Uji: selesaikan Task Quote di Epicor (TaskSvc). Tanpa --confirm hanya pratinjau.';

    private function keys(): array
    {
        return [
            'relatedToFile' => 'QuoteHed',
            'key1' => (string) $this->argument('quoteNum'),
            'key2' => '',
            'key3' => '',
            'taskID' => (string) $this->argument('taskId'),
            'taskSeqNum' => (int) $this->argument('taskSeq'),
        ];
    }

    public function handle(EpicorClient $client): int
    {
        $ds = $client->callService('Erp.BO.TaskSvc', 'GetByID', $this->keys())['returnObj'] ?? null;
        if (empty($ds['Task'][0])) {
            $this->error('Task tidak ditemukan.');

            return self::FAILURE;
        }

        $ds['Task'][0]['Complete'] = true;
        $ds['Task'][0]['CompleteDate'] = now()->format('Y-m-d');
        $ds['Task'][0]['PercentComplete'] = 100;
        $ds['Task'][0]['Conclusion'] = 'NEXT';
        $ds['Task'][0]['ReasonCode'] = (string) $this->option('reason');
        $ds['Task'][0]['StatusCode'] = (string) $this->option('status');
        $ds['Task'][0]['TaskComment'] = (string) $this->option('comment');
        $ds['Task'][0]['RowMod'] = 'U';

        $this->table(['Field', 'Nilai'], collect(['Complete', 'CompleteDate', 'Conclusion', 'ReasonCode', 'StatusCode', 'TaskComment', 'RowMod'])
            ->map(fn ($f) => [$f, var_export($ds['Task'][0][$f], true)])->all());

        if (! $this->option('confirm')) {
            $this->warn('Pratinjau saja. Tambahkan --confirm untuk mengirim Update ke Epicor.');

            return self::SUCCESS;
        }

        $client->callService('Erp.BO.TaskSvc', 'Update', ['ds' => $ds]);

        $after = $client->callService('Erp.BO.TaskSvc', 'GetByID', $this->keys())['returnObj']['Task'][0] ?? [];
        $this->info('Setelah Update:');
        $this->table(['Field', 'Nilai'], collect(['Complete', 'CompleteDate', 'Conclusion', 'ReasonCode', 'StatusCode', 'CurrentStage', 'NextStage'])
            ->map(fn ($f) => [$f, var_export($after[$f] ?? null, true)])->all());

        $list = $client->callService('Erp.BO.TaskSvc', 'GetList', [
            'whereClause' => "Key1 = '" . $this->argument('quoteNum') . "'",
            'pageSize' => 20,
            'absolutePage' => 1,
        ])['returnObj']['TaskList'] ?? [];
        $this->info('Semua Task pada Quote ini:');
        $this->table(['TaskID', 'Seq', 'Complete', 'CurrentStage'], collect($list)
            ->map(fn ($t) => [$t['TaskID'], $t['TaskSeqNum'], var_export($t['Complete'] ?? null, true), $t['CurrentStage'] ?? ''])->all());

        return self::SUCCESS;
    }
}