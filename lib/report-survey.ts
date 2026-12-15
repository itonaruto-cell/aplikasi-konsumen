// Report survey dengan analisa 6C + 1E + 1P (Panduan Survey 031 bab 10b), hasilnya teks siap tempel ke WhatsApp.
import { kosong6C, type Analisa6C } from './banding-types';

export const UNSUR: [keyof Analisa6C, string, string][] = [
  ['character', 'Character', 'Watak: hasil wawancara, keterangan keluarga/tetangga/rekan kerja, riwayat bayar (WOM/finance lain).'],
  ['capacity', 'Capacity', 'Kemampuan bayar: penghasilan bersih setelah cicilan, slip gaji / mutasi rekening / nota, lama kerja atau usaha, ramai tidaknya usaha.'],
  ['capital', 'Capital', 'Aset selain unit jaminan: rumah, tanah, toko, kendaraan lain, emas.'],
  ['collateral', 'Collateral', 'Jaminan: unit, atas nama, kondisi, kelengkapan BPKB/STNK/faktur, harga pasar.'],
  ['condition', 'Condition of Economy', 'Kondisi ekonomi / sektor usaha atau tempat kerja konsumen.'],
  ['constraint', 'Constraint', 'Hambatan: kesehatan, status kerja (kontrak/tetap), pinjaman lain, lingkungan tempat tinggal.'],
  ['eksistensi', 'Eksistensi (1E)', 'Dikenal di lingkungan rumah & kerja/usaha? Sudah berapa lama tinggal? Hasil cek lingkungan.'],
  ['purpose', 'Purpose (1P)', 'Tujuan dana (pendidikan, renovasi, modal usaha, pengobatan, dll.) dan bukti pendukungnya.'],
  ['tambahan', 'Tambahan', 'Info lain yang mendukung (opsional).'],
];
export const PENGAJUAN = ['SLB', 'Fasdan'] as const;
export const REKOMENDASI = ['Layak', 'Layak dengan catatan', 'Tidak layak'] as const;

export type ReportSurvey = {
  id: string; dibuat: string; diubah: string; oleh: string; diubahOleh?: string;
  nama: string; appNo: string; tglSurvey: string; surveyor: string;
  brand: 'MOBILKU' | 'MOTORKU'; pengajuan: string; program: string; status: string; pekerjaan: string; alamat: string;
  unit: string; pencairan: number; tenor: number; angsuran: number;
  c6: Analisa6C; rekomendasi: string; catatan: string;
  kapasitas: Kapasitas;
};

/* ---------- Capacity: omzet × margin (usaha) + gaji (pegawai, tanpa margin) + penghasilan tambahan → IIR & DSR ---------- */
export type Penghasilan = { omzet: number; margin: number; gaji: number; tambahan: number; tambahanKet: string };
export type Kapasitas = { kons: Penghasilan; pas: Penghasilan; angsLain: number; angsWom: number };
const phKosong = (): Penghasilan => ({ omzet: 0, margin: 0, gaji: 0, tambahan: 0, tambahanKet: '' });
export const kapasitasKosong = (): Kapasitas => ({ kons: phKosong(), pas: phKosong(), angsLain: 0, angsWom: 0 });
const adaPh = (p: Penghasilan) => !!(p.omzet || p.gaji || p.tambahan);
// Usaha: omzet × margin; gaji pegawai dihitung apa adanya (tanpa margin)
export const labaOf = (p: Penghasilan) => Math.floor((p.omzet * p.margin) / 100);
const totalPh = (p: Penghasilan) => labaOf(p) + p.gaji + p.tambahan;
export function hitungKapasitas(r: Pick<ReportSurvey, 'kapasitas' | 'angsuran'>) {
  const k = r.kapasitas;
  const wom = k.angsWom || r.angsuran || 0;
  const penghasilan = totalPh(k.kons) + totalPh(k.pas);
  const total = k.angsLain + wom;
  // Dipotong (bukan dibulatkan) ke 2 desimal, sama dengan hitungan manual
  const persen = (a: number) => (penghasilan > 0 ? Math.floor((a / penghasilan) * 10000) / 100 : null);
  return { wom, penghasilan, total, iir: persen(wom), dsr: persen(total) };
}
export const fmtPersen = (v: number | null) => (v === null ? '-' : `${v.toFixed(2).replace('.', ',')}%`);
const ribu = (n: number) => n.toLocaleString('id-ID');
/** Baris capacity untuk teks WA / banding; kosong kalau belum ada angka. */
export function barisKapasitas(r: Pick<ReportSurvey, 'kapasitas' | 'angsuran'>): string[] {
  const k = r.kapasitas;
  if (!adaPh(k.kons) && !adaPh(k.pas) && !k.angsLain && !k.angsWom) return [];
  const h = hitungKapasitas(r);
  const ph = (judul: string, p: Penghasilan) => adaPh(p) ? [
    judul,
    ...(p.omzet ? [`Omzet : ${ribu(p.omzet)}`, `Margin (${p.margin || 0}%) : ${ribu(labaOf(p))}`] : []),
    ...(p.gaji ? [`Gaji : ${ribu(p.gaji)}`] : []),
    ...(p.tambahan || p.tambahanKet.trim() ? [`Penghasilan tambahan : ${ribu(p.tambahan)}${p.tambahanKet.trim() ? ` (${p.tambahanKet.trim()})` : ''}`] : []),
    '',
  ] : [];
  return [
    ...ph('Konsumen', k.kons), ...ph('Pasangan', k.pas),
    `Angsuran tempat lain : ${ribu(k.angsLain)}`,
    `Angsuran wom : ${ribu(h.wom)}`,
    `Total angsuran : ${ribu(h.total)}`,
    `IIR : ${fmtPersen(h.iir)}`,
    `DSR : ${fmtPersen(h.dsr)}`,
  ];
}
/** Isi capacity lengkap: hitungan + catatan bebas di bawahnya. */
export function teksCapacity(r: ReportSurvey): string {
  return [...barisKapasitas(r), ...(r.c6.capacity.trim() ? ['', r.c6.capacity.trim()] : [])].join('\n').trim();
}

export function reportBaru(p: Partial<ReportSurvey> = {}): ReportSurvey {
  return {
    id: '', dibuat: '', diubah: '', oleh: '', nama: '', appNo: '', tglSurvey: '', surveyor: '',
    brand: 'MOBILKU', pengajuan: '', program: '', status: '', pekerjaan: '', alamat: '',
    unit: '', pencairan: 0, tenor: 0, angsuran: 0, c6: kosong6C(), rekomendasi: '', catatan: '', kapasitas: kapasitasKosong(), ...p,
  };
}

export function rapikanReport(x: unknown): ReportSurvey {
  const o = (x && typeof x === 'object' ? x : {}) as Partial<ReportSurvey>;
  const str = (v: unknown, max = 300) => (typeof v === 'string' ? v.slice(0, max) : '');
  const num = (v: unknown) => { const n = Number(v); return isFinite(n) && n > 0 ? Math.round(n) : 0; };
  return {
    id: str(o.id, 80), dibuat: str(o.dibuat, 40), diubah: str(o.diubah, 40), oleh: str(o.oleh, 200), diubahOleh: str(o.diubahOleh, 200),
    nama: str(o.nama, 150), appNo: str(o.appNo, 60), tglSurvey: /^\d{4}-\d{2}-\d{2}$/.test(String(o.tglSurvey || '')) ? String(o.tglSurvey) : '',
    surveyor: str(o.surveyor, 150), brand: o.brand === 'MOTORKU' ? 'MOTORKU' : 'MOBILKU', pengajuan: ['SLB', 'Fasdan'].includes(String(o.pengajuan)) ? String(o.pengajuan) : '', program: str(o.program, 80), status: str(o.status, 40),
    pekerjaan: str(o.pekerjaan, 150), alamat: str(o.alamat, 300), unit: str(o.unit, 200),
    pencairan: num(o.pencairan), tenor: num(o.tenor), angsuran: num(o.angsuran),
    c6: Object.fromEntries(UNSUR.map(([k]) => [k, str(o.c6?.[k], 5000)])) as Analisa6C,
    rekomendasi: (REKOMENDASI as readonly string[]).includes(String(o.rekomendasi)) ? String(o.rekomendasi) : '',
    catatan: str(o.catatan, 5000),
    kapasitas: rapikanKapasitas(o.kapasitas),
  };
}
function rapikanKapasitas(x: unknown): Kapasitas {
  const o = (x && typeof x === 'object' ? x : {}) as Partial<Kapasitas>;
  const num = (v: unknown) => { const n = Number(v); return isFinite(n) && n > 0 ? Math.round(n) : 0; };
  const ph = (p: unknown): Penghasilan => {
    const q = (p && typeof p === 'object' ? p : {}) as Partial<Penghasilan>;
    // Data lama: pilihan 'pegawai' memakai gaji saja, omzetnya diabaikan
    const pegawai = (q as { jenis?: string }).jenis === 'pegawai';
    return { omzet: pegawai ? 0 : num(q.omzet), margin: Math.min(100, num(q.margin)), gaji: num(q.gaji), tambahan: num(q.tambahan), tambahanKet: typeof q.tambahanKet === 'string' ? q.tambahanKet.slice(0, 100) : '' };
  };
  return { kons: ph(o.kons), pas: ph(o.pas), angsLain: num(o.angsLain), angsWom: num(o.angsWom) };
}

const rp = (n: number) => `Rp ${n.toLocaleString('id-ID')}`;
const tgl = (iso: string) => (iso ? new Date(iso + 'T00:00:00Z').toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }) : '');

// Teks WhatsApp: *tebal* untuk judul, baris kosong antar bagian, poin "- " dari isian per baris
export function teksWa(r: ReportSurvey): string {
  const baris = (label: string, v: string) => (v.trim() ? `${label} : ${v.trim()}` : '');
  const ident = [
    baris('Nama', r.nama.toUpperCase()), baris('App No', r.appNo), baris('Tgl survey', tgl(r.tglSurvey)), baris('Surveyor', r.surveyor),
    baris('Produk', [r.brand === 'MOTORKU' ? 'MotorKu' : 'MobilKu', r.pengajuan, r.program].filter(Boolean).join(' – ')), baris('Status', r.status),
    baris('Pekerjaan', r.pekerjaan), baris('Alamat', r.alamat),
  ].filter(Boolean);
  const aju = [
    baris('Unit / jaminan', r.unit), baris('Pencairan', r.pencairan ? rp(r.pencairan) : ''),
    baris('Tenor', r.tenor ? `${r.tenor} bulan` : ''), baris('Angsuran', r.angsuran ? rp(r.angsuran) : ''),
  ].filter(Boolean);
  const kap = barisKapasitas(r);
  const isi = UNSUR.filter(([k]) => r.c6[k].trim() || (k === 'capacity' && kap.length)).map(([k, label]) => {
    if (k === 'capacity' && kap.length) {
      const cat = r.c6.capacity.split('\n').map((x) => x.trim()).filter(Boolean).map((x) => (/^[-•]/.test(x) ? x.replace(/^[-•]\s*/, '- ') : `- ${x}`));
      return [`*${label}* :`, ...kap, ...(cat.length ? ['', ...cat] : [])].join('\n');
    }
    const p = r.c6[k].split('\n').map((x) => x.trim()).filter(Boolean);
    return p.length === 1 ? `*${label}* : ${p[0]}` : [`*${label}* :`, ...p.map((x) => (/^[-•]/.test(x) ? x.replace(/^[-•]\s*/, '- ') : `- ${x}`))].join('\n');
  });
  const out = ['*REPORT SURVEY*', ...ident];
  if (aju.length) out.push('', '*PENGAJUAN*', ...aju);
  if (isi.length) out.push('', '*ANALISA 6C + 1E + 1P*', ...isi.flatMap((x, i) => (i ? ['', x] : [x])));
  if (r.rekomendasi || r.catatan.trim()) out.push('', `*KESIMPULAN* : ${r.rekomendasi || '-'}`, ...(r.catatan.trim() ? [r.catatan.trim()] : []));
  return out.join('\n');
}

/* ---------- Kebalikan teksWa: isi form dari teks report yang ditempel (mis. dari grup WA) ---------- */
const BULAN_ID = ['januari', 'februari', 'maret', 'april', 'mei', 'juni', 'juli', 'agustus', 'september', 'oktober', 'november', 'desember'];
const angkaDari = (s: string) => Number(String(s).replace(/,\d{1,2}\b/, '').replace(/[^\d]/g, '')) || 0;
function tglDari(s: string): string {
  const t = s.trim().toLowerCase();
  if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return t;
  const m = t.match(/^(\d{1,2})[\s/.-]+([a-z]+|\d{1,2})[\s/.-]+(\d{4})$/);
  if (!m) return '';
  const bln = /^\d+$/.test(m[2]) ? Number(m[2]) : BULAN_ID.findIndex((b) => b.startsWith(m[2].slice(0, 3))) + 1;
  if (!(bln >= 1 && bln <= 12)) return '';
  return `${m[3]}-${String(bln).padStart(2, '0')}-${m[1].padStart(2, '0')}`;
}
const tanpaPoin = (x: string) => x.replace(/^[-•]\s*/, '').trim();

export function dariTeksWa(teks: string, dasar: ReportSurvey = reportBaru()): ReportSurvey {
  const r: ReportSurvey = { ...dasar, c6: { ...dasar.c6 }, kapasitas: { kons: { ...dasar.kapasitas.kons }, pas: { ...dasar.kapasitas.pas }, angsLain: dasar.kapasitas.angsLain, angsWom: dasar.kapasitas.angsWom } };
  const lines = teks.replace(/\r/g, '').split('\n').map((x) => x.replace(/\*/g, '').trim());
  const unsurLabel = UNSUR.map(([k, label]) => ({ k, re: new RegExp(`^${label.replace(/[()]/g, '\\$&')}\\s*:\\s*(.*)$`, 'i') }));
  let unsur: keyof Analisa6C | null = null, kesimpulan = false, orang: 'kons' | 'pas' = 'kons';
  const isi: Partial<Record<keyof Analisa6C, string[]>> = {};
  const catatan: string[] = [];
  for (const baris of lines) {
    if (!baris) continue;
    if (/^(REPORT SURVEY|PENGAJUAN|ANALISA 6C)/i.test(baris)) { unsur = null; continue; }
    const kes = baris.match(/^KESIMPULAN\s*:\s*(.*)$/i);
    if (kes) {
      const v = kes[1].trim().toLowerCase();
      r.rekomendasi = (REKOMENDASI as readonly string[]).find((x) => x.toLowerCase() === v) || r.rekomendasi;
      if (!r.rekomendasi && v && v !== '-') catatan.push(kes[1].trim());
      kesimpulan = true; unsur = null; continue;
    }
    if (kesimpulan) { catatan.push(baris); continue; }
    const u = unsurLabel.find((x) => x.re.test(baris));
    if (u) { unsur = u.k; orang = 'kons'; const v = baris.match(u.re)?.[1]?.trim(); isi[u.k] = v ? [tanpaPoin(v)] : []; continue; }
    if (unsur === 'capacity') {
      const kv = baris.match(/^([^:]+?)\s*:\s*(.*)$/);
      const key = (kv?.[1] || baris).toLowerCase();
      if (/^konsumen$/i.test(baris)) { orang = 'kons'; continue; }
      if (/^pasangan$/i.test(baris)) { orang = 'pas'; continue; }
      if (kv && key === 'omzet') { r.kapasitas[orang].omzet = angkaDari(kv[2]); continue; }
      if (kv && key.startsWith('margin')) { r.kapasitas[orang].margin = Math.min(100, angkaDari(key.match(/\(([\d.,]+)\s*%\)/)?.[1] || '0')); continue; }
      if (kv && key === 'gaji') { r.kapasitas[orang].gaji = angkaDari(kv[2]); continue; }
      if (kv && key.startsWith('penghasilan tambahan')) {
        const ket = kv[2].match(/\(([^)]*)\)/)?.[1] || '';
        r.kapasitas[orang].tambahan = angkaDari(kv[2].replace(/\([^)]*\)/, ''));
        r.kapasitas[orang].tambahanKet = ket.trim();
        continue;
      }
      if (kv && key.startsWith('angsuran tempat lain')) { r.kapasitas.angsLain = angkaDari(kv[2]); continue; }
      if (kv && key.startsWith('angsuran wom')) { r.kapasitas.angsWom = angkaDari(kv[2]); continue; }
      if (kv && /^(total angsuran|iir|dsr)$/.test(key)) continue;   // dihitung ulang oleh aplikasi
    }
    if (unsur) { (isi[unsur] ||= []).push(tanpaPoin(baris)); continue; }
    // Identitas & pengajuan: "Label : isi"
    const kv = baris.match(/^([^:]+?)\s*:\s*(.*)$/);
    if (!kv) continue;
    const label = kv[1].toLowerCase(), v = kv[2].trim();
    if (label === 'nama') r.nama = v;
    else if (label === 'app no') r.appNo = v;
    else if (label.startsWith('tgl survey')) r.tglSurvey = tglDari(v) || r.tglSurvey;
    else if (label === 'surveyor') r.surveyor = v;
    else if (label === 'produk') {
      const p = v.split(/\s+[–-]\s+/).map((x) => x.trim()).filter(Boolean);
      r.brand = /motor/i.test(p[0] || '') ? 'MOTORKU' : 'MOBILKU';
      const sisa = p.slice(1);
      const aju = sisa.find((x) => (PENGAJUAN as readonly string[]).some((a) => a.toLowerCase() === x.toLowerCase()));
      if (aju) r.pengajuan = (PENGAJUAN as readonly string[]).find((a) => a.toLowerCase() === aju.toLowerCase()) || '';
      const prog = sisa.filter((x) => x !== aju).join(' – ');
      if (prog) r.program = prog;
    }
    else if (label === 'status') r.status = v;
    else if (label === 'pekerjaan') r.pekerjaan = v;
    else if (label === 'alamat') r.alamat = v;
    else if (label.startsWith('unit')) r.unit = v;
    else if (label === 'pencairan') r.pencairan = angkaDari(v);
    else if (label === 'tenor') r.tenor = angkaDari(v);
    else if (label === 'angsuran') r.angsuran = angkaDari(v);
  }
  for (const [k, v] of Object.entries(isi) as [keyof Analisa6C, string[]][]) r.c6[k] = v.filter(Boolean).join('\n');
  if (catatan.length) r.catatan = catatan.join('\n');
  if (!r.kapasitas.angsWom && r.angsuran) r.kapasitas.angsWom = r.angsuran;
  return r;
}
