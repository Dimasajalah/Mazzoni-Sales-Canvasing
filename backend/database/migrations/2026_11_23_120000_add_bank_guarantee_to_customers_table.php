<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasColumn('customers', 'bank_guarantee')) {
            Schema::table('customers', function (Blueprint $table) {
                $table->decimal('bank_guarantee', 18, 2)->nullable();
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasColumn('customers', 'bank_guarantee')) {
            Schema::table('customers', function (Blueprint $table) {
                $table->dropColumn('bank_guarantee');
            });
        }
    }
};