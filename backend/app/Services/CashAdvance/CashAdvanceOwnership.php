<?php
//backend/app/Services/CashAdvance/CashAdvanceOwnership.php
namespace App\Services\CashAdvance;

use App\Models\Payment;
use App\Models\User;
use Illuminate\Support\Facades\DB;

/**
 * Desk Cash Advance dipakai bersama banyak akun sales, sedangkan Epicor tidak menyimpan siapa pembuat
 * dokumen (CreatedBy selalu service account). Kelas ini menentukan dokumen mana milik siapa:
 *  - Cash Receipt dari pembayaran AR: payments.salesperson_id + epicor_cash_desk_id + epicor_reference_num.
 *  - Cash Issue dari aplikasi: tabel cash_advance_documents (diisi saat dokumen disimpan).
 *  - Dokumen tanpa pemilik (data lama / dibuat langsung di Epicor) hanya tampil ke pemilik desk
 *    (config cash_advance.desk_owners, mis. COL01 => jbr-yus1).
 */
class CashAdvanceOwnership
{
    /** @param  array<int,array<string,mixed>>  $rows baris BMT_PettyCash_Docs */
    public function filter(array $rows, string $salesId, string $deskId): array
    {
        $own = $this->ownedRefs($salesId, $deskId);
        $unclaimed = $this->isDeskOwner($salesId, $deskId) ? array_flip($this->claimedRefs($deskId)) : null;

        return array_values(array_filter($rows, function ($r) use ($own, $unclaimed) {
            $ref = (int) ($r['PCashDoc_ReferenceNum'] ?? 0);

            return isset($own[$ref]) || ($unclaimed !== null && ! isset($unclaimed[$ref]));
        }));
    }

    public function isDeskOwner(string $salesId, string $deskId): bool
    {
        $owner = (string) (config('cash_advance.desk_owners')[$deskId] ?? '');

        return $owner !== '' && strcasecmp($owner, $salesId) === 0;
    }

    public function record(string $deskId, int $referenceNum, string $salesId): void
    {
        $userId = User::where('username', $salesId)->value('id');
        if (! $userId) {
            return;
        }

        DB::table('cash_advance_documents')->updateOrInsert(
            ['cash_desk_id' => $deskId, 'reference_num' => $referenceNum],
            ['user_id' => $userId, 'updated_at' => now(), 'created_at' => now()],
        );
    }

    /** @return array<int,true> ReferenceNum milik sales ini di desk tersebut */
    private function ownedRefs(string $salesId, string $deskId): array
    {
        $userId = User::where('username', $salesId)->value('id');
        if (! $userId) {
            return [];
        }

        $issues = DB::table('cash_advance_documents')->where('cash_desk_id', $deskId)->where('user_id', $userId)->pluck('reference_num');
        $receipts = Payment::where('salesperson_id', $userId)->where('epicor_cash_desk_id', $deskId)->whereNotNull('epicor_reference_num')->pluck('epicor_reference_num');

        return array_fill_keys($issues->merge($receipts)->map(fn ($v) => (int) $v)->all(), true);
    }

    /** @return int[] ReferenceNum yang sudah punya pemilik (siapa pun) di desk tersebut */
    private function claimedRefs(string $deskId): array
    {
        $issues = DB::table('cash_advance_documents')->where('cash_desk_id', $deskId)->pluck('reference_num');
        $receipts = Payment::where('epicor_cash_desk_id', $deskId)->whereNotNull('epicor_reference_num')->pluck('epicor_reference_num');

        return $issues->merge($receipts)->map(fn ($v) => (int) $v)->all();
    }
}