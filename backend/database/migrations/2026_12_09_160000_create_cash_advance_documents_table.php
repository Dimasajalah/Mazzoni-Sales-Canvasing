<?php
// backend/database/migrations/2026_12_09_160000_create_cash_advance_documents_table.php
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('cash_advance_documents', function (Blueprint $table) {
            $table->id();
            $table->string('cash_desk_id', 40);
            $table->unsignedInteger('reference_num');
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->timestamps();

            $table->unique(['cash_desk_id', 'reference_num']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('cash_advance_documents');
    }
};