<?php
//backend/database/migrations/2026_11_24_000008_align_template_ar_invoices.php

use App\Models\Customer;
use App\Models\Invoice;
use Illuminate\Database\Migrations\Migration;

/**
 * Menyamakan data AR Invoice staging dengan template "AR Invoice" (PT MULYA ADI):
 *   10019  Rp 12.500.000  MSJ/26/IX/0001   20/10/2026  (dibuat bila belum ada)
 *   10018  Rp  7.500.000  MSJ/26/X/0002    20/10/2026  (sebelumnya milik Resto Jaya Makmur, saldo 0)
 *   10009  Rp 25.000.000  MSJ/26/IV/0003   15/10/2026
 *   10003  Rp     30.000  MSJ/26/III/00005  25/09/2026  (dibuat bila belum ada)
 * INV 10008 (PT BoxMaster Technology, Rp 66.825.000) sudah sesuai dan tidak disentuh.
 * Bukan data Epicor: sinkronisasi ar:sync tidak menyentuh invoice tanpa epicor_invoice_num, tetapi invoice yang
 * sudah punya nomor Epicor (mis. 10009) bisa ditimpa kembali saat ar:sync dijalankan.
 */
return new class extends Migration
{
    public function up(): void
    {
        $customerId = Invoice::where('invoice_number', '10009')->value('customer_id')
            ?? Customer::where('name', 'PT MULYA ADI')->orderBy('id')->value('id');
        if (! $customerId) {
            return;
        }

        $rows = [
            ['10019', 'MSJ/26/IX/0001', '2026-10-20', 12500000],
            ['10018', 'MSJ/26/X/0002', '2026-10-20', 7500000],
            ['10009', 'MSJ/26/IV/0003', '2026-10-15', 25000000],
            ['10003', 'MSJ/26/III/00005', '2026-09-25', 30000],
        ];

        foreach ($rows as [$no, $legal, $date, $amount]) {
            $inv = Invoice::where('invoice_number', $no)->first() ?? new Invoice(['invoice_number' => $no]);
            $isNew = ! $inv->exists;

            $attrs = [
                'customer_id' => $customerId,
                'legal_number' => $legal,
                'invoice_amount' => $amount,
                'paid_amount' => 0,
                'balance' => $amount,
                'status' => 'OPEN',
            ];
            if ($isNew) {
                $attrs += [
                    'invoice_date' => $date,
                    'due_date' => date('Y-m-d', strtotime($date.' +30 days')),
                    'sync_status' => 'NOT_REQUIRED',
                ];
            }

            $inv->forceFill($attrs)->save();
        }
    }

    public function down(): void
    {
        // Data staging: tidak dikembalikan otomatis (saldo dan pemilik asli tidak disimpan).
    }
};