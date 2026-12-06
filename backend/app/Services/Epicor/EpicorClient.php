<?php
// backend/app/Services/Epicor/EpicorClient.php

namespace App\Services\Epicor;

use Illuminate\Support\Facades\Log;
use RuntimeException;

class EpicorClient
{
    private string $baseUrl;
    private string $company;
    private string $username;
    private string $password;
    private string $apiKey;
    private bool $verifySsl;

    public function __construct()
    {
        $this->baseUrl   = rtrim((string) config('services.epicor.base_url'), '/');
        $this->company   = (string) config('services.epicor.company');
        $this->username  = (string) config('services.epicor.username');
        $this->password  = (string) config('services.epicor.password');
        $this->apiKey    = (string) config('services.epicor.api_key');
        $this->verifySsl = (bool) config('services.epicor.verify_ssl', true);
    }

    
    public static function forPettyCash(): self
    {
        $c = (array) config('cash_advance.epicor');
        $client = new self();
        $client->baseUrl = rtrim((string) ($c['base_url'] ?? ''), '/');
        $client->company = (string) ($c['company'] ?? '');
        $client->username = (string) ($c['username'] ?? '');
        $client->password = (string) ($c['password'] ?? '');
        $client->apiKey = (string) ($c['api_key'] ?? '');
        $client->verifySsl = filter_var($c['verify_ssl'] ?? true, FILTER_VALIDATE_BOOLEAN);

        return $client;
    }

    /**
     * Klon instance ini tapi pakai login Epicor lain -- dipakai saat sebuah aksi (mis. bikin Cash
     * Issue) harus tercatat di Epicor sebagai dilakukan sales tertentu, bukan akun servis default.
     */
    public function withCredentials(string $username, string $password): self
    {
        $clone = clone $this;
        $clone->username = $username;
        $clone->password = $password;

        return $clone;
    }

    /**
     * Ambil seluruh data dari sebuah BAQ, menggunakan curl PHP native
     * (bukan Laravel Http::/Guzzle) — terbukti stabil di jaringan yang
     * membuat Guzzle mengalami SSL handshake timeout.
     *
     * @param  string       $baqId   Nama BAQ, misal "zES_Customers"
     * @param  string|null  $filter  Filter OData opsional, misal "Customer_CreditHold eq false"
     * @return array<int, array<string, mixed>>
     */
    public function getBaq(string $baqId, ?string $filter = null): array
    {
        $url = "{$this->baseUrl}/api/v2/odata/{$this->company}/BaqSvc/{$baqId}/Data";

        if ($filter) {
            $url .= '?' . http_build_query(['$filter' => $filter]);
        }

        return $this->execute($url, $baqId);
    }

    /**
     * Ambil data dari BAQ yang punya parameter WAJIB (mis. CashDeskID pada
     * BMT_PettyCash_Summary/_Category/_Docs, FDD Cash Advance 2.4) — dikirim
     * sebagai query string biasa, beda dari $filter OData di getBaq().
     * Dikonfirmasi lewat tes manual 30 Okt 2026: Epicor menolak 400 bila
     * parameter wajib dikirim lewat $filter.
     *
     * @param  array<string,mixed>  $params  mis. ['CashDeskID' => 'Rizki']
     * @param  string|null          $filter  Filter OData tambahan, opsional, digabung dengan $params
     */
    public function getBaqWithParams(string $baqId, array $params, ?string $filter = null): array
    {
        $query = $params;
        if ($filter) {
            $query['$filter'] = $filter;
        }

        $url = "{$this->baseUrl}/api/v2/odata/{$this->company}/BaqSvc/{$baqId}/Data";
        if ($query) {
            $url .= '?' . http_build_query($query);
        }

        return $this->execute($url, $baqId);
    }

    private function execute(string $url, string $baqId): array
    {
        if ($this->baseUrl === '' || $this->company === '') {
            throw new RuntimeException(
                'Konfigurasi Epicor belum lengkap. Cek EPICOR_BASE_URL dan EPICOR_COMPANY di .env'
            );
        }

        $ch = curl_init($url);
        curl_setopt_array($ch, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_HTTPAUTH       => CURLAUTH_BASIC,
            CURLOPT_USERPWD        => "{$this->username}:{$this->password}",
            CURLOPT_HTTPHEADER     => [
                'Accept: application/json',
                "X-API-Key: {$this->apiKey}",
            ],
            CURLOPT_SSL_VERIFYPEER => $this->verifySsl,
            CURLOPT_SSL_VERIFYHOST => $this->verifySsl ? 2 : 0,
            CURLOPT_CONNECTTIMEOUT => 15,
            CURLOPT_TIMEOUT        => 30,
        ]);

        $response = curl_exec($ch);
        $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        $curlErrno = curl_errno($ch);
        $curlError = curl_error($ch);
        curl_close($ch);

        if ($response === false || $curlErrno !== 0) {
            Log::error('Epicor BAQ call failed (curl error)', [
                'baq' => $baqId,
                'url' => $url,
                'curl_errno' => $curlErrno,
                'curl_error' => $curlError,
            ]);

            throw new RuntimeException(
                "Epicor BAQ '{$baqId}' gagal koneksi (curl #{$curlErrno}): {$curlError}"
            );
        }

        if ($httpCode < 200 || $httpCode >= 300) {
            Log::error('Epicor BAQ call failed (HTTP error)', [
                'baq' => $baqId,
                'url' => $url,
                'status' => $httpCode,
                'body' => $response,
            ]);

            throw new RuntimeException(
                "Epicor BAQ '{$baqId}' gagal dengan status {$httpCode}: {$response}"
            );
        }

        $decoded = json_decode($response, true);

        return $decoded['value'] ?? [];
    }

    /**
     * Cari Petty Cash Desk Epicor berdasarkan nama (dipakai fitur lookup "Sales <-> Cash Desk"
     * di admin, menggantikan config('cash_advance.sales_cash_desk_map') yang statis).
     *
     * @return array<int, array{CashDeskID:string, Name:string, Inactive:bool}>
     */
    public function searchCashDesks(?string $query = null): array
    {
        if ($this->baseUrl === '' || $this->company === '') {
            throw new RuntimeException(
                'Konfigurasi Epicor belum lengkap. Cek EPICOR_BASE_URL dan EPICOR_COMPANY di .env'
            );
        }

        // Query kosong -> tampilkan semua desk (biar admin bisa langsung lihat daftar lengkap
        // pas buka halaman, bukan cuma pas ngetik nama).
        $query = trim((string) $query);
        $params = ['$select' => 'CashDeskID,Name,Inactive'];
        if ($query !== '') {
            $params['$filter'] = "contains(Name,'" . str_replace("'", "''", $query) . "')";
        }
        $url = "{$this->baseUrl}/api/v2/odata/{$this->company}/Erp.BO.PCashDeskSvc/PCashDesks"
            . '?' . http_build_query($params);

        $ch = curl_init($url);
        curl_setopt_array($ch, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_HTTPAUTH       => CURLAUTH_BASIC,
            CURLOPT_USERPWD        => "{$this->username}:{$this->password}",
            CURLOPT_HTTPHEADER     => [
                'Accept: application/json',
                "X-API-Key: {$this->apiKey}",
            ],
            CURLOPT_SSL_VERIFYPEER => $this->verifySsl,
            CURLOPT_SSL_VERIFYHOST => $this->verifySsl ? 2 : 0,
            CURLOPT_CONNECTTIMEOUT => 15,
            CURLOPT_TIMEOUT        => 30,
        ]);

        $response = curl_exec($ch);
        $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        $curlErrno = curl_errno($ch);
        curl_close($ch);

        if ($response === false || $curlErrno !== 0 || $httpCode < 200 || $httpCode >= 300) {
            Log::error('Epicor PCashDesk search failed', ['query' => $query, 'status' => $httpCode ?? null]);

            throw new RuntimeException('Pencarian Cash Desk ke Epicor gagal.');
        }

        $decoded = json_decode($response, true);

        return $decoded['value'] ?? [];
    }
    
    /**
     * Ambil satu baris Customer lengkap lewat service Epicor Erp.BO.CustomerSvc/GetByID.
     * Dipakai untuk field yang tidak ada di BAQ, mis. TotOpenCredit (FDD 4.3 Credit Total).
     * Nama parameter 'custID' dan bentuk respons returnObj.Customer[0] masih DUGAAN sampai dites.
     *
     * @return array<string, mixed>|null  Baris Customer, atau null bila customer tidak ditemukan
     */
    public function getCustomerByID(int $custNum): ?array
    {
        if ($this->baseUrl === '' || $this->company === '') {
            throw new RuntimeException(
                'Konfigurasi Epicor belum lengkap. Cek EPICOR_BASE_URL dan EPICOR_COMPANY di .env'
            );
        }

        $url = "{$this->baseUrl}/api/v2/odata/{$this->company}/Erp.BO.CustomerSvc/GetByID";

        $ch = curl_init($url);
        curl_setopt_array($ch, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_POST           => true,
            CURLOPT_POSTFIELDS     => json_encode(['custNum' => $custNum]),
            CURLOPT_HTTPAUTH       => CURLAUTH_BASIC,
            CURLOPT_USERPWD        => "{$this->username}:{$this->password}",
            CURLOPT_HTTPHEADER     => [
                'Accept: application/json',
                'Content-Type: application/json',
                "X-API-Key: {$this->apiKey}",
            ],
            CURLOPT_SSL_VERIFYPEER => $this->verifySsl,
            CURLOPT_SSL_VERIFYHOST => $this->verifySsl ? 2 : 0,
            CURLOPT_CONNECTTIMEOUT => 15,
            CURLOPT_TIMEOUT        => 30,
        ]);

        $response = curl_exec($ch);
        $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        $curlErrno = curl_errno($ch);
        $curlError = curl_error($ch);
        curl_close($ch);

        if ($response === false || $curlErrno !== 0) {
            Log::error('Epicor CustomerSvc/GetByID failed (curl error)', [
                'custNum' => $custNum, 'curl_errno' => $curlErrno, 'curl_error' => $curlError,                
            ]);

            throw new RuntimeException("Epicor GetByID '{$custNum}' gagal koneksi (curl #{$curlErrno}): {$curlError}");
        }

        if ($httpCode < 200 || $httpCode >= 300) {
            Log::error('Epicor CustomerSvc/GetByID failed (HTTP error)', [
                'custNum' => $custNum, 'status' => $httpCode, 'body' => $response,
            ]);

            throw new RuntimeException("Epicor GetByID '{$custNum}' gagal dengan status {$httpCode}: {$response}");
        }

        $decoded = json_decode($response, true);

        return $decoded['returnObj']['Customer'][0] ?? null;
    }

    
    /**
     * Panggil method service Epicor (POST) dan kembalikan JSON hasilnya apa adanya.
     * Contoh: callService('Erp.BO.QuoteSvc', 'GetNewQuoteHed', ['ds' => []]).
     *
     * @param  array<string,mixed>  $body
     * @return array<string,mixed>
     */
    public function callService(string $service, string $method, array $body = [], array $extraHeaders = []): array
    {
        if ($this->baseUrl === '' || $this->company === '') {
            throw new RuntimeException(
                'Konfigurasi Epicor belum lengkap. Cek EPICOR_BASE_URL dan EPICOR_COMPANY di .env'
            );
        }

        $url = "{$this->baseUrl}/api/v2/odata/{$this->company}/{$service}/{$method}";

        $ch = curl_init($url);
        curl_setopt_array($ch, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_POST           => true,
            CURLOPT_POSTFIELDS     => json_encode((object) $body),
            CURLOPT_HTTPAUTH       => CURLAUTH_BASIC,
            CURLOPT_USERPWD        => "{$this->username}:{$this->password}",
            CURLOPT_HTTPHEADER     => array_merge([
                'Accept: application/json',
                'Content-Type: application/json',
                "X-API-Key: {$this->apiKey}",
            ], $extraHeaders),
            CURLOPT_SSL_VERIFYPEER => $this->verifySsl,
            CURLOPT_SSL_VERIFYHOST => $this->verifySsl ? 2 : 0,
            CURLOPT_CONNECTTIMEOUT => 15,
            CURLOPT_TIMEOUT        => 180,
        ]);

        $response = curl_exec($ch);
        $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        $curlErrno = curl_errno($ch);
        $curlError = curl_error($ch);
        curl_close($ch);

        if ($response === false || $curlErrno !== 0) {
            Log::error('Epicor service call failed (curl error)', [
                'service' => $service, 'method' => $method, 'curl_errno' => $curlErrno, 'curl_error' => $curlError,
            ]);

            throw new RuntimeException("Epicor {$service}/{$method} gagal koneksi (curl #{$curlErrno}): {$curlError}");
        }

        if ($httpCode < 200 || $httpCode >= 300) {
            Log::error('Epicor service call failed (HTTP error)', [
                'service' => $service, 'method' => $method, 'status' => $httpCode, 'body' => $response,
            ]);

            throw new RuntimeException("Epicor {$service}/{$method} gagal dengan status {$httpCode}: {$response}");
        }

        return json_decode($response, true) ?? [];
    }
}