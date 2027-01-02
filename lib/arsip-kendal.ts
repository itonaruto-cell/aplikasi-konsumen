import type { NextRequest } from 'next/server';
import { bolehKudus } from './kudus-akses';

// Arsip Marketing Kendal (Okt–Des 2026): dibaca dari file MASTER Kendal (GOOGLE_SHEET_ID_KENDAL), hanya untuk akun pemilik.
// Mengembalikan: '' = bukan permintaan arsip Kendal, null = tidak boleh / belum diatur, selain itu ID file MASTER Kendal.
export function fileKendal(req: NextRequest, email: string): string | null {
  if (req.nextUrl.searchParams.get('cabang') !== 'kendal') return '';
  return bolehKudus(email) ? process.env.GOOGLE_SHEET_ID_KENDAL || null : null;
}
