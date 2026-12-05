<?php
// backend/app/Console/Commands/EpicorCekQuotes.php
namespace App\Console\Commands;

use App\Models\Quote;
use App\Services\Epicor\EpicorClient;
use Illuminate\Console\Command;
use Throwable;

class EpicorCekQuotes extends Command
{
    /**
     * php artisan epicor:cek-quotes 10050
     * Hanya membaca. Membandingkan Quote di Epicor (QuoteNum >= dari) dengan Quote di database lokal.
     */
    protected $signature = 'epicor:cek-quotes {from=10050 : QuoteNum awal yang dibandingkan}';

    protected $description = 'Baca saja: Quote Epicor mulai nomor tertentu vs Quote lokal, untuk menemukan Quote yang hanya ada di salah satunya';

    public function handle(EpicorClient $client): int
    {
        $from = (int) $this->argument('from');

        try {
            $obj = $client->callService('Erp.BO.QuoteSvc', 'GetList', [
                'whereClause' => "QuoteNum >= {$from}",
                'pageSize' => 200,
                'absolutePage' => 1,
            ])['returnObj'] ?? [];
        } catch (Throwable $e) {
            $this->error($e->getMessage());

            return self::FAILURE;
        }

        $rows = [];
        foreach ($obj as $value) {
            if (is_array($value) && isset($value[0]) && is_array($value[0]) && array_key_exists('QuoteNum', $value[0])) {
                $rows = $value;
                break;
            }
        }
        usort($rows, fn($a, $b) => (int) $a['QuoteNum'] <=> (int) $b['QuoteNum']);

        $local = Quote::query()
            ->whereNotNull('epicor_quote_num')
            ->whereRaw('CAST(epicor_quote_num AS INTEGER) >= ?', [$from])
            ->with('lead:id,business_name,customer_code')
            ->get()
            ->keyBy(fn($q) => (int) $q->epicor_quote_num);

        $this->info("Epicor: " . count($rows) . " quote mulai {$from}");
        $seen = [];
        foreach ($rows as $r) {
            $num = (int) $r['QuoteNum'];
            $seen[$num] = true;
            $l = $local->get($num);
            $this->line(sprintf(
                '  %d  cust=%s  entry=%s  taskset=%s  %s',
                $num,
                $r['CustomerCustID'] ?? $r['CustID'] ?? $r['CustNum'] ?? '?',
                substr((string) ($r['EntryDate'] ?? $r['DateQuoted'] ?? '-'), 0, 19),
                $r['TaskSetID'] ?? '-',
                $l ? "LOKAL: lead_id={$l->lead_id} " . ($l->lead->business_name ?? '-') . " dibuat={$l->created_at}" : 'TIDAK ADA di lokal'
            ));
        }

        $onlyLocal = $local->keys()->reject(fn($n) => isset($seen[$n]));
        $this->info('Hanya di lokal, tidak terbaca di Epicor: ' . $onlyLocal->count());
        foreach ($onlyLocal as $n) {
            $this->line("  {$n}");
        }

        return self::SUCCESS;
    }
}