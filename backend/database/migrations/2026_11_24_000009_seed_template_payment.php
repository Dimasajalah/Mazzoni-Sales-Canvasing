<?php
//backend/database/migrations/2026_11_24_000009_seed_template_payment.php

use App\Models\Invoice;
use App\Models\Payment;
use Illuminate\Database\Migrations\Migration;

/**
 * Data staging tab Pembayaran (template "AR Invoice - Pembayaran"):
 * CD-001, 1 Okt 2026, INV 10008 · PT BoxMaster Technology, Rp 66.825.000.
 * Hanya baris pembayaran yang dibuat; saldo INV 10008 tidak diubah (di template invoice itu masih tampil Overdue).
 */
return new class extends Migration
{
    public function up(): void
    {
        $inv = Invoice::with('customer')->whereIn('invoice_number', ['10008', 'INV 10008', 'INV-10008'])->first();
        if (! $inv || Payment::where('reference', 'CD-001')->exists()) {
            return;
        }

        (new Payment())->forceFill([
            'customer_id' => $inv->customer_id,
            'invoice_id' => $inv->id,
            'amount' => 66825000,
            'method' => 'Transfer Bank',
            'reference' => 'CD-001',
            'payment_date' => '2026-10-01',
            'salesperson_id' => $inv->customer?->salesperson_id,
            'notes' => 'Data staging template',
        ])->save();
    }

    public function down(): void
    {
        Payment::where('reference', 'CD-001')->where('notes', 'Data staging template')->delete();
    }
};