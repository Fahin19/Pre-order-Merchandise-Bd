import { randomInt } from 'node:crypto';
const CONFIG = {
  buka: '2026-12-20T00:00:00+07:00',
  tutup: '2027-01-13T23:00:00+07:00',
  harga: { Pendek: 95000, Panjang: 105000 },
  dp: 50000,
  desain: ['Badridduja Art', 'Badridduja 1967'],
  ukuran: ['S', 'M', 'L', 'XL', 'XXL'],
  maxBukti: 2 * 1024 * 1024,
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
}

function waktuWIB(date = new Date()) {
  return new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta', day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
  }).format(date);
}

async function kirimKeSheets(order, proof) {
  const url = process.env.GOOGLE_SHEETS_WEBAPP_URL;
  const token = process.env.GOOGLE_SHEETS_TOKEN;
  if (!url || !token) throw new Error('Konfigurasi Google Sheets belum lengkap di Vercel Environment Variables.');
  const payload = { token, action: 'upsert', order, proof };
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload),
    redirect: 'follow',
  });
  const text = await response.text();
  let result;
  try { result = JSON.parse(text); } catch { throw new Error('Respons Apps Script bukan JSON. Periksa deployment Web App dan akses Anyone.'); }
  if (!response.ok || !result.ok) throw new Error(result.error || `Google Sheets merespons HTTP ${response.status}.`);
  return result;
}

export default {
  async fetch(request) {
    if (request.method === 'GET') {
      if (new URL(request.url).searchParams.get('test') !== '1') return json({ ok: true, service: 'Merchandise Badridduja API' });
      try {
        const result = await kirimKeSheets({ action: 'ping' }, null);
        return json({ ok: true, message: 'Koneksi Google Sheets berhasil.', result });
      } catch (error) { return json({ ok: false, error: error.message }, 502); }
    }
    if (request.method !== 'POST') return json({ ok: false, error: 'Metode tidak diizinkan.' }, 405);

    try {
      const form = await request.formData();
      if (String(form.get('website') || '').trim()) return json({ ok: false, error: 'Permintaan ditolak.' }, 400);
      const now = Date.now();
      if (now < Date.parse(CONFIG.buka)) return json({ ok: false, error: 'PO belum dibuka.' }, 403);
      if (now > Date.parse(CONFIG.tutup)) return json({ ok: false, error: 'PO sudah ditutup.' }, 403);

      const nama = String(form.get('nama') || '').trim();
      const wa = String(form.get('wa') || '').replace(/[^0-9+]/g, '');
      const desain = String(form.get('desain') || '');
      const lengan = String(form.get('lengan') || '');
      const ukuran = String(form.get('ukuran') || '');
      const jumlah = Number.parseInt(String(form.get('jumlah') || '0'), 10);
      const catatan = String(form.get('catatan') || '').trim();
      const bukti = form.get('bukti');

      if (!nama || [...nama].length > 80) return json({ ok: false, error: 'Nama lengkap wajib diisi (maks. 80 huruf).' }, 422);
      if (!/^\+?[0-9]{8,15}$/.test(wa)) return json({ ok: false, error: 'Nomor WhatsApp tidak valid.' }, 422);
      if (!CONFIG.desain.includes(desain)) return json({ ok: false, error: 'Desain tidak valid.' }, 422);
      if (!Object.hasOwn(CONFIG.harga, lengan)) return json({ ok: false, error: 'Pilihan lengan tidak valid.' }, 422);
      if (!CONFIG.ukuran.includes(ukuran)) return json({ ok: false, error: 'Ukuran tidak valid.' }, 422);
      if (!Number.isInteger(jumlah) || jumlah < 1 || jumlah > 100) return json({ ok: false, error: 'Jumlah harus 1 sampai 100.' }, 422);
      if ([...catatan].length > 300) return json({ ok: false, error: 'Catatan maksimal 300 huruf.' }, 422);
      if (!(bukti instanceof File) || !bukti.size) return json({ ok: false, error: 'Bukti transfer DP wajib diunggah.' }, 422);
      if (bukti.size > CONFIG.maxBukti) return json({ ok: false, error: 'Ukuran bukti maksimal 2 MB setelah kompresi.' }, 413);
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(bukti.type)) return json({ ok: false, error: 'Bukti transfer harus berupa JPG, PNG, atau WebP.' }, 415);

      const harga = CONFIG.harga[lengan];
      const total = harga * jumlah;
      const d = new Date();
      const tanggal = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Jakarta', year: '2-digit', month: '2-digit', day: '2-digit' }).formatToParts(d);
      const part = Object.fromEntries(tanggal.map(x => [x.type, x.value]));
      const stamp = `${part.year}${part.month}${part.day}`;
      const no = `BD-${stamp}-${randomInt(100000, 1000000)}`;
      const ext = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }[bukti.type];
      const bytes = new Uint8Array(await bukti.arrayBuffer());
      const proof = { name: `${no}-bukti-dp.${ext}`, mimeType: bukti.type, base64: Buffer.from(bytes).toString('base64') };
      const order = {
        no, waktu: d.toISOString(), nama, wa, desain, lengan, ukuran, jumlah,
        harga, total, dp: CONFIG.dp, sisa: Math.max(0, total - CONFIG.dp),
        catatan, bukti: proof.name, status: 'Menunggu verifikasi',
      };
      const result = await kirimKeSheets(order, proof);
      return json({
        ok: true, no,
        tgl: new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }).format(d) + ' WIB',
        harga, total, sisa: order.sisa, sheets_synced: true, bukti_url: result.buktiUrl || '',
      });
    } catch (error) {
      console.error('Order API error:', error);
      return json({ ok: false, error: error.message || 'Pesanan gagal disimpan. Silakan coba lagi.' }, 502);
    }
  },
};
