// Bulan arsip yang sedang dilihat di aplikasi ('' = bulan berjalan). Dipakai daftar konsumen cair & data OI
// supaya ikut mengambil data bulan arsip yang sama. cabang 'kendal' = arsip cabang lama.
let aktif = '', cabang = '';
const pendengar = new Set<() => void>();
export const bulanArsip = () => aktif;
export const kunciArsip = () => `${cabang}|${aktif}`;
export function aturBulanArsip(b: string, cab = '') { if (b === aktif && cab === cabang) return; aktif = b; cabang = cab; pendengar.forEach((f) => f()); }
export function dengarArsip(f: () => void) { pendengar.add(f); return () => { pendengar.delete(f); }; }
export const dgnBulan = (url: string) => (aktif ? `${url}${url.includes('?') ? '&' : '?'}bulan=${aktif}${cabang ? `&cabang=${cabang}` : ''}` : url);

// Bulan yang tersimpan di arsip Marketing Kendal (sudah tidak bertambah)
export const BULAN_KENDAL = ['2026-12', '2026-11', '2026-10'];
