<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::table('customers', function (Blueprint $table) {
            if (! Schema::hasColumn('customers', 'salesperson_name')) {
                $table->string('salesperson_name', 120)->nullable();
            }
            if (! Schema::hasColumn('customers', 'territory')) {
                $table->string('territory', 120)->nullable();
            }
            if (! Schema::hasColumn('customers', 'min_shelf_life_days')) {
                $table->unsignedSmallInteger('min_shelf_life_days')->nullable();
            }
            if (! Schema::hasColumn('customers', 'credit_hold')) {
                $table->boolean('credit_hold')->default(false);
            }
            if (! Schema::hasColumn('customers', 'payment_terms')) {
                $table->string('payment_terms', 60)->nullable();
            }
            if (! Schema::hasColumn('customers', 'currency')) {
                $table->string('currency', 10)->nullable();
            }
            if (! Schema::hasColumn('customers', 'claim_balance')) {
                $table->decimal('claim_balance', 15, 2)->nullable();
            }
            if (! Schema::hasColumn('customers', 'credit_total')) {
                $table->decimal('credit_total', 15, 2)->nullable();
            }
            if (! Schema::hasColumn('customers', 'credit_limit')) {
                $table->decimal('credit_limit', 15, 2)->nullable();
            }
            if (! Schema::hasColumn('customers', 'estimated_potential_value')) {
                $table->decimal('estimated_potential_value', 15, 2)->nullable();
            }
            if (! Schema::hasColumn('customers', 'store_photo_path')) {
                $table->string('store_photo_path')->nullable();
            }
            if (! Schema::hasColumn('customers', 'store_photo_taken_at')) {
                $table->timestamp('store_photo_taken_at')->nullable();
            }
            if (! Schema::hasColumn('customers', 'journey_task_set')) {
                $table->string('journey_task_set', 60)->nullable();
            }
            if (! Schema::hasColumn('customers', 'is_b2b')) {
                $table->boolean('is_b2b')->default(false);
            }
            if (! Schema::hasColumn('customers', 'reason_code')) {
                $table->string('reason_code', 60)->nullable();
            }
        });
    }

    public function down(): void
    {
        Schema::table('customers', function (Blueprint $table) {
            foreach ([
                'salesperson_name', 'territory', 'min_shelf_life_days', 'credit_hold',
                'payment_terms', 'currency', 'claim_balance', 'credit_total', 'credit_limit',
                'estimated_potential_value', 'store_photo_path', 'store_photo_taken_at',
                'journey_task_set', 'is_b2b', 'reason_code',
            ] as $col) {
                if (Schema::hasColumn('customers', $col)) {
                    $table->dropColumn($col);
                }
            }
        });
    }
};