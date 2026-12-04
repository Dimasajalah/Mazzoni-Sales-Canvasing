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
        [$a1, $a2, $a3] = $this->splitAddress((string) $customer->address);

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
        $body = ['Company' => (string) config('services.epicor.company')] + $row + ['CustomerType' => 'SUS'];
        $res = $this->client->callService('Erp.BO.CustomerSvc', 'Customers', $body);

        $num = (int) ($res['CustNum'] ?? 0);
        if ($num === 0) {
            $num = (int) ($this->findByCustId($row['CustID'])['CustNum'] ?? 0);
        }
        if ($num === 0) {
            throw new \RuntimeException('Customer tidak ditemukan di Epicor setelah dibuat.');
        }

        return ['custNum' => $num, 'created' => true];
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

    /** @return array{0:string,1:string,2:string} */
    private function splitAddress(string $address): array
    {
        $lines = ['', '', ''];
        $i = 0;
        foreach (preg_split('/\s+/u', mb_strtoupper(trim($address)), -1, PREG_SPLIT_NO_EMPTY) as $w) {
            if ($lines[$i] === '') {
                $lines[$i] = mb_substr($w, 0, self::ADDR_MAX);
                continue;
            }
            $try = $lines[$i] . ' ' . $w;
            if (mb_strlen($try) <= self::ADDR_MAX) {
                $lines[$i] = $try;
                continue;
            }
            if ($i === 2) {
                break;
            }
            $lines[++$i] = mb_substr($w, 0, self::ADDR_MAX);
        }

        return $lines;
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