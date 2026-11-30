<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('sales_order_lines', function (Blueprint $table) {
            if (! Schema::hasColumn('sales_order_lines', 'comment')) {
                $table->text('comment')->nullable();
            }
            if (! Schema::hasColumn('sales_order_lines', 'sales_category')) {
                $table->string('sales_category', 100)->nullable();
            }
            if (! Schema::hasColumn('sales_order_lines', 'ship_by')) {
                $table->date('ship_by')->nullable();
            }
            if (! Schema::hasColumn('sales_order_lines', 'ship_contact')) {
                $table->string('ship_contact', 150)->nullable();
            }
        });
    }

    public function down(): void
    {
        Schema::table('sales_order_lines', function (Blueprint $table) {
            foreach (['ship_contact', 'ship_by', 'sales_category', 'comment'] as $c) {
                if (Schema::hasColumn('sales_order_lines', $c)) {
                    $table->dropColumn($c);
                }
            }
        });
    }
};