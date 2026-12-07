<?php
// backend/app/Jobs/SyncPaymentToEpicor.php
namespace App\Jobs;

use App\Models\Payment;
use App\Services\CashAdvance\ArReceiptSyncException;
use App\Services\CashAdvance\CashDeskNotConfiguredException;
use App\Services\CashAdvance\EpicorArReceiptWriter;
use App\Services\CashAdvance\EpicorPettyCashIssueWriter;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

/**
 * Kirim satu pembayaran AR ke Epicor sebagai Cash Receipt. Status di kolom payments.epicor_sync_status:
 * null = tidak ikut sinkron | pending | syncing | synced | failed (dicoba ulang) | skipped (data kurang, tidak dicoba ulang otomatis).
 */
class SyncPaymentToEpicor
{
    use Dispatchable;

    public function __construct(public int $paymentId) {}

    /** Dipanggil dari PaymentService: tandai pending lalu kirim SETELAH respons ke app terkirim. */
    public static function queue(Payment $payment): void
    {
        if (! config('cash_advance.ar_receipt.enabled')) {
            return;
        }

        Payment::whereKey($payment->id)->update(['epicor_sync_status' => 'pending']);
        static::dispatchAfterResponse($payment->id);
    }

    public function handle(EpicorArReceiptWriter $writer, ?EpicorPettyCashIssueWriter $issueWriter = null): void
    {
        $issueWriter ??= app(EpicorPettyCashIssueWriter::class);

        // Klaim atomik supaya dua proses tidak mengirim pembayaran yang sama.
        $claimed = Payment::whereKey($this->paymentId)
            ->whereIn('epicor_sync_status', ['pending', 'failed'])
            ->update(['epicor_sync_status' => 'syncing', 'epicor_attempts' => DB::raw('epicor_attempts + 1')]);
        if (! $claimed) {
            return;
        }

        $payment = Payment::with(['invoice', 'customer', 'salesperson'])->find($this->paymentId);
        if (! $payment) {
            return;
        }

        $user = $payment->salesperson;
        $salesId = $user?->username ?: $user?->email;
        $invoiceNum = $this->invoiceNum($payment->invoice);
        $custId = $this->custId($payment->customer);

        if (! $salesId || ! $invoiceNum || ! $custId) {
            $missing = array_filter([
                ! $salesId ? 'sales' : null,
                ! $invoiceNum ? 'nomor invoice Epicor' : null,
                ! $custId ? 'Customer ID Epicor' : null,
            ]);
            $this->mark($payment, 'skipped', 'Data belum lengkap: ' . implode(', ', $missing));

            return;
        }

        $comment = mb_substr('Mazzoni AR payment #' . $payment->id . ($payment->reference ? ' | ' . $payment->reference : ''), 0, 200);

        try {
            $res = $writer->send(
                (string) $salesId,
                $custId,
                $invoiceNum,
                (float) $payment->amount,
                $comment,
                $payment->epicor_cash_desk_id,
                $payment->epicor_reference_num ? (int) $payment->epicor_reference_num : null,
            );

            Payment::whereKey($payment->id)->update([
                'epicor_sync_status' => 'synced',
                'epicor_cash_desk_id' => $res['desk_id'],
                'epicor_reference_num' => $res['reference_num'],
                'epicor_group_id' => $res['group_id'],
                'epicor_head_num' => $res['head_num'],
                'epicor_synced_at' => now(),
                'epicor_error' => null,
                'reference' => $res['cash_document'],
            ]);

            if ($payment->proof_path) {
                $proofPath = $this->shrinkProof($payment->proof_path);
                try {
                    $issueWriter->attach($res['desk_id'] . '-' . $res['reference_num'], [[
                        'path' => $proofPath,
                        'original_name' => basename($proofPath),
                    ]]);
                } catch (\Throwable $e) {
                    Log::warning('Unggah foto bukti pembayaran AR ke Epicor gagal', ['payment_id' => $payment->id, 'error' => $e->getMessage()]);
                    Payment::whereKey($payment->id)->update(['epicor_error' => mb_substr('Foto bukti gagal diunggah: ' . $e->getMessage(), 0, 1000)]);
                } finally {
                    if ($proofPath !== $payment->proof_path) {
                        @unlink(storage_path('app/public/' . $proofPath));
                    }
                }
            }
        } catch (CashDeskNotConfiguredException) {
            $this->mark($payment, 'skipped', 'Sales belum dipetakan ke Cash Desk.');
        } catch (ArReceiptSyncException $e) {
            Log::warning('Sinkron pembayaran AR ke Epicor gagal', ['payment_id' => $payment->id, 'error' => $e->getMessage()]);
            $extra = ['epicor_cash_desk_id' => $e->deskId, 'epicor_reference_num' => $e->refNum];
            $this->mark($payment, 'failed', $e->getMessage(), array_filter($extra, fn($v) => $v !== null));
        } catch (\Throwable $e) {
            Log::warning('Sinkron pembayaran AR ke Epicor gagal', ['payment_id' => $payment->id, 'error' => $e->getMessage()]);
            $this->mark($payment, 'failed', $e->getMessage());
        }
    }

    /** Kecilkan foto bukti bila mendekati batas 5 MB fungsi Attachment Epicor. Mengembalikan path relatif; path asli bila tidak perlu atau gagal. */
    private function shrinkProof(string $relPath): string
    {
        $full = storage_path('app/public/' . $relPath);
        if (! is_file($full) || filesize($full) <= 4 * 1024 * 1024) {
            return $relPath;
        }

        @ini_set('memory_limit', '512M');
        $img = @imagecreatefromstring((string) file_get_contents($full));
        if (! $img) {
            return $relPath;
        }

        $orientation = function_exists('exif_read_data') ? (@exif_read_data($full)['Orientation'] ?? 1) : 1;
        $angle = [3 => 180, 6 => -90, 8 => 90][$orientation] ?? 0;
        if ($angle !== 0) {
            $rotated = imagerotate($img, $angle, 0);
            if ($rotated) {
                imagedestroy($img);
                $img = $rotated;
            }
        }

        $w = imagesx($img);
        $h = imagesy($img);
        if (max($w, $h) > 2000) {
            $scale = 2000 / max($w, $h);
            $small = imagescale($img, (int) round($w * $scale), (int) round($h * $scale));
            if ($small) {
                imagedestroy($img);
                $img = $small;
            }
        }

        $newRel = 'payments/epicor-' . pathinfo($relPath, PATHINFO_FILENAME) . '.jpg';
        $ok = imagejpeg($img, storage_path('app/public/' . $newRel), 80);
        imagedestroy($img);

        return $ok ? $newRel : $relPath;
    }

    private function mark(Payment $payment, string $status, string $error, array $extra = []): void
    {
        Payment::whereKey($payment->id)->update(array_merge($extra, [
            'epicor_sync_status' => $status,
            'epicor_error' => mb_substr($error, 0, 1000),
        ]));
    }

    private function invoiceNum($invoice): ?int
    {
        if (! $invoice) {
            return null;
        }
        foreach ([$invoice->epicor_invoice_num, $invoice->legal_number] as $v) {
            if ($v !== null && $v !== '' && ctype_digit((string) $v) && (int) $v > 0) {
                return (int) $v;
            }
        }

        return null;
    }

    private function custId($customer): ?string
    {
        if (! $customer) {
            return null;
        }
        $attrs = $customer->getAttributes();
        foreach ((array) config('cash_advance.ar_receipt.customer_id_columns', []) as $col) {
            if (! empty($attrs[$col])) {
                return trim((string) $attrs[$col]);
            }
        }

        return null;
    }
}
