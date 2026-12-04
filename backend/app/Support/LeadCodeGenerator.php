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
        // Hanya kode berpola MZ + angka murni (MZ00231) yang dihitung. Kode bebas seperti
        // MZTEST01 diabaikan. Panjang diurutkan dulu karena kode lama ada yang 4 digit.
        $last = Lead::where('customer_code', 'like', 'MZ%')
            ->whereRaw("customer_code GLOB 'MZ[0-9]*' AND customer_code NOT GLOB 'MZ*[^0-9]*'")
            ->orderByRaw('LENGTH(customer_code) DESC')
            ->orderByDesc('customer_code')
            ->value('customer_code');

        $seq = 1;
        if ($last && preg_match('/(\d+)$/', $last, $m)) {
            $seq = ((int) $m[1]) + 1;
        }

        // Pengaman: lewati nomor yang sudah terpakai, supaya tidak pernah bentrok lagi.
        $code = sprintf('MZ%05d', $seq);
        while (Lead::where('customer_code', $code)->exists()) {
            $seq++;
            $code = sprintf('MZ%05d', $seq);
        }

        return $code;
    }
}