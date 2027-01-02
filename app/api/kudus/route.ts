import { NextResponse, type NextRequest } from 'next/server';
import { verifySession, SESSION_COOKIE } from '../../../lib/session';
import { getRole, izinRekap } from '../../../lib/access';
import { bacaKudus, simpanCatatanKudus } from '../../../lib/kudus-store';

export const dynamic = 'force-dynamic';

// Rekap Cabang Kudus: pemilik (KUDUS_EMAIL) penuh; akun bertanda +rekap hanya membaca LTV & konsumen. Akun lain selalu 404.
async function akses(req: NextRequest) {
  const s = await verifySession(req.cookies.get(SESSION_COOKIE)?.value);
  const izin = s ? izinRekap(s.email) : '';
  if (!s || !izin || !(await getRole(s.email))) return null;
  return izin;
}
const tidakAda = () => NextResponse.json({ error: 'Tidak ditemukan.' }, { status: 404 });

export async function GET(req: NextRequest) {
  const izin = await akses(req);
  if (!izin) return tidakAda();
  try {
    const isi = await bacaKudus();
    // No HP, noted, dan rekap agent milik pemilik: tidak pernah dikirim ke akun lain
    return NextResponse.json(izin === 'penuh' ? isi : { konsumen: isi.konsumen, agent: [], catatan: [], baca: true }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    console.error('Gagal membaca rekap Kudus:', err);
    return NextResponse.json({ error: 'Rekap Kudus belum bisa dibaca. Coba lagi sebentar.' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  if ((await akses(req)) !== 'penuh') return tidakAda();
  const b = await req.json().catch(() => null) as Record<string, unknown> | null;
  const kunci = String(b?.kunci ?? '').trim().slice(0, 120);
  const jenis = b?.jenis === 'agent' ? 'agent' : 'konsumen';
  if (!kunci) return NextResponse.json({ error: 'Data tidak lengkap.' }, { status: 400 });
  const hp = String(b?.hp ?? '').replace(/[^\d+\-\s]/g, '').trim().slice(0, 40);
  const noted = String(b?.noted ?? '').slice(0, 3000);
  const nama = String(b?.nama ?? '').slice(0, 120);
  const diubah = new Date().toISOString();
  try {
    await simpanCatatanKudus({ kunci, jenis, nama, hp, noted, diubah });
    return NextResponse.json({ ok: true, catatan: { kunci, jenis, nama, hp, noted, diubah } });
  } catch (err) {
    console.error('Gagal menyimpan catatan Kudus:', err);
    return NextResponse.json({ error: 'Catatan belum tersimpan. Coba lagi.' }, { status: 500 });
  }
}
