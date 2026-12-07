<?php
//backend/database/migrations/2026_12_07_000001_add_invoice_totals.php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Total invoice dari Epicor untuk blok "Invoice Totals" di app. Kosong (null) untuk invoice staging.
 */
return new class extends Migration
{
    private const COLUMNS = ['subtotal', 'adv_billed', 'tax_amount', 'prepaid_deposits', 'rounding', 'cash_deposits', 'deposit_balance'];

    public function up(): void
    {
        Schema::table('invoices', function (Blueprint $table) {
            foreach (self::COLUMNS as $column) {
                if (! Schema::hasColumn('invoices', $column)) {
                    $table->decimal($column, 18, 2)->nullable();
                }
            }
        });
    }

    public function down(): void
    {
        Schema::table('invoices', function (Blueprint $table) {
            foreach (self::COLUMNS as $column) {
                if (Schema::hasColumn('invoices', $column)) {
                    $table->dropColumn($column);
                }
            }
        });
    }
};