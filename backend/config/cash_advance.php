<?php
//backend/config/cash_advance.php
return [
    // 'staging' = data contoh bawaan; 'epicor' = BAQ di Epicor (MZN_CashAdvanceIssued).
    'source' => env('CASH_ADVANCE_SOURCE', env('DATA_SOURCE', 'staging')),

    // Dokumen dengan ApplyDate sebelum tanggal ini tidak diberitahukan.
    // Kosong = kemarin, supaya dokumen lama tidak membanjiri notifikasi saat pertama kali jalan.
    'notify_since' => env('CASH_ADVANCE_NOTIFY_SINCE'),
    'default_lookback_days' => 3,

    // Kolom tabel users yang dicocokkan dengan Mobile App User ID (urut prioritas; kolom yang tidak ada dilewati).
    'user_match_columns' => array_values(array_filter(array_map('trim', explode(',', (string) env('CASH_ADVANCE_USER_COLUMNS', 'username,email,name'))))),

    // Hanya untuk uji dengan data staging: ganti penerima pada data contoh dengan login Anda sendiri.
    'staging_recipient' => env('CASH_ADVANCE_STAGING_RECIPIENT'),

    // Pemilik tiap desk bersama, format env: "COL01:jbr-yus1,COL02:jbr-ban1". Dokumen desk yang belum punya pemilik hanya tampil ke akun ini.
    'desk_owners' => collect(explode(',', (string) env('CASH_ADVANCE_DESK_OWNERS', 'COL01:jbr-yus1')))
        ->filter()
        ->mapWithKeys(function ($pair) {
            [$desk, $owner] = array_pad(explode(':', $pair, 2), 2, null);
            return [trim((string) $desk) => trim((string) $owner)];
        })
        ->filter()
        ->all(),

    'epicor' => [
        'base_url' => env('PETTYCASH_EPICOR_BASE_URL', env('EPICOR_BASE_URL')), // sampai nama instance, tanpa /api/v2
        'company' => env('PETTYCASH_EPICOR_COMPANY', env('EPICOR_COMPANY', '169855')),
        'api_key' => env('PETTYCASH_EPICOR_API_KEY', env('EPICOR_API_KEY')),
        'username' => env('PETTYCASH_EPICOR_USERNAME', env('EPICOR_USERNAME')),
        'password' => env('PETTYCASH_EPICOR_PASSWORD', env('EPICOR_PASSWORD')),
        'verify_ssl' => env('PETTYCASH_EPICOR_VERIFY_SSL', env('EPICOR_VERIFY_SSL', true)),
        'baq' => env('CASH_ADVANCE_BAQ', 'MZN_CashAdvanceIssued'),
        'timeout' => 30,
        'top' => 1000,
    ],

    // Sementara, sampai UD02_BMT_SalesCashDesk terisi & nama field-nya dipastikan di Epicor (FDD 2.3):
    // pemetaan Sales ID -> CashDeskID. Format env: "sales1:Desk1,sales2:Desk2".
    // Ganti ke baca UD02 langsung begitu tabelnya siap -- lihat catatan di EpicorPettyCashDashboardSource.
    'sales_cash_desk_map' => collect(explode(',', (string) env('CASH_ADVANCE_DESK_MAP', 'rizki.pratama12:Rizki')))
        ->filter()
        ->mapWithKeys(function ($pair) {
            [$sales, $desk] = array_pad(explode(':', $pair, 2), 2, null);
            return [trim((string) $sales) => trim((string) $desk)];
        })
        ->filter()
        ->all(),

    // Nama kolom BAQ yang dicoba (berurutan, tanpa membedakan huruf besar-kecil). Nama REST BAQ biasanya Tabel_Field.
    'columns' => [
        'doc_key' => ['PCashDoc_SysRowID', 'SysRowID', 'DocKey'],
        'cash_desk_id' => ['PCashDoc_CashDeskID', 'CashDeskID'],
        'cash_desk_to' => ['PCashDoc_CashDeskIDTransfer', 'CashDeskIDTransfer', 'CashDeskTo'],
        'cash_desk_to_name' => ['DeskTo_Name', 'PCashDesk_Name', 'Name'],
        'reference_num' => ['PCashDoc_ReferenceNum', 'ReferenceNum'],
        'legal_number' => ['PCashDoc_LegalNumber', 'LegalNumber'],
        'apply_date' => ['PCashDoc_ApplyDate', 'ApplyDate'],
        'amount' => ['PCashDoc_CashAmt', 'PCashDoc_DocCashAmt', 'CashAmt', 'DocCashAmt', 'Amount'],
        'currency' => ['PCashDoc_CurrencyCode', 'CurrencyCode', 'Currency'],
        'recipient' => ['DeskTo_MobileAppUserID_c', 'PCashDesk_MobileAppUserID_c', 'MobileAppUserID_c', 'RecipientRef'],
    ],

    // Versi staging: Sales ID yang dianggap sudah terdaftar di UD02_BMT_SalesCashDesk (uji E-01, FDD skenario tes #2).
    'staging_desk_users' => array_values(array_filter(array_map('trim', explode(',', (string) env('CASH_ADVANCE_STAGING_DESK_USERS', 'rizki.pratama12'))))),

    // Dashboard Cash Advance (FDD Sales Mobile - Cash Advance v1.0, 26 Okt 2026) — menyusul setelah BAQ dikonfirmasi.
    'dashboard_baq' => [
        'summary' => env('CASH_ADVANCE_SUMMARY_BAQ', 'BMT_PettyCash_Summary'),
        'category' => env('CASH_ADVANCE_CATEGORY_BAQ', 'BMT_PettyCash_Category'),
        'docs' => env('CASH_ADVANCE_DOCS_BAQ', 'BMT_PettyCash_Docs'),
        'opr_type' => env('CASH_ADVANCE_OPRTYPE_BAQ', 'BMT_PettyCash_OprType'),
    ],

    // Nama kolom BAQ BMT_PettyCash_OprType yang dicoba (berurutan). Nama REST biasanya Tabel_Field.
    'opr_type_columns' => [
        'code' => ['PCashDeskOpr_OprTypeCode', 'PCashOprType_OprTypeCode', 'OprTypeCode'],
        'description' => ['PCashOprType_Description', 'Description'],
        'direction' => ['PCashOprType_Direction', 'Direction'],
        'enabled' => ['PCashDeskOpr_OprTypeEnabled', 'OprTypeEnabled'],
    ],
    // Operation Type baru di Epicor muncul di app paling lambat sekian detik.
    'opr_type_cache_seconds' => (int) env('CASH_ADVANCE_OPRTYPE_CACHE', 60),

    // Override ikon per Operation Type: 'KODE' => 'NamaIkonLucide' (daftar: lucide.dev/icons, tulis PascalCase).
    // Opsional. Tanpa entri di sini, ikon dipilih otomatis di app. Cukup deploy backend, tanpa build APK.
    'opr_type_icons' => [
        'BIAYA SEWA' => 'Car',
    ],
    // Pembayaran AR (ArPaymentForm) dikirim ke Epicor sebagai Cash Receipt lewat Petty Cash desk sales (Operation Type "Receipt Cust").
    'ar_receipt' => [
        'enabled' => filter_var(env('AR_RECEIPT_EPICOR_SYNC', false), FILTER_VALIDATE_BOOLEAN),
        'operation_type' => env('AR_RECEIPT_OPERATION_TYPE', 'Receipt Cust'),
        // false = pakai akun servis .env untuk semua langkah (hak akses Cash Receipt sales belum tentu ada)
        'use_sales_credentials' => filter_var(env('AR_RECEIPT_USE_SALES_CREDENTIALS', false), FILTER_VALIDATE_BOOLEAN),
        // Kolom di tabel customers yang menyimpan Customer ID Epicor (urut prioritas; yang tidak ada dilewati)
        'customer_id_columns' => ['epicor_cust_id', 'epicor_customer_id', 'cust_id', 'customer_code', 'code'],
    ],
];