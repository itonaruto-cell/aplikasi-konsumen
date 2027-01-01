// Gambar laporan (PNG) untuk dibagikan: achievement cabang + Mobilku/Motorku, dan aktivitas CMO/MAO.
// Digambar langsung ke <canvas> (lebar 1080 px, cocok untuk WhatsApp), tanpa pustaka tambahan.
import { CABANG_JUDUL, NAMA_APP } from '../../lib/cabang';
import type { Orang, Sales, VisitRow } from '../../lib/performa-types';
import type { HitungFU, LaporanFU } from '../../lib/prospek-types';
import { wajibBuktiFu, type PlanItem } from '../../lib/plan-types';
import { brandOf, cekData, hariKerjaSisa, namaBulan, pace, targetMingguan, type Ctx } from '../../lib/performa-calc';
import { posisiKosong } from '../../lib/kesehatan-data';
import { brandBaris, labelLalu, rincianMotor, rpLalu } from '../../lib/sales-brand';
import type { Proyeksi } from '../../lib/proyeksi';
import type { DataProyeksi, Mode } from './proyeksi-data';
import { tahapOf, type Bahan } from '../../lib/bahan-types';
import type { BarisMa, HasilTarget } from '../../lib/maintain-target';

type G = CanvasRenderingContext2D;
type BrandId = 'mobilku' | 'motorku';

const W = 1080, P = 56;
const C = {
  bg: '#F4F2EE', card: '#FFFFFF', ink: '#121212', muted: '#6E6A64', line: '#E6E2DB', track: '#ECE9E3',
  gold: '#F5C451', dark: '#121212', good: '#1FA463', mid: '#E0A800', bad: '#E5484D',
  brand: { mobilku: '#1B2F5B', motorku: '#1D6A4B' } as Record<BrandId, string>,
  brandSoft: { mobilku: '#E9EEF8', motorku: '#E4F2EB' } as Record<BrandId, string>,
};
const LABEL: Record<BrandId, string> = { mobilku: 'MOBILKU', motorku: 'MOTORKU' };

/* ---------- Format ---------- */
const nf = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 });
const cf = new Intl.NumberFormat('id-ID', { notation: 'compact', maximumFractionDigits: 1 });
const isNum = (v: unknown): v is number => typeof v === 'number' && isFinite(v);
const angka = (v?: number | null) => (isNum(v) ? nf.format(v) : '–');
const rp = (v?: number | null) => (isNum(v) ? 'Rp ' + cf.format(v) : '–');
const pct = (v?: number | null) => (isNum(v) ? `${Math.round(v * 100)}%` : '–');
const tone = (v?: number | null) => (!isNum(v) ? C.muted : v >= 1 ? C.good : v >= 0.5 ? C.mid : C.bad);
const NAMA_SKIP = /^(MUHAMMAD|MUHAMAD|MOHAMMAD|MOH\.?|MOCH\.?|M\.?)$/i;
const pendek = (n: string) => {
  const w = String(n || '').trim().split(/\s+/);
  const x = w.find((s) => !NAMA_SKIP.test(s)) || w[0] || '';
  return x.charAt(0).toUpperCase() + x.slice(1).toLowerCase();
};
const tglPanjang = (iso: string) => new Date(iso.slice(0, 10) + 'T00:00:00Z').toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

/* ---------- Alat gambar ---------- */
let FONT = 'system-ui, sans-serif';
export function pakaiFont(fam: string) { if (fam) FONT = fam; }
const font = (g: G, size: number, weight = 400) => { g.font = `${weight} ${size}px ${FONT}`; };
function tulis(g: G, s: string, x: number, y: number, o: { size: number; weight?: number; color?: string; align?: CanvasTextAlign; maks?: number; spasi?: number }) {
  font(g, o.size, o.weight ?? 400);
  g.fillStyle = o.color ?? C.ink;
  g.textAlign = o.align ?? 'left';
  g.textBaseline = 'alphabetic';
  if ('letterSpacing' in g) (g as unknown as { letterSpacing: string }).letterSpacing = `${o.spasi ?? 0}px`;
  let t = s;
  if (o.maks) while (t.length > 1 && g.measureText(t).width > o.maks) t = t.slice(0, -2) + '…';
  g.fillText(t, x, y);
  if ('letterSpacing' in g) (g as unknown as { letterSpacing: string }).letterSpacing = '0px';
}
function kotak(g: G, x: number, y: number, w: number, h: number, r: number, fill: string, bayang = false) {
  g.save();
  if (bayang) { g.shadowColor = 'rgba(0,0,0,0.08)'; g.shadowBlur = 24; g.shadowOffsetY = 6; }
  g.beginPath();
  g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
  g.fillStyle = fill; g.fill();
  g.restore();
}
function batang(g: G, x: number, y: number, w: number, h: number, v: number | null | undefined, warna: string, track: string) {
  kotak(g, x, y, w, h, h / 2, track);
  const f = isNum(v) ? Math.max(0, Math.min(1, v)) : 0;
  if (f > 0) kotak(g, x, y, Math.max(h, w * f), h, h / 2, warna);
}
function chip(g: G, s: string, x: number, y: number, o: { bg: string; color: string; size?: number; align?: 'left' | 'right' }) {
  const size = o.size ?? 22;
  font(g, size, 700);
  const w = g.measureText(s).width + size * 1.1, h = size * 1.75;
  const x0 = o.align === 'right' ? x - w : x;
  kotak(g, x0, y, w, h, h / 2, o.bg);
  tulis(g, s, x0 + w / 2, y + h * 0.68, { size, weight: 700, color: o.color, align: 'center' });
  return w;
}

/* ---------- Kepala & kaki ---------- */
function kepala(g: G, logo: HTMLImageElement | null, label: string, judul: string, sub: string, tingkat: Info['tingkat'] = 'aman') {
  g.fillStyle = C.dark; g.fillRect(0, 0, W, 300);
  if (logo) {
    g.save(); g.beginPath(); g.arc(P + 40, 92, 40, 0, Math.PI * 2); g.fillStyle = '#fff'; g.fill(); g.clip();
    g.drawImage(logo, P + 4, 56, 72, 72); g.restore();
  }
  tulis(g, label, P + 100, 80, { size: 22, weight: 700, color: C.gold, spasi: 3 });
  tulis(g, judul, P + 100, 128, { size: 46, weight: 700, color: '#fff', maks: W - P * 2 - 100 });
  if (tingkat === 'aman') tulis(g, sub, P, 196, { size: 24, color: 'rgba(255,255,255,0.65)', maks: W - P * 2 });
  else {
    // Data belum terbaru: tanda kuning (telat) / merah (gawat) supaya tidak dilaporkan sebagai angka terbaru
    const w = chip(g, tingkat === 'gawat' ? 'DATA BELUM TERBARU' : 'CEK TANGGAL DATA', P, 170, { bg: tingkat === 'gawat' ? C.bad : C.mid, color: tingkat === 'gawat' ? '#fff' : '#3A2600', size: 18 });
    tulis(g, sub, P + w + 14, 196, { size: 24, color: tingkat === 'gawat' ? '#FFB4B4' : '#FFD98A', maks: W - P * 2 - w - 14 });
  }
}
function kaki(g: G, y: number, dibuat: string) {
  tulis(g, NAMA_APP, P, y + 46, { size: 22, weight: 700, color: C.muted });
  tulis(g, `Dibuat ${dibuat}`, W - P, y + 46, { size: 22, color: C.muted, align: 'right' });
}
const KAKI = 90;

/* ---------- Data ---------- */
type Info = { judulBulan: string; sub: string; dibuat: string; tingkat: 'aman' | 'telat' | 'gawat' };
function info(c: Ctx): Info {
  const cek = cekData(c.data);
  const bulan = cek.bedaBulan && cek.bulanData ? cek.bulanData : c.today.slice(0, 7);
  const cab = String(c.data.cabang || CABANG_JUDUL).toLowerCase().replace(/\b\w/g, (h) => h.toUpperCase());
  const upd = c.data.updated ? `Data per ${tglPanjang(c.data.updated)}` : 'Data pantauan terakhir';
  const sisa = hariKerjaSisa(c.today);
  const dibuat = new Date().toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  return {
    judulBulan: `${cab} · ${namaBulan(bulan)} ${bulan.slice(0, 4)}`,
    sub: [upd, cek.bedaBulan ? `masih data ${namaBulan(bulan)}` : sisa > 0 ? `sisa ${sisa} hari kerja` : 'bulan selesai'].join(' · '),
    dibuat, tingkat: cek.tingkat,
  };
}
export type Total = { amount: Sales | null; unit: Sales | null };
export function totalBrand(c: Ctx, b: BrandId): Total {
  const blok = (t: string) => (c.data.blok || []).find((x) => x.s === 'cabang' && x.t.toLowerCase() === t)?.r
    .find((r) => brandBaris(r[0]) === b);
  const dari = (r: unknown[] | undefined): Sales | null => {
    if (!r) return null;
    const n = (v: unknown) => (isNum(v) ? v : null);
    return { lalu: n(r[2]), ini: n(r[3]), target: n(r[4]), ach: n(r[5]), diffLalu: n(r[6]), diffTarget: null, laluPenuh: n(r[8]) };
  };
  const jumlah = (w: 'unit' | 'amount'): Sales | null => {
    const l = c.sales.filter((o) => brandOf(o) === b).map((o) => o[w]).filter(Boolean) as Sales[];
    if (!l.length) return null;
    const ini = l.reduce((s, x) => s + (x.ini || 0), 0), target = l.reduce((s, x) => s + (x.target || 0), 0);
    return { lalu: null, ini, target, ach: target ? ini / target : null, diffLalu: null, diffTarget: null };
  };
  return { amount: dari(blok('sales amount per brand')) || jumlah('amount'), unit: dari(blok('sales account per brand')) || jumlah('unit') };
}

/* ---------- Laporan achievement ---------- */
const orangBrand = (c: Ctx, b: BrandId, spv: Orang | null) =>
  c.sales.filter((o) => brandOf(o) === b && o !== spv && (o.amount || o.unit))
    .sort((a, x) => (x.amount?.ach ?? -1) - (a.amount?.ach ?? -1));

const RINCI_JUDUL = 70, RINCI = 84;
const KOTAK_CABANG = 340, KOTAK_BRAND = 370;
const tinggiRinci = (c: Ctx) => { const n = rincianMotor(c.data).length; return n ? RINCI_JUDUL + n * RINCI + 16 : 0; };
export function tinggiAchievement(c: Ctx, spv: Orang | null) {
  const n = (b: BrandId) => orangBrand(c, b, spv).length;
  return 250 + KOTAK_CABANG + 40 + (['mobilku', 'motorku'] as const).reduce((s, b) => s + KOTAK_BRAND + n(b) * 104 + (b === 'motorku' ? tinggiRinci(c) : 0) + 40, 0) + KAKI;
}

function duaAngka(g: G, x: number, y: number, w: number, t: Total, terang: boolean, today?: string) {
  const kol = (w - 40) / 2;
  ([['Amount', t.amount, true], ['Unit', t.unit, false]] as const).forEach(([l, s, uang], i) => {
    const x0 = x + i * (kol + 40);
    tulis(g, l, x0, y + 30, { size: 24, color: terang ? 'rgba(255,255,255,0.7)' : C.muted });
    tulis(g, pct(s?.ach), x0, y + 118, { size: 84, weight: 700, color: terang ? '#fff' : C.ink });
    batang(g, x0, y + 146, kol, 14, s?.ach, terang ? C.gold : tone(s?.ach), terang ? 'rgba(255,255,255,0.18)' : C.track);
    tulis(g, s ? (uang ? `${rp(s.ini)} / ${rp(s.target).replace('Rp ', '')}` : `${angka(s.ini)} / ${angka(s.target)} unit`) : '–',
      x0, y + 200, { size: 26, weight: 600, color: terang ? '#fff' : C.ink, maks: kol });
    const lalu = s && isNum(s.lalu) ? s.lalu : s && isNum(s.ini) && isNum(s.diffLalu) ? s.ini - s.diffLalu : null;
    if (isNum(lalu)) tulis(g, `Bulan lalu ${uang ? rp(lalu) : `${angka(lalu)} unit`}`, x0, y + 234, { size: 22, color: terang ? 'rgba(255,255,255,0.6)' : C.muted, maks: kol });
    // Kebutuhan per hari kerja sampai akhir bulan untuk mencapai 100%
    const p = today ? pace(s?.ini, s?.target, today) : null;
    if (p) tulis(g, p.tercapai ? 'Target tercapai ✓' : uang ? `Perlu ±${rp(p.perHari)}/hari` : `Perlu ±${nf.format(Math.ceil(p.perHari * 10) / 10)} unit/hari`,
      x0, y + 270, { size: 23, weight: 700, color: p.tercapai ? (terang ? '#8FE3B5' : C.good) : terang ? C.gold : '#B54708', maks: kol });
  });
}

export function gambarAchievement(g: G, c: Ctx, spv: Orang | null, logo: HTMLImageElement | null) {
  const H = tinggiAchievement(c, spv);
  const inf = info(c);
  g.fillStyle = C.bg; g.fillRect(0, 0, W, H);
  kepala(g, logo, 'LAPORAN ACHIEVEMENT', inf.judulBulan, inf.sub, inf.tingkat);

  // Cabang
  let y = 250;
  kotak(g, P, y, W - P * 2, KOTAK_CABANG, 32, C.card, true);
  tulis(g, 'CABANG', P + 40, y + 52, { size: 22, weight: 700, color: C.muted, spasi: 3 });
  duaAngka(g, P + 40, y + 56, W - P * 2 - 80, { amount: c.data.cabangTotal?.amount || null, unit: c.data.cabangTotal?.unit || null }, false, c.today);
  y += KOTAK_CABANG + 40;

  // Mobilku & Motorku
  for (const b of ['mobilku', 'motorku'] as const) {
    const list = orangBrand(c, b, spv);
    const rinci = b === 'motorku' ? rincianMotor(c.data) : [];
    const h = KOTAK_BRAND + list.length * 104 + (b === 'motorku' ? tinggiRinci(c) : 0);
    kotak(g, P, y, W - P * 2, h, 32, C.brand[b], true);
    tulis(g, LABEL[b], P + 40, y + 56, { size: 24, weight: 700, color: 'rgba(255,255,255,0.8)', spasi: 3 });
    duaAngka(g, P + 40, y + 60, W - P * 2 - 80, totalBrand(c, b), true, c.today);
    let yy = y + KOTAK_BRAND;
    list.forEach((o) => {
      g.fillStyle = 'rgba(255,255,255,0.10)'; g.fillRect(P + 24, yy - 6, W - P * 2 - 48, 1);
      if (posisiKosong(o.nama)) {
        // Posisi yang belum ada orangnya: jangan tampil seperti orang dengan 0%
        tulis(g, 'Posisi kosong', P + 40, yy + 40, { size: 28, weight: 700, color: 'rgba(255,255,255,0.75)' });
        font(g, 28, 700);
        chip(g, String(o.nama).split(/\s+/)[0].toUpperCase(), P + 40 + g.measureText('Posisi kosong').width + 14, yy + 12, { bg: 'rgba(255,255,255,0.14)', color: '#fff', size: 17 });
        tulis(g, `Target ${angka(o.unit?.target)} unit · ${rp(o.amount?.target)} belum ada pemegang`, P + 40, yy + 78, { size: 22, color: 'rgba(255,255,255,0.6)' });
        yy += 104;
        return;
      }
      tulis(g, pendek(o.nama), P + 40, yy + 40, { size: 30, weight: 700, color: '#fff', maks: 300 });
      if (o.sukarela && (o.sukarela.unit > 0 || o.sukarela.amount > 0)) {
        font(g, 30, 700);
        const xNama = P + 40 + Math.min(300, g.measureText(pendek(o.nama)).width) + 14;
        chip(g, `+${angka(o.sukarela.unit)} motor sukarela`, xNama, yy + 12, { bg: 'rgba(245,196,81,0.22)', color: C.gold, size: 17 });
      }
      tulis(g, `Unit ${angka(o.unit?.ini)}/${angka(o.unit?.target)} · ${pct(o.unit?.ach)}`, P + 40, yy + 78, { size: 22, color: 'rgba(255,255,255,0.7)' });
      tulis(g, rp(o.amount?.ini), W - P - 170, yy + 40, { size: 26, weight: 600, color: '#fff', align: 'right' });
      tulis(g, pct(o.amount?.ach), W - P - 40, yy + 42, { size: 36, weight: 700, color: C.gold, align: 'right' });
      batang(g, P + 380, yy + 64, W - P * 2 - 420, 10, o.amount?.ach, C.gold, 'rgba(255,255,255,0.18)');
      yy += 104;
    });
    if (rinci.length) {
      g.fillStyle = 'rgba(255,255,255,0.10)'; g.fillRect(P + 24, yy - 6, W - P * 2 - 48, 1);
      tulis(g, 'PENCAIRAN PER NAMA', P + 40, yy + 44, { size: 20, weight: 700, color: 'rgba(255,255,255,0.65)', spasi: 2 });
      yy += RINCI_JUDUL;
      rinci.forEach((x) => {
        kotak(g, P + 24, yy - 4, W - P * 2 - 48, RINCI - 12, 18, 'rgba(255,255,255,0.08)');
        tulis(g, pendek(x.nama), P + 48, yy + 46, { size: 28, weight: 700, color: '#fff', maks: 260 });
        if (x.sukarela) chip(g, 'Sukarela · Mobilku', P + 320, yy + 14, { bg: 'rgba(245,196,81,0.22)', color: C.gold, size: 19 });
        tulis(g, `${angka(x.unit)} unit`, W - P - 230, yy + 46, { size: 24, color: 'rgba(255,255,255,0.75)', align: 'right' });
        tulis(g, rp(x.amount), W - P - 48, yy + 46, { size: 28, weight: 700, color: '#fff', align: 'right' });
        yy += RINCI;
      });
    }
    y += h + 40;
  }
  kaki(g, y - 40, inf.dibuat);
  return H;
}

/* ---------- Laporan aktivitas ---------- */
type Akt = { o: Orang; cmo: boolean; mao: boolean };
const orangAktivitas = (c: Ctx, b: BrandId, spv: Orang | null): Akt[] =>
  (c.data.orang || []).filter((o) => brandOf(o) === b && o !== spv && (o.visit || o.maintain || o.rekrut))
    .map((o) => ({ o, cmo: !!o.visit, mao: !!(o.maintain || o.rekrut) }))
    .sort((a, x) => Number(a.mao) - Number(x.mao) || a.o.nama.localeCompare(x.o.nama));
const tinggiOrang = (a: Akt) => 92 + (a.cmo ? 140 : 0) + (a.mao ? 172 : 0) + 8;

export function tinggiAktivitas(c: Ctx, spv: Orang | null) {
  return 250 + (['mobilku', 'motorku'] as const).reduce((s, b) =>
    s + 100 + 230 + orangAktivitas(c, b, spv).reduce((t, a) => t + tinggiOrang(a) + 20, 0) + 30, 0) + KAKI;
}

function statKecil(g: G, x: number, y: number, w: number, label: string, nilai: string, warna = C.ink) {
  tulis(g, nilai, x, y + 44, { size: 40, weight: 700, color: warna, maks: w });
  tulis(g, label, x, y + 78, { size: 21, color: C.muted, maks: w });
}

export function gambarAktivitas(g: G, c: Ctx, spv: Orang | null, logo: HTMLImageElement | null) {
  const H = tinggiAktivitas(c, spv);
  const inf = info(c);
  g.fillStyle = C.bg; g.fillRect(0, 0, W, H);
  kepala(g, logo, 'LAPORAN AKTIVITAS CMO & MAO', inf.judulBulan, inf.sub, inf.tingkat);
  let y = 250;
  const lebar = W - P * 2;

  for (const b of ['mobilku', 'motorku'] as const) {
    // Judul brand
    kotak(g, P, y, lebar, 84, 24, C.brand[b]);
    tulis(g, LABEL[b], P + 32, y + 54, { size: 28, weight: 700, color: '#fff', spasi: 3 });
    const mt = c.data.aktivitas?.maintain?.[b];
    if (mt?.ma) tulis(g, `Maintain ${mt.sudah}/${mt.ma} MA · ${pct(mt.sudah / mt.ma)}`, W - P - 32, y + 52, { size: 24, weight: 600, color: 'rgba(255,255,255,0.85)', align: 'right' });
    y += 100;

    // Cakupan visit konsumen prioritas (cabang, per brand)
    kotak(g, P, y, lebar, 214, 28, C.card, true);
    tulis(g, 'Visit konsumen prioritas', P + 32, y + 46, { size: 24, weight: 700, color: C.ink });
    const kol = (lebar - 64 - 48) / 3;
    ([1, 2, 3] as const).forEach((p, i) => {
      const x = c.data.aktivitas?.visit?.[b]?.[`p${p}` as 'p1'];
      const x0 = P + 32 + i * (kol + 24);
      const v = x?.database ? x.tervisit / x.database : null;
      tulis(g, `P${p}`, x0, y + 92, { size: 22, weight: 700, color: C.muted });
      tulis(g, x ? `${angka(x.tervisit)}/${angka(x.database)}` : '–', x0 + kol, y + 94, { size: 30, weight: 700, color: C.ink, align: 'right' });
      batang(g, x0, y + 112, kol, 12, v, C.brand[b], C.brandSoft[b]);
      tulis(g, x ? `${pct(v)} dikunjungi · ${angka(x.ditemui)} bertemu` : 'belum ada data', x0, y + 156, { size: 20, color: C.muted, maks: kol });
    });
    tulis(g, 'dikunjungi / database', P + 32, y + 196, { size: 18, color: C.muted });
    y += 230;

    // Per orang
    for (const a of orangAktivitas(c, b, spv)) {
      const h = tinggiOrang(a);
      kotak(g, P, y, lebar, h, 28, C.card, true);
      const o = a.o;
      tulis(g, pendek(o.nama), P + 32, y + 56, { size: 32, weight: 700, maks: 520 });
      let cx = W - P - 32;
      if (a.mao) cx -= chip(g, 'MAO', cx, y + 26, { bg: C.brandSoft[b], color: C.brand[b], align: 'right' }) + 10;
      if (a.cmo) chip(g, 'CMO', cx, y + 26, { bg: C.brandSoft[b], color: C.brand[b], align: 'right' });
      let yy = y + 84;
      if (a.cmo && o.visit) {
        const v = o.visit;
        const w3 = (lebar - 64) / 3;
        statKecil(g, P + 32, yy, w3, 'konsumen dikunjungi', angka(v.konsumen));
        statKecil(g, P + 32 + w3, yy, w3, `bertemu · ${pct(v.konsumen ? v.ditemui / v.konsumen : null)}`, angka(v.ditemui), C.good);
        statKecil(g, P + 32 + w3 * 2, yy, w3, 'total kali visit', angka(v.total));
        // P1–P3: konsumen yang dikunjungi per prioritas, dan yang bertemu
        let px = P + 32;
        ([1, 2, 3] as const).forEach((p) => {
          const l = (v.list || []).filter((k) => k.p === p);
          const teks = l.length ? `P${p} · ${l.length} dikunjungi · ${l.filter((k) => k.m).length} bertemu` : `P${p} · ${angka(v[`p${p}` as 'p1'] ?? 0)} dikunjungi`;
          px += chip(g, teks, px, yy + 100, { bg: C.brandSoft[b], color: C.brand[b], size: 18 }) + 10;
        });
        yy += 140;
      }
      if (a.mao) {
        const m = o.maintain, r = o.rekrut;
        if (m?.ma) {
          tulis(g, 'Maintain MA', P + 32, yy + 30, { size: 22, weight: 700, color: C.muted });
          tulis(g, `${m.sudah}/${m.ma} · ${pct(m.sudah / m.ma)}`, W - P - 32, yy + 30, { size: 26, weight: 700, align: 'right' });
          batang(g, P + 32, yy + 48, lebar - 64, 14, m.sudah / m.ma, tone(m.sudah / m.ma), C.track);
          tulis(g, `Minimal 2X: ${m.x2} · 3X: ${m.x3} · 4X: ${m.x4}${m.belum ? ` · ${m.belum} belum` : ''}`, P + 32, yy + 96, { size: 22, color: C.muted, maks: lebar - 64 });
        } else {
          tulis(g, 'Maintain MA: belum ada data', P + 32, yy + 30, { size: 22, color: C.muted });
        }
        let x = P + 32;
        ([['Rekrut', r?.rekrut], ['Regist', r?.regist]] as const).forEach(([l, t]) => {
          const ok = !!t?.target && t.jumlah >= t.target;
          const mg = t ? targetMingguan(t.jumlah, t.target, c.today) : null;
          x += chip(g, `${l} ${t ? t.jumlah : '–'}/${t?.target ?? '–'}${mg && !ok ? ` · ${mg.perMinggu}/minggu` : ''}`, x, yy + 118, {
            bg: ok ? '#E3F5EB' : '#FDECEC', color: ok ? '#12663D' : '#9B1C1C', size: 24,
          }) + 12;
        });
        yy += 172;
      }
      y += h + 20;
    }
    y += 30;
  }
  kaki(g, y - 30, inf.dibuat);
  return H;
}

/* ---------- Laporan follow up prospek harian ---------- */
const FU = { minat: '#F5A524', tidak: '#E5484D', norespon: '#8DA2C8', order: '#1FA463' };
const FU_SOFT = { minat: ['#FFF4E0', '#8A4700'], tidak: ['#FDECEC', '#B42318'], norespon: ['#E9EEF8', '#1B2F5B'] } as const;
const tglHari = (tgl: string) => new Date(tgl + 'T00:00:00Z').toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const inisial = (n: string) => n.trim().split(/\s+/).filter((w) => !NAMA_SKIP.test(w)).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '?';

function tumpuk(g: G, x: number, y: number, w: number, h: number, parts: [number, string][]) {
  const tot = parts.reduce((s, [v]) => s + v, 0);
  if (!tot) { kotak(g, x, y, w, h, h / 2, C.track); return; }
  g.save();
  g.beginPath(); g.moveTo(x + h / 2, y); g.arcTo(x + w, y, x + w, y + h, h / 2); g.arcTo(x + w, y + h, x, y + h, h / 2);
  g.arcTo(x, y + h, x, y, h / 2); g.arcTo(x, y, x + w, y, h / 2); g.closePath(); g.clip();
  let cx = x;
  parts.forEach(([v, c]) => { if (!v) return; const pw = (w * v) / tot; g.fillStyle = c; g.fillRect(cx, y, pw, h); cx += pw; });
  g.restore();
}
const FU_TINGGI = { ringkas: 470, orangKepala: 110, orang: 196, minatKepala: 110, minat: 108, kosong: 90, db: 270 };
export function tinggiFollowUp(l: LaporanFU) {
  const o = l.orang.length ? l.orang.length * FU_TINGGI.orang : FU_TINGGI.kosong;
  const m = l.minat.length ? l.minat.length * FU_TINGGI.minat : FU_TINGGI.kosong;
  return 250 + FU_TINGGI.ringkas + 40 + FU_TINGGI.orangKepala + o + 40 + FU_TINGGI.minatKepala + m + 40 + FU_TINGGI.db + 40 + KAKI;
}

// Target cabang = target per orang × jumlah orang tim (yang tercatat di pantauan atau sudah follow up)
export function gambarFollowUp(g: G, l: LaporanFU, cabang: string, logo: HTMLImageElement | null, jumlahTim = 0) {
  const targetTotal = l.target * Math.max(jumlahTim, l.orang.length, 1);
  const H = tinggiFollowUp(l);
  const lebar = W - P * 2, dalam = lebar - 80;
  const dibuat = new Date().toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  g.fillStyle = C.bg; g.fillRect(0, 0, W, H);
  const cab = cabang.toLowerCase().replace(/\b\w/g, (h) => h.toUpperCase());
  kepala(g, logo, 'LAPORAN FOLLOW UP PROSPEK', `${cab} · ${tglHari(l.tgl)}`, 'Dari catatan "Catat hasil" di Database prospek');
  const t = l.total;

  // Ringkasan
  let y = 250;
  kotak(g, P, y, lebar, FU_TINGGI.ringkas, 32, C.card, true);
  let x = P + 40;
  tulis(g, 'SUDAH DIHUBUNGI', x, y + 56, { size: 22, weight: 700, color: C.muted, spasi: 3 });
  tulis(g, angka(t.dihubungi), x, y + 160, { size: 96, weight: 700 });
  font(g, 96, 700);
  tulis(g, `prospek · target ${targetTotal} (${l.target}/orang)`, x + g.measureText(angka(t.dihubungi)).width + 18, y + 156, { size: 30, weight: 600, color: C.muted });
  batang(g, x, y + 186, dalam, 16, t.dihubungi / targetTotal, tone(t.dihubungi / targetTotal), C.track);
  const kol = (dalam - 32) / 3;
  ([['minat', t.minat, 'minat'], ['tidak', t.tidak, 'tidak minat'], ['norespon', t.norespon, 'tidak ada respon']] as const).forEach(([k, v, lb], i) => {
    const bx = x + i * (kol + 16), by = y + 232;
    kotak(g, bx, by, kol, 140, 22, FU_SOFT[k][0]);
    tulis(g, angka(v), bx + 22, by + 64, { size: 52, weight: 700, color: FU_SOFT[k][1] });
    tulis(g, lb, bx + 22, by + 100, { size: 23, weight: 600, color: FU_SOFT[k][1], maks: kol - 40 });
    if (k === 'minat') tulis(g, `${angka(t.order)} jadi order`, bx + 22, by + 128, { size: 20, weight: 700, color: C.good, maks: kol - 40 });
  });
  tumpuk(g, x, y + 400, dalam, 16, [[t.minat, FU.minat], [t.tidak, FU.tidak], [t.norespon, FU.norespon]]);
  const pr = (v: number) => (t.dihubungi ? `${Math.round((v / t.dihubungi) * 100)}%` : '–');
  let lx = x;
  ([['Minat', t.minat, FU.minat], ['Tidak minat', t.tidak, FU.tidak], ['Tidak ada respon', t.norespon, FU.norespon]] as const).forEach(([lb, v, c]) => {
    kotak(g, lx, y + 432, 14, 14, 4, c);
    const s = `${lb} ${pr(v)}`;
    tulis(g, s, lx + 22, y + 446, { size: 20, color: C.muted });
    font(g, 20); lx += g.measureText(s).width + 52;
  });
  y += FU_TINGGI.ringkas + 40;

  // Per orang
  const ho = FU_TINGGI.orangKepala + (l.orang.length ? l.orang.length * FU_TINGGI.orang : FU_TINGGI.kosong);
  kotak(g, P, y, lebar, ho, 32, C.card, true);
  tulis(g, 'PER ORANG', x, y + 60, { size: 22, weight: 700, color: C.muted, spasi: 3 });
  let yy = y + FU_TINGGI.orangKepala;
  if (!l.orang.length) tulis(g, 'Belum ada follow up yang dicatat.', x, yy + 40, { size: 26, color: C.muted });
  l.orang.forEach((o, i) => {
    if (i) { g.fillStyle = C.line; g.fillRect(x, yy - 10, dalam, 2); }
    g.beginPath(); g.arc(x + 36, yy + 40, 36, 0, Math.PI * 2); g.fillStyle = C.brandSoft.mobilku; g.fill();
    tulis(g, inisial(o.nama), x + 36, yy + 50, { size: 26, weight: 700, color: C.brand.mobilku, align: 'center' });
    const nx = x + 96;
    tulis(g, pendek(o.nama), nx, yy + 28, { size: 32, weight: 700, maks: dalam - 280 });
    tulis(g, `📷 ${o.foto}/${o.dihubungi} dengan foto bukti`, nx, yy + 64, { size: 21, color: C.muted });
    let cx = nx;
    ([['minat', o.minat ? `${o.minat} minat${o.order ? ` (${o.order} order)` : ''}` : ''], ['tidak', o.tidak ? `${o.tidak} tidak minat` : ''], ['norespon', o.norespon ? `${o.norespon} tidak respon` : '']] as const)
      .forEach(([k, s]) => { if (!s) return; cx += chip(g, s, cx, yy + 80, { bg: FU_SOFT[k][0], color: FU_SOFT[k][1], size: 19 }) + 10; });
    font(g, 30, 600);
    const lebarT = g.measureText(`/${l.target}`).width;
    tulis(g, `${angka(o.dihubungi)}`, x + dalam - lebarT - 4, yy + 50, { size: 52, weight: 700, align: 'right', color: tone(o.dihubungi / l.target) === C.good ? C.good : C.ink });
    tulis(g, `/${l.target}`, x + dalam, yy + 50, { size: 30, weight: 600, color: C.muted, align: 'right' });
    tulis(g, o.dihubungi >= l.target ? 'target tercapai' : `kurang ${l.target - o.dihubungi}`, x + dalam, yy + 80, { size: 20, color: o.dihubungi >= l.target ? C.good : C.muted, align: 'right' });
    tumpuk(g, nx, yy + 140, dalam - 96, 14, [[o.minat, FU.minat], [o.tidak, FU.tidak], [o.norespon, FU.norespon]]);
    yy += FU_TINGGI.orang;
  });
  y += ho + 40;

  // Minat
  const hm = FU_TINGGI.minatKepala + (l.minat.length ? l.minat.length * FU_TINGGI.minat : FU_TINGGI.kosong);
  kotak(g, P, y, lebar, hm, 32, C.card, true);
  tulis(g, 'MINAT · PERLU DITINDAKLANJUTI', x, y + 60, { size: 22, weight: 700, color: C.muted, spasi: 3 });
  yy = y + FU_TINGGI.minatKepala;
  if (!l.minat.length) tulis(g, 'Belum ada prospek minat hari ini.', x, yy + 40, { size: 26, color: C.muted });
  l.minat.forEach((m, i) => {
    if (i) { g.fillStyle = C.line; g.fillRect(x, yy - 14, dalam, 2); }
    const judul = m.tempat ? `${m.nama} · ${m.tempat}` : m.nama;
    tulis(g, judul, x, yy + 30, { size: 28, weight: 700, maks: dalam - 170 });
    chip(g, m.order ? 'ORDER' : 'MINAT', x + dalam, yy + 4, { bg: m.order ? '#E7F6EE' : FU_SOFT.minat[0], color: m.order ? '#14663F' : FU_SOFT.minat[1], size: 18, align: 'right' });
    tulis(g, `${pendek(m.oleh)}${m.hasil ? ` · ${m.hasil}` : ''}`, x, yy + 68, { size: 22, color: C.muted, maks: dalam });
    yy += FU_TINGGI.minat;
  });
  y += hm + 40;

  // Database
  kotak(g, P, y, lebar, FU_TINGGI.db, 32, C.card, true);
  tulis(g, 'DATABASE PROSPEK', x, y + 60, { size: 22, weight: 700, color: C.muted, spasi: 3 });
  ([[l.db.baruHariIni, 'prospek baru hari ini'], [l.db.belumDihubungi, 'belum dihubungi'], [l.db.orderBulanIni, 'order bulan ini']] as const).forEach(([v, lb], i) => {
    const bx = x + i * (kol + 16);
    kotak(g, bx, y + 96, kol, 130, 22, C.bg);
    tulis(g, angka(v), bx + 22, y + 160, { size: 46, weight: 700 });
    tulis(g, lb, bx + 22, y + 198, { size: 21, maks: kol - 40 });
  });
  y += FU_TINGGI.db + 40;
  kaki(g, y - 40, dibuat);
  return H;
}

/* ---------- Laporan proyeksi sales ---------- */
// Proyeksi = tercapai + bahan sedang diproses (+ bahan survey), dibanding target dan bulan lalu.
const WARNA_PRO = {
  terang: { capai: '#FFFFFF', proses: '#5CC8FF', survey: '#F5C451', target: '#FF7A7A', track: 'rgba(255,255,255,0.18)' },
  biasa: { capai: '#121212', proses: '#0EA5E9', survey: '#F5C451', target: '#E5484D', track: '#ECE9E3' },
};
const KOTAK_PRO = 524, BARIS_PRO = 132, LEGENDA_PRO = 70;
type JnPro = 'amount' | 'unit';
const fPro = (j: JnPro, v: number) => (j === 'amount' ? rp(Math.abs(v)) : `${angka(Math.abs(v))} unit`);
const persen = (a: number, b: number) => (b > 0 ? `${Math.round((a / b) * 100)}%` : '–');

function batangPro(g: G, x: number, y: number, w: number, h: number, p: Proyeksi, j: JnPro, mode: Mode, terang: boolean) {
  const k = terang ? WARNA_PRO.terang : WARNA_PRO.biasa;
  const t = p.target?.[j] ?? 0;
  const lebar = Math.max(t, p.maksimal[j], 1);
  const fr = (v: number) => Math.max(0, Math.min(1, v / lebar));
  kotak(g, x, y, w, h, h / 2, k.track);
  const seg = (v: number, warna: string) => { const f = fr(v); if (f > 0) kotak(g, x, y, Math.max(h, w * f), h, h / 2, warna); };
  if (mode === 'maksimal') seg(p.maksimal[j], k.survey);
  seg(p.realistis[j], k.proses);
  seg(p.tercapai[j], k.capai);
  if (t > 0) { g.fillStyle = k.target; g.fillRect(x + w * fr(t) - 2, y - 6, 4, h + 12); }
}

function kolomPro(g: G, x: number, y: number, w: number, j: JnPro, p: Proyeksi, mode: Mode, terang: boolean, lbl: { sama: string; penuh: string }) {
  const pro = p[mode][j], t = p.target?.[j] ?? 0, l = p.lalu?.[j] ?? null;
  const muted = terang ? 'rgba(255,255,255,0.7)' : C.muted, ink = terang ? '#fff' : C.ink;
  const redup = terang ? 'rgba(255,255,255,0.35)' : '#B5B0A8';
  tulis(g, j === 'amount' ? 'Amount' : 'Unit', x, y + 30, { size: 24, color: muted });
  tulis(g, fPro(j, pro), x, y + 104, { size: 62, weight: 700, color: ink, maks: w });
  tulis(g, t ? `${persen(pro, t)} dari target ${fPro(j, t)}` : 'Target belum ada', x, y + 142, { size: 22, color: muted, maks: w });
  batangPro(g, x, y + 164, w, 16, p, j, mode, terang);
  ([['Tercapai', p.tercapai[j]], ['+ Diproses', p.proses[j]], ['+ Bahan survey', p.survey[j]]] as const).forEach(([lbl, v], i) => {
    const yy = y + 230 + i * 36, mati = i === 2 && mode === 'realistis';
    tulis(g, lbl, x, yy, { size: 22, color: mati ? redup : muted });
    tulis(g, fPro(j, v), x + w, yy, { size: 22, weight: 700, color: mati ? redup : ink, align: 'right' });
  });
  const kurang = t - pro;
  const [bg, warna, teks] = !t
    ? [terang ? 'rgba(255,255,255,0.14)' : C.track, ink, 'Target –']
    : kurang > 0
      ? [terang ? 'rgba(229,72,77,0.30)' : '#FDECEC', terang ? '#FFC2C2' : '#B42318', `Kurang ${fPro(j, kurang)}`]
      : [terang ? 'rgba(31,164,99,0.32)' : '#E4F5EC', terang ? '#9BE8BE' : '#0F7A45', `Lebih ${fPro(j, -kurang)}`];
  chip(g, teks, x, y + 326, { bg, color: warna, size: 21 });
  // Bulan lalu s.d. tanggal yang sama (sheet) dan sebulan penuh (file bulan lalu)
  const lp = p.laluPenuh?.[j] ?? null;
  const banding: [string, number][] = [];
  if (l !== null && l !== lp) banding.push([lbl.sama, l]);
  if (lp !== null) banding.push([lbl.penuh, lp]);
  if (!banding.length) tulis(g, 'Bulan lalu –', x, y + 410, { size: 21, color: muted, maks: w });
  banding.forEach(([label, v], i) => tulis(g, `${pro - v >= 0 ? '▲' : '▼'} ${fPro(j, pro - v)} vs ${label} (${j === 'amount' ? rpLalu(v) : fPro(j, v)})`, x, y + 410 + i * 32, { size: 21, color: muted, maks: w }));
}

function duaPro(g: G, x: number, y: number, w: number, p: Proyeksi, mode: Mode, terang: boolean, lbl: { sama: string; penuh: string }) {
  const kol = (w - 48) / 2;
  kolomPro(g, x, y, kol, 'amount', p, mode, terang, lbl);
  kolomPro(g, x + kol + 48, y, kol, 'unit', p, mode, terang, lbl);
}

const orangPro = (d: DataProyeksi, b: 'mobilku' | 'motorku') => d.orang.filter((x) => x.brand === b);
export function tinggiProyeksi(d: DataProyeksi) {
  return 250 + KOTAK_PRO + 40 + (['mobilku', 'motorku'] as const).reduce((s, b) => s + KOTAK_PRO + orangPro(d, b).length * BARIS_PRO + 40, 0) + LEGENDA_PRO + KAKI;
}

export function gambarProyeksi(g: G, c: Ctx, d: DataProyeksi, mode: Mode, logo: HTMLImageElement | null) {
  const H = tinggiProyeksi(d);
  const inf = info(c);
  g.fillStyle = C.bg; g.fillRect(0, 0, W, H);
  const cara = mode === 'maksimal' ? 'Tercapai + diproses + bahan survey' : 'Tercapai + sedang diproses';
  const lbl = labelLalu(c.data.updated);
  kepala(g, logo, 'PROYEKSI SALES', inf.judulBulan, `${cara} · ${inf.sub}`, inf.tingkat);

  // Cabang
  let y = 250;
  kotak(g, P, y, W - P * 2, KOTAK_PRO, 32, C.card, true);
  tulis(g, 'CABANG', P + 40, y + 52, { size: 22, weight: 700, color: C.muted, spasi: 3 });
  tulis(g, `${d.nAktif} bahan aktif`, W - P - 40, y + 52, { size: 22, color: C.muted, align: 'right' });
  duaPro(g, P + 40, y + 56, W - P * 2 - 80, d.cabang, mode, false, lbl);
  y += KOTAK_PRO + 40;

  // Mobilku & Motorku + per orang
  for (const { b, p } of d.brand) {
    const list = orangPro(d, b);
    const h = KOTAK_PRO + list.length * BARIS_PRO;
    kotak(g, P, y, W - P * 2, h, 32, C.brand[b], true);
    tulis(g, LABEL[b], P + 40, y + 56, { size: 24, weight: 700, color: 'rgba(255,255,255,0.8)', spasi: 3 });
    tulis(g, `${list.length} orang`, W - P - 40, y + 56, { size: 22, color: 'rgba(255,255,255,0.6)', align: 'right' });
    duaPro(g, P + 40, y + 60, W - P * 2 - 80, p, mode, true, lbl);
    let yy = y + KOTAK_PRO;
    list.forEach(({ o, p: po }) => {
      const pro = po[mode], t = po.target;
      g.fillStyle = 'rgba(255,255,255,0.10)'; g.fillRect(P + 24, yy - 10, W - P * 2 - 48, 1);
      tulis(g, pendek(o.nama), P + 40, yy + 34, { size: 30, weight: 700, color: '#fff', maks: 420 });
      tulis(g, rp(pro.amount), W - P - 170, yy + 34, { size: 26, weight: 600, color: '#fff', align: 'right' });
      tulis(g, t?.amount ? persen(pro.amount, t.amount) : '–', W - P - 40, yy + 36, { size: 34, weight: 700, color: C.gold, align: 'right' });
      batangPro(g, P + 40, yy + 56, W - P * 2 - 80, 12, po, 'amount', mode, true);
      tulis(g, `Unit ${angka(pro.unit)}/${angka(t?.unit ?? null)} · tercapai ${rp(po.tercapai.amount)}`, P + 40, yy + 104, { size: 22, color: 'rgba(255,255,255,0.7)', maks: 560 });
      if (t?.amount) {
        const kurang = t.amount - pro.amount;
        tulis(g, kurang > 0 ? `Kurang ${rp(kurang)}` : `Lebih ${rp(-kurang)}`, W - P - 40, yy + 104, { size: 22, weight: 700, color: kurang > 0 ? '#FFC2C2' : '#9BE8BE', align: 'right' });
      }
      yy += BARIS_PRO;
    });
    y += h + 40;
  }

  // Keterangan warna batang
  const k = WARNA_PRO.biasa;
  let x = P;
  const leg: [string, string][] = [['Tercapai', k.capai], ['Diproses', k.proses], ...(mode === 'maksimal' ? [['Bahan survey', k.survey] as [string, string]] : []), ['Target', k.target]];
  leg.forEach(([lbl, warna]) => {
    if (lbl === 'Target') { g.fillStyle = warna; g.fillRect(x + 8, y + 8, 4, 28); }
    else kotak(g, x, y + 14, 34, 16, 8, warna);
    tulis(g, lbl, x + 46, y + 32, { size: 22, color: C.muted });
    font(g, 22, 400);
    x += 46 + g.measureText(lbl).width + 36;
  });
  y += LEGENDA_PRO;
  kaki(g, y - 20, inf.dibuat);
  return H;
}

/* ---------- Laporan bahan (sedang diproses & belum disurvey) ---------- */
const BHN = { judul: 110, ringkas: 300, pic: 76, item: 112, jarak: 36 };
const WARNA_TAHAP = { proses: { tegas: '#0EA5E9', lembut: '#E0F2FE', teks: '#075985' }, survey: { tegas: '#E0A800', lembut: '#FFF4D6', teks: '#7A5200' } };
const sumberBahan = (b: Bahan) => (b.sumber === 'Lainnya' ? b.ket || 'Lainnya' : b.sumber === 'Agent' ? [b.agg ? 'Aggregator' : 'Agent', b.ket].filter(Boolean).join(' · ') : b.sumber);
const kunciNama = (s: string) => String(s || '').toUpperCase().replace(/\s+/g, ' ').trim();
type GrupPic = { nama: string; items: Bahan[] };
function grupPic(list: Bahan[]): GrupPic[] {
  const m = new Map<string, GrupPic>();
  for (const b of list) {
    const k = kunciNama(b.pic);
    const g = m.get(k) || { nama: b.pic ? pendek(b.pic) : '', items: [] };
    g.items.push(b); m.set(k, g);
  }
  return [...m.values()].sort((a, b) => Number(!a.nama) - Number(!b.nama) || a.nama.localeCompare(b.nama))
    .map((g) => ({ ...g, items: [...g.items].sort((a, b) => b.nominal - a.nominal || a.konsumen.localeCompare(b.konsumen)) }));
}
const tahapBahan = (list: Bahan[]) => {
  const aktif = list.filter((b) => b.status === 'aktif');
  return ([['proses', 'SEDANG DIPROSES'], ['survey', 'BELUM DISURVEY']] as const)
    .map(([t, judul]) => ({ t, judul, isi: aktif.filter((b) => tahapOf(b) === t) }));
};
export function tinggiBahan(list: Bahan[]) {
  let h = 250 + BHN.ringkas + 40;
  for (const s of tahapBahan(list)) {
    h += BHN.judul + (s.isi.length ? grupPic(s.isi).reduce((x, g) => x + BHN.pic + g.items.length * BHN.item, 0) : 70) + BHN.jarak;
  }
  return h + KAKI;
}
export function gambarBahan(g: G, c: Ctx, list: Bahan[], logo: HTMLImageElement | null) {
  const H = tinggiBahan(list);
  const inf = info(c);
  const tahap = tahapBahan(list);
  const jumlah = (x: Bahan[]) => x.reduce((s, b) => s + (b.nominal || 0), 0);
  g.fillStyle = C.bg; g.fillRect(0, 0, W, H);
  const tgl = new Date(c.today + 'T00:00:00Z').toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  const semua = tahap.flatMap((x) => x.isi);
  kepala(g, logo, 'BAHAN SURVEY & PROSES', `${String(c.data.cabang || CABANG_JUDUL).toLowerCase().replace(/\b\w/g, (h) => h.toUpperCase())} · ${tgl}`,
    `${semua.length} bahan aktif · ${rp(jumlah(semua))} · sisa ${hariKerjaSisa(c.today)} hari kerja`);

  // Ringkasan dua tahap
  let y = 250;
  kotak(g, P, y, W - P * 2, BHN.ringkas, 32, C.card, true);
  const kol = (W - P * 2 - 80 - 40) / 2;
  tahap.forEach((s, i) => {
    const x = P + 40 + i * (kol + 40), w = WARNA_TAHAP[s.t];
    kotak(g, x, y + 36, 10, 52, 5, w.tegas);
    tulis(g, s.judul, x + 24, y + 70, { size: 22, weight: 700, color: C.muted, spasi: 2 });
    tulis(g, rp(jumlah(s.isi)), x, y + 150, { size: 60, weight: 700, color: C.ink, maks: kol });
    tulis(g, `${s.isi.length} bahan`, x, y + 194, { size: 26, weight: 600, color: C.ink });
    const mob = s.isi.filter((b) => b.kendaraan === 'mobil'), mot = s.isi.filter((b) => b.kendaraan === 'motor');
    const lain = s.isi.length - mob.length - mot.length;
    if (mob.length + mot.length) {
      tulis(g, `Mobil ${mob.length} · ${rp(jumlah(mob))}`, x, y + 236, { size: 22, color: C.muted, maks: kol });
      tulis(g, `Motor ${mot.length} · ${rp(jumlah(mot))}${lain ? ` · ${lain} belum diisi` : ''}`, x, y + 268, { size: 22, color: C.muted, maks: kol });
    } else if (s.isi.length) tulis(g, 'Jenis kendaraan belum diisi', x, y + 236, { size: 22, color: C.muted, maks: kol });
  });
  y += BHN.ringkas + 40;

  // Daftar per tahap, dikelompokkan per PIC survey
  for (const s of tahap) {
    const w = WARNA_TAHAP[s.t];
    const grup = grupPic(s.isi);
    const h = BHN.judul + (s.isi.length ? grup.reduce((x, gp) => x + BHN.pic + gp.items.length * BHN.item, 0) : 70);
    kotak(g, P, y, W - P * 2, h, 32, C.card, true);
    kotak(g, P, y, W - P * 2, 86, 32, w.lembut);
    g.fillStyle = w.lembut; g.fillRect(P, y + 50, W - P * 2, 36);
    tulis(g, s.judul, P + 40, y + 56, { size: 26, weight: 700, color: w.teks, spasi: 2 });
    tulis(g, `${s.isi.length} bahan · ${rp(jumlah(s.isi))}`, W - P - 40, y + 56, { size: 24, weight: 700, color: w.teks, align: 'right' });
    let yy = y + BHN.judul;
    if (!s.isi.length) tulis(g, s.t === 'proses' ? 'Belum ada bahan yang sedang diproses.' : 'Tidak ada yang menunggu survey.', P + 40, yy + 30, { size: 24, color: C.muted });
    for (const gp of grup) {
      tulis(g, `PIC ${gp.nama || 'belum diisi'}`, P + 40, yy + 40, { size: 26, weight: 700, color: gp.nama ? C.ink : C.bad });
      tulis(g, `${gp.items.length} bahan · ${rp(jumlah(gp.items))}`, W - P - 40, yy + 40, { size: 22, color: C.muted, align: 'right' });
      g.fillStyle = C.line; g.fillRect(P + 40, yy + 60, W - P * 2 - 80, 2);
      yy += BHN.pic;
      for (const b of gp.items) {
        kotak(g, P + 40, yy + 16, 6, BHN.item - 32, 3, w.tegas);
        tulis(g, b.konsumen || '–', P + 64, yy + 42, { size: 28, weight: 700, color: C.ink, maks: W - P * 2 - 330 });
        tulis(g, b.nominal ? rp(b.nominal) : 'nominal –', W - P - 40, yy + 42, { size: 28, weight: 700, color: C.ink, align: 'right' });
        let x = P + 64;
        if (b.kendaraan) x += chip(g, b.kendaraan === 'mobil' ? 'Mobil' : 'Motor', x, yy + 54, { bg: b.kendaraan === 'mobil' ? C.brandSoft.mobilku : C.brandSoft.motorku, color: b.kendaraan === 'mobil' ? C.brand.mobilku : C.brand.motorku, size: 16 }) + 10;
        x += chip(g, sumberBahan(b), x, yy + 54, { bg: C.track, color: C.muted, size: 16 }) + 14;
        tulis(g, b.step ? `Step: ${b.step}` : 'Step belum diisi', x, yy + 78, { size: 20, color: C.muted, maks: W - P - 40 - x });
        yy += BHN.item;
      }
    }
    y += h + BHN.jarak;
  }
  kaki(g, y - 20, inf.dibuat);
  return H;
}

/* ---------- Report sore per PIC: plan & realisasi, achievement, follow up prospek, update bahan ---------- */
export type DataSore = {
  tgl: string; nama: string; peran: 'CMO' | 'MAO' | null;
  o: Orang | null;
  plan: PlanItem[];
  fu: (HitungFU & { nama: string }) | null; fuTarget: number;
  minat: LaporanFU['minat'];
  bahan: Bahan[];           // bahan aktif milik / PIC orang ini
  cairBulan: Bahan[];       // bahan yang sudah ditandai cair bulan ini
  fuKons?: DataFuKons | null; // khusus PIC tertentu (Naufal): konsumen di-plan pagi & hasil FU-nya
};
// Pecah teks jadi beberapa baris sesuai lebar
function bungkus(g: G, s: string, maks: number, size: number, weight = 400, maksBaris = 3): string[] {
  font(g, size, weight);
  const kata = String(s || '').replace(/\s+/g, ' ').trim().split(' ');
  const out: string[] = [];
  let cur = '';
  for (const w of kata) {
    const coba = cur ? `${cur} ${w}` : w;
    if (g.measureText(coba).width <= maks) cur = coba;
    else { if (cur) out.push(cur); cur = w; }
  }
  if (cur) out.push(cur);
  if (out.length > maksBaris) { out.length = maksBaris; out[maksBaris - 1] = out[maksBaris - 1].replace(/.{0,2}$/, '') + '…'; }
  return out;
}
const STATUS_PLAN = { selesai: { warna: C.good, lembut: '#E3F5EA', teks: 'Selesai' }, rencana: { warna: '#9A958D', lembut: C.track, teks: 'Belum' }, batal: { warna: C.bad, lembut: '#FDECEC', teks: 'Batal' } };
const JENIS_PLAN: Record<string, string> = { visit: 'Visit', maintain: 'Maintain MA', rekrut: 'Rekrut MA', regist: 'Regist MA', survey: 'Survey', map: 'Map pencairan', lainnya: 'Lainnya' };
function judulKartu(g: G, y: number, judul: string, kanan = '') {
  tulis(g, judul, P + 40, y + 58, { size: 26, weight: 700, color: C.muted, spasi: 2 });
  if (kanan) tulis(g, kanan, W - P - 40, y + 58, { size: 24, weight: 700, color: C.ink, align: 'right' });
}

// Digambar ke kanvas tinggi lalu dipotong: tinggi akhir dikembalikan
export function gambarSore(g: G, c: Ctx, d: DataSore, logo: HTMLImageElement | null): number {
  const lebar = W - P * 2, isi = lebar - 80;
  g.fillStyle = C.bg; g.fillRect(0, 0, W, g.canvas.height);
  const inf = info(c);
  const brand = d.o ? brandOf(d.o) : '';
  kepala(g, logo, 'REPORT SORE', pendek(d.nama) + (d.peran ? ` · ${d.peran}` : ''),
    `${tglHari(d.tgl)}${brand ? ` · ${brand === 'motorku' ? 'Motorku' : 'Mobilku'}` : ''} · ${inf.sub}`, inf.tingkat);
  let y = 250;

  /* Achievement */
  {
    const o = d.o;
    const h = 320 + (o?.visit || o?.maintain ? 120 : 0);
    kotak(g, P, y, lebar, h, 32, C.card, true);
    judulKartu(g, y, 'ACHIEVEMENT BULAN INI', o?.sukarela?.unit ? `+${o.sukarela.unit} motor sukarela` : '');
    const kol = (isi - 40) / 2;
    ([['Amount', o?.amount, true], ['Unit', o?.unit, false]] as const).forEach(([l, s], i) => {
      const x = P + 40 + i * (kol + 40);
      tulis(g, l, x, y + 112, { size: 24, weight: 600, color: C.muted });
      tulis(g, pct(s?.ach), x, y + 186, { size: 64, weight: 700, color: tone(s?.ach) });
      batang(g, x, y + 208, kol, 14, s?.ach, tone(s?.ach), C.track);
      tulis(g, s ? (l === 'Amount' ? `${rp(s.ini)} / ${rp(s.target)}` : `${angka(s.ini)} / ${angka(s.target)} unit`) : 'Belum ada data', x, y + 262, { size: 26, weight: 600, color: C.ink, maks: kol });
    });
    if (o?.visit || o?.maintain) {
      const yy = y + 300, w4 = (isi - 30) / 4;
      g.fillStyle = C.line; g.fillRect(P + 40, yy, isi, 2);
      const st: [string, string][] = o.visit
        ? [['Visit', angka(o.visit.total)], ['Bertemu', angka(o.visit.bertemu)], ['Konsumen', angka(o.visit.konsumen)], ['OI', angka(o.oi?.total ?? null)]]
        : [['MA', angka(o.maintain!.ma)], ['Sudah maintain', angka(o.maintain!.sudah)], ['Belum', angka(o.maintain!.belum)], ['Maintain 2x+', angka(o.maintain!.x2 + o.maintain!.x3 + o.maintain!.x4)]];
      st.forEach(([l, v], i) => { const x = P + 40 + i * (w4 + 10); tulis(g, v, x, yy + 56, { size: 34, weight: 700 }); tulis(g, l, x, yy + 90, { size: 20, color: C.muted, maks: w4 }); });
    }
    y += h + 32;
  }

  /* FU konsumen yang di-plan pagi (khusus PIC tertentu) */
  if (d.fuKons) y = bagianFuKons(g, d.fuKons, y);

  /* Plan & realisasi (kalau FU konsumen tampil, visit sudah ada di sana) */
  const planSore = d.fuKons ? d.plan.filter((p) => p.jenis !== 'visit') : d.plan;
  if (!d.fuKons || planSore.length) {
    const d0 = { plan: planSore };
    const aktif = d0.plan.filter((p) => p.status !== 'batal');
    const selesai = d0.plan.filter((p) => p.status === 'selesai').length;
    const baris = d0.plan.map((p) => ({ p, hasil: bungkus(g, p.hasil || (p.status === 'rencana' ? 'Belum ada hasil' : p.status === 'batal' ? 'Dibatalkan' : ''), isi - 70, 22, 400, 3) }));
    const h = 110 + (d0.plan.length ? baris.reduce((a, b) => a + 70 + b.hasil.length * 30 + 18, 0) : 70) + 10;
    kotak(g, P, y, lebar, h, 32, C.card, true);
    judulKartu(g, y, d.fuKons ? 'PLAN LAINNYA' : 'PLAN & REALISASI', d0.plan.length ? `${selesai}/${aktif.length} selesai` : '');
    if (d0.plan.length) batang(g, P + 40, y + 78, isi, 10, aktif.length ? selesai / aktif.length : 0, C.good, C.track);
    let yy = y + 110;
    if (!d0.plan.length) tulis(g, 'Belum ada plan aktivitas hari ini.', P + 40, yy + 30, { size: 24, color: C.muted });
    for (const { p, hasil } of baris) {
      const s = STATUS_PLAN[p.status];
      g.beginPath(); g.arc(P + 56, yy + 30, 16, 0, Math.PI * 2); g.fillStyle = s.warna; g.fill();
      tulis(g, p.status === 'selesai' ? '✓' : p.status === 'batal' ? '×' : '', P + 56, yy + 38, { size: 22, weight: 700, color: '#fff', align: 'center' });
      const label = `${JENIS_PLAN[p.jenis] || p.jenis}${p.siapa ? ` · ${p.siapa}` : ''}${p.lokasi ? ` (${p.lokasi})` : ''}`;
      tulis(g, label, P + 90, yy + 40, { size: 26, weight: 700, color: p.status === 'batal' ? C.muted : C.ink, maks: isi - 200 });
      chip(g, s.teks, W - P - 40, yy + 12, { bg: s.lembut, color: s.warna, size: 18, align: 'right' });
      hasil.forEach((t, i) => tulis(g, t, P + 90, yy + 74 + i * 30, { size: 22, color: p.hasil ? C.ink : C.muted }));
      yy += 70 + hasil.length * 30 + 18;
    }
    y += h + 32;
  }

  /* Follow up prospek */
  {
    const f = d.fu;
    const minat = d.minat.map((m) => ({ m, hasil: bungkus(g, m.hasil || '', isi - 40, 22, 400, 2) }));
    const h = 250 + (minat.length ? 50 + minat.reduce((a, x) => a + 56 + x.hasil.length * 30 + 12, 0) : 0);
    kotak(g, P, y, lebar, h, 32, C.card, true);
    judulKartu(g, y, 'FOLLOW UP PROSPEK', `${f?.dihubungi || 0}/${d.fuTarget} dihubungi`);
    batang(g, P + 40, y + 78, isi, 10, (f?.dihubungi || 0) / Math.max(1, d.fuTarget), (f?.dihubungi || 0) >= d.fuTarget ? C.good : C.mid, C.track);
    const st: [string, number, string][] = [['Minat', f?.minat || 0, FU.minat], ['Jadi order', f?.order || 0, FU.order], ['Tidak minat', f?.tidak || 0, FU.tidak], ['Tidak respon', f?.norespon || 0, FU.norespon]];
    const w4 = (isi - 30) / 4;
    st.forEach(([l, v, w], i) => {
      const x = P + 40 + i * (w4 + 10);
      kotak(g, x, y + 112, w4, 108, 20, C.bg);
      tulis(g, String(v), x + 20, y + 168, { size: 40, weight: 700, color: v ? w : C.muted });
      tulis(g, l, x + 20, y + 202, { size: 20, color: C.muted, maks: w4 - 30 });
    });
    let yy = y + 250;
    if (minat.length) {
      tulis(g, 'Prospek minat / order', P + 40, yy + 30, { size: 22, weight: 700, color: C.muted });
      yy += 50;
      for (const { m, hasil } of minat) {
        tulis(g, `${m.nama}${m.tempat ? ` · ${m.tempat}` : ''}`, P + 40, yy + 34, { size: 26, weight: 700, maks: isi - 180 });
        chip(g, m.order ? 'Order' : 'Minat', W - P - 40, yy + 8, { bg: m.order ? '#E3F5EA' : FU_SOFT.minat[0], color: m.order ? FU.order : FU_SOFT.minat[1], size: 18, align: 'right' });
        hasil.forEach((t, i) => tulis(g, t, P + 40, yy + 66 + i * 30, { size: 22, color: C.ink }));
        yy += 56 + hasil.length * 30 + 12;
      }
    }
    y += h + 32;
  }

  /* Update bahan */
  {
    const hariIni = d.tgl;
    const urut = [...d.bahan].sort((a, b) => Number(tahapOf(a) !== 'proses') - Number(tahapOf(b) !== 'proses') || b.nominal - a.nominal);
    const baris = urut.map((b) => ({ b, step: bungkus(g, b.step ? `Step: ${b.step}` : 'Step belum diisi', (b.diubah || '').slice(0, 10) === hariIni ? isi - 40 : isi - 270, 22, 400, 2) }));
    const total = d.bahan.reduce((a, b) => a + (b.nominal || 0), 0);
    const cair = d.cairBulan.reduce((a, b) => a + (b.nominal || 0), 0);
    const h = 170 + (baris.length ? baris.reduce((a, x) => a + 60 + x.step.length * 30 + 16, 0) : 60);
    kotak(g, P, y, lebar, h, 32, C.card, true);
    judulKartu(g, y, 'UPDATE BAHAN', `${d.bahan.length} bahan · ${rp(total)}`);
    tulis(g, `Cair bulan ini: ${d.cairBulan.length} bahan · ${rp(cair)}`, P + 40, y + 104, { size: 24, weight: 600, color: d.cairBulan.length ? C.good : C.muted });
    const diupdate = d.bahan.filter((b) => (b.diubah || '').slice(0, 10) === hariIni).length;
    tulis(g, `${diupdate}/${d.bahan.length} diupdate hari ini`, W - P - 40, y + 104, { size: 22, weight: 600, color: diupdate >= d.bahan.length ? C.good : C.mid, align: 'right' });
    g.fillStyle = C.line; g.fillRect(P + 40, y + 128, isi, 2);
    let yy = y + 150;
    if (!baris.length) tulis(g, 'Tidak ada bahan aktif.', P + 40, yy + 30, { size: 24, color: C.muted });
    for (const { b, step } of baris) {
      const w = WARNA_TAHAP[tahapOf(b)];
      kotak(g, P + 40, yy + 8, 6, 44 + step.length * 30, 3, w.tegas);
      tulis(g, b.konsumen || '–', P + 62, yy + 36, { size: 26, weight: 700, maks: isi - 330 });
      const baru = (b.diubah || '').slice(0, 10) === hariIni;
      const xr = W - P - 40;
      tulis(g, b.nominal ? rp(b.nominal) : '–', xr, yy + 36, { size: 26, weight: 700, align: 'right' });
      font(g, 26, 700);
      chip(g, tahapOf(b) === 'proses' ? 'Diproses' : 'Survey', xr - g.measureText(b.nominal ? rp(b.nominal) : '–').width - 14, yy + 10, { bg: w.lembut, color: w.teks, size: 16, align: 'right' });
      step.forEach((t, i) => tulis(g, t, P + 62, yy + 70 + i * 30, { size: 22, color: baru ? C.ink : C.muted }));
      if (!baru) tulis(g, 'belum diupdate hari ini', xr, yy + 70, { size: 18, color: C.bad, align: 'right' });
      yy += 60 + step.length * 30 + 16;
    }
    y += h + 32;
  }
  kaki(g, y - 20, inf.dibuat);
  return y + KAKI - 10;
}

/* ---------- Follow up konsumen yang di-plan pagi (per PIC) ---------- */
export type BarisFuKons = { p: PlanItem; prioritas: number | null; visit: VisitRow | null; foto?: HTMLImageElement | null };
export type DataFuKons = { tgl: string; nama: string; peran: 'CMO' | 'MAO' | null; baris: BarisFuKons[] };
const MINAT = /minat|tertarik|order|survey|ajuk|pengajuan|top ?up|ro\b|cair|setuju|deal/i;
const TIDAK_MINAT = /tidak (minat|tertarik|butuh)|belum (minat|butuh)|menolak|tolak/i;
const bertemuDari = (b: BarisFuKons) => {
  const t = `${b.p.hasil} ${b.visit?.st || ''} ${b.visit?.bd || ''}`;
  if (/tidak bertemu|tdk bertemu|tidak ada di ?tempat|rumah kosong/i.test(t)) return false;
  return /bertemu/i.test(t) || !!b.visit?.bd;
};
export function kategoriFu(b: BarisFuKons): 'belum' | 'batal' | 'minat' | 'tidak' | 'bertemu' | 'tidakBertemu' {
  if (b.p.status === 'batal') return 'batal';
  if (b.p.status !== 'selesai' && !b.visit) return 'belum';
  const t = `${b.p.hasil} ${b.visit?.h || ''} ${b.visit?.kt || ''}`;
  if (TIDAK_MINAT.test(t)) return 'tidak';
  if (MINAT.test(t)) return 'minat';
  return bertemuDari(b) ? 'bertemu' : 'tidakBertemu';
}
const KAT_FU = {
  minat: { teks: 'Minat', warna: FU.order, lembut: '#E3F5EA' },
  bertemu: { teks: 'Bertemu', warna: '#1B2F5B', lembut: '#E9EEF8' },
  tidak: { teks: 'Tidak minat', warna: FU.tidak, lembut: '#FDECEC' },
  tidakBertemu: { teks: 'Tidak bertemu', warna: '#8A4700', lembut: '#FFF4E0' },
  belum: { teks: 'Belum FU', warna: '#6E6A64', lembut: C.track },
  batal: { teks: 'Batal', warna: C.bad, lembut: '#FDECEC' },
} as const;

// Bagian report sore: ringkasan & daftar konsumen di plan pagi beserta hasil FU-nya; mengembalikan y berikutnya
function bagianFuKons(g: G, d: DataFuKons, y: number): number {
  const lebar = W - P * 2, isi = lebar - 80;
  const kat = d.baris.map(kategoriFu);
  const n = (k: string) => kat.filter((x) => x === k).length;
  const sudah = kat.filter((x) => x !== 'belum' && x !== 'batal').length;
  const aktif = d.baris.length - n('batal');

  // Ringkasan
  kotak(g, P, y, lebar, 330, 32, C.card, true);
  tulis(g, 'FU KONSUMEN PLAN PAGI', P + 40, y + 58, { size: 26, weight: 700, color: C.muted, spasi: 2 });
  tulis(g, `${sudah}/${aktif} sudah di-follow up`, W - P - 40, y + 58, { size: 24, weight: 700, align: 'right' });
  batang(g, P + 40, y + 80, isi, 12, aktif ? sudah / aktif : 0, sudah >= aktif && aktif ? C.good : C.mid, C.track);
  const kotakKat: (keyof typeof KAT_FU)[] = ['minat', 'bertemu', 'tidakBertemu', 'tidak', 'belum', 'batal'];
  const w3 = (isi - 20) / 3;
  kotakKat.forEach((k, i) => {
    const x = P + 40 + (i % 3) * (w3 + 10), yy = y + 116 + Math.floor(i / 3) * 102;
    kotak(g, x, yy, w3, 92, 18, KAT_FU[k].lembut);
    tulis(g, String(n(k)), x + 18, yy + 50, { size: 38, weight: 700, color: n(k) ? KAT_FU[k].warna : C.muted });
    tulis(g, KAT_FU[k].teks, x + 18, yy + 80, { size: 20, color: C.muted, maks: w3 - 30 });
  });
  y += 330 + 32;

  // Daftar konsumen
  const baris = d.baris.map((b, i) => {
    const hasil = bungkus(g, b.p.hasil || (b.p.status === 'batal' ? 'Dibatalkan' : 'Belum ada hasil'), isi - 40, 22, 400, 3);
    const v = b.visit;
    const pant = v ? bungkus(g, `Pantauan: ${[v.st, v.bd && `bertemu ${v.bd}`, v.h, v.kt].filter(Boolean).join(' · ')}`, isi - 40, 20, 400, 2) : [];
    // Foto bukti FU (tidak bertemu): ditampilkan kecil; kalau wajib tapi belum ada, diberi tanda merah
    const img = b.foto && b.foto.naturalWidth ? b.foto : null;
    const k2 = img ? Math.min(360 / img.naturalWidth, 240 / img.naturalHeight) : 0;
    const foto = img ? { img, w: Math.round(img.naturalWidth * k2), h: Math.round(img.naturalHeight * k2) } : null;
    const kurang = !foto && wajibBuktiFu(b.p);
    const ekstra = (foto ? foto.h + 50 : 0) + (kurang ? 30 : 0);
    return { b, k: kat[i], hasil, pant, foto, kurang, ekstra };
  });
  const h = 100 + (baris.length ? baris.reduce((a, x) => a + 64 + x.hasil.length * 30 + x.pant.length * 28 + x.ekstra + 22, 0) : 70);
  kotak(g, P, y, lebar, h, 32, C.card, true);
  tulis(g, 'KONSUMEN DI PLAN', P + 40, y + 58, { size: 26, weight: 700, color: C.muted, spasi: 2 });
  tulis(g, `${d.baris.length} konsumen`, W - P - 40, y + 58, { size: 24, weight: 700, align: 'right' });
  let yy = y + 92;
  if (!baris.length) tulis(g, 'Tidak ada konsumen di plan hari ini.', P + 40, yy + 30, { size: 24, color: C.muted });
  baris.forEach(({ b, k, hasil, pant, foto, kurang, ekstra }, i) => {
    const s = KAT_FU[k];
    if (i) { g.fillStyle = C.line; g.fillRect(P + 40, yy, isi, 2); }
    kotak(g, P + 40, yy + 16, 6, 44 + hasil.length * 30 + pant.length * 28 + ekstra, 3, s.warna);
    const pr = b.prioritas ? `P${b.prioritas} · ` : '';
    tulis(g, `${i + 1}. ${b.p.siapa || '–'}`, P + 62, yy + 46, { size: 26, weight: 700, maks: isi - 260 });
    chip(g, s.teks, W - P - 40, yy + 18, { bg: s.lembut, color: s.warna, size: 18, align: 'right' });
    const sub = `${pr}${JENIS_PLAN[b.p.jenis] || b.p.jenis}${b.p.lokasi ? ` · ${b.p.lokasi}` : ''}`;
    tulis(g, sub, P + 62, yy + 76, { size: 20, color: C.muted, maks: isi - 40 });
    let ty = yy + 76;
    hasil.forEach((t) => { ty += 30; tulis(g, t, P + 62, ty, { size: 22, color: b.p.hasil ? C.ink : C.muted }); });
    pant.forEach((t) => { ty += 28; tulis(g, t, P + 62, ty, { size: 20, color: '#1B2F5B' }); });
    if (foto) {
      tulis(g, 'Bukti follow up', P + 62, ty + 34, { size: 20, weight: 700, color: C.muted });
      g.save();
      g.beginPath(); g.roundRect(P + 62, ty + 48, foto.w, foto.h, 14); g.clip();
      g.drawImage(foto.img, P + 62, ty + 48, foto.w, foto.h);
      g.restore();
      ty += foto.h + 50;
    }
    if (kurang) { ty += 30; tulis(g, 'Belum ada foto bukti follow up', P + 62, ty, { size: 20, weight: 700, color: C.bad }); }
    yy += 64 + hasil.length * 30 + pant.length * 28 + ekstra + 22;
  });
  return y + h + 32;
}

/* ---------- Report maintain MA (target per MA) ---------- */
export type DataMaintainMa = { brand: BrandId; ket: string; per: string; hasil: HasilTarget; sisaHari: number; perHari: number };
const MM = { head: 76, kol: 46, baris: 62, jarak: 28 };
export function tinggiMaintainMa(d: DataMaintainMa) {
  const grup = d.hasil.grup.length + (d.hasil.belum.length ? 1 : 0);
  const baris = d.hasil.baris.length;
  return 500 + grup * (MM.head + MM.kol + 14 + MM.jarak) + baris * MM.baris + 30 + KAKI;
}
export function gambarMaintainMa(g: G, d: DataMaintainMa) {
  const H = tinggiMaintainMa(d), navy = '#10294A';
  g.fillStyle = '#F3F4F8'; g.fillRect(0, 0, W, H);
  g.fillStyle = navy; g.fillRect(0, 0, W, 250);
  tulis(g, 'REPORT MAINTAIN MA', P, 96, { size: 56, weight: 700, color: '#fff', spasi: 1 });
  tulis(g, `${LABEL[d.brand]}  •  ${d.ket}`, P, 152, { size: 32, color: 'rgba(255,255,255,0.82)', maks: W - P * 2 });
  tulis(g, `Per ${tglPanjang(d.per)}`, P, 204, { size: 28, color: 'rgba(255,255,255,0.7)' });

  // Ringkasan
  let y = 280;
  const gap = 24, bw = (W - P * 2 - gap * 2) / 3;
  ([['MA wajib', String(d.hasil.wajib), navy], ['Sudah capai', String(d.hasil.capai), C.good], ['Kurang maintain', `${d.hasil.kurang}x`, C.bad]] as const)
    .forEach(([l, v, w], i) => {
      const x = P + i * (bw + gap);
      kotak(g, x, y, bw, 120, 22, C.card, true);
      tulis(g, l, x + 26, y + 44, { size: 25, color: C.muted });
      tulis(g, v, x + 26, y + 98, { size: 46, weight: 700, color: w });
    });
  y += 120 + 52;
  tulis(g, d.sisaHari > 0 ? `Sisa ${d.sisaHari} hari kerja · perlu ±${d.perHari} maintain per hari` : 'Hari kerja bulan ini sudah habis', P, y, { size: 26, color: C.muted });
  y += 48;

  const xNilai = W - P - 150, xStatus = W - P - 104;
  const bagian = (judul: string, bg: string, fg: string, list: BarisMa[], putih: boolean) => {
    const h = MM.head + MM.kol + list.length * MM.baris + 14;
    kotak(g, P, y, W - P * 2, h, 24, C.card, true);
    kotak(g, P, y, W - P * 2, MM.head, 24, bg);
    g.fillStyle = bg; g.fillRect(P, y + MM.head - 24, W - P * 2, 24);
    tulis(g, judul, P + 30, y + 50, { size: 32, weight: 700, color: fg, maks: W - P * 2 - 60 });
    let yy = y + MM.head + 34;
    tulis(g, 'Maintain', xNilai, yy, { size: 22, color: C.muted, align: 'right' });
    tulis(g, 'Status', xStatus, yy, { size: 22, color: C.muted });
    yy += 12;
    list.forEach((b, i) => {
      const yb = yy + i * MM.baris;
      if (i) { g.fillStyle = C.line; g.fillRect(P + 30, yb, W - P * 2 - 60, 2); }
      tulis(g, `${i + 1}. ${b.m.n.toUpperCase()}`, P + 30, yb + 42, { size: 29, maks: xNilai - P - 150 });
      if (putih || b.target === null) {
        tulis(g, `${b.f}x`, xNilai, yb + 42, { size: 29, weight: 700, align: 'right' });
        tulis(g, '—', xStatus + 8, yb + 42, { size: 29, color: C.muted });
      } else {
        tulis(g, `${b.f}/${b.target}`, xNilai, yb + 42, { size: 29, weight: 700, align: 'right' });
        if (b.capai) tulis(g, '✓ OK', xStatus, yb + 42, { size: 29, weight: 700, color: C.good });
        else tulis(g, `-${b.kurang}`, xStatus + 6, yb + 42, { size: 29, weight: 700, color: C.bad });
      }
    });
    y += h + MM.jarak;
  };
  for (const gr of d.hasil.grup) bagian(`${gr.level.label}  —  ${gr.level.wajib}`, gr.level.bg, gr.level.fg, gr.baris, gr.level.target === 0);
  if (d.hasil.belum.length) bagian('BELUM DITARGET', '#D4D4D8', '#1A1A1A', d.hasil.belum, true);

  tulis(g, 'Angka = total maintain saat ini / target wajib. "-" = kekurangan maintain.', P, y + 18, { size: 22, color: C.muted, maks: W - P * 2 });
  kaki(g, y + 30, new Date().toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }));
}
