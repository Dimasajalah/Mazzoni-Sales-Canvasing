<?php
//backend/database/migrations/2026_11_24_000010_add_detail_fields_to_invoices.php

use App\Models\Invoice;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Field tambahan untuk halaman Detail AR Invoice (template "AR Invoice Customer Detail"):
 * Type, Sales Order, Terms, Currency, Sold To / Bill To (kode & alamat), dan ringkasan Case terbaru.
 * Staging: INV 10008 (PT BoxMaster Technology) diisi sesuai template. Kolom bersifat nullable.
 */
return new class extends Migration
{
    private array $cols = [
        'invoice_type', 'sales_order', 'terms', 'currency',
        'bill_to_code', 'bill_to_address',
        'case_no', 'case_status', 'case_title', 'case_opened_at',
    ];

    public function up(): void
    {
        Schema::table('invoices', function (Blueprint $table) {
            foreach ($this->cols as $c) {
                if (! Schema::hasColumn('invoices', $c)) {
                    $c === 'case_opened_at' ? $table->date($c)->nullable() : $table->string($c)->nullable();
                }
            }
        });

        $inv = Invoice::whereIn('invoice_number', ['10008', 'INV 10008', 'INV-10008', 'INV10008'])->first();
        if ($inv) {
            $inv->forceFill([
                'invoice_type' => 'Shipment',
                'sales_order' => '21',
                'terms' => '30 Days',
                'currency' => 'IDR',
                'bill_to_code' => 'Cust-215',
                'bill_to_address' => 'Kawasan Industri Delta Silicon 3, Jl. Pinang Blok F2 No. 8, Cikarang Selatan, Bekasi',
                'case_no' => '3',
                'case_status' => 'Open',
                'case_title' => 'Komplain warna Cabe Merah Bubuk terlalu gelap',
                'case_opened_at' => '2026-11-12',
                'invoice_date' => '2026-10-13',
                'due_date' => '2026-10-13',
            ])->save();
        }
    }

    public function down(): void
    {
        Schema::table('invoices', function (Blueprint $table) {
            foreach ($this->cols as $c) {
                if (Schema::hasColumn('invoices', $c)) {
                    $table->dropColumn($c);
                }
            }
        });
    }
};