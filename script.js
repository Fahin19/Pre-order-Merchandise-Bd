/* ====== PENGATURAN ====== */
const ADMIN_WA = '6285233387129';
const DP = 50000;
const BUKA = new Date('2026-12-20T00:00:00+07:00');
const TUTUP = new Date('2027-01-13T23:00:00+07:00'); // sesuai KOP: batas 13 Januari 2027, pukul 23.00 WIB
const API_PESAN = '/api/pesan';
const MAKS_FILE_ASLI = 15 * 1024 * 1024; // batas pilih file di browser (dikompres sebelum dikirim)

const rp = n => 'Rp' + n.toLocaleString('id-ID');
const $ = id => document.getElementById(id);
let pesananTerakhir = null;
let buktiBlob = null;      // gambar bukti transfer yang sudah dikompres
let buktiUrl = null;       // object URL untuk pratinjau
let mengirim = false;
let poAktif = false;

function toast(teks) {
  $('toastTeks').textContent = teks;
  bootstrap.Toast.getOrCreateInstance($('toastInfo'), {delay: 2600}).show();
}

/* ====== Hitung ringkasan ====== */
function hitung() {
  const harga = +$('lengan').selectedOptions[0].dataset.harga;
  const jumlah = Math.min(100, Math.max(1, parseInt($('jumlah').value) || 1));
  const total = harga * jumlah;
  $('rPesanan').textContent = `${jumlah} kaos ${$('desain').value}, lengan ${$('lengan').value.toLowerCase()}, ukuran ${$('ukuran').value}`;
  $('rTotal').textContent = rp(total);
  $('rSisa').textContent = rp(Math.max(0, total - DP));
  return {harga, jumlah, total};
}
['desain','lengan','ukuran','jumlah'].forEach(id => $(id).addEventListener('input', hitung));

/* ====== Pilih desain lewat kartu gambar ====== */
const kartu = document.querySelectorAll('.desain-card');
function tandai() {
  kartu.forEach(k => k.classList.toggle('aktif', k.dataset.desain === $('desain').value));
}
kartu.forEach(k => {
  const pilih = () => { $('desain').value = k.dataset.desain; tandai(); hitung(); $('form').scrollIntoView({behavior:'smooth'}); };
  k.addEventListener('click', pilih);
  k.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pilih(); } });
});
$('desain').addEventListener('input', tandai);

/* ====== Status PO dan hitung mundur ====== */
function aturTombol() {
  const btn = $('btnKirim');
  btn.disabled = mengirim || !poAktif;
  btn.querySelector('.spin').classList.toggle('d-none', !mengirim);
  btn.querySelector('.teks').textContent = mengirim ? 'Mengirim pesanan...' : 'Kirim Pesanan & Buat Struk';
}
function statusPO() {
  const now = new Date();
  const cd = $('countdown');
  let target, label;
  if (now < BUKA) {
    poAktif = false; target = BUKA; label = 'PO dibuka dalam';
    $('infoPO').textContent = 'PO belum dibuka. Pemesanan mulai 20 Desember 2026.';
  } else if (now > TUTUP) {
    poAktif = false; aturTombol();
    $('infoPO').textContent = 'PO sudah ditutup pada 13 Januari 2027 pukul 23.00 WIB.';
    cd.innerHTML = '<span class="info">PO sudah ditutup.</span>'; return;
  } else {
    poAktif = true; target = TUTUP; label = 'PO ditutup dalam';
    $('infoPO').textContent = 'PO dibuka sampai 13 Januari 2027 pukul 23.00 WIB.';
  }
  aturTombol();
  const s = Math.max(0, Math.floor((target - now) / 1000));
  const p = [['Hari', Math.floor(s/86400)], ['Jam', Math.floor(s%86400/3600)], ['Menit', Math.floor(s%3600/60)], ['Detik', s%60]];
  cd.innerHTML = `<span class="info w-100">${label}</span>` + p.map(([n,v]) => `<div class="kotak"><b>${String(v).padStart(2,'0')}</b><small>${n}</small></div>`).join('');
}

/* ====== Upload bukti transfer DP ====== */
const dz = $('dropzone'), inputBukti = $('bukti');

function ukuranTeks(b) { return b > 1048576 ? (b/1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(b/1024)) + ' KB'; }
function errBukti(teks) {
  const el = $('buktiError');
  el.textContent = teks || '';
  el.classList.toggle('d-none', !teks);
  dz.classList.toggle('salah', !!teks);
}
function kompres(file, maxSisi = 1600, mutu = .82) {
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const skala = Math.min(1, maxSisi / Math.max(img.width, img.height));
      const w = Math.round(img.width * skala), h = Math.round(img.height * skala);
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);
      URL.revokeObjectURL(url);
      c.toBlob(b => b ? res(b) : rej(new Error('Gagal memproses gambar')), 'image/jpeg', mutu);
    };
    img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('File bukan gambar yang bisa dibaca')); };
    img.src = url;
  });
}
function hapusBukti() {
  if (buktiUrl) URL.revokeObjectURL(buktiUrl);
  buktiBlob = null; buktiUrl = null; inputBukti.value = '';
  document.querySelector('.dz-kosong').classList.remove('d-none');
  document.querySelector('.dz-isi').classList.add('d-none');
}
async function pilihBukti(file) {
  if (!file) return;
  errBukti('');
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) { errBukti('Bukti transfer harus berupa gambar JPG, PNG, atau WebP.'); return; }
  if (file.size > MAKS_FILE_ASLI) { errBukti('Ukuran gambar terlalu besar (maks. 15 MB).'); return; }
  try {
    let hasil = await kompres(file);
    if (hasil.size >= file.size) hasil = file; // file asli sudah kecil
    if (hasil.size > 2 * 1024 * 1024) { errBukti('Gambar masih terlalu besar (maks. 2 MB setelah kompresi). Coba screenshot bukti transfernya.'); return; }
    if (buktiUrl) URL.revokeObjectURL(buktiUrl);
    buktiBlob = hasil; buktiUrl = URL.createObjectURL(hasil);
    $('buktiPreview').src = buktiUrl;
    $('buktiNama').textContent = file.name;
    $('buktiUkuran').textContent = ukuranTeks(hasil.size);
    document.querySelector('.dz-kosong').classList.add('d-none');
    document.querySelector('.dz-isi').classList.remove('d-none');
  } catch (e) {
    errBukti(e.message || 'Gambar tidak bisa dibaca.');
  }
}
inputBukti.addEventListener('change', () => pilihBukti(inputBukti.files[0]));
$('buktiHapus').addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); hapusBukti(); });
['dragenter','dragover'].forEach(ev => dz.addEventListener(ev, e => { e.preventDefault(); dz.classList.add('drag'); }));
['dragleave','drop'].forEach(ev => dz.addEventListener(ev, e => { e.preventDefault(); dz.classList.remove('drag'); }));
dz.addEventListener('drop', e => pilihBukti(e.dataTransfer.files[0]));

/* ====== Salin nomor rekening ====== */
$('btnSalin').addEventListener('click', async () => {
  const no = $('noRek').textContent.trim();
  try { await navigator.clipboard.writeText(no); toast('Nomor rekening disalin: ' + no); }
  catch { toast('Salin manual: ' + no); }
});

/* ====== Struk & kirim pesanan ====== */
function buatNoPesanan() {
  const d = new Date();
  const t = d.getFullYear().toString().slice(2) + String(d.getMonth()+1).padStart(2,'0') + String(d.getDate()).padStart(2,'0');
  return `BD-${t}-${Math.floor(1000 + Math.random()*9000)}`;
}
function tampilPesanError(teks) {
  const el = $('pesanError');
  el.textContent = teks || '';
  el.classList.toggle('d-none', !teks);
}

$('formPesan').addEventListener('submit', async e => {
  e.preventDefault();
  if (mengirim) return;
  const f = e.target;
  tampilPesanError('');
  const formOk = f.checkValidity();
  f.classList.add('was-validated');
  if (!buktiBlob) { errBukti('Unggah bukti transfer DP terlebih dahulu.'); }
  if (!formOk || !buktiBlob) {
    (!formOk ? f.querySelector(':invalid') : dz).scrollIntoView({behavior:'smooth', block:'center'});
    return;
  }
  const {harga, jumlah, total} = hitung();
  const o = {
    no: buatNoPesanan(),
    tgl: new Date().toLocaleString('id-ID', {dateStyle:'long', timeStyle:'short'}),
    nama: $('nama').value.trim(), wa: $('wa').value.trim().replace(/[\s-]/g, ''),
    desain: $('desain').value, lengan: $('lengan').value, ukuran: $('ukuran').value,
    harga, jumlah, total, catatan: $('catatan').value.trim(), tercatat: false
  };

  const fd = new FormData();
  ['nama','wa','desain','lengan','ukuran','jumlah','catatan'].forEach(k => fd.append(k, o[k]));
  fd.append('website', $('website').value);
  fd.append('bukti', buktiBlob, 'bukti-transfer.' + (buktiBlob.type === 'image/png' ? 'png' : buktiBlob.type === 'image/webp' ? 'webp' : 'jpg'));

  mengirim = true; aturTombol();
  try {
    let data = null, res = null;
    try { res = await fetch(API_PESAN, {method: 'POST', body: fd}); data = await res.json(); } catch { data = null; }
    if (data && data.ok) {
      o.no = data.no; o.tgl = data.tgl; o.tercatat = true; o.sheetsSynced = !!data.sheets_synced;
    } else if (data && data.error) {
      tampilPesanError(data.error); return; // ditolak server (mis. PO tutup, data tidak valid)
    }
    // data === null: server pencatat tidak aktif (mis. web dibuka langsung dari file), struk tetap dibuat
  } finally { mengirim = false; aturTombol(); }

  pesananTerakhir = o;
  isiStruk(o);
  bootstrap.Modal.getOrCreateInstance($('modalStruk')).show();
});

function isiStruk(o) {
  $('sNo').textContent = o.no; $('sTgl').textContent = o.tgl;
  $('sNama').textContent = o.nama; $('sWa').textContent = o.wa;
  $('sDesain').textContent = o.desain; $('sLengan').textContent = o.lengan;
  $('sUkuran').textContent = o.ukuran; $('sHarga').textContent = rp(o.harga);
  $('sJumlah').textContent = o.jumlah; $('sTotal').textContent = rp(o.total);
  $('sDp').textContent = rp(DP); $('sSisa').textContent = rp(Math.max(0, o.total - DP));
  $('sCatatan').textContent = o.catatan; $('sCatatanRow').style.display = o.catatan ? '' : 'none';
  $('sBukti').src = buktiUrl;
  const st = $('sStatusCatat');
  st.className = 'status-catat ' + (o.tercatat ? 'ok' : 'offline');
  st.textContent = o.tercatat
    ? (o.sheetsSynced ? '✓ Pesanan berhasil disimpan di Google Sheets.' : 'Pesanan diterima, tetapi sinkronisasi Google Sheets belum berhasil. Hubungi admin sebelum mengirim ulang.')
    : 'Pesanan belum berhasil disimpan. Silakan coba lagi atau hubungi admin melalui WhatsApp.';
}

/* Setelah pesanan tercatat, form dikosongkan untuk pesanan berikutnya */
$('modalStruk').addEventListener('hidden.bs.modal', () => {
  if (pesananTerakhir && pesananTerakhir.tercatat) {
    $('formPesan').reset(); $('formPesan').classList.remove('was-validated');
    hapusBukti(); errBukti(''); hitung(); tandai();
    toast('Pesanan ' + pesananTerakhir.no + ' tercatat. Terima kasih!');
    pesananTerakhir.tercatat = 'selesai';
  }
});

function pesanWA(o) {
  return [
    "Assalamu'alaikum, saya ingin memesan Kaos Merchandise Badridduja.",
    '',
    `No. Pesanan: ${o.no}`,
    `Nama: ${o.nama}`,
    `No. WA: ${o.wa}`,
    `Desain: ${o.desain} (Hitam)`,
    `Lengan: ${o.lengan}`,
    `Ukuran: ${o.ukuran}`,
    `Jumlah: ${o.jumlah}`,
    `Total: ${rp(o.total)}`,
    `DP: ${rp(DP)}`,
    `Sisa: ${rp(Math.max(0, o.total - DP))}`,
    o.catatan ? `Catatan: ${o.catatan}` : null,
    o.tercatat ? 'Bukti transfer DP sudah saya unggah di web.' : 'Bukti transfer DP saya lampirkan di chat ini.'
  ].filter(l => l !== null).join('\n');
}
$('btnWa').addEventListener('click', () => {
  const o = pesananTerakhir; if (!o) return;
  window.open(`https://wa.me/${ADMIN_WA}?text=${encodeURIComponent(pesanWA(o))}`, '_blank');
});
$('waFloat').href = `https://wa.me/${ADMIN_WA}?text=${encodeURIComponent("Assalamu'alaikum, saya ingin bertanya tentang Pre Order Kaos Merchandise Badridduja.")}`;

$('btnCetak').addEventListener('click', () => window.print());
$('btnUnduh').addEventListener('click', async () => {
  if (!window.html2canvas || !pesananTerakhir) { window.print(); return; }
  try {
    const c = await html2canvas($('struk'), {backgroundColor: '#ffffff', scale: 2});
    const a = document.createElement('a');
    a.download = `struk-${pesananTerakhir.no}.png`;
    a.href = c.toDataURL('image/png');
    a.click();
  } catch {
    toast('Unduh gambar gagal. Gunakan tombol Cetak lalu simpan sebagai PDF.');
  }
});

/* ====== Efek miring 3D pada foto baju ====== */
const stage = document.querySelector('.tilt');
if (stage && matchMedia('(hover:hover)').matches && !matchMedia('(prefers-reduced-motion:reduce)').matches) {
  stage.addEventListener('pointermove', e => {
    const r = stage.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5;
    stage.style.transform = `perspective(900px) rotateY(${x * 10}deg) rotateX(${-y * 10}deg)`;
  });
  stage.addEventListener('pointerleave', () => { stage.style.transform = ''; });
}

/* ====== Animasi muncul saat scroll ====== */
const io = new IntersectionObserver(es => es.forEach(x => { if (x.isIntersecting) { x.target.classList.add('tampil'); io.unobserve(x.target); } }), {threshold:.12});
document.querySelectorAll('.reveal').forEach(el => io.observe(el));

hitung(); tandai(); statusPO(); setInterval(statusPO, 1000);
