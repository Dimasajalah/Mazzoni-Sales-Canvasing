<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('rma')) {
            Schema::create('rma', function (Blueprint $table) {
                $table->id();
                $table->unsignedBigInteger('customer_id')->index();
                $table->string('part_number', 60)->nullable();
                $table->string('part_description', 200)->nullable();
                $table->decimal('qty', 18, 2)->default(0);
                $table->string('uom', 20)->nullable();
                $table->string('so_ref', 100)->nullable();
                $table->unsignedBigInteger('invoice_id')->nullable();
                $table->string('reason', 200)->nullable();
                $table->string('disposition', 100)->nullable();
                $table->string('qc_name', 100)->nullable();
                $table->date('rma_date');
                $table->string('status', 20)->default('OPEN');
                $table->timestamps();
            });
        }

        if (! Schema::hasTable('customer_cases')) {
            Schema::create('customer_cases', function (Blueprint $table) {
                $table->id();
                $table->unsignedBigInteger('customer_id')->index();
                $table->unsignedBigInteger('invoice_id')->nullable();
                $table->string('title', 200);
                $table->date('case_date');
                $table->string('status', 20)->default('OPEN');
                $table->timestamps();
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('customer_cases');
        Schema::dropIfExists('rma');
    }
};