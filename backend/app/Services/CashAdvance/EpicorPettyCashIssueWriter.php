<?php
//backend/app/Services/CashAdvance/EpicorPettyCashIssueWriter.php
namespace App\Services\CashAdvance;

use App\Models\Notification;
use App\Models\SalesCashDeskMap;
use App\Models\User;
use Illuminate\Support\Facades\Http;

/**
 * Erp.BO.PCashEntrySvc -- alur TERBUKTI lewat tes manual REST langsung (2026-11-02), bukan lagi
 * dugaan dari rekaman Network: GetNewPCashDocByType -> OnChangePCashDocOprType ->
 * OnChangePCashDocCashAmt -> PreUpdate -> Update. Kelima langkah WAJIB dipanggil berurutan --
 * melompati salah satu (terutama OnChangePCashDocOprType dan PreUpdate) bikin field turunan
 * (Reason, RecipientType, LegalNumGenOpts) tidak terisi otomatis.
 */
class EpicorPettyCashIssueWriter implements PettyCashIssueWriter
{
    public function previewDocumentNumber(string $salesId): ?string
    {
        $deskId = $this->resolveDeskId($salesId);
        if (! $deskId) {
            return null;
        }

        try {
            $row = $this->getNewDoc($deskId, $this->epicorCredentialsFor($salesId));
        } catch (\Throwable) {
            return null; // gagal preview bukan error fatal -- form tetap tampil, cuma "—"
        }

        return isset($row['ReferenceNum']) ? 'CD-'.str_pad((string) $row['ReferenceNum'], 4, '0', STR_PAD_LEFT) : null;
    }

    public function create(string $salesId, array $payload): array
    {
        $deskId = $this->resolveDeskId($salesId);
        if (! $deskId) {
            throw new CashDeskNotConfiguredException();
        }

        // E-10: ketukan ganda / retry setelah koneksi putus -- cek dulu apakah dokumen identik
        // (kategori+nominal+hari ini) sudah ada di Epicor sebelum bikin baris baru.
        if ($existing = $this->findTodayDuplicate($deskId, $payload)) {
            return $existing;
        }

        $cred = $this->epicorCredentialsFor($salesId);
        $amount = (float) $payload['cash_amount'];

        // ReferenceNum dari GetNewPCashDocByType bukan reservasi terkunci di Epicor -- antara form
        // dibuka (preview nomor) dan tombol Simpan ditekan, nomor itu bisa "kepake" transaksi lain
        // (desk yang sama diakses dari beberapa sesi/tes). Kalau itu kejadian, Update menolak dengan
        // 409 DuplicateRecordException -- ulangi rantai 5 langkah dari awal dengan nomor baru,
        // bukan langsung gagal ke sales.
        $maxAttempts = 3;
        $saved = null;
        for ($attempt = 1; $attempt <= $maxAttempts; $attempt++) {
            // Langkah 1: ambil baris PCashDoc kosong dengan ReferenceNum baru.
            $row = $this->getNewDoc($deskId, $cred);

            // Langkah 2: OnChangePCashDocOprType -- Epicor otomatis mengisi Reason, RecipientType,
            // TranDocTypeID, OprClassDesc dkk sesuai Operation Type Maintenance. Tidak lagi di-hardcode.
            $row['OprTypeCode'] = $payload['operation_type'];
            [$row, $tglc] = $this->onChangeOprType($row, $payload['operation_type'], $cred);

            // Langkah 3: OnChangePCashDocCashAmt -- isi nominal, bawa terus baris PCashDocTGLC dari
            // langkah sebelumnya (Epicor menolak Update kalau baris GL control ini hilang).
            $row['CashAmt'] = $amount;
            $row['DocCashAmt'] = $amount;
            [$row, $tglc] = $this->onChangeCashAmt($row, $tglc, $amount, $cred);

            $row['Comment'] = $this->buildComment($payload);
            $row['RowMod'] = 'A';

            // Langkah 4: PreUpdate -- menghasilkan LegalNumGenOpts (nomor seri dokumen), wajib dibawa
            // ke Update meskipun LegalNumber baru terisi nanti saat dokumen di-print (NumberOption=Manual).
            $legalNumGenOpts = $this->preUpdate($row, $tglc, $cred);

            try {
                // Langkah 5: Update -- menyimpan dokumen final.
                $saved = $this->finalize($row, $tglc, $legalNumGenOpts, $cred);
                break;
            } catch (\RuntimeException $e) {
                $isDuplicate = str_contains($e->getMessage(), 'DuplicateRecordException')
                    || str_contains($e->getMessage(), 'duplicate entry');
                if (! $isDuplicate || $attempt === $maxAttempts) {
                    throw $e;
                }
                // coba lagi dari Langkah 1 dengan ReferenceNum baru
            }
        }

        return [
            'id' => $saved['CashDeskID'] . '-' . $saved['ReferenceNum'], // tidak ada id tunggal auto-increment; gabungan desk+ref sudah unik
            'cash_document' => 'CD-'.str_pad((string) $saved['ReferenceNum'], 4, '0', STR_PAD_LEFT), // FDD 4.8-B02: Cash Document = ReferenceNum, bukan Legal Number
            'legal_number' => $saved['LegalNumber'] ?: null,
            'creation_date' => substr((string) $saved['CreateDate'], 0, 10),
        ];
    }

    /**
     * Konfirmasi "pengeluaran Anda tercatat" untuk sales sendiri -- beda dari CashAdvanceNotification
     * (itu buat notifikasi terima transfer/CR dari sales lain). Pakai sistem Notification umum yang
     * sama dengan halaman Notifikasi (Sales Order/Quotation/dll), bukan tabel cash_advance_notifications.
     * Kegagalan di sini sengaja tidak melempar exception -- pengeluaran sudah tersimpan di Epicor,
     * gagal kirim notifikasi bukan alasan untuk membuat create() terlihat gagal ke sales.
     */
    private function notifySelf(string $salesId, array $payload, array $saved): void
    {
        try {
            $userId = User::where('username', $salesId)->value('id');
            if (! $userId) {
                return;
            }

            $docRef = (string) ($saved['LegalNumber'] ?: $saved['ReferenceNum']);
            $amount = number_format((float) $payload['cash_amount'], 0, ',', '.');

            Notification::create([
                'user_id' => $userId,
                'title' => 'Pengeluaran Tercatat',
                'body' => "Rp {$amount} ({$payload['operation_type']}) — Dok. {$docRef} berhasil dicatat.",
                'type' => 'cash_advance',
                'data' => ['route' => '/cash-advance'],
            ]);
        } catch (\Throwable $e) {
            \Illuminate\Support\Facades\Log::warning('Gagal kirim notifikasi konfirmasi pengeluaran', ['error' => $e->getMessage()]);
        }
    }

    /**
     * Unggah foto bukti ke attachment Cash Document di Epicor; file tersimpan di Google Drive lewat
     * Document Type PC_GDriv. Alur dari dokumen BMT "Contoh API Upload Attachment Petty Cash ke
     * Google Drive" (1 Des 2026), per file: UploadFileToDocTypeStorage -> GetByID ->
     * GetNewPCashDocAttch -> Update. Kalau unggah ke Drive gagal, baris attachment tidak dibuat.
     */
    public function attach(int|string $issueId, array $storedPaths): void
    {
        if (count($storedPaths) > 3) { // E-11
            throw new \RuntimeException('Maksimal 3 foto bukti.');
        }

        [$deskId, $refNum] = explode('-', (string) $issueId, 2);
        $docType = (string) (config('cash_advance.epicor.attachment_doc_type') ?: 'PC_GDriv');

        $uploaded = 0;
        foreach (array_values($storedPaths) as $i => $stored) {
            $fullPath = storage_path('app/public/' . $stored['path']);
            if (! is_file($fullPath)) {
                continue;
            }

            // Nama unik per dokumen supaya mudah dikenali di Drive: MOB_<desk>_<ref>_<urut>.<ext>
            $ext = strtolower(pathinfo($stored['original_name'], PATHINFO_EXTENSION)) ?: 'jpg';
            $fileName = sprintf('MOB_%s_%s_%02d.%s', $deskId, $refNum, $i + 1, $ext);

            // Langkah 1: kirim isi file (base64) ke Google Drive lewat Document Type.
            $driveRef = $this->uploadToDocTypeStorage($docType, $fileName, base64_encode((string) file_get_contents($fullPath)));

            // Format FileName wajib: <company>\<docType>\<ID file Drive>\<nama file>
            $storedFileName = str_replace('/', '\\', $driveRef) . '\\' . $fileName;

            // Langkah 2-3: buat baris attachment di Cash Document, lalu simpan.
            $description = mb_substr(pathinfo($stored['original_name'], PATHINFO_FILENAME), 0, 50);
            $this->saveAttachmentRow($deskId, (int) $refNum, $docType, $description, $storedFileName);
            $uploaded++;
        }

        if ($uploaded === 0) {
            throw new \RuntimeException('Tidak ada file yang berhasil dibaca untuk diunggah.');
        }
    }

    /** Langkah 1: balasan Epicor = "<company>/<docType>/<ID file Google Drive>". */
    private function uploadToDocTypeStorage(string $docType, string $fileName, string $base64): string
    {
        $c = (array) config('cash_advance.epicor');
        $url = rtrim((string) $c['base_url'], '/') . '/api/v2/odata/' . rawurlencode((string) $c['company'])
            . '/Ice.BO.AttachmentSvc/UploadFileToDocTypeStorage';

        $response = $this->http()->timeout(120)->post($url, [
            'docTypeID' => $docType,
            'parentTable' => 'PCashDoc',
            'fileName' => $fileName,
            'data' => $base64,
            'metadata' => '',
        ]);

        if ($response->failed()) {
            throw new \RuntimeException('Epicor menolak unggah file ke Google Drive (HTTP ' . $response->status() . '): ' . $response->body());
        }

        $ref = (string) $response->json('returnObj');
        if ($ref === '') {
            throw new \RuntimeException('Respons UploadFileToDocTypeStorage tidak berisi ID file.');
        }

        return $ref;
    }

    /** Langkah 2-3: GetByID -> GetNewPCashDocAttch -> isi DocTypeID/DrawDesc/FileName -> Update. */
    private function saveAttachmentRow(string $deskId, int $refNum, string $docType, string $description, string $storedFileName): void
    {
        $response = $this->http()->post($this->url('GetByID'), [
            'cashDeskID' => $deskId,
            'referenceNum' => $refNum,
        ]);
        if ($response->failed()) {
            throw new \RuntimeException('Epicor menolak GetByID (HTTP ' . $response->status() . '): ' . $response->body());
        }
        $ds = $response->json('returnObj');
        if (! is_array($ds)) {
            throw new \RuntimeException("Dokumen Cash Issue {$deskId}-{$refNum} tidak ditemukan di Epicor.");
        }

        $response = $this->http()->post($this->url('GetNewPCashDocAttch'), [
            'ds' => $ds,
            'cashDeskID' => $deskId,
            'referenceNum' => $refNum,
        ]);
        if ($response->failed()) {
            throw new \RuntimeException('Epicor menolak GetNewPCashDocAttch (HTTP ' . $response->status() . '): ' . $response->body());
        }
        $ds = $response->json('parameters.ds');
        if (! is_array($ds)) {
            throw new \RuntimeException('Respons GetNewPCashDocAttch tidak berisi dataset.');
        }

        $idx = null;
        foreach ((array) ($ds['PCashDocAttch'] ?? []) as $k => $r) {
            if (($r['RowMod'] ?? '') === 'A') {
                $idx = $k;
            }
        }
        if ($idx === null) {
            throw new \RuntimeException('Respons GetNewPCashDocAttch tidak berisi baris attachment baru.');
        }
        $ds['PCashDocAttch'][$idx]['DocTypeID'] = $docType;
        $ds['PCashDocAttch'][$idx]['DrawDesc'] = $description;
        $ds['PCashDocAttch'][$idx]['FileName'] = $storedFileName;

        $response = $this->http()->post($this->url('Update'), ['ds' => $ds]);
        if ($response->failed()) {
            throw new \RuntimeException('Epicor menolak Update attachment (HTTP ' . $response->status() . '): ' . $response->body());
        }
    }

    /** @return array<string, mixed> baris PCashDoc existing (bukan baris baru -- dipakai attach() setelah create()). */
    private function getDoc(string $deskId, string $refNum): array
    {
        $c = (array) config('cash_advance.epicor');
        $baq = (string) config('cash_advance.dashboard_baq.docs');
        $url = rtrim((string) $c['base_url'], '/') . '/api/v2/odata/' . rawurlencode((string) $c['company'])
            . '/BaqSvc/' . rawurlencode($baq) . '/Data';

        $response = $this->http()->get($url, ['CashDeskID' => $deskId]);

        foreach ((array) $response->json('value') as $r) {
            if ((string) ($r['PCashDoc_ReferenceNum'] ?? '') === $refNum) {
                return [
                    'Company' => (string) config('cash_advance.epicor.company'),
                    'CashDeskID' => $deskId,
                    'ReferenceNum' => (int) $refNum,
                ];
            }
        }

        throw new \RuntimeException("Dokumen Cash Issue {$deskId}-{$refNum} tidak ditemukan di Epicor.");
    }

    private function resolveDeskId(string $salesUsername): ?string
    {
        return SalesCashDeskMap::where('sales_username', $salesUsername)->where('active', true)->value('cash_desk_id');
    }

    /**
     * Login Epicor milik sales ini sendiri, kalau sudah diisi admin di Master Data. Kalau belum
     * diisi, null -- method-method di atas otomatis jatuh balik ke akun servis dari .env, supaya
     * sales yang belum di-setup login-nya tetap bisa Catat Pengeluaran seperti biasa.
     */
    private function epicorCredentialsFor(string $salesUsername): ?array
    {
        $map = SalesCashDeskMap::where('sales_username', $salesUsername)->where('active', true)->first();
        if (! $map || ! $map->epicor_username || ! $map->epicor_password) {
            return null;
        }

        return ['username' => $map->epicor_username, 'password' => $map->epicor_password];
    }

    /** @return array{id:string, cash_document:string, legal_number:?string, creation_date:string}|null */
    private function findTodayDuplicate(string $deskId, array $payload): ?array
    {
        $c = (array) config('cash_advance.epicor');
        $baq = (string) config('cash_advance.dashboard_baq.docs');
        $url = rtrim((string) $c['base_url'], '/') . '/api/v2/odata/' . rawurlencode((string) $c['company'])
            . '/BaqSvc/' . rawurlencode($baq) . '/Data';

        $response = $this->http()->get($url, ['CashDeskID' => $deskId]);

        if ($response->failed()) {
            return null; // cek duplikat gagal -> lanjut buat baru seperti biasa, jangan blokir Sales
        }

        $today = now()->toDateString();
        $wantAmt = (float) $payload['cash_amount'];
        $wantType = (string) $payload['operation_type'];

        foreach ((array) $response->json('value') as $r) {
            $sameDay = substr((string) ($r['PCashDoc_CreateDate'] ?? ''), 0, 10) === $today;
            $sameType = ($r['PCashDoc_OprTypeCode'] ?? null) === $wantType;
            $sameAmt = abs((float) ($r['PCashDoc_CashAmt'] ?? 0) - $wantAmt) < 0.01;
            $isIssue = ($r['PCashDoc_Direction'] ?? null) === 'CI';

            if ($sameDay && $sameType && $sameAmt && $isIssue) {
                return [
                    'id' => $deskId . '-' . $r['PCashDoc_ReferenceNum'],
                    'cash_document' => 'CD-'.str_pad((string) $r['PCashDoc_ReferenceNum'], 4, '0', STR_PAD_LEFT),
                    'legal_number' => $r['PCashDoc_LegalNumber'] ?: null,
                    'creation_date' => substr((string) $r['PCashDoc_CreateDate'], 0, 10),
                ];
            }
        }

        return null;
    }

    private function buildComment(array $payload): string
    {
        $comment = (string) ($payload['comment'] ?? '');
        if (! empty($payload['customer_ref'])) {
            $comment .= "\nCustomer: " . $payload['customer_ref']; // FDD B09
        }

        return $comment;
    }

    /** Langkah 1: baris PCashDoc kosong siap diisi. */
    private function getNewDoc(string $deskId, ?array $cred = null): array
    {
        $response = $this->http($cred)->post($this->url('GetNewPCashDocByType'), [
            'inCashDeskID' => $deskId,
            'inNewType' => 'CI-DOC',
            'ds' => $this->emptyDs(),
        ]);

        if ($response->failed()) {
            throw new \RuntimeException('Epicor menolak GetNewPCashDocByType (HTTP ' . $response->status() . '): ' . $response->body());
        }

        $row = $response->json('parameters.ds.PCashDoc.0');
        if (! is_array($row)) {
            throw new \RuntimeException('Respons GetNewPCashDocByType tidak berisi baris PCashDoc.');
        }

        return $row;
    }

    /**
     * Langkah 2: Epicor mengisi otomatis Reason, RecipientType, TranDocTypeID, OprClassDesc dkk
     * sesuai Operation Type Maintenance -- berlaku untuk SEMUA kode (Hotel/Bensin/Makan/Tol/
     * Parkir/Lain-lain), tidak perlu daftar hardcode per kode seperti versi sebelumnya.
     *
     * @return array{0: array<string,mixed>, 1: array<int,array<string,mixed>>} [baris PCashDoc, baris PCashDocTGLC]
     */
    private function onChangeOprType(array $row, string $oprTypeCode, ?array $cred = null): array
    {
        $response = $this->http($cred)->post($this->url('OnChangePCashDocOprType'), [
            'ipOprTypeCode' => $oprTypeCode,
            'ds' => $this->emptyDs(['PCashDoc' => [$row]]),
        ]);

        if ($response->failed()) {
            throw new \RuntimeException('Epicor menolak OnChangePCashDocOprType (HTTP ' . $response->status() . '): ' . $response->body());
        }

        $newRow = $response->json('parameters.ds.PCashDoc.0');
        if (! is_array($newRow)) {
            throw new \RuntimeException('Respons OnChangePCashDocOprType tidak berisi baris PCashDoc.');
        }

        return [$newRow, (array) $response->json('parameters.ds.PCashDocTGLC', [])];
    }

    /**
     * Langkah 3: isi nominal. inAmtType "D" = ubah dari sisi Document Amount (nilai yang diketik
     * user); proposedCashAmt wajib dikirim sebagai string, bukan angka (terbukti dari rekaman
     * Network -- Epicor menolak dengan BLException kalau dikirim sebagai number).
     *
     * @return array{0: array<string,mixed>, 1: array<int,array<string,mixed>>}
     */
    private function onChangeCashAmt(array $row, array $tglc, float $amount, ?array $cred = null): array
    {
        $response = $this->http($cred)->post($this->url('OnChangePCashDocCashAmt'), [
            'inAmtType' => 'D',
            'proposedCashAmt' => (string) $amount,
            'ds' => $this->emptyDs(['PCashDoc' => [$row], 'PCashDocTGLC' => $tglc]),
        ]);

        if ($response->failed()) {
            throw new \RuntimeException('Epicor menolak OnChangePCashDocCashAmt (HTTP ' . $response->status() . '): ' . $response->body());
        }

        $newRow = $response->json('parameters.ds.PCashDoc.0');
        if (! is_array($newRow)) {
            throw new \RuntimeException('Respons OnChangePCashDocCashAmt tidak berisi baris PCashDoc.');
        }

        return [$newRow, (array) $response->json('parameters.ds.PCashDocTGLC', $tglc)];
    }

    /**
     * Langkah 4: menghasilkan LegalNumGenOpts (konfigurasi nomor seri dokumen) -- wajib dibawa ke
     * Update. Tidak boleh dilewati: tanpa ini Update tetap berhasil (200) tapi dokumen kehilangan
     * konteks penomoran legal.
     *
     * @return array<int, array<string, mixed>>
     */
    private function preUpdate(array $row, array $tglc, ?array $cred = null): array
    {
        $response = $this->http($cred)->post($this->url('PreUpdate'), [
            'ds' => $this->emptyDs(['PCashDoc' => [$row], 'PCashDocTGLC' => $tglc]),
            'requiresUserInput' => false,
        ]);

        if ($response->failed()) {
            throw new \RuntimeException('Epicor menolak PreUpdate (HTTP ' . $response->status() . '): ' . $response->body());
        }

        return (array) $response->json('parameters.ds.LegalNumGenOpts', []);
    }

    /** Langkah 5: simpan dokumen final. @return array<string, mixed> baris PCashDoc tersimpan. */
    private function finalize(array $row, array $tglc, array $legalNumGenOpts, ?array $cred = null): array
    {
        $response = $this->http($cred)->post($this->url('Update'), [
            'ds' => $this->emptyDs(['PCashDoc' => [$row], 'PCashDocTGLC' => $tglc, 'LegalNumGenOpts' => $legalNumGenOpts]),
        ]);

        if ($response->failed()) {
            throw new \RuntimeException('Epicor menolak Update Cash Issue (HTTP ' . $response->status() . '): ' . $response->body());
        }

        $saved = $response->json('parameters.ds.PCashDoc.0');
        if (! is_array($saved)) {
            throw new \RuntimeException('Respons Update tidak berisi baris PCashDoc.');
        }

        return $saved;
    }

    /** Kerangka "ds" standar BO Epicor -- tabel yang tidak dipakai tetap wajib ada sebagai array kosong. */
    private function emptyDs(array $overrides = []): array
    {
        return array_merge([
            'PCashDoc' => [],
            'PCashDocAttch' => [],
            'BankTran' => [],
            'BankTranTaxDtl' => [],
            'BankTranTGLC' => [],
            'PCashDocLinked' => [],
            'PCashDocTGLC' => [],
            'LegalNumGenOpts' => [],
            'ExtensionTables' => [],
        ], $overrides);
    }

    private function url(string $method): string
    {
        $c = (array) config('cash_advance.epicor');

        return rtrim((string) $c['base_url'], '/') . '/api/v2/odata/' . rawurlencode((string) $c['company'])
            . '/Erp.BO.PCashEntrySvc/' . $method;
    }

    /** Http client siap pakai -- pakai login sales sendiri kalau ada ($cred), jatuh balik ke akun servis .env kalau tidak. */
    private function http(?array $cred = null)
    {
        $c = (array) config('cash_advance.epicor');

        return Http::withBasicAuth($cred['username'] ?? (string) $c['username'], $cred['password'] ?? (string) $c['password'])
            ->withOptions(['verify' => filter_var($c['verify_ssl'] ?? true, FILTER_VALIDATE_BOOLEAN)])
            ->withHeaders(['x-api-key' => (string) $c['api_key']])
            ->acceptJson()
            ->timeout((int) ($c['timeout'] ?? 30));
    }
}
