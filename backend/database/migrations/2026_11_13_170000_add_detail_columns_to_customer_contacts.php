<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('customer_contacts', function (Blueprint $table) {
            if (! Schema::hasColumn('customer_contacts', 'cell_phone')) {
                $table->string('cell_phone', 40)->nullable();
            }
            if (! Schema::hasColumn('customer_contacts', 'home_phone')) {
                $table->string('home_phone', 40)->nullable();
            }
            if (! Schema::hasColumn('customer_contacts', 'alt_phone')) {
                $table->string('alt_phone', 40)->nullable();
            }
            if (! Schema::hasColumn('customer_contacts', 'preferred_contact')) {
                $table->string('preferred_contact', 10)->default('CELL');
            }
            if (! Schema::hasColumn('customer_contacts', 'comment')) {
                $table->text('comment')->nullable();
            }
            if (! Schema::hasColumn('customer_contacts', 'is_primary')) {
                $table->boolean('is_primary')->default(false);
            }
        });
    }

    public function down(): void
    {
        Schema::table('customer_contacts', function (Blueprint $table) {
            foreach (['cell_phone', 'home_phone', 'alt_phone', 'preferred_contact', 'comment', 'is_primary'] as $col) {
                if (Schema::hasColumn('customer_contacts', $col)) {
                    $table->dropColumn($col);
                }
            }
        });
    }
};