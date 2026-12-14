import { NextResponse, type NextRequest } from 'next/server';
import { verifySession, SESSION_COOKIE } from '../../../../lib/session';
import { getRole } from '../../../../lib/access';
import { rapikanSheet } from '../../../../lib/rapikan-sheet';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

// Khusus owner. /api/admin/rapikan-sheet = PRATINJAU (tidak mengubah apa pun); ?jalan=ya = benar-benar merapikan.
export async function GET(req: NextRequest) {
  const s = await verifySession(req.cookies.get(SESSION_COOKIE)?.value);
  if (!s) return NextResponse.json({ error: 'Silakan login dulu.' }, { status: 401 });
  if ((await getRole(s.email)) !== 'owner') return NextResponse.json({ error: 'Khusus owner.' }, { status: 403 });
  const jalan = req.nextUrl.searchParams.get('jalan') === 'ya';
  const hari = Math.max(7, Number(req.nextUrl.searchParams.get('hari') || 30) || 30);
  try {
    const h = await rapikanSheet(jalan, hari);
    return NextResponse.json(jalan ? h : { ...h, lanjut: 'Kalau sudah yakin, buka alamat yang sama dengan ?jalan=ya di belakangnya.' });
  } catch (err) {
    console.error('Rapikan sheet gagal:', err);
    return NextResponse.json({ error: `Gagal: ${(err as Error).message}` }, { status: 500 });
  }
}
