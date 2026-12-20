<?php
// ====== PENGATURAN MERCHANDISE BADRIDDUJA ======
// Ganti password admin sebelum web dipublikasikan.
// Selama masih "GANTI_PASSWORD_INI", halaman admin menolak login.
return [
    'admin_password' => 'GANTI_PASSWORD_INI',

    // Integrasi Google Sheets: isi setelah deploy Apps Script sebagai Web App.
    'google_sheets_webapp_url' => 'https://script.google.com/macros/s/AKfycbxEjg0-ATeQmgKO8cV4GWdeGgcXj9JW2OqKNd35KvBmYYWHBI6JU9hTiJDTmcikj3H4/exec',
    'google_sheets_token' => 'ISI_TOKEN_RAHASIA_YANG_SAMA_DENGAN_APPS_SCRIPT',

    // Jadwal PO (zona waktu WIB) - samakan dengan script.js
    'timezone'  => 'Asia/Jakarta',
    'po_buka'   => '2026-12-20 00:00:00',
    'po_tutup'  => '2027-01-13 23:00:00',

    // Harga & DP (dihitung ulang di server, tidak percaya data dari browser)
    'harga'     => ['Pendek' => 95000, 'Panjang' => 105000],
    'dp'        => 50000,
    'desain'    => ['Badridduja Art', 'Badridduja 1967'],
    'ukuran'    => ['S', 'M', 'L', 'XL', 'XXL'],

    // Upload bukti transfer
    'max_upload' => 5 * 1024 * 1024, // 5 MB
    'data_file'  => __DIR__ . '/data/katalog.json',
    'upload_dir' => __DIR__ . '/uploads/bukti',
];
