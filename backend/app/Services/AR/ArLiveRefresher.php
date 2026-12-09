<?php
// backend/app/Services/AR/ArLiveRefresher.php

namespace App\Services\AR;

use App\Models\User;
use App\Services\Epicor\EpicorClient;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Cache;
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

    public function __construct(
        private readonly EpicorClient $client,
        private readonly ArSyncWriter $writer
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
}