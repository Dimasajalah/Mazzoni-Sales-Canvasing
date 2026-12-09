<?php
// backend/app/Services/AR/ArLiveRefresher.php

namespace App\Services\AR;

use App\Models\ArInvoiceLine;
use App\Models\Invoice;
use App\Models\User;
use App\Services\Epicor\EpicorClient;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Throwable;

/**
 * Menyegarkan piutang satu sales langsung dari Epicor saat halaman AR dibuka.
 * Memakai penulis yang sama dengan ar:sync (tidak menghapus apa pun). Kegagalan hanya dicatat di log,
 * halaman tetap tampil dari data lokal.
 */
class ArLiveRefresher
{
    private const BAQ_ID = 'BMT_AgingAR';

    /** Jarak minimal antar penyegaran untuk pengguna yang sama (detik). */
    private const MIN_SECONDS = 15;

    /** Batas invoice yang diambil detailnya dalam satu penyegaran, supaya halaman tidak lama menunggu. */
    private const MAX_DETAILS = 5;

    public function __construct(
        private readonly EpicorClient $client,
        private readonly ArSyncWriter $writer,
        private readonly ArInvoiceDetailFetcher $fetcher,
        private readonly ArInvoiceDetailMapper $mapper
    ) {}

    /**
     * @return array{rows:int, created:int, updated:int}|null  null bila dilewati atau gagal
     */
    public function refreshFor(User $user): ?array
    {
        $code = trim((string) $user->salesperson_code);

        if ($user->role !== 'sales' || $code === '') {
            return null;
        }

        try {
            if (! Cache::add('ar-live-refresh:' . $user->id, 1, self::MIN_SECONDS)) {
                return null;
            }

            $filter = "Customer_SalesRepCode eq '" . str_replace("'", "''", $code) . "'";
            $rows = $this->client->getBaq(self::BAQ_ID, $filter);

            if ($rows === []) {
                return ['rows' => 0, 'created' => 0, 'updated' => 0];
            }

            $result = $this->writer->apply($rows, Carbon::now('Asia/Jakarta'));

            if (! empty($result['invoice_conflicts'])) {
                Log::warning('ArLiveRefresher: invoice dilewati, nomor sudah dipakai invoice non-Epicor', ['user' => $user->id, 'nomor' => $result['invoice_conflicts']]);
            }

            $this->fillMissingDetails($result['plan']['ok'] ?? []);

            return [
                'rows' => count($rows),
                'created' => (int) $result['invoices_created'],
                'updated' => (int) $result['invoices_updated'],
            ];
        } catch (Throwable $e) {
            Log::warning('ArLiveRefresher: gagal menyegarkan piutang', ['user' => $user->id, 'error' => $e->getMessage()]);

            return null;
        }
    }

    /**
     * Ambil detail (tipe, terms, alamat tagih, baris) untuk invoice yang belum punya baris, sama seperti
     * langkah detail di ar:sync --apply. Satu invoice gagal tidak menghentikan yang lain.
     *
     * @param  array<int, array<string, mixed>>  $planned
     */
    private function fillMissingDetails(array $planned): void
    {
        $fetched = 0;

        foreach ($planned as $row) {
            if ($fetched >= self::MAX_DETAILS) {
                return;
            }

            $num = (string) ($row['epicor_invoice_num'] ?? '');
            $invoice = $num === '' ? null : Invoice::where('epicor_invoice_num', $num)->first();

            if (! $invoice || ArInvoiceLine::where('invoice_id', $invoice->id)->exists()) {
                continue;
            }

            $fetched++;

            try {
                $data = $this->fetcher->fetch((int) $num);

                if ($data === null) {
                    continue;
                }

                $mapped = $this->mapper->map($data);

                DB::transaction(function () use ($invoice, $mapped) {
                    $invoice->forceFill($mapped['invoice'])->save();

                    foreach ($mapped['lines'] as $line) {
                        ArInvoiceLine::create($line + ['invoice_id' => $invoice->id]);
                    }
                });
            } catch (Throwable $e) {
                Log::warning('ArLiveRefresher: detail invoice gagal', ['invoice' => $num, 'error' => $e->getMessage()]);
            }
        }
    }
}