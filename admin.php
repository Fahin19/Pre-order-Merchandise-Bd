<?php
// Katalog Pesanan Kaos Badridduja (khusus admin)
declare(strict_types=1);
session_set_cookie_params(['httponly' => true, 'samesite' => 'Strict']);
session_start();

$cfg = require __DIR__ . '/config.php';
require_once __DIR__ . '/sheets.php';
date_default_timezone_set($cfg['timezone']);
const STATUS = ['Menunggu verifikasi', 'DP terverifikasi', 'Lunas', 'Dibatalkan'];

function h($s): string { return htmlspecialchars((string)$s, ENT_QUOTES, 'UTF-8'); }
function rp($n): string { return 'Rp' . number_format((int)$n, 0, ',', '.'); }
function baca(array $cfg): array {
    if (!is_file($cfg['data_file'])) return [];
    $d = json_decode((string)file_get_contents($cfg['data_file']), true);
    return is_array($d) ? $d : [];
}

// ---- Login / logout ----
$pwSiap = $cfg['admin_password'] !== 'GANTI_PASSWORD_INI' && $cfg['admin_password'] !== '';
$err = '';
if (isset($_GET['keluar'])) { session_destroy(); header('Location: admin.php'); exit; }
if (isset($_POST['login'])) {
    if (!$pwSiap) $err = 'Password admin belum diatur di config.php.';
    elseif (hash_equals($cfg['admin_password'], (string)$_POST['password'])) {
        session_regenerate_id(true);
        $_SESSION['admin'] = true;
        $_SESSION['csrf'] = bin2hex(random_bytes(16));
        header('Location: admin.php'); exit;
    } else { sleep(1); $err = 'Password salah.'; }
}
$masuk = !empty($_SESSION['admin']);

// ---- Tampilkan bukti transfer (hanya admin) ----
if (!$masuk && isset($_GET['bukti'])) { http_response_code(403); exit('Silakan login admin.'); }
if ($masuk && isset($_GET['bukti'])) {
    $nama = basename((string)$_GET['bukti']);
    $path = $cfg['upload_dir'] . '/' . $nama;
    if (!preg_match('/^[0-9A-Za-z\-]+\.(jpg|png|webp)$/', $nama) || !is_file($path)) { http_response_code(404); exit; }
    $mime = ['jpg' => 'image/jpeg', 'png' => 'image/png', 'webp' => 'image/webp'][pathinfo($nama, PATHINFO_EXTENSION)];
    header('Content-Type: ' . $mime);
    header('X-Content-Type-Options: nosniff');
    header('Cache-Control: private, max-age=86400');
    readfile($path); exit;
}

// ---- Ubah status ----
if ($masuk && isset($_POST['ubah_status'])) {
    if (!hash_equals($_SESSION['csrf'], (string)($_POST['csrf'] ?? ''))) { http_response_code(403); exit('Token tidak valid.'); }
    $no = (string)$_POST['no']; $st = (string)$_POST['status'];
    if (in_array($st, STATUS, true)) {
        $fh = fopen($cfg['data_file'], 'c+');
        if ($fh && flock($fh, LOCK_EX)) {
            $k = json_decode((string)stream_get_contents($fh), true) ?: [];
            $diubah = null;
            foreach ($k as &$p) if ($p['no'] === $no) { $p['status'] = $st; $diubah = $p; }
            unset($p);
            ftruncate($fh, 0); rewind($fh);
            fwrite($fh, json_encode($k, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT));
            fflush($fh); flock($fh, LOCK_UN); fclose($fh);
            if ($diubah) $_SESSION['sheets_notice'] = sheets_kirim($cfg, $diubah);
        }
    }
    header('Location: admin.php' . (isset($_GET['q']) ? '?q=' . urlencode($_GET['q']) : '')); exit;
}

// Sinkronisasi ulang semua pesanan lama / yang sebelumnya gagal terkirim.
if ($masuk && isset($_POST['sinkronkan_semua'])) {
    if (!hash_equals($_SESSION['csrf'], (string)($_POST['csrf'] ?? ''))) { http_response_code(403); exit('Token tidak valid.'); }
    $berhasil = 0; $gagal = 0;
    foreach (baca($cfg) as $pesanan) {
        $hasil = sheets_kirim($cfg, $pesanan);
        if ($hasil['ok']) $berhasil++; else $gagal++;
    }
    $_SESSION['sheets_notice'] = ['ok' => $gagal === 0, 'message' => "Sinkronisasi selesai: {$berhasil} berhasil, {$gagal} gagal."];
    header('Location: admin.php'); exit;
}

// ---- Ekspor CSV ----
if ($masuk && isset($_GET['csv'])) {
    header('Content-Type: text/csv; charset=utf-8');
    header('Content-Disposition: attachment; filename="katalog-pesanan-badridduja-' . date('Ymd') . '.csv"');
    $o = fopen('php://output', 'w');
    fwrite($o, "\xEF\xBB\xBF");
    fputcsv($o, ['No Pesanan', 'Waktu', 'Nama', 'WhatsApp', 'Desain', 'Lengan', 'Ukuran', 'Jumlah', 'Harga Satuan', 'Total', 'DP', 'Sisa', 'Catatan', 'Status', 'File Bukti']);
    foreach (baca($cfg) as $p) {
        // cegah formula injection di Excel
        $aman = fn($v) => preg_match('/^[=+\-@]/', (string)$v) ? "'" . $v : $v;
        fputcsv($o, [$p['no'], $p['waktu'], $aman($p['nama']), '="' . $p['wa'] . '"', $p['desain'], $p['lengan'], $p['ukuran'], $p['jumlah'], $p['harga'], $p['total'], $p['dp'], $p['sisa'], $aman($p['catatan']), $p['status'], $p['bukti']]);
    }
    exit;
}

$semua = $masuk ? array_reverse(baca($cfg)) : [];
$q = trim((string)($_GET['q'] ?? ''));
$tampil = $q === '' ? $semua : array_values(array_filter($semua, fn($p) => stripos($p['no'] . ' ' . $p['nama'] . ' ' . $p['wa'] . ' ' . $p['status'], $q) !== false));
$aktif = array_filter($semua, fn($p) => $p['status'] !== 'Dibatalkan');
$jmlKaos = array_sum(array_column($aktif, 'jumlah'));
$omzet = array_sum(array_column($aktif, 'total'));
$dpMasuk = array_sum(array_map(fn($p) => $p['dp'], array_filter($semua, fn($p) => in_array($p['status'], ['DP terverifikasi', 'Lunas'], true))));
$tunggu = count(array_filter($semua, fn($p) => $p['status'] === 'Menunggu verifikasi'));
$pelunasanMasuk = array_sum(array_map(fn($p) => $p['status'] === 'Lunas' ? max(0, (int)$p['total'] - (int)$p['dp']) : 0, $semua));
$ukuranRekap = []; $desainRekap = []; $lenganRekap = [];
foreach ($aktif as $p) { $ukuranRekap[$p['ukuran']] = ($ukuranRekap[$p['ukuran']] ?? 0) + (int)$p['jumlah']; $desainRekap[$p['desain']] = ($desainRekap[$p['desain']] ?? 0) + (int)$p['jumlah']; $lenganRekap[$p['lengan']] = ($lenganRekap[$p['lengan']] ?? 0) + (int)$p['jumlah']; }
$notice = $_SESSION['sheets_notice'] ?? null; unset($_SESSION['sheets_notice']);
?><!DOCTYPE html>
<html lang="id">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex,nofollow">
<title>Katalog Pesanan · Merchandise Badridduja</title>
<link rel="icon" href="img/foto-baju-thumb.png">
<link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.min.css" rel="stylesheet">
<link href="https://fonts.googleapis.com/css2?family=Bebas+Neue&display=swap" rel="stylesheet">
<style>
body{font-family:Arial,Helvetica,sans-serif;background:#ece7c8;color:#1c1c1c}
h1,h2,.stat b{font-family:'Bebas Neue','Arial Narrow',Arial,sans-serif;font-weight:400;letter-spacing:.04em}
.topbar{background:#0d3d29;color:#ece7c8}
.stat{background:#fff;border-radius:16px;padding:1rem 1.2rem;border-left:6px solid #14573a;box-shadow:0 4px 14px rgba(0,0,0,.07)}
.stat b{display:block;font-size:2.3rem;line-height:1;color:#0d3d29}
.stat small{color:#555;font-weight:700}
.tabel{background:#fff;border-radius:16px;box-shadow:0 4px 14px rgba(0,0,0,.07);overflow:hidden}
.tabel th{background:#dad3a5;font-size:.8rem;text-transform:uppercase;letter-spacing:.05em;white-space:nowrap}
.bukti{width:56px;height:56px;object-fit:cover;border-radius:8px;border:2px solid #dad3a5;cursor:zoom-in}
.badge-st{font-size:.75rem}
.st-0{background:#b7791f}.st-1{background:#14573a}.st-2{background:#0d3d29}.st-3{background:#8b2b2b}
.btn-hijau{background:#14573a;color:#fff;font-weight:700;border:0}.btn-hijau:hover{background:#0d3d29;color:#fff}
</style>
</head>
<body>
<?php if (!$masuk): ?>
<div class="container py-5" style="max-width:420px">
  <div class="bg-white rounded-4 p-4 shadow">
    <img src="img/kop.jpg" alt="KOP Pre Order Merchandise Badridduja" class="img-fluid rounded-3 mb-3">
    <h1 class="h2 mb-3">Login Admin</h1>
    <?php if (!$pwSiap): ?><div class="alert alert-warning small">Atur <code>admin_password</code> di <code>config.php</code> terlebih dahulu.</div><?php endif; ?>
    <?php if ($err): ?><div class="alert alert-danger py-2 small"><?= h($err) ?></div><?php endif; ?>
    <form method="post">
      <input type="password" name="password" class="form-control mb-3" placeholder="Password admin" required autofocus>
      <button name="login" value="1" class="btn btn-hijau w-100">Masuk</button>
    </form>
  </div>
</div>
<?php else: ?>
<div class="topbar py-3 mb-4">
  <div class="container d-flex align-items-center gap-3 flex-wrap">
    <img src="img/foto-baju-thumb.png" alt="" width="40" height="40">
    <h1 class="h3 mb-0 me-auto">Katalog Pesanan Kaos Badridduja</h1>
    <a class="btn btn-sm btn-outline-light" href="index.html" target="_blank">Lihat Web</a>
    <a class="btn btn-sm btn-light" href="admin.php?keluar=1">Keluar</a>
  </div>
</div>
<div class="container pb-5">
  <?php if ($notice): ?><div class="alert <?= !empty($notice['ok']) ? 'alert-success' : 'alert-warning' ?>"><?= h($notice['message']) ?></div><?php endif; ?>
  <div class="d-flex flex-wrap align-items-center gap-2 mb-3">
    <div class="me-auto small text-muted">Rekap lokal tetap tersimpan meskipun Google Sheets sedang tidak terhubung.</div>
    <form method="post" onsubmit="return confirm('Kirim ulang seluruh pesanan ke Google Sheets?')">
      <input type="hidden" name="csrf" value="<?= h($_SESSION['csrf']) ?>">
      <button class="btn btn-outline-success" name="sinkronkan_semua" value="1">Sinkronkan semua ke Google Sheets</button>
    </form>
  </div>
  <div class="row g-3 mb-4">
    <div class="col-6 col-lg-3"><div class="stat"><b><?= count($semua) ?></b><small>Total pesanan</small></div></div>
    <div class="col-6 col-lg-3"><div class="stat"><b><?= (int)$jmlKaos ?></b><small>Total kaos (tanpa batal)</small></div></div>
    <div class="col-6 col-lg-3"><div class="stat"><b><?= h(rp($omzet)) ?></b><small>Nilai pesanan</small></div></div>
    <div class="col-6 col-lg-3"><div class="stat"><b><?= $tunggu ?></b><small>Menunggu verifikasi DP</small></div></div>
  </div>
  <div class="row g-3 mb-4">
    <div class="col-12 col-lg-4"><div class="stat h-100"><small>Rekap ukuran (jumlah kaos)</small><?php foreach (['S','M','L','XL','XXL'] as $u): ?><div class="d-flex justify-content-between mt-2"><span><?= h($u) ?></span><b style="font:700 1rem Arial"><?= (int)($ukuranRekap[$u] ?? 0) ?></b></div><?php endforeach; ?></div></div>
    <div class="col-12 col-lg-4"><div class="stat h-100"><small>Rekap desain</small><?php foreach ($desainRekap as $nama => $j): ?><div class="d-flex justify-content-between mt-2 gap-2"><span><?= h($nama) ?></span><b style="font:700 1rem Arial"><?= (int)$j ?></b></div><?php endforeach; ?><?php if (!$desainRekap): ?><div class="text-muted mt-2">Belum ada data.</div><?php endif; ?></div></div>
    <div class="col-12 col-lg-4"><div class="stat h-100"><small>Rekap jenis lengan</small><?php foreach (['Pendek','Panjang'] as $l): ?><div class="d-flex justify-content-between mt-2"><span><?= h($l) ?></span><b style="font:700 1rem Arial"><?= (int)($lenganRekap[$l] ?? 0) ?></b></div><?php endforeach; ?></div></div>
  </div>
  <div class="d-flex flex-wrap gap-2 mb-3">
    <form class="d-flex gap-2 me-auto" method="get">
      <input class="form-control" name="q" value="<?= h($q) ?>" placeholder="Cari nama / no. pesanan / WA">
      <button class="btn btn-hijau">Cari</button>
    </form>
    <span class="align-self-center small text-muted">DP terverifikasi: <b><?= h(rp($dpMasuk)) ?></b> · Pelunasan: <b><?= h(rp($pelunasanMasuk)) ?></b></span>
    <a class="btn btn-outline-dark" href="admin.php?csv=1">Unduh CSV</a>
  </div>
  <div class="tabel table-responsive">
    <table class="table table-hover align-middle mb-0">
      <thead><tr><th>Bukti DP</th><th>No / Waktu</th><th>Pemesan</th><th>Pesanan</th><th>Total</th><th>Status</th></tr></thead>
      <tbody>
      <?php if (!$tampil): ?><tr><td colspan="6" class="text-center text-muted py-5">Belum ada pesanan.</td></tr><?php endif; ?>
      <?php foreach ($tampil as $p): $si = array_search($p['status'], STATUS, true); ?>
        <tr>
          <td><a href="admin.php?bukti=<?= h(urlencode($p['bukti'])) ?>" target="_blank"><img class="bukti" loading="lazy" src="admin.php?bukti=<?= h(urlencode($p['bukti'])) ?>" alt="Bukti transfer <?= h($p['no']) ?>"></a></td>
          <td><b><?= h($p['no']) ?></b><br><small class="text-muted"><?= h(date('d/m/Y H:i', strtotime($p['waktu']))) ?></small></td>
          <td><?= h($p['nama']) ?><br><a class="small" target="_blank" href="https://wa.me/<?= h(preg_replace('/^0/', '62', ltrim($p['wa'], '+'))) ?>"><?= h($p['wa']) ?></a></td>
          <td><?= h($p['jumlah']) ?>× <?= h($p['desain']) ?><br><small class="text-muted">Lengan <?= h(strtolower($p['lengan'])) ?> · <?= h($p['ukuran']) ?><?= $p['catatan'] !== '' ? ' · ' . h($p['catatan']) : '' ?></small></td>
          <td><?= h(rp($p['total'])) ?><br><small class="text-muted">sisa <?= h(rp($p['sisa'])) ?></small></td>
          <td>
            <form method="post" class="d-flex gap-1">
              <input type="hidden" name="csrf" value="<?= h($_SESSION['csrf']) ?>">
              <input type="hidden" name="no" value="<?= h($p['no']) ?>">
              <select name="status" class="form-select form-select-sm" onchange="this.form.submit()">
                <?php foreach (STATUS as $s): ?><option <?= $s === $p['status'] ? 'selected' : '' ?>><?= h($s) ?></option><?php endforeach; ?>
              </select>
              <input type="hidden" name="ubah_status" value="1">
            </form>
          </td>
        </tr>
      <?php endforeach; ?>
      </tbody>
    </table>
  </div>
</div>
<?php endif; ?>
</body>
</html>
