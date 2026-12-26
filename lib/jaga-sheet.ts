import { sheetsApi } from './sheets-api';

// Penjaga file Google Sheets aplikasi, supaya kejadian 14 Des 2026 (MASTER dikunci Google karena terlalu besar) tidak terulang.
// 1. BACKUP MINGGUAN: semua tab MASTER (GOOGLE_SHEET_ID) disalin utuh (format & rumus) ke file cadangan
//    GOOGLE_SHEET_ID_BACKUP. Salinan lama di file cadangan diganti, jadi file cadangan tidak terus membesar.
//    Waktu backup terakhir dicatat di tab INFO_BACKUP file cadangan.
// 2. CEK UKURAN HARIAN: hitung sel MASTER & jumlah foto di file foto; kalau mendekati batas, owner dapat notifikasi HP.
//    File kosong siap pakai (GOOGLE_SHEET_ID_BARU) otomatis diisi salinan MASTER kalau MASTER benar-benar penuh
//    (lihat lib/pindah-master.ts), lalu GOOGLE_SHEET_ID tinggal dialihkan ke file itu.
const INFO = 'INFO_BACKUP';
const JEDA_MS = 1_100;                    // Google membatasi ±60 tulis/menit: beri jeda antar tulis
const BACKUP_TIAP_HARI = 7;
export const BATAS_SEL = 10_000_000;      // batas Google per file
const PERINGATAN_SEL = 6_000_000;         // 60% → peringatan
const PERINGATAN_FOTO = Number(process.env.FOTO_PERINGATAN_BARIS || 800);   // perkiraan: foto berisi di satu file

const tidur = (ms: number) => new Promise((r) => setTimeout(r, ms));
type Props = { sheetId: number; title: string; index: number; gridProperties?: { rowCount?: number; columnCount?: number } };
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const props = (meta: any): Props[] => (meta?.sheets || []).map((s: any) => s.properties as Props);
const kutip = (t: string) => `'${t.replace(/'/g, "''")}'`;

async function daftarTab(spreadsheetId: string) {
  const meta = await sheetsApi().spreadsheets.get({ spreadsheetId, fields: 'sheets.properties(sheetId,title,index,gridProperties(rowCount,columnCount))' });
  return props(meta.data).sort((a, b) => a.index - b.index);
}

export async function backupTerakhir(): Promise<string | null> {
  const id = process.env.GOOGLE_SHEET_ID_BACKUP;
  if (!id) return null;
  try {
    const r = await sheetsApi().spreadsheets.values.get({ spreadsheetId: id, range: `${INFO}!B1` });
    return String(r.data.values?.[0]?.[0] || '') || null;
  } catch { return null; }
}

export async function backupMaster() {
  const api = sheetsApi();
  const asalId = process.env.GOOGLE_SHEET_ID as string, tujuanId = process.env.GOOGLE_SHEET_ID_BACKUP;
  if (!tujuanId || tujuanId === asalId) throw new Error('GOOGLE_SHEET_ID_BACKUP belum diisi.');
  const asal = (await daftarTab(asalId)).filter((t) => t.title !== 'FOTO');
  let tujuan = await daftarTab(tujuanId);

  // Tab INFO_BACKUP selalu ada (file harus punya minimal 1 tab saat tab lain dihapus)
  if (!tujuan.some((t) => t.title === INFO)) {
    await api.spreadsheets.batchUpdate({ spreadsheetId: tujuanId, requestBody: { requests: [{ addSheet: { properties: { title: INFO, index: 0 } } }] } });
    await tidur(JEDA_MS);
    tujuan = await daftarTab(tujuanId);
  }
  // Salin dulu semua tab baru (backup lama baru dihapus setelah salinan baru jadi), lalu hapus yang lama & kembalikan nama
  const lama = tujuan.filter((t) => t.title !== INFO);
  const ganti: unknown[] = [];
  const gagal: string[] = [];
  for (const t of asal) {
    try {
      const r = await api.spreadsheets.copyTo({ spreadsheetId: asalId, sheetId: t.sheetId, destinationSpreadsheetId: tujuanId });
      ganti.push({ updateSheetProperties: { properties: { sheetId: r.data.sheetId, title: t.title }, fields: 'title' } });
    } catch (e) {
      console.error(`Backup: tab "${t.title}" gagal disalin:`, e);
      gagal.push(t.title);
    }
    await tidur(JEDA_MS);
  }
  if (!ganti.length) throw new Error('Tidak ada tab yang berhasil disalin; backup lama dibiarkan.');
  // Tab lama yang gagal disalin ulang tetap disimpan (tidak dihapus)
  const hapus = lama.filter((t) => !gagal.includes(t.title));
  await api.spreadsheets.batchUpdate({ spreadsheetId: tujuanId, requestBody: { requests: [
    ...hapus.map((t) => ({ deleteSheet: { sheetId: t.sheetId } })),
    ...ganti,
  ] } });
  await tidur(JEDA_MS);
  const waktu = new Date().toISOString();
  const wib = new Date().toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' });
  await api.spreadsheets.values.update({
    spreadsheetId: tujuanId, range: `${INFO}!A1`, valueInputOption: 'RAW',
    requestBody: { values: [
      ['Backup terakhir', waktu, wib],
      ['Jumlah tab', String(ganti.length), gagal.length ? `Gagal: ${gagal.join(', ')}` : 'Semua berhasil'],
      ['Catatan', 'Diisi otomatis oleh aplikasi Marketing Kendal tiap minggu. Jangan diedit: isinya ditimpa saat backup berikutnya.', ''],
    ] },
  });
  return { tab: ganti.length, gagal, waktu };
}

// Backup kalau yang terakhir sudah lebih dari 7 hari (dipanggil setelah kiriman performa, di belakang layar)
let sedang = false;
export async function backupKalauPerlu() {
  if (sedang || !process.env.GOOGLE_SHEET_ID_BACKUP) return;
  const t = Date.parse((await backupTerakhir()) || '');
  if (Number.isFinite(t) && Date.now() - t < BACKUP_TIAP_HARI * 86_400_000) return;
  sedang = true;
  try {
    const h = await backupMaster();
    console.info('Backup MASTER mingguan selesai:', JSON.stringify(h));
  } catch (e) { console.error('Backup MASTER gagal:', e); }
  finally { sedang = false; }
}

// Ukuran file: jumlah sel MASTER & jumlah foto berisi di file foto
export async function cekUkuran() {
  const api = sheetsApi();
  const master = await daftarTab(process.env.GOOGLE_SHEET_ID as string);
  const sel = master.reduce((a, t) => a + (t.gridProperties?.rowCount || 0) * (t.gridProperties?.columnCount || 0), 0);
  const terbesar = [...master].sort((a, b) =>
    (b.gridProperties?.rowCount || 0) * (b.gridProperties?.columnCount || 0) - (a.gridProperties?.rowCount || 0) * (a.gridProperties?.columnCount || 0),
  ).slice(0, 3).map((t) => `${t.title} (${(t.gridProperties?.rowCount || 0) * (t.gridProperties?.columnCount || 0)})`);
  // File foto: hitung foto di file yang dipakai sekarang & sisa file cadangan
  let foto = 0, cadangan = 0;
  const daftar: string[] = String(process.env.GOOGLE_SHEET_ID_FOTO || '').split(',').map((x: string) => x.trim()).filter(Boolean);
  for (const [i, f] of daftar.entries()) {
    try {
      const r = await api.spreadsheets.values.get({ spreadsheetId: f, range: `${kutip('FOTO')}!B2:B` });
      const n = (r.data.values || []).filter((v) => v[0] && v[0] !== 'dibersihkan').length;
      if (!foto && i === 0) foto = n;
      if (i > 0 && n === 0) cadangan++;
    } catch { if (i > 0) cadangan++; /* tab FOTO belum ada = masih kosong */ }
  }
  const pesan: string[] = [];
  if (sel >= PERINGATAN_SEL) pesan.push(`File MASTER sudah ${Math.round((sel / BATAS_SEL) * 100)}% dari batas Google (${sel.toLocaleString('id-ID')} sel; terbesar: ${terbesar.join(', ')}). Hapus baris/kolom kosong atau tab lama.`);
  if (foto >= PERINGATAN_FOTO) pesan.push(`File foto berisi ${foto.toLocaleString('id-ID')} foto. Kurangi FOTO_SIMPAN_HARI di Vercel atau siapkan file foto baru.`);
  if (daftar.length && cadangan < 1) pesan.push('File foto cadangan sudah habis. Buat file Google Sheets kosong baru, bagikan ke service account, lalu tambahkan ID-nya di GOOGLE_SHEET_ID_FOTO.');
  return { sel, persen: Math.round((sel / BATAS_SEL) * 100), terbesar, foto, cadangan, pesan };
}
