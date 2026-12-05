<?php

namespace App\Services\Epicor;

use App\Models\LeadTask;
use App\Models\Quote;
use App\Models\TaskTemplate;
use Illuminate\Support\Facades\Log;
use Illuminate\Validation\ValidationException;
use Throwable;

/** Save Task Journey (FDD 4.4 B09): selesaikan Task di Quote Epicor lewat Erp.BO.TaskSvc. */
class EpicorTaskService
{
    /** Kode task lokal -> TaskID Epicor. Task yang belum terdaftar tetap lokal. */
    private const TASK_MAP = [
        'JRNB2B' => 'JB2B',
        'JB2C' => 'JB2C',
        'BRANDAW' => 'BRANDAW',
        'VRFKSNOO' => 'VRFKSNOO',
        'GIVESMPL1' => 'GIVESMPL',
        'DELSMPL1' => 'DELSMPL1',
        'FBSMPL1' => 'FBSMPL1',
        'GIVESMPL2' => 'GIVESMP2',
        'DELSMPL2' => 'DELSMPL2',
        'FBSMPL2' => 'FBSMPL2',
        'CREATEQ' => 'CREATEQ',
        'SENDQ' => 'SENDQ',
        'QRSLT' => 'QWIN',
        'QWIN' => 'QWIN',
    ];

    /** Reason Code lokal -> Epicor. Nilai tak terdaftar tidak dikirim. */
    private const REASON_MAP = [
        'Tertarik' => 'TERTARIK',
        'TRTK' => 'TERTARIK',
    ];

    /** Isi tabel TaskStat Epicor (terbukti). */
    private const STATUS_VALID = ['Approve', 'Reject'];

    public function __construct(private readonly EpicorClient $client) {}

    public function conclusionsForLeadTask(LeadTask $task): ?array
    {
        $quoteNum = Quote::where('lead_id', $task->lead_id)->whereNotNull('epicor_quote_num')->latest('id')->value('epicor_quote_num');
        $templateCode = TaskTemplate::whereKey($task->task_template_id)->value('code');
        $epicorTaskId = self::TASK_MAP[$templateCode] ?? null;
        if (! $quoteNum || $epicorTaskId === null) {
            return null;
        }

        try {
            $list = $this->client->callService('Erp.BO.TaskSvc', 'GetList', [
                'whereClause' => "Key1 = '" . $quoteNum . "'",
                'pageSize' => 50,
                'absolutePage' => 1,
            ])['returnObj']['TaskList'] ?? [];
            $row = collect($list)->first(fn ($t) => ($t['TaskID'] ?? null) === $epicorTaskId && empty($t['Complete']));
            if (! $row) {
                return null;
            }

            $ds = $this->client->callService('Erp.BO.TaskSvc', 'GetByID', [
                'relatedToFile' => 'QuoteHed',
                'key1' => (string) $quoteNum,
                'key2' => '',
                'key3' => '',
                'taskID' => $epicorTaskId,
                'taskSeqNum' => (int) $row['TaskSeqNum'],
            ])['returnObj']['Task'][0] ?? [];

            $codes = collect(explode('~', (string) ($ds['ConclusionList'] ?? '')))
                ->map(fn ($p) => strtoupper(trim(explode('`', $p)[0])))
                ->filter(fn ($c) => in_array($c, ['NEXT', 'WIN', 'LOSE'], true))
                ->unique()
                ->values()
                ->all();

            return $codes === [] ? null : $codes;
        } catch (Throwable $e) {
            Log::warning('Conclusion task dari Epicor gagal dibaca, pakai aturan lokal', ['task' => $task->id, 'error' => $e->getMessage()]);

            return null;
        }
    }
    
    public function completeForLeadTask(LeadTask $task, string $conclusion, ?string $reasonCode, ?string $taskStatus, ?string $remark, ?string $nextTemplateCode = null, bool $createOrder = false, ?string $salesRepCode = null): void
    {
        $quoteNum = Quote::where('lead_id', $task->lead_id)->whereNotNull('epicor_quote_num')->latest('id')->value('epicor_quote_num');
        if (! $quoteNum) {
            return; // Lead lokal (mis. B2C): tidak ada Quote Epicor
        }

        $templateCode = TaskTemplate::whereKey($task->task_template_id)->value('code');
        $epicorTaskId = self::TASK_MAP[$templateCode] ?? null;
        if ($epicorTaskId === null) {
            Log::info('Save Task: kode task belum dipetakan ke Epicor, hanya disimpan lokal', ['code' => $templateCode]);

            return;
        }

        // Win/Lose baru dipetakan untuk Quote Result (QWIN); task lain dengan Win/Lose tetap lokal.
        if ($conclusion !== 'NEXT' && $epicorTaskId !== 'QWIN') {
            return;
        }

        try {
            $list = $this->client->callService('Erp.BO.TaskSvc', 'GetList', [
                'whereClause' => "Key1 = '" . $quoteNum . "'",
                'pageSize' => 50,
                'absolutePage' => 1,
            ])['returnObj']['TaskList'] ?? [];

            $same = collect($list)->filter(fn($t) => ($t['TaskID'] ?? null) === $epicorTaskId);
            $row = $same->first(fn($t) => empty($t['Complete']));
            if (! $row) {
                if ($same->isNotEmpty()) {
                    // Sudah selesai di Epicor (mis. percobaan sebelumnya sukses di Epicor tapi gagal disimpan lokal):
                    // jangan error, biarkan penyimpanan lokal menyusul supaya keduanya sama lagi.
                    Log::warning('Save Task: Task sudah selesai di Epicor, lanjut simpan lokal', ['quote' => $quoteNum, 'task' => $epicorTaskId]);

                    return;
                }

                throw new \RuntimeException("Task {$epicorTaskId} belum ada di Epicor Quote {$quoteNum}.");
            }

            $keys = [
                'relatedToFile' => 'QuoteHed',
                'key1' => (string) $quoteNum,
                'key2' => '',
                'key3' => '',
                'taskID' => $epicorTaskId,
                'taskSeqNum' => (int) $row['TaskSeqNum'],
            ];
            $ds = $this->client->callService('Erp.BO.TaskSvc', 'GetByID', $keys)['returnObj'];

            $ds['Task'][0]['Complete'] = true;
            $ds['Task'][0]['CompleteDate'] = now()->format('Y-m-d');
            $ds['Task'][0]['PercentComplete'] = 100;
            // Win/Lose (hanya Quote Result/QWIN): Conclusion dikirim apa adanya, Reason sudah kode Epicor
            // (dari Erp.BO.ReasonSvc), dan QWIN tidak punya Next Task, jadi resolveNextSeq dilewati.
            $closing = $conclusion !== 'NEXT';
            $ds['Task'][0]['Conclusion'] = $conclusion;
            if ($closing) {
                if (filled($reasonCode)) {
                    $ds['Task'][0]['ReasonCode'] = $reasonCode;
                }
                if ($conclusion === 'WIN' && $createOrder) {
                    $ds['Task'][0]['CreateOrder'] = true;
                }
                if (filled($salesRepCode)) {
                    $ds['Task'][0]['SalesRepCode'] = $salesRepCode;
                }
            } elseif (filled($reasonCode)) {
                $code = self::REASON_MAP[$reasonCode] ?? $reasonCode;
                if (isset(self::REASON_MAP[$reasonCode]) || app(EpicorReasonService::class)->isValid('NEXT', $code)) {
                    $ds['Task'][0]['ReasonCode'] = $code;
                }
            }
            if (in_array($taskStatus, self::STATUS_VALID, true)) {
                $ds['Task'][0]['StatusCode'] = $taskStatus;
            }
            if (filled($remark)) {
                $ds['Task'][0]['TaskComment'] = $remark;
            }
            if (! $closing) {
                $ds['Task'][0]['NextTaskSeq'] = $this->resolveNextSeq($ds['Task'][0], self::TASK_MAP[$nextTemplateCode] ?? null);
            }
            $ds['Task'][0]['RowMod'] = 'U';

            $this->client->callService('Erp.BO.TaskSvc', 'Update', ['ds' => $ds]);
        } catch (Throwable $e) {
            Log::error('Save Task: gagal menyelesaikan Task di Epicor', ['quote' => $quoteNum, 'task' => $epicorTaskId, 'error' => $e->getMessage()]);
            throw ValidationException::withMessages(['epicor' => ['Gagal menyimpan Task ke Epicor. Coba lagi, atau hubungi admin.']]);
        }
    }

    /**
     * Next Milestone Task (TaskSNxt di Task Set): pakai nilai yang sudah diisi Epicor; bila kosong dan
     * hanya ada satu tujuan yang diizinkan, pakai itu. Bila ada beberapa pilihan, Next Task harus dipilih.
     */
    /**
     * Next Milestone Task (TaskSNxt di Task Set). Bila Sales memilih Next Task yang dikenal Epicor, kirim
     * Seq tujuan itu (harus termasuk transisi yang diizinkan). Bila tidak dikenal, pakai nilai bawaan Epicor,
     * atau satu-satunya tujuan yang diizinkan.
     */
    private function resolveNextSeq(array $taskRow, ?string $wantedTaskId = null): int
    {
        $set = $this->client->callService('Erp.BO.TaskSetSvc', 'GetByID', ['taskSetID' => $taskRow['TaskSetID']])['returnObj'] ?? [];
        $allowed = collect($set['TaskSNxt'] ?? [])
            ->where('TaskSetSeq', (int) $taskRow['TaskSetSeq'])
            ->pluck('NextTaskSeq')
            ->map(fn($s) => (int) $s)
            ->unique()
            ->values();

        if ($wantedTaskId !== null) {
            $wantedSeq = collect($set['TaskSMilestone'] ?? [])->firstWhere('TaskID', $wantedTaskId)['TaskSetSeq'] ?? null;
            if ($wantedSeq === null || ! $allowed->contains((int) $wantedSeq)) {
                throw new \RuntimeException('Epicor tidak mengizinkan Task ' . ($taskRow['TaskID'] ?? '?') . ' dilanjutkan ke ' . $wantedTaskId . '.');
            }

            return (int) $wantedSeq;
        }

        if ((int) ($taskRow['NextTaskSeq'] ?? 0) > 0) {
            return (int) $taskRow['NextTaskSeq'];
        }

        if ($allowed->count() === 1) {
            return (int) $allowed->first();
        }

        throw new \RuntimeException('Next Task belum ditentukan untuk Task ' . ($taskRow['TaskID'] ?? '?') . ' dan ada lebih dari satu pilihan.');
    }
}
