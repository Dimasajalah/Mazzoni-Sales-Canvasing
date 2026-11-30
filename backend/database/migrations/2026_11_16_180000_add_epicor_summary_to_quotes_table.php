<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    private array $columns = ['primary_rep_code', 'primary_rep_name', 'need_by_date', 'ship_by_date'];

    public function up(): void
    {
        Schema::table('quotes', function (Blueprint $table) {
            if (! Schema::hasColumn('quotes', 'primary_rep_code')) {
                $table->string('primary_rep_code', 30)->nullable();
            }
            if (! Schema::hasColumn('quotes', 'primary_rep_name')) {
                $table->string('primary_rep_name', 100)->nullable();
            }
            if (! Schema::hasColumn('quotes', 'need_by_date')) {
                $table->date('need_by_date')->nullable();
            }
            if (! Schema::hasColumn('quotes', 'ship_by_date')) {
                $table->date('ship_by_date')->nullable();
            }
        });
    }

    public function down(): void
    {
        Schema::table('quotes', function (Blueprint $table) {
            foreach ($this->columns as $col) {
                if (Schema::hasColumn('quotes', $col)) {
                    $table->dropColumn($col);
                }
            }
        });
    }
};