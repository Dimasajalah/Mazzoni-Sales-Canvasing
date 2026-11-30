<?php
//backend/config/cors.php
return [

    /*
    |--------------------------------------------------------------------------
    | Cross-Origin Resource Sharing (CORS) Configuration
    |--------------------------------------------------------------------------
    */

    'paths' => ['api/*', 'sanctum/csrf-cookie'],

    'allowed_methods' => ['*'],

    'allowed_origins' => [
        env('FRONTEND_URL', 'http://localhost:5173'),
        'http://127.0.0.1:5173',
        'http://localhost:5173',
        'http://localhost',        // ganti dari https://localhost
        'capacitor://localhost',
    ],

    // Dev lokal: terima IP Wi-Fi apa pun (laptop pindah-pindah jaringan) selama portnya 5173 --
    // jangan dipakai polanya buat production, cuma supaya `npm run dev` bisa diakses dari HP/emulator
    // di jaringan mana pun tanpa perlu update IP manual tiap ganti Wi-Fi.
    'allowed_origins_patterns' => [
        '#^http://\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}:5173$#',
    ],

    'allowed_headers' => ['*'],

    'exposed_headers' => [],

    'max_age' => 0,

    'supports_credentials' => true,

];
