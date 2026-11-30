<?php
//backend/app/Models/SalesCashDeskMap.php
namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class SalesCashDeskMap extends Model
{
    protected $table = 'sales_cash_desk_map';
    protected $fillable = ['sales_username', 'cash_desk_id', 'active', 'epicor_username', 'epicor_password'];
    protected $casts = [
        'active' => 'boolean',
        // Laravel otomatis enkripsi saat disimpan, dekripsi saat dibaca -- memakai APP_KEY di .env.
        // Database cuma nyimpan ciphertext, bukan password aslinya.
        'epicor_password' => 'encrypted',
    ];
}