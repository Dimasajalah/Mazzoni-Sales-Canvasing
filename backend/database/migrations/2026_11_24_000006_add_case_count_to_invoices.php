<?php
//backend/database/migrations/2026_11_24_000006_add_case_count_to_invoices.php

use App\Models\Invoice;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Badge "Case n" pada daftar AR Invoice (template): jumlah case terkait invoice. Staging: INV 10018 = 3 case. */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasColumn('invoices', 'case_count')) {
            Schema::table('invoices', function (Blueprint $table) {
                $table->unsignedSmallInteger('case_count')->default(0)->after('sync_status');
            });
        }

        Invoice::whereIn('invoice_number', ['INV 10018', 'INV-10018', 'INV10018'])->update(['case_count' => 3]);
    }

    public function down(): void
    {
        if (Schema::hasColumn('invoices', 'case_count')) {
            Schema::table('invoices', function (Blueprint $table) {
                $table->dropColumn('case_count');
            });
        }
    }
};