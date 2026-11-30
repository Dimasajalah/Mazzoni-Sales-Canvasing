<?php
//backend/app/Support/LeadCodeGenerator.php
namespace App\Support;

use App\Models\Lead;

/**
 * "Customer Code" di form New Lead (dokumen hal. 12): MZ + 5 digit urut global, mis. MZ00231.
 * Beda dari NumberGenerator (format PREFIX-TAHUN-000001, dipakai modul lain) dan beda dari
 * Customer.customer_code (baru terisi setelah lead disinkronkan jadi Customer Epicor).
 */
class LeadCodeGenerator
{
    public static function next(): string
    {
        // Urutan string "MZ00099" < "MZ00100" sama persis dengan urutan angkanya selama digitnya
        // sama panjang (5 digit) -- jadi aman diurutkan sebagai teks, tidak perlu parse semua baris.
        // Kode lama ada yang 4 digit (mis. MZ0987) dan yang baru 5 digit (MZ00988). Diurutkan
        // sebagai teks saja, "MZ0987" malah dianggap terbesar. Karena itu urutkan panjang dulu.
        $last = Lead::where('customer_code', 'like', 'MZ%')
            ->orderByRaw('LENGTH(customer_code) DESC')
            ->orderByDesc('customer_code')
            ->value('customer_code');

        $seq = 1;
        if ($last && preg_match('/(\d+)$/', $last, $m)) {
            $seq = ((int) $m[1]) + 1;
        }

        return sprintf('MZ%05d', $seq);
    }
}