<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Task Set B2C mengikuti Task Set B2C di Epicor (Task Set Maintenance, TaskSetID "B2C"):
 * 10 JB2C, 20 VRFKSNOO, 30 GIVESMPL, 40 DELSMPL1, 50 FBSMPL1, 60 QWIN.
 * Menggantikan salinan template B2B yang sebelumnya dipakai sementara.
 * Kode Epicor DELSMPL1 dan FBSMPL1 dipakai apa adanya. GIVESMPL disimpan sebagai GIVESMPL1 karena
 * aplikasi menomori Pemberian Sample (GIVESMPL1, GIVESMPL2, ...) sendiri.
 */
return new class extends Migration
{
    // seq, code, name, task_type, stage, role, mandatory, needs_schedule, is_closing, actions, pipeline_step
    private const STEPS = [
        [10, 'JB2C', 'Journey B2C', 'Journey', 'LEAD', 'Sales', false, false, false, ['journey'], 'prospek'],
        [20, 'VRFKSNOO', 'Verifikasi NOO melalui WhatsApp', 'Brand Awareness', 'LEAD', 'Sales', false, false, false, [], 'verifikasi_noo'],
        [30, 'GIVESMPL1', 'Pemberian Sample 1', 'Sample', 'OPPORTUNITY', 'Sales', false, true, false, ['sample', 'feedback'], 'sampling'],
        [40, 'DELSMPL1', 'Pengiriman Sample 1', 'Sampling', 'OPPORTUNITY', 'RnD', true, false, false, [], 'sampling'],
        [50, 'FBSMPL1', 'Follow Up Feedback Sample 1', 'Sampling follow-up', 'OPPORTUNITY', 'Sales', false, false, false, [], 'sampling'],
        [60, 'QWIN', 'Quote Result', 'Quotation', 'QUOTE', 'Sales', false, false, true, ['order'], 'quote'],
    ];

    public function up(): void
    {
        $b2c = DB::table('task_sets')->where('code', 'B2C')->value('id');
        if (! $b2c) {
            return;
        }

        // lead_tasks.task_template_id bernilai null kalau template-nya dihapus; isi tugas lama tidak berubah.
        DB::table('task_templates')->where('task_set_id', $b2c)->delete();

        $now = now();
        foreach (self::STEPS as [$seq, $code, $name, $type, $stage, $role, $mandatory, $schedule, $closing, $actions, $step]) {
            DB::table('task_templates')->insert([
                'task_set_id' => $b2c,
                'seq' => $seq,
                'code' => $code,
                'name' => $name,
                'task_type' => $type,
                'stage' => $stage,
                'required_role' => $role,
                'mandatory' => $mandatory,
                'needs_schedule' => $schedule,
                'is_closing' => $closing,
                'actions' => json_encode($actions),
                'pipeline_step' => $step,
                'active' => true,
                'created_at' => $now,
                'updated_at' => $now,
            ]);
        }
    }

    public function down(): void
    {
        // Sengaja kosong: template B2C bisa sudah dipakai lead_tasks.
    }
};