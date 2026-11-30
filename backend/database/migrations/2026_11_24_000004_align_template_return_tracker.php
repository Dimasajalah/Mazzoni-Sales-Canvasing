<?php
//backend/database/migrations/2026_11_24_000004_align_template_return_tracker.php

use App\Models\Customer;
use App\Models\ReturnRequest;
use Illuminate\Database\Migrations\Migration;

/**
 * Menyamakan retur Open PT MULYA ADI (RTN-TPL-001) dengan template "35 Form Return" yang memuat tombol Lihat Tracker RMA:
 * RMA 1, grup Distributor, dan referensi "SO 35 / Rel 1 · Inv 10018" pada baris line.
 */
return new class extends Migration
{
    public function up(): void
    {
        $ret = ReturnRequest::where('return_number', 'RTN-TPL-001')->first();
        if (! $ret) {
            return;
        }

        $rmaTaken = ReturnRequest::where('rma_number', '1')->where('id', '!=', $ret->id)->exists();
        $ret->forceFill([
            'rma_number' => $rmaTaken ? $ret->rma_number : '1',
            'so_reference' => 'SO 35 / Rel 1 · Inv 10018',
        ])->save();

        Customer::where('id', $ret->customer_id)->update(['customer_group' => 'Distributor']);
    }

    public function down(): void
    {
        $ret = ReturnRequest::where('return_number', 'RTN-TPL-001')->first();
        if ($ret) {
            $ret->forceFill(['rma_number' => null, 'so_reference' => null])->save();
        }
    }
};