<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('leads', function (Blueprint $table) {
            $table->string('epicor_customer_num', 30)->nullable();
            $table->string('epicor_sync_status', 20)->nullable();
            $table->string('epicor_sync_error', 500)->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('leads', function (Blueprint $table) {
            $table->dropColumn(['epicor_customer_num', 'epicor_sync_status', 'epicor_sync_error']);
        });
    }
};