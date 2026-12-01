<?php
// backend/database/migrations/2026_12_01_120000_add_epicor_sync_to_payments_table.php
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('payments', function (Blueprint $table) {
            $table->string('epicor_sync_status', 20)->nullable()->index();
            $table->string('epicor_cash_desk_id', 40)->nullable();
            $table->unsignedInteger('epicor_reference_num')->nullable();
            $table->string('epicor_group_id', 20)->nullable();
            $table->unsignedInteger('epicor_head_num')->nullable();
            $table->unsignedSmallInteger('epicor_attempts')->default(0);
            $table->timestamp('epicor_synced_at')->nullable();
            $table->text('epicor_error')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('payments', function (Blueprint $table) {
            $table->dropColumn([
                'epicor_sync_status', 'epicor_cash_desk_id', 'epicor_reference_num', 'epicor_group_id',
                'epicor_head_num', 'epicor_attempts', 'epicor_synced_at', 'epicor_error',
            ]);
        });
    }
};