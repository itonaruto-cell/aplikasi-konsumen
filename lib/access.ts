import { sheetsApi } from './sheets-api';
import { bolehKudus } from './kudus-akses';

// Siapa boleh masuk & perannya.
// - OWNER_EMAIL (Environment Variable di Vercel): selalu owner, pisahkan dengan koma kalau lebih dari satu.
// - Tab "AKSES" di Google Sheets: kolom A = EMAIL, kolom B = ROLE, kolom C = NAMA (opsional). Mulai baris 2.
//   NAMA = nama persis seperti di sheet pantauan (mis. MUHAMMAD NAUFAL RAFLI AL HAFIZ), supaya
//   halaman Performa tahu "Kamu" yang mana. Kalau kosong, dicocokkan dari nama akun Google.
//     owner    = semua fitur, termasuk nomor HP konsumen & aktivitas tim
//     konsumen = performa tim + database konsumen (tanpa nomor HP)
//     spv      = performa tim + database konsumen (tanpa nomor HP) + lihat & ubah plan dan bahan semua orang
//     tim      = hanya performa tim
// - AKSES_TAMBAHAN (Environment Variable di Vercel): email=peran, pisahkan dengan koma. Kalau email itu juga ada di tab
//   AKSES, peran di tab AKSES yang dipakai. Tidak bisa memberi peran owner.
//   Tambahkan +rekap (mis. a@gmail.com=konsumen+rekap) untuk membuka rekap LTV & konsumen Kudus (tanpa No HP, noted, agent)
//   dan angka performa Kendal (tanpa nama konsumen). Tambahkan +revisi untuk boleh mengubah data di Cari konsumen,
//   dan +hp untuk boleh melihat nomor HP di sana. Contoh: a@gmail.com=konsumen+rekap+revisi+hp
//   Email yang tidak ada di daftar tidak bisa masuk. ROLE kosong/lainnya dianggap "tim".

export type Role = 'owner' | 'spv' | 'konsumen' | 'tim';

// Boleh membuka database konsumen?
export const canSeeKonsumen = (role: Role | null | undefined) => role === 'owner' || role === 'spv' || role === 'konsumen';
// Boleh melihat & mengubah plan dan bahan semua orang?
export const lihatTim = (role: Role | string | null | undefined) => role === 'owner' || role === 'spv';

// Cache daftar akses. Kalau baca Google Sheets gagal (mis. kena batas kuota 429), daftar terakhir yang
// berhasil tetap dipakai, supaya akun yang sudah terdaftar tidak tiba-tiba dianggap belum terdaftar.
let cache: { at: number; ttl: number; map: Map<string, Role>; names: Map<string, string> } | null = null;
const CACHE_MS = 2 * 60_000;
const CACHE_GAGAL_MS = 15_000;

function sheetsClient() {
  return sheetsApi();
}

async function loadAccessSheet(): Promise<{ ok: boolean; map: Map<string, Role>; names: Map<string, string> }> {
  const map = new Map<string, Role>();
  const names = new Map<string, string>();
  try {
    const res = await sheetsClient().spreadsheets.values.get({
      spreadsheetId: process.env.GOOGLE_SHEET_ID,
      range: 'AKSES!A2:C',
    });
    for (const row of res.data.values || []) {
      const email = String(row[0] || '').trim().toLowerCase();
      if (!email || !email.includes('@')) continue;
      const role = String(row[1] || '').trim().toLowerCase();
      map.set(email, role === 'owner' ? 'owner' : role === 'spv' ? 'spv' : role === 'konsumen' ? 'konsumen' : 'tim');
      const nama = String(row[2] || '').trim();
      if (nama) names.set(email, nama);
    }
  } catch (err) {
    console.error('Gagal membaca tab AKSES:', err);
    return { ok: false, map, names };
  }
  return { ok: true, map, names };
}

async function loadCache() {
  const sekarang = Date.now();
  if (cache && sekarang - cache.at < cache.ttl) return cache;
  const hasil = await loadAccessSheet();
  if (hasil.ok) {
    cache = { at: sekarang, ttl: CACHE_MS, map: hasil.map, names: hasil.names };
  } else if (cache) {
    // Gagal baca: pakai daftar terakhir yang berhasil, coba lagi sebentar lagi
    cache = { ...cache, at: sekarang, ttl: CACHE_GAGAL_MS };
  } else {
    cache = { at: sekarang, ttl: CACHE_GAGAL_MS, map: hasil.map, names: hasil.names };
  }
  return cache;
}

async function accessMap(): Promise<Map<string, Role>> {
  return (await loadCache()).map;
}

// Nama anggota di sheet pantauan (kolom C tab AKSES), kalau diisi
export async function getPerfName(email: string): Promise<string | null> {
  return (await loadCache()).names.get(email.trim().toLowerCase()) ?? null;
}

function ownerEmails(): string[] {
  return (process.env.OWNER_EMAIL || '')
    .split(',')
    .map((x) => x.trim().toLowerCase())
    .filter(Boolean);
}

function aksesTambahan(): Map<string, Role> {
  const map = new Map<string, Role>();
  for (const x of (process.env.AKSES_TAMBAHAN || '').split(',')) {
    const [email, role] = x.split('=').map((t) => t.trim().toLowerCase());
    if (email?.includes('@')) { const r = (role || '').split('+')[0]; map.set(email, r === 'spv' || r === 'konsumen' ? r : 'tim'); }
  }
  return map;
}

// Tanda tambahan di AKSES_TAMBAHAN, mis. a@gmail.com=konsumen+rekap+revisi+hp
function punyaTanda(email: string, tanda: 'rekap' | 'revisi' | 'hp'): boolean {
  const e = email.trim().toLowerCase();
  return (process.env.AKSES_TAMBAHAN || '').toLowerCase().split(',').some((x) => {
    const [em, peran] = x.split('=').map((t) => t.trim());
    return em === e && (peran || '').split('+').slice(1).includes(tanda);
  });
}

// Izin rekap Kudus & arsip Kendal: 'penuh' = pemilik, 'baca' = akun bertanda +rekap, '' = tidak ada
export const izinRekap = (email: string): 'penuh' | 'baca' | '' => (bolehKudus(email) ? 'penuh' : punyaTanda(email, 'rekap') ? 'baca' : '');
// Boleh mengubah data di Cari konsumen: owner, dan akun bertanda +revisi
export const izinRevisi = (email: string, role: Role | null): boolean => role === 'owner' || (canSeeKonsumen(role) && punyaTanda(email, 'revisi'));
// Boleh melihat nomor HP di Cari konsumen (dan mengisinya kalau juga punya izin revisi): owner, dan akun bertanda +hp
export const izinHp = (email: string, role: Role | null): boolean => role === 'owner' || (canSeeKonsumen(role) && punyaTanda(email, 'hp'));

export async function getRole(email: string): Promise<Role | null> {
  const e = email.trim().toLowerCase();
  if (ownerEmails().includes(e)) return 'owner';
  return (await accessMap()).get(e) ?? aksesTambahan().get(e) ?? null;
}

// Semua email yang terdaftar (owner dari Vercel + isi tab AKSES).
export async function getAccessList(): Promise<{ email: string; role: Role }[]> {
  const map = new Map<string, Role>([...aksesTambahan(), ...(await accessMap())]);
  ownerEmails().forEach((e) => map.set(e, 'owner'));
  return Array.from(map, ([email, role]) => ({ email, role }));
}
