<?php
// backend/app/Services/Epicor/EpicorCustomerService.php

namespace App\Services\Epicor;

use App\Models\Customer;

/** Membuat Customer di Epicor (Erp.BO.CustomerSvc) dari Customer lokal. Tidak mengubah tabel lokal. */
class EpicorCustomerService
{
    private const CUST_ID_MAX = 10;
    private const ADDR_MAX = 50;

    public function __construct(
        private readonly EpicorClient $client,
        private readonly EpicorCustomerGroupService $groups,
    ) {}

    /** @return array<string, mixed> kolom Customer yang akan dikirim ke Epicor */
    public function payload(Customer $customer): array
    {
        $code = trim((string) $customer->customer_code);
        if ($code === '' || mb_strlen($code) > self::CUST_ID_MAX) {
            throw new \RuntimeException("Kode customer '{$code}' kosong atau lebih dari " . self::CUST_ID_MAX . ' karakter, tidak bisa jadi CustID Epicor.');
        }

        $up = fn($v) => mb_strtoupper(trim((string) $v));
        [$a1, $a2, $a3] = $this->splitAddress($customer);

        $row = array_filter([
            'CustID' => $code,
            'Name' => mb_substr($up($customer->name), 0, 50),
            'Address1' => $a1,
            'Address2' => $a2,
            'Address3' => $a3,
            'City' => $up($customer->city),
            'State' => $up($customer->province),
            'Zip' => trim((string) $customer->postal_code),
            'Country' => trim((string) ($customer->country ?: 'Indonesia')),
            'PhoneNum' => trim((string) $customer->phone),
            'EMailAddress' => trim((string) $customer->email),
            'SalesRepCode' => $this->repCode($customer),
            'GroupCode' => $this->groupCode($customer),
            'NIKNum_c' => trim((string) $customer->nik_pic),
            // NPWP = field "Tax ID" di kartu Indonesia Customer Entry (Terbukti: kolom Customer.ResaleID).
            'ResaleID' => trim((string) $customer->npwp),
            // NITKU = field di kartu Indonesia Customer Entry (kolom Csfid_Customer_NITKU, belum terbukti diterima API).
            'Csfid_Customer_NITKU' => trim((string) $customer->nitku),
        ], fn($v) => $v !== null && $v !== '');

        return $row + (array) config('epicor_customer.defaults', []);
    }

    public function findByCustId(string $custId): ?array
    {
        $safe = str_replace("'", "''", $custId);
        $r = $this->client->callService('Erp.BO.CustomerSvc', 'GetList', ['whereClause' => "CustID = '{$safe}'", 'pageSize' => 1, 'absolutePage' => 1]);
        $row = $r['returnObj']['CustomerList'][0] ?? null;

        return is_array($row) ? $row : null;
    }

    /** @return array{custNum:int, created:bool} */
    public function create(Customer $customer, ?array $only = null): array
    {
        $row = $this->payload($customer);
        if ($only) {
            $row = array_intersect_key($row, array_flip(array_merge(['CustID'], $only)));
        }

        $existing = $this->findByCustId($row['CustID']);
        if ($existing !== null) {
            return ['custNum' => (int) $existing['CustNum'], 'created' => false];
        }

        // Jalur entitas OData (POST .../CustomerSvc/Customers). Terbukti berhasil 4 Des 2026;
        // method GetNewCustomer + Update selalu 500 dari API.
        $body = ['Company' => (string) config('services.epicor.company')] + $row + ['CustomerType' => (string) config('epicor_customer.customer_type', 'PRO')];
        try {
            $res = $this->client->callService('Erp.BO.CustomerSvc', 'Customers', $body);
        } catch (\Throwable $e) {
            // NIK (UD), NPWP (ResaleID), dan NITKU tidak boleh menggagalkan pembuatan customer: bila ditolak,
            // customer dikirim ulang tanpa ketiganya dan kegagalannya dicatat.
            $optional = array_values(array_filter(['NIKNum_c', 'ResaleID', 'Csfid_Customer_NITKU'], fn ($k) => array_key_exists($k, $body)));
            if ($optional === []) {
                throw $e;
            }
            \Illuminate\Support\Facades\Log::warning('Customer Epicor: NIK/NPWP/NITKU ditolak, dikirim ulang tanpa ketiganya', ['custId' => $row['CustID'], 'fields' => $optional, 'error' => $e->getMessage()]);
            foreach ($optional as $k) {
                unset($body[$k]);
            }
            $res = $this->client->callService('Erp.BO.CustomerSvc', 'Customers', $body);
        }

        $num = (int) ($res['CustNum'] ?? 0);
        if ($num === 0) {
            $num = (int) ($this->findByCustId($row['CustID'])['CustNum'] ?? 0);
        }
        if ($num === 0) {
            throw new \RuntimeException('Customer tidak ditemukan di Epicor setelah dibuat.');
        }

        return ['custNum' => $num, 'created' => true];
    }

    /** Baris Customer lengkap dari Epicor (Erp.BO.CustomerSvc/GetByID), null bila tidak ada. */
    public function fetch(int $custNum): ?array
    {
        return $this->client->getCustomerByID($custNum);
    }

    /** @return array{0:string,1:string,2:string} Address1 jalan, Address2 kelurahan, Address3 kecamatan, seperti yang dikirim ke Epicor */
    public function addressParts(Customer $customer): array
    {
        return $this->splitAddress($customer);
    }

    /** Konteks sesi seperti yang dikirim UI Epicor (Dugaan: nama header CallSettings). */
    private function sessionHeaders(): array
    {
        $plant = (string) config('epicor_customer.plant', '');
        if ($plant === '') {
            return [];
        }

        return ['CallSettings: ' . json_encode([
            'Company' => (string) config('services.epicor.company'),
            'Plant' => $plant,
            'Language' => 'en-US',
            'Culture' => 'en-US',
        ])];
    }

    /** @return array{0:string,1:string,2:string} Address1 jalan, Address2 kelurahan, Address3 kecamatan */
    private function splitAddress(Customer $customer): array
    {
        $parts = [];
        foreach (explode(',', mb_strtoupper(trim((string) $customer->address))) as $p) {
            // buang kode plus Google Maps di awal, mis. "6VXP+C3P"
            $p = trim((string) preg_replace('/^[A-Z0-9]{2,8}\+[A-Z0-9]{2,3}\b[\s,]*/u', '', trim($p)));
            if ($p !== '') {
                $parts[] = $p;
            }
        }

        $kel = mb_strtoupper(trim((string) ($customer->kelurahan ?? '')));
        $kec = mb_strtoupper(trim((string) ($customer->kecamatan ?? '')));

        // Format Google: ..., jalan/dusun, kelurahan, KEC. xxx, kabupaten, provinsi kodepos, negara
        $at = null;
        foreach ($parts as $i => $p) {
            if (preg_match('/^(KEC\.?|KECAMATAN)\s+/u', $p)) {
                $at = $i;
                break;
            }
        }
        if ($at !== null) {
            $kecParsed = trim((string) preg_replace('/^(KEC\.?|KECAMATAN)\s+/u', '', $parts[$at]));
            $kelParsed = $at >= 1 ? $parts[$at - 1] : '';
            $kec = $kec !== '' ? $kec : $kecParsed;
            $kel = $kel !== '' ? $kel : $kelParsed;
            $parts = array_slice($parts, 0, max($at - 1, 0));
        }

        $max = self::ADDR_MAX;

        return [
            mb_substr(implode(', ', $parts), 0, $max),
            mb_substr($kel, 0, $max),
            mb_substr($kec, 0, $max),
        ];
    }

    private function repCode(Customer $customer): ?string
    {
        $name = $customer->salesperson?->name ?? $customer->salesperson_name;

        return $name ? app(EpicorSalesRepService::class)->codeForName((string) $name) : null;
    }

    private function groupCode(Customer $customer): ?string
    {
        $want = mb_strtolower(trim((string) $customer->customer_group));
        if ($want === '') {
            return null;
        }
        foreach ($this->groups->all() as $g) {
            if (mb_strtolower($g['name']) === $want || mb_strtolower($g['code']) === $want) {
                return $g['code'];
            }
        }

        return null;
    }
}