<?php

namespace App\Helpers;

use App\Models\Invoice;
use App\Models\User;
use Illuminate\Support\Collection;

/** Pembantu aging AR: pembatas per sales, ringkasan bucket, dan bentuk keluaran yang ringkas. */
class Aging
{
    public const BUCKETS = ['CURRENT', '1-30', '31-60', '60+'];

    /**
     * Invoice milik customer yang dipegang sales itu (Customer.salesperson_id).
     * Peran selain sales (supervisor, admin) melihat semuanya, sama seperti statistik di DashboardService.
     */
    public static function visibleTo(Collection $invoices, User $user): Collection
    {
        if ($user->role !== 'sales') {
            return $invoices;
        }

        return $invoices
            ->filter(fn(Invoice $invoice) => (int) $invoice->customer?->salesperson_id === (int) $user->id)
            ->values();
    }

    public static function canAccess(?Invoice $invoice, User $user): bool
    {
        if (! $invoice) {
            return false;
        }
        if ($user->role !== 'sales') {
            return true;
        }

        $invoice->loadMissing('customer');

        return (int) $invoice->customer?->salesperson_id === (int) $user->id;
    }

    /**
     * Ringkasan bucket dari invoice terbuka. Dijumlah dalam sen supaya tidak ada selisih desimal.
     *
     * @return array<string, float|int>
     */
    public static function summarize(Collection $invoices): array
    {
        $cents = ['CURRENT' => 0, '1-30' => 0, '31-60' => 0, '60+' => 0];
        $total = 0;
        $overdue = 0;
        $customers = [];

        foreach ($invoices as $invoice) {
            $bucket = $invoice->aging_bucket ?? $invoice->agingBucket();
            if (! array_key_exists($bucket, $cents)) {
                $bucket = 'CURRENT';
            }

            $value = (int) round(((float) $invoice->balance) * 100);
            $cents[$bucket] += $value;
            $total += $value;

            if ((int) ($invoice->days_overdue ?? $invoice->daysOverdue()) > 0) {
                $overdue++;
            }
            if ($value > 0) {
                $customers[$invoice->customer_id] = true;
            }
        }

        // Selalu float: di PHP, 10000 / 100 menghasilkan integer, bukan 100.0.
        $rupiah = fn(int $sen): float => $sen / 100;

        return [
            'CURRENT' => $rupiah($cents['CURRENT']),
            '1-30' => $rupiah($cents['1-30']),
            '31-60' => $rupiah($cents['31-60']),
            '60+' => $rupiah($cents['60+']),
            'total' => $rupiah($total),
            'overdue_count' => $overdue,
            'customers_with_ar' => count($customers),
        ];
    }

    /**
     * Keluaran ringkas satu invoice untuk laporan piutang: hanya yang dibutuhkan layar.
     * Data customer dibatasi ke id, kode, dan nama (tanpa NPWP, batas kredit, alamat, koordinat, atau catatan).
     *
     * @return array<string, mixed>
     */
    public static function payload(Invoice $invoice): array
    {
        return [
            'id' => $invoice->id,
            'invoice_number' => $invoice->invoice_number,
            'customer_id' => $invoice->customer_id,
            'invoice_date' => $invoice->invoice_date?->toDateString(),
            'due_date' => $invoice->due_date?->toDateString(),
            'invoice_amount' => $invoice->invoice_amount,
            'paid_amount' => $invoice->paid_amount,
            'balance' => $invoice->balance,
            'status' => $invoice->status,
            'epicor_invoice_num' => $invoice->epicor_invoice_num,
            'legal_number' => $invoice->legal_number,
            'invoice_type' => $invoice->invoice_type,
            'sales_order' => $invoice->sales_order,
            'terms' => $invoice->terms,
            'currency' => $invoice->currency,
            'subtotal' => $invoice->subtotal,
            'adv_billed' => $invoice->adv_billed,
            'tax_amount' => $invoice->tax_amount,
            'prepaid_deposits' => $invoice->prepaid_deposits,
            'rounding' => $invoice->rounding,
            'cash_deposits' => $invoice->cash_deposits,
            'deposit_balance' => $invoice->deposit_balance,
            'bill_to_code' => $invoice->bill_to_code,
            'bill_to_address' => $invoice->bill_to_address,
            'case_no' => $invoice->case_no,
            'case_status' => $invoice->case_status,
            'case_title' => $invoice->case_title,
            'case_opened_at' => optional($invoice->case_opened_at)->toDateString() ?? $invoice->case_opened_at,
            'line_count' => $invoice->invoiceLines->count(),
            'lines' => $invoice->invoiceLines->map(fn($l) => [
                'id' => $l->id,
                'line_no' => $l->line_no,
                'part_num' => $l->part_num,
                'description' => $l->description,
                'quantity' => (float) $l->quantity,
                'uom' => $l->uom,
                'unit_price' => (float) $l->unit_price,
                'amount' => (float) $l->amount,
                'so_ref' => $l->so_ref,
                'packing_slip' => $l->packing_slip,
                'group_name' => $l->group_name,
                'discount_pct' => (float) $l->discount_pct,
                'discount_amount' => (float) $l->discount_amount,
                'tax_amount' => (float) $l->tax_amount,
            ])->values(),
            'due_date' => $invoice->due_date,
            'case_count' => (int) ($invoice->case_count ?? 0),
            'days_overdue' => (int) ($invoice->days_overdue ?? $invoice->daysOverdue()),
            'aging_bucket' => $invoice->aging_bucket ?? $invoice->agingBucket(),
            'customer' => $invoice->customer ? [
                'id' => $invoice->customer->id,
                'customer_code' => $invoice->customer->customer_code,
                'name' => $invoice->customer->name,
            ] : null,
        ];
    }
}
