<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('customer_ship_tos', function (Blueprint $table) {
            if (! Schema::hasColumn('customer_ship_tos', 'kecamatan')) {
                $table->string('kecamatan', 100)->nullable();
            }
            if (! Schema::hasColumn('customer_ship_tos', 'kelurahan')) {
                $table->string('kelurahan', 100)->nullable();
            }
            if (! Schema::hasColumn('customer_ship_tos', 'is_primary')) {
                $table->boolean('is_primary')->default(false);
            }
        });
    }

    public function down(): void
    {
        Schema::table('customer_ship_tos', function (Blueprint $table) {
            foreach (['kecamatan', 'kelurahan', 'is_primary'] as $col) {
                if (Schema::hasColumn('customer_ship_tos', $col)) {
                    $table->dropColumn($col);
                }
            }
        });
    }
};