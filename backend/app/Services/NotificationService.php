<?php
//backend/app/Services/NotificationService.php
namespace App\Services;

use App\Models\Notification;
use App\Models\User;

/** Feed notifikasi umum di Home: Cash Advance, Sales Order, Quotation, Pembayaran, Invoice digabung satu list. */
class NotificationService
{
    public function list(User $user): array
    {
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
}