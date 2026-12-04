<?php
// backend/config/epicor_customer.php

return [
    // Nilai bawaan untuk Customer baru di Epicor (kolom Customer yang ikut dikirim).
    'defaults' => [
        'CountryNum' => 1,
        'TermsCode' => env('EPICOR_CUSTOMER_TERMS', '30D'),
        'TerritoryID' => env('EPICOR_CUSTOMER_TERRITORY', 'JBD01'),
    ],

    // Plant untuk konteks sesi (header CallSettings), bukan kolom Customer.
    'plant' => env('EPICOR_CUSTOMER_PLANT', 'MfgSys'),
    'customer_type' => env('EPICOR_CUSTOMER_TYPE', 'PRO'),
];