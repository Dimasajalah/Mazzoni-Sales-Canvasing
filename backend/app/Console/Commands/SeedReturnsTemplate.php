<?php
//backend/app/Console/Commands/SeedReturnsTemplate.php
namespace App\Console\Commands;

use App\Models\Customer;
use App\Models\Product;
use App\Models\ReturnRequest;
use App\Models\ReturnRequestLine;
use App\Models\ReturnStatusHistory;
use App\Models\User;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * Data staging halaman Return Material supaya sama dengan template "20 Menu Return":
 *  1. PT MULYA ADI       | CBM001 · Cabe Merah Bubuk · Bumbu & Rempah | Dibuat 17 Sep 2026 | Open
 *  2. Resto Jaya Makmur  | Balado001 · Bumbu Balado · Bumbu & Rempah  | Dibuat 24 Agu 2026 | Closed
 * Idempotent: dijalankan ulang memperbarui baris yang sama (kunci return_number RTN-TPL-001 / RTN-TPL-002).
 */
class SeedReturnsTemplate extends Command
{
    protected $signature = 'staging:seed-returns
        {--user= : id atau email salesperson pemilik retur (default: sales pertama)}
        {--force-group : timpa product_group kedua produk menjadi "Bumbu & Rempah" walau sudah terisi}';

    protected $description = 'Isi data staging retur agar tampilan Return Material sama dengan template';

    private const GROUP = 'Bumbu & Rempah';

    public function handle(): int
    {
        $user = $this->resolveUser();
        if (! $user) {
            $this->error('User tidak ditemukan.');

            return self::FAILURE;
        }

        $rows = [
            [
                'number' => 'RTN-TPL-001',
                'customer' => 'PT MULYA ADI',
                'code' => 'TPL-MULYA-ADI',
                'part' => 'CBM001',
                'desc' => 'Cabe Merah Bubuk',
                'qty' => 10,
                'status' => 'SUBMITTED',
                'rma' => null,
                'created' => '2026-09-17 09:00:00',
            ],
            [
                'number' => 'RTN-TPL-002',
                'customer' => 'Resto Jaya Makmur',
                'code' => 'TPL-RESTO-JAYA-MAKMUR',
                'part' => 'Balado001',
                'desc' => 'Bumbu Balado',
                'qty' => 5,
                'status' => 'RMA_ISSUED',
                'rma' => 'RMA-TPL-002',
                'created' => '2026-08-24 09:00:00',
            ],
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

                // Kategori di template = "Bumbu & Rempah". Produk yang sudah punya kategori lain tidak ditimpa
                // (kategori dipakai filter Product Group), kecuali dengan --force-group.
                if ($this->option('force-group') || blank($product->product_group)) {
                    $product->product_group = self::GROUP;
                    $product->save();
                } elseif ($product->product_group !== self::GROUP) {
                    $this->warn("{$r['part']}: product_group = \"{$product->product_group}\" (template: \"".self::GROUP.'"), tidak ditimpa.');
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

                $this->line("{$r['number']}: {$customer->name} | {$product->part_num} | {$r['status']} | {$r['created']}");
            }
        });

        $this->info("Selesai. Pemilik retur: {$user->name} (id {$user->id}).");

        return self::SUCCESS;
    }

    private function resolveUser(): ?User
    {
        $opt = $this->option('user');
        if ($opt) {
            return is_numeric($opt) ? User::find((int) $opt) : User::where('email', $opt)->first();
        }

        return User::where('role', 'sales')->orderBy('id')->first() ?? User::orderBy('id')->first();
    }
}