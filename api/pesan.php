<?php
// Menerima pesanan + bukti transfer DP, lalu mencatatnya ke katalog pesanan.
declare(strict_types=1);
header('Content-Type: application/json; charset=utf-8');
header('X-Content-Type-Options: nosniff');

$cfg = require __DIR__ . '/../config.php';
require_once __DIR__ . '/../sheets.php';
date_default_timezone_set($cfg['timezone']);

// Hitung huruf tanpa bergantung pada ekstensi mbstring (tidak ada di semua hosting)
function panjang(string $s): int { return (int)preg_match_all('/./su', $s); }

function gagal(int $kode, string $pesan): void {
    http_response_code($kode);
    echo json_encode(['ok' => false, 'error' => $pesan], JSON_UNESCAPED_UNICODE);
    exit;
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') gagal(405, 'Metode tidak diizinkan.');
if (!empty($_POST['website'])) gagal(400, 'Permintaan ditolak.'); // honeypot anti-bot

// Jadwal PO
$now = new DateTime('now');
if ($now < new DateTime($cfg['po_buka']))  gagal(403, 'PO belum dibuka.');
if ($now > new DateTime($cfg['po_tutup'])) gagal(403, 'PO sudah ditutup.');

// Validasi isian
$nama    = trim((string)($_POST['nama'] ?? ''));
$wa      = preg_replace('/[^0-9+]/', '', (string)($_POST['wa'] ?? ''));
$desain  = (string)($_POST['desain'] ?? '');
$lengan  = (string)($_POST['lengan'] ?? '');
$ukuran  = (string)($_POST['ukuran'] ?? '');
$jumlah  = (int)($_POST['jumlah'] ?? 0);
$catatan = trim((string)($_POST['catatan'] ?? ''));

if ($nama === '' || panjang($nama) > 80)              gagal(422, 'Nama lengkap wajib diisi (maks. 80 huruf).');
if (!preg_match('/^\+?[0-9]{8,15}$/', $wa))             gagal(422, 'Nomor WhatsApp tidak valid.');
if (!in_array($desain, $cfg['desain'], true))           gagal(422, 'Desain tidak valid.');
if (!isset($cfg['harga'][$lengan]))                     gagal(422, 'Pilihan lengan tidak valid.');
if (!in_array($ukuran, $cfg['ukuran'], true))           gagal(422, 'Ukuran tidak valid.');
if ($jumlah < 1 || $jumlah > 100)                       gagal(422, 'Jumlah harus 1 sampai 100.');
if (panjang($catatan) > 300)                          gagal(422, 'Catatan maksimal 300 huruf.');

// Validasi bukti transfer
if (!isset($_FILES['bukti']) || $_FILES['bukti']['error'] === UPLOAD_ERR_NO_FILE) gagal(422, 'Bukti transfer DP wajib diunggah.');
$f = $_FILES['bukti'];
if ($f['error'] === UPLOAD_ERR_INI_SIZE || $f['error'] === UPLOAD_ERR_FORM_SIZE) gagal(413, 'Ukuran gambar terlalu besar (maks. 5 MB).');
if ($f['error'] !== UPLOAD_ERR_OK || !is_uploaded_file($f['tmp_name'])) gagal(400, 'Upload bukti transfer gagal, coba lagi.');
if ($f['size'] > $cfg['max_upload']) gagal(413, 'Ukuran gambar terlalu besar (maks. 5 MB).');

$mime = (new finfo(FILEINFO_MIME_TYPE))->file($f['tmp_name']);
$ekstensi = ['image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp'][$mime] ?? null;
if ($ekstensi === null || @getimagesize($f['tmp_name']) === false) gagal(415, 'Bukti transfer harus berupa gambar JPG, PNG, atau WebP.');

if (!is_dir($cfg['upload_dir']) && !mkdir($cfg['upload_dir'], 0755, true)) gagal(500, 'Folder upload tidak bisa dibuat.');
$namaFile = date('ymd-His') . '-' . bin2hex(random_bytes(5)) . '.' . $ekstensi;
if (!move_uploaded_file($f['tmp_name'], $cfg['upload_dir'] . '/' . $namaFile)) gagal(500, 'Bukti transfer gagal disimpan.');

// Catat ke katalog (dikunci agar nomor pesanan tidak bentrok)
$dir = dirname($cfg['data_file']);
if (!is_dir($dir)) mkdir($dir, 0755, true);
$fh = fopen($cfg['data_file'], 'c+');
if (!$fh || !flock($fh, LOCK_EX)) { @unlink($cfg['upload_dir'] . '/' . $namaFile); gagal(500, 'Katalog pesanan tidak bisa dibuka.'); }

$isi = stream_get_contents($fh);
$katalog = $isi !== '' && $isi !== false ? json_decode($isi, true) : [];
if (!is_array($katalog)) $katalog = [];

$tgl = date('ymd');
$urut = 1;
foreach ($katalog as $p) if (strpos($p['no'] ?? '', "BD-$tgl-") === 0) $urut++;
$no = sprintf('BD-%s-%03d', $tgl, $urut);

$harga = $cfg['harga'][$lengan];
$total = $harga * $jumlah;
$pesanan = [
    'no'      => $no,
    'waktu'   => date('c'),
    'nama'    => $nama,
    'wa'      => $wa,
    'desain'  => $desain,
    'lengan'  => $lengan,
    'ukuran'  => $ukuran,
    'jumlah'  => $jumlah,
    'harga'   => $harga,
    'total'   => $total,
    'dp'      => $cfg['dp'],
    'sisa'    => max(0, $total - $cfg['dp']),
    'catatan' => $catatan,
    'bukti'   => $namaFile,
    'status'  => 'Menunggu verifikasi',
];
$katalog[] = $pesanan;

ftruncate($fh, 0);
rewind($fh);
fwrite($fh, json_encode($katalog, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT));
fflush($fh);
flock($fh, LOCK_UN);
fclose($fh);

// Simpan lokal terlebih dahulu; kegagalan Google Sheets tidak menghilangkan pesanan.
$sync = sheets_kirim($cfg, $pesanan);

echo json_encode([
    'ok'    => true,
    'no'    => $no,
    'tgl'   => date('j') . ' ' . ['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'][(int)date('n') - 1] . ' ' . date('Y, H.i') . ' WIB',
    'harga' => $harga,
    'total' => $total,
    'sisa'  => $pesanan['sisa'],
    'sheets_synced' => $sync['ok'],
], JSON_UNESCAPED_UNICODE);
