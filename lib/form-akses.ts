import { keyOf } from './performa-calc';

// Aturan bersama untuk form Banding, Entertain, Surat, dan Report Survey.

type Sesi = { role: string; aku: string; s: { email: string; name?: string } };
type Rekam = { oleh?: string; diubah?: string; diubahOleh?: string };

/** Nama yang dicatat sebagai pembuat/pengubah form (sama seperti kolom OLEH selama ini). */
export const namaSaya = (x: Sesi) => x.aku || x.s.name || x.s.email;

/** Penanda pengubah terakhir: email, supaya tidak tertukar kalau ada nama yang mirip. */
export const pengubah = (x: Sesi) => x.s.email.toLowerCase();

/**
 * Boleh menghapus form? Hanya pembuatnya, SPV, atau owner.
 * (Melihat & mengubah tetap boleh untuk semua akun yang login, seperti sebelumnya.)
 */
export function bolehHapus(x: Sesi, f: Rekam): boolean {
  if (x.role === 'owner' || x.role === 'spv') return true;
  const oleh = keyOf(f.oleh || '');
  if (!oleh) return false;
  return [x.aku, x.s.name, x.s.email].some((n) => !!n && keyOf(n) === oleh);
}

/**
 * Cek bentrok simpan: form di server sudah diubah ORANG LAIN setelah versi yang sedang dibuka di HP ini.
 * Simpanan berturut-turut dari orang yang sama (simpan otomatis, draf di HP) tidak pernah dianggap bentrok.
 * Mengembalikan pesan error, atau null kalau aman.
 */
export function cekBentrok(x: Sesi, kiriman: Rekam, lama: Rekam): string | null {
  const versiHp = kiriman.diubah || '';
  if (!versiHp || !lama.diubah || !lama.diubahOleh) return null;   // form lama (belum tercatat pengubahnya): lewati
  if (lama.diubahOleh === pengubah(x)) return null;
  if (versiHp >= lama.diubah) return null;
  const jam = new Date(lama.diubah).toLocaleTimeString('id-ID', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit' });
  return `Form ini baru saja diubah orang lain (jam ${jam}). Tutup form, muat ulang halaman, lalu buka lagi supaya perubahan mereka tidak tertimpa.`;
}
