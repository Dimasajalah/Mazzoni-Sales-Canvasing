<?php
// backend/app/Http/Controllers/Api/V1/SalesOrderController.php

namespace App\Http\Controllers\Api\V1;

use App\Helpers\ApiResponse;
use App\Http\Controllers\Controller;
use App\Models\Lead;
use App\Models\Product;
use App\Models\Quote;
use App\Services\AccessPolicy;
use App\Services\DelegationService;
use App\Services\SalesOrderService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class SalesOrderController extends Controller
{
    public function __construct(
        private readonly SalesOrderService $salesOrderService,
        private readonly AccessPolicy $access
    ) {}

    public function index(Request $request): JsonResponse
    {
        // Peran terbatas (mis. sales) selalu dipaksa ke order miliknya; salesperson_id dari klien diabaikan
        $filters = $this->access->scopeFilters($request->user(), $request->only(['status', 'customer_id', 'salesperson_id', 'q']));

        return ApiResponse::success($this->salesOrderService->list($filters, (int) $request->get('per_page', 20)));
    }

    public function store(Request $request): JsonResponse
    {
        // Sales Dealmaker tidak boleh membuat order (poin 11): prospek yang sudah Win didelegasikan ke Sales Order
        if (! $request->user()->canOrder()) {
            return ApiResponse::error('Sales Dealmaker tidak dapat membuat order. Delegasikan prospek yang sudah Win ke Sales Order.', null, 403);
        }

        $data = $request->validate([
            'customer_id' => ['required', 'exists:customers,id'],
            'lead_id' => ['nullable', 'exists:leads,id'],
            'customer_po' => ['nullable', 'string', 'max:100'],
            'order_date' => ['nullable', 'date'],
            'discount' => ['nullable', 'numeric', 'min:0'],
            'promo_id' => ['nullable', 'exists:promotions,id'],
            // Tujuan order: HO atau Distributor (dipilih salesman)
            'destination' => ['nullable', Rule::in(['HO', 'DISTRIBUTOR'])],
            'distributor_customer_id' => ['required_if:destination,DISTRIBUTOR', 'nullable', 'exists:customers,id', 'different:customer_id'],
            'notes' => ['nullable', 'string'],
            'client_uuid' => ['nullable', 'uuid'],
            'lines' => ['required', 'array', 'min:1'],

            // Produk dari master Product — wajib diisi KECUALI baris ini NPD (is_custom = true)
            'lines.*.product_id' => ['required_if:lines.*.is_custom,false', 'nullable', 'exists:products,id'],

            // Penanda baris NPD (produk baru/belum terdaftar di master Product)
            'lines.*.is_custom' => ['nullable', 'boolean'],

            // Wajib diisi kalau baris ini NPD
            'lines.*.custom_part_name' => ['required_if:lines.*.is_custom,true', 'nullable', 'string', 'max:255'],

            // Qty biasa ATAU qty Kg (dikonversi ke pcs oleh server berdasarkan gramasi kemasan)
            'lines.*.qty' => ['required_without:lines.*.qty_kg', 'nullable', 'numeric', 'gt:0'],
            'lines.*.qty_kg' => ['nullable', 'numeric', 'gt:0'],
            'lines.*.gramasi_gr' => ['nullable', 'numeric', 'gt:0'],
            'lines.*.packaging_id' => ['nullable', 'exists:product_packagings,id'],
            'lines.*.unit_price' => ['nullable', 'numeric', 'min:0'],
            'lines.*.discount' => ['nullable', 'numeric', 'min:0'],
            'lines.*.uom' => ['nullable', 'string'],
            'lines.*.is_free_product' => ['nullable', 'boolean'],
        ]);

        // Guard tambahan: pastikan tiap baris punya salah satu — product_id ATAU custom_part_name, tidak boleh dua-duanya kosong
        foreach ($data['lines'] as $i => $line) {
            $isCustom = (bool) ($line['is_custom'] ?? false);
            $hasProduct = ! empty($line['product_id']);
            $hasCustomName = ! empty($line['custom_part_name']);

            if (! $isCustom && ! $hasProduct) {
                return ApiResponse::error(
                    "Baris ke-" . ($i + 1) . ": product_id wajib diisi untuk produk non-NPD",
                    null,
                    422
                );
            }

            if ($isCustom && ! $hasCustomName) {
                return ApiResponse::error(
                    "Baris ke-" . ($i + 1) . ": nama produk (custom_part_name) wajib diisi untuk produk NPD",
                    null,
                    422
                );
            }
        }


        // Blueprint MJU 5.2.8 (SL08 Free Product): baris Free Product harus pakai Part yang sama
        // dengan baris berbayar lain di order yang sama, dan hanya untuk produk master (bukan NPD).
        foreach ($data['lines'] as $i => $line) {
            if (empty($line['is_free_product'])) {
                continue;
            }
            if (! empty($line['is_custom'])) {
                return ApiResponse::error("Baris ke-" . ($i + 1) . ": Free Product hanya berlaku untuk produk terdaftar di master, bukan NPD", null, 422);
            }
            $hasPaidSibling = collect($data['lines'])->contains(function ($other, $j) use ($line, $i) {
                return $j !== $i
                    && empty($other['is_free_product'])
                    && empty($other['is_custom'])
                    && (string) ($other['product_id'] ?? '') === (string) ($line['product_id'] ?? '');
            });
            if (! $hasPaidSibling) {
                return ApiResponse::error("Baris ke-" . ($i + 1) . ": Free Product harus memakai Part yang sama dengan baris berbayar lain pada order ini", null, 422);
            }
        }

        // Order atas prospek hanya oleh pemilik atau sales penerima delegasi (mencegah menandai Win prospek orang lain)
        if (
            ! empty($data['lead_id'])
            && ! app(DelegationService::class)->canOrderForLead($request->user(), Lead::findOrFail($data['lead_id']))
        ) {
            return ApiResponse::error('Anda tidak berhak membuat order atas prospek ini', null, 403);
        }

        // Harga dan diskon ditentukan server, bukan klien: baris non-NPD memakai harga master Product, dan diskon kiriman klien diabaikan.
        // Baris NPD tetap memakai harga yang diisi sales karena produknya belum ada di master.
        foreach ($data['lines'] as $i => $line) {
            if (empty($line['is_custom'])) {
                unset($data['lines'][$i]['unit_price']);
            }
            unset($data['lines'][$i]['discount']);
        }
        unset($data['discount']);

        $header = collect($data)->except('lines')->all();
        $order = $this->salesOrderService->create($header, $data['lines'], $request->user());

        return ApiResponse::success($order, 'Order berhasil dibuat', 201);
    }

    public function show(Request $request, int $id): JsonResponse
    {
        $order = $this->salesOrderService->find($id);
        // Order milik orang lain dijawab "tidak ditemukan" supaya id tidak bisa ditebak
        if (! $order || ! $this->access->canAccessOwned($request->user(), $order->salesperson_id)) {
            return ApiResponse::error('Order tidak ditemukan', null, 404);
        }

        return ApiResponse::success($order);
    }

    /** FDD 4.12: Order Header dibaca dari Epicor (Order dari Create Order tidak punya id lokal). */
    public function showEpicor(Request $request, int $orderNum): JsonResponse
    {
        try {
            $order = app(\App\Services\Epicor\EpicorOrderService::class)->detail($orderNum);
        } catch (\Throwable $e) {
            \Illuminate\Support\Facades\Log::error('Order Header: gagal membaca Order dari Epicor', ['order' => $orderNum, 'error' => $e->getMessage()]);

            return ApiResponse::error('Gagal memuat Sales Order dari Epicor. Coba lagi.', null, 502);
        }
        if (! $order) {
            return ApiResponse::error('Order tidak ditemukan', null, 404);
        }

        // Order dari Quote mengikuti pemilik Quote; Order tanpa Quote hanya untuk peran non-sales
        $ownerId = $order['quote_num']
            ? \App\Models\Quote::where('epicor_quote_num', $order['quote_num'])->value('salesperson_id')
            : null;
        $allowed = $ownerId
            ? $this->access->canAccessOwned($request->user(), $ownerId)
            : $request->user()->role !== 'sales';
        if (! $allowed) {
            return ApiResponse::error('Order tidak ditemukan', null, 404);
        }

        return ApiResponse::success($order);
    }

    /** FDD 4.13 B03: daftar Terms Epicor untuk dropdown Order Header. */
    public function epicorTerms(Request $request): JsonResponse
    {
        try {
            return ApiResponse::success(app(\App\Services\Epicor\EpicorOrderService::class)->terms());
        } catch (\Throwable $e) {
            \Illuminate\Support\Facades\Log::error('Order Header: gagal membaca Terms Epicor', ['error' => $e->getMessage()]);

            return ApiResponse::error('Gagal memuat daftar Terms dari Epicor.', null, 502);
        }
    }

    /** FDD 4.13 B03: simpan Terms dan Sales Order Comment Order Header ke Epicor. */
    public function saveEpicorHeader(Request $request, int $orderNum): JsonResponse
    {
        $data = $request->validate([
            'terms_code' => ['nullable', 'string', 'max:20'],
            'comment' => ['nullable', 'string', 'max:2000'],
        ]);
        $svc = app(\App\Services\Epicor\EpicorOrderService::class);

        try {
            $order = $svc->detail($orderNum);
            if (! $order) {
                return ApiResponse::error('Order tidak ditemukan', null, 404);
            }
            // Aturan akses sama dengan showEpicor
            $ownerId = $order['quote_num']
                ? \App\Models\Quote::where('epicor_quote_num', $order['quote_num'])->value('salesperson_id')
                : null;
            $allowed = $ownerId
                ? $this->access->canAccessOwned($request->user(), $ownerId)
                : $request->user()->role !== 'sales';
            if (! $allowed) {
                return ApiResponse::error('Order tidak ditemukan', null, 404);
            }

            $terms = ($data['terms_code'] ?? '') !== '' ? $data['terms_code'] : null;
            $comment = $request->has('comment') ? (string) ($data['comment'] ?? '') : null;
            $saved = $svc->updateHeader($orderNum, $terms, $comment);
        } catch (\InvalidArgumentException $e) {
            return ApiResponse::error($e->getMessage(), null, 422);
        } catch (\Throwable $e) {
            \Illuminate\Support\Facades\Log::error('Order Header: gagal menyimpan ke Epicor', ['order' => $orderNum, 'error' => $e->getMessage()]);

            return ApiResponse::error('Gagal menyimpan ke Epicor. Coba lagi.', null, 502);
        }

        return ApiResponse::success($saved, 'Sales Order tersimpan');
    }

    /** FDD 4.17 B01-B03: Order Totals dari Epicor (hanya baca). */
    public function epicorTotals(Request $request, int $orderNum): JsonResponse
    {
        $svc = app(\App\Services\Epicor\EpicorOrderService::class);
        if ($deny = $this->denyEpicorOrder($request, $svc, $orderNum)) {
            return $deny;
        }
        try {
            $totals = $svc->totals($orderNum);
        } catch (\Throwable $e) {
            \Illuminate\Support\Facades\Log::error('Order Totals: gagal membaca dari Epicor', ['order' => $orderNum, 'error' => $e->getMessage()]);

            return ApiResponse::error('Gagal memuat Order Totals dari Epicor. Coba lagi.', null, 502);
        }

        return $totals ? ApiResponse::success($totals) : ApiResponse::error('Order tidak ditemukan', null, 404);
    }

    /** FDD 4.17 B04-B07: Document Flow dari Epicor (hanya baca). */
    public function epicorFlow(Request $request, int $orderNum): JsonResponse
    {
        $svc = app(\App\Services\Epicor\EpicorOrderService::class);
        if ($deny = $this->denyEpicorOrder($request, $svc, $orderNum)) {
            return $deny;
        }
        try {
            $flow = $svc->documentFlow($orderNum);
        } catch (\Throwable $e) {
            \Illuminate\Support\Facades\Log::error('Document Flow: gagal membaca dari Epicor', ['order' => $orderNum, 'error' => $e->getMessage()]);

            return ApiResponse::error('Gagal memuat Document Flow dari Epicor. Coba lagi.', null, 502);
        }

        return ApiResponse::success($flow);
    }

    /** Order Epicor yang dibuat dari Quote ini (tab Orders pada Quotation). Hanya baca. */
    public function epicorOrdersOfQuote(Request $request, int $id): JsonResponse
    {
        $quote = \App\Models\Quote::find($id);
        $allowed = $quote && ($quote->salesperson_id
            ? $this->access->canAccessOwned($request->user(), $quote->salesperson_id)
            : $request->user()->role !== 'sales');
        if (! $allowed) {
            return ApiResponse::error('Quotation tidak ditemukan', null, 404);
        }
        $quoteNum = (int) ($quote->epicor_quote_num ?? 0);
        if ($quoteNum <= 0) {
            return ApiResponse::success(['orders' => []]);
        }

        $svc = app(\App\Services\Epicor\EpicorOrderService::class);
        $orders = [];
        try {
            $found = $svc->findOrder($quoteNum);
            if ($found) {
                $t = $svc->totals((int) $found['order_number']);
                $orders[] = [
                    'order_number' => (string) $found['order_number'],
                    'order_date' => $found['order_date'],
                    'total' => (float) $found['total'],
                    'open' => (bool) ($t['open'] ?? true),
                ];
            }
        } catch (\Throwable $e) {
            \Illuminate\Support\Facades\Log::error('Orders Quote: gagal membaca Order dari Epicor', ['quote' => $id, 'error' => $e->getMessage()]);

            return ApiResponse::error('Gagal memuat Order dari Epicor. Coba lagi.', null, 502);
        }

        return ApiResponse::success(['orders' => $orders]);
    }

    /** Aturan akses Order Epicor sama dengan showEpicor. Mengembalikan respons penolakan, atau null bila boleh. */
    private function denyEpicorOrder(Request $request, \App\Services\Epicor\EpicorOrderService $svc, int $orderNum): ?JsonResponse
    {
        $ref = $svc->ownerRef($orderNum);
        if (! $ref['exists']) {
            return ApiResponse::error('Order tidak ditemukan', null, 404);
        }
        $ownerId = $ref['quote_num']
            ? \App\Models\Quote::where('epicor_quote_num', $ref['quote_num'])->value('salesperson_id')
            : null;
        $allowed = $ownerId
            ? $this->access->canAccessOwned($request->user(), $ownerId)
            : $request->user()->role !== 'sales';

        return $allowed ? null : ApiResponse::error('Order tidak ditemukan', null, 404);
    }

    /** FDD 4.14 B01/B02: dropdown Product Group dan Sales Category dari Epicor. */
    public function epicorLineOptions(Request $request): JsonResponse
    {
        $svc = app(\App\Services\Epicor\EpicorOrderService::class);
        try {
            return ApiResponse::success(['product_groups' => $svc->productGroups(), 'sales_categories' => $svc->salesCategories()]);
        } catch (\Throwable $e) {
            \Illuminate\Support\Facades\Log::error('Line Detail: gagal membaca Product Group / Sales Category Epicor', ['error' => $e->getMessage()]);

            return ApiResponse::error('Gagal memuat daftar Product Group / Sales Category dari Epicor.', null, 502);
        }
    }

    /** FDD 4.14 B06: UOM yang berlaku untuk satu Part (PartUOM Epicor). */
    public function epicorPartUoms(Request $request): JsonResponse
    {
        $data = $request->validate(['part_num' => ['required', 'string', 'max:50']]);
        try {
            return ApiResponse::success(app(\App\Services\Epicor\EpicorOrderService::class)->uoms($data['part_num']));
        } catch (\DomainException $e) {
            return ApiResponse::error($e->getMessage(), null, 422);
        } catch (\Throwable $e) {
            \Illuminate\Support\Facades\Log::error('Line Detail: gagal membaca UOM Part Epicor', ['part' => $data['part_num'], 'error' => $e->getMessage()]);

            return ApiResponse::error('Gagal memuat daftar UOM dari Epicor.', null, 502);
        }
    }


    /** FDD 4.15 B08/B09: cari Part Epicor (Part Description Contains). */
    public function epicorPartSearch(Request $request): JsonResponse
    {
        $data = $request->validate(['q' => ['nullable', 'string', 'max:100']]);
        try {
            return ApiResponse::success(app(\App\Services\Epicor\EpicorOrderService::class)->searchParts((string) ($data['q'] ?? '')));
        } catch (\DomainException $e) {
            return ApiResponse::error($e->getMessage(), null, 422);
        } catch (\Throwable $e) {
            \Illuminate\Support\Facades\Log::error('Search Part: gagal mencari Part di Epicor', ['q' => $data['q'] ?? '', 'error' => $e->getMessage()]);

            return ApiResponse::error('Gagal mencari Part di Epicor. Coba lagi.', null, 502);
        }
    }

    /** FDD 4.14: satu baris Order Epicor. */
    public function showEpicorLine(Request $request, int $orderNum, int $lineId): JsonResponse
    {
        $svc = app(\App\Services\Epicor\EpicorOrderService::class);
        try {
            if ($deny = $this->denyEpicorOrder($request, $svc, $orderNum)) {
                return $deny;
            }
            $line = $svc->line($orderNum, $lineId);
        } catch (\Throwable $e) {
            \Illuminate\Support\Facades\Log::error('Line Detail: gagal membaca Line dari Epicor', ['order' => $orderNum, 'line' => $lineId, 'error' => $e->getMessage()]);

            return ApiResponse::error('Gagal memuat Line dari Epicor. Coba lagi.', null, 502);
        }
        if (! $line) {
            return ApiResponse::error('Line tidak ditemukan', null, 404);
        }

        return ApiResponse::success($line);
    }

    /** FDD 4.14: tambah (lineId = new) atau ubah satu baris Order Epicor. preview=true: hitung ulang tanpa menyimpan. */
    public function saveEpicorLine(Request $request, int $orderNum, string $lineId): JsonResponse
    {
        $data = $request->validate([
            'part_num' => ['nullable', 'string', 'max:50'],
            'product_group' => ['nullable', 'string', 'max:20'],
            'sales_category' => ['nullable', 'string', 'max:20'],
            'uom' => ['nullable', 'string', 'max:10'],
            'qty' => ['nullable', 'numeric', 'min:0'],
            'unit_price' => ['nullable', 'numeric', 'min:0'],
            'disc1' => ['nullable', 'numeric', 'between:0,100'],
            'disc2' => ['nullable', 'numeric', 'between:0,100'],
            'disc3' => ['nullable', 'numeric', 'between:0,100'],
            'disc4' => ['nullable', 'numeric', 'between:0,100'],
            'comment' => ['nullable', 'string', 'max:2000'],
            'preview' => ['nullable', 'boolean'],
        ]);
        $preview = (bool) ($data['preview'] ?? false);
        unset($data['preview']);
        if ($request->has('comment')) {
            $data['comment'] = (string) ($data['comment'] ?? ''); // string kosong = hapus comment
        }
        $line = $lineId === 'new' ? null : (int) $lineId;
        $svc = app(\App\Services\Epicor\EpicorOrderService::class);

        try {
            if ($deny = $this->denyEpicorOrder($request, $svc, $orderNum)) {
                return $deny;
            }
            $result = $svc->saveLine($orderNum, $line, $data, ! $preview);
        } catch (\InvalidArgumentException | \DomainException $e) {
            return ApiResponse::error($e->getMessage(), null, 422);
        } catch (\Throwable $e) {
            \Illuminate\Support\Facades\Log::error('Line Detail: gagal menyimpan Line ke Epicor', ['order' => $orderNum, 'line' => $lineId, 'error' => $e->getMessage()]);

            return ApiResponse::error('Gagal menyimpan ke Epicor. Muat ulang daftar baris sebelum mencoba lagi.', null, 502);
        }

        return ApiResponse::success($result, $preview ? 'Pratinjau Line' : 'Line tersimpan');
    }


    /** FDD 4.16 B01-B03: daftar Release satu Line Order Epicor. */
    public function epicorReleases(Request $request, int $orderNum, int $lineId): JsonResponse
    {
        $svc = app(\App\Services\Epicor\EpicorOrderService::class);
        try {
            if ($deny = $this->denyEpicorOrder($request, $svc, $orderNum)) {
                return $deny;
            }
            $data = $svc->releases($orderNum, $lineId);
        } catch (\Throwable $e) {
            \Illuminate\Support\Facades\Log::error('Releases: gagal membaca Release dari Epicor', ['order' => $orderNum, 'line' => $lineId, 'error' => $e->getMessage()]);

            return ApiResponse::error('Gagal memuat Release dari Epicor. Coba lagi.', null, 502);
        }
        if (! $data) {
            return ApiResponse::error('Line tidak ditemukan', null, 404);
        }

        return ApiResponse::success($data);
    }

    /** FDD 4.16 B04/B05: satu Release (relId = new untuk Release baru, tidak disimpan). */
    public function showEpicorRelease(Request $request, int $orderNum, int $lineId, string $relId): JsonResponse
    {
        $svc = app(\App\Services\Epicor\EpicorOrderService::class);
        try {
            if ($deny = $this->denyEpicorOrder($request, $svc, $orderNum)) {
                return $deny;
            }
            $data = $svc->release($orderNum, $lineId, $relId === 'new' ? null : (int) $relId);
        } catch (\Throwable $e) {
            \Illuminate\Support\Facades\Log::error('Release: gagal membaca Release dari Epicor', ['order' => $orderNum, 'line' => $lineId, 'rel' => $relId, 'error' => $e->getMessage()]);

            return ApiResponse::error('Gagal memuat Release dari Epicor. Coba lagi.', null, 502);
        }
        if (! $data) {
            return ApiResponse::error('Release tidak ditemukan', null, 404);
        }

        return ApiResponse::success($data);
    }

    /** FDD 4.16 B06: tambah (relId = new) atau ubah satu Release Order Epicor. */
    public function saveEpicorRelease(Request $request, int $orderNum, int $lineId, string $relId): JsonResponse
    {
        $data = $request->validate([
            'qty' => ['required', 'numeric', 'gt:0'],
            'need_by' => ['required', 'date_format:Y-m-d'],
            'ship_by' => ['nullable', 'date_format:Y-m-d'],
        ]);
        $in = ['qty' => $data['qty'], 'need_by' => $data['need_by']];
        if ($request->has('ship_by')) {
            $in['ship_by'] = $data['ship_by'] ?? null; // null = kosongkan Ship By
        }
        $svc = app(\App\Services\Epicor\EpicorOrderService::class);

        try {
            if ($deny = $this->denyEpicorOrder($request, $svc, $orderNum)) {
                return $deny;
            }
            $result = $svc->saveRelease($orderNum, $lineId, $relId === 'new' ? null : (int) $relId, $in);
        } catch (\InvalidArgumentException | \DomainException $e) {
            return ApiResponse::error($e->getMessage(), null, 422);
        } catch (\Throwable $e) {
            \Illuminate\Support\Facades\Log::error('Release: gagal menyimpan Release ke Epicor', ['order' => $orderNum, 'line' => $lineId, 'rel' => $relId, 'error' => $e->getMessage()]);

            return ApiResponse::error('Gagal menyimpan ke Epicor. Muat ulang daftar Release sebelum mencoba lagi.', null, 502);
        }

        return ApiResponse::success($result, 'Release tersimpan');
    }

    public function tracker(Request $request, int $id): JsonResponse
    {
        $order = $this->salesOrderService->find($id);
        if (! $order || ! $this->access->canAccessOwned($request->user(), $order->salesperson_id)) {
            return ApiResponse::error('Order tidak ditemukan', null, 404);
        }

        $tracker = $this->salesOrderService->tracker($id);
        if (! $tracker) {
            return ApiResponse::error('Order tidak ditemukan', null, 404);
        }

        return ApiResponse::success($tracker);
    }

    public function updateLine(Request $request, int $id, int $lineId): \Illuminate\Http\JsonResponse
    {
        $order = \App\Models\SalesOrder::find($id);
        if (! $order) {
            return \App\Helpers\ApiResponse::error('Order tidak ditemukan', null, 404);
        }
        if ($request->user()->role === 'sales' && (int) $order->salesperson_id !== (int) $request->user()->id) {
            return \App\Helpers\ApiResponse::error('Order ini bukan milik Anda', null, 403);
        }
        if (! empty($order->epicor_order_num)) {
            return \App\Helpers\ApiResponse::error('Order sudah dikirim ke Epicor dan tidak bisa diubah', null, 422);
        }

        $line = $order->lines()->whereKey($lineId)->first();
        if (! $line) {
            return \App\Helpers\ApiResponse::error('Line tidak ditemukan', null, 404);
        }

        $data = $request->validate([
            'product_id' => ['sometimes', 'integer', 'exists:products,id'],
            'uom' => ['sometimes', 'string', 'max:10'],
            'sales_category' => ['sometimes', 'nullable', 'string', 'max:100'],
            'comment' => ['sometimes', 'nullable', 'string', 'max:1000'],
            'ship_by' => ['sometimes', 'nullable', 'date'],
            'ship_contact' => ['sometimes', 'nullable', 'string', 'max:150'],
        ]);

        if (isset($data['product_id'])) {
            $product = \App\Models\Product::find($data['product_id']);
            if (! $product || empty($product->epicor_part_num)) {
                return \App\Helpers\ApiResponse::error('Part belum terdaftar di Epicor', [
                    'product_id' => ['Part belum terdaftar di Epicor.'],
                ], 422);
            }
        }

        if (! empty($data['ship_by'])) {
            $quote = $order->quote_id ? \App\Models\Quote::find($order->quote_id) : null;
            $needBy = $quote?->due_date ?? $order->order_date;
            if ($needBy && \Illuminate\Support\Carbon::parse($data['ship_by'])->lt(\Illuminate\Support\Carbon::parse($needBy)->startOfDay())) {
                return \App\Helpers\ApiResponse::error('Ship By tidak boleh lebih awal dari Need By', [
                    'ship_by' => ['Ship By tidak boleh lebih awal dari Need By.'],
                ], 422);
            }
        }

        $line->forceFill($data)->save();

        return \App\Helpers\ApiResponse::success($line->fresh(), 'Line tersimpan');
    }

    public function deposits(Request $request, int $id): \Illuminate\Http\JsonResponse
    {
        $order = \App\Models\SalesOrder::find($id);
        if (! $order) {
            return ApiResponse::error('Order tidak ditemukan', null, 404);
        }
        if ($request->user()->role === 'sales' && (int) $order->salesperson_id !== (int) $request->user()->id) {
            return ApiResponse::error('Order ini bukan milik Anda', null, 403);
        }

        $rows = \Illuminate\Support\Facades\DB::table('customer_deposits')
            ->where('customer_id', $order->customer_id)
            ->whereColumn('applied_amount', '<', 'amount')
            ->orderByDesc('received_date')
            ->orderByDesc('id')
            ->limit(3)
            ->get()
            ->map(fn($d) => [
                'id' => $d->id,
                'deposit_number' => $d->deposit_number ?: 'DP-' . str_pad((string) $d->id, 4, '0', STR_PAD_LEFT),
                'received_date' => $d->received_date,
                'amount' => (float) $d->amount,
                'balance' => (float) $d->amount - (float) $d->applied_amount,
            ])
            ->values();

        return ApiResponse::success($rows);
    }

    public function epicorOrderLinks(Request $request, int $orderNum)
    {
        $quote = null;
        $customer = null;
        try {
            $r = app(\App\Services\Epicor\EpicorClient::class)->callService('Erp.BO.SalesOrderSvc', 'GetByID', ['orderNum' => $orderNum]);
            $o = $r['returnObj'] ?? [];
            $quoteNum = 0;
            foreach (($o['OrderDtl'] ?? []) as $d) {
                if ((int) ($d['QuoteNum'] ?? 0) > 0) {
                    $quoteNum = (int) $d['QuoteNum'];
                    break;
                }
            }
            if ($quoteNum > 0) {
                $q = \App\Models\Quote::where('epicor_quote_num', (string) $quoteNum)->first();
                $allowed = $q && ($q->salesperson_id
                    ? $this->access->canAccessOwned($request->user(), $q->salesperson_id)
                    : $request->user()->role !== 'sales');
                if ($allowed) {
                    $quote = ['id' => $q->id, 'lead_id' => $q->lead_id, 'quote_number' => $q->quote_number];
                    $c = $q->customer_id ? \App\Models\Customer::find($q->customer_id) : null;
                    if ($c) {
                        $customer = ['id' => $c->id, 'name' => $c->name];
                    }
                }
            }
        } catch (\Throwable $e) {
            \Illuminate\Support\Facades\Log::error('epicorOrderLinks: ' . $e->getMessage());
        }
        return ApiResponse::success(['quote' => $quote, 'customer' => $customer]);
    }

    public function customerActivitySummary(Request $request, int $id)
    {
        $counts = ['quote' => 0, 'order' => null, 'packing' => null, 'invoice' => null, 'payment' => null];
        $quotes = [];
        $customer = \App\Models\Customer::find($id);
        $allowed = $customer && ($customer->salesperson_id
            ? $this->access->canAccessOwned($request->user(), $customer->salesperson_id)
            : $request->user()->role !== 'sales');
        if ($allowed) {
            $counts['quote'] = \App\Models\Quote::where('customer_id', $id)->count();
            if (\Illuminate\Support\Facades\Schema::hasTable('sales_orders') && \Illuminate\Support\Facades\Schema::hasColumn('sales_orders', 'customer_id')) {
                $counts['order'] = \Illuminate\Support\Facades\DB::table('sales_orders')->where('customer_id', $id)->count();
            }
            $hasLines = \Illuminate\Support\Facades\Schema::hasTable('quote_lines') && \Illuminate\Support\Facades\Schema::hasColumn('quote_lines', 'quote_id');
            foreach (\App\Models\Quote::where('customer_id', $id)->orderByDesc('entry_date')->orderByDesc('id')->limit(20)->get() as $q) {
                $quotes[] = [
                    'id' => $q->id,
                    'lead_id' => $q->lead_id,
                    'quote_number' => $q->quote_number,
                    'entry_date' => substr((string) $q->entry_date, 0, 10),
                    'expires_at' => $q->expires_at ? substr((string) $q->expires_at, 0, 10) : null,
                    'notes' => $q->notes,
                    'total' => (float) $q->total,
                    'quoted' => (bool) $q->quoted,
                    'status' => $q->status,
                    'lines' => $hasLines ? \Illuminate\Support\Facades\DB::table('quote_lines')->where('quote_id', $q->id)->count() : null,
                ];
            }
        }
        return ApiResponse::success(['counts' => $counts, 'quotes' => $quotes]);
    }

    /** Daftar order lokal (sales_orders) satu customer untuk langkah Order di tab Activity. */
    public function customerOrders(Request $request, int $id): JsonResponse
    {
        $user = $request->user();
        $rows = \Illuminate\Support\Facades\DB::table('sales_orders')
            ->where('customer_id', $id)
            ->orderByDesc('order_date')
            ->orderByDesc('id')
            ->get(['id', 'order_number', 'status', 'total', 'order_date', 'salesperson_id']);

        $closed = ['COMPLETED', 'CLOSED', 'DELIVERED', 'PAID', 'CANCELLED'];
        $orders = [];
        foreach ($rows as $r) {
            $allowed = $r->salesperson_id
                ? $this->access->canAccessOwned($user, $r->salesperson_id)
                : $user->role !== 'sales';
            if (! $allowed) {
                continue;
            }
            $orders[] = [
                'id' => (int) $r->id,
                'order_number' => (string) $r->order_number,
                'order_date' => substr((string) $r->order_date, 0, 10),
                'total' => (float) $r->total,
                'status' => (string) $r->status,
                'open' => ! in_array(strtoupper((string) $r->status), $closed, true),
            ];
        }

        return ApiResponse::success(['orders' => $orders]);
    }

    /** Daftar Packing Slip (shipments) satu customer lewat order lokalnya, untuk langkah Packing Slip di tab Activity. */
    public function customerShipments(Request $request, int $id): JsonResponse
    {
        $user = $request->user();
        $rows = \Illuminate\Support\Facades\DB::table('shipments as s')
            ->join('sales_orders as o', 'o.id', '=', 's.sales_order_id')
            ->where('o.customer_id', $id)
            ->orderByDesc('s.ship_date')
            ->orderByDesc('s.id')
            ->get([
                's.id',
                's.shipment_number',
                's.epicor_pack_num',
                's.ship_date',
                's.status',
                'o.id as order_id',
                'o.order_number',
                'o.salesperson_id'
            ]);

        $inv = \Illuminate\Support\Facades\DB::table('invoices')
            ->whereIn('sales_order_id', $rows->pluck('order_id')->unique()->all())
            ->orderByDesc('id')
            ->get(['sales_order_id', 'invoice_number', 'epicor_invoice_num'])
            ->groupBy('sales_order_id');

        $out = [];
        foreach ($rows as $r) {
            $allowed = $r->salesperson_id
                ? $this->access->canAccessOwned($user, $r->salesperson_id)
                : $user->role !== 'sales';
            if (! $allowed) {
                continue;
            }
            $i = ($inv[$r->order_id] ?? collect())->first();
            $out[] = [
                'id' => (int) $r->id,
                'shipment_number' => (string) $r->shipment_number,
                'epicor_pack_num' => $r->epicor_pack_num ? (string) $r->epicor_pack_num : null,
                'ship_date' => substr((string) $r->ship_date, 0, 10),
                'status' => (string) $r->status,
                'order_id' => (int) $r->order_id,
                'order_number' => (string) $r->order_number,
                'invoice_number' => $i ? (string) ($i->epicor_invoice_num ?: $i->invoice_number) : null,
            ];
        }

        return ApiResponse::success(['shipments' => $out]);
    }

    /** Daftar Invoice (invoices) satu customer untuk langkah Invoice di tab Activity. */
    public function customerInvoices(Request $request, int $id): JsonResponse
    {
        $user = $request->user();
        $orders = \Illuminate\Support\Facades\DB::table('sales_orders')
            ->where('customer_id', $id)
            ->get(['id', 'order_number', 'salesperson_id'])
            ->keyBy('id');

        $customerAllowed = $user->role !== 'sales' || $this->ownsCustomer($user, $id);
        foreach ($orders as $o) {
            if ($o->salesperson_id && $this->access->canAccessOwned($user, $o->salesperson_id)) {
                $customerAllowed = true;
                break;
            }
        }

        $ps = \Illuminate\Support\Facades\DB::table('shipments')
            ->whereIn('sales_order_id', $orders->keys()->all())
            ->orderByDesc('id')
            ->get(['sales_order_id', 'epicor_pack_num', 'shipment_number'])
            ->groupBy('sales_order_id');

        $rows = \Illuminate\Support\Facades\DB::table('invoices')
            ->where('customer_id', $id)
            ->orderByDesc('invoice_date')
            ->orderByDesc('id')
            ->get(['id', 'invoice_number', 'epicor_invoice_num', 'legal_number', 'sales_order_id', 'invoice_date', 'invoice_amount', 'balance', 'status']);

        $out = [];
        foreach ($rows as $r) {
            $o = $r->sales_order_id ? ($orders[$r->sales_order_id] ?? null) : null;
            $allowed = $o
                ? ($o->salesperson_id ? $this->access->canAccessOwned($user, $o->salesperson_id) : $user->role !== 'sales')
                : $customerAllowed;
            if (! $allowed) {
                continue;
            }
            $s = $o ? ($ps[$o->id] ?? collect())->first() : null;
            $out[] = [
                'id' => (int) $r->id,
                'invoice_number' => (string) ($r->epicor_invoice_num ?: $r->invoice_number),
                'invoice_date' => substr((string) $r->invoice_date, 0, 10),
                'invoice_amount' => (float) $r->invoice_amount,
                'balance' => (float) $r->balance,
                'status' => (string) $r->status,
                'order_id' => $o ? (int) $o->id : null,
                'order_number' => $o ? (string) $o->order_number : null,
                'packing_slip' => $s ? (string) ($s->epicor_pack_num ?: $s->shipment_number) : null,
                'legal_number' => $r->legal_number ? (string) $r->legal_number : null,
            ];
        }

        return ApiResponse::success(['invoices' => $out]);
    }

    /** Daftar Payment / Cash Receipt (payments) satu customer untuk langkah Payment di tab Activity. */
    public function customerPayments(Request $request, int $id): JsonResponse
    {
        $user = $request->user();
        $orders = \Illuminate\Support\Facades\DB::table('sales_orders')
            ->where('customer_id', $id)
            ->get(['id', 'salesperson_id']);

        $customerAllowed = $user->role !== 'sales' || $this->ownsCustomer($user, $id);
        foreach ($orders as $o) {
            if ($o->salesperson_id && $this->access->canAccessOwned($user, $o->salesperson_id)) {
                $customerAllowed = true;
                break;
            }
        }

        $rows = \Illuminate\Support\Facades\DB::table('payments')
            ->leftJoin('invoices', 'invoices.id', '=', 'payments.invoice_id')
            ->where('payments.customer_id', $id)
            ->orderByDesc('payments.payment_date')
            ->orderByDesc('payments.id')
            ->get(['payments.id', 'payments.reference', 'payments.amount', 'payments.method', 'payments.payment_date', 'payments.notes', 'payments.salesperson_id', 'invoices.invoice_number', 'invoices.epicor_invoice_num']);

        $out = [];
        foreach ($rows as $r) {
            $allowed = $r->salesperson_id ? $this->access->canAccessOwned($user, $r->salesperson_id) : $customerAllowed;
            if (! $allowed) {
                continue;
            }
            $out[] = [
                'id' => (int) $r->id,
                'amount' => (float) $r->amount,
                'method' => (string) $r->method,
                'payment_date' => substr((string) $r->payment_date, 0, 10),
                'notes' => $r->notes ? (string) $r->notes : null,
                'invoice_number' => ($r->epicor_invoice_num ?: $r->invoice_number) ? (string) ($r->epicor_invoice_num ?: $r->invoice_number) : null,
                'reference' => $r->reference ? (string) $r->reference : null,
            ];
        }

        return ApiResponse::success(['payments' => $out]);
    }

    /** Customer ini milik sales tersebut (customers.salesperson_id), walau belum punya order lokal. */
    private function ownsCustomer($user, int $id): bool
    {
        $owner = \Illuminate\Support\Facades\DB::table('customers')->where('id', $id)->value('salesperson_id');

        return $owner && $this->access->canAccessOwned($user, $owner);
    }

    /** Akses ke data Activity satu customer: bukan sales = boleh; sales = harus memiliki salah satu ordernya. */
    private function activityCustomerAllowed($user, int $id): bool
    {
        if ($user->role !== 'sales') {
            return true;
        }
        if ($this->ownsCustomer($user, $id)) {
            return true;
        }
        $owners = \Illuminate\Support\Facades\DB::table('sales_orders')->where('customer_id', $id)->pluck('salesperson_id');
        foreach ($owners as $sp) {
            if ($sp && $this->access->canAccessOwned($user, $sp)) {
                return true;
            }
        }

        return false;
    }

    /** Daftar RMA satu customer untuk langkah RMA di tab Activity. */
    public function customerRma(Request $request, int $id): JsonResponse
    {
        if (! $this->activityCustomerAllowed($request->user(), $id)) {
            return ApiResponse::success(['rma' => []]);
        }

        $rows = \Illuminate\Support\Facades\DB::table('rma')
            ->leftJoin('invoices', 'invoices.id', '=', 'rma.invoice_id')
            ->where('rma.customer_id', $id)
            ->orderByDesc('rma.rma_date')
            ->orderByDesc('rma.id')
            ->get(['rma.id', 'rma.part_number', 'rma.part_description', 'rma.qty', 'rma.uom', 'rma.so_ref', 'rma.reason', 'rma.disposition', 'rma.qc_name', 'rma.rma_date', 'rma.status', 'invoices.invoice_number', 'invoices.epicor_invoice_num']);

        $out = [];
        foreach ($rows as $r) {
            $inv = $r->epicor_invoice_num ?: $r->invoice_number;
            $out[] = [
                'id' => (int) $r->id,
                'part_number' => $r->part_number,
                'part_description' => $r->part_description,
                'qty' => (float) $r->qty,
                'uom' => $r->uom,
                'so_ref' => $r->so_ref,
                'invoice_number' => $inv ? (string) $inv : null,
                'reason' => $r->reason,
                'disposition' => $r->disposition,
                'qc_name' => $r->qc_name,
                'rma_date' => substr((string) $r->rma_date, 0, 10),
                'status' => (string) $r->status,
            ];
        }

        return ApiResponse::success(['rma' => $out]);
    }

    /** Daftar Case satu customer untuk langkah Case di tab Activity. */
    public function customerCases(Request $request, int $id): JsonResponse
    {
        if (! $this->activityCustomerAllowed($request->user(), $id)) {
            return ApiResponse::success(['cases' => []]);
        }

        $rows = \Illuminate\Support\Facades\DB::table('customer_cases')
            ->leftJoin('invoices', 'invoices.id', '=', 'customer_cases.invoice_id')
            ->where('customer_cases.customer_id', $id)
            ->orderByDesc('customer_cases.case_date')
            ->orderByDesc('customer_cases.id')
            ->get(['customer_cases.id', 'customer_cases.title', 'customer_cases.case_date', 'customer_cases.status', 'invoices.invoice_number', 'invoices.epicor_invoice_num']);

        $out = [];
        foreach ($rows as $r) {
            $inv = $r->epicor_invoice_num ?: $r->invoice_number;
            $out[] = [
                'id' => (int) $r->id,
                'title' => (string) $r->title,
                'case_date' => substr((string) $r->case_date, 0, 10),
                'status' => (string) $r->status,
                'invoice_number' => $inv ? (string) $inv : null,
            ];
        }

        return ApiResponse::success(['cases' => $out]);
    }
}
