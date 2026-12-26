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

// Foto disimpan di file Google Sheets TERPISAH dari file utama (env GOOGLE_SHEET_ID_FOTO), karena isi foto
// cepat membuat file penuh (Google menolak file yang "too large to continue editing").
// GOOGLE_SHEET_ID_FOTO boleh berisi BEBERAPA ID file dipisah koma, urut dari yang dipakai sekarang:
//  - foto baru ditulis ke file pertama yang belum penuh; kalau Google menolak karena penuh, otomatis pindah ke file berikutnya,
//  - foto dicari di semua file (dan di file utama untuk foto lama), jadi foto lama tetap bisa dibuka.
// Siapkan selalu 1–2 file kosong cadangan di daftar itu (dibagikan Editor ke service account).
const idUtama = () => process.env.GOOGLE_SHEET_ID as string;
export const daftarFoto = (): string[] => {
  const l = String(process.env.GOOGLE_SHEET_ID_FOTO || '').split(',').map((x: string) => x.trim()).filter(Boolean);
  return l.length ? [...new Set(l)] : [idUtama()];
};
const penuh = new Set<string>();   // file foto yang sudah ditolak Google karena penuh (per server)
const idFoto = () => daftarFoto().find((f) => !penuh.has(f)) || daftarFoto().at(-1) as string;
const daftarFile = () => [...new Set([...daftarFoto(), idUtama()])];
const terlaluBesar = (err: unknown) => /too large to continue editing|read-only mode/i.test(String((err as Error)?.message || err));

const ready = new Set<string>();
async function ensureTab(spreadsheetId: string) {
  if (ready.has(spreadsheetId)) return;
  const api = sheets();
  const meta = await api.spreadsheets.get({ spreadsheetId, fields: 'sheets.properties.title' });
  if (!(meta.data.sheets || []).some((s) => s.properties?.title === TAB)) {
    if (spreadsheetId === idUtama() && !daftarFoto().includes(idUtama())) { ready.add(spreadsheetId); return; }   // file utama tanpa tab FOTO: tidak perlu dibuat
    await api.spreadsheets.batchUpdate({ spreadsheetId, requestBody: { requests: [{ addSheet: { properties: { title: TAB } } }] } });
    await api.spreadsheets.values.update({ spreadsheetId, range: `${TAB}!A1`, valueInputOption: 'RAW', requestBody: { values: [HEAD] } });
  }
  ready.add(spreadsheetId);
}

// Posisi baris tiap ID per file (disimpan sebentar supaya tidak membaca sheet terus)
type Letak = { file: string; row: number };
let index: { at: number; rows: Map<string, Letak> } | null = null;
let sedangBaca: Promise<Map<string, Letak>> | null = null;
// Membaca daftar foto = 1 kali baca PER FILE foto, jadi dihemat: dipakai ulang 5 menit, dan dibaca ulang
// paksa paling cepat 30 detik sekali (foto yang dicari berkali-kali tapi memang tidak ada tidak menghabiskan kuota).
async function ids(force = false) {
  if (index && Date.now() - index.at < (force ? 30_000 : 5 * 60_000)) return index.rows;
  if (sedangBaca) return sedangBaca;
  sedangBaca = bacaIds().finally(() => { sedangBaca = null; });
  return sedangBaca;
}
async function bacaIds() {
  const rows = new Map<string, Letak>();
  for (const file of daftarFile().reverse()) {   // file utama & file lama dulu, file yang dipakai sekarang menimpa (lebih baru)
    try {
      await ensureTab(file);
      const res = await sheets().spreadsheets.values.get({ spreadsheetId: file, range: `${TAB}!A2:A` });
      (res.data.values || []).forEach((r, i) => { const id = String(r[0] || ''); if (id) rows.set(id, { file, row: i + 2 }); });
    } catch (e) {
      if (file === idFoto() && !terlaluBesar(e)) throw e;   // file lain (utama tanpa tab FOTO, file lama penuh): abaikan
      console.warn(`Foto: file ${file.slice(0, 8)}… dilewati saat membaca daftar:`, (e as Error)?.message || e);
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
  let gagal: unknown = null;
  for (const file of daftarFoto().filter((f) => !penuh.has(f))) {
    try {
      await ensureTab(file);
      const res = await sheets().spreadsheets.values.append({
        spreadsheetId: file, range: `${TAB}!A1`, valueInputOption: 'RAW', insertDataOption: 'INSERT_ROWS',
        requestBody: { values: rows },
      });
      // Catat letak baris baru langsung di daftar (tanpa membaca ulang semua file foto)
      const awal = Number(String((res.data as { updates?: { updatedRange?: string } })?.updates?.updatedRange || '').match(/![A-Z]+(\d+)/)?.[1] || 0);
      if (index && awal) rows.forEach((r, i) => index?.rows.set(String(r[0]), { file, row: awal + i }));
      else index = null;
      return rows.length;
    } catch (e) {
      if (!terlaluBesar(e)) throw e;
      penuh.add(file);
      gagal = e;
      console.error(`Foto: file ${file.slice(0, 8)}… PENUH, pindah ke file foto berikutnya.`);
    }
  }
  throw gagal || new Error('Semua file foto penuh. Tambahkan file foto baru di GOOGLE_SHEET_ID_FOTO.');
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
    catch (e) { if (spreadsheetId === idFoto() && !terlaluBesar(e)) throw e; }   // file utama tanpa tab FOTO / file lama penuh: abaikan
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
