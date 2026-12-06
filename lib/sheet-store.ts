import { sheetsApi } from './sheets-api';

// Tabel kecil di Google Sheets aplikasi (dibuat otomatis): PENGUMUMAN, PUSH, BAHAN_SURVEY, INJECT_P3, dan PLAN.
// Baris 1 = judul kolom, data mulai baris 2. Jangan diubah manual kecuali menghapus baris.

function sheets() {
  return sheetsApi();
}

const ready = new Set<string>();
async function ensureTab(tab: string, header: string[]) {
  if (ready.has(tab)) return;
  const api = sheets();
  const spreadsheetId = process.env.GOOGLE_SHEET_ID;
  const meta = await api.spreadsheets.get({ spreadsheetId, fields: 'sheets.properties.title' });
  const exists = (meta.data.sheets || []).some((s) => s.properties?.title === tab);
  if (!exists) {
    await api.spreadsheets.batchUpdate({ spreadsheetId, requestBody: { requests: [{ addSheet: { properties: { title: tab } } }] } });
    await api.spreadsheets.values.update({
      spreadsheetId, range: `${tab}!A1`, valueInputOption: 'RAW', requestBody: { values: [header] },
    });
  } else {
    // Tab lama: samakan judul kolom kalau ada kolom baru (isi data tidak disentuh)
    const cur = await api.spreadsheets.values.get({ spreadsheetId, range: `${tab}!1:1` });
    const now = (((cur.data.values || []) as unknown[][])[0] || []);
    if (header.some((h, i) => String(now[i] ?? '') !== h)) {
      await api.spreadsheets.values.update({
        spreadsheetId, range: `${tab}!A1`, valueInputOption: 'RAW', requestBody: { values: [header] },
      });
    }
  }
  ready.add(tab);
}

export async function readRows(tab: string, header: string[]): Promise<string[][]> {
  await ensureTab(tab, header);
  const res = await sheets().spreadsheets.values.get({ spreadsheetId: process.env.GOOGLE_SHEET_ID, range: `${tab}!A2:Z` });
  return ((res.data.values || []) as unknown[][]).map((r) => header.map((_, i) => String(r[i] ?? '')));
}

export async function appendRow(tab: string, header: string[], row: string[]) {
  await ensureTab(tab, header);
  await sheets().spreadsheets.values.append({
    spreadsheetId: process.env.GOOGLE_SHEET_ID, range: `${tab}!A1`, valueInputOption: 'RAW', insertDataOption: 'INSERT_ROWS',
    requestBody: { values: [row] },
  });
}

// Tambah beberapa baris sekaligus (satu kali kirim)
export async function appendRows(tab: string, header: string[], rows: string[][]) {
  if (!rows.length) return;
  await ensureTab(tab, header);
  await sheets().spreadsheets.values.append({
    spreadsheetId: process.env.GOOGLE_SHEET_ID, range: `${tab}!A1`, valueInputOption: 'RAW', insertDataOption: 'INSERT_ROWS',
    requestBody: { values: rows },
  });
}

// Tulis ulang seluruh isi tabel (untuk hapus/ubah; tabelnya kecil).
// Urutannya: tulis data baru dulu, baru hapus sisa baris di bawahnya. Kalau penulisan gagal di tengah jalan
// (mis. kena kuota Google), data lama tetap utuh — tidak pernah ada saat tabel kosong.
export async function writeRows(tab: string, header: string[], rows: string[][]) {
  await ensureTab(tab, header);
  const api = sheets();
  const spreadsheetId = process.env.GOOGLE_SHEET_ID;
  if (rows.length) {
    // Samakan lebar baris dengan judul kolom supaya sel lama di ujung baris ikut tertimpa
    const rata = rows.map((r) => header.map((_, i) => r[i] ?? ''));
    await api.spreadsheets.values.update({ spreadsheetId, range: `${tab}!A2`, valueInputOption: 'RAW', requestBody: { values: rata } });
  }
  await api.spreadsheets.values.clear({ spreadsheetId, range: `${tab}!A${rows.length + 2}:Z` });
}

// Ubah satu baris berdasarkan ID di kolom A, tanpa menulis ulang seluruh tabel
// (aman saat beberapa orang menyimpan bersamaan). Mengembalikan false kalau ID tidak ditemukan.
export async function updateRowById(tab: string, header: string[], id: string, row: string[]): Promise<boolean> {
  await ensureTab(tab, header);
  const api = sheets();
  const spreadsheetId = process.env.GOOGLE_SHEET_ID;
  const res = await api.spreadsheets.values.get({ spreadsheetId, range: `${tab}!A2:A` });
  const i = ((res.data.values || []) as unknown[][]).findIndex((r) => String(r[0] ?? '') === id);
  if (i < 0) return false;
  await api.spreadsheets.values.update({
    spreadsheetId, range: `${tab}!A${i + 2}`, valueInputOption: 'RAW', requestBody: { values: [row] },
  });
  return true;
}

// Ubah satu baris yang kolom `kolom`-nya (huruf, mis. 'C') berisi `nilai`. Mengembalikan false kalau tidak ketemu.
export async function updateRowByCol(tab: string, header: string[], kolom: string, nilai: string, row: string[]): Promise<boolean> {
  await ensureTab(tab, header);
  const api = sheets();
  const spreadsheetId = process.env.GOOGLE_SHEET_ID;
  const res = await api.spreadsheets.values.get({ spreadsheetId, range: `${tab}!${kolom}2:${kolom}` });
  const i = ((res.data.values || []) as unknown[][]).findIndex((r) => String(r[0] ?? '') === nilai);
  if (i < 0) return false;
  await api.spreadsheets.values.update({
    spreadsheetId, range: `${tab}!A${i + 2}`, valueInputOption: 'RAW', requestBody: { values: [row] },
  });
  return true;
}

// Ubah banyak baris sekaligus berdasarkan ID di kolom A (satu kali baca + satu kali tulis).
// Baris yang ID-nya tidak ditemukan dilewati. Mengembalikan jumlah baris yang diubah.
export async function updateRowsById(tab: string, header: string[], rows: string[][]): Promise<number> {
  if (!rows.length) return 0;
  await ensureTab(tab, header);
  const api = sheets();
  const spreadsheetId = process.env.GOOGLE_SHEET_ID;
  const res = await api.spreadsheets.values.get({ spreadsheetId, range: `${tab}!A2:A` });
  const pos = new Map<string, number>();
  ((res.data.values || []) as unknown[][]).forEach((r, i) => { const id = String(r[0] ?? ''); if (id && !pos.has(id)) pos.set(id, i + 2); });
  const data = rows.filter((r) => pos.has(r[0])).map((r) => ({ range: `${tab}!A${pos.get(r[0])}`, values: [r] }));
  for (let i = 0; i < data.length; i += 500) {
    await api.spreadsheets.values.batchUpdate({ spreadsheetId, requestBody: { valueInputOption: 'RAW', data: data.slice(i, i + 500) } });
  }
  return data.length;
}
