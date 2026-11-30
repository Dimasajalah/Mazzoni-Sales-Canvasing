<?php
//backend/database/migrations/2026_11_24_000012_add_line_detail_fields.php

use App\Models\Invoice;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Field tambahan untuk halaman Detail Line (template "Line 1"): referensi SO, packing slip, grup produk, diskon, pajak.
 * Staging: line INV 10008 diisi sesuai template (SO 21 / 1 / 1, 4.500 x Rp 15.000, diskon 1% = Rp 675.000, total Rp 66.825.000).
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('ar_invoice_lines', function (Blueprint $table) {
            if (! Schema::hasColumn('ar_invoice_lines', 'so_ref')) {
                $table->string('so_ref')->nullable();
                $table->string('packing_slip')->nullable();
                $table->string('group_name')->nullable();
                $table->decimal('discount_pct', 8, 2)->default(0);
                $table->decimal('discount_amount', 18, 2)->default(0);
                $table->decimal('tax_amount', 18, 2)->default(0);
            }
        });

        $inv = Invoice::whereIn('invoice_number', ['10008', 'INV 10008', 'INV-10008', 'INV10008'])->first();
        if ($inv) {
            DB::table('ar_invoice_lines')->where('invoice_id', $inv->id)->where('line_no', 1)->update([
                'unit_price' => 15000,
                'so_ref' => 'SO 21 / 1 / 1',
                'packing_slip' => '17 / 1',
                'group_name' => 'Produk Bumbu Tabur',
                'discount_pct' => 1,
                'discount_amount' => 675000,
                'tax_amount' => 0,
            ]);
        }
    }

    public function down(): void
    {
        Schema::table('ar_invoice_lines', function (Blueprint $table) {
            foreach (['so_ref', 'packing_slip', 'group_name', 'discount_pct', 'discount_amount', 'tax_amount'] as $c) {
                if (Schema::hasColumn('ar_invoice_lines', $c)) {
                    $table->dropColumn($c);
                }
            }
        });
    }
};