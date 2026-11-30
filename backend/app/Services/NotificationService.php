<?php
//backend/app/Services/NotificationService.php
namespace App\Services;

use App\Models\Notification;
use App\Models\User;
use Illuminate\Support\Facades\DB;

/** Feed notifikasi umum di Home: Cash Advance, Sales Order, Quotation, Pembayaran, Invoice digabung satu list. */
class NotificationService
{
    public function list(User $user): array
    {
        $this->seedIfEmpty($user);

        $items = Notification::where('user_id', $user->id)
            ->orderByDesc('created_at')
            ->get()
            ->map(fn (Notification $n) => [
                'id' => $n->id,
                'title' => $n->title,
                'body' => $n->body,
                'type' => $n->type,
                'data' => $n->data,
                'created_at' => $n->created_at?->toISOString(),
                'read_at' => $n->read_at?->toISOString(),
            ])->all();

        return [
            'items' => $items,
            'unread' => Notification::where('user_id', $user->id)->whereNull('read_at')->count(),
        ];
    }

    public function markRead(User $user, int $id): void
    {
        Notification::where('user_id', $user->id)->where('id', $id)->whereNull('read_at')->update(['read_at' => now()]);
    }

    public function markAllRead(User $user): void
    {
        Notification::where('user_id', $user->id)->whereNull('read_at')->update(['read_at' => now()]);
    }

    /** Data contoh (staging) meniru susunan Figma: Cash Advance, Sales Order, Quotation, Pembayaran x2, Invoice, Sales Order. */
    /** Data contoh (staging) sesuai template Figma, kecuali "cash_advance" yang sekarang dari data asli (CashAdvanceSyncService). */
    private function seedIfEmpty(User $user): void
    {
        if (Notification::where('user_id', $user->id)->exists()) {
            return;
        }

        $routes = [
            'part' => '/products',
            'quotation' => '/quotes',
            'invoice' => '/ar',
        ];

        $defs = [
            ['title' => 'Part GMV1123 Created', 'body' => 'Part GMV1123', 'type' => 'part', 'minutes_ago' => 25],
            ['title' => 'Quotation Di-download', 'body' => 'QUO-10018 · RM Sari Bahari', 'type' => 'quotation', 'yesterday_at' => '16:40'],
            ['title' => 'Case Baru di Invoice', 'body' => 'INV-2026-00231 · PT Sinar Terang', 'type' => 'invoice', 'days_ago' => 4],
        ];

        $rows = [];
        foreach ($defs as $r) {
            $createdAt = match (true) {
                isset($r['minutes_ago']) => now()->subMinutes($r['minutes_ago']),
                isset($r['yesterday_at']) => now()->subDay()->setTimeFromTimeString($r['yesterday_at']),
                default => now()->subDays($r['days_ago']),
            };

            $rows[] = [
                'user_id' => $user->id,
                'title' => $r['title'],
                'body' => $r['body'],
                'type' => $r['type'],
                'data' => json_encode(['route' => $routes[$r['type']] ?? null]),
                'read_at' => null,
                'created_at' => $createdAt,
                'updated_at' => $createdAt,
            ];
        }

        DB::table('app_notifications')->insert($rows);
    }
}