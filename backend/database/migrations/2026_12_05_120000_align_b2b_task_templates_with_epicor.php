<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Task Set B2B mengikuti Task Set "B2B F" di Epicor (dibaca lewat epicor:cek-task-set, 5 Des 2026):
 * 10 JB2B, 20 BRANDAW, 30 VRFKSNOO, 40 GIVESMPL, 50 DELSMPL1, 60 FBSMPL1, 70 GIVESMP2, 80 DELSMPL2,
 * 90 FBSMPL2, 100 CREATEQ, 110 SENDQ, 120 QWIN.
 * Template yang sudah ada dipertahankan (id tetap, tugas lama tetap tertaut) dan hanya diberi urutan dan nama baru.
 * Template yang belum ada ditambah dengan mengikuti template sample B2C. Aman dijalankan ulang.
 */
return new class extends Migration
{
    // code => [seq, nama baru atau null, template B2C sumber atau null, nama untuk template baru]
    private const STEPS = [
        'JRNB2B' => [10, null, null, null],
        'BRANDAW' => [20, null, null, null],
        'VRFKSNOO' => [30, 'Verifikasi NOO melalui WhatsApp', null, null],
        'GIVESMPL1' => [40, 'Pemberian Sample 1', null, null],
        'DELSMPL1' => [50, null, 'DELSMPL1', 'Pengiriman Sample 1'],
        'FBSMPL1' => [60, null, 'FBSMPL1', 'Follow Up Feedback Sample 1'],
        'GIVESMPL2' => [70, null, 'GIVESMPL1', 'Pemberian Sample 2'],
        'DELSMPL2' => [80, null, 'DELSMPL1', 'Pengiriman Sample 2'],
        'FBSMPL2' => [90, null, 'FBSMPL1', 'Follow Up Feedback Sample 2'],
        'CREATEQ' => [100, null, null, null],
        'SENDQ' => [110, null, null, null],
        'QRSLT' => [120, null, null, null],
    ];

    public function up(): void
    {
        $b2b = DB::table('task_sets')->where('code', 'B2B')->value('id');
        $b2c = DB::table('task_sets')->where('code', 'B2C')->value('id');
        if (! $b2b) {
            return;
        }

        $now = now();

        // task_templates punya unique (task_set_id, seq): pindahkan dulu semua template yang dikenal ke seq
        // sementara supaya urutan baru tidak bentrok dengan urutan lama.
        foreach (self::STEPS as $code => [$seq]) {
            DB::table('task_templates')->where('task_set_id', $b2b)->where('code', $code)->update(['seq' => 1000 + $seq]);
        }

        foreach (self::STEPS as $code => [$seq, $newName, $sourceCode, $insertName]) {
            $row = DB::table('task_templates')->where('task_set_id', $b2b)->where('code', $code)->first();

            if ($row) {
                $change = ['seq' => $seq, 'active' => true, 'updated_at' => $now];
                if ($newName !== null) {
                    $change['name'] = $newName;
                }
                DB::table('task_templates')->where('id', $row->id)->update($change);

                continue;
            }

            $source = $sourceCode && $b2c
                ? DB::table('task_templates')->where('task_set_id', $b2c)->where('code', $sourceCode)->first()
                : null;
            if (! $source) {
                continue;
            }

            $new = (array) $source;
            unset($new['id']);
            $new['task_set_id'] = $b2b;
            $new['seq'] = $seq;
            $new['code'] = $code;
            $new['name'] = $insertName;
            $new['active'] = true;
            $new['created_at'] = $now;
            $new['updated_at'] = $now;
            DB::table('task_templates')->insert($new);
        }
    }

    public function down(): void
    {
        // Sengaja kosong: template B2B bisa sudah dipakai lead_tasks.
    }
};