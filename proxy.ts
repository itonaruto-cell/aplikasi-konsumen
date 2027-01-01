import { NextResponse, type NextRequest } from 'next/server';
import { verifySession, SESSION_COOKIE } from './lib/session';

// Semua halaman & data wajib login dengan akun Google (email).
// Pengecualian: halaman login, proses login, manifest, ikon, dan assetlinks,
// serta kiriman performa & notifikasi dari Apps Script (dicek sendiri dengan PERFORMA_SECRET), tugas terjadwal dari
// Vercel Cron /api/cron/* (masing-masing dicek sendiri dengan CRON_SECRET), dan service worker.
const KIRIMAN = ['/api/performa/push', '/api/performa/tarikan', '/api/performa/blok', '/api/push/kirim', '/api/foto/push'];

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (pathname === '/login' || pathname.startsWith('/api/auth/')) return NextResponse.next();
  // Apps Script cabang lama (Kendal) masih mengirim tiap 30 menit. Supaya datanya tidak masuk ke file Kudus, semua kiriman
  // dijeda sampai pantauan Kudus tersambung (isi TERIMA_KIRIMAN=ya di Vercel, dan ganti PERFORMA_SECRET).
  if (KIRIMAN.includes(pathname) && process.env.TERIMA_KIRIMAN !== 'ya') {
    return NextResponse.json({ ok: true, dilewati: true, pesan: 'Kiriman dijeda: aplikasi sudah pindah ke cabang Kudus.' });
  }
  if (pathname === '/api/performa/push' || pathname === '/api/performa/tarikan' || pathname === '/api/performa/blok' || pathname === '/api/push/kirim' || pathname === '/api/foto/push' || pathname.startsWith('/api/cron/')) return NextResponse.next();

  const session = await verifySession(req.cookies.get(SESSION_COOKIE)?.value);
  if (session) return NextResponse.next();

  if (pathname.startsWith('/api/')) {
    return NextResponse.json({ error: 'Silakan login dulu.' }, { status: 401 });
  }
  return NextResponse.redirect(new URL('/login', req.url));
}

export const config = {
  matcher: [
    '/((?!manifest.json|sw.js|icon-|.well-known|_next/static|_next/image|favicon.ico).*)',
  ],
};
