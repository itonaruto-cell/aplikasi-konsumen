import { sheetsApi } from './sheets-api';

// Salinan kecil foto visit (dikirim Apps Script) disimpan di tab FOTO Google Sheets aplikasi.
// Satu baris per foto: ID Drive, jenis gambar, waktu, lalu isi base64 dipecah per 45.000 karakter (maks. 4 sel).
const TAB = 'FOTO';
const HEAD = ['ID', 'MIME', 'DIBUAT', 'D1', 'D2', 'D3', 'D4'];
const CHUNK = 45_000;
export const MAX_B64 = CHUNK * 4;
const DIBERSIHKAN = 'dibersihkan';
// Foto yang diunggah langsung dari aplikasi (banding, entertain, surat, plan, prospek) hanya ada di sini — JANGAN dibersihkan.
// Yang boleh dibersihkan hanya salinan foto visit dari Apps Script (ID = ID file Google Drive), karena aslinya tetap ada di Drive.
const FOTO_APLIKASI = /^(banding|plan|prospek)_/;
export const validId = (id: string) => /^[A-Za-z0-9_-]{20,120}$/.test(id);

function sheets() {
  return sheetsApi();
}

let ready = false;
async function ensureTab() {
  if (ready) return;
  const api = sheets();
  const spreadsheetId = process.env.GOOGLE_SHEET_ID;
  const meta = await api.spreadsheets.get({ spreadsheetId, fields: 'sheets.properties.title' });
  if (!(meta.data.sheets || []).some((s) => s.properties?.title === TAB)) {
    await api.spreadsheets.batchUpdate({ spreadsheetId, requestBody: { requests: [{ addSheet: { properties: { title: TAB } } }] } });
    await api.spreadsheets.values.update({ spreadsheetId, range: `${TAB}!A1`, valueInputOption: 'RAW', requestBody: { values: [HEAD] } });
  }
  ready = true;
}

// Posisi baris tiap ID (disimpan sebentar supaya tidak membaca sheet terus)
let index: { at: number; rows: Map<string, number> } | null = null;
async function ids(force = false) {
  if (!force && index && Date.now() - index.at < 5 * 60_000) return index.rows;
  await ensureTab();
  const res = await sheets().spreadsheets.values.get({ spreadsheetId: process.env.GOOGLE_SHEET_ID, range: `${TAB}!A2:A` });
  const rows = new Map<string, number>();
  (res.data.values || []).forEach((r, i) => { const id = String(r[0] || ''); if (id) rows.set(id, i + 2); });
  index = { at: Date.now(), rows };
  return rows;
}

export async function missingIds(list: string[]) {
  const have = await ids(true);
  return list.filter((id) => validId(id) && !have.has(id));
}

export async function saveFotos(items: { id: string; mime: string; data: string }[]) {
  const have = await ids(true);
  const rows = items.filter((x) => !have.has(x.id)).map((x) => {
    const parts: string[] = [];
    for (let i = 0; i < x.data.length; i += CHUNK) parts.push(x.data.slice(i, i + CHUNK));
    return [x.id, x.mime, new Date().toISOString(), ...parts];
  });
  if (!rows.length) return 0;
  await sheets().spreadsheets.values.append({
    spreadsheetId: process.env.GOOGLE_SHEET_ID, range: `${TAB}!A1`, valueInputOption: 'RAW', insertDataOption: 'INSERT_ROWS',
    requestBody: { values: rows },
  });
  index = null;
  return rows.length;
}

// Foto yang sering dibuka disimpan sebentar di memori server
const mem = new Map<string, { mime: string; buf: Buffer }>();
export async function getFoto(id: string): Promise<{ mime: string; buf: Buffer } | null> {
  if (!validId(id)) return null;
  const hit = mem.get(id);
  if (hit) return hit;
  let row = (await ids()).get(id);
  if (!row) row = (await ids(true)).get(id);
  if (!row) return null;
  const res = await sheets().spreadsheets.values.get({ spreadsheetId: process.env.GOOGLE_SHEET_ID, range: `${TAB}!A${row}:G${row}` });
  const r = (res.data.values || [])[0] || [];
  if (String(r[0] || '') !== id) { index = null; return null; }
  if (String(r[1] || '') === DIBERSIHKAN) return null;
  const out = { mime: String(r[1] || 'image/jpeg'), buf: Buffer.from(r.slice(3).map((x) => String(x || '')).join(''), 'base64') };
  if (mem.size > 60) mem.delete(mem.keys().next().value as string);
  mem.set(id, out);
  return out;
}

// Bersihkan isi salinan foto visit yang lebih tua dari `hari` hari supaya Google Sheets tidak makin berat.
// Baris ID-nya tetap ada (ditandai "dibersihkan"), supaya Apps Script tidak mengirim ulang foto yang sama.
// Foto asli tetap ada di Google Drive. Mengembalikan jumlah foto yang dibersihkan.
export async function bersihkanFotoLama(hari: number): Promise<number> {
  if (!(hari > 0)) return 0;
  await ensureTab();
  const api = sheets();
  const spreadsheetId = process.env.GOOGLE_SHEET_ID;
  const res = await api.spreadsheets.values.get({ spreadsheetId, range: `${TAB}!A2:C` });
  const batas = Date.now() - hari * 86_400_000;
  const data = ((res.data.values || []) as unknown[][]).flatMap((r, i) => {
    const id = String(r[0] || ''), mime = String(r[1] || ''), dibuat = Date.parse(String(r[2] || ''));
    if (!id || mime === DIBERSIHKAN || FOTO_APLIKASI.test(id) || !Number.isFinite(dibuat) || dibuat >= batas) return [];
    return [{ range: `${TAB}!A${i + 2}:G${i + 2}`, values: [[id, DIBERSIHKAN, String(r[2]), '', '', '', '']] }];
  });
  for (let i = 0; i < data.length; i += 200) {
    await api.spreadsheets.values.batchUpdate({ spreadsheetId, requestBody: { valueInputOption: 'RAW', data: data.slice(i, i + 200) } });
  }
  if (data.length) { index = null; mem.clear(); }
  return data.length;
}
