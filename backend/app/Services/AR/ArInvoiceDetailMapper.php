<?php
// backend/app/Services/AR/ArInvoiceDetailMapper.php

namespace App\Services\AR;

/**
 * Mengubah respons GetByID (InvcHead, InvcDtl, InvcTax) menjadi nilai untuk tabel invoices dan ar_invoice_lines.
 * Murni logika: tidak membaca atau menulis database dan tidak memanggil jaringan.
 */
class ArInvoiceDetailMapper
{
    /**
     * @param  array<string, mixed>  $data  isi returnObj dari GetByID
     * @return array{invoice: array<string, mixed>, lines: array<int, array<string, mixed>>}
     */
    public function map(array $data): array
    {
        $head = $data['InvcHead'][0] ?? [];

        $taxByLine = [];
        foreach ($data['InvcTax'] ?? [] as $tax) {
            $no = (int) ($tax['InvoiceLine'] ?? 0);
            $taxByLine[$no] = ($taxByLine[$no] ?? 0) + (float) ($tax['TaxAmt'] ?? 0);
        }

        $lines = [];
        $orders = [];

        foreach ($data['InvcDtl'] ?? [] as $i => $d) {
            $lineNo = (int) ($d['InvoiceLine'] ?? ($i + 1));
            $orderNum = (int) ($d['OrderNum'] ?? 0);
            $packNum = (int) ($d['PackNum'] ?? 0);

            if ($orderNum > 0) {
                $orders[$orderNum] = (string) $orderNum;
            }

            $lines[] = [
                'line_no' => $lineNo,
                'part_num' => $this->text($d['PartNum'] ?? null),
                'description' => $this->text($d['LineDesc'] ?? null) ?? $this->text($d['PartNumPartDescription'] ?? null),
                'quantity' => (float) ($d['SellingShipQty'] ?? 0),
                'uom' => $this->text($d['SalesUM'] ?? null) ?? $this->text($d['IUM'] ?? null),
                'unit_price' => (float) ($d['UnitPrice'] ?? 0),
                'amount' => (float) ($d['ExtPrice'] ?? 0),
                'so_ref' => $orderNum > 0
                    ? sprintf('SO %d / %d / %d', $orderNum, (int) ($d['OrderLine'] ?? 0), (int) ($d['OrderRelNum'] ?? 0))
                    : null,
                'packing_slip' => $packNum > 0
                    ? sprintf('%d / %d', $packNum, (int) ($d['PackLine'] ?? 0))
                    : null,
                'group_name' => $this->text($d['ProdCodeDescription'] ?? null) ?? $this->text($d['ProdCode'] ?? null),
                'discount_pct' => (float) ($d['DiscountPercent'] ?? 0),
                'discount_amount' => (float) ($d['Discount'] ?? 0),
                'tax_amount' => round($taxByLine[$lineNo] ?? 0, 2),
            ];
        }

        return [
            'invoice' => [
                'legal_number' => $this->text($head['LegalNumber'] ?? null),
                'invoice_type' => $this->text($head['InvoiceTypeDesc'] ?? null) ?? $this->text($head['InvoiceType'] ?? null),
                'terms' => $this->text($head['TermsCodeDescription'] ?? null) ?? $this->text($head['TermsCode'] ?? null),
                'currency' => $this->text($head['CurrencyCode'] ?? null),
                'bill_to_code' => $this->text($head['BTCustID'] ?? null),
                'bill_to_address' => $this->address($head),
                'sales_order' => $orders === [] ? null : implode(', ', $orders),
            ],
            'lines' => $lines,
        ];
    }

    /** Alamat tagih dari Epicor tanpa baris kosong; baris pertama dibuang bila hanya mengulang nama customer. */
    private function address(array $head): ?string
    {
        $raw = (string) ($head['DisplayBillAddr'] ?? $head['SoldToAddressList'] ?? '');
        $name = mb_strtolower(trim((string) ($head['BTCustomerName'] ?? '')));
        $out = [];

        foreach (preg_split('/\r\n|\r|\n/', $raw) as $line) {
            $line = trim($line);

            if ($line === '') {
                continue;
            }
            if ($out === [] && mb_strtolower($line) === $name) {
                continue;
            }

            $out[] = $line;
        }

        return $out === [] ? null : implode("\n", $out);
    }

    private function text(mixed $value): ?string
    {
        if (! is_scalar($value)) {
            return null;
        }

        $text = trim((string) $value);

        return $text === '' ? null : $text;
    }
}