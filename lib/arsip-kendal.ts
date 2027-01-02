import type { NextRequest } from 'next/server';
import { izinRekap } from './access';
import { visitPrioritas } from './visit-progres';
import type { Performa } from './performa-types';

// Arsip Marketing Kendal (Okt–Des 2026): dibaca dari file MASTER Kendal (GOOGLE_SHEET_ID_KENDAL).
// izin 'penuh' (pemilik) = semua isi; 'baca' = hanya angka performa, tanpa satu pun nama konsumen / MA.
// Mengembalikan: '' = bukan permintaan arsip Kendal, null = tidak boleh / belum diatur, selain itu ID file MASTER Kendal.
export function fileKendal(req: NextRequest, email: string, angkaBoleh = false): string | null {
  if (req.nextUrl.searchParams.get('cabang') !== 'kendal') return '';
  const izin = izinRekap(email);
  return izin === 'penuh' || (angkaBoleh && izin === 'baca') ? process.env.GOOGLE_SHEET_ID_KENDAL || null : null;
}

// Buang semua daftar konsumen & MA. Jumlah visit per prioritas dihitung dulu dari daftarnya, supaya angkanya tetap sama.
export function angkaSaja(d: Performa): Performa {
  const brand = ['mobilku', 'motorku'] as const;
  const status = brand.map((s) => {
    const p = visitPrioritas(d, s);
    const baris = (judul: string, f: (x: (typeof p)[number]) => number) => [judul, ...p.map(f)];
    return { s, t: 'Status visit', h: ['STATUS VISIT', 'Prioritas 1', 'Prioritas 2', 'Prioritas 3'],
      r: [baris('Bertemu', (x) => x.bt), baris('Tidak Bertemu', (x) => x.tb), baris('Belum Visit', (x) => x.bl), baris('Grand Total', (x) => x.tot)] };
  });
  return {
    cabang: d.cabang, updated: d.updated, dikirim: d.dikirim, bulan: d.bulan, cabangTotal: d.cabangTotal,
    salesBrand: d.salesBrand, salesLalu: d.salesLalu,
    ...(d.aktivitas ? { aktivitas: { visit: d.aktivitas.visit, maintain: d.aktivitas.maintain, rekrut: d.aktivitas.rekrut } } : {}),
    orang: (d.orang || []).map((o) => ({
      ...o,
      ...(o.visit ? { visit: { ...o.visit, list: undefined } } : {}),
      ...(o.maintain ? { maintain: { ...o.maintain, list: undefined } } : {}),
    })),
    blok: [...(d.blok || []).filter((b) => b.t.toLowerCase() !== 'status visit'), ...status],
    angkaSaja: true,
  };
}
