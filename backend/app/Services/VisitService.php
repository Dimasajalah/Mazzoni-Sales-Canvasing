<?php
//backend/app/Services/VisitService.php
namespace App\Services;

use App\Models\Customer;
use App\Models\Lead;
use App\Models\User;
use App\Models\Visit;
use App\Models\VisitActivity;
use App\Models\LeadActivity;
use App\Models\Payment;
use App\Models\ReturnRequest;
use App\Models\SalesOrder;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Validation\ValidationException;

class VisitService
{
    // Poin 9: Visit Mode menampilkan tugas Canvassing lewat jalur ini (bukan LeadService), jadi
    // assignee juga perlu ikut dimuat di sini secara terpisah -> "Assigned to" tetap kosong di
    // Visit Mode walau endpoint /leads sudah benar.
    private const WITH = ['customer', 'lead.currentTask.assignee:id,name', 'salesperson'];

    // Tahap Lead yang masih berjalan; angka = urutan kemajuan (dipakai memilih lead aktif milik customer).
    private const LEAD_RANK = ['LEAD' => 0, 'PROSPEK' => 0, 'BRAND_AWARENESS' => 1, 'SAMPLING' => 2, 'QUOTATION' => 3];

    public function __construct(private readonly AuditLogService $auditLogService) {}

    public function list(array $filters = [], int $perPage = 20): LengthAwarePaginator
    {
        $query = Visit::query()->with(self::WITH);

        if (! empty($filters['customer_id'])) {
            // Kunjungan yang dilakukan saat masih Lead (customer_id kosong) ikut dihitung ke
            // customer begitu lead itu menjadi customer (leads.customer_id terisi).
            $customerId = $filters['customer_id'];
            $query->where(function ($q) use ($customerId) {
                $q->where('customer_id', $customerId)
                    ->orWhereHas('lead', fn($l) => $l->where('customer_id', $customerId));
            });
        }
        if (! empty($filters['lead_id'])) {
            $query->where('lead_id', $filters['lead_id']);
        }

        if (! empty($filters['salesperson_id'])) {
            $query->where('salesperson_id', $filters['salesperson_id']);
        }

        if (! empty($filters['open'])) {
            $query->whereNull('checkout_at');
        }

        return $query->latest('checkin_at')->paginate($perPage);
    }

    public function find(int $id): ?Visit
    {
        return Visit::with([...self::WITH, 'activities'])->find($id);
    }

    /**
     * Check-in sekarang bisa menyasar Customer (perilaku lama) ATAU Lead langsung — lead yang
     * baru didaftarkan belum tentu sudah punya Customer (itu baru terbentuk setelah Brand
     * Awareness dijawab "Tertarik", lihat poin 12). Controller memastikan persis salah satu dari
     * customer_id/lead_id yang terisi sebelum sampai ke sini.
     */
    public function checkIn(array $data, User $user): Visit
    {
        return ! empty($data['lead_id'])
            ? $this->checkInTo('lead_id', Lead::findOrFail($data['lead_id']), $data, $user)
            : $this->checkInTo('customer_id', Customer::findOrFail($data['customer_id']), $data, $user);
    }

    /** @param  Customer|Lead  $target */
    private function checkInTo(string $column, $target, array $data, User $user): Visit
    {
        $field = $column === 'lead_id' ? 'lead_id' : 'customer_id';

        // Keputusan tim functional (opsi A): target yang koordinatnya belum terisi memakai GPS
        // check-in pertama sebagai lokasi terdaftarnya (jarak 0 m). Disimpan setelah semua
        // validasi lolos, supaya check-in yang ditolak tidak meninggalkan koordinat.
        $firstCheckin = $target->latitude === null || $target->longitude === null;
        if ($firstCheckin) {
            $target->latitude = (float) $data['latitude'];
            $target->longitude = (float) $data['longitude'];
        }

        $distance = $this->haversineMeters(
            (float) $data['latitude'],
            (float) $data['longitude'],
            (float) $target->latitude,
            (float) $target->longitude
        );

        $radius = (int) config('canvassing.visit_radius_meters', 500);

        if ($distance > $radius) {
            throw ValidationException::withMessages([
                'location' => [
                    "Check-in ditolak. Jarak {$this->formatDistance($distance)} melebihi radius {$radius} m.",
                ],
            ]);
        }

        $openVisit = Visit::where($field, $target->id)
            ->where('salesperson_id', $user->id)
            ->whereNotNull('checkin_at')
            ->whereNull('checkout_at')
            ->first();

        if ($openVisit) {
            throw ValidationException::withMessages([
                $field => ['Ada kunjungan aktif untuk ini. Lakukan checkout terlebih dahulu.'],
            ]);
        }

        if ($firstCheckin) {
            $target->save();
        }

        // Check-in lewat Customer: ikutkan Lead aktif milik customer itu supaya aplikasi membuka
        // Pilih Aktivitas (kunjungan ulang), bukan Visit Mode.
        $leadId = $field === 'customer_id' ? $this->activeLeadIdFor((int) $target->id) : null;

        $visit = Visit::create([
            $field => $target->id,
            'lead_id' => $field === 'lead_id' ? $target->id : $leadId,
            'salesperson_id' => $user->id,
            'checkin_at' => now(),
            'checkin_latitude' => $data['latitude'],
            'checkin_longitude' => $data['longitude'],
            'checkin_accuracy' => $data['accuracy'] ?? null,
            'checkin_distance' => round($distance, 2),
        ]);


        // Foto bukti check-in (dokumen hal. 22). Di backend masih opsional sampai tes lama
        // diperbarui; aplikasi mewajibkannya lewat tombol Check In yang terkunci tanpa foto.
        if (! empty($data['photo'])) {
            $visit->update([
                'checkin_photo_path' => $data['photo']->store("visits/{$visit->id}", 'public'),
            ]);
        }

        VisitActivity::create([
            'visit_id' => $visit->id,
            'user_id' => $user->id,
            'activity_type' => 'CHECKIN',
            'notes' => 'Check-in successful',
            'meta' => ['distance' => $visit->checkin_distance, 'radius' => $radius],
        ]);

        $this->auditLogService->log($user->id, 'visit.checkin', Visit::class, $visit->id, null, $visit->toArray());

        $previous = Visit::where($field, $target->id)->where('id', '<', $visit->id)->count();
        $visit->load([...self::WITH, 'activities']);
        $visit->setAttribute('previous_visits', $previous);

        return $visit;
    }

    /** Lead aktif milik customer: tahap paling lanjut, lalu yang paling baru diperbarui. */
    private function activeLeadIdFor(int $customerId): ?int
    {
        return Lead::where('customer_id', $customerId)
            ->where(function ($q) {
                $q->whereNull('status_customer')->orWhereIn('status_customer', array_keys(self::LEAD_RANK));
            })
            ->get()
            ->sortByDesc(fn($l) => (self::LEAD_RANK[$l->status_customer] ?? 0) * 10000000000 + ($l->updated_at?->timestamp ?? 0))
            ->first()?->id;
    }

    public function checkOut(Visit $visit, array $data, User $user): Visit
    {
        if ($visit->checkout_at) {
            throw ValidationException::withMessages([
                'visit' => ['Kunjungan sudah di-checkout.'],
            ]);
        }

        $checkoutAt = now();
        $duration = $visit->checkin_at ? (int) round($visit->checkin_at->diffInMinutes($checkoutAt)) : null;

        $visit->update([
            'checkout_at' => $checkoutAt,
            'checkout_latitude' => $data['latitude'] ?? null,
            'checkout_longitude' => $data['longitude'] ?? null,
            'duration_minutes' => $duration,
            'visit_result' => $data['visit_result'] ?? null,
            'notes' => $data['notes'] ?? $visit->notes,
        ]);

        VisitActivity::create([
            'visit_id' => $visit->id,
            'user_id' => $user->id,
            'activity_type' => 'CHECKOUT',
            'notes' => $data['notes'] ?? null,
            'meta' => ['visit_result' => $visit->visit_result],
        ]);

        $this->auditLogService->log($user->id, 'visit.checkout', Visit::class, $visit->id, null, $visit->fresh()->toArray());

        return $visit->fresh([...self::WITH, 'activities']);
    }

    /** Timeline "Activity Canvassing": aktivitas tercatat (check-in/check-out) + dokumen Order/
     *  Pembayaran/Retur milik customer yang sama, dibuat selama rentang kunjungan ini berlangsung
     *  (check-in sampai check-out, atau sampai sekarang kalau masih berjalan). Tidak pakai relasi
     *  visit_id eksplisit -- korelasi lewat customer+waktu, sesuai desain di mockup Figma. */
    public function timeline(Visit $visit): array
    {
        $visit->loadMissing(['activities', 'customer', 'lead']);
        $customerId = $visit->customer_id ?? $visit->lead?->customer_id;

        $items = $visit->activities->map(fn(VisitActivity $a) => $this->mapVisitActivity($a))->all();

        if ($customerId) {
            $start = $visit->checkin_at;
            $end = $visit->checkout_at ?? now();

            foreach (SalesOrder::where('customer_id', $customerId)->where('salesperson_id', $visit->salesperson_id)->whereBetween('created_at', [$start, $end])->with('lines')->get() as $o) {
                $items[] = [
                    'kind' => 'order',
                    'title' => 'Order dibuat',
                    'subtitle' => "{$o->order_number} · Rp " . number_format((float) $o->total, 0, ',', '.') . " · {$o->lines->count()} line item",
                    'at' => $o->created_at,
                ];
            }

            foreach (Payment::where('customer_id', $customerId)->where('salesperson_id', $visit->salesperson_id)->whereBetween('created_at', [$start, $end])->with('invoice')->get() as $p) {
                $items[] = [
                    'kind' => 'payment',
                    'title' => 'Pembayaran dicatat',
                    'subtitle' => trim(($p->invoice->invoice_number ?? '') . ' · Rp ' . number_format((float) $p->amount, 0, ',', '.') . " diterima ({$p->method})"),
                    'at' => $p->created_at,
                ];
            }

            foreach (ReturnRequest::where('customer_id', $customerId)->where('salesperson_id', $visit->salesperson_id)->whereBetween('created_at', [$start, $end])->with('lines.product')->get() as $r) {
                $line = $r->lines->first();
                $items[] = [
                    'kind' => 'return',
                    'title' => 'Retur diajukan',
                    'subtitle' => trim("{$r->return_number}" . ($line ? ' · ' . rtrim(rtrim(number_format((float) $line->qty, 2), '0'), '.') . " {$line->product->description}" : '') . ($r->reason ? " ({$r->reason})" : '')),
                    'at' => $r->created_at,
                ];
            }
        }

        usort($items, fn($a, $b) => strtotime((string) $a['at']) <=> strtotime((string) $b['at']));

        return $items;
    }

    /** Riwayat kunjungan 1 hari: ringkasan check-in/checkout + badge Order/Pembayaran/Retur/Journey per kunjungan. */
    public function dailyList(User $user, string $date): array
    {
        $visits = Visit::with(['customer', 'lead'])
            ->where('salesperson_id', $user->id)
            ->whereDate('checkin_at', $date)
            ->orderBy('checkin_at')
            ->get();

        $rows = $visits->map(function (Visit $v) {
            $start = $v->checkin_at;
            $end = $v->checkout_at ?? now();
            $badges = [];

            $cid = $v->customer_id ?? $v->lead?->customer_id;
            if ($cid) {
                foreach (SalesOrder::where('customer_id', $cid)->where('salesperson_id', $v->salesperson_id)->whereBetween('created_at', [$start, $end])->get() as $o) {
                    $badges[] = ['label' => "Order {$o->order_number}", 'tone' => 'green'];
                }
                foreach (Payment::where('customer_id', $cid)->where('salesperson_id', $v->salesperson_id)->whereBetween('created_at', [$start, $end])->get() as $p) {
                    $badges[] = ['label' => "Bayar Rp " . number_format((float) $p->amount, 0, ',', '.'), 'tone' => 'green'];
                }
                foreach (ReturnRequest::where('customer_id', $cid)->where('salesperson_id', $v->salesperson_id)->whereBetween('created_at', [$start, $end])->get() as $r) {
                    $badges[] = ['label' => "Retur {$r->return_number}", 'tone' => 'green'];
                }
            }

            if ($v->lead_id) {
                foreach (LeadActivity::where('lead_id', $v->lead_id)->where('activity_type', 'STAGE_CHANGE')->whereBetween('created_at', [$start, $end])->get() as $a) {
                    $badges[] = ['label' => $a->notes ?: 'Journey diperbarui', 'tone' => 'amber']; // Dugaan: teks dari LeadActivity.notes apa adanya, bukan reka ulang mockup
                }
            }

            return [
                'visit_id' => $v->id,
                'customer_name' => $v->customer->name ?? $v->lead->business_name ?? 'Customer',
                'checkin_at' => $v->checkin_at,
                'checkout_at' => $v->checkout_at,
                'duration_minutes' => $v->duration_minutes,
                'is_open' => is_null($v->checkout_at),
                'badges' => $badges,
            ];
        })->values();

        return [
            'date' => $date,
            'total' => $rows->count(),
            'ongoing' => $rows->where('is_open', true)->count(),
            'done' => $rows->where('is_open', false)->count(),
            'visits' => $rows->all(),
        ];
    }

    private function mapVisitActivity(VisitActivity $a): array
    {
        return match ($a->activity_type) {
            'CHECKIN' => [
                'kind' => 'checkin',
                'title' => 'Check-in',
                'subtitle' => isset($a->meta['distance']) ? round($a->meta['distance']) . ' m dari lokasi terdaftar (GPS tervalidasi)' : null,
                'at' => $a->created_at,
            ],
            'CHECKOUT' => [
                'kind' => 'checkout',
                'title' => 'Check-out',
                'subtitle' => $a->meta['visit_result'] ?? null,
                'at' => $a->created_at,
            ],
            default => [
                'kind' => 'task',
                'title' => $a->activity_type,
                'subtitle' => $a->notes,
                'at' => $a->created_at,
            ],
        };
    }

    public function haversineMeters(float $lat1, float $lon1, float $lat2, float $lon2): float
    {
        $earthRadius = 6371000;
        $dLat = deg2rad($lat2 - $lat1);
        $dLon = deg2rad($lon2 - $lon1);
        $a = sin($dLat / 2) ** 2
            + cos(deg2rad($lat1)) * cos(deg2rad($lat2)) * sin($dLon / 2) ** 2;
        $c = 2 * atan2(sqrt($a), sqrt(1 - $a));

        return $earthRadius * $c;
    }

    protected function formatDistance(float $meters): string
    {
        return number_format($meters, 0, ',', '.') . ' m';
    }
}
