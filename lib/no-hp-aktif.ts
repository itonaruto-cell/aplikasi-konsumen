// Nomor HP konsumen aktif yang benar, dari tab "NO KONSUMEN AKTIF" (kolom ORDER_NO, NAMA KONSUMEN, NO HP; dua baris
// pertama tab boleh berisi catatan). Dipakai menimpa kolom NO HP dari Sheet1 SAAT DIBACA; isi Sheet1 tidak diubah.
// Pencocokan: nomor kontrak (ORDER_NO) dulu; kalau kontrak di Sheet1 kosong/tidak ketemu, pakai nama
// asalkan nama itu hanya satu di daftar aktif dan satu di Sheet1 (kalau kembar, dilewati supaya tidak tertukar).

export const TAB_NO_AKTIF = 'NO KONSUMEN AKTIF';
export type PetaHp = { kontrak: Map<string, string>; nama: Map<string, string | null> };

const digit = (v: unknown) => String(v ?? '').replace(/\D/g, '');
const namaKunci = (v: unknown) => String(v ?? '').toUpperCase().replace(/[^A-Z ]/g, ' ').replace(/\s+/g, ' ').trim();
export const hpBersih = (v: unknown) => {
  let d = digit(v);
  if (d.startsWith('62')) d = '0' + d.slice(2);
  else if (d.startsWith('8')) d = '0' + d;
  return d.length >= 9 && d.length <= 15 ? d : '';
};

export function petaHp(grid: unknown[][]): PetaHp {
  const peta: PetaHp = { kontrak: new Map(), nama: new Map() };
  const h = grid.findIndex((r, i) => i < 6 && (r || []).some((c) => String(c ?? '').trim().toUpperCase() === 'ORDER_NO'));
  if (h < 0) return peta;
  const head = grid[h].map((c) => String(c ?? '').trim().toUpperCase());
  const iO = head.indexOf('ORDER_NO'), iN = head.findIndex((x) => x.startsWith('NAMA')), iH = head.findIndex((x) => x === 'NO HP' || x === 'HP');
  if (iH < 0) return peta;
  for (const r of grid.slice(h + 1)) {
    const hp = hpBersih(r?.[iH]);
    if (!hp) continue;
    const k = digit(r?.[iO]);
    if (k.length >= 8) peta.kontrak.set(k, hp);
    const n = namaKunci(r?.[iN]);
    if (n) peta.nama.set(n, peta.nama.has(n) ? null : hp);
  }
  return peta;
}

// Mengembalikan baris Sheet1 dengan NO HP sudah dibenarkan (baris asli tidak diubah)
export function timpaHp(head: string[], rows: unknown[][], peta: PetaHp): unknown[][] {
  const up = head.map((x) => x.trim().toUpperCase());
  const iH = up.findIndex((x) => x === 'NO HP' || x === 'NO. HP' || x === 'HP');
  const iO = up.findIndex((x) => x === 'ORDER_NO' || x === 'ORDER NO' || x === 'NO KONTRAK');
  const iN = up.findIndex((x) => x === 'NAMA KONSUMEN' || x === 'NAMA');
  if (iH < 0 || (!peta.kontrak.size && !peta.nama.size)) return rows;
  const jumlahNama = new Map<string, number>();
  for (const r of rows) { const n = namaKunci(r[iN]); if (n) jumlahNama.set(n, (jumlahNama.get(n) || 0) + 1); }
  return rows.map((r) => {
    let hp = iO >= 0 ? peta.kontrak.get(digit(r[iO])) : undefined;
    if (!hp && iN >= 0) { const n = namaKunci(r[iN]); if (n && jumlahNama.get(n) === 1) hp = peta.nama.get(n) || undefined; }
    if (!hp) return r;
    const baru = r.slice(); while (baru.length <= iH) baru.push('');
    baru[iH] = hp;
    return baru;
  });
}
