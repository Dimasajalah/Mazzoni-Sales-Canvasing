<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    // Required Role per task (Figma 61: Pengiriman Sample = RnD). Kosong = ikut template.
    public function up(): void
    {
        if (Schema::hasTable('lead_tasks') && ! Schema::hasColumn('lead_tasks', 'required_role')) {
            Schema::table('lead_tasks', function (Blueprint $table) {
                $table->string('required_role', 100)->nullable()->after('task_type');
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasColumn('lead_tasks', 'required_role')) {
            Schema::table('lead_tasks', function (Blueprint $table) {
                $table->dropColumn('required_role');
            });
        }
    }
};