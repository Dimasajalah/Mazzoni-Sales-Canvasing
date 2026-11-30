<?php
//backend/database/migrations/2026_11_24_000003_align_template_return_line.php

use App\Models\Product;
use App\Models\ReturnAttachment;
use App\Models\ReturnRequest;
use Illuminate\Database\Migrations\Migration;

/**
 * Melengkapi data staging untuk template "35 Return Line": RMA Comment dan Foto Bukti Retur,
 * serta Qty 100 PCS untuk retur CBM001 (RTN-TPL-001). Foto memakai berkas yang sudah ada di storage publik.
 */
return new class extends Migration
{
    private const COMMENT = 'Warna bubuk jauh lebih gelap dari sample awal, customer minta ganti batch.';

    public function up(): void
    {
        foreach (['RTN-TPL-001', 'RTN-TPL-002'] as $number) {
            $ret = ReturnRequest::where('return_number', $number)->first();
            if (! $ret) {
                continue;
            }

            $ret->forceFill(['reason' => 'Warna Terlalu Gelap', 'condition_notes' => self::COMMENT])->save();

            foreach ($ret->lines as $line) {
                $line->forceFill(['qty' => 100])->save();
                Product::where('id', $line->product_id)->update(['uom' => 'PCS']);
            }

            if (! ReturnAttachment::where('return_request_id', $ret->id)->exists()) {
                ReturnAttachment::create([
                    'return_request_id' => $ret->id,
                    'path' => 'returns/5/j6ZYe6isXZB6wnUiXOMcJvMwB7hszpMQ8rTrAQCt.png',
                    'filename' => $number === 'RTN-TPL-001' ? 'retur_cbm.png' : 'retur_balado.png',
                    'mime' => 'image/png',
                    'size' => 0,
                ]);
            }
        }
    }

    public function down(): void
    {
        $ids = ReturnRequest::whereIn('return_number', ['RTN-TPL-001', 'RTN-TPL-002'])->pluck('id');
        ReturnAttachment::whereIn('return_request_id', $ids)->where('path', 'returns/5/j6ZYe6isXZB6wnUiXOMcJvMwB7hszpMQ8rTrAQCt.png')->delete();
    }
};