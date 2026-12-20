<?php
// Sinkronisasi server-to-server ke Google Apps Script. URL dan token tidak pernah dikirim ke browser.
declare(strict_types=1);

function sheets_kirim(array $cfg, array $pesanan): array {
    $url = trim((string)($cfg['google_sheets_webapp_url'] ?? ''));
    $token = trim((string)($cfg['google_sheets_token'] ?? ''));
    if ($url === '' || $token === '') return ['ok' => false, 'message' => 'Google Sheets belum dikonfigurasi.'];

    $payload = json_encode(['token' => $token, 'action' => 'upsert', 'order' => $pesanan], JSON_UNESCAPED_UNICODE);
    if ($payload === false) return ['ok' => false, 'message' => 'Data pesanan tidak dapat disiapkan.'];

    $body = false;
    if (function_exists('curl_init')) {
        $ch = curl_init($url);
        curl_setopt_array($ch, [
            CURLOPT_POST => true,
            CURLOPT_POSTFIELDS => $payload,
            CURLOPT_HTTPHEADER => ['Content-Type: application/json'],
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_FOLLOWLOCATION => true,
            // Biarkan cURL mengikuti redirect Google secara normal. Apps Script memproses POST pada URL /exec.
            CURLOPT_MAXREDIRS => 5,
            CURLOPT_CONNECTTIMEOUT => 8,
            CURLOPT_TIMEOUT => 20,
        ]);
        $body = curl_exec($ch);
        $error = curl_error($ch);
        $http = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);
        if ($body === false) return ['ok' => false, 'message' => 'Koneksi gagal: ' . $error];
        if ($http < 200 || $http >= 300) return ['ok' => false, 'message' => 'Google mengembalikan HTTP ' . $http];
    } else {
        $context = stream_context_create(['http' => [
            'method' => 'POST',
            'header' => "Content-Type: application/json\r\n",
            'content' => $payload,
            'timeout' => 20,
            'ignore_errors' => true,
            'follow_location' => 1,
            'max_redirects' => 5,
        ]]);
        $body = @file_get_contents($url, false, $context);
        if ($body === false) return ['ok' => false, 'message' => 'Tidak dapat terhubung ke Google Sheets.'];
    }

    $hasil = json_decode((string)$body, true);
    if (is_array($hasil) && !empty($hasil['ok'])) return ['ok' => true, 'message' => 'Tersinkron ke Google Sheets.'];
    return ['ok' => false, 'message' => is_array($hasil) ? (string)($hasil['error'] ?? 'Respons Google Sheets tidak valid.') : 'Respons Google Sheets tidak dapat dibaca.'];
}
