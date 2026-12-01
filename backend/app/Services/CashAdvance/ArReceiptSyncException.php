<?php
// backend/app/Services/CashAdvance/ArReceiptSyncException.php
namespace App\Services\CashAdvance;

/** Gagal di tengah rantai kirim Cash Receipt AR; membawa desk/ref dokumen (kalau sudah terbentuk) supaya retry bisa melanjutkan, bukan membuat dokumen baru. */
class ArReceiptSyncException extends \RuntimeException
{
    public function __construct(
        string $message,
        public readonly ?string $deskId = null,
        public readonly ?int $refNum = null,
        ?\Throwable $previous = null,
    ) {
        parent::__construct($message, 0, $previous);
    }
}