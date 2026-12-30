import { NextResponse, type NextRequest } from 'next/server';
import { verifySession, SESSION_COOKIE } from '../../../lib/session';
import { getRole } from '../../../lib/access';
import { bacaKudus, bolehKudus, simpanCatatanKudus } from '../../../lib/kudus-store';

export const dynamic = 'force-dynamic';

// Rekap Cabang Kudus: hanya akun pribadi pemilik (lihat KUDUS_EMAIL). Akun lain selalu 404.
async function akses(req: NextRequest) {
  const s = await verifySession(req.cookies.get(SESSION_COOKIE)?.value);
  if (!s || !bolehKudus(s.email) || !(await getRole(s.email))) return null;
  return s;
}
const tidakAda = () => NextResponse.json({ error: 'Tidak ditemukan.' }, { status: 404 });

export async function GET(req: NextRequest) {
  if (!(await akses(req))) return tidakAda();
  try {
    return NextResponse.json(await bacaKudus(), { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    console.error('Gagal membaca rekap Kudus:', err);
    return NextResponse.json({ error: 'Rekap Kudus belum bisa dibaca. Coba lagi sebentar.' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  if (!(await akses(req))) return tidakAda();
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
