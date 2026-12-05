<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Keputusan tim functional (5 Des 2026): langkah Task Set B2C mengikuti B2B.
 * Template B2B aktif disalin ke B2C. Dilewati kalau B2C sudah punya template, jadi aman dijalankan ulang.
 */
return new class extends Migration
{
    public function up(): void
    {
        $b2b = DB::table('task_sets')->where('code', 'B2B')->value('id');
        $b2c = DB::table('task_sets')->where('code', 'B2C')->value('id');
        if (! $b2b || ! $b2c || DB::table('task_templates')->where('task_set_id', $b2c)->exists()) {
            return;
        }

        $now = now();
        $rows = DB::table('task_templates')
            ->where('task_set_id', $b2b)
            ->where('active', true)
            ->orderBy('seq')
            ->get()
            ->map(function ($t) use ($b2c, $now) {
                $row = (array) $t;
                unset($row['id']);
                $row['task_set_id'] = $b2c;
                $row['created_at'] = $now;
                $row['updated_at'] = $now;

                return $row;
            })
            ->all();

        if ($rows !== []) {
            DB::table('task_templates')->insert($rows);
        }
    }

    public function down(): void
    {
        // Sengaja kosong: template B2C bisa saja sudah dipakai lead_tasks.
    }
};