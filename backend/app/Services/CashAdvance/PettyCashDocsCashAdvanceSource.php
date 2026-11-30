<?php
//backend/app/Services/CashAdvance/PettyCashDocsCashAdvanceSource.php
namespace App\Services\CashAdvance;

use App\Models\SalesCashDeskMap;
use App\Services\Epicor\EpicorClient;

/**
 * Sumber notifikasi "terima transfer kas" yang reuse BAQ BMT_PettyCash_Docs (sudah terbukti jalan
 * lewat EpicorPettyCashDashboardSource) -- pengganti BAQ MZN_CashAdvanceIssued yang ternyata belum
 * ada di Epicor (404 saat dicoba 2026-11-03). Loop ke semua desk aktif di SalesCashDeskMap, ambil
 * baris arah CR (uang masuk) per desk. "recipient" diisi dari sales_username yang sudah kita tau
 * pasti (bukan ditebak dari nama kolom Epicor seperti versi lama) -- lebih akurat, dan tidak perlu
 * BAQ/UD field tambahan di Epicor.
 */
class PettyCashDocsCashAdvanceSource implements CashAdvanceSource
{
    public function __construct(private readonly EpicorClient $client)
    {
    }

    public function fetch(): array
    {
        $maps = SalesCashDeskMap::where('active', true)->get(['sales_username', 'cash_desk_id']);

        $rows = [];
        foreach ($maps as $map) {
            $docs = $this->client->getBaqWithParams(
                'BMT_PettyCash_Docs',
                ['CashDeskID' => $map->cash_desk_id],
                "PCashDoc_Direction eq 'CR' and PCashDoc_Posted eq true", // FDD 4.3-B01: hanya Posted true yang bikin notifikasi
            );

            foreach ($docs as $r) {
                $refNum = $r['PCashDoc_ReferenceNum'] ?? null;
                $createDate = (string) ($r['PCashDoc_CreateDate'] ?? '');

                $rows[] = [
                    'doc_key' => $map->cash_desk_id.'-'.$refNum,
                    'cash_desk_id' => $map->cash_desk_id,
                    'cash_desk_to' => null,
                    'cash_desk_to_name' => null,
                    'reference_num' => is_numeric($refNum) ? (int) $refNum : null,
                    'legal_number' => ($r['PCashDoc_LegalNumber'] ?? '') !== '' ? $r['PCashDoc_LegalNumber'] : null,
                    'apply_date' => $createDate !== '' ? substr($createDate, 0, 10) : null,
                    'amount' => (float) ($r['PCashDoc_CashAmt'] ?? 0),
                    'currency' => 'IDR',
                    'recipient' => $map->sales_username,
                ];
            }
        }

        return $rows;
    }
}