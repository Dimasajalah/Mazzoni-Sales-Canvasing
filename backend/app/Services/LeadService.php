<?php
// backend/app/Services/LeadService.php

namespace App\Services;

use App\Models\Customer;
use App\Models\Lead;
use App\Models\LeadActivity;
use App\Models\LeadFollowup;
use App\Models\LeadTask;
use App\Models\Quote;
use App\Models\User;
use App\Support\LeadCodeGenerator;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use App\Models\TaskSet;
use App\Services\Epicor\EpicorQuoteService;
use Illuminate\Support\Facades\Log;
use Illuminate\Validation\ValidationException;
use Throwable;
use App\Services\Epicor\EpicorQuoteHeaderService;

class LeadService
{
    public function __construct(
        private readonly AuditLogService $auditLogService,
        private readonly LeadTaskService $leadTaskService,
        private readonly QuoteService $quoteService,
        private readonly EpicorQuoteService $epicorQuotes,
    ) {}

    public function list(array $filters = [], int $perPage = 20): LengthAwarePaginator
    {
        $query = Lead::query()->with(['salesperson', 'currentTask.assignee:id,name']);

        if (! empty($filters['stage'])) {
            $query->where('stage', $filters['stage']);
        }

        if (! empty($filters['win_loss'])) {
            $query->where('win_loss', $filters['win_loss']);
        }

        if (! empty($filters['salesperson_id'])) {
            $query->where('salesperson_id', $filters['salesperson_id']);
        }

        if (! empty($filters['q'])) {
            $q = $filters['q'];
            $query->where(function ($builder) use ($q) {
                $builder->where('business_name', 'like', "%{$q}%")
                    ->orWhere('owner_name', 'like', "%{$q}%")
                    ->orWhere('phone', 'like', "%{$q}%");
            });
        }

        return $query->latest()->paginate($perPage);
    }

    public function find(int $id): ?Lead
    {
        return Lead::with(['salesperson', 'activities', 'tasks', 'currentTask.assignee:id,name', 'journeyEntries'])->find($id);
    }

    public function create(array $data, User $user): Lead
    {
        if (! empty($data['client_uuid'])) {
            $existing = Lead::where('client_uuid', $data['client_uuid'])->first();
            if ($existing) {
                return $existing->load(['salesperson', 'activities', 'tasks', 'currentTask.assignee:id,name']);
            }
        }

        // "Create Opportunity" dari Customer Detail (dokumen 34/35): lead baru dibentuk dari
        // Customer yang sudah ada, bukan prospek baru dari nol. customer_code diturunkan dari
        // Customer itu (bukan diisi user) supaya tidak bentrok dengan unique constraint, dan
        // customer_id langsung diisi supaya ensureCustomer() tidak membuat Customer duplikat nanti.
        $customerFields = [];
        if (! empty($data['customer_id'])) {
            $customer = Customer::find($data['customer_id']);
            if ($customer) {
                $customerFields = [
                    'customer_id' => $customer->id,
                    // Lead.customer_code TIDAK sama dengan Customer.customer_code (kode Epicor) --
                    // ini nomor referensi internal Mazzoni sendiri (format MZ00001 dst), dibuat baru
                    // tiap Lead didaftarkan, sama seperti form New Lead biasa.
                    'customer_code' => $data['customer_code'] ?? LeadCodeGenerator::next(),
                    'business_name' => $data['business_name'] ?? $customer->name,
                    'address' => $data['address'] ?? $customer->address,
                    'city' => $data['city'] ?? $customer->city,
                    'phone' => $data['phone'] ?? $customer->phone,
                    'email' => $data['email'] ?? $customer->email,
                    'npwp' => $data['npwp'] ?? $customer->npwp,
                ];
            }
        }

        // B05 Create Opportunity: Quote dibuat di Epicor lebih dulu (stage Lead); nomornya dari Epicor.
        // Task Set tanpa padanan di Epicor (mis. B2C) dan customer lokal non-Epicor dikerjakan lokal.
        // Epicor kadang lambat; beri waktu lebih panjang dari batas default PHP 30 detik.
        set_time_limit(240);
        $epicorQuoteNum = null;
        if ($customerFields !== [] && ! empty($data['task_set_id'])) {
            $this->adoptEpicorNumFromLead($customer);
            $customer->refresh();
        }
        if ($customerFields !== [] && ! empty($data['task_set_id']) && blank($customer->epicor_customer_num)
            && in_array($customer->sync_status, ['PENDING', 'FAILED'], true)
            && $this->epicorQuotes->epicorTaskSetFor(TaskSet::whereKey($data['task_set_id'])->value('code')) !== null) {
            // Customer ini seharusnya ada di Epicor tetapi nomornya belum masuk. Tanpa nomor itu Quote
            // tidak bisa dibuat; lead tidak boleh dibuat setengah jadi (tanpa Quote, nomor jatuh ke ID lead).
            throw ValidationException::withMessages(['epicor' => ['Customer ini masih disinkronkan ke Epicor. Tunggu sebentar lalu coba Create Opportunity lagi. Bila tetap gagal, hubungi admin.']]);
        }
        if ($customerFields !== [] && ! empty($data['task_set_id']) && filled($customer->epicor_customer_num)) {
            $epicorTaskSet = $this->epicorQuotes->epicorTaskSetFor(TaskSet::whereKey($data['task_set_id'])->value('code'));
            if ($epicorTaskSet !== null) {
                try {
                    $epicorQuoteNum = $this->epicorQuotes->createLeadQuote($customer->customer_code, $epicorTaskSet)['quote_num'];
                } catch (Throwable $e) {
                    Log::error('Create Opportunity: gagal membuat Quote di Epicor', ['customer' => $customer->customer_code, 'error' => $e->getMessage()]);
                    throw ValidationException::withMessages(['epicor' => ['Gagal membuat Quote di Epicor. Coba lagi, atau hubungi admin.']]);
                }
            }
        }

        $lead = Lead::create([
            ...$data,
            ...$customerFields,
            'salesperson_id' => $data['salesperson_id'] ?? $user->id,
            'status_customer' => $data['status_customer'] ?? Lead::STATUS_PROSPEK,
            'register_date' => $data['register_date'] ?? now()->toDateString(),
            'territory' => $data['territory'] ?? $user->territory,
            'client_uuid' => $data['client_uuid'] ?? (string) Str::uuid(),
        ]);

        if ($customerFields !== []) {
            $this->fillCustomerFromLead($customer, $lead->load('taskSet'));
        }

        LeadActivity::create([
            'lead_id' => $lead->id,
            'user_id' => $user->id,
            'activity_type' => 'CREATED',
            'notes' => 'Lead registered',
            'to_stage' => $lead->stage,
        ]);

        // Quote lokal membawa nomor Epicor; ensureDraftForLead nanti memakai Quote ini, bukan membuat baru.
        if ($epicorQuoteNum !== null) {
            $epicorQuote = $this->quoteService->create([
                'lead_id' => $lead->id,
                'customer_id' => $lead->customer_id,
                'epicor_quote_num' => $epicorQuoteNum,
                'sync_status' => 'SYNCED',
            ], [], $user);
            // FDD 4.5 B11 / 4.6 B01: Primary Salesperson default = SalesRep Epicor yang namanya sama dengan user yang login.
            try {
                $repCode = app(\App\Services\Epicor\EpicorSalesRepService::class)->codeForName($user->name);
                if ($repCode !== null) {
                    app(EpicorQuoteHeaderService::class)->push($epicorQuote, ['primary_rep_code' => $repCode]);
                }
            } catch (Throwable $e) {
                Log::warning('Create Opportunity: gagal mengisi Primary Salesperson', ['quote' => $epicorQuoteNum, 'error' => $e->getMessage()]);
            }
            app(EpicorQuoteHeaderService::class)->pull($epicorQuote);
        }

        // Task Set otomatis ter-generate saat lead dibuat (FDD 4.1 / 4.3)
        $this->leadTaskService->spawnFirstTask($lead, $user);

        $this->auditLogService->log($user->id, 'lead.create', Lead::class, $lead->id, null, $lead->toArray());

        return $lead->load(['salesperson', 'activities', 'tasks', 'currentTask.assignee:id,name']);
    }

    public function update(Lead $lead, array $data, User $user): Lead
    {
        $oldStage = $lead->stage;
        $oldWinLoss = $lead->win_loss;
        $old = $lead->toArray();
        $lead->update($data);

        if (isset($data['stage']) && $data['stage'] !== $oldStage) {
            LeadActivity::create([
                'lead_id' => $lead->id,
                'user_id' => $user->id,
                'activity_type' => 'STAGE_CHANGE',
                'from_stage' => $oldStage,
                'to_stage' => $lead->stage,
                'notes' => $data['notes'] ?? null,
            ]);
        }

        if (isset($data['win_loss']) && $data['win_loss'] !== $oldWinLoss) {
            LeadActivity::create([
                'lead_id' => $lead->id,
                'user_id' => $user->id,
                'activity_type' => 'STATUS_CHANGE',
                'from_stage' => $oldWinLoss,
                'to_stage' => $lead->win_loss,
                'notes' => $data['notes'] ?? null,
            ]);
        }

        $this->auditLogService->log($user->id, 'lead.update', Lead::class, $lead->id, $old, $lead->fresh()->toArray());

        return $lead->fresh(['salesperson', 'activities', 'tasks', 'currentTask.assignee:id,name']);
    }

    /** Simpan foto toko (poin 1). Foto lama, bila ada, dihapus. */
    public function storePhoto(Lead $lead, UploadedFile $file, User $user): Lead
    {
        $old = $lead->store_photo_path;
        $path = $file->store('leads/' . $lead->id, 'public');

        $lead->update(['store_photo_path' => $path]);

        if ($old && $old !== $path) {
            Storage::disk('public')->delete($old);
        }

        $this->auditLogService->log($user->id, 'lead.photo', Lead::class, $lead->id, null, ['store_photo_path' => $path]);

        return $lead->fresh(['salesperson', 'currentTask.assignee:id,name']);
    }

    public function delete(Lead $lead, User $user): void
    {
        $this->auditLogService->log($user->id, 'lead.delete', Lead::class, $lead->id, $lead->toArray());
        $lead->delete();
    }

    /** Legacy: follow-up bebas (sebelum mesin tugas). Endpoint dipertahankan agar tidak memutus klien lama. */
    public function scheduleFollowup(Lead $lead, array $data, User $user): LeadFollowup
    {
        return LeadFollowup::create([
            'lead_id' => $lead->id,
            'salesperson_id' => $data['salesperson_id'] ?? $user->id,
            'task_set_id' => $data['task_set_id'] ?? null,
            'task_type_id' => $data['task_type_id'] ?? null,
            'task_id' => $data['task_id'] ?? null,
            'followup_at' => $data['followup_at'],
            'notes' => $data['notes'] ?? null,
            'status' => 'PENDING',
        ]);
    }

    public function resolveBrandAwareness(Lead $lead, string $decision, User $user, ?int $leadTaskId = null, bool $manualConclude = false): Lead
    {
        // Poin 12 (direvisi tim functional, Okt 2026): "Conclusion & Reason Code dipilih MANUAL
        // oleh sales" — jadi form ini sekarang HANYA mencatat keputusan (data/histori), tidak lagi
        // otomatis menyimpulkan & menyelesaikan tugas. Penyelesaian tugas kini dilakukan lewat
        // panggilan concludeLeadTask() terpisah (field Conclusion/Reason Code/Tugas berikutnya di
        // form yang sama). $manualConclude=true sengaja melewati SEMUA penyelesaian tugas otomatis
        // di sini. Parameter lama (auto-conclude) dipertahankan untuk kompatibilitas klien lama.
        $task = $leadTaskId ? LeadTask::find($leadTaskId) : null;

        if ($decision === 'NOT_INTERESTED') {
            if ($manualConclude) {
                // tidak menyentuh tugas/status sama sekali -> sales yang akan conclude manual
            } elseif ($task) {
                $this->leadTaskService->concludeFromAction($task, 'LOSE', 'Tidak Tertarik', $user);
            } else {
                $lead->update(['status_customer' => Lead::STATUS_LOSE]);
            }

            LeadActivity::create([
                'lead_id' => $lead->id,
                'user_id' => $user->id,
                'activity_type' => 'BRAND_AWARENESS',
                'notes' => 'Tidak tertarik pada tahap Brand Awareness',
            ]);

            return $lead->fresh(['salesperson', 'customer', 'currentTask.assignee:id,name']);
        }

        $this->ensureCustomer($lead);

        if ($manualConclude) {
            // tidak menyentuh tugas/status -> sales yang akan conclude manual (Customer tetap dibuat di atas)
        } elseif ($task) {
            $this->leadTaskService->concludeFromAction($task, 'NEXT', 'Tertarik', $user, 'sampling');
        } else {
            $lead->update(['status_customer' => Lead::STATUS_SAMPLING]);
        }

        LeadActivity::create([
            'lead_id' => $lead->id,
            'user_id' => $user->id,
            'activity_type' => 'BRAND_AWARENESS',
            'notes' => 'Tertarik pada tahap Brand Awareness — Customer ' . $lead->customer->customer_code . ' dibuat',
        ]);

        return $lead->fresh(['salesperson', 'customer', 'currentTask.assignee:id,name']);
    }

    /**
     * Feedback Sample dicatat (poin 10, 11 & 12): Interest -> lanjut ke Quotation (sample cocok).
     * Not Interest -> Lose (tugas + lead ditutup penuh). Revision -> tetap di Sampling, tugas
     * Sample diulang (loop) untuk sesi sampling berikutnya. Kalau form ini terkait sebuah tugas,
     * keputusan di sini langsung menyelesaikan tugas itu dengan Conclusion + Reason Code sendiri.
     */
    public function resolveSampleFeedback(Lead $lead, ?string $feedbackType, User $user, ?int $leadTaskId = null, bool $manualConclude = false): Lead
    {
        $task = $leadTaskId ? LeadTask::find($leadTaskId) : null;

        $plan = match ($feedbackType) {
            'interest' => ['conclusion' => 'NEXT', 'reason' => 'Sample Cocok', 'next_step' => 'quote', 'status' => Lead::STATUS_QUOTATION],
            'not_interest' => ['conclusion' => 'LOSE', 'reason' => 'Sample Ditolak', 'next_step' => null, 'status' => Lead::STATUS_LOSE],
            default => ['conclusion' => 'NEXT', 'reason' => 'Sample Direvisi', 'next_step' => 'sampling', 'status' => null], // revision: ulang tahap Sample
        };

        // Revisi tim functional: Conclusion & Reason Code dipilih MANUAL oleh sales -> lewati
        // penyelesaian tugas otomatis di sini bila $manualConclude.
        if ($manualConclude) {
            // tidak menyentuh tugas/status sama sekali
        } elseif ($task) {
            $this->leadTaskService->concludeFromAction($task, $plan['conclusion'], $plan['reason'], $user, $plan['next_step']);
        } elseif ($plan['status'] !== null) {
            $lead->update(['status_customer' => $plan['status']]);
        }

        LeadActivity::create([
            'lead_id' => $lead->id,
            'user_id' => $user->id,
            'activity_type' => 'SAMPLE_FEEDBACK',
            'notes' => 'Feedback sample: ' . $feedbackType,
        ]);

        return $lead->fresh(['salesperson', 'customer', 'currentTask.assignee:id,name']);
    }

    /**
     * Bentuk Customer dari data lead. Idempotent: kalau lead sudah punya customer, tidak membuat
     * yang baru. Dipakai Form Brand (Tertarik) dan penyelesaian tugas Brand Awareness (Lanjut).
     * Customer lalu dikirim ke Epicor setelah respons app terkirim (lihat pushToEpicor).
     */
    public function ensureCustomer(Lead $lead): Customer
    {
        if ($lead->customer_id) {
            $this->fillCustomerFromLead($lead->customer, $lead);

            return $lead->customer;
        }

        $a = $lead->getAttributes();

        // Customer ini sudah ada di aplikasi (mis. dibawa sync Epicor 30 menit) -> tautkan, jangan buat duplikat.
        if (filled($a['epicor_customer_num'] ?? null)) {
            $existing = Customer::where('epicor_customer_num', (string) $a['epicor_customer_num'])->orderBy('id')->first();

            if ($existing) {
                $lead->update(['customer_id' => $existing->id]);
                Quote::where('lead_id', $lead->id)->whereNull('customer_id')->update(['customer_id' => $existing->id]);
                $this->fillCustomerFromLead($existing, $lead);

                return $existing;
            }
        }

        // Kode = Customer Code dari form New Lead, sekaligus CustID di Epicor (maks. 10 karakter).
        // Kalau kosong, kepanjangan, atau sudah dipakai, pakai kode sementara; pengiriman ke Epicor
        // akan berstatus FAILED dan perlu dibereskan manual.
        $code = mb_strtoupper(trim((string) ($a['customer_code'] ?? '')));
        if ($code === '' || mb_strlen($code) > 10 || Customer::where('customer_code', $code)->exists()) {
            $code = $this->nextCustomerCode();
        }

        $customer = Customer::create([
            'customer_code' => $code,
            'name' => $lead->business_name,
            'address' => $lead->address,
            'city' => $a['city'] ?? null,
            'province' => $a['province'] ?? null,
            'country' => filled($a['country'] ?? null) ? $a['country'] : 'Indonesia',
            'postal_code' => $a['postal_code'] ?? null,
            'kecamatan' => $a['kecamatan'] ?? null,
            'kelurahan' => $a['kelurahan'] ?? null,
            'nik_pic' => filled($a['ktp'] ?? null) ? trim((string) $a['ktp']) : null,
            'nitku' => filled($a['nitku'] ?? null) ? trim((string) $a['nitku']) : null,
            'salesperson_name' => $lead->salesperson?->name,
            // Territory yang dikirim ke Epicor saat customer dibuat (config epicor_customer.defaults).
            'territory' => config('epicor_customer.defaults.TerritoryID'),
            'customer_group' => $a['business_type'] ?? null,
            'phone' => $lead->phone,
            'email' => $lead->email,
            'npwp' => $lead->npwp,
            'latitude' => $lead->latitude,
            'longitude' => $lead->longitude,
            'salesperson_id' => $lead->salesperson_id,
            'active' => true,
            'epicor_customer_num' => $a['epicor_customer_num'] ?? null,
            'sync_status' => ! empty($a['epicor_customer_num']) ? 'SYNCED' : 'PENDING',
        ]);

        $this->fillAddressParts($customer);
        $this->applyEpicorRow($customer);
        $this->fillCustomerFromLead($customer, $lead);

        $lead->update(['customer_id' => $customer->id]);
        Quote::where('lead_id', $lead->id)->whereNull('customer_id')->update(['customer_id' => $customer->id]);

        $this->pushToEpicor($customer);

        return $customer;
    }

    /** Field dari form New Lead yang tidak ada di Epicor disalin ke customer, hanya bila di customer masih kosong. */
    public function fillCustomerFromLead(?Customer $customer, Lead $lead): void
    {
        if (! $customer) {
            return;
        }

        $map = [
            'estimated_potential_value' => $lead->estimated_value,
            'store_photo_path' => $lead->store_photo_path,
            'register_date' => $lead->register_date,
            'npwp' => $lead->npwp,
            'nitku' => $lead->nitku,
            'country' => filled($lead->country) ? $lead->country : 'Indonesia',
        ];

        $changes = [];
        foreach ($map as $col => $value) {
            if (blank($customer->{$col}) && filled($value)) {
                $changes[$col] = $value;
            }
        }
        // Journey Task Set mengikuti pilihan B2B/B2C saat New Lead / Create Opportunity.
        $setName = strtoupper(trim((string) $lead->taskSet?->name));
        if (in_array($setName, ['B2B', 'B2C'], true) && $customer->journey_task_set !== $setName) {
            $changes['journey_task_set'] = $setName;
            $changes['is_b2b'] = $setName === 'B2B';
        }
        if (isset($changes['store_photo_path']) && blank($customer->store_photo_taken_at)) {
            $changes['store_photo_taken_at'] = $lead->updated_at ?? now();
        }
        if ($changes !== []) {
            $customer->update($changes);
        }
    }

    /** Kirim Customer ke Epicor setelah respons terkirim. Gagal: status FAILED, app tidak terblokir. */
    public function pushToEpicor(Customer $customer): void
    {
        $id = $customer->id;

        dispatch(function () use ($id) {
            set_time_limit(180);
            $c = Customer::find($id);
            if (! $c || $c->epicor_customer_num) {
                return;
            }
            // Customer ini sudah dibuat di Epicor lewat lead asalnya (New Lead): pakai nomornya, jangan buat ganda.
            if ($this->adoptEpicorNumFromLead($c)) {
                return;
            }

            try {
                $r = app(\App\Services\Epicor\EpicorCustomerService::class)->create($c);
                $c->update([
                    'epicor_customer_num' => (string) $r['custNum'],
                    'sync_status' => 'SYNCED',
                    'last_sync_at' => now(),
                ]);
                $this->applyEpicorRow($c->fresh());
            } catch (\Throwable $e) {
                // Kiriman lead asalnya mungkin baru saja selesai (keduanya berjalan bersamaan): pakai nomor dari lead.
                if ($this->adoptEpicorNumFromLead($c->fresh())) {
                    return;
                }
                $c->update(['sync_status' => 'FAILED']);
                \Illuminate\Support\Facades\Log::warning('Push customer ke Epicor gagal', [
                    'customer_id' => $id,
                    'error' => $e->getMessage(),
                ]);
            }
        })->afterResponse();
    }

    /** Customer lokal tanpa nomor Epicor menerima nomor dari lead asalnya bila lead itu sudah terkirim ke Epicor. */
    private function adoptEpicorNumFromLead(?Customer $customer): bool
    {
        if (! $customer || filled($customer->epicor_customer_num)) {
            return false;
        }

        $num = Lead::where('customer_id', $customer->id)->whereNotNull('epicor_customer_num')->orderBy('id')->value('epicor_customer_num');
        if (blank($num)) {
            return false;
        }

        $customer->update(['epicor_customer_num' => (string) $num, 'sync_status' => 'SYNCED', 'last_sync_at' => now()]);

        return true;
    }

    /** Kelurahan dan Kecamatan dipecah dari alamat lengkap, dengan aturan yang sama seperti yang dikirim ke Epicor (Address2 dan Address3). */
    private function fillAddressParts(Customer $customer): void
    {
        try {
            [, $kelurahan, $kecamatan] = app(\App\Services\Epicor\EpicorCustomerService::class)->addressParts($customer);
        } catch (Throwable) {
            return;
        }

        $customer->update([
            'kelurahan' => $customer->kelurahan ?: ($kelurahan ?: null),
            'kecamatan' => $customer->kecamatan ?: ($kecamatan ?: null),
        ]);
    }

    /** Salin ke customer lokal nilai yang diisi Epicor saat customer dibuat (Territory, Credit Hold, Kelurahan, Kecamatan, NIK). Gagal baca: nilai lokal dipertahankan. */
    public function applyEpicorRow(Customer $customer): void
    {
        if (blank($customer->epicor_customer_num)) {
            return;
        }

        try {
            $row = app(\App\Services\Epicor\EpicorCustomerService::class)->fetch((int) $customer->epicor_customer_num);
        } catch (Throwable $e) {
            Log::warning('Customer baru: gagal membaca data dari Epicor', ['customer' => $customer->customer_code, 'error' => $e->getMessage()]);

            return;
        }
        if (! $row) {
            return;
        }

        $changes = [];
        if (array_key_exists('CreditHold', $row)) {
            $changes['credit_hold'] = (bool) $row['CreditHold'];
        }
        foreach (['territory' => 'TerritoryID', 'kelurahan' => 'Address2', 'kecamatan' => 'Address3', 'postal_code' => 'Zip', 'nik_pic' => 'NIKNum_c'] as $col => $key) {
            if (filled($row[$key] ?? null)) {
                $changes[$col] = trim((string) $row[$key]);
            }
        }
        if ($changes !== []) {
            $customer->update($changes);
        }
    }

    /** Customer sementara (tidak disimpan) dari data lead, hanya untuk dikirim ke Epicor. */
    public function epicorCustomerFromLead(Lead $lead): Customer
    {
        return new Customer([
            'customer_code' => mb_strtoupper(trim((string) $lead->customer_code)),
            'name' => $lead->business_name,
            'address' => $lead->address,
            'city' => $lead->city,
            'province' => $lead->province,
            'postal_code' => $lead->postal_code,
            'customer_group' => $lead->business_type,
            'phone' => $lead->phone,
            'email' => $lead->email,
            'nik_pic' => $lead->ktp,
            'nitku' => $lead->nitku,
            'npwp' => $lead->npwp,
            'country' => $lead->country,
            'salesperson_id' => $lead->salesperson_id,
        ]);
    }

    /** Kirim Lead ke Customer Entry Epicor (Suspect) setelah respons terkirim. Gagal: status FAILED. */
    public function pushLeadToEpicor(Lead $lead): void
    {
        if ($lead->customer_id || $lead->epicor_customer_num || trim((string) $lead->customer_code) === '') {
            return;
        }

        $id = $lead->id;

        dispatch(function () use ($id) {
            set_time_limit(180);
            $l = Lead::find($id);
            if (! $l || $l->epicor_customer_num) {
                return;
            }

            try {
                $r = app(\App\Services\Epicor\EpicorCustomerService::class)->create($this->epicorCustomerFromLead($l));
                $l->update([
                    'epicor_customer_num' => (string) $r['custNum'],
                    'epicor_sync_status' => 'SYNCED',
                    'epicor_sync_error' => null,
                ]);
                if ($l->customer_id && ($linked = Customer::find($l->customer_id))) {
                    $this->adoptEpicorNumFromLead($linked);
                }
            } catch (\Throwable $e) {
                $l->update([
                    'epicor_sync_status' => 'FAILED',
                    'epicor_sync_error' => mb_substr($e->getMessage(), 0, 500),
                ]);
                \Illuminate\Support\Facades\Log::warning('Push lead ke Epicor gagal', [
                    'lead_id' => $id,
                    'error' => $e->getMessage(),
                ]);

                return;
            }

            // Customer sudah ada di Epicor: Quote (stage Lead, task pertama sesuai Task Set) ikut dibuat.
            try {
                $this->ensureEpicorQuote($l->fresh());
            } catch (\Throwable $e) {
                \Illuminate\Support\Facades\Log::warning('Quote Epicor untuk Lead gagal dibuat', [
                    'lead_id' => $id,
                    'error' => $e->getMessage(),
                ]);
            }
        })->afterResponse();
    }

    /**
     * Pastikan Lead punya Quote di Epicor (stage Lead, Task Set sesuai pilihan) dan Quote lokal bernomor Epicor.
     * Idempotent: Lead yang sudah punya nomor Quote Epicor tidak dibuat ulang. Quote lokal yang sudah terbit
     * tanpa nomor Epicor diberi nomor itu, bukan dibuat ganda. Mengembalikan null bila belum bisa dibuat
     * (Task Set tanpa padanan di Epicor, customer belum ada di Epicor, atau salesperson tidak ditemukan).
     */
    public function ensureEpicorQuote(Lead $lead): ?Quote
    {
        $customer = $lead->customer_id ? Customer::find($lead->customer_id) : null;
        $custId = $customer ? trim((string) $customer->customer_code) : mb_strtoupper(trim((string) $lead->customer_code));
        // Nomor customer Epicor bisa baru tercatat di lead (customer lokal dibuat lebih dulu dan belum menerimanya).
        $epicorCustNum = ($customer ? $customer->epicor_customer_num : null) ?: $lead->epicor_customer_num;
        if ($customer) {
            $this->adoptEpicorNumFromLead($customer);
        }

        if (! $lead->task_set_id || blank($epicorCustNum) || $custId === '') {
            return null;
        }

        $existing = Quote::where('lead_id', $lead->id)->latest('id')->first();
        if ($existing && filled($existing->epicor_quote_num)) {
            return $existing;
        }

        $epicorTaskSet = $this->epicorQuotes->epicorTaskSetFor(TaskSet::whereKey($lead->task_set_id)->value('code'));
        $user = $lead->salesperson_id ? User::find($lead->salesperson_id) : null;
        if ($epicorTaskSet === null || $user === null) {
            return null;
        }

        set_time_limit(240);
        $epicorQuoteNum = $this->epicorQuotes->createLeadQuote($custId, $epicorTaskSet)['quote_num'];

        if ($existing) {
            $existing->update(['epicor_quote_num' => $epicorQuoteNum, 'sync_status' => 'SYNCED']);
            $quote = $existing;
        } else {
            $quote = $this->quoteService->create([
                'lead_id' => $lead->id,
                'customer_id' => $lead->customer_id,
                'epicor_quote_num' => $epicorQuoteNum,
                'sync_status' => 'SYNCED',
            ], [], $user);
        }

        try {
            $repCode = app(\App\Services\Epicor\EpicorSalesRepService::class)->codeForName($user->name);
            if ($repCode !== null) {
                app(EpicorQuoteHeaderService::class)->push($quote, ['primary_rep_code' => $repCode]);
            }
        } catch (Throwable $e) {
            Log::warning('Quote Lead: gagal mengisi Primary Salesperson', ['quote' => $epicorQuoteNum, 'error' => $e->getMessage()]);
        }

        try {
            app(EpicorQuoteHeaderService::class)->pull($quote);
        } catch (Throwable $e) {
            Log::warning('Quote Lead: gagal menarik header Quote dari Epicor', ['quote' => $epicorQuoteNum, 'error' => $e->getMessage()]);
        }

        return $quote->fresh();
    }

    private function nextCustomerCode(): string
    {
        $prefix = 'CUST-STG-' . now()->format('Y') . '-';
        $last = Customer::where('customer_code', 'like', $prefix . '%')->orderByDesc('customer_code')->value('customer_code');
        $seq = $last ? ((int) substr($last, -6)) + 1 : 1;

        return $prefix . str_pad((string) $seq, 6, '0', STR_PAD_LEFT);
    }
}