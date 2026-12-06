<?php
// backend/app/Http/Controllers/Api/V1/LeadController.php

namespace App\Http\Controllers\Api\V1;

use App\Helpers\ApiResponse;
use App\Http\Controllers\Controller;
use App\Models\Lead;
use App\Models\Quote;
use App\Services\LeadService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class LeadController extends Controller
{
    public function __construct(private readonly LeadService $leadService) {}

    /** Preview nomor Opportunity berikutnya untuk panel Create Opportunity (dokumen hal. 34).
     *  Nomor opportunity = QuoteNum Epicor (running number mulai 10000). Dibaca dari Epicor langsung, supaya Quote
     *  yang baru dibuat proses latar (New Lead) dan belum tersimpan di aplikasi ikut dihitung. Kosmetik saja --
     *  nomor final diberikan Epicor saat Quote dibuat. */
    public function nextNumber(): JsonResponse
    {
        $max = (int) \App\Models\Quote::query()
            ->whereNotNull('epicor_quote_num')
            ->get(['epicor_quote_num'])
            ->map(fn($q) => (int) $q->epicor_quote_num)
            ->max();

        try {
            $max = app(\App\Services\Epicor\EpicorQuoteService::class)->maxQuoteNum($max);
        } catch (\Throwable $e) {
            \Illuminate\Support\Facades\Log::warning('Nomor Opportunity berikutnya: gagal membaca Epicor, pakai nomor lokal', ['error' => $e->getMessage()]);
        }

        return ApiResponse::success(['number' => max($max + 1, 10000)]);
    }

    public function index(Request $request): JsonResponse
    {
        $filters = $request->only(['stage', 'win_loss', 'salesperson_id', 'q']);
        if ($request->user()->role === 'sales' && empty($filters['salesperson_id'])) {
            $filters['salesperson_id'] = $request->user()->id;
        }

        return ApiResponse::success($this->leadService->list($filters, (int) $request->get('per_page', 20)));
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'customer_id' => ['nullable', 'exists:customers,id'],
            'business_name' => ['required_without:customer_id', 'string', 'max:255'],
            'customer_code' => ['required_without:customer_id', 'string', 'max:50', 'unique:leads,customer_code'],
            'owner_name' => ['nullable', 'string', 'max:255'],
            'address' => ['nullable', 'string'],
            'city' => ['nullable', 'string', 'max:100'],
            'province' => ['nullable', 'string', 'max:100'],
            'postal_code' => ['nullable', 'string', 'max:10'],
            'country' => ['nullable', 'string', 'max:100'],
            'lead_source' => ['nullable', 'string', 'max:100'],
            'phone' => ['nullable', 'string', 'max:50'],
            'email' => ['nullable', 'email'],
            'business_type' => ['nullable', 'string', 'max:100'],
            'npwp' => ['nullable', 'string', 'max:50'],
            'ktp' => ['sometimes', 'nullable', 'string', 'max:20'],
            'nitku' => ['sometimes', 'nullable', 'string', 'max:32'],
            'scoring' => ['nullable', 'in:A,B,C'],
            'task_set_id' => ['nullable', 'exists:task_sets,id'],
            'task_type_id' => ['nullable', 'exists:task_types,id'],
            'task_id' => ['nullable', 'exists:tasks,id'],
            'latitude' => ['nullable', 'numeric'],
            'longitude' => ['nullable', 'numeric'],
            'stage' => ['nullable', Rule::in(Lead::STAGES)],
            'win_loss' => ['nullable', Rule::in(Lead::WIN_LOSS)],
            'status_customer' => ['nullable', Rule::in(Lead::STATUS_CUSTOMER_VALUES)],
            'estimated_value' => ['nullable', 'numeric'],
            'register_date' => ['nullable', 'date'],
            'client_uuid' => ['nullable', 'uuid'],
            'salesperson_id' => ['nullable', 'exists:users,id'],
        ]);

        $lead = $this->leadService->create($data, $request->user());
        $this->leadService->pushLeadToEpicor($lead);

        // Nomor Quote Epicor ikut dikirim bila sudah ada (Create Opportunity membuatnya langsung), untuk ditampilkan.
        $payload = $lead->toArray();
        $payload['epicor_quote_num'] = Quote::where('lead_id', $lead->id)->whereNotNull('epicor_quote_num')->latest('id')->value('epicor_quote_num');

        return ApiResponse::success($payload, 'Lead berhasil dibuat', 201);
    }

    public function show(int $id): JsonResponse
    {
        $lead = $this->leadService->find($id);
        if (! $lead) {
            return ApiResponse::error('Lead tidak ditemukan', null, 404);
        }

        // B01 Task Journey: nomor Quote dari Epicor (QuoteHed.QuoteNum); null untuk Lead yang dikerjakan lokal.
        $payload = $lead->toArray();
        $payload['epicor_quote_num'] = Quote::where('lead_id', $lead->id)->whereNotNull('epicor_quote_num')->latest('id')->value('epicor_quote_num');

        return ApiResponse::success($payload);
    }

    public function update(Request $request, int $id): JsonResponse
    {
        $lead = $this->leadService->find($id);
        if (! $lead) {
            return ApiResponse::error('Lead tidak ditemukan', null, 404);
        }

        $data = $request->validate([
            'business_name' => ['sometimes', 'string', 'max:255'],
            'owner_name' => ['nullable', 'string', 'max:255'],
            'address' => ['nullable', 'string'],
            'city' => ['nullable', 'string', 'max:100'],
            'province' => ['nullable', 'string', 'max:100'],
            'postal_code' => ['nullable', 'string', 'max:10'],
            'country' => ['nullable', 'string', 'max:100'],
            'lead_source' => ['nullable', 'string', 'max:100'],
            'phone' => ['nullable', 'string', 'max:50'],
            'email' => ['nullable', 'email'],
            'business_type' => ['nullable', 'string', 'max:100'],
            'npwp' => ['nullable', 'string', 'max:50'],
            'ktp' => ['sometimes', 'required', 'string', 'max:20'],
            'nitku' => ['sometimes', 'nullable', 'string', 'max:32'],
            'scoring' => ['nullable', 'in:A,B,C'],
            'latitude' => ['nullable', 'numeric'],
            'longitude' => ['nullable', 'numeric'],
            'stage' => ['nullable', Rule::in(Lead::STAGES)],
            'win_loss' => ['nullable', Rule::in(Lead::WIN_LOSS)],
            'status_customer' => ['nullable', Rule::in(Lead::STATUS_CUSTOMER_VALUES)],
            'estimated_value' => ['nullable', 'numeric'],
            'notes' => ['nullable', 'string'],
            'task_set_id' => ['nullable', 'exists:task_sets,id'],
            'task_type_id' => ['nullable', 'exists:task_types,id'],
            'task_id' => ['nullable', 'exists:tasks,id'],
        ]);

        return ApiResponse::success($this->leadService->update($lead, $data, $request->user()), 'Lead diperbarui');
    }

    public function destroy(Request $request, int $id): JsonResponse
    {
        $lead = $this->leadService->find($id);
        if (! $lead) {
            return ApiResponse::error('Lead tidak ditemukan', null, 404);
        }

        $this->leadService->delete($lead, $request->user());

        return ApiResponse::success(null, 'Lead dihapus');
    }

    /** Foto toko (poin 1): dikirim multipart setelah lead tersimpan. */
    public function photo(Request $request, int $id): JsonResponse
    {
        $lead = $this->leadService->find($id);
        if (! $lead) {
            return ApiResponse::error('Lead tidak ditemukan', null, 404);
        }

        if ($request->user()->role === 'sales' && $lead->salesperson_id !== $request->user()->id) {
            return ApiResponse::error('Tidak berhak mengubah lead ini', null, 403);
        }

        $request->validate([
            'photo' => ['required', 'file', 'image', 'max:5120', 'mimes:jpg,jpeg,png,webp'],
        ]);

        return ApiResponse::success(
            $this->leadService->storePhoto($lead, $request->file('photo'), $request->user()),
            'Foto toko tersimpan'
        );
    }

    /** Buka profil prospek: buat Customer dari Lead bila belum ada, lalu kembalikan customer_id. */
    public function openProfile(Request $request, int $id): JsonResponse
    {
        $lead = $this->leadService->find($id);
        if (! $lead) {
            return ApiResponse::error('Lead tidak ditemukan', null, 404);
        }

        if ($request->user()->role === 'sales' && $lead->salesperson_id !== $request->user()->id) {
            return ApiResponse::error('Tidak berhak membuka lead ini', null, 403);
        }

        $customer = $this->leadService->ensureCustomer($lead);

        return ApiResponse::success(['customer_id' => $customer->id]);
    }

    public function followup(Request $request, int $id): JsonResponse
    {
        $lead = $this->leadService->find($id);
        if (! $lead) {
            return ApiResponse::error('Lead tidak ditemukan', null, 404);
        }

        $data = $request->validate([
            'followup_at' => ['required', 'date'],
            'notes' => ['nullable', 'string'],
            'task_set_id' => ['nullable', 'exists:task_sets,id'],
            'task_type_id' => ['nullable', 'exists:task_types,id'],
            'task_id' => ['nullable', 'exists:tasks,id'],
        ]);

        return ApiResponse::success(
            $this->leadService->scheduleFollowup($lead, $data, $request->user()),
            'Follow-up dijadwalkan',
            201
        );
    }
}