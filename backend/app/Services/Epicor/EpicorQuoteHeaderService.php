<?php
// backend/app/Services/Epicor/EpicorQuoteHeaderService.php

namespace App\Services\Epicor;

use App\Models\Quote;
use App\Services\QuoteService;
use Carbon\Carbon;
use Illuminate\Support\Facades\Log;
use Illuminate\Validation\ValidationException;
use RuntimeException;
use Throwable;

/**
 * Save Quote Header (FDD 4.5): PO, Terms, Due, Follow Up, Expires, Comment Quote
 * dikirim ke Epicor QuoteHed. Hanya untuk Quote yang punya epicor_quote_num.
 */
class EpicorQuoteHeaderService
{
    /** kolom lokal => field QuoteHed (teks) */
    private const TEXT_MAP = [
        'customer_po' => 'PONum',
        'payment_term' => 'TermsCode',
        'notes' => 'QuoteComment',
    ];

    /** kolom lokal => field QuoteHed (tanggal) */
    private const DATE_MAP = [
        'due_date' => 'DueDate',
        'follow_up_date' => 'FollowUpDate',
    ];

    public function __construct(private readonly EpicorClient $client) {}

    public function push(Quote $quote, array $data): void
    {
        if (blank($quote->epicor_quote_num)) {
            return;
        }

        try {
            if (filled($data['primary_rep_code'] ?? null)) {
                $this->setPrimaryRep((int) $quote->epicor_quote_num, (string) $data['primary_rep_code']);
            }
            $ds = $this->client->callService('Erp.BO.QuoteSvc', 'GetByID', [
                'quoteNum' => (int) $quote->epicor_quote_num,
            ])['returnObj'] ?? null;

            if (empty($ds['QuoteHed'][0])) {
                throw new RuntimeException('Quote ' . $quote->epicor_quote_num . ' tidak ditemukan di Epicor.');
            }

            $row = $ds['QuoteHed'][0];
            // FDD 4.8 B03/B06: Quoted dicentang dan Quote belum Quoted di Epicor -> wajib ada Changes.
            $quoteNow = (bool) ($data['quoted'] ?? false) && ! ($row['Quoted'] ?? false);
            if ($quoteNow && blank($data['change_description'] ?? null)) {
                throw ValidationException::withMessages([
                    'change_description' => ['Quote ditandai Quoted. Tulis perubahan dari versi sebelumnya (Changes).'],
                ]);
            }
            $changed = false;

            foreach (self::TEXT_MAP as $local => $epicor) {
                if (array_key_exists($local, $data)) {
                    $row[$epicor] = (string) ($data[$local] ?? '');
                    $changed = true;
                }
            }

            foreach (self::DATE_MAP as $local => $epicor) {
                if (filled($data[$local] ?? null)) {
                    $row[$epicor] = Carbon::parse($data[$local])->format('Y-m-d\T00:00:00');
                    $changed = true;
                }
            }

                if (! $quoteNow && filled($data['change_description'] ?? null)) {
                $row['ChangeDescription'] = (string) $data['change_description'];
                $changed = true;
            }

            if ($changed) {
                $row['RowMod'] = 'U';
                $ds['QuoteHed'][0] = $row;
                $this->client->callService('Erp.BO.QuoteSvc', 'Update', ['ds' => $ds]);
            }

            if ($quoteNow) {
                $this->markQuoted((int) $quote->epicor_quote_num, trim((string) $data['change_description']));
            }
            } catch (ValidationException $e) {
                throw $e;
            } catch (Throwable $e) {
            if (str_contains($e->getMessage(), 'Change Description required')) {
                throw ValidationException::withMessages([
                    'change_description' => ['Quote sudah Quoted. Tulis alasan perubahan (Changes).'],
                ]);
            }

            Log::error('Save Quote Header: gagal mengirim ke Epicor', [
                'quote_id' => $quote->id,
                'epicor_quote_num' => $quote->epicor_quote_num,
                'error' => $e->getMessage(),
            ]);

            throw ValidationException::withMessages([
                'quote' => ['Gagal menyimpan Quote Header ke Epicor. ' . $e->getMessage()],
            ]);
        }
    }

    
    /** FDD 4.8 B03/B06: tandai Quoted di Epicor (GetQuotedInfo + ChangeDescription); Epicor mengisi DateQuoted dan Expires. */
    private function markQuoted(int $num, string $why): void
    {
        $svc = 'Erp.BO.QuoteSvc';
        $ds = $this->client->callService($svc, 'GetByID', ['quoteNum' => $num])['returnObj'];
        $orig = $ds['QuoteHed'][0];
        $mod = $orig;
        $mod['Quoted'] = true;
        $mod['RowMod'] = 'U';
        $ds['QuoteHed'] = [$orig, $mod];

        $info = $this->client->callService($svc, 'GetQuotedInfo', ['ds' => $ds])['parameters']['ds'];
        $i = count($info['QuoteHed']) - 1;
        $info['QuoteHed'][$i]['ChangeDescription'] = $why;
        $info['QuoteHed'][$i]['RowMod'] = 'U';
        $this->client->callService($svc, 'Update', ['ds' => $info]);
    }

    /** Ganti Primary Salesperson di Epicor: tambah baris SalesRep bila belum ada, lalu hanya satu baris yang PrimeRep. */
    private function setPrimaryRep(int $num, string $code): void
    {
        $name = app(EpicorSalesRepService::class)->nameOf($code);
        if ($name === null) {
            throw ValidationException::withMessages(['primary_rep_code' => ['Salesperson tidak ditemukan di Epicor.']]);
        }

        $svc = 'Erp.BO.QuoteSvc';
        $ds = $this->client->callService($svc, 'GetByID', ['quoteNum' => $num])['returnObj'];

        if (! collect($ds['QSalesRP'] ?? [])->contains('SalesRepCode', $code)) {
            $new = $this->client->callService($svc, 'GetNewQSalesRP', ['ds' => $ds, 'quoteNum' => $num])['parameters']['ds'];
            $i = count($new['QSalesRP']) - 1;
            $new['QSalesRP'][$i] = array_merge($new['QSalesRP'][$i], [
                'SalesRepCode' => $code,
                'Name' => $name,
                'SalesRepCodeName' => $name,
                'RoleCode' => 'SALES',
                'PrimeRep' => true,
                'RowMod' => 'A',
            ]);
            $this->client->callService($svc, 'Update', ['ds' => $new]);
            $ds = $this->client->callService($svc, 'GetByID', ['quoteNum' => $num])['returnObj'];
        }

        $dirty = false;
        foreach ($ds['QSalesRP'] as $k => $r) {
            $want = $r['SalesRepCode'] === $code;
            if ((bool) $r['PrimeRep'] !== $want) {
                $ds['QSalesRP'][$k]['PrimeRep'] = $want;
                $ds['QSalesRP'][$k]['RowMod'] = 'U';
                $dirty = true;
            }
        }
        if ($dirty) {
            $this->client->callService($svc, 'Update', ['ds' => $ds]);
        }
    }

    /**
     * Baca balik header Quote dari Epicor ke Quote lokal (Terms, Open, Due, Follow Up, Quoted Date, Expires).
     * Gagal baca tidak membatalkan proses pemanggil.
     */
    public function pull(Quote $quote): void
    {
        if (blank($quote->epicor_quote_num)) {
            return;
        }

        try {
            $ds = $this->client->callService('Erp.BO.QuoteSvc', 'GetByID', [
                'quoteNum' => (int) $quote->epicor_quote_num,
            ])['returnObj'] ?? null;

            $row = $ds['QuoteHed'][0] ?? null;

            if (! $row) {
                return;
            }

            $date = fn($v) => filled($v) ? Carbon::parse($v)->toDateString() : null;

            $values = [
                'entry_date' => $date($row['EntryDate'] ?? null),
                'due_date' => $date($row['DueDate'] ?? null),
                'follow_up_date' => $date($row['FollowUpDate'] ?? null),
                'expires_at' => $date($row['ExpirationDate'] ?? null),
                'quoted_at' => $date($row['DateQuoted'] ?? null),
            ];

            if (in_array($row['TermsCode'] ?? null, QuoteService::PAYMENT_TERMS, true)) {
                $values['payment_term'] = $row['TermsCode'];
            }

            // Primary Salesperson (4.5 B11 / 4.6 B01): baris QSalesRP yang PrimeRep.
            $prime = collect($ds['QSalesRP'] ?? [])->firstWhere('PrimeRep', true);
            $values['primary_rep_code'] = $prime['SalesRepCode'] ?? null;
            $values['primary_rep_name'] = $prime['Name'] ?? null;

            // Need by / Ship by (4.6 B03): tanggal paling awal dari baris Quote di Epicor.
            $lines = collect($ds['QuoteDtl'] ?? []);
            $values['need_by_date'] = $date($lines->pluck('NeedByDate')->filter()->min());
            $values['ship_by_date'] = $date($lines->pluck('ReqShipDate')->filter()->min());

            $quote->forceFill($values)->save();
        } catch (Throwable $e) {
            Log::warning('Baca balik Quote Header dari Epicor gagal', [
                'quote_id' => $quote->id,
                'epicor_quote_num' => $quote->epicor_quote_num,
                'error' => $e->getMessage(),
            ]);
        }
    }
}
