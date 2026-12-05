<?php

namespace App\Console\Commands;

use App\Models\Customer;
use App\Services\Epicor\EpicorClient;
use App\Services\Epicor\EpicorCustomerService;
use Illuminate\Console\Command;
use Throwable;

class EpicorCekCustomer extends Command
{
    /**
     * php artisan epicor:cek-customer CUST-3729 TESQ01
     * Hanya membaca. Tidak mengubah apa pun di Epicor maupun di database lokal.
     */
    protected $signature = 'epicor:cek-customer {codes?* : Customer ID di Epicor (huruf besar/kecil tidak dibedakan)} {--hold : tampilkan customer berstatus Credit Hold di Epicor, dibandingkan dengan data lokal}';

    protected $description = 'Baca saja: bandingkan data satu customer di database lokal, di Epicor, dan di BAQ sinkron';

    private const LOCAL = ['id', 'customer_code', 'name', 'address', 'kecamatan', 'kelurahan', 'postal_code', 'salesperson_id', 'salesperson_name', 'territory', 'credit_hold', 'nik_pic', 'customer_type', 'epicor_customer_num', 'sync_status'];

    private const EPICOR = ['CustID', 'CustNum', 'Name', 'Address1', 'Address2', 'Address3', 'City', 'State', 'Zip', 'SalesRepCode', 'TerritoryID', 'CreditHold', 'CustomerType', 'GroupCode', 'TaxPayerID'];

    private function listHold(EpicorClient $client): void
    {
        $this->info('Customer Credit Hold = true di Epicor (BAQ sinkron)');

        try {
            $rows = $client->getBaq((string) config('services.epicor.customer_baq', 'zIWCustomer'), 'Customer_CreditHold eq true');
        } catch (Throwable $e) {
            $this->error($e->getMessage());

            return;
        }

        foreach (array_slice($rows, 0, 30) as $r) {
            $code = (string) ($r['Customer_CustID'] ?? '');
            $local = Customer::whereRaw('upper(customer_code) = ?', [mb_strtoupper($code)])->first();
            $this->line(sprintf('  %-12s %-30s lokal credit_hold=%s', $code, mb_substr((string) ($r['Customer_Name'] ?? ''), 0, 30), $local ? json_encode((bool) $local->credit_hold) : 'tidak ada'));
        }
        $this->line('  total di Epicor: ' . count($rows));
        $this->newLine();
    }

    public function handle(EpicorClient $client, EpicorCustomerService $svc): int
    {
        if ($this->option('hold')) {
            $this->listHold($client);
        }

        foreach ((array) $this->argument('codes') as $code) {
            $code = trim((string) $code);
            $this->info("=== {$code}");

            $local = Customer::whereRaw('upper(customer_code) = ?', [mb_strtoupper($code)])->first();
            $this->line('Lokal:');
            if (! $local) {
                $this->line('  tidak ada');
            } else {
                foreach (self::LOCAL as $k) {
                    $this->line(sprintf('  %-20s %s', $k, json_encode($local->{$k}, JSON_UNESCAPED_UNICODE)));
                }
            }

            try {
                $found = $svc->findByCustId($code);
                $row = $found ? $client->getCustomerByID((int) $found['CustNum']) : null;
            } catch (Throwable $e) {
                $this->error($e->getMessage());

                continue;
            }

            $this->line('Epicor (Customer Entry):');
            if (! $row) {
                $this->line('  tidak ada');
            } else {
                foreach (self::EPICOR as $k) {
                    $this->line(sprintf('  %-20s %s', $k, json_encode($row[$k] ?? null, JSON_UNESCAPED_UNICODE)));
                }
                foreach ($row as $k => $v) {
                    if (str_ends_with((string) $k, '_c') && $v !== null && $v !== '' && $v !== 0 && $v !== false) {
                        $this->line(sprintf('  %-20s %s   (UD)', $k, json_encode($v, JSON_UNESCAPED_UNICODE)));
                    }
                }
            }

            try {
                $baq = $client->getBaq((string) config('services.epicor.customer_baq', 'zIWCustomer'), "Customer_CustID eq '" . str_replace("'", "''", $code) . "'");
            } catch (Throwable $e) {
                $this->error('BAQ: ' . $e->getMessage());

                continue;
            }

            $this->line('BAQ sinkron (' . count($baq) . ' baris):');
            if ($baq !== []) {
                $this->line('  kolom: ' . implode(', ', array_keys($baq[0])));
                foreach (['Customer_Address2', 'Customer_Address3', 'Customer_TerritoryID', 'Customer_SalesRepCode', 'SalesRep_Name', 'Customer_CreditHold', 'Customer_NIKNum_c'] as $k) {
                    $this->line(sprintf('  %-22s %s', $k, array_key_exists($k, $baq[0]) ? json_encode($baq[0][$k], JSON_UNESCAPED_UNICODE) : '(kolom tidak ada di BAQ)'));
                }
            }
        }

        return self::SUCCESS;
    }
}