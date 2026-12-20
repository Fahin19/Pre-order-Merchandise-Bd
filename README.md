# Merchandise Badridduja - Pre Order Kaos

## Isi folder
- `index.html`, `style.css`, `script.js` : halaman web pemesanan
- `img/` : foto baju (`foto-baju.webp`), KOP (`kop.jpg`), foto desain
- `api/pesan.php` : menerima pesanan + upload bukti transfer DP
- `admin.php` : Katalog Pesanan (admin) - lihat pesanan, bukti DP, ubah status, unduh CSV
- `config.php` : password admin, jadwal PO, harga, DP
- `data/katalog.json` : catatan semua pesanan (dibuat otomatis)
- `uploads/bukti/` : gambar bukti transfer DP

## Cara menjalankan
Web ini butuh PHP (versi 7.4 ke atas) agar upload bukti & katalog berfungsi.

1. Lokal (XAMPP/Laragon): taruh folder di `htdocs`, buka `http://localhost/merchandise-bd/`
2. Atau lewat terminal di folder ini: `php -S localhost:8000` lalu buka `http://localhost:8000`
3. Hosting: upload semua isi folder ke public_html (hosting PHP biasa).

## WAJIB sebelum dipublikasikan
1. Buka `config.php`, ganti `admin_password`. Selama masih `GANTI_PASSWORD_INI`, login admin ditolak.
2. Buka `admin.php` di browser untuk melihat Katalog Pesanan.
3. Pastikan folder `data/` dan `uploads/` bisa ditulis oleh PHP (chmod 755 atau 775).
4. Jika memakai Nginx (bukan Apache), file `.htaccess` tidak berlaku. Tambahkan aturan
   `location ~ ^/(data|uploads)/ { deny all; }` agar data pesanan dan bukti transfer tidak bisa dibuka langsung.

## Jadwal PO
Diatur di dua tempat, samakan keduanya: `script.js` (BUKA, TUTUP) dan `config.php` (po_buka, po_tutup).
Saat ini: 20 Desember 2026 s.d. 13 Januari 2027 pukul 23.00 WIB (sesuai KOP).

## Jika dibuka tanpa PHP
Form tetap berjalan dan struk tetap dibuat, tetapi pesanan TIDAK masuk katalog admin.
Struk akan menampilkan peringatan, dan bukti dikirim manual lewat WhatsApp.


## Integrasi Google Sheets (tambahan)

File tambahan: `sheets.php` (pengirim data dari PHP) dan `google-apps-script.gs` (penerima data di Google Sheets).

### A. Siapkan Google Sheets
1. Buat Google Spreadsheet baru, misalnya **Rekap Merchandise Badridduja**.
2. Buka **Ekstensi > Apps Script** dari spreadsheet tersebut.
3. Hapus kode contoh, lalu salin seluruh isi file `google-apps-script.gs` ke editor Apps Script.
4. Ganti nilai `TOKEN_RAHASIA` dengan token rahasia panjang buatan sendiri (minimal 32 karakter). Jangan bagikan token kepada pemesan.
5. Simpan. Pilih fungsi `buatStrukturAwal`, lalu klik **Run/Jalankan** dan setujui izin Google. Tab `Pesanan` dan `Dashboard` akan dibuat.
6. Klik **Deploy > New deployment**. Pilih jenis **Web app**. Set **Execute as: Me** dan **Who has access: Anyone** (endpoint dilindungi token rahasia). Klik Deploy dan salin URL Web App yang berakhiran `/exec`.

### B. Hubungkan website PHP
1. Buka `config.php` di folder website.
2. Isi `google_sheets_webapp_url` dengan URL `/exec` dari langkah A.
3. Isi `google_sheets_token` dengan token yang sama persis seperti `TOKEN_RAHASIA` di Apps Script.
4. Simpan dan unggah kembali seluruh folder website ke hosting PHP.
5. Pastikan hosting mengizinkan koneksi HTTPS keluar dan PHP memiliki cURL (atau URL fopen aktif).

### C. Uji dan gunakan
1. Buat satu pesanan uji dari website. Pesanan disimpan dahulu ke `data/katalog.json`, kemudian dikirim ke tab `Pesanan`.
2. Buka tab `Dashboard` untuk melihat jumlah pesanan, jumlah kaos, nilai pesanan, DP terverifikasi, pelunasan masuk, sisa pembayaran, serta rekap ukuran, desain, dan jenis lengan.
3. Ubah status di `admin.php` menjadi **DP terverifikasi** atau **Lunas**. Status dan nilai pembayaran akan diperbarui pada baris pesanan yang sama di Google Sheets.
4. Untuk mengirim pesanan lama atau mengulang pengiriman yang gagal, gunakan tombol **Sinkronkan semua ke Google Sheets** di admin. Sistem memakai nomor pesanan sebagai kunci sehingga tidak membuat baris duplikat.

### Catatan penting
- Pesanan tetap tersimpan lokal meskipun Google Sheets sedang tidak tersedia. Gunakan tombol sinkronisasi ulang di admin setelah koneksi pulih.
- Bukti transfer tetap disimpan di folder `uploads/bukti/`; spreadsheet hanya mencatat nama file bukti, bukan mengunggah gambar ke Google Drive.
- Jangan menghapus atau mengganti nama tab `Pesanan` dan `Dashboard`.
- Setelah mengubah kode Apps Script, lakukan **Deploy > Manage deployments > Edit > New version > Deploy** agar versi Web App aktif diperbarui.
- Ganti password admin di `config.php` sebelum website dipublikasikan.
