'use client';
// Rekap sales Cabang Kudus 2023–2026 (pemilik: lengkap; akun +rekap: hanya LTV & konsumen, tanpa No HP & noted).
// Tiga bagian: ringkasan LTV, daftar konsumen Mobilku (status top up), dan agent retail / PT & CV.
// No HP & noted diisi sendiri dan disimpan ke tab CATATAN di file rekap Kudus.
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import type { AgentKudus, CatatanKudus, KonsumenKudus } from '../../lib/kudus-store';
import { Ico, Kosong, PillSeg, UnderTabs } from './parts';
import { FIELD, Lembar } from './form';
import { nama, nf } from './ui';

type Data = { konsumen: KonsumenKudus[]; agent: AgentKudus[]; catatan: CatatanKudus[]; baca?: boolean };
type Tab = 'ltv' | 'konsumen' | 'agent';
type Status = 'semua' | 'belum' | 'sudah' | 'catatan';
type Pilih = { jenis: 'konsumen'; k: KonsumenKudus } | { jenis: 'agent'; a: AgentKudus };

const RENTANG = ['0–10%', '10–20%', '20–30%', '30–40%', '40–50%', '50–60%', '60–70%', '70–80%', '80–90%', '90–100%'];
const BAWAH60 = '<60';
const rpPenuh = (v: number) => 'Rp ' + Math.round(v).toLocaleString('id-ID');
const rpSingkat = (v: number) => v >= 1e9 ? `Rp ${nf.format(v / 1e9)} M` : v >= 1e6 ? `Rp ${nf.format(v / 1e6)} jt` : rpPenuh(v);
const pct = (v: number | null, d = 1) => v === null ? '–' : `${(v * 100).toLocaleString('id-ID', { maximumFractionDigits: d, minimumFractionDigits: d })}%`;
const tgl = (s: string) => { const d = new Date(s + 'T00:00:00'); return isNaN(+d) ? s || '–' : d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }); };
const waLink = (hp: string) => { let d = hp.replace(/\D/g, ''); if (d.startsWith('0')) d = '62' + d.slice(1); return `https://wa.me/${d}`; };
// Warna LTV: makin tinggi makin merah
const warnaLtv = (v: number) => v >= 0.9 ? 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300'
  : v >= 0.7 ? 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-300'
  : v >= 0.5 ? 'bg-sky-100 text-sky-900 dark:bg-sky-950 dark:text-sky-300'
  : 'bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300';
const warnaBar = (i: number) => i >= 9 ? 'bg-red-500' : i >= 7 ? 'bg-amber-500' : i >= 5 ? 'bg-sky-500' : 'bg-green-500';

export default function Kudus() {
  const [data, setData] = useState<Data | null>(null);
  const [err, setErr] = useState('');
  const [tab, setTab] = useState<Tab>('ltv');
  const [rentang, setRentang] = useState('');
  const [status, setStatus] = useState<Status>('semua');
  const [cari, setCari] = useState('');
  const [brand, setBrand] = useState<'Mobilku' | 'Motorku' | 'PT/CV'>('Mobilku');
  const [pilih, setPilih] = useState<Pilih | null>(null);
  const [batas, setBatas] = useState(50);

  useEffect(() => {
    let mati = false;
    fetch('/api/kudus', { cache: 'no-store' })
      .then(async (r) => { const j = await r.json().catch(() => null); if (!r.ok) throw new Error(j?.error || 'Gagal memuat'); return j as Data; })
      .then((j) => { if (!mati) setData(j); })
      .catch((e) => { if (!mati) setErr(String(e.message || e)); });
    return () => { mati = true; };
  }, []);

  const cat = useMemo(() => new Map((data?.catatan || []).map((c) => [c.kunci, c])), [data]);
  const konsumen = data?.konsumen || [];
  const perBin = useMemo(() => RENTANG.map((r) => {
    const x = konsumen.filter((k) => k.rentang === r);
    const tu = x.filter((k) => k.topup);
    return { r, unit: x.length, pokok: x.reduce((s, k) => s + k.pokok, 0), topup: tu.length, belum: x.length - tu.length };
  }), [konsumen]);
  const maxUnit = Math.max(1, ...perBin.map((b) => b.unit));
  const totTopup = konsumen.filter((k) => k.topup).length;
  const peluang = konsumen.filter((k) => !k.topup && k.ltv < 0.6).length;

  const daftarK = useMemo(() => {
    const q = cari.trim().toLowerCase();
    return konsumen.filter((k) => (!rentang || (rentang === BAWAH60 ? k.ltv < 0.6 : k.rentang === rentang))
      && (status === 'semua' || (status === 'sudah' ? k.topup : status === 'belum' ? !k.topup : !!(cat.get(k.kontrak)?.hp || cat.get(k.kontrak)?.noted)))
      && (!q || [k.nama, k.noCustomer, k.kontrak, k.tipe, cat.get(k.kontrak)?.hp || ''].some((s) => s.toLowerCase().includes(q))));
  }, [konsumen, rentang, status, cari, cat]);

  const daftarA = useMemo(() => {
    const q = cari.trim().toLowerCase();
    return (data?.agent || []).filter((a) => (brand === 'PT/CV' ? a.kategori === 'PT/CV' : a.kategori === 'Retail' && a.brand === brand)
      && (!q || [a.nama, a.id, cat.get(a.kunci)?.hp || ''].some((s) => s.toLowerCase().includes(q))));
  }, [data, brand, cari, cat]);

  const simpanCat = (c: CatatanKudus) => setData((d) => d && { ...d, catatan: [...d.catatan.filter((x) => x.kunci !== c.kunci), c] });
  const keKonsumen = (r: string, s: Status = 'semua') => { setRentang(r); setStatus(s); setCari(''); setBatas(50); setTab('konsumen'); };

  if (err) return <div className="px-4 pt-6"><Kosong art="mobil" title="Rekap Kudus belum bisa dibuka" text={err} /></div>;
  if (!data) return (
    <div className="space-y-3 px-4 pt-4">
      {[0, 1, 2, 3].map((i) => <div key={i} className="h-20 animate-pulse rounded-2xl bg-neutral-100 dark:bg-neutral-900" />)}
    </div>
  );

  const retailMobil = data.agent.filter((a) => a.kategori === 'Retail' && a.brand === 'Mobilku');
  const retailMotor = data.agent.filter((a) => a.kategori === 'Retail' && a.brand === 'Motorku');

  return (
    <div className="pb-12">
      {/* Kepala */}
      <div className="mx-4 mt-4 overflow-hidden rounded-[26px] bg-gradient-to-br from-[#1B2F5B] via-[#24427E] to-[#0E6178] p-5 text-white">
        <p className="text-[13px] font-semibold uppercase tracking-wide text-white/70">Cabang Kudus</p>
        <p className="mt-1 text-[22px] font-bold leading-tight">Rekap sales 2023 – 29 Des 2026</p>
        <div className="mt-4 grid grid-cols-3 gap-2">
          <Angka label="Konsumen Mobilku" v={nf.format(konsumen.length)} />
          <Angka label="Sudah top up" v={pct(konsumen.length ? totTopup / konsumen.length : 0, 0)} />
          {data.baca ? <Angka label="LTV rata-rata" v={pct(konsumen.length ? konsumen.reduce((s, k) => s + k.ltv, 0) / konsumen.length : 0, 0)} />
            : <Angka label="Agent retail" v={nf.format(retailMobil.length + retailMotor.length)} />}
        </div>
      </div>

      <div className="sticky top-0 z-10 mt-3 bg-white/95 backdrop-blur dark:bg-neutral-950/95">
        <UnderTabs value={tab} onChange={(v) => { setTab(v); setCari(''); setBatas(50); }} options={data.baca ? [['ltv', 'LTV'], ['konsumen', 'Konsumen']] : [['ltv', 'LTV'], ['konsumen', 'Konsumen'], ['agent', 'Agent']]} />
      </div>

      {tab === 'ltv' && (
        <div className="px-4 pt-4">
          <button onClick={() => keKonsumen(BAWAH60, 'belum')} className="flex w-full items-center gap-3 rounded-2xl bg-[#E5F3EC] p-4 text-left active:opacity-80 dark:bg-[#0F2A1F]">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/70 text-[#1D6A4B] dark:bg-black/20 dark:text-[#8FD1B0]"><Ico n="up" className="h-6 w-6" sw={2} /></span>
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-bold text-[#1D6A4B] dark:text-[#8FD1B0]">{peluang} konsumen LTV &lt; 60% belum top up</span>
              <span className="block text-[13px] text-[#1D6A4B]/80 dark:text-[#8FD1B0]/80">Masih ada ruang dana. Ketuk untuk lihat yang belum top up.</span>
            </span>
            <Ico n="right" className="h-5 w-5 text-[#1D6A4B] dark:text-[#8FD1B0]" sw={2} />
          </button>

          <p className="mb-2 mt-6 px-1 text-[13px] font-bold uppercase tracking-wide text-neutral-500">Sebaran LTV Mobilku</p>
          <div className="overflow-hidden rounded-[22px] border border-neutral-200 dark:border-neutral-800">
            {perBin.map((b, i) => (
              <button key={b.r} onClick={() => keKonsumen(b.r)} disabled={!b.unit}
                className="block w-full border-t border-neutral-200 px-4 py-3 text-left first:border-t-0 active:bg-neutral-50 disabled:opacity-50 dark:border-neutral-800 dark:active:bg-neutral-900">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-[15px] font-bold">LTV {b.r}</span>
                  <span className="text-[13px] text-neutral-500">{b.unit} unit · {rpSingkat(b.pokok)}</span>
                </div>
                <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-neutral-100 dark:bg-neutral-900">
                  <div className={`h-full rounded-full ${warnaBar(i)}`} style={{ width: `${(b.unit / maxUnit) * 100}%` }} />
                </div>
                <p className="mt-1.5 text-[13px] text-neutral-500">
                  {b.unit ? <>Top up <b className="text-neutral-800 dark:text-neutral-200">{b.topup}</b> ({pct(b.topup / b.unit, 0)}) · belum {b.belum}</> : 'Tidak ada unit'}
                </p>
              </button>
            ))}
          </div>
          <p className="mt-3 px-1 text-[12px] leading-relaxed text-neutral-500">
            Top up = ada kontrak baru dengan No customer dan unit (no rangka) yang sama, sampai 29 Des 2026. Ketuk satu rentang untuk melihat konsumennya.
          </p>
        </div>
      )}

      {tab === 'konsumen' && (
        <div className="px-4 pt-3">
          <Cari value={cari} onChange={(v) => { setCari(v); setBatas(50); }} placeholder={data.baca ? 'Cari nama, no customer, tipe' : 'Cari nama, no customer, tipe, no HP'} />
          <div className="mt-2 flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">
            <select value={rentang} onChange={(e) => { setRentang(e.target.value); setBatas(50); }}
              className="min-h-10 shrink-0 rounded-full border border-neutral-200 bg-white px-3 text-sm font-semibold dark:border-neutral-800 dark:bg-neutral-950">
              <option value="">Semua LTV</option>
              <option value={BAWAH60}>LTV di bawah 60%</option>
              {RENTANG.map((r) => <option key={r} value={r}>LTV {r}</option>)}
            </select>
            <PillSeg value={status} onChange={(v) => { setStatus(v); setBatas(50); }} rapat
              options={[['semua', 'Semua'], ['belum', 'Belum top up'], ['sudah', 'Sudah top up'], ...(data.baca ? [] : [['catatan', 'Ada catatan'] as [Status, string]])]} />
          </div>
          <p className="mt-3 px-1 text-[13px] text-neutral-500">{daftarK.length} konsumen</p>
          <div className="mt-2 space-y-2">
            {daftarK.slice(0, batas).map((k) => {
              const c = cat.get(k.kontrak);
              return (
                <button key={k.kontrak} onClick={() => setPilih({ jenis: 'konsumen', k })}
                  className="block w-full rounded-2xl border border-neutral-200 p-3.5 text-left active:bg-neutral-50 dark:border-neutral-800 dark:active:bg-neutral-900">
                  <div className="flex items-start gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[15px] font-bold">{nama(k.nama)}</p>
                      <p className="truncate text-[13px] text-neutral-500">{k.tipe} · {k.tahun}</p>
                    </div>
                    <span className={`shrink-0 rounded-full px-2.5 py-1 text-[13px] font-bold ${warnaLtv(k.ltv)}`}>{pct(k.ltv)}</span>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[12px]">
                    <span className="rounded-full bg-neutral-100 px-2 py-0.5 dark:bg-neutral-900">{rpPenuh(k.angsuran)} × {k.tenor}</span>
                    {k.topup
                      ? <span className="rounded-full bg-green-100 px-2 py-0.5 font-semibold text-green-800 dark:bg-green-950 dark:text-green-300">Top up {tgl(k.tglTopup)} → {pct(k.ltvTopup)}</span>
                      : <span className="rounded-full bg-neutral-100 px-2 py-0.5 text-neutral-500 dark:bg-neutral-900">Belum top up</span>}
                    {c?.hp && <span className="flex items-center gap-1 rounded-full bg-[#E8EEF9] px-2 py-0.5 text-[#1B2F5B] dark:bg-[#16223D] dark:text-[#AFC3EC]"><Ico n="phone" className="h-3 w-3" />{c.hp}</span>}
                    {c?.noted && <span className="rounded-full bg-[#FFF4E0] px-2 py-0.5 text-[#8A4700] dark:bg-[#2A1E0C] dark:text-[#F7C98A]">Noted</span>}
                  </div>
                </button>
              );
            })}
          </div>
          {daftarK.length > batas && <LagiBtn onClick={() => setBatas((b) => b + 50)} sisa={daftarK.length - batas} />}
          {!daftarK.length && <p className="py-10 text-center text-sm text-neutral-500">Tidak ada konsumen yang cocok.</p>}
        </div>
      )}

      {tab === 'agent' && (
        <div className="px-4 pt-3">
          <PillSeg value={brand} onChange={setBrand} full options={[['Mobilku', `Mobilku (${retailMobil.length})`], ['Motorku', `Motorku (${retailMotor.length})`], ['PT/CV', 'PT & CV']]} />
          <div className="mt-2"><Cari value={cari} onChange={setCari} placeholder="Cari nama, ID SOR 2, no HP" /></div>
          <p className="mt-3 px-1 text-[12px] leading-relaxed text-neutral-500">
            {brand === 'PT/CV' ? 'Agent berbadan usaha (PT & CV), sebagai pembanding.' : 'Retail murni: sumber order Channel (Mediator), grup MA, tanpa PT & CV.'} Amount = pokok hutang. % dari seluruh penjualan brand cabang.
          </p>
          <div className="mt-2 space-y-2">
            {daftarA.map((a, i) => {
              const c = cat.get(a.kunci);
              return (
                <button key={a.kunci} onClick={() => setPilih({ jenis: 'agent', a })}
                  className="flex w-full items-center gap-3 rounded-2xl border border-neutral-200 p-3.5 text-left active:bg-neutral-50 dark:border-neutral-800 dark:active:bg-neutral-900">
                  <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-bold ${i < 3 ? 'bg-[#F5C451] text-[#5A3D00]' : 'bg-neutral-100 text-neutral-600 dark:bg-neutral-900 dark:text-neutral-300'}`}>{i + 1}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-bold">{nama(a.nama)}</span>
                    <span className="block truncate text-[12px] text-neutral-500">{brand === 'PT/CV' ? `${a.brand} · ` : ''}{a.id}{c?.hp ? ` · ${c.hp}` : ''}{c?.noted ? ' · noted' : ''}</span>
                    <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-neutral-100 dark:bg-neutral-900">
                      <span className="block h-full rounded-full bg-[#24427E] dark:bg-[#AFC3EC]" style={{ width: `${Math.min(100, (a.unit / Math.max(1, daftarA[0]?.unit || 1)) * 100)}%` }} />
                    </span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="block text-[17px] font-bold leading-tight">{a.unit} <span className="text-[12px] font-semibold text-neutral-500">unit</span></span>
                    <span className="block text-[12px] text-neutral-500">{rpSingkat(a.pokok)}</span>
                  </span>
                </button>
              );
            })}
          </div>
          {!daftarA.length && <p className="py-10 text-center text-sm text-neutral-500">Tidak ada agent yang cocok.</p>}
        </div>
      )}

      {pilih && <Detail baca={data.baca} p={pilih} c={cat.get(pilih.jenis === 'konsumen' ? pilih.k.kontrak : pilih.a.kunci)} onClose={() => setPilih(null)} onSimpan={simpanCat} />}
    </div>
  );
}

function Angka({ label, v }: { label: string; v: string }) {
  return (
    <div className="rounded-2xl bg-white/10 px-3 py-2.5">
      <p className="text-[20px] font-bold leading-tight">{v}</p>
      <p className="mt-0.5 text-[11px] leading-tight text-white/75">{label}</p>
    </div>
  );
}

function Cari({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <label className="flex min-h-11 items-center gap-2 rounded-full bg-neutral-100 px-4 dark:bg-neutral-900">
      <Ico n="search" className="h-[18px] w-[18px] text-neutral-500" />
      <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className="min-w-0 flex-1 bg-transparent text-[15px] outline-none" />
      {value && <button onClick={() => onChange('')} className="text-[13px] text-neutral-500">Hapus</button>}
    </label>
  );
}

function LagiBtn({ onClick, sisa }: { onClick: () => void; sisa: number }) {
  return <button onClick={onClick} className="mt-3 min-h-11 w-full rounded-full border border-neutral-200 text-sm font-semibold dark:border-neutral-800">Tampilkan lagi ({sisa} lagi)</button>;
}

function Baris({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3 border-t border-neutral-200 py-2.5 first:border-t-0 dark:border-neutral-800">
      <span className="shrink-0 text-[13px] text-neutral-500">{label}</span>
      <span className="min-w-0 text-right text-[14px] font-semibold">{children}</span>
    </div>
  );
}

function Detail({ p, c, baca, onClose, onSimpan }: { p: Pilih; baca?: boolean; c?: CatatanKudus; onClose: () => void; onSimpan: (c: CatatanKudus) => void }) {
  const [hp, setHp] = useState(c?.hp || '');
  const [noted, setNoted] = useState(c?.noted || '');
  const [proses, setProses] = useState(false);
  const [pesan, setPesan] = useState('');
  const kunci = p.jenis === 'konsumen' ? p.k.kontrak : p.a.kunci;
  const namaX = p.jenis === 'konsumen' ? p.k.nama : p.a.nama;
  const berubah = hp !== (c?.hp || '') || noted !== (c?.noted || '');

  const simpan = async () => {
    setProses(true); setPesan('');
    try {
      const r = await fetch('/api/kudus', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ kunci, jenis: p.jenis, nama: namaX, hp, noted }) });
      const j = await r.json().catch(() => null);
      if (!r.ok) throw new Error(j?.error || 'Gagal menyimpan');
      onSimpan(j.catatan); setHp(j.catatan.hp); setPesan('Tersimpan');
    } catch (e) { setPesan(String((e as Error).message || e)); } finally { setProses(false); }
  };

  return (
    <Lembar judul={nama(namaX)} onClose={onClose}>
      <div className="overflow-y-auto px-5 pb-6">
        {p.jenis === 'konsumen' ? (
          <>
            <div className="mt-1 flex flex-wrap gap-1.5">
              <span className={`rounded-full px-2.5 py-1 text-[13px] font-bold ${warnaLtv(p.k.ltv)}`}>LTV {pct(p.k.ltv, 2)}</span>
              <span className="rounded-full bg-neutral-100 px-2.5 py-1 text-[13px] dark:bg-neutral-800">Rentang {p.k.rentang}</span>
            </div>
            <div className={`mt-3 rounded-2xl p-3.5 ${p.k.topup ? 'bg-green-50 dark:bg-green-950/40' : 'bg-neutral-100 dark:bg-neutral-800'}`}>
              {p.k.topup ? (
                <>
                  <p className="text-[15px] font-bold text-green-800 dark:text-green-300">Sudah top up</p>
                  <p className="mt-0.5 text-[14px] text-green-900 dark:text-green-200">
                    {tgl(p.k.tglTopup)} · LTV {pct(p.k.ltv)} → <b>{pct(p.k.ltvTopup)}</b> ({p.k.naikLtv !== null && p.k.naikLtv >= 0 ? '+' : ''}{pct(p.k.naikLtv)})
                  </p>
                  {p.k.jmlTopup > 1 && <p className="mt-0.5 text-[13px] text-green-800/80 dark:text-green-300/80">Total {p.k.jmlTopup}× top up sesudah kontrak ini</p>}
                </>
              ) : <p className="text-[15px] font-bold text-neutral-600 dark:text-neutral-300">Belum top up sampai 29 Des 2026</p>}
            </div>
            <div className="mt-3">
              <Baris label="No customer">{p.k.noCustomer}</Baris>
              <Baris label="Tipe kendaraan">{p.k.tipe}</Baris>
              <Baris label="Tahun unit">{p.k.tahun}</Baris>
              <Baris label="Tenor">{p.k.tenor} bulan</Baris>
              <Baris label="Angsuran">{rpPenuh(p.k.angsuran)}</Baris>
              <Baris label="Pencairan">{rpPenuh(p.k.pencairan)}</Baris>
              <Baris label="Pokok hutang">{rpPenuh(p.k.pokok)}</Baris>
              <Baris label="Tgl jual">{tgl(p.k.tglJual)}</Baris>
              <Baris label="No kontrak">{p.k.kontrak}</Baris>
              <Baris label="Sumber order">{p.k.sumber}</Baris>
              <Baris label="Tipe RO">{p.k.tipeRo}</Baris>
            </div>
          </>
        ) : (
          <>
            <div className="mt-1 flex flex-wrap gap-1.5">
              <span className="rounded-full bg-neutral-100 px-2.5 py-1 text-[13px] dark:bg-neutral-800">{p.a.kategori === 'PT/CV' ? 'PT & CV' : 'Retail'} · {p.a.brand}</span>
              {p.a.grup && <span className="rounded-full bg-neutral-100 px-2.5 py-1 text-[13px] dark:bg-neutral-800">Grup {p.a.grup}</span>}
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <div className="rounded-2xl bg-[#E8EEF9] p-3 dark:bg-[#16223D]">
                <p className="text-[22px] font-bold text-[#1B2F5B] dark:text-[#AFC3EC]">{p.a.unit}</p>
                <p className="text-[12px] text-[#1B2F5B]/80 dark:text-[#AFC3EC]/80">unit · {pct(p.a.pctUnit)} cabang</p>
              </div>
              <div className="rounded-2xl bg-[#E3F2F7] p-3 dark:bg-[#0E2830]">
                <p className="text-[22px] font-bold text-[#0E6178] dark:text-[#8ACFE2]">{rpSingkat(p.a.pokok)}</p>
                <p className="text-[12px] text-[#0E6178]/80 dark:text-[#8ACFE2]/80">pokok hutang · {pct(p.a.pctPokok)}</p>
              </div>
            </div>
            <p className="mb-2 mt-4 text-[13px] font-bold text-neutral-500">Unit per tahun</p>
            <div className="flex h-24 items-end gap-3">
              {p.a.perTahun.map((u, i) => {
                const max = Math.max(1, ...p.a.perTahun);
                return (
                  <div key={i} className="flex flex-1 flex-col items-center gap-1">
                    <span className="text-[12px] font-bold">{u}</span>
                    <div className="w-full rounded-t-lg bg-[#24427E] dark:bg-[#AFC3EC]" style={{ height: `${Math.max(3, (u / max) * 56)}px`, opacity: u ? 1 : 0.25 }} />
                    <span className="text-[12px] text-neutral-500">{2023 + i}</span>
                  </div>
                );
              })}
            </div>
            <div className="mt-3">
              <Baris label="ID agent (SOR 2)">{p.a.id}</Baris>
              <Baris label="Order terakhir">{tgl(p.a.terakhir)}</Baris>
            </div>
          </>
        )}

        {!baca && <>
        <p className="mb-1.5 mt-5 text-[13px] font-bold text-neutral-500">No HP {p.jenis === 'konsumen' ? 'konsumen' : 'agent'}</p>
        <input value={hp} onChange={(e) => setHp(e.target.value)} inputMode="tel" placeholder="08xx…" className={FIELD} />
        {!!hp.replace(/\D/g, '') && (
          <div className="mt-2 flex gap-2">
            <a href={waLink(hp)} target="_blank" rel="noreferrer" className="flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-full bg-[#25D366] text-[14px] font-bold text-white"><Ico n="share" className="h-4 w-4" />WhatsApp</a>
            <a href={`tel:${hp.replace(/[^\d+]/g, '')}`} className="flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-full border border-neutral-300 text-[14px] font-bold dark:border-neutral-700"><Ico n="phone" className="h-4 w-4" />Telepon</a>
          </div>
        )}
        <p className="mb-1.5 mt-4 text-[13px] font-bold text-neutral-500">Noted</p>
        <textarea value={noted} onChange={(e) => setNoted(e.target.value)} rows={4} placeholder="Catatan saya…" className={`${FIELD} resize-y`} />
        {c?.diubah && <p className="mt-1 text-[12px] text-neutral-500">Terakhir diubah {new Date(c.diubah).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })}</p>}
        <button onClick={simpan} disabled={proses || !berubah}
          className="mt-4 min-h-12 w-full rounded-full bg-neutral-900 text-[15px] font-bold text-white disabled:opacity-40 dark:bg-white dark:text-neutral-900">
          {proses ? 'Menyimpan…' : 'Simpan'}
        </button>
        {pesan && <p className={`mt-2 text-center text-[13px] ${pesan === 'Tersimpan' ? 'text-green-700 dark:text-green-400' : 'text-red-700 dark:text-red-400'}`}>{pesan}</p>}
        </>}
      </div>
    </Lembar>
  );
}
