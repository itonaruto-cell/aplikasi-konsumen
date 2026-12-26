import { sheetsApi } from './sheets-api';

// Pindah file Google Sheets UTAMA (MASTER) ke file baru, dipakai saat file lama sudah dikunci Google
// ("This document has grown too large and has been placed in permanent read-only mode").
// File lama masih bisa DIBACA, jadi setiap tab disalin utuh (format & rumus ikut) ke file baru,
// KECUALI tab FOTO (penyebab file penuh):
//  - foto yang diunggah dari aplikasi (banding/plan/prospek) dipindah ke file foto (GOOGLE_SHEET_ID_FOTO),
//  - salinan foto visit dari Apps Script tidak dipindah (aslinya tetap ada di Google Drive).
// Aman dijalankan ulang: tab yang sudah ada di file baru dilewati, foto yang sudah ada tidak dikirim lagi.
const FOTO_APLIKASI = /^(banding|plan|prospek)_/;
const KOSONG = '__kosong_hapus__';

type Props = { sheetId: number; title: string; index: number };
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const props = (meta: any): Props[] => (meta?.sheets || []).map((s: any) => s.properties as Props);

export async function pindahMaster(lama: string, baru: string) {
  const api = sheetsApi();
  const asal = props((await api.spreadsheets.get({ spreadsheetId: lama, fields: 'sheets.properties(sheetId,title,index)' })).data)
    .sort((a, b) => a.index - b.index);
  let tujuan = props((await api.spreadsheets.get({ spreadsheetId: baru, fields: 'sheets.properties(sheetId,title,index)' })).data);
  const namaAsal = new Set(asal.map((t) => t.title));
  const hasil = { disalin: [] as string[], sudahAda: [] as string[], gagal: [] as string[], fotoAplikasi: 0 };

  // Tab bawaan file baru ("Sheet1"/"Lembar1") yang belum dipakai: beri nama sementara supaya tidak bentrok, hapus di akhir
  const bawaan = tujuan.filter((t) => /^(Sheet|Lembar)\s?\d+$/.test(t.title) && !namaAsal.has(`${t.title}__`));
  if (tujuan.length === bawaan.length && bawaan.length) {   // file baru yang masih kosong
    await api.spreadsheets.batchUpdate({ spreadsheetId: baru, requestBody: { requests: bawaan.map((t) => ({ updateSheetProperties: { properties: { sheetId: t.sheetId, title: `${KOSONG}${t.sheetId}` }, fields: 'title' } })) } });
  }
  tujuan = props((await api.spreadsheets.get({ spreadsheetId: baru, fields: 'sheets.properties(sheetId,title,index)' })).data);
  const adaDiTujuan = new Set(tujuan.map((t) => t.title));

  for (const t of asal) {
    if (t.title === 'FOTO') continue;
    if (adaDiTujuan.has(t.title)) { hasil.sudahAda.push(t.title); continue; }
    try {
      const r = await api.spreadsheets.copyTo({ spreadsheetId: lama, sheetId: t.sheetId, destinationSpreadsheetId: baru });
      await api.spreadsheets.batchUpdate({ spreadsheetId: baru, requestBody: { requests: [{ updateSheetProperties: { properties: { sheetId: r.data.sheetId, title: t.title }, fields: 'title' } }] } });
      hasil.disalin.push(t.title);
    } catch (e) {
      console.error(`Pindah MASTER: tab "${t.title}" gagal disalin:`, e);
      hasil.gagal.push(t.title);
    }
  }

  // Hapus tab sementara dari file baru (kalau sudah ada tab lain)
  tujuan = props((await api.spreadsheets.get({ spreadsheetId: baru, fields: 'sheets.properties(sheetId,title,index)' })).data);
  const sisa = tujuan.filter((t) => t.title.startsWith(KOSONG));
  if (sisa.length && tujuan.length > sisa.length) {
    await api.spreadsheets.batchUpdate({ spreadsheetId: baru, requestBody: { requests: sisa.map((t) => ({ deleteSheet: { sheetId: t.sheetId } })) } });
  }

  // Foto yang diunggah dari aplikasi → file foto (ditulis langsung; yang sudah ada di file foto dilewati)
  const fileFoto: string | undefined = String(process.env.GOOGLE_SHEET_ID_FOTO || '').split(',').map((x: string) => x.trim()).filter(Boolean)[0];
  if (fileFoto && fileFoto !== lama && asal.some((t) => t.title === 'FOTO')) {
    try {
      const metaFoto = props((await api.spreadsheets.get({ spreadsheetId: fileFoto, fields: 'sheets.properties(sheetId,title,index)' })).data);
      if (!metaFoto.some((t) => t.title === 'FOTO')) {
        await api.spreadsheets.batchUpdate({ spreadsheetId: fileFoto, requestBody: { requests: [{ addSheet: { properties: { title: 'FOTO' } } }] } });
        await api.spreadsheets.values.update({ spreadsheetId: fileFoto, range: 'FOTO!A1', valueInputOption: 'RAW', requestBody: { values: [['ID', 'MIME', 'DIBUAT', 'D1', 'D2', 'D3', 'D4']] } });
      }
      const sudah = new Set(((await api.spreadsheets.values.get({ spreadsheetId: fileFoto, range: 'FOTO!A2:A' })).data.values || []).map((r) => String(r[0] || '')));
      const daftar = (await api.spreadsheets.values.get({ spreadsheetId: lama, range: 'FOTO!A2:B' })).data.values || [];
      const baris = daftar.flatMap((r, i) => {
        const id = String(r[0] || '');
        return FOTO_APLIKASI.test(id) && !sudah.has(id) && String(r[1] || '') !== 'dibersihkan' ? [i + 2] : [];
      });
      for (let i = 0; i < baris.length; i += 40) {
        const res = await api.spreadsheets.values.batchGet({ spreadsheetId: lama, ranges: baris.slice(i, i + 40).map((b) => `FOTO!A${b}:G${b}`) });
        const rows = (res.data.valueRanges || []).map((v) => ((v.values || [])[0] || []).map((x: unknown) => String(x ?? ''))).filter((r) => r[0]);
        if (!rows.length) continue;
        await api.spreadsheets.values.append({ spreadsheetId: fileFoto, range: 'FOTO!A1', valueInputOption: 'RAW', insertDataOption: 'INSERT_ROWS', requestBody: { values: rows } });
        hasil.fotoAplikasi += rows.length;
      }
    } catch (e) {
      console.error('Pindah MASTER: foto aplikasi gagal dipindah:', e);
      hasil.gagal.push('FOTO (foto aplikasi)');
    }
  }
  return hasil;
}

// Dijalankan otomatis dari kiriman performa saat file lama ditolak Google, kalau GOOGLE_SHEET_ID_BARU sudah diisi.
let sedang: Promise<unknown> | null = null;
let terakhir = 0;
export async function pindahKalauDiminta(): Promise<boolean> {
  const lama = process.env.GOOGLE_SHEET_ID, baru = process.env.GOOGLE_SHEET_ID_BARU;
  if (!lama || !baru || lama === baru) return false;
  if (sedang || Date.now() - terakhir < 20 * 60_000) return true;
  terakhir = Date.now();
  sedang = (async () => {
    try {
      const h = await pindahMaster(lama, baru);
      console.info('Pindah MASTER selesai:', JSON.stringify(h));
    } catch (e) { console.error('Pindah MASTER gagal:', e); }
    finally { sedang = null; }
  })();
  await sedang;
  return true;
}
