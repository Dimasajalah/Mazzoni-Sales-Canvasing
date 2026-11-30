<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('quote_lines', function (Blueprint $table) {
            // FDD 4.7 B12: total per Line dihitung Epicor, aplikasi hanya menyimpan untuk dibaca.
            if (! Schema::hasColumn('quote_lines', 'epicor_ext_price')) {
                $table->decimal('epicor_ext_price', 18, 2)->nullable();
            }
            if (! Schema::hasColumn('quote_lines', 'epicor_less_discount')) {
                $table->decimal('epicor_less_discount', 18, 2)->nullable();
            }
            if (! Schema::hasColumn('quote_lines', 'epicor_total_price')) {
                $table->decimal('epicor_total_price', 18, 2)->nullable();
            }
        });
    }

    public function down(): void
    {
        Schema::table('quote_lines', function (Blueprint $table) {
            $table->dropColumn(['epicor_ext_price', 'epicor_less_discount', 'epicor_total_price']);
        });
    }
};