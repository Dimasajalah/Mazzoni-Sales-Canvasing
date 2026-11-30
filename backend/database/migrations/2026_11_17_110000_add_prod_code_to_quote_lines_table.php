<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('quote_lines', function (Blueprint $table) {
            // FDD 4.7 B01: Product Group per Line = QuoteDtl.ProdCode (kode Product Group Epicor).
            if (! Schema::hasColumn('quote_lines', 'prod_code')) {
                $table->string('prod_code', 20)->nullable();
            }
        });
    }

    public function down(): void
    {
        Schema::table('quote_lines', function (Blueprint $table) {
            $table->dropColumn('prod_code');
        });
    }
};