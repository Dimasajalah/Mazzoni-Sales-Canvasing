<?php
// backend/app/Services/Epicor/EpicorQuoteLineService.php

namespace App\Services\Epicor;

use App\Models\Quote;
use App\Models\QuoteLine;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Log;
use Illuminate\Validation\ValidationException;
use Throwable;

/**
 * Sinkronisasi Quotation Lines ke Epicor (FDD 4.6 / 4.7).
 * Epicor menolak perubahan baris saat Quote berstatus Quoted, jadi Quoted dibuka dulu
 * (GetQuotedInfo + Update, seperti Epicor web), baris diubah, lalu dikunci lagi.
 */
class EpicorQuoteLineService
{
    private const SVC = 'Erp.BO.QuoteSvc';
    private const WHY = 'Quotation Lines diperbarui dari aplikasi';

    public function __construct(private readonly EpicorClient $client) {}

    public function push(Quote $quote): void
    {
        if (blank($quote->epicor_quote_num)) {
            return;
        }

        $quote->loadMissing(['lines.product', 'lines.packaging']);
        if ($quote->lines->isEmpty()) {
            return;
        }

        set_time_limit(240);
        $num = (int) $quote->epicor_quote_num;
        $lines = $quote->lines->sortBy('id')->values();
        $unlocked = false;

        try {
            if ((bool) ($this->load($num)['QuoteHed'][0]['Quoted'] ?? false)) {
                $this->setQuoted($num, false);
                $unlocked = true;
            }

            $existing = count($this->load($num)['QuoteDtl']);
            for ($i = $existing; $i < $lines->count(); $i++) {
                $this->addBlankLine($num, $lines[$i]);
            }

            // FDD 4.10 B09: Part baris berganti -> jalankan PartNum di Epicor (Epicor menyimpannya sendiri), lalu baris dibaca ulang agar SysRevID segar.
            $pre = $this->load($num);
            $preRows = $pre['QuoteDtl'];
            usort($preRows, fn($a, $b) => $a['QuoteLine'] <=> $b['QuoteLine']);
            foreach ($lines as $i => $local) {
                $want = $this->partOf($local);
                if (isset($preRows[$i]) && $want !== '' && ($preRows[$i]['PartNum'] ?? '') !== $want) {
                    $cur = $preRows[$i];
                    $cur['RowMod'] = 'U'; // Epicor hanya memproses baris ber-RowMod A atau U
                    $this->applyPart($pre, $cur, $want);
                }
            }

            $ds = $this->load($num);
            $rows = $ds['QuoteDtl'];
            usort($rows, fn($a, $b) => $a['QuoteLine'] <=> $b['QuoteLine']);
            foreach ($lines as $i => $local) {
                // FDD 4.10 B09: Part baris berganti -> jalankan PartNum di Epicor agar deskripsi, UOM, Product Group, dan harga ikut terisi.
                $want = $this->partOf($local);
                if ($want !== '' && ($rows[$i]['PartNum'] ?? '') !== $want) {
                    $cur = $rows[$i];
                    $cur['RowMod'] = 'U'; // Epicor hanya memproses baris ber-RowMod A atau U
                    $rows[$i] = $this->applyPart($ds, $cur, $want) ?? $rows[$i];
                }
                $desc = $rows[$i]['LineDesc'] ?? '';
                $rows[$i] = array_merge($rows[$i], $this->lineFields($local), $this->priceFields($local, $rows[$i]));
                if ($desc !== '') {
                    $rows[$i]['LineDesc'] = $desc;
                } // FDD 4.7 B04: deskripsi dari Epicor tidak ditimpa
                $rows[$i]['RowMod'] = 'U';
            }

            // Epicor mengambil harga Order dari QuoteQty, bukan ExpUnitPrice: samakan bila QuoteQty belum berharga.
            foreach (($ds['QuoteQty'] ?? []) as $q => $qty) {
                foreach ($rows as $r) {
                    if ((int) ($r['QuoteLine'] ?? 0) !== (int) ($qty['QuoteLine'] ?? -1)) {
                        continue;
                    }
                    $p = (float) ($r['ExpUnitPrice'] ?? 0);
                    if ($p > 0 && abs((float) ($qty['UnitPrice'] ?? 0) - $p) > 0.005) {
                        $ds['QuoteQty'][$q]['UnitPrice'] = $p;
                        $ds['QuoteQty'][$q]['DocUnitPrice'] = $p;
                        $ds['QuoteQty'][$q]['RowMod'] = 'U';
                    }
                    break;
                }
            }
            
            $ds['QuoteDtl'] = $rows;
            $this->client->callService(self::SVC, 'Update', ['ds' => $ds]);

            if ($unlocked) {
                $this->setQuoted($num, true);
                $unlocked = false;
            }
        } catch (Throwable $e) {
            if ($unlocked) {
                try {
                    $this->setQuoted($num, true);
                } catch (Throwable $e2) {
                    Log::error('Quotation Lines: gagal mengunci Quoted kembali', ['quote' => $num, 'error' => $e2->getMessage()]);
                }
            }
            Log::error('Quotation Lines: gagal menyimpan ke Epicor', ['quote' => $num, 'error' => $e->getMessage()]);
            throw ValidationException::withMessages(['lines' => ['Gagal menyimpan Quotation Lines ke Epicor. ' . $e->getMessage()]]);
        }

        // Total Quote dihitung Epicor (FDD 4.6 B06/B11): ambil dari Summary Epicor.
        $this->pullTotals($quote, $num);

        // Tanggal Quoted/Expires bisa berubah saat Quoted dikunci ulang.
        app(EpicorQuoteHeaderService::class)->pull($quote);
    }

    private function pullTotals(Quote $quote, int $num): void
    {
        try {
            $ds = $this->load($num);
            $h = $ds['QuoteHed'][0];
            $quote->forceFill([
                'subtotal' => (float) $h['DocTotalGrossValue'],
                'discount_total' => (float) $h['DocTotalDiscount'],
                'total' => (float) $h['DocTotalQuote'],
            ])->save();

            // FDD 4.7 B10: Need by / Ship by per baris dibaca dari Epicor (baris lokal ke-i = baris Epicor ke-i).
            $rows = $ds['QuoteDtl'] ?? [];
            usort($rows, fn($a, $b) => $a['QuoteLine'] <=> $b['QuoteLine']);
            foreach ($quote->lines()->orderBy('id')->get() as $i => $local) {
                if (! isset($rows[$i])) {
                    break;
                }
                QuoteLine::whereKey($local->id)->update([
                    'need_by_date' => filled($rows[$i]['NeedByDate'] ?? null) ? substr($rows[$i]['NeedByDate'], 0, 10) : null,
                    'ship_by_date' => filled($rows[$i]['ReqShipDate'] ?? null) ? substr($rows[$i]['ReqShipDate'], 0, 10) : null,
                    'prod_code' => filled($rows[$i]['ProdCode'] ?? null) ? $rows[$i]['ProdCode'] : null,
                    // FDD 4.7 B12: Ext Price, Less Discount (negatif), Total per baris dari Epicor.
                    'epicor_ext_price' => isset($rows[$i]['DocExtPriceDtl']) ? (float) $rows[$i]['DocExtPriceDtl'] : null,
                    'epicor_less_discount' => isset($rows[$i]['DocLessDiscount']) ? (float) $rows[$i]['DocLessDiscount'] : null,
                    'epicor_total_price' => isset($rows[$i]['DocTotalPrice']) ? (float) $rows[$i]['DocTotalPrice'] : null,
                    // FDD 4.7 B08: Unit Price dari Epicor (Price List Customer).
                    'unit_price' => (float) ($rows[$i]['ExpUnitPrice'] ?? 0),
                    // FDD 4.7 B04: Description dari Epicor (Part).
                    'description' => filled($rows[$i]['LineDesc'] ?? null) ? $rows[$i]['LineDesc'] : $local->description,
                ]);
            }
        } catch (Throwable $e) {
            Log::warning('Quotation Lines: gagal membaca total dari Epicor', ['quote' => $num, 'error' => $e->getMessage()]);
        }
    }

    /** Untuk pengecekan: baris dan total Quote seperti yang tersimpan di Epicor. */
    public function snapshot(int $epicorQuoteNum): array
    {
        $ds = $this->load($epicorQuoteNum);
        $lineKeys = array_flip(['QuoteLine', 'PartNum', 'RevisionNum', 'ProdCode', 'OrderQty', 'OrderUM', 'SellingExpectedQty', 'SellingExpectedUM', 'ExpUnitPrice', 'BMT_Disc1_c', 'BMT_Disc2_c', 'BMT_Disc3_c', 'BMT_Disc4_c', 'BMT_PackageSize_c', 'BMT_PackageUOM_c', 'BMT_PriceAftDisc_c', 'QuoteComment', 'ExtPriceDtl', 'LessDiscount', 'TotalPrice', 'NeedByDate', 'ReqShipDate']);
        $headKeys = array_flip(['Quoted', 'DateQuoted', 'ExpirationDate', 'TotalGrossValue', 'TotalDiscount', 'TotalQuote', 'QuoteAmt', 'DocTotalGrossValue', 'DocTotalDiscount', 'DocTotalQuote', 'DocQuoteAmt']);

        return [
            'head' => array_intersect_key($ds['QuoteHed'][0], $headKeys),
            'lines' => array_map(fn($l) => array_intersect_key($l, $lineKeys), $ds['QuoteDtl']),
        ];
    }

    private function load(int $num): array
    {
        return $this->client->callService(self::SVC, 'GetByID', ['quoteNum' => $num])['returnObj'];
    }


    private function partOf(QuoteLine $l): string
    {
        $p = $l->product;

        return (string) ($p->epicor_part_num ?: $p->part_num);
    }

    /**
     * FDD 4.7 B08: meniru Epicor web (isi PartNum -> QuoteDtlPartNumAfterChange).
     * Mengembalikan baris hasil Epicor, atau null bila Part tidak ada di master / gagal (perilaku lama dipakai).
     */
    private function applyPart(array $ds, array $row, string $part): ?array
    {
        if ($part === '') {
            return null;
        }

        try {
            $row['PartNum'] = $part;
            foreach ($ds as $k => $v) {
                if (is_array($v)) {
                    $ds[$k] = [];
                }
            }
            $ds['QuoteDtl'] = [$row];

            $out = $this->client->callService(self::SVC, 'QuoteDtlPartNumAfterChange', ['ds' => $ds, 'partHasSubstitutes' => false, 'uomCode' => ''])['parameters']['ds']['QuoteDtl'] ?? [];
            $r = $out[count($out) - 1] ?? null;

            return is_array($r) && ($r['PartExists'] ?? false) ? $r : null;
        } catch (Throwable $e) {
            Log::warning('Quotation Lines: gagal menjalankan Part di Epicor', ['part' => $part, 'error' => $e->getMessage()]);

            return null;
        }
    }

    /** Harga aplikasi hanya dikirim bila Epicor tidak memberi harga Price List untuk baris ini. */
    private function priceFields(QuoteLine $l, array $row): array
    {
        if (filled($row['PriceListCode'] ?? null)) {
            return [];
        }

        return ['ExpUnitPrice' => (float) $l->unit_price, 'DocExpUnitPrice' => (float) $l->unit_price];
    }

    /** Meniru Epicor web: baris asli + baris ubahan -> GetQuotedInfo -> Update (dengan Changes). */
    private function setQuoted(int $num, bool $value): void
    {
        $ds = $this->load($num);
        $orig = $ds['QuoteHed'][0];
        $mod = $orig;
        $mod['Quoted'] = $value;
        $mod['RowMod'] = 'U';
        $ds['QuoteHed'] = [$orig, $mod];

        $info = $this->client->callService(self::SVC, 'GetQuotedInfo', ['ds' => $ds])['parameters']['ds'];
        $i = count($info['QuoteHed']) - 1;
        $info['QuoteHed'][$i]['ChangeDescription'] = self::WHY;
        $info['QuoteHed'][$i]['RowMod'] = 'U';
        $this->client->callService(self::SVC, 'Update', ['ds' => $info]);
    }

    private function addBlankLine(int $num, QuoteLine $local): void
    {
        $new = $this->client->callService(self::SVC, 'GetNewQuoteDtl', ['ds' => $this->load($num), 'quoteNum' => $num])['parameters']['ds'];
        $i = count($new['QuoteDtl']) - 1;

        // FDD 4.7 B08: Epicor mengisi deskripsi, UOM, dan harga Price List dari Part (seperti layar Epicor).
        $base = $this->applyPart($new, $new['QuoteDtl'][$i], $this->partOf($local)) ?? $new['QuoteDtl'][$i];

        $row = array_merge($base, $this->lineFields($local), $this->priceFields($local, $base));
        // FDD 4.7 B04: Description terisi dari Part (Epicor), bukan teks ketikan app.
        if (($base['LineDesc'] ?? '') !== '') {
            $row['LineDesc'] = $base['LineDesc'];
        }
        $row['RowMod'] = 'A';
        $new['QuoteDtl'][$i] = $row;
        $this->client->callService(self::SVC, 'Update', ['ds' => $new]);
    }

    /** Field baris Epicor dari baris lokal (FDD 4.7). MOQ belum ada di Epicor, tetap lokal. */
    private function lineFields(QuoteLine $l): array
    {
        $p = $l->product;

        $fields = [
            'PartNum' => $p->epicor_part_num ?: $p->part_num,
            'RevisionNum' => (string) ($p->revision ?? ''),
            'LineDesc' => $l->description ?: $p->description,
            'OrderQty' => (float) $l->qty_kg,
            'OrderUM' => 'KG',
            'SellingExpectedQty' => (float) $l->qty_pcs,
            'BMT_Disc1_c' => (float) $l->disc1_percent,
            'BMT_Disc2_c' => (float) $l->disc2_percent,
            'BMT_Disc3_c' => (float) $l->disc3_percent,
            'BMT_Disc4_c' => (float) $l->disc4_percent,
            'BMT_PackageSize_c' => (float) $l->gramasi_gr > 0 ? rtrim(rtrim(number_format((float) $l->gramasi_gr, 4, '.', ''), '0'), '.') : '',
            'BMT_PackageUOM_c' => 'GR',
            'QuoteComment' => (string) ($l->notes ?? ''),
        ];

        $code = filled($l->prod_code) ? strtoupper(trim($l->prod_code)) : $this->prodCode($p->product_group);
        if ($code !== null) {
            $fields['ProdCode'] = $code;
        }

        return $fields;
    }

    /** Daftar Product Group Epicor untuk dropdown Line Detail (FDD 4.7 B01): [{code, description}]. */
    public function prodGroups(): array
    {
        $list = Cache::get('epicor.prodgrup.list');
        if (is_array($list) && $list !== []) {
            return $list;
        }

        try {
            $r = $this->client->callService('Erp.BO.ProdGrupSvc', 'GetList', ['whereClause' => '', 'pageSize' => 200, 'absolutePage' => 1]);
            $list = [];
            foreach ($r['returnObj']['ProdGrupList'] ?? [] as $x) {
                $list[] = ['code' => (string) $x['ProdCode'], 'description' => (string) ($x['Description'] ?? '')];
            }
            if ($list !== []) {
                Cache::put('epicor.prodgrup.list', $list, 86400);
            }

            return $list;
        } catch (Throwable $e) {
            Log::warning('Quotation Lines: gagal membaca daftar Product Group Epicor', ['error' => $e->getMessage()]);

            return [];
        }
    }

    /** Product Group lokal -> kode Epicor (cocok ke kode atau deskripsi, tanpa membedakan huruf besar kecil). */
    private function prodCode(?string $group): ?string
    {
        if (blank($group)) {
            return null;
        }

        $map = Cache::get('epicor.prodgrup');
        if (! is_array($map) || $map === []) {
            try {
                $r = $this->client->callService('Erp.BO.ProdGrupSvc', 'GetList', ['whereClause' => '', 'pageSize' => 200, 'absolutePage' => 1]);
                $map = [];
                foreach ($r['returnObj']['ProdGrupList'] ?? [] as $x) {
                    $map[strtoupper((string) $x['ProdCode'])] = strtoupper((string) ($x['Description'] ?? ''));
                }
                if ($map !== []) {
                    Cache::put('epicor.prodgrup', $map, 86400);
                }
            } catch (Throwable $e) {
                Log::warning('Quotation Lines: gagal membaca Product Group Epicor', ['error' => $e->getMessage()]);

                return null;
            }
        }

        $g = strtoupper(trim($group));
        if (isset($map[$g])) {
            return $g;
        }
        $code = array_search($g, $map, true);

        return $code === false ? null : (string) $code;
    }
}
