import { sheetsApi } from './sheets-api';

// Rekap sales Cabang Kudus 2023–2026: hanya untuk satu akun pribadi.
// Datanya ada di file Google Sheets terpisah (GOOGLE_SHEET_ID_KUDUS), bukan di file MASTER cabang.
// Tab KONSUMEN & AGENT = hasil rekap (baca saja). Tab CATATAN = No HP & noted yang diisi dari aplikasi.
export { KUDUS_EMAIL, bolehKudus } from './kudus-akses';

const fileId = () => process.env.GOOGLE_SHEET_ID_KUDUS || '';

export type KonsumenKudus = {
  kontrak: string; rentang: string; noCustomer: string; nama: string; tipe: string; tahun: string; tenor: number; ltv: number;
  angsuran: number; pencairan: number; pokok: number; tglJual: string; sumber: string; tipeRo: string;
  topup: boolean; tglTopup: string; ltvTopup: number | null; naikLtv: number | null; jmlTopup: number;
};
export type AgentKudus = {
  kunci: string; kategori: 'Retail' | 'PT/CV'; brand: 'Mobilku' | 'Motorku'; id: string; nama: string; grup: string;
  unit: number; pctUnit: number; pokok: number; pctPokok: number; perTahun: [number, number, number, number]; terakhir: string;
};
export type CatatanKudus = { kunci: string; jenis: 'konsumen' | 'agent'; nama: string; hp: string; noted: string; diubah: string };

const n = (s: unknown) => { const v = Number(String(s ?? '').replace(',', '.')); return isFinite(v) ? v : 0; };
const nn = (s: unknown) => (String(s ?? '').trim() === '' ? null : n(s));
const t = (s: unknown) => String(s ?? '').trim();

export async function bacaKudus() {
  if (!fileId()) throw new Error('GOOGLE_SHEET_ID_KUDUS belum diisi di Vercel');
  const res = await sheetsApi().spreadsheets.values.batchGet({
    spreadsheetId: fileId(), ranges: ['KONSUMEN!A2:S', 'AGENT!A2:O', 'CATATAN!A2:F'], valueRenderOption: 'UNFORMATTED_VALUE',
  });
  const [k = [], a = [], c = []] = (res.data.valueRanges || []).map((v) => (v.values || []) as unknown[][]);
  const konsumen: KonsumenKudus[] = k.filter((r) => t(r[0])).map((r) => ({
    kontrak: t(r[0]), rentang: t(r[1]), noCustomer: t(r[2]), nama: t(r[3]), tipe: t(r[4]), tahun: t(r[5]), tenor: n(r[6]), ltv: n(r[7]),
    angsuran: n(r[8]), pencairan: n(r[9]), pokok: n(r[10]), tglJual: t(r[11]), sumber: t(r[12]), tipeRo: t(r[13]),
    topup: /sudah/i.test(t(r[14])), tglTopup: t(r[15]), ltvTopup: nn(r[16]), naikLtv: nn(r[17]), jmlTopup: n(r[18]),
  }));
  const agent: AgentKudus[] = a.filter((r) => t(r[0])).map((r) => ({
    kunci: t(r[0]), kategori: t(r[1]) === 'PT/CV' ? 'PT/CV' : 'Retail', brand: /motor/i.test(t(r[2])) ? 'Motorku' : 'Mobilku',
    id: t(r[3]), nama: t(r[4]), grup: t(r[5]), unit: n(r[6]), pctUnit: n(r[7]), pokok: n(r[8]), pctPokok: n(r[9]),
    perTahun: [n(r[10]), n(r[11]), n(r[12]), n(r[13])], terakhir: t(r[14]),
  }));
  const catatan: CatatanKudus[] = c.filter((r) => t(r[0])).map((r) => ({
    kunci: t(r[0]), jenis: t(r[1]) === 'agent' ? 'agent' : 'konsumen', nama: t(r[2]), hp: t(r[3]), noted: t(r[4]), diubah: t(r[5]),
  }));
  return { konsumen, agent, catatan };
}

// Simpan / ubah satu catatan (kunci = no kontrak untuk konsumen, "Brand|ID SOR2" untuk agent)
export async function simpanCatatanKudus(x: CatatanKudus) {
  const api = sheetsApi();
  const spreadsheetId = fileId();
  if (!spreadsheetId) throw new Error('GOOGLE_SHEET_ID_KUDUS belum diisi di Vercel');
  const baris = [x.kunci, x.jenis, x.nama, x.hp, x.noted, x.diubah];
  const res = await api.spreadsheets.values.get({ spreadsheetId, range: 'CATATAN!A2:A' });
  const i = ((res.data.values || []) as unknown[][]).findIndex((r) => String(r[0] ?? '') === x.kunci);
  if (i >= 0) {
    await api.spreadsheets.values.update({ spreadsheetId, range: `CATATAN!A${i + 2}`, valueInputOption: 'RAW', requestBody: { values: [baris] } });
  } else {
    await api.spreadsheets.values.append({ spreadsheetId, range: 'CATATAN!A1', valueInputOption: 'RAW', insertDataOption: 'INSERT_ROWS', requestBody: { values: [baris] } });
  }
}
