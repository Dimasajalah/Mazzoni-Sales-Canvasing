<?php
//backend/database/migrations/2026_11_24_000007_add_legal_number_to_invoices.php

use App\Models\Invoice;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Nomor faktur resmi (mis. MSJ/26/IX/0001) untuk baris kedua daftar AR Invoice.
 * Kolom baru `legal_number`; staging diisi sesuai template untuk invoice 10019, 10018, 10009, 10008, dan 10003.
 * Invoice yang tidak ditemukan dilewati; yang sudah punya nomor tidak ditimpa.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasColumn('invoices', 'legal_number')) {
            Schema::table('invoices', function (Blueprint $table) {
                $table->string('legal_number')->nullable()->after('invoice_number');
            });
        }

        $map = [
            '10019' => 'MSJ/26/IX/0001',
            '10018' => 'MSJ/26/X/0002',
            '10009' => 'MSJ/26/IV/0003',
            '10008' => 'MSJ/26/V/0004',
            '10003' => 'MSJ/26/III/00005',
        ];

        foreach ($map as $no => $legal) {
            Invoice::whereIn('invoice_number', ["INV $no", "INV-$no", "INV$no", $no])
                ->whereNull('legal_number')
                ->update(['legal_number' => $legal]);
        }
    }

    public function down(): void
    {
        if (Schema::hasColumn('invoices', 'legal_number')) {
            Schema::table('invoices', function (Blueprint $table) {
                $table->dropColumn('legal_number');
            });
        }
    }
};