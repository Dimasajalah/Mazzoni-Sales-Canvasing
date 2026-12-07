<?php
// backend/app/Services/AR/ArInvoiceDetailFetcher.php

namespace App\Services\AR;

use App\Services\Epicor\EpicorClient;

/**
 * Mengambil satu invoice AR lengkap (header dan baris) dari Epicor lewat Erp.BO.ARInvoiceSvc/GetByID.
 * Hanya membaca. Galat jaringan atau Epicor dilempar ke pemanggil.
 */
class ArInvoiceDetailFetcher
{
    public function __construct(private EpicorClient $client)
    {
    }

    /** @return array<string, mixed>|null  isi returnObj, atau null bila invoice tidak ditemukan */
    public function fetch(int $invoiceNum): ?array
    {
        $res = $this->client->callService('Erp.BO.ARInvoiceSvc', 'GetByID', ['invoiceNum' => $invoiceNum]);
        $data = $res['returnObj'] ?? $res;

        return isset($data['InvcHead'][0]) ? $data : null;
    }
}