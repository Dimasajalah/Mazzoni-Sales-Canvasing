<?php
// backend/app/Http/Controllers/Api/V1/QuoteController.php

namespace App\Http\Controllers\Api\V1;

use App\Helpers\ApiResponse;
use App\Http\Controllers\Controller;
use App\Models\Lead;
use App\Models\Product;
use App\Models\Quote;
use App\Models\User;
use App\Services\DelegationService;
use App\Services\LeadTaskService;
use App\Services\QuoteService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class QuoteController extends Controller
{
    private const HEADER_RULES = [
        'customer_id' => ['nullable', 'exists:customers,id'],
        'product_sample_id' => ['nullable', 'exists:product_samples,id'],
        'customer_po' => ['nullable', 'string', 'max:100'],
        'due_date' => ['nullable', 'date'],
        'expected_close_date' => ['nullable', 'date'],
        'follow_up_date' => ['nullable', 'date'],
        'expires_at' => ['nullable', 'date'],
        'terms' => ['nullable', 'string', 'max:2000'],
        'payment_term' => ['nullable', 'in:14D,2D,30D,45D,60D,7D,CASH'], // samakan dengan QuoteService::PAYMENT_TERMS
        'notes' => ['nullable', 'string', 'max:2000'],
        'primary_rep_code' => ['nullable', 'string', 'max:30'],
        'change_description' => ['nullable', 'string', 'max:255'], // alasan perubahan (FDD 4.8 B05), tidak disimpan lokal
    ];

    private const LINE_RULES = [
        'lines.*.product_id' => ['required_without_all:lines.*.sample_id,lines.*.part_num', 'nullable', 'exists:products,id'],
        'lines.*.sample_id' => ['nullable', 'exists:product_samples,id'],
        'lines.*.part_num' => ['nullable', 'string', 'max:50'],
        'lines.*.revision' => ['nullable', 'integer', 'min:1'],
        'lines.*.product_group' => ['nullable', 'string', 'max:100'],
        'lines.*.qty_kg' => ['required', 'numeric', 'gt:0'],
        'lines.*.qty_pcs' => ['nullable', 'numeric', 'gt:0'],
        'lines.*.packaging_id' => ['nullable', 'exists:product_packagings,id'],
        'lines.*.gramasi_gr' => ['nullable', 'numeric', 'min:0'], // FDD 4.7 B13: Package Size boleh kosong
        'lines.*.unit_price' => ['nullable', 'numeric', 'min:0'],
        'lines.*.disc1_percent' => ['nullable', 'numeric', 'between:0,100'],
        'lines.*.disc2_percent' => ['nullable', 'numeric', 'between:0,100'],
        'lines.*.disc3_percent' => ['nullable', 'numeric', 'between:0,100'],
        'lines.*.disc4_percent' => ['nullable', 'numeric', 'between:0,100'],
        'lines.*.notes' => ['nullable', 'string', 'max:2000'],
        'lines.*.description' => ['nullable', 'string', 'max:255'],
        'lines.*.prod_code' => ['nullable', 'string', 'max:20'],
    ];

    public function __construct(
        private readonly QuoteService $quotes,
        private readonly LeadTaskService $leadTasks,
    ) {
    }

    public function index(Request $request): JsonResponse
    {
        $filters = $request->only(['lead_id', 'customer_id', 'status', 'salesperson_id', 'q']);
        if ($request->user()->role === 'sales') {
            $filters['salesperson_id'] = $request->user()->id;
        }

        return ApiResponse::success($this->quotes->list($filters, (int) $request->get('per_page', 20)));
    }

    /** Daftar ringan (id, name, role) user aktif untuk dropdown Assigned to; boleh dibaca semua user login. */
    public function assignable(Request $request): JsonResponse
    {
        return ApiResponse::success(
            User::query()->where('active', true)->orderBy('name')->get(['id', 'name', 'role'])
        );
    }

    
    /** Daftar SalesRep Epicor untuk dropdown Primary Salesperson (FDD 4.6 B01). */
    public function salesReps(Request $request): JsonResponse
    {
        return ApiResponse::success(app(\App\Services\Epicor\EpicorSalesRepService::class)->all());
    }

    public function show(Request $request, int $id): JsonResponse
    {
        [$quote, $error] = $this->resolve($request->user(), $id, allowDelegate: true);

        return $error ?? ApiResponse::success($quote);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            ...self::HEADER_RULES,
            'lead_id' => ['nullable', 'exists:leads,id'],
            'client_uuid' => ['nullable', 'uuid'],
            'lines' => ['nullable', 'array'],
            ...self::LINE_RULES,
        ]);

        if (! empty($data['lead_id'])) {
            $lead = Lead::find($data['lead_id']);
            if (! $this->leadTasks->canAccessLead($request->user(), $lead)) {
                return ApiResponse::error('Tidak berhak membuat Quotation untuk prospek ini', null, 403);
            }
        }

        $quote = $this->quotes->create($data, $data['lines'] ?? [], $request->user());

        return ApiResponse::success($quote, 'Quotation dibuat', 201);
    }

    public function update(Request $request, int $id): JsonResponse
    {
        [$quote, $error] = $this->resolve($request->user(), $id);
        if ($error) {
            return $error;
        }

        $data = $request->validate(self::HEADER_RULES);

        return ApiResponse::success($this->quotes->update($quote, $data, $request->user()), 'Quotation diperbarui');
    }

    /** Ganti seluruh baris Quotation. */
    public function replaceLines(Request $request, int $id): JsonResponse
    {
        [$quote, $error] = $this->resolve($request->user(), $id);
        if ($error) {
            return $error;
        }

        $data = $request->validate([
            'lines' => ['present', 'array'],
            ...self::LINE_RULES,
        ]);

        return ApiResponse::success($this->quotes->replaceLines($quote, $data['lines']), 'Baris Quotation disimpan');
    }

    public function markQuoted(Request $request, int $id): JsonResponse
    {
        [$quote, $error] = $this->resolve($request->user(), $id);

        return $error ?? ApiResponse::success($this->quotes->markQuoted($quote, $request->user()), 'Quotation ditandai Quoted');
    }

    public function attachCompetitor(Request $request, int $id): JsonResponse
    {
        [$quote, $error] = $this->resolve($request->user(), $id);
        if ($error) {
            return $error;
        }

        $data = $request->validate([
            'competitor_id' => ['nullable', 'exists:competitors,id'],
            'name' => ['required_without:competitor_id', 'nullable', 'string', 'max:120'],
            'address' => ['nullable', 'string', 'max:255'],
            'phone' => ['nullable', 'string', 'max:40'],
            'email' => ['nullable', 'email', 'max:120'],
            'comment' => ['nullable', 'string', 'max:250'],
        ]);

        return ApiResponse::success($this->quotes->attachCompetitor($quote, $data), 'Kompetitor dicatat', 201);
    }

    public function detachCompetitor(Request $request, int $id, int $competitorId): JsonResponse
    {
        [$quote, $error] = $this->resolve($request->user(), $id);

        return $error ?? ApiResponse::success($this->quotes->detachCompetitor($quote, $competitorId), 'Kompetitor dilepas');
    }

    public function updateCompetitor(Request $request, int $id, int $competitorId): JsonResponse
    {
        [$quote, $error] = $this->resolve($request->user(), $id);
        if ($error) {
            return $error;
        }

        $data = $request->validate([
            'comment' => ['nullable', 'string', 'max:250'],
        ]);

        $link = \Illuminate\Support\Facades\DB::table('quote_competitors')
            ->where('quote_id', $quote->id)
            ->where('competitor_id', $competitorId);

        if (! $link->exists()) {
            abort(404, 'Competitor tidak tertaut ke Quotation ini');
        }

        $link->update(['comment' => $data['comment'] ?? null, 'updated_at' => now()]);

        return ApiResponse::success(['comment' => $data['comment'] ?? null], 'Kompetitor diperbarui');
    }

    /** Unduh Quotation sebagai PDF (dokumen hal. 32). Dikirim sebagai base64 di dalam JSON agar bisa diambil lewat klien API biasa. */
    public function pdf(Request $request, int $id): JsonResponse
    {
        [$quote, $error] = $this->resolve($request->user(), $id, allowDelegate: true);
        if ($error) {
            return $error;
        }

        $quote->load([
            'lead:id,business_name,address,phone',
            'customer:id,name,customer_code,address,city,phone',
            'salesperson:id,name,email',
        ]);

        $binary = \Barryvdh\DomPDF\Facade\Pdf::loadView('quotes.pdf', ['quote' => $quote])->setPaper('a4')->output();

        $code = $quote->epicor_quote_num ? 'QUO-'.$quote->epicor_quote_num : ($quote->lead_id ? 'QUO-'.(10000 + (int) $quote->lead_id) : $quote->quote_number);

        return ApiResponse::success([
            'filename' => 'Quotation-'.$code.'.pdf',
            'mime' => 'application/pdf',
            'base64' => base64_encode($binary),
        ]);
    }

    /** Sample yang disetujui (Follow Up "Sample Cocok") untuk prospek Quotation ini (dokumen hal. 35). */
    public function approvedSamples(Request $request, int $id): JsonResponse
    {
        [$quote, $error] = $this->resolve($request->user(), $id, allowDelegate: true);

        return $error ?? ApiResponse::success($this->quotes->approvedSamples($quote));
    }

    /** Pencarian produk manual untuk Add Blank Line. */
    public function productSearch(Request $request, int $id): JsonResponse
    {
        [$quote, $error] = $this->resolve($request->user(), $id, allowDelegate: true);
        if ($error) {
            return $error;
        }

        $filters = $request->validate([
            'id' => ['nullable', 'integer'],
            'q' => ['nullable', 'string', 'max:100'],
            'product_group' => ['nullable', 'string', 'max:100'],
            'registered' => ['nullable', 'boolean'],
        ]);

        return ApiResponse::success($this->quotes->searchProducts($filters));
    }

    /** FDD 4.10 B06/B07: Part aktif dari master Epicor, disaring Product Group (ProdCode). */
    public function epicorParts(Request $request, int $id): JsonResponse
    {
        [$quote, $error] = $this->resolve($request->user(), $id, allowDelegate: true);
        if ($error) {
            return $error;
        }

        $f = $request->validate(['product_group' => ['nullable', 'string', 'max:20', 'regex:/^[A-Za-z0-9_-]+$/']]);

        try {
            $parts = app(\App\Services\Epicor\EpicorPartService::class)->search($f['product_group'] ?? null);
        } catch (\Throwable $e) {
            \Illuminate\Support\Facades\Log::warning('Select Part: gagal membaca Part Epicor', ['error' => $e->getMessage()]);

            return ApiResponse::error('Gagal memuat daftar Part dari Epicor. Coba lagi.', null, 502);
        }

        return ApiResponse::success([
            'groups' => app(\App\Services\Epicor\EpicorQuoteLineService::class)->prodGroups(),
            'parts' => $parts,
        ]);
    }

    public function convertToOrder(Request $request, int $id): JsonResponse
    {
        if (! $request->user()->canOrder()) {
            return ApiResponse::error('Sales Dealmaker tidak dapat membuat order. Delegasikan prospek yang sudah Win ke Sales Order.', null, 403);
        }

        [$quote, $error] = $this->resolve($request->user(), $id, allowDelegate: true);
        if ($error) {
            return $error;
        }

        $data = $request->validate([
            'customer_id' => ['nullable', 'exists:customers,id'],
            'customer_po' => ['nullable', 'string', 'max:100'],
            'destination' => ['nullable', Rule::in(['HO', 'DISTRIBUTOR'])],
            'distributor_customer_id' => ['required_if:destination,DISTRIBUTOR', 'nullable', 'exists:customers,id'],
        ]);

        $order = $this->quotes->convertToOrder($quote, $data, $request->user());

        // Order terbentuk: prospek yang sudah Win pindah ke tahap Distribution (Journey > Distribution).
        if ($quote->lead_id) {
            Lead::whereKey($quote->lead_id)
                ->where('status_customer', Lead::STATUS_WIN)
                ->update(['status_customer' => Lead::STATUS_DISTRIBUTION]);
        }
        
        return ApiResponse::success([
            'order' => $order,
            'quote' => $this->quotes->find($quote->id),
        ], 'Order dibuat dari Quotation', 201);
    }

    /** FDD 4.10 B04: Create Order dibuat di Epicor (Task QWIN CreateOrder), bukan Order lokal. */
    public function createEpicorOrder(Request $request, int $id): JsonResponse
    {
        if (! $request->user()->canOrder()) {
            return ApiResponse::error('Sales Dealmaker tidak dapat membuat order. Delegasikan prospek yang sudah Win ke Sales Order.', null, 403);
        }

        [$quote, $error] = $this->resolve($request->user(), $id, allowDelegate: true);
        if ($error) {
            return $error;
        }

        $order = $this->quotes->createEpicorOrder($quote);

        // Order terbentuk: prospek yang sudah Win pindah ke tahap Distribution.
        if ($quote->lead_id) {
            Lead::whereKey($quote->lead_id)
                ->where('status_customer', Lead::STATUS_WIN)
                ->update(['status_customer' => Lead::STATUS_DISTRIBUTION]);
        }

        return ApiResponse::success(['order' => $order], 'Sales Order dibuat di Epicor', 201);
    }

    /** @return array{0: ?\App\Models\Quote, 1: ?JsonResponse} */
    private function resolve(User $user, int $id, bool $allowDelegate = false): array
    {
        $quote = $this->quotes->find($id);
        if (! $quote) {
            return [null, ApiResponse::error('Quotation tidak ditemukan', null, 404)];
        }

        if ($user->role === 'sales' && $quote->salesperson_id !== $user->id) {
            // Sales penerima delegasi boleh melihat dan menjadikan order Quotation prospek yang didelegasikan kepadanya
            $delegated = $allowDelegate && $quote->lead && app(DelegationService::class)->isDelegate($user, $quote->lead);
            if (! $delegated) {
                return [null, ApiResponse::error('Tidak berhak mengakses Quotation ini', null, 403)];
            }
        }

        return [$quote, null];
    }

    /** Hubungkan sebuah line ke Part yang sudah terdaftar di Epicor (Part Resolve List). */
    public function bindPart(Request $request, int $id, int $lineId): JsonResponse
    {
        $data = $request->validate(['product_id' => ['required', 'integer', 'exists:products,id']]);

        $quote = \App\Models\Quote::findOrFail($id);
        if ($quote->status === \App\Models\Quote::LOST) {
            return ApiResponse::error('Quotation sudah ditutup (Lost) dan tidak bisa diubah.', null, 422);
        }

        $line = \App\Models\QuoteLine::where('quote_id', $quote->id)->findOrFail($lineId);
        $product = \App\Models\Product::findOrFail($data['product_id']);
        if (blank($product->epicor_part_num)) {
            return ApiResponse::error('Part ini belum terdaftar di Epicor.', null, 422);
        }

        $line->forceFill(['product_id' => $product->id])->save();

        return ApiResponse::success(['line_id' => $line->id, 'product_id' => $product->id], 'Part dipilih');
    }

    /** FDD 4.10 B09: ikat Line ke Part master Epicor dan simpan ke Quote Line (QuoteDtl.PartNum). */
    public function bindLinePart(Request $request, int $id, int $lineId): JsonResponse
    {
        [$quote, $error] = $this->resolve($request->user(), $id);
        if ($error) {
            return $error;
        }

        $data = $request->validate(['part_num' => ['required', 'string', 'max:50']]);

        $updated = $this->quotes->bindEpicorPart($quote, $lineId, $data['part_num']);
        $line = $updated->lines->firstWhere('id', $lineId);

        return ApiResponse::success([
            'line_id' => $lineId,
            'product_id' => $line?->product_id,
            'part_num' => $data['part_num'],
        ], 'Part dipilih');
    }
}
