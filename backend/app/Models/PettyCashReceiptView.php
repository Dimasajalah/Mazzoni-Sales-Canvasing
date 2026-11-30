<?php
namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class PettyCashReceiptView extends Model
{
    protected $fillable = ['sales_username', 'reference_num', 'viewed_at'];
    protected $casts = ['viewed_at' => 'datetime'];
    public $timestamps = false;
}