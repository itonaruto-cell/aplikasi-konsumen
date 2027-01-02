'use client';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useOverlay } from './overlay';
import { Ico, Kosong } from './performa/parts';

// Cari Konsumen: database konsumen (khusus owner & peran "konsumen"), gaya sama dengan halaman Performa.
// Nomor HP hanya tampil untuk owner & akun yang diberi izin (server juga menyaringnya).

type Row = Record<string, string>;
type Akun = { email: string; role: 'owner' | 'spv' | 'konsumen' | 'tim'; hp?: boolean };

/* ---------- Ikon tambahan ---------- */
const PATHS: Record<string, ReactNode> = {
  phone: <path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2" />,
  chat: <path d="M3 20l1.3-3.9A9 8 0 1 1 7.7 19L3 20" />,
  copy: (<><rect x="8" y="8" width="12" height="12" rx="2" /><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" /></>),
  star: <path d="M12 17.75l-6.17 3.24 1.18-6.87-5-4.86 6.9-1 3.09-6.26 3.09 6.26 6.9 1-5 4.86 1.18 6.87z" />,
  clock: (<><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 3" /></>),
  filter: <path d="M4 4h16v2.2a2 2 0 0 1-.6 1.4L15 12v7l-6 2v-8.5L4.5 7.6A2 2 0 0 1 4 6.2z" />,
  check: <path d="m5 12 5 5L20 7" />,
};
function I({ n, className = 'h-5 w-5', filled = false }: { n: string; className?: string; filled?: boolean }) {
  if (!PATHS[n]) return <Ico n={n} className={className} />;
  return (
    <svg viewBox="0 0 24 24" className={className} fill={filled ? 'currentColor' : 'none'} stroke="currentColor"
      strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{PATHS[n]}</svg>
  );
}

/* ---------- Alat bantu ---------- */
const pick = (r: Row, ...names: string[]): string => {
  for (const n of names) {
    const key = Object.keys(r).find((k) => k.trim().toUpperCase() === n);
    if (key && r[key]) return String(r[key]).trim();
  }
  return '';
};
const norm = (s: string) => s.toLowerCase().replace(/[\s\-.]/g, '');
const digits = (s: string) => s.replace(/\D/g, '');
const toWa = (hp: string) => {
  const d = digits(hp);
  if (d.startsWith('62')) return d;
  if (d.startsWith('0')) return '62' + d.slice(1);
  if (d.startsWith('8')) return '62' + d;
  return d;
};
// Nomor HP disamakan bentuknya (62… / 0… / 8…) supaya nomor yang sama di beberapa konsumen bisa dikenali
const kunciHp = (hp: string) => toWa(hp);
const kunciOrang = (s: string) => s.toUpperCase().replace(/[^A-Z]/g, '');
const splitPhones = (v: string) =>
  v.split(/\s*[\/,;|]\s*|\s+atau\s+|\s+dan\s+/i).map(digits).filter((d) => d.length >= 8)
    .filter((d, i, a) => a.indexOf(d) === i);
const rupiah = (v: string) => {
  const n = Number(digits(v));
  return n ? 'Rp ' + n.toLocaleString('id-ID') : v || '-';
};
const initials = (n: string) =>
  n.split(/\s+/).filter(Boolean).map((w) => w[0]).slice(0, 2).join('').toUpperCase() || '?';
const rowId = (r: Row) => pick(r, 'ORDER_NO', 'ORDER NO', 'NO KONTRAK') || pick(r, 'NAMA KONSUMEN') + pick(r, 'NOPOL');
// Kolom data saja (tanpa __ID / __KOREKSI yang hanya dikirim ke akun yang boleh merevisi)
const isiBaris = (r: Row) => Object.entries(r).filter(([k]) => !k.startsWith('__'));
// Kolom yang sudah dikoreksi owner → nilai aslinya
// Info cair (dari tab tarikan sales): tanggal cair & CMO
const cairDari = (r: Row): { tgl: string; cmo: string } | null => {
  if (!r.__CAIR) return null;
  try { return { tgl: '', cmo: '', ...JSON.parse(r.__CAIR_INFO || '{}') }; } catch { return { tgl: '', cmo: '' }; }
};
const koreksiDari = (r: Row): Record<string, string> => {
  try { return r.__KOREKSI ? JSON.parse(r.__KOREKSI) : {}; } catch { return {}; }
};
const PHONE_COL = /^(NO\.?\s*)?(HP|WA|TELP|TELEPON|TLP|PHONE|HANDPHONE|WHATSAPP)(\s*\d+)?$/i;
const DULUAN = ['NO HP', 'NO. HP', 'HP', 'KECAMATAN', 'KELURAHAN', 'MAPS'];

/* ---------- Filter ---------- */
type FKey = 'type' | 'produk' | 'kec' | 'kel';
const FILTERS: { key: FKey; label: string; cols: string[] }[] = [
  { key: 'type', label: 'Type unit', cols: ['TYPE UNIT DETAIL', 'TYPE UNIT'] },
  { key: 'produk', label: 'Produk', cols: ['PRODUK'] },
  { key: 'kec', label: 'Kecamatan', cols: ['KECAMATAN'] },
  { key: 'kel', label: 'Kelurahan', cols: ['KELURAHAN'] },
];
const EMPTY_FILTERS: Record<FKey, string[]> = { type: [], produk: [], kec: [], kel: [] };
const fval = (r: Row, k: FKey) => pick(r, ...(FILTERS.find((f) => f.key === k)?.cols ?? []));
const fkey = (v: string) => v.trim().replace(/\s+/g, ' ').toUpperCase();

const readStore = (key: string): string[] => {
  try { return JSON.parse(localStorage.getItem(key) || '[]'); } catch { return []; }
};
const writeStore = (key: string, v: string[]) => {
  try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* abaikan */ }
};

function Highlight({ text, q }: { text: string; q: string }) {
  const t = text || '';
  const i = q ? t.toLowerCase().indexOf(q.toLowerCase()) : -1;
  if (i < 0) return <>{t}</>;
  return (
    <>
      {t.slice(0, i)}
      <mark className="rounded bg-[#FFF1C7] px-0.5 text-inherit dark:bg-[#3A2F12]">{t.slice(i, i + q.length)}</mark>
      {t.slice(i + q.length)}
    </>
  );
}

// Layar lebar (tablet landscape / desktop): daftar di kiri, detail di kanan
function useLebar() {
  const [l, setL] = useState(false);
  useEffect(() => {
    const m = window.matchMedia('(min-width: 1024px)');
    const f = () => setL(m.matches);
    f(); m.addEventListener('change', f);
    return () => m.removeEventListener('change', f);
  }, []);
  return l;
}

/* ---------- Lembar bawah (bottom sheet) bergaya sama dengan Performa ---------- */
function BottomSheet({ onClose, children, z = 'z-40' }: { onClose: () => void; children: ReactNode; z?: string }) {
  useOverlay(true, onClose);
  return (
    <div className={`fixed inset-0 ${z} flex items-end justify-center bg-black/40 lg:items-center`} onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90dvh] w-full max-w-xl flex-col rounded-t-3xl bg-white pt-3 lg:max-h-[85dvh] lg:rounded-3xl text-neutral-900 dark:bg-neutral-900 dark:text-neutral-50">
        <div className="mx-auto mb-3 h-1.5 w-10 shrink-0 rounded-full bg-neutral-300 dark:bg-neutral-700" />
        {children}
      </div>
    </div>
  );
}

export default function CariKonsumen({ me, reloadKey = 0 }: { me: Akun; reloadKey?: number }) {
  const bolehHp = me.role === 'owner' || !!me.hp;
  const lebar = useLebar();
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [filters, setFilters] = useState<Record<FKey, string[]>>(EMPTY_FILTERS);
  const [openFilter, setOpenFilter] = useState<FKey | null>(null);
  const [optSearch, setOptSearch] = useState('');
  const [mode, setMode] = useState<'semua' | 'simpan' | 'cair'>('semua');
  const [selected, setSelected] = useState<Row | null>(null);
  const [saved, setSaved] = useState<string[]>([]);
  const [recent, setRecent] = useState<string[]>([]);
  const [toast, setToast] = useState('');
  const [picker, setPicker] = useState<{ kind: 'tel' | 'wa'; phones: string[] } | null>(null);
  const [ubah, setUbah] = useState<Row | null>(null);
  const [hpSamaSaja, setHpSamaSaja] = useState(false);
  // Owner: nomor HP yang tercatat di lebih dari satu konsumen (beda nama). Biasanya nomor keluarga, mediator/dealer,
  // atau salah input di database, jadi ditandai supaya bisa dicek dan dikoreksi
  const petaHp = useMemo(() => {
    const m = new Map<string, Map<string, Row>>();
    if (!bolehHp) return m;
    for (const r of rows) {
      const nama = pick(r, 'NAMA KONSUMEN', 'NAMA'), kn = kunciOrang(nama);
      if (!kn) continue;
      for (const p of splitPhones(pick(r, 'NO HP', 'NO. HP', 'HP'))) {
        const k = kunciHp(p);
        if (!m.has(k)) m.set(k, new Map());
        if (!m.get(k)!.has(kn)) m.get(k)!.set(kn, r);
      }
    }
    return m;
  }, [rows, bolehHp]);
  const hpSama = useCallback((r: Row): { hp: string; lain: Row[] }[] => {
    if (!bolehHp) return [];
    const kn = kunciOrang(pick(r, 'NAMA KONSUMEN', 'NAMA'));
    return splitPhones(pick(r, 'NO HP', 'NO. HP', 'HP'))
      .map((hp) => ({ hp, lain: [...(petaHp.get(kunciHp(hp))?.entries() || [])].filter(([k]) => k !== kn).map(([, x]) => x) }))
      .filter((x) => x.lain.length > 0);
  }, [bolehHp, petaHp]);
  const jumlahHpSama = useMemo(() => (bolehHp ? rows.filter((r) => hpSama(r).length > 0).length : 0), [rows, bolehHp, hpSama]);

  // Sesudah koreksi tersimpan: perbarui baris di daftar dan di detail
  const pasangKoreksi = (id: string, nilai: Record<string, string>, koreksi: Record<string, string>) => {
    const baru = (r: Row): Row => {
      if (r.__ID !== id) return r;
      const x: Row = { ...r, ...nilai };
      if (Object.keys(koreksi).length) x.__KOREKSI = JSON.stringify(koreksi); else delete x.__KOREKSI;
      return x;
    };
    setRows((list) => list.map(baru));
    setSelected((r) => (r ? baru(r) : r));
  };

  const load = async () => {
    setLoading(true); setError('');
    try {
      const res = await fetch('/api/search?q=', { cache: 'no-store' });
      if (res.status === 401) { window.location.href = '/login'; return; }
      const json = await res.json();
      if (Array.isArray(json)) setRows(json);
      else setError(json?.error || 'Data tidak bisa dimuat.');
    } catch {
      setError('Koneksi bermasalah. Periksa internet lalu coba lagi.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, [reloadKey]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setSaved(readStore('ck_saved')); setRecent(readStore('ck_recent')); }, []);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(''), 1800);
    return () => clearTimeout(t);
  }, [toast]);
  useEffect(() => {
    document.body.style.overflow = selected || openFilter || picker || ubah ? 'hidden' : '';
    return () => { document.body.style.overflow = ''; };
  }, [selected, openFilter, picker, ubah]);

  // Cek apakah satu baris lolos semua filter (kecuali filter `except`)
  const passes = (r: Row, except?: FKey) => {
    if (mode === 'simpan' && !saved.includes(rowId(r))) return false;
    if (mode === 'cair' && !r.__CAIR) return false;
    if (hpSamaSaja && !hpSama(r).length) return false;
    for (const f of FILTERS) {
      if (f.key === except) continue;
      const sel = filters[f.key];
      if (sel.length && !sel.includes(fkey(fval(r, f.key)))) return false;
    }
    const q = norm(query);
    return !q || norm(isiBaris(r).map(([, v]) => v).join(' ')).includes(q);
  };

  const filtered = useMemo(() => rows.filter((r) => passes(r)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [rows, query, mode, saved, filters, hpSamaSaja, hpSama]);

  const labelOf = useMemo(() => {
    const m = new Map<string, string>();
    rows.forEach((r) => FILTERS.forEach((f) => {
      const v = fval(r, f.key);
      if (v && !m.has(f.key + '|' + fkey(v))) m.set(f.key + '|' + fkey(v), v.trim());
    }));
    return m;
  }, [rows]);
  const lab = (k: FKey, v: string) => labelOf.get(k + '|' + v) || v;

  const options = useMemo(() => {
    if (!openFilter) return [];
    const m = new Map<string, number>();
    rows.forEach((r) => {
      if (!passes(r, openFilter)) return;
      const v = fval(r, openFilter);
      if (v) m.set(fkey(v), (m.get(fkey(v)) || 0) + 1);
    });
    filters[openFilter].forEach((k) => { if (!m.has(k)) m.set(k, 0); });
    return Array.from(m, ([key, count]) => ({ key, count, label: lab(openFilter, key) }))
      .sort((a, b) => a.label.localeCompare(b.label, 'id'));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openFilter, rows, query, mode, saved, filters, labelOf, hpSamaSaja]);

  const visibleOptions = options.filter((o) => !optSearch || norm(o.label).includes(norm(optSearch)));
  const activeCount = FILTERS.reduce((n, f) => n + filters[f.key].length, 0);

  const toggleFilter = (k: FKey, v: string) => {
    setFilters((prev) => {
      const cur = prev[k];
      const next = { ...prev, [k]: cur.includes(v) ? cur.filter((x) => x !== v) : [...cur, v] };
      if (k === 'kec' && next.kec.length) {
        const valid = new Set(rows.filter((r) => next.kec.includes(fkey(fval(r, 'kec')))).map((r) => fkey(fval(r, 'kel'))));
        next.kel = next.kel.filter((x) => valid.has(x));
      }
      return next;
    });
  };

  const jumlahCair = useMemo(() => rows.filter((r) => r.__CAIR).length, [rows]);
  const shown = filtered.slice(0, 100);

  const openDetail = (r: Row) => {
    setSelected(r);
    const q = query.trim();
    if (q) {
      const next = [q, ...recent.filter((x) => x.toLowerCase() !== q.toLowerCase())].slice(0, 5);
      setRecent(next);
      writeStore('ck_recent', next);
    }
  };

  const toggleSave = (r: Row) => {
    const id = rowId(r);
    const next = saved.includes(id) ? saved.filter((x) => x !== id) : [...saved, id];
    setSaved(next);
    writeStore('ck_saved', next);
    setToast(saved.includes(id) ? 'Dihapus dari disimpan' : 'Disimpan');
  };

  const copyData = async (r: Row) => {
    const text = isiBaris(r).filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`).join('\n');
    try { await navigator.clipboard.writeText(text); setToast('Data tersalin'); } catch { setToast('Gagal menyalin'); }
  };

  const chip = (on: boolean) => `flex min-h-10 shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-4 text-sm font-semibold transition ${on
    ? 'border-neutral-900 bg-neutral-900 text-white dark:border-white dark:bg-white dark:text-neutral-900'
    : 'border-neutral-300 dark:border-neutral-700'}`;

  return (
    <div className="pb-6 lg:grid lg:grid-cols-[minmax(360px,420px)_minmax(0,1fr)]">
      <div className="min-w-0 lg:border-r lg:border-neutral-200 lg:dark:border-neutral-800">
      {/* Kotak cari menempel di bawah header */}
      <div className="sticky top-[calc(env(safe-area-inset-top)+57px)] z-20 bg-white/95 px-4 pb-3 pt-3 backdrop-blur dark:bg-neutral-950/95">
        <div className="relative">
          <Ico n="search" className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-neutral-500" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} inputMode="search" aria-label="Cari konsumen"
            placeholder={bolehHp ? 'Nama, nopol, no HP, order no' : 'Nama, nopol, order no'}
            className="h-12 w-full rounded-full bg-neutral-100 pl-12 pr-12 text-base outline-none placeholder:text-neutral-500 focus:ring-2 focus:ring-neutral-400 dark:bg-neutral-900" />
          {query && (
            <button onClick={() => setQuery('')} aria-label="Hapus pencarian"
              className="absolute right-1 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full text-neutral-500">
              <Ico n="x" className="h-5 w-5" sw={2} />
            </button>
          )}
        </div>
      </div>

      {/* Semua / Disimpan */}
      <div className="flex items-center justify-between gap-3 px-4">
        <div className="flex shrink-0 gap-0.5 rounded-full bg-neutral-100 p-[3px] dark:bg-neutral-900">
          {([['semua', 'Semua'], ...(jumlahCair ? [['cair', `Sudah cair · ${jumlahCair}`]] : []), ['simpan', `Disimpan · ${saved.length}`]] as ['semua' | 'simpan' | 'cair', string][]).map(([k, l]) => (
            <button key={k} onClick={() => setMode(k)} aria-pressed={mode === k}
              className={`min-h-10 whitespace-nowrap rounded-full ${jumlahCair ? 'px-3' : 'px-4'} text-sm ${mode === k
                ? 'bg-white font-bold shadow-sm dark:bg-neutral-700' : 'font-semibold text-neutral-500 dark:text-neutral-400'}`}>
              {l}
            </button>
          ))}
        </div>
        <span className="text-right text-[13px] text-neutral-500">{loading ? 'Memuat…' : `${filtered.length} dari ${rows.length}`}</span>
      </div>

      {/* Filter */}
      <div className="mt-3 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none]">
        <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${activeCount ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-900' : 'bg-neutral-100 text-neutral-500 dark:bg-neutral-900'}`}>
          <I n="filter" className="h-4 w-4" />
        </span>
        {FILTERS.map((f) => {
          const sel = filters[f.key];
          const text = sel.length === 0 ? f.label : sel.length === 1 ? lab(f.key, sel[0]) : `${f.label} (${sel.length})`;
          return (
            <button key={f.key} onClick={() => { setOptSearch(''); setOpenFilter(f.key); }} className={chip(sel.length > 0)}>
              <span className="max-w-[150px] truncate">{text}</span>
              <Ico n="down" className="h-4 w-4 shrink-0" sw={2} />
            </button>
          );
        })}
        {bolehHp && jumlahHpSama > 0 && (
          <button onClick={() => setHpSamaSaja((x) => !x)} aria-pressed={hpSamaSaja} className={chip(hpSamaSaja)}>
            No HP sama · {jumlahHpSama}
          </button>
        )}
      </div>

      {activeCount > 0 && (
        <div className="flex flex-wrap items-center gap-2 px-4 pt-3">
          {FILTERS.flatMap((f) => filters[f.key].map((v) => (
            <button key={f.key + v} onClick={() => toggleFilter(f.key, v)}
              className="flex min-h-9 items-center gap-1 rounded-full bg-neutral-100 pl-3 pr-2 text-[13px] font-semibold dark:bg-neutral-900">
              <span className="max-w-[160px] truncate">{lab(f.key, v)}</span>
              <Ico n="x" className="h-3.5 w-3.5" sw={2.2} />
            </button>
          )))}
          <button onClick={() => setFilters(EMPTY_FILTERS)} className="min-h-9 px-1 text-[13px] font-semibold text-red-700 dark:text-red-400">Reset semua</button>
        </div>
      )}

      {!query && recent.length > 0 && mode === 'semua' && (
        <div className="flex gap-2 overflow-x-auto px-4 pt-3 [scrollbar-width:none]">
          <span className="flex h-9 shrink-0 items-center text-neutral-500"><I n="clock" className="h-4 w-4" /></span>
          {recent.map((r) => (
            <button key={r} onClick={() => setQuery(r)} className="min-h-9 shrink-0 rounded-full border border-neutral-200 px-3 text-[13px] dark:border-neutral-800">{r}</button>
          ))}
        </div>
      )}

      {/* Daftar */}
      <section className="mt-3 border-t border-neutral-200 dark:border-neutral-800">
        {error ? (
          <div className="mx-4 mt-4 rounded-2xl bg-red-50 p-5 text-center dark:bg-red-950/40">
            <p className="font-semibold text-red-800 dark:text-red-300">Data gagal dimuat</p>
            <p className="mt-1 text-sm text-red-700 dark:text-red-300/80">{error}</p>
            <button onClick={load} className="mt-4 min-h-11 rounded-full bg-red-700 px-5 text-sm font-semibold text-white">Coba lagi</button>
          </div>
        ) : loading ? (
          <div className="space-y-3 px-4 pt-4">
            {Array.from({ length: 6 }).map((_, i) => <div key={i} className="h-[68px] animate-pulse rounded-2xl bg-neutral-200/70 dark:bg-neutral-800/70" />)}
          </div>
        ) : shown.length === 0 ? (
          <div>
            <Kosong art={mode === 'simpan' ? 'bendera' : 'motor'}
              title={mode === 'simpan' && !activeCount ? 'Belum ada konsumen disimpan' : mode === 'cair' && !activeCount && !query ? 'Belum ada konsumen cair' : 'Konsumen tidak ditemukan'}
              text={activeCount ? 'Tidak ada yang cocok dengan kombinasi filter ini.'
                : mode === 'simpan' ? 'Ketuk bintang di detail konsumen untuk menyimpannya.' : 'Coba nama lain, nopol, atau order no.'}>
              {activeCount > 0 && (
                <button onClick={() => setFilters(EMPTY_FILTERS)} className="min-h-11 rounded-full border border-neutral-300 px-5 text-sm font-semibold dark:border-neutral-700">Reset filter</button>
              )}
            </Kosong>
          </div>
        ) : (
          <ul>
            {shown.map((r, i) => {
              const nm = pick(r, 'NAMA KONSUMEN', 'NAMA') || '(tanpa nama)';
              const isSaved = saved.includes(rowId(r));
              return (
                <li key={rowId(r) + i} className="border-b border-neutral-200 dark:border-neutral-800">
                  <button onClick={() => openDetail(r)} className={`flex min-h-[68px] w-full items-center gap-3 px-4 py-3 text-left active:bg-neutral-50 dark:active:bg-neutral-900 ${lebar && selected && rowId(selected) === rowId(r) ? 'bg-neutral-100 dark:bg-neutral-900' : ''}`}>
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-neutral-200 text-sm font-bold dark:bg-neutral-800">{initials(nm)}</span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center justify-between gap-2">
                        <span className="truncate text-[15px] font-bold"><Highlight text={nm} q={query.trim()} /></span>
                        <span className="shrink-0 font-mono text-[13px] text-neutral-500"><Highlight text={pick(r, 'NOPOL')} q={query.trim()} /></span>
                      </span>
                      <span className="mt-0.5 block truncate text-[13px] text-neutral-500">
                        {r.__CAIR && <span className="mr-1.5 rounded-full bg-green-100 px-1.5 py-px text-[11px] font-bold text-green-800 dark:bg-green-950 dark:text-green-300">CAIR</span>}
                        {[pick(r, 'KECAMATAN'), [pick(r, 'BRAND UNIT'), pick(r, 'TYPE UNIT DETAIL', 'TYPE UNIT')].filter(Boolean).join(' ')].filter(Boolean).join(' · ')
                          || (r.__CAIR ? [pick(r, 'CMO'), pick(r, 'TIPE KENDARAAN', 'PRODUK')].filter(Boolean).join(' · ') : '')}
                      </span>
                    </span>
                    {isSaved && <I n="star" filled className="h-4 w-4 shrink-0 text-[#E0A800]" />}
                    <Ico n="right" className="h-4 w-4 shrink-0 text-neutral-400" sw={2} />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        {filtered.length > shown.length && (
          <p className="px-4 py-4 text-center text-sm text-neutral-500">Menampilkan 100 dari {filtered.length}. Ketik lebih spesifik untuk mempersempit.</p>
        )}
      </section>
      </div>

      {/* Pilihan filter */}
      {openFilter && (() => {
        const f = FILTERS.find((x) => x.key === openFilter)!;
        const sel = filters[f.key];
        return (
          <BottomSheet onClose={() => setOpenFilter(null)}>
            <div className="flex items-center justify-between px-5">
              <p className="text-lg font-bold">{f.label}</p>
              {sel.length > 0 && (
                <button onClick={() => setFilters((p) => ({ ...p, [f.key]: [] }))} className="min-h-11 text-sm font-semibold text-red-700 dark:text-red-400">Hapus pilihan</button>
              )}
            </div>
            {f.key === 'kel' && filters.kec.length > 0 && <p className="px-5 text-[13px] text-neutral-500">Hanya kelurahan di kecamatan yang dipilih</p>}
            <div className="relative mx-5 mt-2">
              <Ico n="search" className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-500" />
              <input value={optSearch} onChange={(e) => setOptSearch(e.target.value)} placeholder={`Cari ${f.label.toLowerCase()}`}
                className="h-11 w-full rounded-full bg-neutral-100 pl-10 pr-3 text-base outline-none focus:ring-2 focus:ring-neutral-400 dark:bg-neutral-800" />
            </div>
            <ul className="mt-2 flex-1 overflow-y-auto overscroll-contain px-2">
              {visibleOptions.length === 0 && <li className="px-3 py-6 text-center text-sm text-neutral-500">Tidak ada pilihan yang cocok</li>}
              {visibleOptions.map((o) => {
                const on = sel.includes(o.key);
                return (
                  <li key={o.key}>
                    <button onClick={() => toggleFilter(f.key, o.key)} className="flex min-h-12 w-full items-center gap-3 rounded-xl px-3 text-left active:bg-neutral-50 dark:active:bg-neutral-800">
                      <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${on ? 'border-neutral-900 bg-neutral-900 text-white dark:border-white dark:bg-white dark:text-neutral-900' : 'border-neutral-400 dark:border-neutral-600'}`}>
                        {on && <I n="check" className="h-3.5 w-3.5" />}
                      </span>
                      <span className="flex-1 text-[15px]"><Highlight text={o.label} q={optSearch.trim()} /></span>
                      <span className={`text-[13px] ${o.count ? 'text-neutral-500' : 'text-red-600'}`}>{o.count}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
            <div className="border-t border-neutral-200 px-5 pb-[calc(env(safe-area-inset-bottom)+16px)] pt-3 dark:border-neutral-800">
              <button onClick={() => setOpenFilter(null)} className="min-h-12 w-full rounded-2xl bg-neutral-900 text-[15px] font-bold text-white active:opacity-90 dark:bg-white dark:text-neutral-900">
                Lihat {filtered.length} konsumen
              </button>
            </div>
          </BottomSheet>
        );
      })()}

      {/* Detail konsumen */}
      {selected && (() => {
        const r = selected;
        const nm = pick(r, 'NAMA KONSUMEN', 'NAMA') || '(tanpa nama)';
        const phones = splitPhones(pick(r, 'NO HP', 'NO. HP', 'HP'));
        const hp = phones[0] || '';
        const wa = toWa(hp);
        const maps = pick(r, 'MAPS');
        const mapsUrl = maps ? maps.startsWith('http') ? maps : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(maps)}` : '';
        const isSaved = saved.includes(rowId(r));
        const hidden = ['NAMA KONSUMEN', 'MAPS', 'NO WA', 'ANGSURAN', 'TENOR', 'PRODUK'];
        const dikoreksi = koreksiDari(r);
        const kosong = isiBaris(r).filter(([, v]) => !String(v).trim()).length;
        const action = 'flex min-h-[72px] flex-col items-center justify-center gap-1.5 rounded-2xl bg-neutral-100 text-[13px] font-semibold active:scale-95 dark:bg-neutral-800';
        const body = (
            <div className="overflow-y-auto overscroll-contain px-5 pb-[calc(env(safe-area-inset-bottom)+24px)] lg:pb-6">
              <div className="flex items-center gap-3">
                <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-neutral-900 text-lg font-bold text-white dark:bg-white dark:text-neutral-900">{initials(nm)}</span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-lg font-bold">{nm}</p>
                  {pick(r, 'PRODUK') && <span className="mt-1 inline-block max-w-full truncate rounded-full bg-neutral-100 px-2.5 py-0.5 text-[13px] dark:bg-neutral-800">{pick(r, 'PRODUK')}</span>}
                  {cairDari(r) && (() => {
                    const c = cairDari(r)!;
                    return <span className="ml-1 mt-1 inline-block max-w-full truncate rounded-full bg-green-100 px-2.5 py-0.5 text-[13px] font-semibold text-green-800 dark:bg-green-950 dark:text-green-300">Cair{c.tgl ? ` ${c.tgl}` : ''}{c.cmo ? ` · ${c.cmo}` : ''}</span>;
                  })()}
                </div>
                <button onClick={() => toggleSave(r)} aria-label={isSaved ? 'Hapus dari disimpan' : 'Simpan konsumen'}
                  className={`flex h-12 w-12 items-center justify-center rounded-full ${isSaved ? 'text-[#E0A800]' : 'text-neutral-400'}`}>
                  <I n="star" filled={isSaved} className="h-6 w-6" />
                </button>
              </div>

              <div className={`mt-5 grid gap-2 ${bolehHp ? 'grid-cols-4' : 'grid-cols-2'}`}>
                {bolehHp && (<>
                  {phones.length > 1 ? (
                    <button onClick={() => setPicker({ kind: 'tel', phones })} className={action}><I n="phone" className="h-6 w-6" />Telepon</button>
                  ) : (
                    <a href={hp ? `tel:${hp}` : undefined} className={`${action} ${hp ? '' : 'opacity-40'}`}><I n="phone" className="h-6 w-6" />Telepon</a>
                  )}
                  {phones.length > 1 ? (
                    <button onClick={() => setPicker({ kind: 'wa', phones })} className={action}><I n="chat" className="h-6 w-6 text-green-700 dark:text-green-400" />WhatsApp</button>
                  ) : (
                    <a href={wa ? `https://wa.me/${wa}` : undefined} target="_blank" rel="noreferrer" className={`${action} ${wa ? '' : 'opacity-40'}`}><I n="chat" className="h-6 w-6 text-green-700 dark:text-green-400" />WhatsApp</a>
                  )}
                </>)}
                <a href={mapsUrl || undefined} target="_blank" rel="noreferrer" className={`${action} ${mapsUrl ? '' : 'opacity-40'}`}><Ico n="pin" className="h-6 w-6" />Maps</a>
                <button onClick={() => copyData(r)} className={action}><I n="copy" className="h-6 w-6" />Salin</button>
              </div>

              {(() => {
                const sama = hpSama(r);
                if (!sama.length) return null;
                return (
                  <div className="mt-4 rounded-2xl bg-[#FFF4E0] p-3.5 text-[#5C3200] dark:bg-[#2A1E0C] dark:text-[#F7C98A]">
                    <p className="text-sm font-bold">Nomor HP ini juga tercatat di konsumen lain</p>
                    {sama.map((x) => (
                      <div key={x.hp} className="mt-2">
                        <p className="font-mono text-[13px]">{x.hp}</p>
                        <div className="mt-1 flex flex-wrap gap-1.5">
                          {x.lain.slice(0, 6).map((o) => (
                            <button key={rowId(o)} onClick={() => setSelected(o)}
                              className="min-h-9 rounded-full bg-white/70 px-3 text-[13px] font-semibold active:opacity-70 dark:bg-black/30">
                              {pick(o, 'NAMA KONSUMEN', 'NAMA')}
                            </button>
                          ))}
                          {x.lain.length > 6 && <span className="self-center text-[13px]">+{x.lain.length - 6} lainnya</span>}
                        </div>
                      </div>
                    ))}
                    <p className="mt-2 text-[13px] leading-snug">Biasanya ini nomor keluarga, nomor mediator/dealer, atau salah input di database. Kalau salah, perbaiki lewat Ubah / lengkapi data.</p>
                  </div>
                );
              })()}

              {bolehHp && phones.length > 1 && (
                <div className="mt-4 rounded-2xl border border-neutral-200 p-3 dark:border-neutral-800">
                  <p className="px-1 pb-2 text-[13px] text-neutral-500">Konsumen ini punya {phones.length} nomor HP</p>
                  {phones.map((p, i) => (
                    <div key={p} className="flex items-center gap-2 border-t border-neutral-200 py-1.5 first:border-0 dark:border-neutral-800">
                      <span className="flex-1 font-mono text-sm">{p}{i === 0 && <span className="ml-2 font-sans text-xs text-neutral-500">utama</span>}</span>
                      <a href={`tel:${p}`} aria-label={`Telepon ${p}`} className="flex h-11 w-11 items-center justify-center rounded-full bg-neutral-100 dark:bg-neutral-800"><I n="phone" className="h-4 w-4" /></a>
                      <a href={`https://wa.me/${toWa(p)}`} target="_blank" rel="noreferrer" aria-label={`WhatsApp ${p}`} className="flex h-11 w-11 items-center justify-center rounded-full bg-neutral-100 dark:bg-neutral-800"><I n="chat" className="h-4 w-4 text-green-700 dark:text-green-400" /></a>
                    </div>
                  ))}
                </div>
              )}

              {r.__ID && (
                <button onClick={() => setUbah(r)}
                  className="mt-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl border border-neutral-300 text-[15px] font-semibold active:scale-[0.99] dark:border-neutral-700">
                  <Ico n="edit" className="h-5 w-5" />
                  Ubah / lengkapi data{kosong ? <span className="font-normal text-neutral-500"> · {kosong} kosong</span> : null}
                </button>
              )}

              <div className="mt-4 grid grid-cols-2 gap-3 rounded-2xl bg-neutral-900 p-4 text-white dark:ring-1 dark:ring-neutral-800">
                <div><p className="text-[13px] text-neutral-300">Angsuran</p><p className="text-lg font-bold">{rupiah(pick(r, 'ANGSURAN'))}</p></div>
                <div><p className="text-[13px] text-neutral-300">Tenor</p><p className="text-lg font-bold">{pick(r, 'TENOR') ? `${pick(r, 'TENOR')} bulan` : '-'}</p></div>
              </div>

              <dl className="mt-4 divide-y divide-neutral-200 dark:divide-neutral-800 lg:grid lg:grid-cols-2 lg:gap-x-8 lg:divide-y-0">
                {isiBaris(r).filter(([k, v]) => v && !hidden.includes(k.trim().toUpperCase())).map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-4 py-2.5 text-sm lg:border-b lg:border-neutral-200 lg:dark:border-neutral-800">
                    <dt className="shrink-0 text-neutral-500">{k}</dt>
                    <dd className="break-all text-right font-medium">
                      {v}
                      {k in dikoreksi && <span className="ml-1.5 whitespace-nowrap rounded-full bg-[#FFF4E0] px-1.5 py-0.5 align-middle text-[11px] font-bold text-[#8A4700] dark:bg-[#2A1E0C] dark:text-[#F7C98A]">dikoreksi</span>}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
        );
        // Layar lebar: panel di kanan daftar (menempel, bisa digulir sendiri); layar sempit: lembar bawah
        return lebar ? (
          <aside className="sticky top-[calc(env(safe-area-inset-top)+57px)] h-[calc(100dvh-57px-84px-env(safe-area-inset-top))] min-w-0 overflow-y-auto overscroll-contain pt-4">{body}</aside>
        ) : <BottomSheet onClose={() => setSelected(null)}>{body}</BottomSheet>;
      })()}
      {lebar && !selected && (
        <aside className="sticky top-[calc(env(safe-area-inset-top)+57px)] flex h-[calc(100dvh-57px-84px-env(safe-area-inset-top))] items-center justify-center px-8 text-center text-neutral-500">
          <p className="text-[15px]">Pilih konsumen di daftar untuk melihat detailnya di sini.</p>
        </aside>
      )}

      {ubah && (
        <UbahData r={ubah} onClose={() => setUbah(null)}
          onSaved={(nilai, koreksi, n) => {
            pasangKoreksi(String(ubah.__ID), nilai, koreksi);
            setUbah(null);
            setToast(n ? 'Data konsumen tersimpan' : 'Tidak ada yang berubah');
          }} />
      )}

      {picker && (
        <BottomSheet onClose={() => setPicker(null)} z="z-[60]">
          <div className="px-5 pb-[calc(env(safe-area-inset-bottom)+20px)]">
            <p className="text-lg font-bold">{picker.kind === 'wa' ? 'Buka WhatsApp ke nomor' : 'Telepon ke nomor'}</p>
            <div className="mt-3 space-y-2">
              {picker.phones.map((p, i) => (
                <a key={p} onClick={() => setPicker(null)} href={picker.kind === 'wa' ? `https://wa.me/${toWa(p)}` : `tel:${p}`}
                  target={picker.kind === 'wa' ? '_blank' : undefined} rel="noreferrer"
                  className="flex min-h-14 items-center gap-3 rounded-2xl bg-neutral-100 px-4 active:scale-[0.99] dark:bg-neutral-800">
                  <I n={picker.kind === 'wa' ? 'chat' : 'phone'} className={`h-5 w-5 ${picker.kind === 'wa' ? 'text-green-700 dark:text-green-400' : ''}`} />
                  <span className="flex-1 font-mono text-base">{p}</span>
                  <span className="text-[13px] text-neutral-500">Nomor {i + 1}</span>
                </a>
              ))}
            </div>
          </div>
        </BottomSheet>
      )}

      {toast && (
        <div className="fixed inset-x-0 bottom-[calc(96px+env(safe-area-inset-bottom))] z-50 flex justify-center px-5">
          <div className="rounded-full bg-neutral-900 px-4 py-2 text-sm font-semibold text-white dark:bg-white dark:text-neutral-900">{toast}</div>
        </div>
      )}
    </div>
  );
}

/* ---------- Ubah / lengkapi data satu konsumen (owner & akun yang boleh merevisi) ---------- */
// Database aslinya tidak diubah: koreksi disimpan terpisah dan bisa dikembalikan ke data asli.
function UbahData({ r, onClose, onSaved }: {
  r: Row; onClose: () => void; onSaved: (nilai: Record<string, string>, koreksi: Record<string, string>, n: number) => void;
}) {
  const asli = koreksiDari(r);
  const kolom = useMemo(() => {
    const k = isiBaris(r).map(([x]) => x);
    const atas = DULUAN.map((d) => k.find((x) => x.trim().toUpperCase() === d)).filter((x): x is string => !!x);
    return [...atas, ...k.filter((x) => !atas.includes(x))];
  }, [r]);
  const [isi, setIsi] = useState<Record<string, string>>(() => Object.fromEntries(isiBaris(r).map(([k, v]) => [k, String(v ?? '')])));
  const [simpan, setSimpan] = useState(false);
  const [err, setErr] = useState('');
  const [lokasi, setLokasi] = useState('');
  const nm = pick(r, 'NAMA KONSUMEN', 'NAMA') || '(tanpa nama)';
  const rapi = (v: string) => v.replace(/\s+/g, ' ').trim();
  const berubah = kolom.filter((k) => rapi(isi[k] ?? '') !== rapi(String(r[k] ?? '')));

  const pakaiLokasi = (k: string) => {
    if (!navigator.geolocation) { setLokasi('HP ini tidak bisa memberi lokasi.'); return; }
    setLokasi('Mencari lokasi…');
    navigator.geolocation.getCurrentPosition(
      (p) => { setIsi((x) => ({ ...x, [k]: `${p.coords.latitude.toFixed(6)},${p.coords.longitude.toFixed(6)}` })); setLokasi(`Titik saat ini dipakai (akurasi ±${Math.round(p.coords.accuracy)} m).`); },
      () => setLokasi('Lokasi tidak didapat. Izinkan akses lokasi untuk aplikasi ini lalu coba lagi.'),
      { enableHighAccuracy: true, timeout: 15000 },
    );
  };

  const kirim = async () => {
    if (!berubah.length) { onSaved({}, asli, 0); return; }
    setSimpan(true); setErr('');
    try {
      const res = await fetch('/api/konsumen/koreksi', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: r.__ID, ubah: Object.fromEntries(berubah.map((k) => [k, isi[k] ?? ''])) }),
      });
      const j = await res.json().catch(() => null);
      if (!res.ok || !j?.ok) { setErr(j?.error || 'Gagal menyimpan. Coba lagi.'); return; }
      onSaved(j.nilai || {}, j.koreksi || {}, berubah.length);
    } catch {
      setErr('Koneksi bermasalah. Periksa internet lalu coba lagi.');
    } finally {
      setSimpan(false);
    }
  };

  return (
    <BottomSheet onClose={onClose} z="z-50">
      <div className="flex shrink-0 items-center justify-between px-5">
        <div className="min-w-0">
          <p className="text-lg font-bold">Ubah data konsumen</p>
          <p className="truncate text-[13px] text-neutral-500">{nm}</p>
        </div>
        <button onClick={onClose} className="-mr-2 min-h-11 shrink-0 px-2 text-[15px] text-neutral-500">Tutup</button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-3">
        {kolom.map((k) => {
          const atas = k.trim().toUpperCase();
          const telp = PHONE_COL.test(atas);
          const maps = atas === 'MAPS';
          const id = `ubah-${k.replace(/\W+/g, '-')}`;
          const sudah = k in asli;
          const beda = rapi(isi[k] ?? '') !== rapi(String(r[k] ?? ''));
          return (
            <div key={k} className="border-b border-neutral-200 py-3 last:border-0 dark:border-neutral-800">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor={id} className="text-[13px] font-semibold text-neutral-500">{k}</label>
                {beda ? <span className="text-[11px] font-bold text-[#1FA463]">diubah</span>
                  : sudah ? <span className="rounded-full bg-[#FFF4E0] px-1.5 py-0.5 text-[11px] font-bold text-[#8A4700] dark:bg-[#2A1E0C] dark:text-[#F7C98A]">dikoreksi</span> : null}
              </div>
              <input id={id} value={isi[k] ?? ''} onChange={(e) => setIsi((x) => ({ ...x, [k]: e.target.value }))}
                inputMode={telp ? 'tel' : 'text'} autoComplete="off" maxLength={300}
                placeholder={telp ? 'mis. 0812xxxx / 0857xxxx' : maps ? 'Link Google Maps atau titik koordinat' : 'Kosong'}
                className="mt-1.5 h-11 w-full rounded-xl border border-neutral-300 bg-white px-3 text-base outline-none focus:border-neutral-900 dark:border-neutral-700 dark:bg-neutral-900 dark:focus:border-white" />
              {telp && <p className="mt-1 text-[13px] text-neutral-500">Lebih dari satu nomor: pisahkan dengan /</p>}
              {maps && (
                <>
                  <button onClick={() => pakaiLokasi(k)} className="mt-2 flex min-h-10 items-center gap-1.5 rounded-full border border-neutral-300 px-4 text-sm font-semibold dark:border-neutral-700">
                    <Ico n="pin" className="h-4 w-4" />Pakai lokasi saya sekarang
                  </button>
                  {lokasi && <p className="mt-1 text-[13px] text-neutral-500">{lokasi}</p>}
                </>
              )}
              {sudah && (
                <p className="mt-1 flex flex-wrap items-center gap-x-2 text-[13px] text-neutral-500">
                  <span className="break-all">Data asli: {asli[k] || '(kosong)'}</span>
                  <button onClick={() => setIsi((x) => ({ ...x, [k]: asli[k] }))} className="min-h-9 font-semibold text-neutral-700 underline dark:text-neutral-300">Pakai data asli</button>
                </p>
              )}
            </div>
          );
        })}
        <p className="pt-3 text-[13px] leading-relaxed text-neutral-500">
          Database aslinya tidak diubah. Koreksi disimpan terpisah, langsung dipakai di aplikasi, dan bisa dikembalikan ke data asli kapan saja.
        </p>
      </div>
      <div className="shrink-0 border-t border-neutral-200 px-5 pb-[calc(env(safe-area-inset-bottom)+16px)] pt-3 dark:border-neutral-800">
        {err && <p role="alert" className="pb-2 text-sm text-red-700 dark:text-red-400">{err}</p>}
        <button onClick={kirim} disabled={simpan || !berubah.length}
          className="min-h-12 w-full rounded-2xl bg-neutral-900 text-[15px] font-bold text-white active:opacity-90 disabled:opacity-50 dark:bg-white dark:text-neutral-900">
          {simpan ? 'Menyimpan…' : berubah.length ? `Simpan ${berubah.length} perubahan` : 'Belum ada perubahan'}
        </button>
      </div>
    </BottomSheet>
  );
}
