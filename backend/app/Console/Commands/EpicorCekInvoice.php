<?php

namespace App\Console\Commands;

use App\Services\Epicor\EpicorClient;
use Illuminate\Console\Command;
use Throwable;

class EpicorCekInvoice extends Command
{
    /**
     * php artisan epicor:cek-invoice 10000
     * Hanya membaca. Tidak mengubah apa pun di Epicor maupun di database lokal.
     */
    protected $signature = 'epicor:cek-invoice {nums* : Nomor invoice AR di Epicor (InvoiceNum)} {--semua : tampilkan semua kolom, termasuk yang kosong}';

    protected $description = 'Baca saja: tampilkan header dan baris satu invoice AR dari Epicor (Erp.BO.ARInvoiceSvc/GetByID) dengan nama field asli';

    private const SKIP = ['SysRowID', 'SysRevID', 'RowMod', 'BitFlag', 'ChangeDescription', 'ChangedBy', 'ChangeDate', 'ChangeTime'];

    public function handle(EpicorClient $client): int
    {
        foreach ((array) $this->argument('nums') as $num) {
            $num = (int) $num;
            $this->info("=== Invoice {$num}");

            try {
                $res = $client->callService('Erp.BO.ARInvoiceSvc', 'GetByID', ['invoiceNum' => $num]);
            } catch (Throwable $e) {
                $this->error($e->getMessage());

                continue;
            }

            $data = $res['returnObj'] ?? $res;

            $this->line('Tabel di respons: ' . implode(', ', array_map(
                fn ($k, $v) => $k . '(' . (is_array($v) ? count($v) : '-') . ')',
                array_keys($data),
                array_values($data)
            )));

            $head = $data['InvcHead'][0] ?? null;
            $this->newLine();
            $this->line('InvcHead:');
            if (! $head) {
                $this->warn('  tidak ada (invoice tidak ditemukan atau akses ditolak)');
            } else {
                $this->dump($head);
            }

            $lines = $data['InvcDtl'] ?? [];
            $this->newLine();
            $this->line('InvcDtl: ' . count($lines) . ' baris');
            foreach (array_slice($lines, 0, 3) as $i => $line) {
                $this->line('  --- baris ' . ($i + 1));
                $this->dump($line, '    ');
            }

            $this->newLine();
        }

        return self::SUCCESS;
    }

    private function dump(array $row, string $indent = '  '): void
    {
        foreach ($row as $k => $v) {
            if (in_array($k, self::SKIP, true) || is_array($v)) {
                continue;
            }
            if (! $this->option('semua') && ($v === null || $v === '' || $v === 0 || $v === 0.0 || $v === false)) {
                continue;
            }
            $this->line(sprintf('%s%-28s %s', $indent, $k, json_encode($v, JSON_UNESCAPED_UNICODE)));
        }
    }
}