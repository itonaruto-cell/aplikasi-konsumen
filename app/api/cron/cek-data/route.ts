import { NextResponse, type NextRequest } from 'next/server';
import { timingSafeEqual } from 'node:crypto';
import { arsipkan, isiSales, loadPerforma } from '../../../../lib/performa';
import { getAccessList } from '../../../../lib/access';
import { listSubs, sendMany } from '../../../../lib/notif';
import { cekData } from '../../../../lib/performa-calc';
import { bersihkanFotoLama } from '../../../../lib/foto-store';
import { cekUkuran } from '../../../../lib/jaga-sheet';

export const dynamic = 'force-dynamic';

// Dipanggil Vercel Cron setiap pagi (lihat vercel.json), terpisah dari Apps Script.
// Kalau data pantauan masih bulan lalu atau kiriman Apps Script berhenti, owner dikirimi notifikasi HP.
// Vercel mengirim header "Authorization: Bearer <CRON_SECRET>"; tanpa CRON_SECRET di Vercel, rute ini menolak.
function cronOk(auth: string | null): boolean {
  const expected = process.env.CRON_SECRET || '';
  if (!expected || !auth) return false;
  const a = Buffer.from(auth), b = Buffer.from(`Bearer ${expected}`);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function GET(req: NextRequest) {
  if (!cronOk(req.headers.get('authorization'))) return NextResponse.json({ error: 'Kunci salah.' }, { status: 401 });
  // Bersihkan salinan foto visit lama (default 90 hari; atur lewat FOTO_SIMPAN_HARI di Vercel, 0 = jangan bersihkan)
  try {
    const hari = Number(process.env.FOTO_SIMPAN_HARI ?? 90);
    const n = await bersihkanFotoLama(hari);
    if (n) console.info(`Foto visit lama dibersihkan: ${n}`);
  } catch (err) { console.error('Bersihkan foto lama gagal:', err); }
  // Cek ukuran file Sheets: peringatkan owner sebelum file penuh & dikunci Google
  try {
    const u = await cekUkuran();
    console.info('Ukuran file Sheets:', JSON.stringify({ sel: u.sel, persen: u.persen, foto: u.foto, terbesar: u.terbesar }));
    if (u.pesan.length) {
      const pemilik = new Set([
        ...(process.env.OWNER_EMAIL || '').split(',').map((x) => x.trim().toLowerCase()).filter(Boolean),
        ...(await getAccessList()).filter((a) => a.role === 'owner').map((a) => a.email.toLowerCase()),
      ]);
      const subsOwner = (await listSubs()).filter((s) => pemilik.has(s.email.toLowerCase()));
      await sendMany(subsOwner, () => ({ title: 'File Google Sheets aplikasi hampir penuh', body: u.pesan.join(' '), url: '/', tag: 'ukuran-sheet' }));
      console.warn('Peringatan ukuran file:', u.pesan.join(' '));
    }
  } catch (err) { console.error('Cek ukuran file gagal:', err); }
  const data = await loadPerforma();
  if (!data) return NextResponse.json({ ok: true, tingkat: 'kosong' });
  // Arsip harian bulan berjalan (ditimpa tiap hari): data akhir bulan tetap tersimpan walau file bulan baru belum tersambung
  if (isiSales(data)) await arsipkan(data);
  const cek = cekData(data);
  if (cek.tingkat !== 'gawat') return NextResponse.json({ ok: true, tingkat: cek.tingkat });

  const owner = new Set([
    ...(process.env.OWNER_EMAIL || '').split(',').map((x) => x.trim().toLowerCase()).filter(Boolean),
    ...(await getAccessList()).filter((a) => a.role === 'owner').map((a) => a.email.toLowerCase()),
  ]);
  const subs = (await listSubs()).filter((s) => owner.has(s.email.toLowerCase()));
  const r = await sendMany(subs, () => ({
    title: cek.sebab === 'bulan' ? 'Pantauan masih data bulan lalu' : 'Kiriman pantauan berhenti',
    body: `${cek.teks} Buka Pantau → Cara memperbaiki.`,
    url: '/',
    tag: 'cek-data',
  }));
  console.warn('Cek data pantauan:', cek.teks, JSON.stringify(r));
  return NextResponse.json({ ok: true, tingkat: cek.tingkat, langganan: subs.length, ...r });
}
