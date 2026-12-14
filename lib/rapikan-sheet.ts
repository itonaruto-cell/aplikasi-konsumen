import { sheetsApi } from './sheets-api';

// Rapikan file Google Sheets UTAMA aplikasi supaya tidak kena batas ukuran Google
// ("This document is too large to continue editing" — batas 10 juta sel, sel kosong ikut dihitung).
// 1. Setiap tab: hapus baris & kolom KOSONG di luar data (disisakan cadangan 200 baris & minimal 26 kolom A–Z).
//    Isi dibaca sebagai RUMUS, jadi sel berumus tidak dianggap kosong.
// 2. Tab FOTO: hapus baris salinan foto visit (dari Apps Script) yang lebih tua dari `hari` hari (default 30),
//    serta baris yang sudah "dibersihkan". Foto aslinya tetap ada di Google Drive.
//    Foto yang diunggah langsung dari aplikasi (banding/plan/prospek) TIDAK dihapus.
const SISA_BARIS = 200;
const MIN_KOLOM = 26;
const FOTO_APLIKASI = /^(banding|plan|prospek)_/;

type Tab = { sheetId: number; title: string; rows: number; cols: number; frozenRows: number; frozenCols: number };
type Rencana = { tab: string; sel: number; selSesudah: number; hapusBaris: number; hapusKolom: number; hapusFoto?: number };

const kutip = (t: string) => `'${t.replace(/'/g, "''")}'`;


export const terlaluBesar = (err: unknown) => /too large to continue editing/i.test(String((err as Error)?.message || err));

export async function rapikanSheet(jalan: boolean, hari = 30) {
  const spreadsheetId = process.env.GOOGLE_SHEET_ID as string;
  const api = sheetsApi();
  const meta = await api.spreadsheets.get({
    spreadsheetId,
    fields: 'sheets.properties(sheetId,title,gridProperties(rowCount,columnCount,frozenRowCount,frozenColumnCount))',
  });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const tabs: Tab[] = ((meta.data as any).sheets || []).map((x: any) => ({
    sheetId: x.properties.sheetId, title: x.properties.title,
    rows: x.properties.gridProperties?.rowCount || 0, cols: x.properties.gridProperties?.columnCount || 0,
    frozenRows: x.properties.gridProperties?.frozenRowCount || 0, frozenCols: x.properties.gridProperties?.frozenColumnCount || 0,
  }));

  const rencana: Rencana[] = [];
  const permintaan: unknown[] = [];
  const batas = Date.now() - hari * 86_400_000;

  for (const t of tabs) {
    const r: Rencana = { tab: t.title, sel: t.rows * t.cols, selSesudah: t.rows * t.cols, hapusBaris: 0, hapusKolom: 0 };
    let barisDipakai = 0, kolomDipakai = 0;
    const tabReq: unknown[] = [];

    if (t.title === 'FOTO') {
      const res = await api.spreadsheets.values.get({ spreadsheetId, range: `${kutip(t.title)}!A1:C` });
      const vals = res.data.values || [];
      barisDipakai = vals.length; kolomDipakai = 7;
      // baris (0-based) yang dihapus: lewati judul (baris 0)
      const hapus: number[] = [];
      vals.forEach((v, i) => {
        if (i === 0) return;
        const id = String(v[0] || ''), mime = String(v[1] || ''), dibuat = Date.parse(String(v[2] || ''));
        if (!id || FOTO_APLIKASI.test(id)) return;
        if (mime === 'dibersihkan' || (Number.isFinite(dibuat) && dibuat < batas)) hapus.push(i);
      });
      r.hapusFoto = hapus.length;
      // gabungkan baris berurutan, hapus dari bawah ke atas supaya nomor baris tidak bergeser
      const rentang: [number, number][] = [];
      for (const i of hapus) {
        const last = rentang[rentang.length - 1];
        if (last && last[1] === i) last[1] = i + 1; else rentang.push([i, i + 1]);
      }
      rentang.reverse().forEach(([a, b]) => tabReq.push({ deleteDimension: { range: { sheetId: t.sheetId, dimension: 'ROWS', startIndex: a, endIndex: b } } }));
      barisDipakai -= hapus.length;
    } else {
      const res = await api.spreadsheets.values.get({ spreadsheetId, range: kutip(t.title), valueRenderOption: 'FORMULA' });
      const vals = res.data.values || [];
      barisDipakai = vals.length;
      kolomDipakai = vals.reduce((m, v) => Math.max(m, v.length), 0);
    }

    // Sisa grid setelah dirapikan
    const sisaBaris = Math.max(barisDipakai + SISA_BARIS, t.frozenRows + 1, 2);
    const sisaKolom = Math.max(kolomDipakai + 2, MIN_KOLOM, t.frozenCols + 1);
    const barisSekarang = t.rows - (r.hapusFoto || 0);
    if (barisSekarang > sisaBaris) {
      r.hapusBaris = barisSekarang - sisaBaris;
      tabReq.push({ deleteDimension: { range: { sheetId: t.sheetId, dimension: 'ROWS', startIndex: sisaBaris, endIndex: barisSekarang } } });
    }
    if (t.cols > sisaKolom) {
      r.hapusKolom = t.cols - sisaKolom;
      tabReq.push({ deleteDimension: { range: { sheetId: t.sheetId, dimension: 'COLUMNS', startIndex: sisaKolom, endIndex: t.cols } } });
    }
    // Urutan sudah benar: hapus foto lama (dari bawah ke atas) → potong baris kosong di bawah → potong kolom
    permintaan.push(...tabReq);
    r.selSesudah = Math.min(barisSekarang, sisaBaris) * Math.min(t.cols, sisaKolom);
    rencana.push(r);
  }

  const selSebelum = rencana.reduce((a, r) => a + r.sel, 0);
  const selSesudah = rencana.reduce((a, r) => a + r.selSesudah, 0);
  const selDibuang = selSebelum - selSesudah;
  const ringkas = {
    mode: jalan ? 'DIJALANKAN' : 'PRATINJAU (belum ada yang diubah)',
    selSebelum, selDibuang, selSesudah, batasGoogle: 10_000_000,
    fotoDihapus: rencana.reduce((a, r) => a + (r.hapusFoto || 0), 0),
    tab: rencana.filter((r) => r.hapusBaris || r.hapusKolom || r.hapusFoto).sort((a, b) => b.sel - a.sel),
    tabTanpaPerubahan: rencana.filter((r) => !(r.hapusBaris || r.hapusKolom || r.hapusFoto)).map((r) => `${r.tab} (${r.sel} sel)`),
  };
  if (jalan) {
    for (let i = 0; i < permintaan.length; i += 100) {
      await api.spreadsheets.batchUpdate({ spreadsheetId, requestBody: { requests: permintaan.slice(i, i + 100) } });
    }
    console.info('Rapikan sheet utama:', JSON.stringify({ selSebelum, selDibuang, fotoDihapus: ringkas.fotoDihapus }));
  }
  return { ...ringkas, selesai: jalan };
}

// Rapikan otomatis saat file penuh: paling sering sekali per jam per server.
let terakhirOtomatis = 0;
export async function rapikanKalauPenuh(err: unknown): Promise<boolean> {
  if (!terlaluBesar(err) || Date.now() - terakhirOtomatis < 60 * 60_000) return false;
  terakhirOtomatis = Date.now();
  try {
    const h = await rapikanSheet(true);
    console.info('Rapikan otomatis (file penuh) selesai:', JSON.stringify({ selSebelum: h.selSebelum, selSesudah: h.selSesudah, fotoDihapus: h.fotoDihapus, tab: h.tab.map((t) => t.tab) }));
    return true;
  } catch (e) { console.error('Rapikan otomatis gagal:', e); return false; }
}
