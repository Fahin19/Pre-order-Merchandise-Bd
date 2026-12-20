# Merchandise Badridduja — versi Vercel + Google Sheets

## Yang diubah
- Frontend mengirim pesanan ke endpoint Node.js `/api/pesan` (Vercel Functions), bukan PHP.
- Endpoint memvalidasi pesanan dan mengirimkannya langsung ke Google Apps Script.
- Google Sheets menjadi penyimpanan data pesanan pada tab `Pesanan`; tab `Dashboard` menghitung rekap.
- Bukti DP (maksimal 2 MB setelah kompresi) dikirim ke Google Drive melalui Apps Script. URL Drive disimpan pada kolom `File Bukti DP`.
- Endpoint pemeriksaan koneksi: `/api/pesan?test=1`.

## 1. Perbarui Google Apps Script
1. Buka spreadsheet > Extensions > Apps Script.
2. Ganti seluruh kode dengan isi `google-apps-script.gs` di paket ini.
3. Isi `TOKEN_RAHASIA` dengan token acak panjang (minimal 32 karakter). Simpan.
4. Jalankan `buatStrukturAwal()` sekali.
5. Jalankan `ujiAksesDrive()` sekali dan setujui izin Google Drive.
6. Deploy > Manage deployments > Edit (ikon pensil) > Version: New version > Deploy.
7. URL `/exec` tetap dapat digunakan jika deployment diedit, tetapi pastikan menyalin URL terbaru.

## 2. Tambahkan Environment Variables di Vercel
Project Vercel > Settings > Environment Variables:
- `GOOGLE_SHEETS_WEBAPP_URL` = URL Web App `/exec`
- `GOOGLE_SHEETS_TOKEN` = token yang sama persis dengan `TOKEN_RAHASIA` di Apps Script
Pilih Production (dan Preview jika ingin menguji Preview), Save.
Jangan menaruh token di `script.js`, HTML, GitHub, atau mengirimkannya melalui chat.

## 3. Deploy source code
1. Ekstrak paket ini.
2. Upload isi folder `merchandise-bd-connected` ke root repository GitHub/Vercel (pastikan `index.html`, `script.js`, `style.css`, folder `img/`, dan folder `api/` berada di root proyek).
3. Commit dan push ke branch yang terhubung dengan Vercel, atau impor folder tersebut melalui Vercel.
4. Tunggu deployment selesai.

## 4. Uji koneksi Google Sheets
Buka `https://DOMAIN-WEBSITE-KAMU/api/pesan?test=1`.
Hasil sukses seharusnya JSON dengan `ok: true` dan pesan `Koneksi Google Sheets berhasil.`
Jika error, periksa nama Environment Variables, token yang sama, dan deployment Apps Script versi terbaru. Setelah mengubah Environment Variables, lakukan Redeploy.

## 5. Uji satu pesanan
1. Buka website yang sudah live.
2. Isi formulir dengan data uji dan unggah bukti DP gambar (maks. 2 MB setelah kompresi).
3. Kirim pesanan.
4. Pastikan struk menampilkan `Pesanan berhasil disimpan di Google Sheets`.
5. Periksa tab `Pesanan`, satu baris harus muncul dengan nomor pesanan `BD-...`.
6. Periksa tautan pada kolom `File Bukti DP`; file bukti berada di folder Google Drive `Bukti DP Merchandise Badridduja`.

## Catatan penting
- File `admin.php`, `api/pesan.php`, `config.php`, dan `sheets.php` adalah jalur PHP lama dan TIDAK dijalankan oleh Vercel pada paket ini. Backend pemesanan sudah dialihkan ke Node.js Function.
- Halaman admin PHP lama belum dikonversi menjadi halaman admin Vercel. Untuk melihat data sekarang, buka Google Sheets.
- Data pesanan yang sudah ada di file lokal `data/katalog.json` tidak otomatis dimigrasikan. Sinkronisasi pesanan lama memerlukan ekspor/import terpisah.
- Jangan gunakan token contoh; token wajib sama pada Apps Script dan Vercel.
