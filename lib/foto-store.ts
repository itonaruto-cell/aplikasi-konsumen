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

// Foto bisa disimpan di file Google Sheets TERPISAH (env GOOGLE_SHEET_ID_FOTO), supaya file utama aplikasi
// tidak penuh (batas Google: 10 juta sel per file). Foto baru masuk ke file foto; foto lama yang masih ada di
// file utama tetap bisa dibuka (dicari di sana kalau tidak ada di file foto).
const idUtama = () => process.env.GOOGLE_SHEET_ID as string;
const idFoto = () => process.env.GOOGLE_SHEET_ID_FOTO || idUtama();
const daftarFile = () => [...new Set([idFoto(), idUtama()])];

const ready = new Set<string>();
async function ensureTab(spreadsheetId: string) {
  if (ready.has(spreadsheetId)) return;
  const api = sheets();
  const meta = await api.spreadsheets.get({ spreadsheetId, fields: 'sheets.properties.title' });
  if (!(meta.data.sheets || []).some((s) => s.properties?.title === TAB)) {
    if (spreadsheetId === idUtama() && idFoto() !== idUtama()) { ready.add(spreadsheetId); return; }   // file utama tanpa tab FOTO: tidak perlu dibuat
    await api.spreadsheets.batchUpdate({ spreadsheetId, requestBody: { requests: [{ addSheet: { properties: { title: TAB } } }] } });
    await api.spreadsheets.values.update({ spreadsheetId, range: `${TAB}!A1`, valueInputOption: 'RAW', requestBody: { values: [HEAD] } });
  }
  ready.add(spreadsheetId);
}

// Posisi baris tiap ID per file (disimpan sebentar supaya tidak membaca sheet terus)
type Letak = { file: string; row: number };
let index: { at: number; rows: Map<string, Letak> } | null = null;
async function ids(force = false) {
  if (!force && index && Date.now() - index.at < 5 * 60_000) return index.rows;
  const rows = new Map<string, Letak>();
  for (const file of daftarFile().reverse()) {   // file utama dulu, file foto menimpa (lebih baru)
    await ensureTab(file);
    try {
      const res = await sheets().spreadsheets.values.get({ spreadsheetId: file, range: `${TAB}!A2:A` });
      (res.data.values || []).forEach((r, i) => { const id = String(r[0] || ''); if (id) rows.set(id, { file, row: i + 2 }); });
    } catch (e) {
      if (file === idFoto()) throw e;   // file utama tanpa tab FOTO: abaikan
    }
  }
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
  await ensureTab(idFoto());
  await sheets().spreadsheets.values.append({
    spreadsheetId: idFoto(), range: `${TAB}!A1`, valueInputOption: 'RAW', insertDataOption: 'INSERT_ROWS',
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
  let letak = (await ids()).get(id);
  if (!letak) letak = (await ids(true)).get(id);
  if (!letak) return null;
  const { file, row } = letak;
  const res = await sheets().spreadsheets.values.get({ spreadsheetId: file, range: `${TAB}!A${row}:G${row}` });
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
  let total = 0;
  for (const spreadsheetId of daftarFile()) {
    try { total += await bersihkanDi(spreadsheetId, hari); }
    catch (e) { if (spreadsheetId === idFoto()) throw e; }   // file utama tanpa tab FOTO: abaikan
  }
  if (total) { index = null; mem.clear(); }
  return total;
}

async function bersihkanDi(spreadsheetId: string, hari: number): Promise<number> {
  await ensureTab(spreadsheetId);
  const api = sheets();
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
  return data.length;
}
