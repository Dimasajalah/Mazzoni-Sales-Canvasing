<?php
//backend/database/migrations/2026_11_24_000001_seed_template_returns.php

use App\Models\Customer;
use App\Models\Product;
use App\Models\ReturnRequest;
use App\Models\ReturnRequestLine;
use App\Models\ReturnStatusHistory;
use App\Models\User;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * Data staging halaman Return Material supaya sama dengan template "20 Menu Return":
 *  1. PT MULYA ADI       | CBM001 · Cabe Merah Bubuk | Bumbu & Rempah | Dibuat 17 Sep 2026 | Open
 *  2. Resto Jaya Makmur  | Balado001 · Bumbu Balado  | Bumbu & Rempah | Dibuat 24 Agu 2026 | Closed
 * Idempotent (kunci return_number RTN-TPL-001 / RTN-TPL-002). Pemilik retur = sales pertama di tabel users.
 */
return new class extends Migration
{
    private const GROUP = 'Bumbu & Rempah';

    public function up(): void
    {
        $user = User::where('role', 'sales')->orderBy('id')->first() ?? User::orderBy('id')->first();
        if (! $user) {
            return;
        }

        $rows = [
            ['number' => 'RTN-TPL-001', 'customer' => 'PT MULYA ADI', 'code' => 'TPL-MULYA-ADI', 'part' => 'CBM001',
                'desc' => 'Cabe Merah Bubuk', 'qty' => 10, 'status' => 'SUBMITTED', 'rma' => null, 'created' => '2026-09-17 09:00:00'],
            ['number' => 'RTN-TPL-002', 'customer' => 'Resto Jaya Makmur', 'code' => 'TPL-RESTO-JAYA-MAKMUR', 'part' => 'Balado001',
                'desc' => 'Bumbu Balado', 'qty' => 5, 'status' => 'RMA_ISSUED', 'rma' => 'RMA-TPL-002', 'created' => '2026-08-24 09:00:00'],
        ];

        DB::transaction(function () use ($rows, $user) {
            foreach ($rows as $r) {
                $customer = Customer::whereRaw('lower(name) = ?', [mb_strtolower($r['customer'])])->first()
                    ?? Customer::create([
                        'customer_code' => $r['code'],
                        'name' => $r['customer'],
                        'salesperson_id' => $user->id,
                        'active' => true,
                    ]);

                $product = Product::where('part_num', $r['part'])->first()
                    ?? Product::create([
                        'part_num' => $r['part'],
                        'description' => $r['desc'],
                        'uom' => 'KG',
                        'price' => 0,
                        'active' => true,
                    ]);

                // Kategori dipakai filter Product Group: hanya diisi bila masih kosong, tidak menimpa kategori lain.
                if (blank($product->product_group)) {
                    $product->product_group = self::GROUP;
                    $product->save();
                }

                $ret = ReturnRequest::firstOrNew(['return_number' => $r['number']]);
                if (! $ret->exists) {
                    $ret->client_uuid = (string) Str::uuid();
                }
                $ret->forceFill([
                    'customer_id' => $customer->id,
                    'salesperson_id' => $user->id,
                    'reason' => 'Data staging template',
                    'condition_notes' => 'Data staging template',
                    'status' => $r['status'],
                    'rma_number' => $r['rma'],
                ]);
                $ret->created_at = $r['created'];
                $ret->updated_at = $r['created'];
                $ret->save();

                ReturnRequestLine::where('return_request_id', $ret->id)->delete();
                ReturnRequestLine::create(['return_request_id' => $ret->id, 'product_id' => $product->id, 'qty' => $r['qty']]);

                ReturnStatusHistory::where('return_request_id', $ret->id)->delete();
                $steps = $r['status'] === 'SUBMITTED' ? ['SUBMITTED'] : ['SUBMITTED', 'VERIFIED', 'APPROVED', $r['status']];
                $from = null;
                foreach ($steps as $to) {
                    $h = ReturnStatusHistory::create([
                        'return_request_id' => $ret->id,
                        'user_id' => $user->id,
                        'from_status' => $from,
                        'to_status' => $to,
                        'notes' => 'Data staging template',
                    ]);
                    $h->forceFill(['created_at' => $r['created'], 'updated_at' => $r['created']])->saveQuietly();
                    $from = $to;
                }
            }
        });
    }

    public function down(): void
    {
        // Hanya retur staging; customer dan produk dibiarkan karena bisa saja sudah ada sebelumnya.
        ReturnRequest::whereIn('return_number', ['RTN-TPL-001', 'RTN-TPL-002'])->delete();
    }
};