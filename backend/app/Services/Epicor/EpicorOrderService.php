<?php
//BACKEND/app/Services/Epicor/EpicorOrderService.php
namespace App\Services\Epicor;

use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Cache;
use RuntimeException;
use Throwable;

/** FDD 4.10 B04 dan 4.11: Order dibuat Epicor lewat Task QWIN (CreateOrder); nomor Order dibaca dari OrderDtl.QuoteNum. */
class EpicorOrderService
{
    public function __construct(private readonly EpicorClient $client) {}

    /**
     * Isi CreateOrder pada Task QWIN yang sudah Win. created=false bila Order sudah pernah diminta.
     *
     * @return array{created: bool, since: ?string}
     */
    public function requestOrder(int $quoteNum): array
    {
        $list = $this->client->callService('Erp.BO.TaskSvc', 'GetList', [
            'whereClause' => "Key1 = '" . $quoteNum . "'",
            'pageSize' => 50,
            'absolutePage' => 1,
        ])['returnObj']['TaskList'] ?? [];

        $row = collect($list)->first(fn($t) => ($t['TaskID'] ?? null) === 'QWIN' && ! empty($t['Complete']) && ($t['Conclusion'] ?? '') === 'WIN');
        if (! $row) {
            throw new RuntimeException('Quote Result (QWIN) belum Win di Epicor Quote ' . $quoteNum . '.');
        }

        $since = filled($row['CompleteDate'] ?? null) ? substr((string) $row['CompleteDate'], 0, 10) : null;
        if (! empty($row['CreateOrder'])) {
            return ['created' => false, 'since' => $since];
        }

        $ds = $this->client->callService('Erp.BO.TaskSvc', 'GetByID', [
            'relatedToFile' => 'QuoteHed',
            'key1' => (string) $quoteNum,
            'key2' => '',
            'key3' => '',
            'taskID' => 'QWIN',
            'taskSeqNum' => (int) $row['TaskSeqNum'],
        ])['returnObj'];
        $ds['Task'][0]['CreateOrder'] = true;
        $ds['Task'][0]['RowMod'] = 'U';
        $this->client->callService('Erp.BO.TaskSvc', 'Update', ['ds' => $ds]);

        return ['created' => true, 'since' => $since];
    }

    /**
     * Cari Order Epicor yang barisnya berasal dari Quote ini (OrderDtl.QuoteNum). Order terbaru dicek lebih dulu.
     *
     * @return array{order_number: int, total: float, order_date: ?string, po: ?string}|null
     */
    public function findOrder(int $quoteNum, ?string $since = null): ?array
    {
        $custNum = (int) ($this->client->callService('Erp.BO.QuoteSvc', 'GetByID', ['quoteNum' => $quoteNum])['returnObj']['QuoteHed'][0]['CustNum'] ?? 0);
        if ($custNum <= 0) {
            return null;
        }

        $rows = [];
        if ($since) {
            try {
                $rows = $this->orderList('CustNum = ' . $custNum . " AND OrderDate >= '" . Carbon::parse($since)->subDay()->toDateString() . "'");
            } catch (Throwable $e) {
                $rows = [];
            }
        }
        if (! $rows) {
            $rows = $this->orderList('CustNum = ' . $custNum);
        }

        foreach (array_slice(array_reverse($rows), 0, 15) as $r) {
            $ds = $this->client->callService('Erp.BO.SalesOrderSvc', 'GetByID', ['orderNum' => (int) $r['OrderNum']])['returnObj'];
            $hit = collect($ds['OrderDtl'] ?? [])->contains(fn($d) => (int) ($d['QuoteNum'] ?? 0) === $quoteNum);
            if ($hit) {
                $h = $ds['OrderHed'][0] ?? [];

                return [
                    'order_number' => (int) $r['OrderNum'],
                    'total' => (float) ($h['DocOrderAmt'] ?? $h['OrderAmt'] ?? 0),
                    'order_date' => substr((string) ($h['OrderDate'] ?? ''), 0, 10) ?: null,
                    'po' => $h['PONum'] ?? null,
                ];
            }
        }

        return null;
    }

    /** FDD 4.12: Order Header dari Epicor, dalam bentuk yang dipakai layar Sales Order (id null = Order Epicor). */
    public function detail(int $orderNum): ?array
    {
        try {
            $ds = $this->client->callService('Erp.BO.SalesOrderSvc', 'GetByID', ['orderNum' => $orderNum])['returnObj'];
        } catch (Throwable $e) {
            if (stripos($e->getMessage(), 'not found') !== false || str_contains($e->getMessage(), '404')) {
                return null;
            }
            throw $e;
        }
        $h = $ds['OrderHed'][0] ?? null;
        if (! $h) {
            return null;
        }

        $lines = collect($ds['OrderDtl'] ?? []);
        $quoteNum = (int) ($lines->pluck('QuoteNum')->filter()->first() ?? 0);
        $custNum = (int) ($h['CustNum'] ?? 0);
        $date = fn($v) => filled($v) ? substr((string) $v, 0, 10) : null;

        $shelf = null;
        if ($custNum > 0) {
            try {
                $shelf = $this->client->callService('Erp.BO.CustomerSvc', 'GetByID', ['custNum' => $custNum])['returnObj']['Customer'][0]['MinShelfLife_c'] ?? null;
            } catch (Throwable $e) {
                $shelf = null;
            }
        }

        $reps = [];
        for ($i = 1; $i <= 3; $i++) {
            $code = (string) ($h['SalesRepCode' . $i] ?? '');
            $reps[] = $code === '' ? null : [
                'code' => $code,
                'name' => ($h['SalesRepName' . $i] ?? '') !== '' ? $h['SalesRepName' . $i] : $code,
                'percent' => (float) ($h['RepSplit' . $i] ?? 0),
            ];
        }

        $addr = array_values(array_filter(array_map('trim', explode("\n", (string) ($h['ShipToAddressFormatted'] ?? '')))));
        if (count($addr) > 1) {
            array_shift($addr); // baris pertama = nama customer
        }

        return [
            'id' => null,
            'order_number' => (string) $h['OrderNum'],
            'epicor_order_num' => (int) $h['OrderNum'],
            'quote_num' => $quoteNum ?: null,
            'customer_po' => (string) ($h['PONum'] ?? ''),
            'order_date' => $date($h['OrderDate'] ?? null),
            'discount' => (float) ($h['DocTotalDiscount'] ?? 0),
            'charges' => (float) ($h['DocTotalCharges'] ?? 0),
            'total' => (float) ($h['DocOrderAmt'] ?? $h['OrderAmt'] ?? 0),
            'customer' => [
                'name' => $h['CustomerName'] ?? '',
                'cust_id' => $h['CustomerCustID'] ?? '',
                'address' => implode(', ', $addr),
            ],
            'lines' => $lines->map(fn($d) => $this->mapLine($d))->values()->all(),
            'epicor' => [
                'open' => (bool) ($h['OpenOrder'] ?? false),
                'held' => (bool) ($h['OrderHeld'] ?? false),
                'need_by' => $date($h['NeedByDate'] ?? null),
                'ship_by' => $date($h['RequestDate'] ?? null),
                'terms' => $h['TermsCode'] ?? '',
                'terms_desc' => $h['TermsCodeDescription'] ?? '',
                'sold_to_contact' => $h['SoldToContactName'] ?? '',
                'bill_to_contact' => $h['BTContactName'] ?? '',
                'ship_to' => ($h['ShipToNum'] ?? '') !== '' ? ($h['ShipToNumName'] ?? '') : '',
                'ship_to_contact' => $h['ShipToContactName'] ?? '',
                'entered_by' => $h['EntryPerson'] ?? '',
                'comment' => $h['OrderComment'] ?? '',
                'min_shelf_life' => $shelf,
                'salespersons' => $reps,
            ],
        ];
    }

    /** FDD 4.17 B01-B03: Order Totals dibaca dari OrderHed (hanya baca, dihitung Epicor). */
    public function totals(int $orderNum): ?array
    {
        try {
            $ds = $this->client->callService('Erp.BO.SalesOrderSvc', 'GetByID', ['orderNum' => $orderNum])['returnObj'];
        } catch (Throwable $e) {
            if (stripos($e->getMessage(), 'not found') !== false || str_contains($e->getMessage(), '404')) {
                return null;
            }
            throw $e;
        }
        $h = $ds['OrderHed'][0] ?? null;
        if (! $h) {
            return null;
        }
        $n = fn(string $k): float => (float) ($h[$k] ?? 0);

        return [
            'order_number' => (string) $h['OrderNum'],
            'customer_name' => (string) ($h['CustomerName'] ?? ''),
            'open' => (bool) ($h['OpenOrder'] ?? false),
            'lines' => (int) ($h['TotalLines'] ?? 0),
            'releases' => (int) ($h['TotalReleases'] ?? 0),
            'charges' => $n('DocTotalCharges'),
            'discount' => $n('DocTotalDiscount'),
            'misc' => $n('DocTotalMisc'),
            'tax' => $n('DocTotalTax'),
            'rounding' => $n('DocRounding'),
            'order_total' => $n('DocOrderAmt'),
            'deposit_balance' => $n('DocDepositBal'),
            'advance_balance' => $n('DocTotalAdvBill'),
            'commissions' => $n('DocTotalComm'),
            'net_sale' => $n('DocTotalNet'),
        ];
    }

    /** FDD 4.17 B04-B07: Document Flow. Order Explorer (GetSalesOrderRelationshipMap) + Deposit (DepSearchSvc.GetDeposits). */
    public function documentFlow(int $orderNum): array
    {
        $raw = $this->client->callService('Erp.BO.SalesOrderSvc', 'GetSalesOrderRelationshipMap', [
            'orderNum' => $orderNum,
            'maxNumOfCards' => 3,
        ])['returnObj'] ?? '';
        $map = is_string($raw) ? (json_decode($raw, true) ?: []) : (array) $raw;

        $docs = [];
        foreach (($map['pages'] ?? []) as $p) {
            foreach (($p['data'] ?? []) as $d) {
                $texts = $d['texts'] ?? [];
                $date = null;
                if (preg_match('#^(\d{1,2})/(\d{1,2})/(\d{4})$#', trim((string) ($texts[0] ?? '')), $m)) {
                    $date = sprintf('%04d-%02d-%02d', $m[3], $m[1], $m[2]); // Explorer memakai format M/D/YYYY
                }
                $docs[] = [
                    'type' => (string) ($p['name'] ?? ''),
                    'code' => (string) ($d['link'] ?? ''),
                    'date' => $date,
                    'amount' => (float) preg_replace('/[^0-9.\-]/', '', (string) ($texts[1] ?? '')),
                    'amount_text' => (string) ($texts[1] ?? ''),
                    'texts' => $texts,
                    'open' => str_contains(implode(' ', $d['icons'] ?? []), 'lock-open'),
                    'current' => (bool) ($p['isCurrentPage'] ?? false),
                ];
            }
        }

        $deposits = [];
        $depositsOk = true;
        try {
            $dep = $this->client->callService('Erp.BO.DepSearchSvc', 'GetDeposits', [
                'ipOrderNum' => (string) $orderNum,
                'ds' => (object) [],
            ]);
            $deposits = $dep['parameters']['ds']['DepSearchTot'] ?? [];
        } catch (Throwable $e) {
            $depositsOk = false;
        }

        return ['docs' => $docs, 'deposits' => $deposits, 'deposits_ok' => $depositsOk];
    }

    private function orderList(string $where): array
    {
        return $this->client->callService('Erp.BO.SalesOrderSvc', 'GetList', [
            'whereClause' => $where,
            'pageSize' => 100,
            'absolutePage' => 1,
        ])['returnObj']['OrderHedList'] ?? [];
    }

    /** Daftar Terms Epicor untuk dropdown Order Header (Erp.BO.TermsSvc). */
    public function terms(): array
    {
        $r = app(EpicorClient::class)->callService('Erp.BO.TermsSvc', 'GetList', [
            'whereClause' => '', 'pageSize' => 100, 'absolutePage' => 0,
        ]);
        $out = [];
        foreach (($r['returnObj']['TermsList'] ?? []) as $x) {
            $code = (string) ($x['TermsCode'] ?? '');
            if ($code === '') { continue; }
            $desc = (string) ($x['Description'] ?? '');
            $out[] = ['code' => $code, 'description' => $desc !== '' ? $desc : $code];
        }
        return $out;
    }

    /** Simpan Terms dan/atau Sales Order Comment ke Epicor (Order Header). null = tidak diubah. */
    public function updateHeader(int $orderNum, ?string $termsCode, ?string $comment): array
    {
        $c = app(EpicorClient::class);
        $g = $c->callService('Erp.BO.SalesOrderSvc', 'GetByID', ['orderNum' => $orderNum]);
        $h = $g['returnObj']['OrderHed'][0] ?? null;
        if (!$h) {
            throw new \RuntimeException('Order Epicor tidak ditemukan.');
        }

        $changed = false;
        if ($termsCode !== null && $termsCode !== (string) ($h['TermsCode'] ?? '')) {
            $valid = array_column($this->terms(), 'code');
            if (!in_array($termsCode, $valid, true)) {
                throw new \InvalidArgumentException('Terms tidak dikenal: ' . $termsCode);
            }
            $h['TermsCode'] = $termsCode;
            $changed = true;
        }
        if ($comment !== null && $comment !== (string) ($h['OrderComment'] ?? '')) {
            $h['OrderComment'] = $comment;
            $changed = true;
        }

        if ($changed) {
            $h['RowMod'] = 'U';
            $c->callService('Erp.BO.SalesOrderSvc', 'Update', ['ds' => ['OrderHed' => [$h]]]);
        }
        return $this->detail($orderNum);
    }

    
    private const SVC = 'Erp.BO.SalesOrderSvc';

    /** FDD 4.14: satu pintu panggilan Epicor. ErrorMessage Epicor diteruskan sebagai DomainException agar tampil apa adanya. */
    private function call(string $service, string $method, array $params): array
    {
        try {
            return $this->client->callService($service, $method, $params);
        } catch (Throwable $e) {
            if (preg_match('/"ErrorMessage"\s*:\s*"((?:[^"\\\\]|\\\\.)*)"/', $e->getMessage(), $m)) {
                $msg = json_decode('"' . $m[1] . '"');
                if (is_string($msg) && $msg !== '') {
                    throw new \DomainException($msg, 0, $e);
                }
            }
            throw $e;
        }
    }

    /** Cache 10 menit; bila cache bermasalah, tetap lanjut tanpa cache. */
    private function cached(string $key, \Closure $fn): array
    {
        try {
            $hit = Cache::get($key);
        } catch (Throwable $e) {
            $hit = null;
        }
        if (is_array($hit)) {
            return $hit;
        }
        $val = $fn();
        try {
            Cache::put($key, $val, 600);
        } catch (Throwable $e) {
            // abaikan
        }

        return $val;
    }

    private function emptyDs(array $rows = []): array
    {
        $ds = [];
        foreach (['HedTaxSum', 'OHOrderMsc', 'OrderDtl', 'OrderDtlAttch', 'OrderDtlEDIAck', 'OrderHed', 'OrderHedAttch', 'OrderHedUPS', 'OrderHist', 'OrderMsc', 'OrderRel', 'OrderRelTax', 'OrderRepComm', 'OrderSched', 'PartSubs', 'SNFormat', 'SelectedSerialNumbers', 'TaxConnectStatus'] as $t) {
            $ds[$t] = [];
        }
        $ds['OrderDtl'] = $rows;

        return $ds;
    }

    private function dsOf(array $r): array
    {
        return $r['parameters']['ds'] ?? $r['returnObj']['ds'] ?? $r['returnObj'] ?? [];
    }

    /** Ambil baris OrderDtl: lineNum null = baris baru (RowMod A / OrderLine 0), selain itu cocokkan OrderLine. */
    private function pickRow(array $ds, ?int $lineNum, array $fallback): array
    {
        $hit = null;
        foreach (($ds['OrderDtl'] ?? []) as $r) {
            $ok = $lineNum === null
                ? (($r['RowMod'] ?? '') === 'A' || (int) ($r['OrderLine'] ?? -1) === 0)
                : (int) ($r['OrderLine'] ?? -1) === $lineNum;
            if ($ok) {
                $hit = $r;
            }
        }

        return $hit ?? $fallback;
    }

    /** FDD 4.14: satu baris OrderDtl dalam bentuk yang dipakai layar Line Detail. */
    private function mapLine(array $d): array
    {
        $f = fn($k) => (float) ($d[$k] ?? 0);
        $unit = (float) ($d['DocUnitPrice'] ?? $d['UnitPrice'] ?? 0);
        $qty = $f('SellingQuantity');

        return [
            'line' => $d['OrderLine'] ?? null,
            'part_num' => $d['PartNum'] ?? '',
            'description' => $d['LineDesc'] ?? '',
            'revision' => $d['RevisionNum'] ?? '',
            'quote_num' => ((int) ($d['QuoteNum'] ?? 0)) ?: null,
            'quote_line' => ((int) ($d['QuoteLine'] ?? 0)) ?: null,
            'product_group' => $d['ProdCode'] ?? '',
            'product_group_desc' => $d['ProdCodeDescription'] ?? '',
            'sales_category' => $d['SalesCatID'] ?? '',
            'sales_category_desc' => $d['SalesCatIDDescription'] ?? '',
            'qty' => $qty,
            'uom' => $d['SalesUM'] ?? '',
            'unit_price' => $unit,
            'ext_price' => $f('DocExtPriceDtl') ?: round($unit * $qty, 2), // DocExtPriceDtl dari Epicor (FDD 4.15 B04); bila belum terisi (pratinjau) dihitung sendiri
            'discount' => (float) ($d['DocDiscount'] ?? $d['Discount'] ?? 0),
            'disc1' => $f('BMT_Disc1_c'),
            'disc2' => $f('BMT_Disc2_c'),
            'disc3' => $f('BMT_Disc3_c'),
            'disc4' => $f('BMT_Disc4_c'),
            'price_after_disc' => $f('BMT_PriceAftDisc_c'), // harga satuan setelah diskon, bukan total
            'line_total' => $f('DocTotalPrice'),
            'open' => (bool) ($d['OpenLine'] ?? true),
            'on_hand' => $f('OnHandQuantity'),
            'available' => $f('AvailableQuantity'),
            'this_line' => $f('ThisOrderInvtyQty'),
            'shipped' => $f('TotalShipped'),
            'comment' => (string) ($d['OrderComment'] ?? ''),
            'releases' => (int) ($d['TotalReleases'] ?? 0),
        ];
    }

    /** Dropdown Product Group (Erp.BO.ProdGrupSvc). */
    public function productGroups(): array
    {
        return $this->cached('epicor:prodgrup', function () {
            $r = $this->call('Erp.BO.ProdGrupSvc', 'GetList', ['whereClause' => '', 'pageSize' => 0, 'absolutePage' => 0]);
            $out = [];
            foreach (($r['returnObj']['ProdGrupList'] ?? []) as $x) {
                $code = (string) ($x['ProdCode'] ?? '');
                if ($code !== '') {
                    $out[] = ['code' => $code, 'description' => (string) ($x['Description'] ?? '')];
                }
            }

            return $out;
        });
    }

    /** Dropdown Sales Category (Erp.BO.SalesCatSvc). */
    public function salesCategories(): array
    {
        return $this->cached('epicor:salescat', function () {
            $r = $this->call('Erp.BO.SalesCatSvc', 'GetList', ['whereClause' => '', 'pageSize' => 0, 'absolutePage' => 0]);
            $out = [];
            foreach (($r['returnObj']['SalesCatList'] ?? []) as $x) {
                $code = (string) ($x['SalesCatID'] ?? '');
                if ($code !== '') {
                    $out[] = ['code' => $code, 'description' => (string) ($x['Description'] ?? '')];
                }
            }

            return $out;
        });
    }

    private function uomMaster(): array
    {
        return $this->cached('epicor:uom', function () {
            $r = $this->call('Erp.BO.UOMSvc', 'GetList', ['whereClause' => '', 'pageSize' => 0, 'absolutePage' => 0]);
            $out = [];
            foreach (($r['returnObj']['UOMList'] ?? []) as $x) {
                $code = (string) ($x['UOMCode'] ?? '');
                if ($code !== '') {
                    $out[$code] = [
                        'code' => $code,
                        'description' => (string) ($x['UOMDesc'] ?? '') !== '' ? (string) $x['UOMDesc'] : $code,
                        'allow_decimals' => (bool) ($x['AllowDecimals'] ?? true),
                        'decimals' => (int) ($x['NumOfDec'] ?? 2),
                    ];
                }
            }

            return $out;
        });
    }

    /** Dropdown UOM per Part: baris PartUOM yang Active dan TrackOnHand (sama dengan dropdown web Epicor). */
    public function uoms(string $partNum): array
    {
        return $this->cached('epicor:partuom:' . md5($partNum), function () use ($partNum) {
            $r = $this->call('Erp.BO.PartSvc', 'GetByID', ['partNum' => $partNum]);
            $master = $this->uomMaster();
            $out = [];
            foreach (($r['returnObj']['PartUOM'] ?? []) as $x) {
                if (empty($x['Active']) || empty($x['TrackOnHand'])) {
                    continue;
                }
                $code = (string) ($x['UOMCode'] ?? '');
                $m = $master[$code] ?? null;
                $out[] = [
                    'code' => $code,
                    'description' => $m['description'] ?? $code,
                    'allow_decimals' => $m['allow_decimals'] ?? true,
                    'decimals' => $m['decimals'] ?? 2,
                ];
            }

            return $out;
        });
    }

    /** Ringan, hanya untuk cek akses: apakah Order ada dan nomor Quote asalnya. */
    public function ownerRef(int $orderNum): array
    {
        try {
            $ds = $this->call(self::SVC, 'GetByID', ['orderNum' => $orderNum])['returnObj'] ?? [];
        } catch (Throwable $e) {
            if (stripos($e->getMessage(), 'not found') !== false || str_contains($e->getMessage(), '404')) {
                return ['exists' => false, 'quote_num' => null];
            }
            throw $e;
        }
        if (empty($ds['OrderHed'][0])) {
            return ['exists' => false, 'quote_num' => null];
        }
        $q = (int) (collect($ds['OrderDtl'] ?? [])->pluck('QuoteNum')->filter()->first() ?? 0);

        return ['exists' => true, 'quote_num' => $q ?: null];
    }

    /** FDD 4.14: satu baris Order Epicor (bentuk mapLine) + nomor Order. null bila tidak ada. */
    public function line(int $orderNum, int $lineNum): ?array
    {
        try {
            $ds = $this->call(self::SVC, 'GetByID', ['orderNum' => $orderNum])['returnObj'] ?? [];
        } catch (Throwable $e) {
            if (stripos($e->getMessage(), 'not found') !== false || str_contains($e->getMessage(), '404')) {
                return null;
            }
            throw $e;
        }
        $row = $this->pickRow($ds, $lineNum, []);
        if (! $row) {
            return null;
        }

        return ['order_number' => (string) $orderNum, 'epicor_order_num' => $orderNum] + $this->mapLine($row);
    }

    /**
     * FDD 4.14: tambah (lineNum null) atau ubah satu baris Order Epicor.
     * Urutan terbukti: ChangePartNumMaster -> ChangeSalesUOM -> ChangeSellingQtyMaster -> ChangeUnitPrice
     * -> isi Disc/Comment/Product Group/Sales Category -> MasterUpdate. commit=false = pratinjau (tidak menyimpan).
     * Nilai yang dikirim menang atas hasil hitung Epicor; kolom yang tidak dikirim (null) dibiarkan.
     *
     * @param array{part_num?:?string,product_group?:?string,sales_category?:?string,uom?:?string,qty?:mixed,unit_price?:mixed,disc1?:mixed,disc2?:mixed,disc3?:mixed,disc4?:mixed,comment?:?string} $in
     * @return array{saved: bool, line: array}
     */
    public function saveLine(int $orderNum, ?int $lineNum, array $in, bool $commit = true): array
    {
        $isNew = $lineNum === null;
        if ($isNew) {
            if (trim((string) ($in['part_num'] ?? '')) === '') {
                throw new \InvalidArgumentException('Part wajib diisi.');
            }
            $r = $this->call(self::SVC, 'GetNewOrderDtl', ['ds' => $this->emptyDs(), 'orderNum' => $orderNum]);
            $row = $this->pickRow($this->dsOf($r), null, []);
            if (! $row) {
                throw new RuntimeException('Epicor tidak mengembalikan baris Order baru.');
            }
        } else {
            $g = $this->call(self::SVC, 'GetByID', ['orderNum' => $orderNum])['returnObj'] ?? [];
            $row = $this->pickRow($g, $lineNum, []);
            if (! $row) {
                throw new \InvalidArgumentException('Line ' . $lineNum . ' tidak ditemukan di Order ' . $orderNum . '.');
            }
            $row['RowMod'] = 'U';
        }

        $apply = function (string $method, array $params) use (&$row, $lineNum): void {
            $r = $this->call(self::SVC, $method, ['ds' => $this->emptyDs([$row])] + $params);
            $row = $this->pickRow($this->dsOf($r), $lineNum, $row);
        };
        $given = fn(string $k) => array_key_exists($k, $in) && $in[$k] !== null && $in[$k] !== '';

        // 1. Part
        if ($given('part_num') && ($isNew || trim((string) $in['part_num']) !== (string) ($row['PartNum'] ?? ''))) {
            $part = trim((string) $in['part_num']);
            $row['PartNum'] = $part;
            $apply('ChangePartNumMaster', [
                'partNum' => $part, 'lSubstitutePartExist' => false, 'lIsPhantom' => false, 'uomCode' => '', 'rowType' => '',
                'SysRowID' => '00000000-0000-0000-0000-000000000000', 'checkChangeKitParent' => true, 'checkPartRevisionChange' => true,
                'checkPartSaleable' => true, 'getPartXRefInfo' => true, 'removeKitComponents' => false, 'salesKitView' => false, 'suppressUserPrompts' => false,
            ]);
        }

        // 2. UOM (harga dihitung ulang Epicor; bisa 0 bila baris tanpa sumber harga)
        if ($given('uom') && trim((string) $in['uom']) !== (string) ($row['SalesUM'] ?? '')) {
            $row['SalesUM'] = trim((string) $in['uom']);
            $apply('ChangeSalesUOM', []);
        }

        // 3. Qty
        if ($given('qty') && abs((float) $in['qty'] - (float) ($row['SellingQuantity'] ?? 0)) > 0.0000001) {
            $apply('ChangeSellingQtyMaster', [
                'ipSellingQuantity' => (string) (float) $in['qty'], 'chkSellQty' => false, 'negInvTest' => false, 'chgSellQty' => true, 'chgDiscPer' => true,
                'lKeepUnitPrice' => true, 'pcAttributeSetID' => '0', 'pcBinNum' => '', 'pcDimCode' => (string) ($row['SalesUM'] ?? ''), 'pcLotNum' => '',
                'pcPartNum' => (string) ($row['PartNum'] ?? ''), 'pcWhseCode' => '', 'pdDimConvFactor' => '1', 'suppressUserPrompts' => false,
            ]);
        }

        // 4. Harga satuan (CurrencySwitch=false agar ChangeUnitPrice memakai DocDspUnitPrice)
        if ($given('unit_price') && abs((float) $in['unit_price'] - (float) ($row['DocDspUnitPrice'] ?? 0)) > 0.0000001) {
            $row['DocDspUnitPrice'] = (float) $in['unit_price'];
            $row['CurrencySwitch'] = false;
            $apply('ChangeUnitPrice', []);
        }

        // 5. Field yang ditulis langsung (terbukti tersimpan oleh MasterUpdate)
        for ($i = 1; $i <= 4; $i++) {
            if ($given('disc' . $i)) {
                $d = (float) $in['disc' . $i];
                if ($d < 0 || $d > 100) {
                    throw new \InvalidArgumentException('Disc ' . $i . ' harus 0 sampai 100.');
                }
                $row['BMT_Disc' . $i . '_c'] = $d;
            }
        }
        if (array_key_exists('comment', $in) && $in['comment'] !== null) {
            $row['OrderComment'] = (string) $in['comment'];
        }
        if ($given('product_group')) {
            if (! in_array((string) $in['product_group'], array_column($this->productGroups(), 'code'), true)) {
                throw new \InvalidArgumentException('Product Group tidak dikenal: ' . $in['product_group']);
            }
            $row['ProdCode'] = (string) $in['product_group'];
        }
        if ($given('sales_category')) {
            if (! in_array((string) $in['sales_category'], array_column($this->salesCategories(), 'code'), true)) {
                throw new \InvalidArgumentException('Sales Category tidak dikenal: ' . $in['sales_category']);
            }
            $row['SalesCatID'] = (string) $in['sales_category'];
        }

        $row['CurrencySwitch'] = true;
        if (! $commit) {
            return ['saved' => false, 'line' => $this->mapLine($row)];
        }

        if (trim((string) ($row['PartNum'] ?? '')) === '') {
            throw new \InvalidArgumentException('Part wajib diisi.');
        }
        if (trim((string) ($row['ProdCode'] ?? '')) === '') {
            throw new \InvalidArgumentException('Product Group wajib diisi.');
        }
        if ((float) ($row['SellingQuantity'] ?? 0) <= 0) {
            throw new \InvalidArgumentException('Order Qty harus lebih dari 0.');
        }
        if ((float) ($row['DocUnitPrice'] ?? 0) <= 0) {
            throw new \InvalidArgumentException('Unit Price harus lebih dari 0.');
        }

        $r = $this->call(self::SVC, 'MasterUpdate', [
            'ds' => $this->emptyDs([$row]), 'cTableName' => '', 'iCustNum' => (int) ($row['CustNum'] ?? 0), 'iOrderNum' => $orderNum,
            'lCheckForOrderChangedMsg' => true, 'lcheckForResponse' => true, 'lweLicensed' => true,
        ]);

        $saved = $lineNum;
        if ($isNew) {
            foreach (($this->dsOf($r)['OrderDtl'] ?? []) as $x) {
                if ((int) ($x['OrderLine'] ?? 0) > 0) {
                    $saved = (int) $x['OrderLine'];
                }
            }
            if ($saved === null) { // cadangan: nomor baris terbesar di Order
                $g = $this->call(self::SVC, 'GetByID', ['orderNum' => $orderNum])['returnObj'] ?? [];
                $saved = (int) max(array_map(fn($x) => (int) ($x['OrderLine'] ?? 0), $g['OrderDtl'] ?? [0]));
            }
        }

        return ['saved' => true, 'line' => $this->line($orderNum, (int) $saved) ?? $this->mapLine($row)];
    }

    
    /**
     * FDD 4.15 B08/B09: cari Part aktif Epicor. term kosong = daftar dari awal (urut PartNum);
     * terisi = Part Description Contains (CONTAINS, sama dengan panel Search Epicor). Maksimal 46 baris.
     *
     * @return array{parts: array<int, array{part_num: string, description: string, uom: string}>, more_pages: bool}
     */
    public function searchParts(string $term = ''): array
    {
        $term = trim((string) preg_replace('/[\'"()%*]/', ' ', $term));
        $where = $term === ''
            ? "InActive = 'false' BY PartNum"
            : "InActive = 'false' and CONTAINS(PartDescription, '" . $term . "') BY PartNum";

        $r = $this->call('Erp.BO.PartSvc', 'GetList', ['whereClause' => $where, 'pageSize' => 46, 'absolutePage' => 1]);
        $out = [];
        foreach (($r['returnObj']['PartList'] ?? []) as $x) {
            $pn = (string) ($x['PartNum'] ?? '');
            if ($pn === '') {
                continue;
            }
            $out[] = [
                'part_num' => $pn,
                'description' => (string) ($x['PartDescription'] ?? ''),
                'uom' => (string) ($x['IUM'] ?? ''),
            ];
        }

        return ['parts' => $out, 'more_pages' => (bool) ($r['parameters']['morePages'] ?? false)];
    }

    
    /** FDD 4.16: GetByID Order, atau null bila Order tidak ada. */
    private function orderDs(int $orderNum): ?array
    {
        try {
            $ds = $this->call(self::SVC, 'GetByID', ['orderNum' => $orderNum])['returnObj'] ?? [];
        } catch (Throwable $e) {
            if (stripos($e->getMessage(), 'not found') !== false || str_contains($e->getMessage(), '404')) {
                return null;
            }
            throw $e;
        }

        return empty($ds['OrderHed'][0]) ? null : $ds;
    }

    private function relDs(array $row): array
    {
        $ds = $this->emptyDs();
        $ds['OrderRel'] = [$row];

        return $ds;
    }

    /** Ambil baris OrderRel: relNo null = baris baru (RowMod A), selain itu cocokkan OrderRelNum. */
    private function pickRel(array $ds, int $lineNum, ?int $relNo): array
    {
        foreach (($ds['OrderRel'] ?? []) as $r) {
            if ((int) ($r['OrderLine'] ?? -1) !== $lineNum) {
                continue;
            }
            $ok = $relNo === null ? (($r['RowMod'] ?? '') === 'A') : ((int) ($r['OrderRelNum'] ?? -1) === $relNo);
            if ($ok) {
                return $r;
            }
        }

        return [];
    }

    /** FDD 4.16 B02/B05: satu baris OrderRel dalam bentuk yang dipakai layar Releases. */
    private function mapRelease(array $r): array
    {
        $date = fn($v) => filled($v) ? substr((string) $v, 0, 10) : null;
        $addr = array_values(array_filter(array_map('trim', explode("\n", (string) ($r['ShipToAddressFormatted'] ?? '')))));
        if (count($addr) > 1) {
            array_shift($addr); // baris pertama = nama customer
        }

        return [
            'rel' => (int) ($r['OrderRelNum'] ?? 0),
            'qty' => (float) ($r['SellingReqQty'] ?? 0),
            'uom' => (string) ($r['SalesUM'] ?? ''),
            'need_by' => $date($r['NeedByDate'] ?? null),
            'ship_by' => $date($r['ReqDate'] ?? null),
            'open' => (bool) ($r['OpenRelease'] ?? true),
            'customer' => (string) ($r['CustomerName'] ?? ''),
            'customer_id' => (string) ($r['CustomerCustID'] ?? ''),
            'ship_to' => (string) ($r['ShipToNum'] ?? ''),
            'auto' => (string) ($r['ShipToNum'] ?? '') === '',
            'contact' => (string) ($r['ShipToContactName'] ?? ''),
            'address' => implode(', ', $addr),
        ];
    }

    /** FDD 4.16 B01-B03: semua Release satu Line (OrderRel Epicor). null bila Order/Line tidak ada. */
    public function releases(int $orderNum, int $lineNum): ?array
    {
        $ds = $this->orderDs($orderNum);
        $line = $ds ? $this->pickRow($ds, $lineNum, []) : [];
        if (! $line) {
            return null;
        }

        $rels = [];
        foreach (($ds['OrderRel'] ?? []) as $r) {
            if ((int) ($r['OrderLine'] ?? -1) === $lineNum) {
                $rels[] = $this->mapRelease($r);
            }
        }
        usort($rels, fn($a, $b) => $a['rel'] <=> $b['rel']);

        return [
            'order_number' => (string) $orderNum,
            'epicor_order_num' => $orderNum,
            'line' => $lineNum,
            'part_num' => (string) ($line['PartNum'] ?? ''),
            'description' => (string) ($line['LineDesc'] ?? ''),
            'uom' => (string) ($line['SalesUM'] ?? ''),
            'releases' => $rels,
            'total_qty' => array_sum(array_column($rels, 'qty')),
        ];
    }

    /** FDD 4.16 B04/B05: satu Release. relNo null = Release baru (GetNewOrderRel, tidak disimpan). */
    public function release(int $orderNum, int $lineNum, ?int $relNo): ?array
    {
        $ds = $this->orderDs($orderNum);
        $line = $ds ? $this->pickRow($ds, $lineNum, []) : [];
        if (! $line) {
            return null;
        }
        if ($relNo === null) {
            $r = $this->call(self::SVC, 'GetNewOrderRel', ['ds' => $ds, 'orderNum' => $orderNum, 'orderLine' => $lineNum]);
            $row = $this->pickRel($this->dsOf($r), $lineNum, null);
        } else {
            $row = $this->pickRel($ds, $lineNum, $relNo);
        }
        if (! $row) {
            return null;
        }

        return [
            'order_number' => (string) $orderNum,
            'epicor_order_num' => $orderNum,
            'line' => $lineNum,
            'part_num' => (string) ($line['PartNum'] ?? ''),
            'uom' => (string) ($line['SalesUM'] ?? ''),
            'release' => $this->mapRelease($row),
        ];
    }

    /**
     * FDD 4.16 B06: tambah (relNo null) atau ubah satu Release.
     * Release baru (terbukti): GetNewOrderRel -> ChangeSellingReqQty -> ChangeRequestDate -> ChangeNeedByDate -> MasterUpdate.
     * Release lama (terbukti): ChangeNeedByDate, Ship By diisi langsung (ChangeRequestDate menimpanya dengan Need By) -> MasterUpdate.
     *
     * @param array{qty:mixed,need_by:?string,ship_by?:?string} $in
     * @return array{saved: bool, release: array}
     */
    public function saveRelease(int $orderNum, int $lineNum, ?int $relNo, array $in): array
    {
        $qty = (float) ($in['qty'] ?? 0);
        $needBy = (string) ($in['need_by'] ?? '');
        if ($qty <= 0) {
            throw new \InvalidArgumentException('Qty harus lebih dari 0.');
        }
        if ($needBy === '') {
            throw new \InvalidArgumentException('Need By wajib diisi.');
        }

        $g = $this->orderDs($orderNum);
        if (! $g || ! $this->pickRow($g, $lineNum, [])) {
            throw new \InvalidArgumentException('Line ' . $lineNum . ' tidak ditemukan di Order ' . $orderNum . '.');
        }
        $isNew = $relNo === null;
        if ($isNew) {
            $r = $this->call(self::SVC, 'GetNewOrderRel', ['ds' => $g, 'orderNum' => $orderNum, 'orderLine' => $lineNum]);
            $row = $this->pickRel($this->dsOf($r), $lineNum, null);
            if (! $row) {
                throw new RuntimeException('Epicor tidak mengembalikan Release baru.');
            }
        } else {
            $row = $this->pickRel($g, $lineNum, $relNo);
            if (! $row) {
                throw new \InvalidArgumentException('Release ' . $relNo . ' tidak ditemukan.');
            }
            $row['RowMod'] = 'U';
        }

        $apply = function (string $method, array $params) use (&$row, $lineNum, $relNo): void {
            $r = $this->call(self::SVC, $method, ['ds' => $this->relDs($row)] + $params);
            $row = $this->pickRel($this->dsOf($r), $lineNum, $relNo) ?: $row;
        };

        // 1. Qty
        if ($isNew || abs($qty - (float) ($row['SellingReqQty'] ?? 0)) > 0.0000001) {
            $row['SellingReqQty'] = $qty;
            $apply('ChangeSellingReqQty', ['ipSellingReqQty' => (string) $qty]);
        }

        $shipGiven = array_key_exists('ship_by', $in);
        $ship = $shipGiven && filled($in['ship_by']) ? $in['ship_by'] . 'T00:00:00' : null;
        $need = $needBy . 'T00:00:00';

        // 2. Ship By: Release baru lewat ChangeRequestDate saat Need By masih kosong; Release lama diisi langsung
        if ($isNew && $ship) {
            $row['ReqDate'] = $ship;
            $apply('ChangeRequestDate', ['cTableName' => 'OrderRel']);
        } elseif (! $isNew && $shipGiven) {
            $row['ReqDate'] = $ship;
        }

        // 3. Need By
        if ($isNew || substr((string) ($row['NeedByDate'] ?? ''), 0, 10) !== $needBy) {
            $row['NeedByDate'] = $need;
            $apply('ChangeNeedByDate', ['cTableName' => 'OrderRel']);
        }
        if (! $isNew && $shipGiven) {
            $row['ReqDate'] = $ship; // ChangeNeedByDate tidak menyentuh Ship By; ditegaskan lagi
        }

        $this->call(self::SVC, 'MasterUpdate', [
            'ds' => $this->relDs($row), 'cTableName' => '', 'iCustNum' => (int) ($g['OrderHed'][0]['CustNum'] ?? 0), 'iOrderNum' => $orderNum,
            'lCheckForOrderChangedMsg' => true, 'lcheckForResponse' => true, 'lweLicensed' => true,
        ]);

        // Baca ulang: nomor Release baru ditentukan Epicor
        $after = $this->orderDs($orderNum) ?? [];
        $hit = null;
        foreach (($after['OrderRel'] ?? []) as $x) {
            if ((int) ($x['OrderLine'] ?? -1) !== $lineNum) {
                continue;
            }
            if ($isNew ? ($hit === null || (int) $x['OrderRelNum'] > (int) $hit['OrderRelNum']) : (int) $x['OrderRelNum'] === $relNo) {
                $hit = $x;
            }
        }

        return ['saved' => true, 'release' => $this->mapRelease($hit ?? $row)];
    }
}