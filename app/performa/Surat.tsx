'use client';
// Surat IM / Berita Acara dari template SK: kalimat baku tetap, yang diubah hanya kop, baris "Dibuat oleh",
// isian yang berubah tiap konsumen, dan foto lampiran. Hasilnya file Word (.docx) dengan susunan format kantor.
import { KODE_SURAT } from '../../lib/cabang';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  TEMPLATE_SURAT, barisKosong, isiTeks, pakaiNomor, namaFileSurat, noUrutBerikut, nomorSurat, perihalSurat, potongTebal, rapikanSurat, ribuan, sinkronBaris, suratBaru, susunSurat, templateSurat,
  type BlokJadi, type FotoSurat, type IsianData, type Surat, type TemplateSurat,
} from '../../lib/surat-types';
import { TIPE_DOCX, URL_LOGO, buatDocxSurat, perluLogo, type FotoDocx, type LogoDocx } from '../../lib/surat-docx';
import { dataBaBcp, samaNama, type Bcp } from '../../lib/bcp-types';
import { KUNCI_BA_BCP, daftarBcp } from './bcp-dari-report';
import { todayJkt } from '../../lib/performa-calc';
import { useOverlay } from '../overlay';
import { KUNCI_SURAT_BUKA, suratTerbuka } from '../../lib/surat-buka';
import { FIELD } from './form';
import { Ico } from './parts';
import { Bagian, Isian, kecilkan } from './Banding';
import { EditorEntertain, bacaDrafEnt, idEntBaru } from './Entertain';
import { entertainBaru, nomorIM, perjamuanKosong, rapikanEntertain, ringkasEnt, totalEnt, type Entertain } from '../../lib/entertain-types';
import { rupiah } from './form';

type Akun = { email: string; name?: string; role: 'owner' | 'spv' | 'konsumen' | 'tim'; perfName?: string | null };

/* ---------- Draf di HP & form yang sedang terbuka (supaya tidak hilang saat pindah ke WA) ---------- */
const DRAF = 'surat-draf:', BUKA = KUNCI_SURAT_BUKA;
const baca = <T,>(k: string): T | null => { try { const s = localStorage.getItem(k); return s ? JSON.parse(s) as T : null; } catch { return null; } };
const tulis = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* abaikan */ } };
const buang = (k: string) => { try { localStorage.removeItem(k); } catch { /* abaikan */ } };

const idSuratBaru = () => `srt_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10).padEnd(8, '0')}`;

/* ---------- Foto ---------- */
const urlFoto = (id: string) => `/api/foto/${encodeURIComponent(id)}`;
async function ambilFoto(f: FotoSurat, lampiran: number): Promise<FotoDocx | null> {
  try {
    const r = await fetch(urlFoto(f.id));
    if (!r.ok) return null;
    const blob = await r.blob();
    const bm = await createImageBitmap(blob);
    return { data: new Uint8Array(await blob.arrayBuffer()), ext: blob.type === 'image/png' ? 'png' : 'jpeg', w: bm.width, h: bm.height, ket: f.ket, lampiran };
  } catch { return null; }
}

async function ambilLogo(): Promise<LogoDocx | null> {
  try {
    const r = await fetch(URL_LOGO);
    if (!r.ok) return null;
    const blob = await r.blob();
    const bm = await createImageBitmap(blob);
    return { data: new Uint8Array(await blob.arrayBuffer()), ext: blob.type === 'image/jpeg' ? 'jpeg' : 'png', w: bm.width, h: bm.height };
  } catch { return null; }
}
async function simpanFile(s: Surat, fotos: FotoDocx[], bagikan: boolean) {
  const nama = `${namaFileSurat(s)}.docx`;
  const bytes = buatDocxSurat(s, fotos, perluLogo(s) ? await ambilLogo() : null);
  const file = new File([bytes.buffer as ArrayBuffer], nama, { type: TIPE_DOCX });
  if (bagikan && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: nama }); return; } catch (e) { if ((e as Error)?.name === 'AbortError') return; }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url; a.download = nama; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/* ---------- Pratinjau: susunan sama dengan file Word ---------- */
function Teks({ teks, tebal }: { teks: string; tebal?: boolean }) {
  return <>{teks.split('\n').map((x, i) => <span key={i} className="block">{potongTebal(x).map((p, j) => <span key={j} className={tebal || p.b ? 'font-bold' : ''}>{p.t}</span>)}{!x && '\u00a0'}</span>)}</>;
}
function Kertas({ children, t }: { children: ReactNode; t: TemplateSurat }) {
  return <div className="mx-auto mb-3 min-h-[420px] w-full max-w-[640px] bg-white px-[7%] py-[8%] text-[10.5px] leading-[1.45] text-black shadow-lg" style={{ fontFamily: `"${t.font}", ${/Times|Cambria/.test(t.font) ? 'serif' : 'Arial, sans-serif'}` }}>{children}</div>;
}
const tw = (n: number) => `${(n / 1440) * 11}%`; // twip → kira-kira persen lebar kertas
function HalamanSurat({ s }: { s: Surat }) {
  const t = templateSurat(s.template);
  const halaman: BlokJadi[][] = [[]];
  for (const b of susunSurat(s)) { if (b.t === 'halaman') halaman.push([]); else halaman[halaman.length - 1].push(b); }
  const td = 'border border-black px-1 py-0.5 align-middle';
  return (<>{halaman.map((isi, hi) => (
    <Kertas key={hi} t={t}>
      {isi.map((b, i) => {
        switch (b.t) {
          case 'kop': return <div key={i} className={`mb-3 ${b.kiri ? 'text-left' : 'text-center'}`} style={{ fontFamily: t.fontKop }}>{b.baris.map((x, j) => <p key={j} className={`${x.tebal ? 'font-bold' : ''} ${x.garis ? 'underline' : ''} ${b.besar ? 'text-[12px]' : ''}`}>{x.teks}</p>)}</div>;
          case 'kopLogo': return (
            <div key={i} className="mb-3 flex items-start gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={URL_LOGO} alt="Logo" className="w-[22%] shrink-0" />
              <table><tbody>
                <tr><td colSpan={2}>{b.judul}</td></tr>
                {b.baris.map(([l, v]) => <tr key={l}><td className="pr-6 align-top">{l}</td><td className="align-top">: {v}</td></tr>)}
              </tbody></table>
            </div>
          );
          case 'info': return (
            <div key={i} className={b.garis ? 'mb-4 border-b-2 border-black pb-2' : ''}>
              <table className="mb-3"><tbody>{b.baris.map(([l, v]) => <tr key={l}><td className={`w-[90px] align-top ${b.tebalLabel ? 'font-bold' : ''}`}>{l}</td><td className="w-3 align-top">:</td><td className="align-top">
                {v.includes('\t') ? v.split('\n').map((x, j) => { const [a1, ...a2] = x.split('\t'); return <span key={j} className="grid grid-cols-[1fr_1fr] gap-2"><span>{a1}</span><span>{a2.join(' ')}</span></span>; }) : <Teks teks={v} />}
              </td></tr>)}</tbody></table>
            </div>
          );
          case 'approval': return (
            <table key={i} className="mb-3 w-full table-fixed border-collapse text-[9.5px]" style={{ fontFamily: t.fontKop }}>
              <colgroup>{b.lebar.map((w, j) => <col key={j} style={{ width: `${(w / b.lebar.reduce((x, y) => x + y, 0)) * 100}%` }} />)}</colgroup>
              <tbody>
                {b.judul && <tr><td colSpan={b.lebar.length} className={`${td} text-center font-bold`} style={{ background: b.fill ? `#${b.fill}` : undefined }}>{b.judul}</td></tr>}
                <tr>{b.kepala.map((x, j) => (j > 0 && j < b.kepalaGabung ? null : <td key={j} colSpan={j === 0 && b.kepalaGabung > 1 ? b.kepalaGabung : undefined} className={`${td} text-center ${b.kepalaTebal ? 'font-bold' : ''}`} style={{ background: b.fill ? `#${b.fill}` : undefined }}>{x}</td>))}</tr>
                {b.baris.map((r, j) => <tr key={j}>{r.map((c, k) => (c.lanjut ? null : <td key={k} rowSpan={c.rowSpan} className={`${td} ${b.tengah && k > 0 ? 'text-center' : ''} ${b.peranTebal && k === 0 ? 'font-bold' : ''}`}>{c.teks}</td>))}</tr>)}
              </tbody>
            </table>
          );
          case 'p': return <p key={i} className={`text-justify ${b.tengah ? 'text-center' : ''}`} style={{ marginLeft: tw(b.kiri), marginBottom: b.spasi / 20 }}><Teks teks={b.teks} tebal={b.tebal} /></p>;
          case 'bagian': return <p key={i} className="mt-3 font-bold" style={{ marginLeft: tw(b.kiri + 360) }}>{b.no}&nbsp;&nbsp;{b.judul}</p>;
          case 'daftar': return <ol key={i} className={`list-decimal text-justify ${b.tebal ? 'font-bold' : ''}`} style={{ paddingLeft: tw(b.kiri + 360) }}>{b.isi.map((x, j) => <li key={j}>{x}</li>)}</ol>;
          case 'data': return (
            <table key={i} className="mb-3" style={{ marginLeft: tw(b.kiri) }}><tbody>
              {b.baris.map(([no, l, v], j) => <tr key={j} className={b.tebal ? 'font-bold' : ''}>{b.baris.some((r) => r[0]) && <td className="w-6 align-top">{no}</td>}<td className="align-top" style={{ width: (b.lebarLabel / 1440) * 72 }}>{l}</td><td className="w-3 align-top">:</td><td className="align-top">{v}</td></tr>)}
            </tbody></table>
          );
          case 'lampiran': return (
            <div key={i}>
              {b.judul && <p className="font-bold">{b.judul}</p>}
              {b.tautan && (
                <p className="mt-2 pl-[5%]">1.&nbsp;&nbsp;{/^https?:\/\//i.test(b.tautan.url)
                  ? <a href={b.tautan.url} target="_blank" rel="noreferrer" className="text-[#1155CC] underline">{b.tautan.teks}</a>
                  : <>{b.tautan.teks} <span className="text-[9.5px] italic text-red-700">(link folder belum diisi)</span></>}</p>
              )}
              {b.isi.map((l, li) => (
                <div key={li} className={`mt-2 ${b.nomor ? 'pl-[5%]' : ''}`}>
                  {(b.nomor || l.judul.trim()) && <p className="font-bold">{b.nomor ? `${li + 1 + (b.tautan ? 1 : 0)}.\u00a0\u00a0${l.judul}` : `${l.judul} :`}</p>}
                  {l.foto.map((f) => (
                    <figure key={f.id} className="mt-2 text-center">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={urlFoto(f.id)} alt={f.ket || l.judul} className="mx-auto max-h-[300px] max-w-full" />
                      {f.ket && <figcaption className="mt-0.5 text-[9.5px] italic">{f.ket}</figcaption>}
                    </figure>
                  ))}
                </div>
              ))}
            </div>
          );
          default: return null;
        }
      })}
    </Kertas>
  ))}</>);
}
function Pratinjau({ s, onTutup, onUnduh, sibuk }: { s: Surat; onTutup: () => void; onUnduh: (bagikan: boolean) => void; sibuk: boolean }) {
  useOverlay(true, onTutup);
  return (
    <div role="dialog" aria-label="Preview surat" className="fixed inset-0 z-[80] flex flex-col bg-neutral-200 dark:bg-neutral-900">
      <div className="flex items-center gap-2 border-b border-neutral-300 bg-white px-2 pb-2 pt-[calc(env(safe-area-inset-top)+8px)] dark:border-neutral-800 dark:bg-neutral-950">
        <button onClick={onTutup} className="min-h-11 rounded-xl px-3 text-[14px] font-semibold">Tutup</button>
        <span className="min-w-0 flex-1 truncate text-[13px] font-semibold">{namaFileSurat(s)}.docx</span>
      </div>
      <div className="min-h-0 flex-1 overflow-auto p-2">
        <HalamanSurat s={s} />
        <p className="text-center text-[12px] text-neutral-600 dark:text-neutral-400">Gambaran isi file. Di Word, foto diatur dua per halaman.</p>
      </div>
      <div className="grid grid-cols-[1fr_auto] gap-2 border-t border-neutral-300 bg-white px-3 pb-[calc(env(safe-area-inset-bottom)+10px)] pt-2.5 dark:border-neutral-800 dark:bg-neutral-950">
        <button onClick={() => onUnduh(false)} disabled={sibuk} className="min-h-12 rounded-2xl bg-neutral-900 text-[15px] font-bold text-white disabled:opacity-40 dark:bg-white dark:text-neutral-900">{sibuk ? 'Menyiapkan…' : 'Unduh Word'}</button>
        <button onClick={() => onUnduh(true)} disabled={sibuk} className="min-h-12 rounded-2xl bg-[#0F8048] px-4 text-[15px] font-bold text-white disabled:opacity-40">Bagikan</button>
      </div>
    </div>
  );
}

/* ---------- Editor ---------- */
function Editor({ awal, onTutup, onSimpan }: { awal: Surat; onTutup: () => void; onSimpan: (s: Surat) => void }) {
  useOverlay(true, onTutup);
  const [mulai] = useState(() => {
    const d = baca<{ t: number; s: Surat }>(DRAF + awal.id);
    const pakai = !!d?.s && d.s.id === awal.id && (d.s.diubah || '') === (awal.diubah || '') && Date.now() - d.t < 7 * 86_400_000;
    return { s: pakai ? rapikanSurat(d!.s) : awal, dariDraf: pakai };
  });
  const [s, setS] = useState<Surat>(mulai.s);
  const [simpan, setSimpan] = useState<'' | 'menyimpan' | 'tersimpan' | 'gagal'>(awal.diubah && !mulai.dariDraf ? 'tersimpan' : '');
  const [pesan, setPesan] = useState(mulai.dariDraf ? 'Isian yang belum tersimpan dipulihkan dari HP.' : '');
  const [upload, setUpload] = useState('');
  const [unduh, setUnduh] = useState(false);
  const [lihat, setLihat] = useState(false);
  const ubah = useRef(0);
  const kotor = useRef(mulai.dariDraf);
  const terakhir = useRef(s);
  terakhir.current = s;
  const simpanRef = useRef(simpan);
  simpanRef.current = simpan;
  const antre = useRef<Promise<unknown>>(Promise.resolve());
  const t = templateSurat(s.template);

  const ganti = (f: (x: Surat) => Surat) => { setS((x) => sinkronBaris(f(x))); ubah.current++; kotor.current = true; setSimpan(''); };
  const set = <K extends keyof Surat>(k: K, v: Surat[K]) => ganti((x) => ({ ...x, [k]: v }));
  const setData = (k: string, v: string) => ganti((x) => ({ ...x, data: { ...x.data, [k]: v } }));

  useEffect(() => {
    if (simpan === 'tersimpan') { buang(DRAF + s.id); return; }
    if (kotor.current) tulis(DRAF + s.id, { t: Date.now(), s });
  }, [s, simpan]);
  useEffect(() => { tulis(BUKA, { id: s.id, t: Date.now() }); return () => buang(BUKA); }, [s.id]);

  const kirimSekarang = useCallback(async (keepalive: boolean): Promise<Surat | null> => {
    const data = terakhir.current;
    if (!data.data.nama?.trim() && !data.data.app?.trim()) return null;
    setSimpan('menyimpan');
    const n = ubah.current;
    try {
      const body = JSON.stringify({ surat: data });
      const r = await fetch('/api/surat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: keepalive && body.length < 60_000 });
      const j = await r.json().catch(() => null);
      if (!r.ok) throw new Error(j?.error || 'Gagal menyimpan.');
      const hasil = rapikanSurat(j.surat);
      setS((x) => ({ ...x, dibuat: hasil.dibuat, diubah: hasil.diubah, oleh: hasil.oleh }));
      if (n === ubah.current) { kotor.current = false; setSimpan('tersimpan'); } else setSimpan('');
      onSimpan(hasil);
      return hasil;
    } catch (e) { setSimpan('gagal'); setPesan((e as Error).message); return null; }
  }, [onSimpan]);
  const kirim = useCallback((keepalive = false): Promise<Surat | null> => {
    const p = antre.current.then(() => kirimSekarang(keepalive));
    antre.current = p.catch(() => null);
    return p;
  }, [kirimSekarang]);

  useEffect(() => {
    if (simpan !== '') return;
    const x = setTimeout(() => { kirim(); }, 2000);
    return () => clearTimeout(x);
  }, [s, simpan, kirim]);
  useEffect(() => {
    const pergi = () => { if (simpanRef.current === '' || simpanRef.current === 'gagal') kirim(true); };
    const onVis = () => { if (document.visibilityState === 'hidden') pergi(); else if (simpanRef.current === 'gagal') kirim(); };
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('pagehide', pergi);
    return () => { document.removeEventListener('visibilitychange', onVis); window.removeEventListener('pagehide', pergi); };
  }, [kirim]);

  // BA BCP: isian diambil dari Format BCP dengan nama konsumen yang sama
  const [bcps, setBcps] = useState<Bcp[]>([]);
  useEffect(() => { if (s.template === 'ba-bcp') daftarBcp().then(setBcps).catch(() => {}); }, [s.template]);
  const bcp = useMemo(() => (s.data.nama?.trim() ? bcps.find((b) => samaNama(b.nama, s.data.nama || '')) || null : null), [bcps, s.data.nama]);
  const pakaiBcp = (b: Bcp, timpa: boolean, otomatis = false) => {
    const lama = terakhir.current.data;
    const isi = Object.entries(dataBaBcp(b)).filter(([k, v]) => v && v !== (lama[k] || '') && (timpa || !(lama[k] || '').trim()));
    if (!isi.length) { if (!otomatis) setPesan('Isian sudah sama dengan format BCP.'); return; }
    ganti((x) => ({ ...x, data: { ...x.data, ...Object.fromEntries(isi) } }));
    setPesan(`${isi.length} isian diambil dari format BCP ${b.nama}.`);
  };
  const sudahOtoBcp = useRef(false);
  useEffect(() => {
    if (sudahOtoBcp.current || !bcps.length) return;
    sudahOtoBcp.current = true;
    const b = bcps.find((y) => samaNama(y.nama, terakhir.current.data.nama || ''));
    if (b) pakaiBcp(b, false, true);
  }, [bcps]); // eslint-disable-line react-hooks/exhaustive-deps

  const tambahFoto = async (li: number, files: File[]) => {
    const baru: FotoSurat[] = [];
    for (const [i, f] of files.entries()) {
      setUpload(`Mengunggah foto ${i + 1}/${files.length}…`);
      try {
        const k = await kecilkan(f);
        const r = await fetch('/api/banding/foto', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(k) });
        const j = await r.json().catch(() => null);
        if (!r.ok) throw new Error(j?.error || 'gagal');
        baru.push({ id: j.id, ket: '' });
      } catch (e) { setPesan(`Foto ${f.name || i + 1} gagal diunggah${(e as Error).message === 'besar' ? ' (terlalu besar)' : ''}.`); }
    }
    setUpload('');
    if (baru.length) ganti((x) => ({ ...x, lampiran: x.lampiran.map((l, j) => (j === li ? { ...l, foto: [...l.foto, ...baru] } : l)) }));
  };
  const ubahLamp = (li: number, f: (l: Surat['lampiran'][number]) => Surat['lampiran'][number]) =>
    ganti((x) => ({ ...x, lampiran: x.lampiran.map((l, j) => (j === li ? f(l) : l)) }));

  const unduhWord = async (bagikan: boolean) => {
    setUnduh(true); setPesan('');
    try {
      await kirim();
      const x = terakhir.current;
      const semua = x.lampiran.flatMap((l, li) => l.foto.map((f) => ambilFoto(f, li)));
      const fotos = (await Promise.all(semua)).filter((f): f is FotoDocx => !!f);
      if (fotos.length < semua.length) setPesan(`${semua.length - fotos.length} foto tidak bisa dimuat dan tidak ikut di file.`);
      await simpanFile(x, fotos, bagikan);
    } catch { setPesan('File Word gagal dibuat. Coba lagi.'); } finally { setUnduh(false); }
  };

  const a = t.approval;
  const adaKet = a.kolom.some(([k]) => k === 'ket');
  const labelKet = a.kolom.find(([k]) => k === 'ket')?.[1] || 'Ket';
  const isianIsi = t.isian.filter((d) => d.grup === 'isi' && !d.sembunyi);
  const isianData = t.isian.filter((d) => d.grup !== 'isi' && !d.sembunyi);
  const kolomIsian = (d: IsianData, baris?: number) => {
    const v = (baris === undefined ? s.data[d.k] : s.baris?.[baris]?.[d.k]) || '';
    const setV = (x: string) => baris === undefined ? setData(d.k, x)
      : ganti((y) => ({ ...y, baris: (y.baris || []).map((r, j) => (j === baris ? { ...r, [d.k]: x } : r)) }));
    const ubahV = (x: string) => setV(d.jenis === 'uang' ? ribuan(x) : d.besar ? x.toUpperCase() : x);
    return (
      <Isian key={`${baris ?? ''}${d.k}`} label={d.label}>
        {d.jenis === 'tanggal' ? <input type="date" value={v} onChange={(e) => ubahV(e.target.value)} className={input} />
          : d.jenis === 'panjang' ? <textarea value={v} onChange={(e) => ubahV(e.target.value)} rows={2} placeholder={d.ph} aria-label={d.label} className={`${FIELD} py-2.5 leading-relaxed`} />
          : <input value={v} onChange={(e) => ubahV(e.target.value)} placeholder={d.ph} inputMode={d.jenis === 'uang' ? 'numeric' : undefined}
              list={d.saran ? `saran-${d.k}` : undefined} aria-label={baris === undefined ? undefined : `${d.label} ${t.baris?.label || ''} ${baris + 1}`} className={`${input} ${d.k === 'app' || d.k === 'rangka' || d.k === 'mesin' ? 'font-mono' : ''}`} />}
        {d.saran && <datalist id={`saran-${d.k}`}>{d.saran.map((x) => <option key={x} value={x} />)}</datalist>}
      </Isian>
    );
  };
  const adaNama = !!(s.data.nama?.trim() || s.data.app?.trim());
  const nFoto = s.lampiran.reduce((a, l) => a + l.foto.length, 0);
  const status = simpan === 'menyimpan' ? 'Menyimpan…' : simpan === 'tersimpan' ? 'Tersimpan' : simpan === 'gagal' ? 'Gagal tersimpan' : adaNama ? 'Belum tersimpan' : 'Isi nama konsumen dulu';
  const input = `${FIELD} min-h-11`;
  const bernomor = pakaiNomor(t);

  return (
    <div className="px-4 pb-40 pt-3">
      <div className="flex items-center gap-2">
        <button onClick={onTutup} className="flex min-h-11 items-center gap-1 rounded-xl pr-3 text-[14px] font-semibold"><Ico n="left" className="h-5 w-5" sw={2} />Daftar surat</button>
        <span role="status" className={`ml-auto rounded-full px-2.5 py-1 text-[12px] font-semibold ${simpan === 'gagal' ? 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300' : simpan === 'tersimpan' ? 'bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300' : 'bg-neutral-100 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300'}`}>{status}</span>
      </div>
      <p className="mt-1 text-[13px] text-neutral-500">{[t.nama, t.sk].filter(Boolean).join(' · ')}</p>

      <Bagian judul="Kop surat" sub={`${t.perihalDiKop ? `${perihalSurat(s)} · ` : ''}${bernomor ? nomorSurat(s) : isiTeks('{tanggal:panjang}', s)}`}>
        {t.blok.some((b) => b.t === 'kop') && <Isian label="Judul" hint={s.judul.includes('\n') ? 'Satu baris kop per baris.' : undefined}>
          {s.judul.includes('\n')
            ? <textarea value={s.judul} onChange={(e) => set('judul', e.target.value.toUpperCase())} rows={2} aria-label="Judul" className={`${FIELD} py-2.5`} />
            : <input value={s.judul} onChange={(e) => set('judul', e.target.value.toUpperCase())} className={input} />}
        </Isian>}
        <Isian label={t.perihalDiKop ? 'Perihal' : 'Perihal / nama file'} hint={s.perihalOtomatis ? 'Otomatis mengikuti nama konsumen. Ketik untuk mengubah sendiri.' : undefined}>
          <input value={perihalSurat(s)} onChange={(e) => ganti((x) => ({ ...x, perihal: e.target.value, perihalOtomatis: false }))} aria-label="Perihal surat" className={input} />
        </Isian>
        {!s.perihalOtomatis && <button onClick={() => ganti((x) => ({ ...x, perihal: '', perihalOtomatis: true }))} className="mt-1 min-h-10 text-[13px] font-semibold underline">Ikuti nama konsumen lagi</button>}
        {bernomor && <div className="mt-3 grid grid-cols-[5.5rem_1fr] gap-3">
          <Isian label="No. urut"><input value={s.noUrut} onChange={(e) => set('noUrut', e.target.value.replace(/[^0-9A-Za-z.-]/g, ''))} inputMode="numeric" placeholder="308" className={input} /></Isian>
          <Isian label="Kode"><input value={s.kode} onChange={(e) => set('kode', e.target.value.toUpperCase())} className={input} /></Isian>
        </div>}
        <Isian label="Tanggal surat" hint={bernomor ? 'Bulan (romawi) dan tahun nomor surat diambil dari tanggal ini.' : undefined}><input type="date" value={s.tanggal} onChange={(e) => set('tanggal', e.target.value)} className={input} /></Isian>
        {bernomor && <p className="mt-3 rounded-xl bg-neutral-100 px-3 py-2 text-center text-[13px] font-bold dark:bg-neutral-900" aria-label="Nomor surat">{nomorSurat(s)}</p>}
      </Bagian>

      <Bagian judul="Dibuat oleh" sub={`${a.pembuat.nama} · ${a.pembuat.jabatan} · ${s.approval || '–'}`}>
        <div className="flex flex-wrap gap-2">
          {a.status.map((v) => (
            <button key={v || 'kosong'} onClick={() => set('approval', v)} aria-pressed={s.approval === v} className={`min-h-10 rounded-full px-4 text-[13px] font-bold ${s.approval === v ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-900' : 'bg-neutral-100 dark:bg-neutral-800'}`}>{v || 'Kosong'}</button>
          ))}
        </div>
        <div className="grid gap-3">
          <Isian label="Tanggal"><input type="date" value={s.tglApproval} onChange={(e) => set('tglApproval', e.target.value)} className={input} /></Isian>
        </div>
        {adaKet && <Isian label={labelKet}><textarea value={isiTeks(s.ket, s)} onChange={(e) => set('ket', e.target.value)} rows={2} aria-label={labelKet} className={`${FIELD} py-2.5 leading-relaxed`} /></Isian>}
        <p className="mt-3 text-[12px] leading-relaxed text-neutral-500">Baris lain tetap kosong untuk diisi masing-masing: {a.penyetuju.map((p) => `${isiTeks(p.nama, s)} (${isiTeks(p.jabatan, s)})`).join(', ')}.</p>
      </Bagian>

      {isianIsi.length > 0 && (
        <Bagian judul="Isi surat" sub="Bagian kalimat yang berubah tiap konsumen">
          {isianIsi.map((d) => kolomIsian(d))}
        </Bagian>
      )}

      {t.baris && (
        <Bagian judul={`Data ${t.baris.label.toLowerCase()}`} sub={`${(s.baris || []).length} ${t.baris.label.toLowerCase()}${s.data.nama ? ` · ${s.data.nama}` : ''}`}>
          {(s.baris || []).map((_, bi) => (
            <div key={bi} className="mt-4 rounded-2xl border border-neutral-200 p-3 first:mt-0 dark:border-neutral-800">
              <div className="flex items-center">
                <p className="text-[14px] font-bold">{t.baris!.label} {bi + 1}</p>
                {(s.baris || []).length > 1 && (
                  <button onClick={() => { if (window.confirm(`Hapus ${t.baris!.label.toLowerCase()} ${bi + 1}?`)) ganti((y) => ({ ...y, baris: (y.baris || []).filter((__, j) => j !== bi) })); }}
                    aria-label={`Hapus ${t.baris!.label.toLowerCase()} ${bi + 1}`} className="ml-auto flex h-10 w-10 items-center justify-center rounded-xl text-red-700 dark:text-red-400"><Ico n="x" className="h-4 w-4" sw={2.2} /></button>
                )}
              </div>
              {t.baris!.isian.map((d) => kolomIsian(d, bi))}
            </div>
          ))}
          <button onClick={() => ganti((y) => ({ ...y, baris: [...(y.baris || []), barisKosong(t)] }))} className="mt-3 min-h-11 w-full rounded-xl bg-neutral-100 text-[14px] font-semibold dark:bg-neutral-800">+ Tambah {t.baris.label.toLowerCase()}</button>
        </Bagian>
      )}

      {isianData.length > 0 && (
        <Bagian judul="Data konsumen" sub={[s.data.nama, s.data.app].filter(Boolean).join(' · ') || `${isianData.length} isian`}>
          {s.template === 'ba-bcp' && (bcp ? (
            <div className="mb-3 rounded-2xl border border-blue-200 bg-blue-50 p-3 dark:border-blue-900 dark:bg-blue-950/40">
              <p className="text-[13px] font-bold text-blue-900 dark:text-blue-200">Terhubung dengan format BCP</p>
              <p className="mt-0.5 text-[13px] leading-snug text-blue-900/80 dark:text-blue-200/80">{[bcp.nama, bcp.soa, bcp.jenisKonsumen, bcp.mao].filter(Boolean).join(' · ')}</p>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <button onClick={() => pakaiBcp(bcp, false)} className="min-h-10 rounded-xl bg-white text-[13px] font-semibold text-blue-900 dark:bg-blue-900 dark:text-white">Isi yang kosong</button>
                <button onClick={() => pakaiBcp(bcp, true)} className="min-h-10 rounded-xl border border-blue-300 text-[13px] font-semibold text-blue-900 dark:border-blue-800 dark:text-blue-200">Timpa dari BCP</button>
              </div>
            </div>
          ) : !s.data.nama?.trim() && bcps.length > 0 && (
            <div className="mb-3">
              <p className="text-[13px] font-semibold text-neutral-600 dark:text-neutral-300">Ambil dari format BCP</p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {bcps.slice(0, 6).map((b) => <button key={b.id} onClick={() => pakaiBcp(b, true)} className="min-h-9 rounded-full bg-blue-50 px-3 text-[13px] font-semibold text-blue-900 dark:bg-blue-950 dark:text-blue-200">{b.nama}</button>)}
              </div>
            </div>
          ))}
          {isianData.map((d) => kolomIsian(d))}
        </Bagian>
      )}

      <Bagian judul="Lampiran" sub={`${nFoto} foto`}>
        {s.lampiran.map((l, li) => {
          const tetap = li < t.lampiran.length;
          return (
            <div key={li} className="mt-5 first:mt-0">
              <div className="flex items-center gap-2">
                <span className="text-[14px] font-bold">{li + 1}.</span>
                <input value={l.judul} onChange={(e) => ubahLamp(li, (x) => ({ ...x, judul: e.target.value }))} placeholder="Judul lampiran (boleh kosong)" aria-label={`Judul lampiran ${li + 1}`} className={`${input} flex-1 font-bold`} />
                {!tetap && <button onClick={() => ganti((x) => ({ ...x, lampiran: x.lampiran.filter((_, j) => j !== li) }))} aria-label={`Hapus lampiran ${li + 1}`} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-red-700 dark:text-red-400"><Ico n="x" className="h-4 w-4" sw={2.2} /></button>}
              </div>
              <div className="mt-2 grid grid-cols-2 gap-2">
                {l.foto.map((f, i) => (
                  <div key={f.id} className="overflow-hidden rounded-xl border border-neutral-200 dark:border-neutral-800">
                    <a href={urlFoto(f.id)} target="_blank" rel="noreferrer" className="block aspect-[3/4] bg-neutral-100 dark:bg-neutral-900">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={urlFoto(f.id)} alt={f.ket || `Foto lampiran ${li + 1}.${i + 1}`} className="h-full w-full object-contain" loading="lazy" />
                    </a>
                    <div className="flex items-center gap-1 p-1.5">
                      <input value={f.ket} onChange={(e) => ubahLamp(li, (x) => ({ ...x, foto: x.foto.map((y) => (y.id === f.id ? { ...y, ket: e.target.value } : y)) }))} placeholder="Keterangan (opsional)" aria-label={`Keterangan foto lampiran ${li + 1}.${i + 1}`}
                        className="min-h-9 min-w-0 flex-1 rounded-lg bg-neutral-100 px-2 text-[13px] outline-none dark:bg-neutral-900" />
                      <button onClick={() => ubahLamp(li, (x) => ({ ...x, foto: x.foto.filter((y) => y.id !== f.id) }))} aria-label={`Hapus foto lampiran ${li + 1}.${i + 1}`} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-red-700 dark:text-red-400"><Ico n="x" className="h-4 w-4" sw={2.2} /></button>
                    </div>
                  </div>
                ))}
              </div>
              <div className="mt-2 flex gap-2">
                {([['Galeri', false], ['Kamera', true]] as const).map(([lb, cam]) => (
                  <label key={lb} className={`inline-flex min-h-11 flex-1 cursor-pointer items-center justify-center rounded-xl border border-neutral-300 text-[14px] font-semibold dark:border-neutral-700 ${upload ? 'pointer-events-none opacity-50' : ''}`}>
                    + {lb}
                    <input type="file" accept="image/*" multiple={!cam} {...(cam ? { capture: 'environment' as const } : {})} className="sr-only" aria-label={`Tambah foto lampiran ${li + 1} dari ${lb.toLowerCase()}`}
                      onChange={(e) => { const fs = [...(e.target.files || [])]; e.target.value = ''; if (fs.length) tambahFoto(li, fs); }} />
                  </label>
                ))}
              </div>
            </div>
          );
        })}
        {upload && <p role="status" className="mt-2 text-[13px] font-semibold">{upload}</p>}
        <button onClick={() => ganti((x) => ({ ...x, lampiran: [...x.lampiran, { judul: '', foto: [] }] }))} className="mt-4 min-h-11 w-full rounded-xl bg-neutral-100 text-[14px] font-semibold dark:bg-neutral-800">+ Tambah poin lampiran</button>
      </Bagian>

      {pesan && <p role="alert" className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-[13px] text-amber-900 dark:bg-amber-950/60 dark:text-amber-200">{pesan}</p>}

      <div className="fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+64px)] z-30 border-t border-neutral-200 bg-white/95 px-4 py-2.5 backdrop-blur dark:border-neutral-800 dark:bg-neutral-950/95">
        <div className="mx-auto grid max-w-xl grid-cols-[1fr_1fr_auto] gap-2">
          <button onClick={() => setLihat(true)} disabled={!adaNama} className="min-h-12 rounded-2xl border border-neutral-300 text-[15px] font-bold disabled:opacity-40 dark:border-neutral-700">Preview</button>
          <button onClick={() => unduhWord(false)} disabled={unduh || !adaNama} className="min-h-12 rounded-2xl bg-neutral-900 text-[15px] font-bold text-white disabled:opacity-40 dark:bg-white dark:text-neutral-900">{unduh ? 'Menyiapkan…' : 'Unduh Word'}</button>
          <button onClick={() => unduhWord(true)} disabled={unduh || !adaNama} aria-label="Bagikan Word" className="min-h-12 rounded-2xl bg-[#0F8048] px-4 text-[15px] font-bold text-white disabled:opacity-40">Bagikan</button>
        </div>
      </div>
      {lihat && <Pratinjau s={s} sibuk={unduh} onTutup={() => setLihat(false)} onUnduh={(bg) => unduhWord(bg)} />}
    </div>
  );
}

/* ---------- Halaman ---------- */
export default function SuratPage({ akun, reloadKey = 0 }: { akun: Akun; reloadKey?: number }) {
  void akun;
  const [list, setList] = useState<Surat[] | null>(null);
  const [err, setErr] = useState('');
  const [buka, setBuka] = useState<Surat | null>(null);
  const [entList, setEntList] = useState<Entertain[]>([]);
  const [bukaEnt, setBukaEnt] = useState<Entertain | null>(null);

  const muat = useCallback(async () => {
    setErr('');
    try {
      const [r, re] = await Promise.all([fetch('/api/surat', { cache: 'no-store' }), fetch('/api/entertain', { cache: 'no-store' }).catch(() => null)]);
      const j = await r.json().catch(() => null);
      if (!r.ok) throw new Error(j?.error || 'Gagal memuat.');
      const je = re && re.ok ? await re.json().catch(() => null) : null;
      setEntList((je?.list || []).map(rapikanEntertain));
      setList((j.list || []).map(rapikanSurat));
    } catch (e) { setErr((e as Error).message); setList([]); }
  }, []);
  useEffect(() => { muat(); }, [muat, reloadKey]);

  // Halaman dimuat ulang saat surat masih terbuka → buka lagi (termasuk draf yang belum sampai server)
  const pulih = useRef(false);
  useEffect(() => {
    if (pulih.current || list === null) return;
    pulih.current = true;
    // Dari Format BCP ("Buat BA BCP"): buka BA BCP konsumen itu, atau buat baru dengan isiannya
    let dariBcp: Record<string, string> | null = null;
    try { dariBcp = JSON.parse(sessionStorage.getItem(KUNCI_BA_BCP) || 'null'); sessionStorage.removeItem(KUNCI_BA_BCP); } catch { /* abaikan */ }
    if (dariBcp?.nama) {
      const ada = list.find((y) => y.template === 'ba-bcp' && samaNama(y.data.nama || '', dariBcp!.nama));
      if (ada) setBuka(ada);
      else {
        const b = suratBaru('ba-bcp', { id: idSuratBaru(), tanggal: todayJkt() });
        setBuka({ ...b, data: { ...b.data, ...Object.fromEntries(Object.entries(dariBcp).filter(([, v]) => v)) } });
      }
      return;
    }
    const x = suratTerbuka();
    if (!x) return;
    if (x.id.startsWith('ent_')) {
      const e = entList.find((y) => y.id === x.id) || (() => { const d = bacaDrafEnt(x.id); return d ? rapikanEntertain({ ...d, diubah: '' }) : null; })();
      if (e) setBukaEnt(e); else buang(BUKA);
      return;
    }
    const ada = list.find((y) => y.id === x.id);
    const draf = baca<{ s: Surat }>(DRAF + x.id);
    if (ada) setBuka(ada); else if (draf?.s) setBuka(rapikanSurat({ ...draf.s, diubah: '' })); else buang(BUKA);
  }, [list, entList]);

  const simpanLokal = useCallback((s: Surat) => setList((l) => [s, ...(l || []).filter((x) => x.id !== s.id)]), []);
  const hapus = async (s: Surat) => {
    if (!window.confirm(`Hapus surat ${perihalSurat(s)}?`)) return;
    const r = await fetch(`/api/surat?id=${encodeURIComponent(s.id)}`, { method: 'DELETE' });
    if (r.ok) setList((l) => (l || []).filter((x) => x.id !== s.id)); else window.alert((await r.json().catch(() => null))?.error || 'Gagal menghapus. Coba lagi.');
  };
  const noBerikut = () => {
    const n = Math.max(0, parseInt(noUrutBerikut(list || []), 10) - 1 || 0, ...entList.map((x) => parseInt(x.noUrut, 10)).filter((v) => Number.isFinite(v)));
    return n ? String(n + 1) : '';
  };
  const baru = (template: string) => {
    const contoh = list?.find((x) => x.template === template);
    setBuka(suratBaru(template, { id: idSuratBaru(), tanggal: todayJkt(), noUrut: pakaiNomor(templateSurat(template)) ? noBerikut() : '', kode: contoh?.kode || KODE_SURAT }));
  };
  const baruEnt = () => {
    const contoh = entList[0];
    const hari = todayJkt();
    const e = entertainBaru({ id: idEntBaru(), tanggal: hari, noUrut: noBerikut(), perjamuan: [perjamuanKosong(hari)] });
    // Pakai lagi data yang biasanya sama dari form sebelumnya (rekening, approver, FPD)
    if (contoh) Object.assign(e, { kode: contoh.kode, pengaju: contoh.pengaju, cabang: contoh.cabang, rekening: contoh.rekening,
      approval: contoh.approval.map((a, i) => (i === 0 ? { ...a, tgl: hari } : { ...a, status: '', tgl: '' })),
      aop: { ...e.aop, perihal: contoh.aop.perihal, beban: contoh.aop.beban, aopTahun: contoh.aop.aopTahun || e.aop.aopTahun, aopTerpakai: contoh.aop.aopTerpakai || e.aop.aopTerpakai, danaAnggaran: contoh.aop.danaAnggaran || e.aop.danaAnggaran, disiapkan: contoh.aop.disiapkan.map((a, i) => ({ ...a, tgl: i === 0 ? hari : '' })) },
      fpd: { ...contoh.fpd, nomor: '', pembayaran: '', proses: 0, dibuat: { ...contoh.fpd.dibuat, tgl: hari } } });
    else { e.approval[0].tgl = hari; e.aop.disiapkan[0].tgl = hari; e.fpd.dibuat.tgl = hari; }
    setBukaEnt(e);
  };
  const hapusEnt = async (e: Entertain) => {
    if (!window.confirm(`Hapus form entertain ${nomorIM(e)}?`)) return;
    const r = await fetch(`/api/entertain?id=${encodeURIComponent(e.id)}`, { method: 'DELETE' });
    if (r.ok) setEntList((l) => l.filter((x) => x.id !== e.id)); else window.alert((await r.json().catch(() => null))?.error || 'Gagal menghapus. Coba lagi.');
  };
  const simpanEnt = useCallback((e: Entertain) => setEntList((l) => [e, ...l.filter((x) => x.id !== e.id)]), []);

  if (bukaEnt) return <EditorEntertain key={bukaEnt.id} awal={bukaEnt} semua={entList} onTutup={() => { buang(BUKA); setBukaEnt(null); muat(); }} onSimpan={simpanEnt} />;
  if (buka) return <Editor key={buka.id} awal={buka} onTutup={() => { buang(BUKA); setBuka(null); muat(); }} onSimpan={simpanLokal} />;

  return (
    <div className="px-4 pb-10 pt-4">
      <section className="rounded-3xl bg-neutral-900 p-5 text-white">
        <p className="text-[13px] font-bold uppercase tracking-wide text-neutral-400">Surat IM · Berita acara</p>
        <p className="mt-1 text-[15px] leading-snug text-neutral-200">Pilih template SK, isi data konsumen & foto lampiran. Isi SK tetap, hasilnya file Word siap kirim.</p>
      </section>
      <p className="mt-6 text-[15px] font-bold">Buat surat baru</p>
      <ul className="mt-2 space-y-2">
        {TEMPLATE_SURAT.map((t) => (
          <li key={t.id}>
            <button onClick={() => baru(t.id)} className="flex min-h-16 w-full items-center gap-3 rounded-2xl border border-neutral-200 px-4 py-3 text-left active:bg-neutral-50 dark:border-neutral-800 dark:active:bg-neutral-900">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-neutral-100 text-[20px] font-bold dark:bg-neutral-800">+</span>
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-bold">{t.nama}</span>
                <span className="block text-[12px] text-neutral-500">{t.ringkas}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      <button onClick={baruEnt} className="mt-2 flex min-h-16 w-full items-center gap-3 rounded-2xl border border-neutral-200 px-4 py-3 text-left active:bg-neutral-50 dark:border-neutral-800 dark:active:bg-neutral-900">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-neutral-100 text-[20px] font-bold dark:bg-neutral-800">+</span>
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-bold">Form entertain</span>
          <span className="block text-[12px] text-neutral-500">F-384 + Konfirmasi Saldo AOP + FPD, sekali isi jadi file Excel siap kirim (AOP per tempat & waktu)</span>
        </span>
      </button>
      <p className="mt-2 text-[12px] text-neutral-500">Kirim contoh surat lain untuk ditambahkan sebagai template.</p>

      {entList.length > 0 && (<>
        <p className="mt-6 text-[15px] font-bold">Form entertain tersimpan</p>
        <ul className="mt-2 overflow-hidden rounded-2xl border border-neutral-200 dark:border-neutral-800">
          {entList.map((e) => (
            <li key={e.id} className="flex items-center border-b border-neutral-200 last:border-0 dark:border-neutral-800">
              <button onClick={() => setBukaEnt(e)} className="flex min-h-16 min-w-0 flex-1 flex-col justify-center px-4 py-2 text-left active:bg-neutral-50 dark:active:bg-neutral-900">
                <span className="truncate text-[15px] font-bold">{ringkasEnt(e)}</span>
                <span className="truncate text-[12px] text-neutral-500">{[nomorIM(e), rupiah(totalEnt(e)), `${e.foto.nota.length + e.foto.dokumentasi.length} foto`].join(' · ')}</span>
              </button>
              <button onClick={() => hapusEnt(e)} aria-label={`Hapus form entertain ${nomorIM(e)}`} className="flex h-12 w-12 shrink-0 items-center justify-center text-neutral-400"><Ico n="x" className="h-4 w-4" sw={2} /></button>
            </li>
          ))}
        </ul>
      </>)}

      <p className="mt-6 text-[15px] font-bold">Surat tersimpan</p>
      {err && <p className="mt-2 text-[13px] text-red-700 dark:text-red-300">{err}</p>}
      {list === null ? <p className="mt-2 text-[13px] text-neutral-500">Memuat…</p> : !list.length ? (
        <p className="mt-2 text-[14px] text-neutral-500">Belum ada surat.</p>
      ) : (
        <ul className="mt-2 overflow-hidden rounded-2xl border border-neutral-200 dark:border-neutral-800">
          {list.map((s) => (
            <li key={s.id} className="flex items-center border-b border-neutral-200 last:border-0 dark:border-neutral-800">
              <button onClick={() => setBuka(s)} className="flex min-h-16 min-w-0 flex-1 flex-col justify-center px-4 py-2 text-left active:bg-neutral-50 dark:active:bg-neutral-900">
                <span className="truncate text-[15px] font-bold">{s.data.nama || '(tanpa nama)'}</span>
                <span className="truncate text-[12px] text-neutral-500">{[templateSurat(s.template).nama, pakaiNomor(templateSurat(s.template)) ? nomorSurat(s) : isiTeks('{tanggal:panjang}', s), `${s.lampiran.reduce((a, l) => a + l.foto.length, 0)} foto`].join(' · ')}</span>
              </button>
              <button onClick={() => hapus(s)} aria-label={`Hapus surat ${s.data.nama}`} className="flex h-12 w-12 shrink-0 items-center justify-center text-neutral-400"><Ico n="x" className="h-4 w-4" sw={2} /></button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
