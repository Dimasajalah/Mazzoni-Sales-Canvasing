<?php
// backend/app/Console/Commands/EpicorTestCreateQuote.php
namespace App\Console\Commands;

use App\Services\Epicor\EpicorClient;
use Illuminate\Console\Command;
use Throwable;

class EpicorTestCreateQuote extends Command
{
    /**
     * php artisan epicor:test-create-quote 56            (pratinjau saja, tidak menyimpan)
     * php artisan epicor:test-create-quote 56 --confirm  (benar-benar membuat Quote di Epicor)
     */
    protected $signature = 'epicor:test-create-quote
    {custId : Customer.CustID di Epicor (mis. Cust-3729)}
                            {--task-set= : TaskSetID; kosong = pakai default Epicor}
                            {--event-seq=1 : MktgEvntSeq (1 = Mandalika pada Campaign DEFAULT)}
                            {--confirm : Benar-benar simpan Quote di Epicor (tanpa ini hanya pratinjau)}';

    protected $description = 'Uji: buat satu Quote Lead di Epicor lewat Erp.BO.QuoteSvc (GetNewQuoteHed lalu Update)';

    public function handle(EpicorClient $client): int
    {
        $custId = (string) $this->argument('custId');

        try {
            $new = $client->callService('Erp.BO.QuoteSvc', 'GetNewQuoteHed', ['ds' => []]);
            $ds = $new['parameters']['ds'] ?? null;

            if (! is_array($ds) || empty($ds['QuoteHed'][0])) {
                $this->error('GetNewQuoteHed tidak mengembalikan baris QuoteHed.');

                return self::FAILURE;
            }

            // Customer dipilih lewat ID; Epicor lalu mengisi CustNum, nama, Terms, Bill To, dsb (method AfterChange).
            $ds['QuoteHed'][0]['CustomerCustID'] = $custId;
            $changed = $client->callService('Erp.BO.QuoteSvc', 'QuoteHedCustomerCustIDAfterChange', ['ds' => $ds]);
            $ds = $changed['parameters']['ds'] ?? $ds;
            // Quote wajib punya Marketing Event; OnChangeMktgCamp mengisinya dari Campaign (DEFAULT).
            $changed = $client->callService('Erp.BO.QuoteSvc', 'OnChangeMktgCamp', [
                'mktgCampID' => $ds['QuoteHed'][0]['MktgCampaignID'] ?? 'DEFAULT',
                'ds' => $ds,
            ]);
            $ds = $changed['parameters']['ds'] ?? $ds;
            // Marketing Event wajib valid saat Update; 1 = Mandalika (acuan Quote 10022).
            $ds['QuoteHed'][0]['MktgEvntSeq'] = (int) $this->option('event-seq');
            $ds['QuoteHed'][0]['RowMod'] = 'A';
            if (filled($this->option('task-set'))) {
                $ds['QuoteHed'][0]['TaskSetID'] = (string) $this->option('task-set');
            }

            $row = $ds['QuoteHed'][0];
            $this->info('Quote Header yang akan dikirim:');
            foreach (['QuoteNum', 'CustNum', 'CurrentStage', 'TaskSetID', 'TerritoryID', 'TermsCode', 'CurrencyCode', 'DueDate', 'MktgCampaignID', 'MktgEvntSeq'] as $key) {
                $this->line(sprintf('  %-14s %s', $key, json_encode($row[$key] ?? null)));
            }

            if (! $this->option('confirm')) {
                $this->warn('Pratinjau saja, belum disimpan. Tambahkan --confirm untuk membuat Quote di Epicor.');

                return self::SUCCESS;
            }

            $saved = $client->callService('Erp.BO.QuoteSvc', 'Update', ['ds' => $ds]);
            $out = $saved['parameters']['ds'] ?? [];
            $head = $out['QuoteHed'][0] ?? [];

            $this->newLine();
            $this->info('Quote tersimpan di Epicor:');
            foreach (['QuoteNum', 'CustNum', 'CurrentStage', 'TaskSetID', 'TerritoryID', 'TermsCode', 'ActiveTaskID'] as $key) {
                $this->line(sprintf('  %-14s %s', $key, json_encode($head[$key] ?? null)));
            }

            $counts = [];
            foreach ($out as $table => $rows) {
                if (is_array($rows) && count($rows) > 0) {
                    $counts[] = $table . '=' . count($rows);
                }
            }
            $this->line('Tabel berisi baris: ' . ($counts ? implode(', ', $counts) : '-'));

            return self::SUCCESS;
        } catch (Throwable $e) {
            $this->error($e->getMessage());

            return self::FAILURE;
        }
    }
}
