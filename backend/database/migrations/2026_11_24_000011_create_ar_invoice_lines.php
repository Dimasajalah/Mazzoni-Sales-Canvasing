<?php
//backend/database/migrations/2026_11_24_000011_create_ar_invoice_lines.php

use App\Models\Invoice;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Baris (line) invoice untuk halaman Invoice Lines (template "Quotation Lines" versi AR Invoice).
 * Staging: INV 10008 diisi 1 line sesuai template (Baladoo001 / SEASONING IND, 4.500 g, Rp 66.825.000).
 */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('ar_invoice_lines')) {
            Schema::create('ar_invoice_lines', function (Blueprint $table) {
                $table->id();
                $table->unsignedBigInteger('invoice_id')->index();
                $table->unsignedInteger('line_no')->default(1);
                $table->string('part_num')->nullable();
                $table->string('description')->nullable();
                $table->decimal('quantity', 15, 2)->default(0);
                $table->string('uom')->nullable();
                $table->decimal('unit_price', 18, 2)->default(0);
                $table->decimal('amount', 18, 2)->default(0);
                $table->timestamps();
            });
        }

        $inv = Invoice::whereIn('invoice_number', ['10008', 'INV 10008', 'INV-10008', 'INV10008'])->first();
        if ($inv && ! DB::table('ar_invoice_lines')->where('invoice_id', $inv->id)->exists()) {
            DB::table('ar_invoice_lines')->insert([
                'invoice_id' => $inv->id,
                'line_no' => 1,
                'part_num' => 'Baladoo001',
                'description' => 'SEASONING IND',
                'quantity' => 4500,
                'uom' => 'g',
                'unit_price' => 14850,
                'amount' => 66825000,
                'created_at' => now(),
                'updated_at' => now(),
            ]);
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('ar_invoice_lines');
    }
};