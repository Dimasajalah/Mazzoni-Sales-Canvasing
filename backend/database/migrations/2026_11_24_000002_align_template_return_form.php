<?php
//backend/database/migrations/2026_11_24_000002_align_template_return_form.php

use App\Models\Customer;
use App\Models\Product;
use App\Models\ReturnRequest;
use Illuminate\Database\Migrations\Migration;

/**
 * Menyamakan data staging RTN-TPL-002 dengan template "35 Form Return":
 * RMA 2, Resto Jaya Makmur (CUST-2415 · Distributor), Balado001 · Bumbu Balado, Qty 100 PCS, Reason: Warna Terlalu Gelap.
 */
return new class extends Migration
{
    public function up(): void
    {
        $ret = ReturnRequest::where('return_number', 'RTN-TPL-002')->first();
        if (! $ret) {
            return;
        }

        $ret->forceFill(['rma_number' => '2', 'reason' => 'Warna Terlalu Gelap'])->save();

        $customer = Customer::find($ret->customer_id);
        if ($customer) {
            $codeTaken = Customer::where('customer_code', 'CUST-2415')->where('id', '!=', $customer->id)->exists();
            $customer->forceFill([
                'customer_group' => 'Distributor',
                'customer_code' => $codeTaken ? $customer->customer_code : 'CUST-2415',
            ])->save();
        }

        foreach ($ret->lines as $line) {
            $line->forceFill(['qty' => 100])->save();
            if ($line->product_id) {
                Product::where('id', $line->product_id)->update(['uom' => 'PCS']);
            }
        }
    }

    public function down(): void
    {
        $ret = ReturnRequest::where('return_number', 'RTN-TPL-002')->first();
        if ($ret) {
            $ret->forceFill(['rma_number' => 'RMA-TPL-002', 'reason' => 'Data staging template'])->save();
            foreach ($ret->lines as $line) {
                $line->forceFill(['qty' => 5])->save();
            }
        }
    }
};