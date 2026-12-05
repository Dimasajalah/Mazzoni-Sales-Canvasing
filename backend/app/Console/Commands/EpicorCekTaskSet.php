<?php
// backend/app/Console/Commands/EpicorCekTaskSet.php
namespace App\Console\Commands;

use App\Services\Epicor\EpicorClient;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Throwable;

class EpicorCekTaskSet extends Command
{
    /**
     * php artisan epicor:cek-task-set 10041 10045
     * Hanya membaca. Tidak mengubah apa pun di Epicor maupun di database lokal.
     */
    protected $signature = 'epicor:cek-task-set {quotes* : QuoteNum di Epicor, mis. 10041 10045}';

    protected $description = 'Baca saja: daftar Task tiap Quote di Epicor, isi Task Set-nya, dan template task lokal B2B/B2C';

    public function handle(EpicorClient $client): int
    {
        $sets = [];

        foreach ((array) $this->argument('quotes') as $quote) {
            $quote = (int) $quote;
            $this->info("Quote {$quote} di Epicor");

            try {
                $list = $client->callService('Erp.BO.TaskSvc', 'GetList', [
                    'whereClause' => "Key1 = '{$quote}'",
                    'pageSize' => 100,
                    'absolutePage' => 1,
                ])['returnObj']['TaskList'] ?? [];
            } catch (Throwable $e) {
                $this->error($e->getMessage());

                continue;
            }

            usort($list, fn($a, $b) => (int) ($a['TaskSeqNum'] ?? 0) <=> (int) ($b['TaskSeqNum'] ?? 0));

            foreach ($list as $t) {
                $sets[(string) ($t['TaskSetID'] ?? '')] = true;
                $this->line(sprintf(
                    '  seqnum=%-3s setseq=%-4s %-10s %-36s selesai=%s set=%s',
                    $t['TaskSeqNum'] ?? '-',
                    $t['TaskSetSeq'] ?? '-',
                    $t['TaskID'] ?? '-',
                    mb_substr((string) ($t['TaskDescription'] ?? $t['Description'] ?? ''), 0, 36),
                    ! empty($t['Complete']) ? 'ya' : 'tidak',
                    $t['TaskSetID'] ?? '-'
                ));

                if (! empty($t['Complete'])) {
                    try {
                        $row = $client->callService('Erp.BO.TaskSvc', 'GetByID', [
                            'relatedToFile' => 'QuoteHed',
                            'key1' => (string) $quote,
                            'key2' => '',
                            'key3' => '',
                            'taskID' => (string) ($t['TaskID'] ?? ''),
                            'taskSeqNum' => (int) ($t['TaskSeqNum'] ?? 0),
                        ])['returnObj']['Task'][0] ?? [];
                        $this->line(sprintf(
                            '      conclusion=%s reason=%s status=%s',
                            $row['Conclusion'] ?? '-',
                            $row['ReasonCode'] ?? '-',
                            $row['StatusCode'] ?? '-'
                        ));
                    } catch (Throwable $e) {
                        $this->line('      conclusion/reason tidak terbaca: ' . $e->getMessage());
                    }
                }
            }
        }

        foreach (array_keys($sets) as $setId) {
            if ($setId === '') {
                continue;
            }

            $this->newLine();
            $this->info("Task Set Epicor: {$setId}");

            try {
                $set = $client->callService('Erp.BO.TaskSetSvc', 'GetByID', ['taskSetID' => $setId])['returnObj'] ?? [];
            } catch (Throwable $e) {
                $this->error($e->getMessage());

                continue;
            }

            foreach ($set['TaskSMilestone'] ?? [] as $m) {
                $this->line(sprintf('  setseq=%-4s %s', $m['TaskSetSeq'] ?? '-', $m['TaskID'] ?? '-'));
            }

            $next = [];
            foreach ($set['TaskSNxt'] ?? [] as $n) {
                $next[(int) ($n['TaskSetSeq'] ?? 0)][] = (int) ($n['NextTaskSeq'] ?? 0);
            }
            ksort($next);
            foreach ($next as $from => $to) {
                $this->line('  lanjut dari ' . $from . ' -> ' . implode(', ', $to));
            }
        }

        $this->newLine();
        $this->info('Template task lokal (aktif)');

        $rows = DB::table('task_templates as t')
            ->join('task_sets as s', 's.id', '=', 't.task_set_id')
            ->whereIn('s.code', ['B2B', 'B2C'])
            ->where('t.active', true)
            ->orderBy('s.code')
            ->orderBy('t.seq')
            ->get(['s.code as set_code', 't.seq', 't.code', 't.name', 't.task_type', 't.is_closing']);

        foreach ($rows as $r) {
            $this->line(sprintf('  %-4s %-4s %-10s %-34s %s%s', $r->set_code, $r->seq, $r->code ?? '-', mb_substr((string) $r->name, 0, 34), $r->task_type, $r->is_closing ? ' (penutup)' : ''));
        }

        return self::SUCCESS;
    }
}