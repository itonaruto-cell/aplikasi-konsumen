'use client';
import { CABANG, CABANG_JUDUL } from '../../lib/cabang';
import { useEffect, useMemo, useRef, useState, type ReactNode, type TouchEvent } from 'react';
import type { Blok, KonsumenFull, Orang, Pengumuman, Performa, Sales } from '../../lib/performa-types';
import { brandOf, cekData, hariKerjaSisa, isNum, namaBulan, pace, type CekData, type Ctx } from '../../lib/performa-calc';
import { brandBaris, labelLalu, rincianMotor, rpLalu } from '../../lib/sales-brand';
import { posisiKosong } from '../../lib/kesehatan-data';
import { angka, nama, rp, type Push } from './ui';
import {
  Avatar, BRAND, BrandArt, BrandChip, BrandIcon, CountPct, Ico, Kosong, Line, shortName, type BrandId,
} from './parts';
import { PengumumanList } from './Pengumuman';
import { detailSoaMa, orderInBrand, salesSoa } from '../../lib/blok-soa';
import { AMBANG_INJECT, progresVisit } from '../../lib/visit-progres';
import { NotifPrompt } from './Notif';

/* ---------- Tabel dari sheet pantauan ---------- */
const findBlok = (data: Performa, s: string, t: string): Blok | undefined =>
  (data.blok || []).find((b) => b.s === s && b.t.toLowerCase() === t.toLowerCase());
const num = (v: unknown) => (typeof v === 'number' && isFinite(v) ? v : null);
const label = (v: unknown) => String(v ?? '').trim();
const isTotal = (v: unknown) => /^(grand\s*)?total$/i.test(label(v));
const tc = (s: string) => s.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase()).replace(/\bWom\b/, 'WOM').replace(/\bSoa\b/, 'SOA').replace(/\bMa\b/, 'MA');
const pctTone = (a: number | null | undefined) =>
  !isNum(a) ? 'bg-neutral-300 dark:bg-neutral-700' : a >= 1 ? 'bg-[#1FA463]' : a >= 0.5 ? 'bg-[#E0A800]' : 'bg-[#E5484D]';
const pct = (a: number | null | undefined) => (isNum(a) ? `${Math.round(a * 100)}%` : '–');
const signed = (v: number | null | undefined, money = false) => {
  if (!isNum(v)) return '–';
  const s = v > 0 ? '+' : v < 0 ? '−' : '';
  return s + (money ? rp(Math.abs(v)).replace('Rp ', '') : angka(Math.abs(v)));
};
const bulanLalu = (s: { lalu?: number | null; ini?: number | null; diffLalu?: number | null } | null | undefined): number | null =>
  !s ? null : isNum(s.lalu) ? s.lalu : isNum(s.ini) && isNum(s.diffLalu) ? s.ini - s.diffLalu : null;
const DiffTxt = ({ v, money = false }: { v: number | null | undefined; money?: boolean }) => (
  <span className={isNum(v) && v < 0 ? 'text-red-700 dark:text-red-400' : 'text-green-700 dark:text-green-400'}>{signed(v, money)}</span>
);

function Sec({ title, right, children }: { title: string; right?: ReactNode; children: ReactNode }) {
  return (
    <section className="pt-6">
      <div className="flex items-baseline justify-between gap-3 px-4 pb-2.5">
        <h2 className="text-[17px] font-bold tracking-tight">{title}</h2>
        {right && <span className="text-[13px] text-neutral-500">{right}</span>}
      </div>
      {children}
    </section>
  );
}

function Stack({ parts, h = 'h-2.5' }: { parts: [number, string][]; h?: string }) {
  const tot = parts.reduce((s, p) => s + p[0], 0);
  return (
    <div className={`${h} flex gap-0.5 overflow-hidden rounded-full bg-neutral-200/80 dark:bg-neutral-800`}>
      {tot > 0 && parts.filter((p) => p[0] > 0).map(([v, c], i) => <span key={i} className={c} style={{ width: `${(100 * v) / tot}%` }} />)}
    </div>
  );
}
function Legend({ items }: { items: [string, string][] }) {
  return (
    <div className="flex flex-wrap gap-3 px-4 pb-2 text-xs text-neutral-500">
      {items.map(([l, c]) => <span key={l} className="flex items-center gap-1.5"><span className={`h-2.5 w-2.5 rounded-[3px] ${c}`} />{l}</span>)}
    </div>
  );
}
const C_GO = 'bg-[#1FA463]', C_PEN = 'bg-[#F2A33A]', C_REJ = 'bg-[#E5484D]', C_CAN = 'bg-neutral-400', C_BAN = 'bg-[#6C8CD5]';

/* ---------- Kartu utama ---------- */
function Hero({ title, amount, unit, today, b, lama, lbl, onCair }: { title: string; amount: Sales | null; unit: Sales | null; today: string; b?: BrandId; lama?: string; lbl: { sama: string; penuh: string }; onCair?: () => void }) {
  // lama = nama bulan data kalau yang tampil masih data bulan lalu: sisa hari & kejar per hari tidak berlaku
  const pa = lama ? null : pace(amount?.ini, amount?.target, today), pu = lama ? null : pace(unit?.ini, unit?.target, today);
  const hari = hariKerjaSisa(today);
  return (
    <section onClick={onCair} role={onCair ? 'button' : undefined} aria-label={onCair ? `${title}: lihat konsumen cair bulan ini` : undefined}
      className={`relative mx-4 mt-3 overflow-hidden rounded-[22px] p-[18px] text-white ${onCair ? 'cursor-pointer active:opacity-95' : ''} ${b ? BRAND[b].grad : 'bg-neutral-900 dark:ring-1 dark:ring-neutral-800'}`}>
      {b && <span className="pointer-events-none absolute -right-8 top-2 text-white/15"><BrandArt b={b} className="h-24 w-48" /></span>}
      <div className="relative flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-[13px] font-bold tracking-wide text-white/80">{b && <BrandIcon b={b} />}{title}</span>
        {lama ? (
          <span className="whitespace-nowrap rounded-full bg-[#FF8A8A] px-2.5 py-1 text-xs font-bold text-[#3A0000]">Data {lama}</span>
        ) : (
          <span className="whitespace-nowrap rounded-full bg-[#F5C451] px-2.5 py-1 text-xs font-bold text-[#3A2A00]">{hari > 1 ? `Sisa ${hari} hari kerja` : hari === 1 ? 'Hari kerja terakhir' : 'Bulan selesai'}</span>
        )}
      </div>
      <div className="relative mt-3 grid grid-cols-2 gap-4">
        {([['Amount', amount, true], ['Unit', unit, false]] as const).map(([l, s, money]) => (
          <div key={l} className="flex min-w-0 flex-col gap-1.5">
            <span className="text-[13px] text-white/70">{l}</span>
            <span className="text-[34px] font-bold leading-none tracking-tight"><CountPct v={s?.ach} /></span>
            <Line v={s?.ach} color={isNum(s?.ach) && (s!.ach as number) >= 0.5 ? 'bg-[#F5C451]' : 'bg-[#FF8A8A]'} track="bg-white/20" />
            <span className="truncate text-xs text-white/70">{s ? (money ? `${rp(s.ini)} / ${rp(s.target).replace('Rp ', '')}` : `${angka(s.ini)} / ${angka(s.target)} unit`) : '–'}</span>
            {/* Bulan lalu: sekadar informasi, jadi dibuat redup */}
            {s && isNum(bulanLalu(s)) && bulanLalu(s) !== s.laluPenuh && (
              <span className="truncate text-xs text-white/55">
                {isNum(s.laluPenuh) ? `${lbl.sama}:` : 'Bln lalu'} {money ? rpLalu(bulanLalu(s)!) : `${angka(bulanLalu(s))} unit`}
                {isNum(s.diffLalu) && s.diffLalu !== 0 && (
                  <span className={`ml-1 ${s.diffLalu < 0 ? 'text-[#FFB4B4]' : 'text-[#9FE3BF]'}`} aria-label={s.diffLalu < 0 ? 'bulan ini masih di bawah bulan lalu' : 'bulan ini sudah di atas bulan lalu'}>{s.diffLalu < 0 ? '▼' : '▲'}</span>
                )}
              </span>
            )}
            {s && isNum(s.laluPenuh) && (
              <span className="truncate text-xs text-white/55">
                {lbl.penuh}: {money ? rpLalu(s.laluPenuh) : `${angka(s.laluPenuh)} unit`}
              </span>
            )}
          </div>
        ))}
      </div>
      {(pa || pu) && (
        <div className="relative mt-3 flex gap-3 border-t border-white/15 pt-3 text-xs">
          <span className="flex-1">{pa ? (pa.tercapai ? <b className="text-[#9FE3BF]">Amount tercapai</b> : <>Kejar <b>{rp(pa.kurang)}</b> · ±{rp(pa.perHari).replace('Rp ', '')}/hari</>) : ''}</span>
          <span className="flex-1 text-right">{pu ? (pu.tercapai ? <b className="text-[#9FE3BF]">Unit tercapai</b> : <>Kejar <b>{Math.ceil(pu.kurang)} unit</b> · ±{(Math.ceil(pu.perHari * 10) / 10).toLocaleString('id-ID')}/hari</>) : ''}</span>
        </div>
      )}
      {onCair && (
        <span className="relative mt-3 flex items-center justify-between rounded-xl bg-white/15 px-3 py-2 text-[13px] font-semibold">
          Konsumen cair bulan ini<span aria-hidden="true">›</span>
        </span>
      )}
    </section>
  );
}

/* ---------- Tab Cabang ---------- */
function PicList({ c, push, filter }: { c: Ctx; push: Push; filter: 'semua' | BrandId }) {
  const rows = c.sales.filter((o) => filter === 'semua' || brandOf(o) === filter)
    .sort((a, b) => (b.amount?.ach ?? -1) - (a.amount?.ach ?? -1));
  const MEDAL = ['bg-[#F5C451]', 'bg-[#BFC3C9]', 'bg-[#D9A37A]'];
  const lblPic = labelLalu(c.data.updated);
  if (!rows.length) return <Kosong art={filter === 'mobilku' ? 'mobil' : 'motor'} title="Belum ada data sales" />;
  return (
    <ul className="border-t border-neutral-200 dark:border-neutral-800">
      {rows.map((o, i) => {
        const b = brandOf(o);
        return (
          <li key={o.nama}>
            <button onClick={() => push({ t: 'orang', o })} className="flex w-full gap-3 border-b border-neutral-200 px-4 py-3.5 text-left active:bg-neutral-50 dark:border-neutral-800 dark:active:bg-neutral-900">
              <span className="relative h-11 shrink-0">
                <Avatar o={o} size={44} className={b ? `${BRAND[b].soft} ${BRAND[b].text}` : ''} />
                {i < 3 && <span className={`absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full border-2 border-white text-[11px] font-extrabold text-[#3A2A00] dark:border-neutral-950 ${MEDAL[i]}`}>{i + 1}</span>}
              </span>
              <span className="flex min-w-0 flex-1 flex-col gap-2">
                <span className="flex items-center gap-1.5">
                  <span className="truncate text-[15px] font-bold">{posisiKosong(o.nama) ? 'Posisi kosong' : shortName(o.nama)}</span>
                  {posisiKosong(o.nama) ? <span className="rounded-full bg-neutral-100 px-2 py-0.5 text-[11px] font-bold text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300">{String(o.nama).split(/\s+/)[0].toUpperCase()}</span> : <BrandChip b={b} />}
                </span>
                {o.sukarela && (o.sukarela.unit > 0 || o.sukarela.amount > 0) && (
                  <span className="-mt-1 flex flex-wrap items-center gap-1.5 text-xs text-neutral-500">
                    <span className="rounded-full bg-[#FFF4E0] px-2 py-0.5 font-bold text-[#8A4700] dark:bg-[#2A1E0C] dark:text-[#F7C98A]">+{angka(o.sukarela.unit)} motor sukarela</span>
                    {rp(o.sukarela.amount)} · di luar achievement Mobilku
                  </span>
                )}
                <span className="grid grid-cols-2 gap-3">
                  {([['unit', o.unit], ['amount', o.amount]] as const).map(([k, s]) => (
                    <span key={k} className="flex min-w-0 flex-col gap-1">
                      <span className="flex justify-between gap-1 text-xs text-neutral-500">
                        <span className="truncate">{s ? (k === 'unit' ? `Unit ${angka(s.ini)}/${angka(s.target)}` : rp(s.ini)) : '–'}</span>
                        <b className="text-neutral-900 dark:text-white">{pct(s?.ach)}</b>
                      </span>
                      <Line v={s?.ach} className="h-[5px]" color={pctTone(s?.ach)} />
                      {(!isNum(s?.laluPenuh) || bulanLalu(s) !== s?.laluPenuh) && (
                        <span className="truncate text-[11px] text-neutral-400 dark:text-neutral-500">
                          Bln lalu {isNum(s?.laluPenuh) ? `${lblPic.sama} ` : ''}{isNum(bulanLalu(s)) ? (k === 'amount' ? rp(bulanLalu(s)).replace('Rp ', '') : angka(bulanLalu(s))) : '–'}
                          {isNum(s?.diffLalu) && <> (<DiffTxt v={s?.diffLalu} money={k === 'amount'} />)</>}
                        </span>
                      )}
                      {isNum(s?.laluPenuh) && (
                        <span className="truncate text-[11px] text-neutral-400 dark:text-neutral-500">
                          Bln lalu {lblPic.penuh} {k === 'amount' ? rp(s.laluPenuh).replace('Rp ', '') : angka(s.laluPenuh)}
                        </span>
                      )}
                    </span>
                  ))}
                </span>
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function brandTotals(c: Ctx) {
  // Dari tabel "Sales … per brand" kalau ada; kalau tidak, dijumlah dari anggota
  const acc = findBlok(c.data, 'cabang', 'Sales account per brand'), amt = findBlok(c.data, 'cabang', 'Sales amount per brand');
  const fromBlok = (bl: Blok | undefined, key: string) => {
    const r = bl?.r.find((x) => brandBaris(x[0]) === key);
    return r ? { ini: num(r[3]), target: num(r[4]), ach: num(r[5]), diffLalu: num(r[6]), lalu: num(r[2]), laluPenuh: num(r[8]) } : null;
  };
  const sum = (b: BrandId, w: 'unit' | 'amount') => {
    const list = c.sales.filter((o) => brandOf(o) === b).map((o) => o[w]).filter(Boolean) as Sales[];
    if (!list.length) return null;
    const ini = list.reduce((s, x) => s + (x.ini || 0), 0), target = list.reduce((s, x) => s + (x.target || 0), 0);
    return { ini, target, ach: target ? ini / target : null, diffLalu: list.reduce((s, x) => s + (x.diffLalu || 0), 0) };
  };
  const get = (b: BrandId, w: 'unit' | 'amount') => (w === 'unit' ? fromBlok(acc, b) : fromBlok(amt, b)) || sum(b, w);
  return (b: BrandId) => ({ unit: get(b, 'unit'), amount: get(b, 'amount') });
}

// Achievement Mobilku & Motorku, tepat di bawah kartu cabang (ketuk untuk pindah ke tab brand)
function BrandCards({ c, goBrand }: { c: Ctx; goBrand: (b: BrandId) => void }) {
  const tot = brandTotals(c);
  return (
    <div className="mt-2.5 grid grid-cols-2 gap-2.5 px-4">
      {(['mobilku', 'motorku'] as const).map((b) => {
        const t = tot(b);
        return (
          <button key={b} onClick={() => goBrand(b)} className={`relative min-h-[150px] overflow-hidden rounded-[20px] p-3.5 text-left text-white ${BRAND[b].bg} active:opacity-90`}>
            <span className="relative flex items-center gap-1.5 text-xs font-bold text-white/80"><BrandIcon b={b} className="h-4 w-4" />{BRAND[b].label.toUpperCase()}</span>
            <span className="relative mt-1 block text-[28px] font-bold leading-tight">{pct(t.amount?.ach)}</span>
            <span className="relative block text-xs text-white/75">{t.amount ? `${rp(t.amount.ini)} / ${rp(t.amount.target).replace('Rp ', '')}` : '–'}</span>
            <span className="relative mt-1 block text-xs">Unit <b>{t.unit ? `${angka(t.unit.ini)}/${angka(t.unit.target)}` : '–'}</b> · {pct(t.unit?.ach)}</span>
            <span className="pointer-events-none absolute -bottom-2 -right-5 text-white/20"><BrandArt b={b} className="h-14 w-28" /></span>
          </button>
        );
      })}
    </div>
  );
}

function Cabang({ c, push }: { c: Ctx; push: Push }) {
  const [f, setF] = useState<'semua' | BrandId>('semua');
  const oi = c.sales.filter((o) => o.oi && isNum(o.oi.total) && (o.oi.total as number) > 0)
    .sort((a, b) => (b.oi!.successRate ?? 0) - (a.oi!.successRate ?? 0));
  const ap = c.sales.filter((o) => o.approval && (o.approval.total || 0) > 0);
  const oiTot = oi.reduce((s, o) => ({ go: s.go + (o.oi!.golive || 0), t: s.t + (o.oi!.total || 0), tg: s.tg + (o.oi!.target || 0) }), { go: 0, t: 0, tg: 0 });
  const flag = findBlok(c.data, 'cabang', 'Sales per flag approval');
  // Baris TOTAL; kalau tidak ada, dijumlah dari baris brand
  const flagTot = flag?.r.find((r) => isTotal(r[0])) || (flag?.r.length ? [null, ...[1, 2, 3, 4].map((i) => flag.r.reduce((t, r) => t + (num(r[i]) || 0), 0))] : null);
  const flagHead = (flag?.h || []).slice(1, 5).map((h) => tc(label(h)));

  return (
    <>
      <Sec title="Sales per PIC" right="urut % amount">
        <div className="px-4 pb-2.5">
          <div className="flex w-max gap-0.5 rounded-full bg-neutral-100 p-[3px] dark:bg-neutral-900">
            {([['semua', 'Semua'], ['mobilku', 'Mobilku'], ['motorku', 'Motorku']] as const).map(([k, l]) => (
              <button key={k} onClick={() => setF(k)} aria-pressed={f === k}
                className={`min-h-10 rounded-full px-3.5 text-sm ${f === k ? 'bg-white font-bold shadow-sm dark:bg-neutral-700' : 'font-semibold text-neutral-500'}`}>{l}</button>
            ))}
          </div>
        </div>
        <PicList c={c} push={push} filter={f} />
      </Sec>

      {oi.length > 0 && (
        <Sec title="Order in per CMO" right="ketuk untuk aplikasi">
          <Legend items={[['Golive', C_GO], ['Pending', C_PEN], ['Reject', C_REJ], ['Cancel', C_CAN]]} />
          <div className="border-t border-neutral-200 dark:border-neutral-800">
            {oi.map((o) => (
              <button key={o.nama} onClick={() => push({ t: 'oi', nama: o.nama })} aria-label={`${o.nama}: lihat aplikasi order in`} className="flex w-full flex-col gap-1.5 border-b border-neutral-200 px-4 py-2.5 text-left active:bg-neutral-50 dark:border-neutral-800 dark:active:bg-neutral-900">
                <span className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-sm font-bold">{shortName(o.nama)}<BrandChip b={brandOf(o)} /></span>
                  <span className="text-[13px] text-neutral-500"><b className="text-neutral-900 dark:text-white">{angka(o.oi!.golive)}</b> golive / {angka(o.oi!.total)} OI · <b className="text-neutral-900 dark:text-white">{pct(o.oi!.successRate)}</b></span>
                </span>
                <Stack parts={[[o.oi!.golive || 0, C_GO], [(o.oi!.pending || 0) + (o.oi!.poPending || 0), C_PEN], [o.oi!.reject || 0, C_REJ], [o.oi!.cancel || 0, C_CAN]]} />
              </button>
            ))}
          </div>
          <div className="mt-2.5 grid grid-cols-3 gap-2 px-4">
            {[[angka(oiTot.go), `golive / ${oiTot.t} OI`], [pct(oiTot.t ? oiTot.go / oiTot.t : null), 'success rate'], [pct(oiTot.tg ? oiTot.t / oiTot.tg : null), `OI ${oiTot.t}/${oiTot.tg} target`]].map(([v, l]) => (
              <span key={l} className="flex flex-col rounded-2xl bg-neutral-100 p-2.5 dark:bg-neutral-900"><b className="text-xl">{v}</b><span className="text-xs text-neutral-500">{l}</span></span>
            ))}
          </div>
        </Sec>
      )}

      {ap.length > 0 && (
        <Sec title="Success rate aplikasi" right="% banding">
          <Legend items={[['Approve', C_GO], ['Banding', C_BAN], ['Reject', C_REJ], ['Cancel', C_CAN]]} />
          <div className="border-t border-neutral-200 dark:border-neutral-800">
            {ap.map((o) => {
              const a = o.approval!, t = a.total || 0;
              return (
                <div key={o.nama} className="flex min-h-12 items-center gap-2.5 border-b border-neutral-200 px-4 dark:border-neutral-800">
                  <span className="w-16 shrink-0 truncate text-sm font-bold">{shortName(o.nama)}</span>
                  <span className="flex-1"><Stack parts={[[a.approve || 0, C_GO], [a.banding || 0, C_BAN], [a.reject || 0, C_REJ], [a.cancel || 0, C_CAN]]} /></span>
                  <span className="w-[74px] shrink-0 text-right text-xs text-neutral-500">{t} apl · <b className="text-neutral-900 dark:text-white">{pct(t ? (a.banding || 0) / t : null)}</b></span>
                </div>
              );
            })}
          </div>
        </Sec>
      )}

      {flag && (
        <Sec title="Flag approval" right="ketuk untuk konsumen">
          <div className="grid grid-cols-4 gap-2 px-4">
            {flagHead.map((h, i) => (
              <button key={h + i} onClick={() => push({ t: 'cair', flag: h })} aria-label={`${h}: lihat konsumen`}
                className="flex flex-col items-center rounded-2xl border border-neutral-200 px-1 py-2.5 active:bg-neutral-50 dark:border-neutral-800 dark:active:bg-neutral-900">
                <b className="text-lg">{angka(num(flagTot?.[i + 1]) ?? 0)}</b><span className="truncate text-[11px] text-neutral-500">{h || '–'}</span>
              </button>
            ))}
          </div>
        </Sec>
      )}
    </>
  );
}

/* ---------- Rincian pencairan Motorku per nama (dari tab tarikan sales) ---------- */
function RincianMotor({ c }: { c: Ctx }) {
  const list = rincianMotor(c.data);
  if (!list.length) return null;
  const suk = list.filter((x) => x.sukarela);
  return (
    <Sec title="Pencairan Motorku" right="per nama">
      <ul className="mx-4 overflow-hidden rounded-[20px] border border-neutral-200 dark:border-neutral-800">
        {list.map((x) => (
          <li key={x.nama} className="flex min-h-14 items-center gap-3 border-b border-neutral-200 px-4 py-2.5 last:border-0 dark:border-neutral-800">
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[15px] font-bold">{shortName(x.nama)}</span>
              {x.sukarela && <span className="block text-xs text-neutral-500">Sukarela tim Mobilku · tidak masuk achievement-nya</span>}
            </span>
            <span className="text-right">
              <b className="block text-[15px]">{rp(x.amount)}</b>
              <span className="text-xs text-neutral-500">{angka(x.unit)} unit</span>
            </span>
          </li>
        ))}
      </ul>
      {suk.length > 0 && (
        <p className="mx-4 mt-2 text-xs leading-snug text-neutral-500">
          {suk.map((x) => shortName(x.nama)).join(' & ')} ikut mencairkan motor. Pencairan ini dihitung untuk Motorku, tapi tidak dihitung ke achievement Mobilku mereka.
        </p>
      )}
    </Sec>
  );
}

/* ---------- Tab Mobilku / Motorku ---------- */
function BrandTab({ c, b, push, bulan, lama, extra, onInject, onTargetMa }: { c: Ctx; b: BrandId; push: Push; bulan: string; lama?: string; extra?: ReactNode; onInject?: () => void; onTargetMa?: () => void }) {
  const data = c.data, a = data.aktivitas, B = BRAND[b];
  const tot = brandTotals(c)(b);
  const mt = a?.maintain?.[b], rk = a?.rekrut?.[b];
  const hv = findBlok(data, b, 'Hasil visit');
  const mtB = findBlok(data, b, 'Maintain');
  const chA = findBlok(data, b, 'Sales account per channel'), chM = findBlok(data, b, 'Sales amount per channel');
  const ois = findBlok(data, b, 'Order in per status');
  const soaC = findBlok(data, b, 'Cek data SOA'), soaH = findBlok(data, b, 'Hitungan SOA');
  const kons: KonsumenFull[] = a?.konsumen?.[b] || [];
  const maAll = a?.ma?.[b] || [];

  // Visit P1–P3: dari tabel Status visit, atau hitung dari aktivitas; total & persen untuk pengingat inject P3
  const prog = progresVisit(data, b), pv = prog.p;
  const hasil = (hv?.r || []).filter((r) => label(r[0]) && !isTotal(r[0]) && !/belum\s*visit/i.test(label(r[0])))
    .map((r) => [tc(label(r[0])), (num(r[1]) || 0) + (num(r[2]) || 0) + (num(r[3]) || 0)] as [string, number]);
  const mtRows = (mtB?.r || []).filter((r) => /maintain\s*\dx/i.test(label(r[0])))
    .map((r) => [label(r[0]).replace(/maintain\s*/i, '').toUpperCase(), num(r[1]) || 0, num(r[2])] as [string, number, number | null]);
  const channels = (chA?.r || []).filter((r) => label(r[0]) && !isTotal(r[0])).map((r) => {
    const m = chM?.r.find((x) => label(x[0]) === label(r[0]));
    return { n: tc(label(r[0])), u: num(r[3]), tu: num(r[4]), au: num(r[5]), amt: num(m?.[3]), tm: num(m?.[4]), am: num(m?.[5]) };
  });
  const oiStat = (ois?.r || []).filter((r) => label(r[0]) && !isTotal(r[0])).map((r) => [tc(label(r[0])), num(r[2]) ?? num(r[1]) ?? 0] as [string, number]);
  const soa = (soaC?.r || []).filter((r) => label(r[0]) && !isTotal(r[0])).map((r) => {
    const h = soaH?.r.find((x) => label(x[0]) === label(r[0]));
    return [tc(label(r[0])), num(r[3]) ?? num(r[2]), num(h?.[2]) ?? num(h?.[1])] as [string, number | null, number | null];
  });
  const OI_C: Record<string, string> = { Golive: 'text-[#1FA463]', Cancel: 'text-neutral-500', Reject: 'text-[#E5484D]', Pending: 'text-[#E08A1E]' };
  // Arahan BH: order in dari tabel ORDER IN · BY BRAND, sales by SOA (ACC & AMM), detail SOA MA (ACC & AMM)
  const oiB = orderInBrand(data, b), sSoa = salesSoa(data, b), dSoa = detailSoaMa(data, b);
  const tanpa0 = (v: number | null) => (isNum(v) ? v : null);

  return (
    <div className="lg:columns-2 lg:gap-6 lg:[&>*]:break-inside-avoid">
      <Hero title={`${B.label.toUpperCase()} · ${bulan.toUpperCase()}`}
        amount={tot.amount as Sales | null} unit={tot.unit as Sales | null} today={c.today} b={b} lama={lama} lbl={labelLalu(c.data.updated)}
        onCair={data.angkaSaja ? undefined : () => push({ t: 'cair', brand: b })} />
      {extra}
      {b === 'motorku' && <RincianMotor c={c} />}

      <div className="mt-3 grid grid-cols-3 gap-2 px-4">
        <button disabled={!maAll.length} onClick={() => push({ t: 'maList', title: `MA ${B.label}`, sub: `${mt?.ma || 0} MA`, items: maAll })}
          className={`flex flex-col gap-0.5 rounded-[18px] p-3 text-left ${B.soft} ${B.text}`}>
          <span className="text-xs font-bold">Maintain</span>
          <b className="text-2xl leading-tight">{mt?.ma ? pct(mt.sudah / mt.ma) : '–'}</b>
          <span className="text-[11px] leading-tight">{mt ? `${mt.sudah}/${mt.ma} MA${mt.belum ? ` · ${mt.belum} belum` : ''}` : '–'}</span>
        </button>
        {([['Rekrut', rk?.rekrut], ['Regist', rk?.regist]] as const).map(([l, x]) => {
          const ok = x?.target && x.jumlah >= x.target;
          return (
            <div key={l} className={`flex flex-col gap-0.5 rounded-[18px] p-3 ${ok ? 'bg-green-50 text-green-800 dark:bg-green-400/15 dark:text-green-300' : 'bg-red-50 text-red-800 dark:bg-red-400/15 dark:text-red-300'}`}>
              <span className="text-xs font-bold">{l}</span>
              <b className="text-2xl leading-tight">{x ? x.jumlah : '–'}<span className="text-sm">/{x?.target ?? '–'}</span></b>
              <span className="text-[11px] leading-tight">{x?.target ? (ok ? 'Target tercapai' : `kurang ${x.target - x.jumlah}`) : '–'}</span>
            </div>
          );
        })}
      </div>

      <Sec title="Visit prioritas" right="ketuk untuk nama">
        <div className="grid grid-cols-3 gap-2 px-4">
          {pv.map((x, i) => (
            <button key={i} disabled={!kons.length} onClick={() => push({ t: 'kList', title: `Konsumen prioritas ${B.label}`, sub: 'Ketuk nama untuk detail', items: kons, mode: 'cabang', p0: (i + 1) as 1, seharusnya: { 1: pv[0].tot, 2: pv[1].tot, 3: pv[2].tot }, belumSeharusnya: { 1: pv[0].bl, 2: pv[1].bl, 3: pv[2].bl } })}
              className="flex flex-col gap-2 rounded-2xl border border-neutral-200 p-3 text-left active:bg-neutral-50 dark:border-neutral-800 dark:active:bg-neutral-900">
              <span className="flex items-baseline justify-between"><b className="text-[15px]">P{i + 1}</b><span className="text-xs text-neutral-500">{x.tot} data</span></span>
              <span className="text-2xl font-bold leading-none">{x.tot - x.bl}<span className="text-[13px] font-medium text-neutral-500">/{x.tot}</span></span>
              <span className="-mt-1 text-xs font-semibold text-neutral-500">{x.tot ? pct((x.bt + x.tb) / x.tot) : '–'} tervisit</span>
              <Stack h="h-2" parts={[[x.bt, C_GO], [x.tb, C_PEN], [x.bl, 'bg-neutral-200 dark:bg-neutral-700']]} />
              <span className="text-[11px] leading-snug text-neutral-600 dark:text-neutral-400">
                <b className="text-green-700 dark:text-green-400">{x.bt}</b> bertemu<br /><b className="text-[#8A4700] dark:text-[#F2A33A]">{x.tb}</b> tidak bertemu<br /><b className="text-red-700 dark:text-red-400">{x.bl}</b> belum visit
              </span>
            </button>
          ))}
        </div>
        {prog.tot > 0 && (
          <div className={`mx-4 mt-2.5 rounded-[18px] p-3.5 ${prog.waktunya ? 'bg-[#FFF4E0] text-[#5C3200] dark:bg-[#2A1E0C] dark:text-[#F7C98A]' : 'border border-neutral-200 dark:border-neutral-800'}`}>
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-[13px] font-bold">Total visit P1–P3</span>
              <span className="text-sm"><b className="text-lg">{pct(prog.pct)}</b> · {angka(prog.sudah)}/{angka(prog.tot)} data</span>
            </div>
            <div className="relative mt-2">
              <Stack h="h-2.5" parts={[[prog.bt, C_GO], [prog.tb, C_PEN], [prog.bl, 'bg-neutral-200 dark:bg-neutral-700']]} />
              <span aria-hidden className="absolute -top-1 h-[18px] w-0.5 rounded bg-neutral-900 dark:bg-white" style={{ left: `${AMBANG_INJECT * 100}%` }} />
            </div>
            <p className="mt-2 text-xs leading-snug">
              <b>{angka(prog.bt)}</b> bertemu · <b>{angka(prog.tb)}</b> tidak bertemu · <b>{angka(prog.bl)}</b> belum visit
            </p>
            {prog.waktunya ? (
              <div className="mt-2.5 flex items-center justify-between gap-3">
                <p className="text-[13px] font-bold leading-snug">Visit sudah {pct(prog.pct)}, waktunya inject P3.</p>
                {onInject && <button onClick={onInject} className="min-h-10 shrink-0 rounded-full bg-[#8A4700] px-4 text-sm font-bold text-white active:opacity-80 dark:bg-[#F2A33A] dark:text-black">Inject P3</button>}
              </div>
            ) : (
              <p className="mt-1 text-xs text-neutral-500">Inject P3 saat visit {pct(AMBANG_INJECT)} · kurang {angka(prog.kurang)} data lagi.</p>
            )}
          </div>
        )}
        {hasil.length > 0 && (
          <>
            <p className="flex justify-between px-4 pt-3 text-[13px] font-bold"><span>Hasil visit</span><span className="font-semibold text-neutral-500">total {angka(hasil.reduce((t, [, n]) => t + n, 0))}</span></p>
            <div className="flex flex-wrap gap-1.5 px-4 pt-2">
              {hasil.map(([l, n]) => (
                <span key={l} className={`whitespace-nowrap rounded-full px-3 py-1.5 text-[13px] font-semibold ${n ? `${B.soft} ${B.text}` : 'bg-neutral-100 text-neutral-500 dark:bg-neutral-900'}`}>{l} <b>{n}</b></span>
              ))}
            </div>
          </>
        )}
      </Sec>

      {(mtRows.length > 0 || mt) && (
        <Sec title="Maintain MA" right="frekuensi bulan ini">
          <div className="mx-4 flex flex-col gap-2.5 rounded-[18px] border border-neutral-200 p-3.5 dark:border-neutral-800">
            {mtRows.length ? mtRows.map(([l, n, p]) => (
              <div key={l} className="flex items-center gap-2.5">
                <span className="w-8 text-[13px] font-bold">{l}</span>
                <span className="flex-1"><Line v={p ?? (mt?.ma ? n / mt.ma : 0)} className="h-2" color={B.line} /></span>
                <span className="w-[78px] text-right text-[13px]"><b>{n}</b><span className="text-neutral-500">/{mt?.ma ?? '–'} · {pct(p ?? (mt?.ma ? n / mt.ma : null))}</span></span>
              </div>
            )) : <p className="text-sm text-neutral-500">{mt?.sudah}/{mt?.ma} MA sudah dimaintain bulan ini.</p>}
          </div>
          {onTargetMa && (
            <button onClick={onTargetMa} className="mx-4 mt-2 flex min-h-11 w-[calc(100%-2rem)] items-center justify-between rounded-full bg-neutral-100 px-4 text-sm font-semibold active:opacity-70 dark:bg-neutral-900">
              Target maintain per MA &amp; sisa hari kerja <span aria-hidden>›</span>
            </button>
          )}
        </Sec>
      )}

      {sSoa ? (
        <Sec title="Sales by SOA" right="ketuk untuk konsumen">
          <div className="border-t border-neutral-200 dark:border-neutral-800">
            {[...sSoa.soa, ...(sSoa.total ? [{ ...sSoa.total, n: 'Total' }] : [])].map((x) => {
              const total = x.n === 'Total';
              const isi = (
                <>
                  <span className="min-w-0 flex-1">
                    <span className={`block ${total ? 'font-bold' : 'font-semibold'}`}>{x.n}</span>
                    <span className="block text-xs text-neutral-500">
                      Bln lalu {isNum(x.unitLalu) ? `${angka(x.unitLalu)} unit` : '–'}{isNum(x.amountLalu) ? ` · ${rp(x.amountLalu)}` : ''}
                      {isNum(x.targetUnit) && x.targetUnit > 0 ? ` · target ${angka(x.targetUnit)}` : ''}
                    </span>
                  </span>
                  <span className="text-right"><b>{isNum(x.unit) ? angka(x.unit) : '–'}</b><span className="text-neutral-500"> unit</span>
                    <span className="block text-xs text-neutral-500">{isNum(x.amount) ? rp(x.amount) : '–'}</span></span>
                </>
              );
              const cls = 'flex min-h-14 w-full items-center justify-between gap-3 border-b border-neutral-200 px-4 py-2 text-left text-sm last:border-0 dark:border-neutral-800';
              return total ? <div key={x.n} className={`${cls} bg-neutral-50 dark:bg-neutral-900`}>{isi}</div> : (
                <button key={x.n} onClick={() => push({ t: 'cair', brand: b, sumber: x.n })} aria-label={`${x.n}: lihat konsumen cair`} className={`${cls} active:bg-neutral-50 dark:active:bg-neutral-900`}>{isi}</button>
              );
            })}
          </div>
          {!sSoa.terisi && <p className="mx-4 mt-2 text-xs text-neutral-500">Tabel SALES BY SOA ACC/AMM di sheet belum terisi angka.</p>}
        </Sec>
      ) : data.blokSheet ? (
        <Sec title="Sales by SOA">
          <p className="mx-4 text-[13px] text-neutral-500">Tabel SALES BY SOA ACC/AMM tidak ketemu di sheet BAHAN REVIEW MKT, jadi belum bisa ditampilkan.</p>
        </Sec>
      ) : channels.length > 0 && (
        <Sec title="Sales per channel" right="ketuk untuk konsumen">
          <div className="border-t border-neutral-200 dark:border-neutral-800">
            {channels.map((x) => (
              <button key={x.n} onClick={() => push({ t: 'cair', brand: b, sumber: x.n })} aria-label={`${x.n}: lihat konsumen cair`}
                className="flex w-full flex-col gap-1.5 border-b border-neutral-200 px-4 py-2.5 text-left active:bg-neutral-50 dark:border-neutral-800 dark:active:bg-neutral-900">
                <span className="flex justify-between gap-2 text-sm"><span className="font-semibold">{x.n}</span><span><b>{angka(x.u)}</b><span className="text-neutral-500">/{angka(x.tu)} unit</span> · <b>{pct(x.au)}</b></span></span>
                <Line v={x.au} className="h-[5px]" color={B.line} />
                <span className="flex justify-between text-xs text-neutral-500"><span>Amount {isNum(x.amt) ? rp(x.amt) : '–'}{isNum(x.am) ? ` · ${pct(x.am)} target` : ''}</span><span>konsumen ›</span></span>
              </button>
            ))}
          </div>
        </Sec>
      )}

      {oiB ? (
        <Sec title="Order in per status" right="by brand">
          <div className="grid grid-cols-4 gap-1.5 px-4">
            {([['Golive', oiB.golive], ['Pending', isNum(oiB.pending) || isNum(oiB.poPending) ? (oiB.pending || 0) + (oiB.poPending || 0) : null], ['Reject', oiB.reject], ['Cancel', oiB.cancel]] as const).map(([l, n]) => (
              <span key={l} className="flex flex-col items-center rounded-2xl bg-neutral-100 px-1 py-2.5 dark:bg-neutral-900">
                <b className={`text-xl ${OI_C[l] || ''}`}>{isNum(n) ? angka(n) : '–'}</b><span className="truncate text-xs text-neutral-500">{l}</span>
              </span>
            ))}
          </div>
          <p className="mx-4 mt-2 text-[13px] text-neutral-600 dark:text-neutral-300">
            Total OI <b>{isNum(oiB.total) ? angka(oiB.total) : '–'}</b> · success rate <b>{pct(tanpa0(oiB.sr))}</b>
            {isNum(oiB.target) ? <> · target {angka(oiB.target)} (<b>{pct(oiB.ach)}</b>)</> : null}
            {isNum(oiB.m1) ? <> · bulan lalu {angka(oiB.m1)}</> : null}
            {isNum(oiB.poPending) && oiB.poPending > 0 ? <> · termasuk PO pending {angka(oiB.poPending)}</> : null}
          </p>
        </Sec>
      ) : oiStat.length > 0 && (
        <Sec title="Order in per status" right="bulan ini">
          <div className="grid grid-cols-4 gap-1.5 px-4">
            {oiStat.slice(0, 8).map(([l, n]) => (
              <span key={l} className="flex flex-col items-center rounded-2xl bg-neutral-100 px-1 py-2.5 dark:bg-neutral-900">
                <b className={`text-xl ${OI_C[l] || ''}`}>{angka(n)}</b><span className="truncate text-xs text-neutral-500">{l}</span>
              </span>
            ))}
          </div>
        </Sec>
      )}

      {dSoa ? (
        <Sec title="Sales by SOA MA" right="unit · amount">
          <div className="border-t border-neutral-200 dark:border-neutral-800">
            {dSoa.grup.map((x) => (
              <div key={x.n} className="flex min-h-11 items-center justify-between gap-3 border-b border-neutral-200 px-4 py-1.5 text-sm dark:border-neutral-800">
                <span className="min-w-0 flex-1">{x.n}
                  {(isNum(x.unitLalu) || isNum(x.amountLalu)) && (
                    <span className="block text-xs text-neutral-500">Bln lalu {isNum(x.unitLalu) ? `${angka(x.unitLalu)} unit` : '–'}{isNum(x.amountLalu) ? ` · ${rp(x.amountLalu)}` : ''}</span>
                  )}
                </span>
                <span className="flex items-baseline gap-4"><b className="w-10 text-right">{isNum(x.unit) ? angka(x.unit) : '–'}</b><span className="w-24 text-right text-neutral-500">{isNum(x.amount) ? rp(x.amount) : '–'}</span></span>
              </div>
            ))}
            {[dSoa.total, dSoa.m1, dSoa.selisih].map((x) => (
              <div key={x.n} className="flex min-h-10 items-center justify-between gap-3 border-b border-neutral-200 px-4 text-sm last:border-0 dark:border-neutral-800">
                <span className="font-semibold">{x.n}</span>
                <span className="flex items-baseline gap-4"><b className="w-10 text-right">{isNum(x.unit) ? angka(x.unit) : '–'}</b><span className="w-24 text-right text-neutral-500">{isNum(x.amount) ? rp(x.amount) : '–'}</span></span>
              </div>
            ))}
          </div>
          {!dSoa.terisi && <p className="mx-4 mt-2 text-xs text-neutral-500">Tabel SALES BY SOA MA ACC/AMM di sheet belum terisi angka.</p>}
        </Sec>
      ) : !data.blokSheet && soa.length > 0 && (
        <Sec title="Data SOA" right="cek data · hitungan">
          <div className="border-t border-neutral-200 dark:border-neutral-800">
            {soa.map(([l, a1, a2]) => (
              <div key={l} className="flex min-h-11 items-center justify-between border-b border-neutral-200 px-4 text-sm dark:border-neutral-800">
                <span>{l}</span><span className="flex gap-5"><b className="w-9 text-right">{angka(a1)}</b><span className="w-9 text-right text-neutral-500">{angka(a2)}</span></span>
              </div>
            ))}
          </div>
        </Sec>
      )}

      {!data.blok && (
        <Kosong art={b === 'mobilku' ? 'mobil' : 'motor'} title="Tabel lengkap belum dikirim"
          text="Channel, order in, dan SOA muncul setelah Apps Script terbaru (Code.gs) terpasang dan mengirim data." />
      )}
    </div>
  );
}

/* ---------- Sapaan pembuka: tampil sekali tiap aplikasi dibuka, hilang sendiri ---------- */
let sapaSudah = false;
function Sapa({ teks }: { teks: ReactNode }) {
  const [tahap, setTahap] = useState<'tampil' | 'pergi' | 'hilang'>(() => (sapaSudah ? 'hilang' : 'tampil'));
  useEffect(() => {
    if (tahap !== 'tampil') return;
    sapaSudah = true;
    const t1 = setTimeout(() => setTahap('pergi'), 4500);
    return () => clearTimeout(t1);
  }, [tahap]);
  useEffect(() => {
    if (tahap !== 'pergi') return;
    const t2 = setTimeout(() => setTahap('hilang'), 450);
    return () => clearTimeout(t2);
  }, [tahap]);
  if (tahap === 'hilang') return null;
  return (
    <div className={`grid transition-all duration-[450ms] ease-out motion-reduce:transition-none ${tahap === 'pergi' ? 'grid-rows-[0fr] opacity-0' : 'grid-rows-[1fr] opacity-100'}`}>
      <div className="overflow-hidden">
        <button onClick={() => setTahap('pergi')} aria-label="Tutup sapaan"
          className="mx-4 mt-3 flex w-[calc(100%-32px)] items-center gap-3 rounded-2xl bg-[#FFF8E8] px-3.5 py-3 text-left text-[#4A3A12] dark:bg-[#1E1A10] dark:text-[#F7DFA6]">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F5C451] text-[#6B4A00]">
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4" /><path d="M12 2v2m0 16v2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M2 12h2m16 0h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></svg>
          </span>
          <span className="text-sm leading-snug">{teks}</span>
        </button>
      </div>
    </div>
  );
}

/* ---------- Halaman Pantau ---------- */
type Tab = 'cabang' | BrandId;
const TABS: Tab[] = ['cabang', 'mobilku', 'motorku'];

export default function Pantau({ c, me, akun, push, pengumuman, isOwner, onPengumuman, buatPengumuman, openWrapped, plan, kejar, onInject, onTargetMa }: {
  c: Ctx; me: Orang | null; akun: { name?: string }; push: Push;
  pengumuman: Pengumuman[]; isOwner: boolean; onPengumuman: () => void; buatPengumuman: () => void; openWrapped: () => void;
  plan?: ReactNode; kejar?: (cek: CekData) => ReactNode; onInject?: () => void; onTargetMa?: () => void;
}) {
  const [tab, setTab] = useState<Tab>('cabang');
  const [dir, setDir] = useState<'kanan' | 'kiri'>('kanan');
  const start = useRef<{ x: number; y: number } | null>(null);
  const go = (t: Tab) => { setDir(TABS.indexOf(t) >= TABS.indexOf(tab) ? 'kanan' : 'kiri'); setTab(t); };
  const onTS = (e: TouchEvent) => { start.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }; };
  const onTE = (e: TouchEvent) => {
    const s = start.current; start.current = null;
    if (!s) return;
    const dx = e.changedTouches[0].clientX - s.x, dy = e.changedTouches[0].clientY - s.y;
    if (Math.abs(dx) < 70 || Math.abs(dy) > 45) return;
    const i = TABS.indexOf(tab) + (dx < 0 ? 1 : -1);
    if (i >= 0 && i < TABS.length) go(TABS[i]);
  };

  const data = c.data;
  const cek = cekData(data);
  const [caraBuka, setCaraBuka] = useState(false);
  // Judul bulan mengikuti data yang tampil; kalau masih data bulan lalu, ditandai di kartu utama
  const bulan = cek.bedaBulan && cek.bulanData ? namaBulan(cek.bulanData) : namaBulan(c.today);
  const lama = cek.bedaBulan && cek.bulanData ? namaBulan(cek.bulanData) : undefined;
  const jam = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Jakarta', hour: '2-digit', hour12: false }).format(new Date()));
  const salam = jam < 11 ? 'Pagi' : jam < 15 ? 'Siang' : jam < 18 ? 'Sore' : 'Malam';
  const panggil = me ? shortName(me.nama) : (akun.name || '').split(' ')[0];
  const sapa = useMemo(() => {
    const u = me?.unit, am = me?.amount;
    if (me && u && isNum(u.ini) && isNum(u.target) && u.ini < u.target) {
      const k = Math.ceil(u.target - u.ini);
      return k === 1 ? 'Tinggal 1 unit lagi buat badge Unit tembus. Gas!' : `Kurang ${k} unit lagi bulan ini. Satu-satu, pasti bisa!`;
    }
    if (me && am && isNum(am.ach) && am.ach >= 1) return 'Target tembus! Pertahankan sampai akhir bulan.';
    const t = data.cabangTotal?.unit;
    if (t && isNum(t.ini) && isNum(t.target)) return `Cabang kurang ${Math.max(0, Math.ceil(t.target - t.ini))} unit, ${hariKerjaSisa(c.today)} hari kerja lagi.`;
    return 'Semangat hari ini!';
  }, [me, data, c.today]);
  const tgl = Number(c.today.slice(8, 10));
  const showWrapped = tgl >= 20;

  return (
    <div className="pb-6" onTouchStart={onTS} onTouchEnd={onTE}>
      <div role="tablist" className="sticky top-[calc(env(safe-area-inset-top)+58px)] z-20 grid grid-cols-3 border-b border-neutral-200 bg-white/95 backdrop-blur dark:border-neutral-800 dark:bg-neutral-950/95">
        {TABS.map((t) => {
          const on = t === tab;
          const col = t === 'cabang' ? '' : BRAND[t].text;
          return (
            <button key={t} role="tab" aria-selected={on} onClick={() => go(t)}
              className={`flex min-h-12 items-center justify-center gap-1.5 text-[15px] transition ${on ? `font-bold ${col || 'text-neutral-900 dark:text-white'} shadow-[inset_0_-2.5px_0_currentColor]` : 'font-semibold text-neutral-500'}`}>
              {t !== 'cabang' && <BrandIcon b={t} />}{t === 'cabang' ? 'Cabang' : BRAND[t].label}
            </button>
          );
        })}
      </div>

      {cek.tingkat === 'telat' && (
        <div role="status" className="flex items-start gap-2 bg-[#FFF4E0] px-4 py-2.5 text-[13px] leading-snug text-[#5C2F00] dark:bg-[#2A1E0C] dark:text-[#F7C98A]">
          <Ico n="refresh" className="mt-px h-4 w-4 shrink-0" sw={2} />{cek.teks}
        </div>
      )}
      {cek.tingkat === 'gawat' && (
        <div role="alert" className="bg-[#FDECEC] px-4 py-3 text-[#7A1010] dark:bg-[#3A1212] dark:text-[#FFB4B4]">
          <p className="flex items-start gap-2 text-sm font-semibold leading-snug">
            <svg viewBox="0 0 24 24" className="mt-px h-[18px] w-[18px] shrink-0" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3 2 20h20z" /><path d="M12 10v4m0 3v.01" /></svg>
            <span>{cek.teks}</span>
          </p>
          {isOwner ? (
            <>
              <button onClick={() => setCaraBuka((v) => !v)} aria-expanded={caraBuka}
                className="mt-1 min-h-10 pl-[26px] text-[13px] font-bold underline">{caraBuka ? 'Tutup cara memperbaiki' : 'Cara memperbaiki'}</button>
              {caraBuka && (
                <ol className="list-decimal space-y-1 pb-1 pl-[44px] pr-1 text-[13px] leading-snug">
                  {cek.sebab === 'bulan' ? (<>
                    <li>Pastikan file <b>PANTAUAN CABANG {CABANG} {namaBulan(c.today).toUpperCase()} {c.today.slice(0, 4)} (APP)</b> sudah ada dan bisa dibuka akun Google yang menjalankan Apps Script.</li>
                    <li>Buka Apps Script pantauan, jalankan <b>cekFileBulanIni</b>, lalu lihat Log: nama file yang dipakai harus file bulan ini.</li>
                    <li>Kalau fungsi cekFileBulanIni tidak ada, Code.gs masih versi lama yang tidak mencari file sendiri. Ganti dengan versi terbaru, atau ganti SPREADSHEET_ID ke ID file bulan ini.</li>
                    <li>Jalankan <b>kirimPerforma</b> sekali, lalu muat ulang aplikasi.</li>
                  </>) : (<>
                    <li>Buka Apps Script pantauan, menu <b>Pemicu</b> (ikon jam): pemicu <b>kirimPerforma</b> harus ada dan tidak error.</li>
                    <li>Kalau tidak ada, jalankan <b>pasangJadwalPerforma</b> sekali.</li>
                    <li>Jalankan <b>kirimPerforma</b> untuk mengirim sekarang, lalu muat ulang aplikasi.</li>
                  </>)}
                </ol>
              )}
            </>
          ) : (
            <p className="mt-1 pl-[26px] text-[13px] leading-snug">Owner sudah diberi tahu. Sementara itu, pakai angka ini dengan hati-hati.</p>
          )}
        </div>
      )}

      <div key={tab} className={dir === 'kanan' ? 'ck-in-right' : 'ck-in-left'}>
        {tab === 'cabang' ? (
          <>
            {/* Sapaan hanya sebentar saat aplikasi baru dibuka, lalu menghilang */}
            <Sapa teks={<><b>{salam}{panggil ? `, ${panggil}` : ''}!</b> {cek.bedaBulan ? `Angka ${namaBulan(c.today)} belum masuk ke aplikasi.` : sapa}</>} />
            {/* Achievement dulu: cabang, lalu Mobilku & Motorku */}
            <Hero title={`${nama(data.cabang).toUpperCase()} · ${bulan.toUpperCase()}`}
              amount={data.cabangTotal?.amount || null} unit={data.cabangTotal?.unit || null} today={c.today} lama={lama} lbl={labelLalu(c.data.updated)}
              onCair={data.angkaSaja ? undefined : () => push({ t: 'cair' })} />
            <BrandCards c={c} goBrand={go} />
            <PengumumanList list={pengumuman} brand="semua" isOwner={isOwner} onChanged={onPengumuman} />
            <NotifPrompt nama={me?.nama || ''} />
            {showWrapped && (
              <button onClick={openWrapped} className="relative mx-4 mt-3 flex w-[calc(100%-32px)] items-center gap-3 overflow-hidden rounded-2xl bg-gradient-to-r from-[#1B2F5B] to-[#1D6A4B] px-4 py-3.5 text-left text-white active:opacity-90">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15 text-[#F5C451]"><Ico n="trophy" className="h-5 w-5" sw={2} /></span>
                <span className="flex-1"><b className="block text-[15px]">{CABANG_JUDUL} Wrapped {new Date(c.today + 'T00:00:00Z').toLocaleDateString('id-ID', { month: 'long', timeZone: 'UTC' })}</b><span className="text-[13px] text-white/80">Rangkuman bulanmu, siap dibagikan</span></span>
                <Ico n="right" className="h-5 w-5" sw={2} />
              </button>
            )}
            <Cabang c={c} push={push} />
          </>
        ) : (
          <BrandTab c={c} b={tab} push={push} bulan={bulan} lama={lama} extra={tab === 'mobilku' ? kejar?.(cek) : undefined} onInject={onInject} onTargetMa={onTargetMa} />
        )}
      </div>
      <p className="px-4 pt-5 text-[13px] text-neutral-500">Geser kiri–kanan untuk pindah Cabang · Mobilku · Motorku. Tarik ke bawah untuk memuat ulang.</p>
    </div>
  );
}

