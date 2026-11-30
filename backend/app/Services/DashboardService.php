<?php
//backend/app/Services/DashboardService.php
namespace App\Services;

use App\Helpers\Aging;
use App\Models\Customer;
use App\Models\Expense;
use App\Models\Lead;
use App\Models\Promotion;
use App\Models\ReturnRequest;
use App\Models\SalesOrder;
use App\Models\User;
use App\Models\Visit;
use App\Providers\Data\Contracts\ARDataProviderInterface;
use App\Models\Quote;
use Carbon\Carbon;

class DashboardService
{
    public function __construct(
        private readonly ARDataProviderInterface $arProvider,
        private readonly LeadTaskService $leadTaskService,
    ) {}

    public function summary(User $user): array
    {
        // Piutang hanya milik customer sales ini (supervisor dan admin melihat semuanya)
        $agingInvoices = Aging::visibleTo($this->arProvider->agingInvoices(), $user);
        $aging = Aging::summarize($agingInvoices);
        $topAging = $agingInvoices->take(10)->values();

        // Top 10 Outstanding: total saldo terbuka per customer + invoice tertuanya
        $topOutstanding = $agingInvoices
            ->groupBy('customer_id')
            ->map(function ($rows) {
                $first = $rows->first();

                return [
                    'id' => $first->customer_id,
                    'name' => $first->customer?->name,
                    'customer_code' => $first->customer?->customer_code,
                    'balance' => $rows->sum(fn($i) => (float) $i->balance),
                    'days_overdue' => (int) $rows->max('days_overdue'),
                    'invoice_count' => $rows->count(),
                ];
            })
            ->sortByDesc('balance')
            ->take(10)
            ->values();

        // Pipeline 7 langkah (Prospek, Lead, Brand Awareness, Sampling, Quote, Win, Lose)
        $pipeline = $this->leadTaskService->pipelineCounts($user);

        $today = Carbon::today();

        $activeVisit = Visit::with(['customer:id,name', 'lead:id,business_name'])
            ->whereNull('checkout_at')
            ->when($user->role === 'sales', fn($q) => $q->where('salesperson_id', $user->id))
            ->latest('checkin_at')
            ->first();

        return [
            'active_visit' => $activeVisit ? [
                'id' => $activeVisit->id,
                'customer_name' => $activeVisit->customer?->name ?? $activeVisit->lead?->business_name,
                'checkin_at' => $activeVisit->checkin_at?->toIso8601String(),
            ] : null,
            'user' => [
                'id' => $user->id,
                'name' => $user->name,
                'role' => $user->role,
                'territory' => $user->territory,
                'salesperson_code' => $user->salesperson_code,
            ],
            'stats' => [
                'customers' => Customer::when($user->role === 'sales', fn($q) => $q->where('salesperson_id', $user->id))->count(),
                'leads' => Lead::when($user->role === 'sales', fn($q) => $q->where('salesperson_id', $user->id))->count(),
                'orders' => SalesOrder::when($user->role === 'sales', fn($q) => $q->where('salesperson_id', $user->id))->count(),
                'visits_today' => Visit::whereDate('checkin_at', $today)
                    ->when($user->role === 'sales', fn($q) => $q->where('salesperson_id', $user->id))
                    ->count(),
                'open_expenses' => Expense::whereIn('status', ['SUBMITTED', 'APPROVED'])
                    ->when($user->role === 'sales', fn($q) => $q->where('salesperson_id', $user->id))
                    ->count(),
                'open_returns' => ReturnRequest::whereIn('status', ['SUBMITTED', 'VERIFIED', 'APPROVED'])
                    ->when($user->role === 'sales', fn($q) => $q->where('salesperson_id', $user->id))
                    ->count(),
            ],
            'ar' => $aging,
            'top_aging' => $topAging->map(fn($i) => Aging::payload($i))->values(),
            'top_outstanding' => $topOutstanding,
            'pipeline' => $pipeline,
            'activities' => $this->leadTaskService->summary($user),
            'active_promos' => Promotion::where('active', true)
                ->where(function ($q) use ($today) {
                    $q->whereNull('end_date')->orWhere('end_date', '>=', $today);
                })
                ->orderBy('end_date')
                ->limit(5)
                ->get(),
            'menu_badges' => [
                // Canvassing: jumlah lead yang masih di tahap Prospek/Lead (prospek belum ditindaklanjuti)
                'canvassing' => Lead::whereIn('status_customer', ['LEAD', 'PROSPEK'])
                    ->when($user->role === 'sales', fn($q) => $q->where('salesperson_id', $user->id))
                    ->count() ?: null,
                // Dugaan: jumlah quotation berstatus draft/belum final — sesuaikan nama model/kolom status kalau beda
                'quotation' => Quote::where('status', Quote::DRAFT)
                    ->when($user->role === 'sales', fn($q) => $q->where('salesperson_id', $user->id))
                    ->count() ?: null,
                'returns' => ReturnRequest::whereIn('status', ['SUBMITTED', 'VERIFIED', 'APPROVED'])
                    ->when($user->role === 'sales', fn($q) => $q->where('salesperson_id', $user->id))
                    ->count() ?: null,
                // Tracking: order yang masih berjalan dalam alur pengiriman (belum sampai status final).
                // Semua nilai di sini Terbukti ada di kolom SalesOrder.status (dicek langsung ke DB).
                'orders' => SalesOrder::whereIn('status', ['CONFIRMED', 'PICKING', 'SHIPPED', 'DELIVERED'])
                    ->when($user->role === 'sales', fn($q) => $q->where('salesperson_id', $user->id))
                    ->count() ?: null,
                'customers' => Customer::when($user->role === 'sales', fn($q) => $q->where('salesperson_id', $user->id))->count() ?: null,
                'promos' => Promotion::where('active', true)
                    ->where(function ($q) use ($today) {
                        $q->whereNull('end_date')->orWhere('end_date', '>=', $today);
                    })->count() ?: null,
            ],
            'unread_notifications' => $user->notifications()->whereNull('read_at')->count(),
            // Delegasi yang menunggu: masuk (untuk Sales Order) dan keluar (untuk Dealmaker)
            'delegations' => [
                'incoming_pending' => \App\Models\LeadDelegation::where('to_user_id', $user->id)->where('status', 'PENDING')->count(),
                'outgoing_pending' => \App\Models\LeadDelegation::where('from_user_id', $user->id)->where('status', 'PENDING')->count(),
            ],
        ];
    }
}
