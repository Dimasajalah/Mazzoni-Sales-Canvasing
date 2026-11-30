<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('quote_lines', function (Blueprint $table) {
            if (! Schema::hasColumn('quote_lines', 'need_by_date')) {
                $table->date('need_by_date')->nullable();
            }
            if (! Schema::hasColumn('quote_lines', 'ship_by_date')) {
                $table->date('ship_by_date')->nullable();
            }
        });
    }

    public function down(): void
    {
        Schema::table('quote_lines', function (Blueprint $table) {
            $table->dropColumn(['need_by_date', 'ship_by_date']);
        });
    }
};