<?php
//backend/app/Models/ArInvoiceLine.php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class ArInvoiceLine extends Model
{
    protected $table = 'ar_invoice_lines';

    protected $fillable = ['invoice_id', 'line_no', 'part_num', 'description', 'quantity', 'uom', 'unit_price', 'amount', 'so_ref', 'packing_slip', 'group_name', 'discount_pct', 'discount_amount', 'tax_amount'];

    protected $casts = ['quantity' => 'float', 'unit_price' => 'float', 'amount' => 'float'];
}