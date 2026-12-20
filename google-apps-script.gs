/**
 * MERCHANDISE BADRIDDUJA - Sinkronisasi Website PHP ke Google Sheets
 * Pasang pada Google Spreadsheet: Extensions > Apps Script.
 * Ganti TOKEN_RAHASIA sebelum Deploy dan samakan dengan config.php.
 */
const TOKEN_RAHASIA = 'GANTI_DENGAN_TOKEN_RAHASIA_YANG_SAMA';
const NAMA_SHEET_PESANAN = 'Pesanan';
const NAMA_SHEET_DASHBOARD = 'Dashboard';
const HEADER = [
  'No Pesanan', 'Waktu', 'Nama Pemesan', 'WhatsApp', 'Desain', 'Jenis Lengan',
  'Ukuran', 'Jumlah', 'Harga Satuan', 'Total Pesanan', 'DP', 'Sisa Pembayaran',
  'Catatan', 'Status Pembayaran', 'File Bukti DP', 'Pelunasan', 'Terakhir Diperbarui'
];

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    const body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (!TOKEN_RAHASIA || TOKEN_RAHASIA.indexOf('GANTI_') === 0 || body.token !== TOKEN_RAHASIA) {
      return json_({ ok: false, error: 'Token tidak valid.' });
    }
    if (body.action === 'ping') return json_({ ok: true, message: 'Koneksi Google Sheets aktif.' });
    if (body.action !== 'upsert' || !body.order || !body.order.no) {
      return json_({ ok: false, error: 'Format data pesanan tidak lengkap.' });
    }

    lock.waitLock(15000);
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    if (!ss) throw new Error('Spreadsheet tidak ditemukan. Pasang Apps Script dari dalam Google Sheets.');
    const sheet = siapkanPesanan_(ss);
    const p = body.order;
    const buktiUrl = body.proof && body.proof.base64 ? simpanBukti_(body.proof, p.no) : (p.buktiUrl || p.bukti || '');
    const row = [
      amanTeks_(p.no), p.waktu || '', amanTeks_(p.nama), amanTeks_(p.wa),
      p.desain || '', p.lengan || '', p.ukuran || '', Number(p.jumlah || 0),
      Number(p.harga || 0), Number(p.total || 0), Number(p.dp || 0),
      Number(p.sisa || 0), amanTeks_(p.catatan || ''), p.status || '',
      buktiUrl, Number(p.status === 'Lunas' ? Math.max(0, Number(p.total || 0) - Number(p.dp || 0)) : 0), new Date()
    ];

    const last = sheet.getLastRow();
    let target = 0;
    if (last >= 2) {
      const ids = sheet.getRange(2, 1, last - 1, 1).getDisplayValues();
      for (let i = 0; i < ids.length; i++) {
        if (ids[i][0] === String(p.no)) { target = i + 2; break; }
      }
    }
    if (target) sheet.getRange(target, 1, 1, HEADER.length).setValues([row]);
    else sheet.appendRow(row);

    siapkanDashboard_(ss);
    return json_({ ok: true, action: target ? 'updated' : 'inserted', no: p.no, buktiUrl: buktiUrl });
  } catch (err) {
    return json_({ ok: false, error: String(err && err.message ? err.message : err) });
  } finally {
    try { lock.releaseLock(); } catch (_) {}
  }
}

function siapkanPesanan_(ss) {
  let sh = ss.getSheetByName(NAMA_SHEET_PESANAN);
  if (!sh) sh = ss.insertSheet(NAMA_SHEET_PESANAN);
  if (sh.getLastRow() === 0) sh.appendRow(HEADER);
  sh.setFrozenRows(1);
  sh.getRange(1, 1, 1, HEADER.length).setFontWeight('bold').setBackground('#0d3d29').setFontColor('#ffffff');
  sh.getRange('A:A').setNumberFormat('@');
  sh.getRange('D:D').setNumberFormat('@');
  sh.getRange('I:L').setNumberFormat('"Rp" #,##0');
  sh.getRange('B:B').setNumberFormat('dd/mm/yyyy hh:mm');
  sh.getRange('P:P').setNumberFormat('"Rp" #,##0');
  sh.getRange('Q:Q').setNumberFormat('dd/mm/yyyy hh:mm');
  return sh;
}

function siapkanDashboard_(ss) {
  let sh = ss.getSheetByName(NAMA_SHEET_DASHBOARD);
  if (!sh) sh = ss.insertSheet(NAMA_SHEET_DASHBOARD);
  sh.clear();
  sh.getRange('A1').setValue('DASHBOARD PESANAN KAOS BADRIDDUJA').setFontSize(16).setFontWeight('bold');
  sh.getRange('A3:F3').setValues([['Total Pesanan', 'Total Kaos', 'Nilai Pesanan', 'DP Terverifikasi', 'Pelunasan Masuk', 'Sisa Pembayaran']]).setFontWeight('bold').setBackground('#0d3d29').setFontColor('#ffffff');
  sh.getRange('A4:F4').setFormulas([[
    '=COUNTA(Pesanan!A2:A)',
    '=SUMIFS(Pesanan!H2:H,Pesanan!N2:N,"<>Dibatalkan")',
    '=SUMIFS(Pesanan!J2:J,Pesanan!N2:N,"<>Dibatalkan")',
    '=SUMIF(Pesanan!N2:N,"DP terverifikasi",Pesanan!K2:K)+SUMIF(Pesanan!N2:N,"Lunas",Pesanan!K2:K)',
    '=SUM(Pesanan!P2:P)',
    '=SUMIFS(Pesanan!L2:L,Pesanan!N2:N,"<>Lunas",Pesanan!N2:N,"<>Dibatalkan")'
  ]]);
  sh.getRange('C4:F4').setNumberFormat('"Rp" #,##0');
  sh.getRange('A6:B6').setValues([['REKAP UKURAN', '']]).setFontWeight('bold');
  sh.getRange('A7').setFormula('=QUERY(Pesanan!A:N,"select G, sum(H) where A is not null and N <> \'Dibatalkan\' group by G label G \'Ukuran\', sum(H) \'Jumlah Kaos\'",1)');
  sh.getRange('D6:E6').setValues([['REKAP DESAIN', '']]).setFontWeight('bold');
  sh.getRange('D7').setFormula('=QUERY(Pesanan!A:N,"select E, sum(H) where A is not null and N <> \'Dibatalkan\' group by E label E \'Desain\', sum(H) \'Jumlah Kaos\'",1)');
  sh.getRange('G6:H6').setValues([['REKAP JENIS LENGAN', '']]).setFontWeight('bold');
  sh.getRange('G7').setFormula('=QUERY(Pesanan!A:N,"select F, sum(H) where A is not null and N <> \'Dibatalkan\' group by F label F \'Jenis Lengan\', sum(H) \'Jumlah Kaos\'",1)');
  sh.setFrozenRows(3);
  sh.autoResizeColumns(1, 8);
}


function simpanBukti_(proof, noPesanan) {
  if (!proof || !proof.base64 || !proof.mimeType) return '';
  const props = PropertiesService.getScriptProperties();
  let folderId = props.getProperty('FOLDER_BUKTI_DP_ID');
  let folder;
  if (folderId) {
    try { folder = DriveApp.getFolderById(folderId); } catch (_) { folder = null; }
  }
  if (!folder) {
    folder = DriveApp.createFolder('Bukti DP Merchandise Badridduja');
    props.setProperty('FOLDER_BUKTI_DP_ID', folder.getId());
  }
  const bytes = Utilities.base64Decode(proof.base64);
  const blob = Utilities.newBlob(bytes, proof.mimeType, proof.name || (noPesanan + '-bukti-dp'));
  const file = folder.createFile(blob);
  return file.getUrl();
}

function amanTeks_(value) {
  const s = String(value == null ? '' : value);
  // Cegah input pemesan dieksekusi sebagai formula spreadsheet.
  return /^[=+@]/.test(s) ? "'" + s : s;
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

// Jalankan sekali secara manual dari editor bila ingin membuat tab lebih dulu.
function buatStrukturAwal() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  siapkanPesanan_(ss);
  siapkanDashboard_(ss);
}


// Jalankan sekali secara manual setelah menambahkan integrasi Drive untuk memberikan izin penyimpanan bukti.
function ujiAksesDrive() {
  const props = PropertiesService.getScriptProperties();
  let folderId = props.getProperty('FOLDER_BUKTI_DP_ID');
  let folder;
  if (folderId) { try { folder = DriveApp.getFolderById(folderId); } catch (_) {} }
  if (!folder) {
    folder = DriveApp.createFolder('Bukti DP Merchandise Badridduja');
    props.setProperty('FOLDER_BUKTI_DP_ID', folder.getId());
  }
  Logger.log('Folder bukti siap: ' + folder.getUrl());
}
