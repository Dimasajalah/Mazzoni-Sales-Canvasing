<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Menambah (tidak mengganti) lima order contoh dari template Figma "20 Menu Sales Order".
 * Order dengan nomor yang sudah ada dilewati; customer yang sudah ada tidak diubah.
 */
class SalesOrderTemplateSeeder extends Seeder
{
    public function run(): void
    {
        $sp = DB::table('sales_orders')->whereNotNull('salesperson_id')->orderByDesc('id')->value('salesperson_id');

        $rows = [
            ['no' => 'SOM/26/XI/0001', 'cust' => 'RM Sari Bahari', 'date' => '2026-11-06', 'total' => 13230000, 'status' => 'CONFIRMED'],
            ['no' => 'SOM/26/X/0042', 'cust' => 'Ace Brown, Ltd', 'date' => '2026-10-28', 'total' => 8400000, 'status' => 'CLOSED'],
            ['no' => 'SOM/26/X/0038', 'cust' => 'Addison, INC', 'date' => '2026-10-20', 'total' => 22750000, 'status' => 'CONFIRMED'],
            ['no' => 'SOM/26/IX/0019', 'cust' => 'Buckstar Coffee Company', 'date' => '2026-09-15', 'total' => 5100000, 'status' => 'CLOSED'],
            ['no' => 'SOM/26/IX/0011', 'cust' => 'Resto Jaya Makmur', 'date' => '2026-09-08', 'total' => 9800000, 'status' => 'CONFIRMED'],
        ];

        $added = 0;
        foreach ($rows as $i => $r) {
            if (DB::table('sales_orders')->where('order_number', $r['no'])->exists()) {
                $this->command?->info("Lewati {$r['no']} (sudah ada)");
                continue;
            }

            $custId = DB::table('customers')->where('name', $r['cust'])->value('id');
            if (! $custId) {
                $cust = ['name' => $r['cust']];
                $defaults = [
                    'customer_code' => 'CUST-S'.sprintf('%04d', $i + 1),
                    'customer_group' => 'Horeka',
                    'active' => 1,
                    'created_at' => now(),
                    'updated_at' => now(),
                ];
                foreach ($defaults as $k => $v) {
                    if (Schema::hasColumn('customers', $k)) {
                        $cust[$k] = $v;
                    }
                }
                $custId = DB::table('customers')->insertGetId($cust);
                $this->command?->info("Customer baru: {$r['cust']} (id {$custId})");
            }

            $stamp = $r['date'].' 09:00:00';
            $values = [
                'order_number' => $r['no'],
                'customer_id' => $custId,
                'salesperson_id' => $sp,
                'order_date' => $r['date'],
                'total' => $r['total'],
                'status' => $r['status'],
                'created_at' => $stamp,
                'updated_at' => $stamp,
            ];
            $order = [];
            foreach ($values as $k => $v) {
                if (Schema::hasColumn('sales_orders', $k)) {
                    $order[$k] = $v;
                }
            }
            DB::table('sales_orders')->insert($order);
            $added++;
            $this->command?->info("Ditambah {$r['no']} ({$r['cust']})");
        }

        $this->command?->info("Selesai: {$added} order ditambahkan.");
    }
}