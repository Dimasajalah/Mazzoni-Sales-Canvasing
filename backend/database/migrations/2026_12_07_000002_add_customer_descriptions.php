<?php
//backend/database/migrations/2026_12_07_000002_add_customer_descriptions.php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Deskripsi Territory dan Terms dari Epicor (mis. "JATIM 3", "45 Days") untuk ditampilkan di app.
 * Kolom territory dan payment_terms tetap menyimpan kode karena dipakai menulis balik ke Epicor.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('customers', function (Blueprint $table) {
            foreach (['territory_desc', 'terms_desc'] as $column) {
                if (! Schema::hasColumn('customers', $column)) {
                    $table->string($column)->nullable();
                }
            }
        });
    }

    public function down(): void
    {
        Schema::table('customers', function (Blueprint $table) {
            foreach (['territory_desc', 'terms_desc'] as $column) {
                if (Schema::hasColumn('customers', $column)) {
                    $table->dropColumn($column);
                }
            }
        });
    }
};