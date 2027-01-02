'use client';
// Alat PDF serba guna, semuanya diproses di HP (file konsumen tidak diunggah ke mana pun):
// perjelas foto (filter scan), JPG → PDF, gabung, PDF → JPG, pisah, putar, kompres, buka password, kecilkan JPG.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { buatPdfFoto } from '../../lib/pdf-foto';
import { ambilHalaman, bukaPdf, gabungPdf, muatPdfLib, PdfTerkunci, pdfDariRender, putarHalaman, renderJpeg, thumbnail } from './pdf-alat';
import { keJpeg } from './PdfSurvey';
import FilterFoto, { FILTER_AWAL, terapkanFilter, type PilihanFilter } from './FilterFoto';
import { PilihCaraSimpan, kirimFile } from './cara-simpan';
import { FIELD } from './form';
import { Ico } from './parts';
import { useOverlay } from '../overlay';

type Alat = 'perjelas' | 'jpg2pdf' | 'gabung' | 'pdf2jpg' | 'pisah' | 'putar' | 'kompres' | 'kecilJpg' | 'buka';
const ALAT: { k: Alat; judul: string; sub: string; ikon: string; warna: string }[] = [
  { k: 'perjelas', judul: 'Perjelas foto', sub: 'Filter scan: kertas putih, tulisan tajam', ikon: '✨', warna: 'bg-yellow-50 text-yellow-900 dark:bg-yellow-950/40 dark:text-yellow-200' },
  { k: 'jpg2pdf', judul: 'JPG ke PDF', sub: 'Foto jadi 1 PDF', ikon: '🖼️', warna: 'bg-rose-50 text-rose-800 dark:bg-rose-950/40 dark:text-rose-200' },
  { k: 'gabung', judul: 'Gabung PDF', sub: 'Beberapa PDF jadi 1', ikon: '🗂️', warna: 'bg-violet-50 text-violet-800 dark:bg-violet-950/40 dark:text-violet-200' },
  { k: 'pdf2jpg', judul: 'PDF ke JPG', sub: 'Halaman jadi foto', ikon: '📷', warna: 'bg-sky-50 text-sky-800 dark:bg-sky-950/40 dark:text-sky-200' },
  { k: 'pisah', judul: 'Pisah PDF', sub: 'Ambil halaman tertentu', ikon: '✂️', warna: 'bg-orange-50 text-orange-800 dark:bg-orange-950/40 dark:text-orange-200' },
  { k: 'putar', judul: 'Putar PDF', sub: 'Halaman miring / terbalik', ikon: '🔄', warna: 'bg-blue-50 text-blue-800 dark:bg-blue-950/40 dark:text-blue-200' },
  { k: 'kompres', judul: 'Kecilkan PDF', sub: 'Ukuran file lebih kecil', ikon: '🗜️', warna: 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200' },
  { k: 'kecilJpg', judul: 'Kecilkan JPG', sub: 'Foto di bawah batas KB', ikon: '🪶', warna: 'bg-amber-50 text-amber-900 dark:bg-amber-950/40 dark:text-amber-200' },
  { k: 'buka', judul: 'Buka password', sub: 'Hapus password PDF', ikon: '🔓', warna: 'bg-indigo-50 text-indigo-800 dark:bg-indigo-950/40 dark:text-indigo-200' },
];

const mb = (n: number) => (n < 1_048_576 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1_048_576).toLocaleString('id-ID', { maximumFractionDigits: 1 })} MB`);
const dasar = (nama: string) => nama.replace(/\.pdf$/i, '').replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'PDF';
const filePdf = (bytes: Uint8Array, nama: string) => new File([bytes.buffer as ArrayBuffer], `${nama}.pdf`, { type: 'application/pdf' });
const pesanError = (e: unknown) => (e instanceof PdfTerkunci ? e.message : (e as Error)?.message || 'Gagal memproses PDF. Coba lagi.');

/* ---------- Kualitas: Normal / Maks 10 MB ---------- */
// "Maks 10 MB": PDF di atas 10 MB dibuat ulang dengan resolusi & kualitas yang diturunkan bertahap sampai muat.
// Pilihan disimpan di HP ini, sama seperti cara simpan.
const KUNCI_KUALITAS = 'pdf-kualitas';
const MAKS_10_MB = 10 * 1024 * 1024;
const LANGKAH_MAKS = [{ skala: 2, q: 0.85 }, { skala: 1.6, q: 0.7 }, { skala: 1.4, q: 0.6 }, { skala: 1.2, q: 0.5 }, { skala: 1, q: 0.4 }] as const;
const bacaMaks10 = () => { try { return localStorage.getItem(KUNCI_KUALITAS) === 'maks10'; } catch { return false; } };
function PilihKualitas() {
  const [maks, setMaks] = useState(false);
  useEffect(() => { setMaks(bacaMaks10()); }, []);
  const pilih = (v: boolean) => { setMaks(v); try { localStorage.setItem(KUNCI_KUALITAS, v ? 'maks10' : 'normal'); } catch { /* penyimpanan dimatikan: berlaku sampai halaman ditutup */ } };
  return (
    <div className="flex flex-wrap items-center gap-2 text-[13px]">
      <span className="text-neutral-500 dark:text-neutral-400">Kualitas:</span>
      <div role="radiogroup" aria-label="Kualitas PDF" className="flex rounded-xl bg-neutral-100 p-0.5 dark:bg-neutral-900">
        {([[false, 'Normal'], [true, 'Maks 10 MB']] as const).map(([v, l]) => (
          <button key={l} role="radio" aria-checked={maks === v} onClick={() => pilih(v)}
            className={`min-h-9 rounded-[10px] px-3 font-semibold ${maks === v ? 'bg-white text-neutral-900 shadow-sm dark:bg-neutral-800 dark:text-white' : 'text-neutral-500 dark:text-neutral-400'}`}>{l}</button>
        ))}
      </div>
    </div>
  );
}
async function kecilkanKeMaks(file: File, progres: (s: string) => void): Promise<File> {
  if (file.size <= MAKS_10_MB || file.type !== 'application/pdf') return file;
  const { doc } = await bukaPdf(file);
  const nama = dasar(file.name);
  let terkecil = Infinity;
  for (const t of LANGKAH_MAKS) {
    const bytes = await pdfDariRender(doc, t.skala, t.q, nama, progres);
    if (bytes.length <= MAKS_10_MB) return filePdf(bytes, nama);
    terkecil = Math.min(terkecil, bytes.length);
  }
  throw new Error(`${file.name} masih ${mb(terkecil)} walau kualitas paling rendah. Coba pisah jadi beberapa PDF.`);
}
// Kirim PDF hasil. Mode Maks 10 MB: PDF yang kebesaran diperkecil dulu. Mengembalikan file yang benar-benar dikirim.
async function kirimPdf(files: File[], set: (s: string) => void): Promise<File[]> {
  const siap: File[] = [];
  if (bacaMaks10()) for (const f of files) siap.push(await kecilkanKeMaks(f, set));
  else siap.push(...files);
  set('');
  await kirimFile(siap);
  return siap;
}

/* ---------- Bagian bersama ---------- */
function Kotak({ children }: { children: ReactNode }) {
  return <section className="mt-3 rounded-2xl border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-950">{children}</section>;
}
function PilihFile({ label, accept, multiple, onPilih, sibuk, aria }: { label: string; accept: string; multiple?: boolean; onPilih: (f: File[]) => void; sibuk?: boolean; aria: string }) {
  return (
    <label className={`inline-flex min-h-12 w-full cursor-pointer items-center justify-center rounded-xl border-2 border-dashed border-neutral-300 text-[14px] font-semibold dark:border-neutral-700 ${sibuk ? 'pointer-events-none opacity-50' : ''}`}>
      {label}
      <input type="file" accept={accept} multiple={multiple} className="sr-only" aria-label={aria}
        onChange={(e) => { const fs = [...(e.target.files || [])]; e.target.value = ''; if (fs.length) onPilih(fs); }} />
    </label>
  );
}
function Status({ sibuk, pesan }: { sibuk: string; pesan: string }) {
  if (!sibuk && !pesan) return null;
  return <p role="status" className="mt-3 rounded-xl bg-neutral-100 px-3 py-2 text-[13px] leading-snug dark:bg-neutral-900">{sibuk || pesan}</p>;
}
function Tombol({ children, onClick, disabled, utama = true }: { children: ReactNode; onClick: () => void; disabled?: boolean; utama?: boolean }) {
  return (
    <button onClick={onClick} disabled={disabled}
      className={`mt-3 min-h-12 w-full rounded-xl px-3 text-[15px] font-bold disabled:opacity-40 ${utama ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-900' : 'border border-neutral-300 dark:border-neutral-700'}`}>{children}</button>
  );
}
function Urutan<T extends { id: string }>({ list, setList, label, sibuk }: { list: T[]; setList: (f: (x: T[]) => T[]) => void; label: (it: T) => ReactNode; sibuk: boolean }) {
  const geser = (i: number, d: -1 | 1) => setList((x) => { const y = [...x]; const j = i + d; if (j < 0 || j >= y.length) return x; [y[i], y[j]] = [y[j], y[i]]; return y; });
  return (
    <ol className="mt-3 space-y-1.5">
      {list.map((it, i) => (
        <li key={it.id} className="flex items-center gap-2 rounded-xl bg-neutral-100 px-2 py-1.5 dark:bg-neutral-900">
          <span className="w-5 shrink-0 text-center text-[12px] font-bold text-neutral-500">{i + 1}</span>
          <span className="min-w-0 flex-1">{label(it)}</span>
          <button onClick={() => geser(i, -1)} disabled={i === 0 || sibuk} aria-label={`Naikkan nomor ${i + 1}`} className="h-9 w-8 rounded-lg text-[16px] disabled:opacity-25">↑</button>
          <button onClick={() => geser(i, 1)} disabled={i === list.length - 1 || sibuk} aria-label={`Turunkan nomor ${i + 1}`} className="h-9 w-8 rounded-lg text-[16px] disabled:opacity-25">↓</button>
          <button onClick={() => setList((x) => x.filter((y) => y.id !== it.id))} disabled={sibuk} aria-label={`Hapus nomor ${i + 1}`} className="h-9 w-8 rounded-lg text-[15px] text-red-700 disabled:opacity-25 dark:text-red-400">✕</button>
        </li>
      ))}
    </ol>
  );
}
const idAcak = (i: number) => `${Date.now()}-${i}-${Math.random().toString(36).slice(2, 7)}`;

/* ---------- PDF yang dibuka + gambar kecil halamannya ---------- */
type Dibuka = { file: File; doc: Awaited<ReturnType<typeof bukaPdf>>['doc']; password?: string };
function useBukaPdf() {
  const [pdf, setPdf] = useState<Dibuka | null>(null);
  const [thumbs, setThumbs] = useState<string[]>([]);
  const [sibuk, setSibuk] = useState('');
  const [pesan, setPesan] = useState('');
  const versi = useRef(0);
  const buka = async (file: File) => {
    setPesan(''); setSibuk(`Membuka ${file.name}…`);
    const v = ++versi.current;
    try {
      const r = await bukaPdf(file);
      setPdf({ file, doc: r.doc, password: r.password }); setThumbs([]); setSibuk('');
      for (let n = 1; n <= r.doc.numPages && v === versi.current; n++) {
        const t = await thumbnail(r.doc, n).catch(() => '');
        if (v === versi.current) setThumbs((x) => [...x, t]);
      }
    } catch (e) { setSibuk(''); setPesan(pesanError(e)); }
  };
  const tutup = () => { versi.current++; setPdf(null); setThumbs([]); setPesan(''); };
  return { pdf, thumbs, buka, tutup, sibuk, setSibuk, pesan, setPesan };
}
function InfoPdf({ pdf, onGanti }: { pdf: Dibuka; onGanti: () => void }) {
  return (
    <div className="flex items-center gap-2 rounded-xl bg-neutral-100 px-3 py-2 dark:bg-neutral-900">
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13px] font-semibold">{pdf.file.name}</span>
        <span className="block text-[12px] text-neutral-500">{pdf.doc.numPages} halaman · {mb(pdf.file.size)}{pdf.password ? ' · berpassword' : ''}</span>
      </span>
      <button onClick={onGanti} className="min-h-9 rounded-lg px-2 text-[13px] font-semibold underline">Ganti</button>
    </div>
  );
}
function Halaman({ thumbs, n, pilih, onTap, putar, label }: { thumbs: string[]; n: number; pilih?: Set<number>; onTap: (i: number) => void; putar?: number[]; label: (i: number) => string }) {
  return (
    <div className="mt-3 grid grid-cols-3 gap-2">
      {Array.from({ length: n }, (_, i) => {
        const on = pilih?.has(i);
        return (
          <button key={i} onClick={() => onTap(i)} aria-pressed={pilih ? on : undefined} aria-label={label(i)}
            className={`relative flex aspect-[3/4] items-center justify-center overflow-hidden rounded-lg border-2 bg-neutral-100 dark:bg-neutral-900 ${on ? 'border-neutral-900 dark:border-white' : 'border-transparent'}`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {thumbs[i] ? <img src={thumbs[i]} alt="" className="max-h-full max-w-full transition-transform" style={{ transform: putar?.[i] ? `rotate(${putar[i]}deg)` : undefined }} />
              : <span className="text-[11px] text-neutral-400">…</span>}
            <span className={`absolute left-1 top-1 rounded-md px-1.5 text-[11px] font-bold ${on ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-900' : 'bg-black/55 text-white'}`}>{i + 1}{on ? ' ✓' : ''}</span>
            {putar && <span className="absolute bottom-1 right-1 rounded-md bg-black/55 px-1.5 text-[12px] text-white">↻{putar[i] ? ` ${putar[i]}°` : ''}</span>}
          </button>
        );
      })}
    </div>
  );
}

/* ---------- Perjelas foto (filter scan) ---------- */
type FotoJelas = { id: string; nama: string; asli: Blob; blob: Blob; w: number; h: number; url: string; filter: PilihanFilter };
function PerjelasFoto() {
  const [list, setList] = useState<FotoJelas[]>([]);
  const [pilih, setPilih] = useState<FotoJelas | null>(null);
  const [sibuk, setSibuk] = useState('');
  const [pesan, setPesan] = useState('');
  const semua = useRef<FotoJelas[]>([]);
  semua.current = list;
  useEffect(() => () => semua.current.forEach((f) => URL.revokeObjectURL(f.url)), []);
  // Foto baru langsung diberi filter Ajaib; ketuk fotonya untuk ganti filter / kekuatan
  const tambah = async (files: File[]) => {
    setPesan('');
    for (const [i, f] of files.entries()) {
      setSibuk(`Memperjelas foto ${i + 1}/${files.length}…`);
      try {
        const asli = (await keJpeg(f, 2600, 0.92)).blob;
        const j = await terapkanFilter(asli, FILTER_AWAL.f, FILTER_AWAL.kuat);
        const baru = { id: idAcak(i), nama: f.name.replace(/\.[^.]+$/, '') || `Foto ${i + 1}`, asli, ...j, url: URL.createObjectURL(j.blob), filter: FILTER_AWAL };
        setList((x) => [...x, baru]);
      } catch { setPesan(`${f.name} tidak bisa dibaca.`); }
    }
    setSibuk('');
  };
  const ganti = async (f: FotoJelas, p: PilihanFilter, ke: boolean) => {
    setPilih(null);
    const t = ke ? list : [f];
    for (const [i, x] of t.entries()) {
      setSibuk(`Memperjelas foto ${i + 1}/${t.length}…`);
      try {
        const j = await terapkanFilter(x.asli, p.f, p.kuat);
        const url = URL.createObjectURL(j.blob);
        setList((l) => l.map((y) => { if (y.id !== x.id) return y; URL.revokeObjectURL(y.url); return { ...y, ...j, url, filter: p }; }));
      } catch { setPesan(`${x.nama} gagal diproses.`); }
    }
    setSibuk('');
  };
  const hapus = (id: string) => setList((x) => x.filter((y) => { if (y.id === id) URL.revokeObjectURL(y.url); return y.id !== id; }));
  const namaAman = (s: string) => s.replace(/[\\/:*?"<>|]+/g, ' ').trim();
  const simpanJpg = async () => {
    setPesan('');
    await kirimFile(list.map((f) => new File([f.blob], `${namaAman(f.nama)} - jelas.jpg`, { type: 'image/jpeg' })));
    setPesan(`${list.length} foto siap.`);
  };
  const jadiPdf = async () => {
    setPesan(''); setSibuk('Membuat PDF…');
    try {
      const hal = await Promise.all(list.map(async (f) => ({ jpeg: new Uint8Array(await f.blob.arrayBuffer()), w: f.w, h: f.h })));
      const judul = dasar(`${namaAman(list[0].nama)} - jelas`);
      const [siap] = await kirimPdf([filePdf(buatPdfFoto(hal, judul), judul)], setSibuk);
      setPesan(`PDF siap: ${siap.name} (${mb(siap.size)}, ${list.length} halaman).`);
    } catch (e) { setSibuk(''); setPesan(pesanError(e)); }
  };
  return (
    <Kotak>
      <div className="flex gap-2">
        <div className="flex-1"><PilihFile label="+ Galeri" accept="image/*" multiple onPilih={tambah} sibuk={!!sibuk} aria="Pilih foto dari galeri untuk diperjelas" /></div>
        <label className={`inline-flex min-h-12 flex-1 cursor-pointer items-center justify-center rounded-xl border-2 border-dashed border-neutral-300 text-[14px] font-semibold dark:border-neutral-700 ${sibuk ? 'pointer-events-none opacity-50' : ''}`}>
          + Kamera
          <input type="file" accept="image/*" capture="environment" className="sr-only" aria-label="Ambil foto dengan kamera untuk diperjelas"
            onChange={(e) => { const fs = [...(e.target.files || [])]; e.target.value = ''; if (fs.length) tambah(fs); }} />
        </label>
      </div>
      {list.length > 0 ? (<>
        <div className="mt-3 grid grid-cols-2 gap-2">
          {list.map((f, i) => (
            <div key={f.id} className="relative overflow-hidden rounded-xl border border-neutral-200 dark:border-neutral-800">
              <button onClick={() => setPilih(f)} disabled={!!sibuk} aria-label={`Atur filter foto ${i + 1}`} className="block w-full">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={f.url} alt="" className="aspect-[4/3] w-full bg-neutral-100 object-contain dark:bg-neutral-900" />
                <span className="block min-h-10 px-2 py-2.5 text-[13px] font-semibold">Atur filter</span>
              </button>
              <button onClick={() => hapus(f.id)} disabled={!!sibuk} aria-label={`Hapus foto ${i + 1}`} className="absolute right-1 top-1 flex h-9 w-9 items-center justify-center rounded-full bg-black/60 text-white"><Ico n="x" className="h-4 w-4" sw={2.4} /></button>
            </div>
          ))}
        </div>
        <Tombol onClick={simpanJpg} disabled={!!sibuk}>Simpan {list.length} foto (JPG)</Tombol>
        <Tombol onClick={jadiPdf} disabled={!!sibuk} utama={false}>Jadikan 1 PDF</Tombol>
      </>) : <p className="mt-2 text-[12px] leading-snug text-neutral-500">Foto langsung diperjelas dengan filter Ajaib. Ketuk fotonya untuk ganti filter atau kekuatannya.</p>}
      <Status sibuk={sibuk} pesan={pesan} />
      {pilih && <FilterFoto asli={pilih.asli} awal={pilih.filter} jumlah={list.length} onClose={() => setPilih(null)} onPakai={(p, ke) => ganti(pilih, p, ke)} />}
    </Kotak>
  );
}

/* ---------- 1. JPG → PDF ---------- */
type Foto = { id: string; nama: string; blob: Blob; w: number; h: number; url: string };
function JpgKePdf() {
  const [list, setList] = useState<Foto[]>([]);
  const [nama, setNama] = useState('');
  const [hemat, setHemat] = useState(false);
  const [sibuk, setSibuk] = useState('');
  const [pesan, setPesan] = useState('');
  const semua = useRef<Foto[]>([]);
  semua.current = list;
  useEffect(() => () => semua.current.forEach((f) => URL.revokeObjectURL(f.url)), []);
  const tambah = async (files: File[]) => {
    setPesan('');
    const baru: Foto[] = [];
    for (const [i, f] of files.entries()) {
      setSibuk(`Menyiapkan foto ${i + 1}/${files.length}…`);
      try { const j = await keJpeg(f, hemat ? 1280 : 1700, hemat ? 0.7 : 0.8); baru.push({ id: idAcak(i), nama: f.name, ...j, url: URL.createObjectURL(j.blob) }); }
      catch { setPesan(`${f.name} tidak bisa dibaca.`); }
    }
    setSibuk(''); setList((x) => [...x, ...baru]);
  };
  const buat = async () => {
    setPesan(''); setSibuk('Membuat PDF…');
    try {
      const hal = await Promise.all(list.map(async (f) => ({ jpeg: new Uint8Array(await f.blob.arrayBuffer()), w: f.w, h: f.h })));
      const judul = nama.trim() || `Foto ${new Date().toLocaleDateString('id-ID').replace(/\//g, '-')}`;
      const file = filePdf(buatPdfFoto(hal, judul), dasar(judul));
      const [siap] = await kirimPdf([file], setSibuk);
      setPesan(`PDF siap: ${siap.name} (${mb(siap.size)}, ${list.length} halaman).`);
    } catch (e) { setSibuk(''); setPesan(pesanError(e)); }
  };
  return (
    <Kotak>
      <div className="flex gap-2">
        <div className="flex-1"><PilihFile label="+ Galeri" accept="image/*" multiple onPilih={tambah} sibuk={!!sibuk} aria="Pilih foto dari galeri" /></div>
        <label className={`inline-flex min-h-12 flex-1 cursor-pointer items-center justify-center rounded-xl border-2 border-dashed border-neutral-300 text-[14px] font-semibold dark:border-neutral-700 ${sibuk ? 'pointer-events-none opacity-50' : ''}`}>
          + Kamera
          <input type="file" accept="image/*" capture="environment" className="sr-only" aria-label="Ambil foto dengan kamera"
            onChange={(e) => { const fs = [...(e.target.files || [])]; e.target.value = ''; if (fs.length) tambah(fs); }} />
        </label>
      </div>
      <div className="mt-2 flex items-center gap-2 text-[13px]">
        <span className="text-neutral-500">Kualitas</span>
        {([[false, 'Jelas'], [true, 'Hemat kuota']] as const).map(([v, l]) => (
          <button key={l} onClick={() => setHemat(v)} aria-pressed={hemat === v} className={`min-h-9 rounded-full px-3 font-semibold ${hemat === v ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-900' : 'bg-neutral-100 dark:bg-neutral-800'}`}>{l}</button>
        ))}
      </div>
      {list.length > 0 && (<>
        <Urutan list={list} setList={setList} sibuk={!!sibuk} label={(f) => (
          <span className="flex items-center gap-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={f.url} alt="" className="h-10 w-10 shrink-0 rounded-md object-cover" />
            <span className="truncate text-[13px]">{f.nama}</span>
          </span>
        )} />
        <input value={nama} onChange={(e) => setNama(e.target.value)} placeholder="Nama file (opsional)" aria-label="Nama file PDF" className={`${FIELD} mt-3 min-h-11`} />
        <Tombol onClick={buat} disabled={!!sibuk}>Buat PDF ({list.length} foto)</Tombol>
      </>)}
      <Status sibuk={sibuk} pesan={pesan} />
    </Kotak>
  );
}

/* ---------- 2. Gabung PDF ---------- */
type ItemPdf = { id: string; file: File };
function GabungPdf() {
  const [list, setList] = useState<ItemPdf[]>([]);
  const [nama, setNama] = useState('');
  const [sibuk, setSibuk] = useState('');
  const [pesan, setPesan] = useState('');
  const gabung = async () => {
    setPesan('');
    try {
      const judul = nama.trim() || `${dasar(list[0].file.name)} - gabungan`;
      const file = filePdf(await gabungPdf(list.map((x) => ({ file: x.file })), judul, setSibuk), dasar(judul));
      const [siap] = await kirimPdf([file], setSibuk);
      setPesan(`PDF gabungan siap: ${siap.name} (${mb(siap.size)}).`);
    } catch (e) { setSibuk(''); setPesan(pesanError(e)); }
  };
  return (
    <Kotak>
      <PilihFile label="+ Pilih PDF" accept="application/pdf,.pdf" multiple onPilih={(fs) => setList((x) => [...x, ...fs.map((file, i) => ({ id: idAcak(i), file }))])} sibuk={!!sibuk} aria="Pilih PDF untuk digabung" />
      <p className="mt-2 text-[12px] text-neutral-500">Urutan PDF di hasil = urutan daftar. PDF berpassword akan ditanya password-nya.</p>
      {list.length > 0 && <Urutan list={list} setList={setList} sibuk={!!sibuk} label={(it) => (<><span className="block truncate text-[13px] font-semibold">{it.file.name}</span><span className="block text-[12px] text-neutral-500">{mb(it.file.size)}</span></>)} />}
      {list.length > 1 && (<>
        <input value={nama} onChange={(e) => setNama(e.target.value)} placeholder="Nama file (opsional)" aria-label="Nama file gabungan" className={`${FIELD} mt-3 min-h-11`} />
        <Tombol onClick={gabung} disabled={!!sibuk}>Gabung {list.length} PDF jadi 1</Tombol>
      </>)}
      <Status sibuk={sibuk} pesan={pesan} />
    </Kotak>
  );
}

/* ---------- 3–5. Alat dengan pilihan halaman ---------- */
function PdfKeJpg() {
  const b = useBukaPdf();
  const [pilih, setPilih] = useState<Set<number>>(new Set());
  useEffect(() => { setPilih(new Set(Array.from({ length: b.pdf?.doc.numPages || 0 }, (_, i) => i))); }, [b.pdf]);
  const tap = (i: number) => setPilih((s) => { const t = new Set(s); if (t.has(i)) t.delete(i); else t.add(i); return t; });
  const simpan = async () => {
    if (!b.pdf) return;
    b.setPesan('');
    try {
      const idx = [...pilih].sort((x, y) => x - y);
      const files: File[] = [];
      for (const [k, i] of idx.entries()) {
        b.setSibuk(`Mengubah halaman ${k + 1}/${idx.length}…`);
        const r = await renderJpeg(b.pdf.doc, i + 1, 2, 0.88);
        files.push(new File([r.blob], `${dasar(b.pdf.file.name)} - hal ${i + 1}.jpg`, { type: 'image/jpeg' }));
      }
      b.setSibuk(''); await kirimFile(files);
      b.setPesan(`${files.length} gambar siap.`);
    } catch (e) { b.setSibuk(''); b.setPesan(pesanError(e)); }
  };
  return (
    <Kotak>
      {!b.pdf ? <PilihFile label="+ Pilih PDF" accept="application/pdf,.pdf" onPilih={(f) => b.buka(f[0])} sibuk={!!b.sibuk} aria="Pilih PDF untuk dijadikan JPG" /> : (<>
        <InfoPdf pdf={b.pdf} onGanti={b.tutup} />
        <p className="mt-2 text-[12px] text-neutral-500">Ketuk halaman untuk memilih / batal memilih.</p>
        <Halaman thumbs={b.thumbs} n={b.pdf.doc.numPages} pilih={pilih} onTap={tap} label={(i) => `Halaman ${i + 1}`} />
        <Tombol onClick={simpan} disabled={!!b.sibuk || !pilih.size}>Simpan {pilih.size} halaman jadi JPG</Tombol>
      </>)}
      <Status sibuk={b.sibuk} pesan={b.pesan} />
    </Kotak>
  );
}

function PisahPdf() {
  const b = useBukaPdf();
  const [pilih, setPilih] = useState<Set<number>>(new Set());
  useEffect(() => { setPilih(new Set()); }, [b.pdf]);
  const tap = (i: number) => setPilih((s) => { const t = new Set(s); if (t.has(i)) t.delete(i); else t.add(i); return t; });
  const rentang = (idx: number[]) => idx.reduce<string[]>((a, i, k) => {
    if (k && idx[k - 1] === i - 1) { a[a.length - 1] = `${a[a.length - 1].split('-')[0]}-${i + 1}`; return a; }
    return [...a, String(i + 1)];
  }, []).join(',');
  const ambil = async () => {
    if (!b.pdf) return;
    b.setPesan(''); b.setSibuk('Membuat PDF…');
    try {
      const idx = [...pilih].sort((x, y) => x - y);
      const file = filePdf(await ambilHalaman(b.pdf.file, idx), `${dasar(b.pdf.file.name)} - hal ${rentang(idx)}`);
      const [siap] = await kirimPdf([file], b.setSibuk);
      b.setPesan(`PDF siap: ${siap.name} (${idx.length} halaman).`);
    } catch (e) { b.setSibuk(''); b.setPesan(pesanError(e)); }
  };
  const perHalaman = async () => {
    if (!b.pdf) return;
    b.setPesan('');
    try {
      const n = b.pdf.doc.numPages, files: File[] = [];
      for (let i = 0; i < n; i++) {
        b.setSibuk(`Memisah halaman ${i + 1}/${n}…`);
        files.push(filePdf(await ambilHalaman(b.pdf.file, [i]), `${dasar(b.pdf.file.name)} - hal ${i + 1}`));
      }
      const siap = await kirimPdf(files, b.setSibuk);
      b.setPesan(`${siap.length} PDF siap (1 halaman per file).`);
    } catch (e) { b.setSibuk(''); b.setPesan(pesanError(e)); }
  };
  return (
    <Kotak>
      {!b.pdf ? <PilihFile label="+ Pilih PDF" accept="application/pdf,.pdf" onPilih={(f) => b.buka(f[0])} sibuk={!!b.sibuk} aria="Pilih PDF untuk dipisah" /> : (<>
        <InfoPdf pdf={b.pdf} onGanti={b.tutup} />
        <p className="mt-2 text-[12px] text-neutral-500">Ketuk halaman yang mau diambil.</p>
        <Halaman thumbs={b.thumbs} n={b.pdf.doc.numPages} pilih={pilih} onTap={tap} label={(i) => `Halaman ${i + 1}`} />
        <Tombol onClick={ambil} disabled={!!b.sibuk || !pilih.size}>{pilih.size ? `Ambil halaman ${rentang([...pilih].sort((x, y) => x - y))} jadi 1 PDF` : 'Pilih halaman dulu'}</Tombol>
        {b.pdf.doc.numPages > 1 && <Tombol utama={false} onClick={perHalaman} disabled={!!b.sibuk}>Pisah semua: {b.pdf.doc.numPages} PDF, 1 halaman per file</Tombol>}
      </>)}
      <Status sibuk={b.sibuk} pesan={b.pesan} />
    </Kotak>
  );
}

function PutarPdf() {
  const b = useBukaPdf();
  const [putar, setPutar] = useState<number[]>([]);
  useEffect(() => { setPutar(Array.from({ length: b.pdf?.doc.numPages || 0 }, () => 0)); }, [b.pdf]);
  const tap = (i: number) => setPutar((p) => p.map((d, j) => (j === i ? (d + 90) % 360 : d)));
  const simpan = async () => {
    if (!b.pdf) return;
    b.setPesan(''); b.setSibuk('Menyimpan…');
    try {
      const file = filePdf(await putarHalaman(b.pdf.file, putar), `${dasar(b.pdf.file.name)} - diputar`);
      const [siap] = await kirimPdf([file], b.setSibuk);
      b.setPesan(`PDF siap: ${siap.name}.`);
    } catch (e) { b.setSibuk(''); b.setPesan(pesanError(e)); }
  };
  const ada = putar.some(Boolean);
  return (
    <Kotak>
      {!b.pdf ? <PilihFile label="+ Pilih PDF" accept="application/pdf,.pdf" onPilih={(f) => b.buka(f[0])} sibuk={!!b.sibuk} aria="Pilih PDF untuk diputar" /> : (<>
        <InfoPdf pdf={b.pdf} onGanti={b.tutup} />
        <p className="mt-2 text-[12px] text-neutral-500">Ketuk halaman untuk memutar 90° searah jarum jam.</p>
        <div className="mt-2 flex gap-2">
          <button onClick={() => setPutar((p) => p.map((d) => (d + 90) % 360))} className="min-h-10 flex-1 rounded-xl bg-neutral-100 text-[13px] font-semibold dark:bg-neutral-800">↻ Putar semua</button>
          <button onClick={() => setPutar((p) => p.map(() => 0))} disabled={!ada} className="min-h-10 flex-1 rounded-xl bg-neutral-100 text-[13px] font-semibold disabled:opacity-40 dark:bg-neutral-800">Kembalikan</button>
        </div>
        <Halaman thumbs={b.thumbs} n={b.pdf.doc.numPages} putar={putar} onTap={tap} label={(i) => `Putar halaman ${i + 1}`} />
        <Tombol onClick={simpan} disabled={!!b.sibuk || !ada}>Simpan PDF</Tombol>
      </>)}
      <Status sibuk={b.sibuk} pesan={b.pesan} />
    </Kotak>
  );
}

/* ---------- 6. Kecilkan ---------- */
const TINGKAT = [
  { k: 'sedang', l: 'Sedang', sub: 'Tetap jelas dibaca', skala: 1.6, q: 0.62 },
  { k: 'kecil', l: 'Kecil sekali', sub: 'Untuk batas unggah ketat', skala: 1.2, q: 0.45 },
] as const;
function KompresPdf() {
  const b = useBukaPdf();
  const [tk, setTk] = useState<(typeof TINGKAT)[number]['k']>('sedang');
  const proses = async () => {
    if (!b.pdf) return;
    b.setPesan('');
    try {
      const t = TINGKAT.find((x) => x.k === tk)!;
      const bytes = await pdfDariRender(b.pdf.doc, t.skala, t.q, dasar(b.pdf.file.name), b.setSibuk);
      b.setSibuk('');
      if (bytes.length >= b.pdf.file.size * 0.95) { b.setPesan(`PDF ini sudah kecil (${mb(b.pdf.file.size)}); hasil kompres tidak lebih kecil, jadi tidak disimpan.${tk === 'sedang' ? ' Coba pilihan "Kecil sekali".' : ''}`); return; }
      const [file] = await kirimPdf([filePdf(bytes, `${dasar(b.pdf.file.name)} - kecil`)], b.setSibuk);
      b.setPesan(`Selesai: ${mb(b.pdf.file.size)} → ${mb(file.size)} (${Math.round((1 - file.size / b.pdf.file.size) * 100)}% lebih kecil).`);
    } catch (e) { b.setSibuk(''); b.setPesan(pesanError(e)); }
  };
  return (
    <Kotak>
      {!b.pdf ? <PilihFile label="+ Pilih PDF" accept="application/pdf,.pdf" onPilih={(f) => b.buka(f[0])} sibuk={!!b.sibuk} aria="Pilih PDF untuk dikecilkan" /> : (<>
        <InfoPdf pdf={b.pdf} onGanti={b.tutup} />
        <div role="group" aria-label="Tingkat kompres" className="mt-3 grid grid-cols-2 gap-2">
          {TINGKAT.map((t) => (
            <button key={t.k} onClick={() => setTk(t.k)} aria-pressed={tk === t.k}
              className={`min-h-14 rounded-xl px-2 text-left ${tk === t.k ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-900' : 'bg-neutral-100 dark:bg-neutral-800'}`}>
              <span className="block text-[14px] font-bold">{t.l}</span><span className="block text-[12px] opacity-75">{t.sub}</span>
            </button>
          ))}
        </div>
        <p className="mt-2 text-[12px] leading-snug text-neutral-500">Halaman disimpan ulang sebagai gambar, jadi tulisan di hasil tidak bisa diblok/disalin. Cocok untuk scan & foto dokumen.</p>
        <Tombol onClick={proses} disabled={!!b.sibuk}>Kecilkan PDF</Tombol>
      </>)}
      <Status sibuk={b.sibuk} pesan={b.pesan} />
    </Kotak>
  );
}

/* ---------- 7. Kecilkan JPG ---------- */
// Foto diperkecil sampai di bawah batas ukuran (mis. batas unggah 200 KB): kualitas JPEG dicari setinggi mungkin
// yang masih muat; kalau di kualitas terendah masih kebesaran, resolusinya diturunkan bertahap.
const BATAS_KB = [1024, 500, 300, 200, 100] as const;
const labelKb = (kb: number) => (kb >= 1024 ? `${kb / 1024} MB` : `${kb} KB`);
async function bacaGambar(file: File): Promise<{ img: CanvasImageSource; w: number; h: number; tutup: () => void }> {
  try {
    const bm = await createImageBitmap(file);
    return { img: bm, w: bm.width, h: bm.height, tutup: () => bm.close() };
  } catch {
    const url = URL.createObjectURL(file);
    try {
      const i = await new Promise<HTMLImageElement>((ok, no) => { const x = new Image(); x.onload = () => ok(x); x.onerror = no; x.src = url; });
      return { img: i, w: i.naturalWidth, h: i.naturalHeight, tutup: () => URL.revokeObjectURL(url) };
    } catch { URL.revokeObjectURL(url); throw new Error('Format foto tidak bisa dibaca (mis. HEIC). Ubah dulu ke JPG.'); }
  }
}
const keBlob = (cv: HTMLCanvasElement, q: number) => new Promise<Blob>((ok, no) => cv.toBlob((b) => (b ? ok(b) : no(new Error('Foto gagal diproses.'))), 'image/jpeg', q));
async function kecilkanFoto(file: File, target: number): Promise<{ blob: Blob; w: number; h: number }> {
  const g = await bacaGambar(file);
  try {
    if (!g.w || !g.h) throw new Error('Foto rusak.');
    let sisi = Math.min(Math.max(g.w, g.h), 2560);
    let terkecil: { blob: Blob; w: number; h: number } | null = null;
    for (let n = 0; n < 10; n++) {
      const k = sisi / Math.max(g.w, g.h);
      const cv = document.createElement('canvas');
      cv.width = Math.max(1, Math.round(g.w * k)); cv.height = Math.max(1, Math.round(g.h * k));
      const c = cv.getContext('2d')!;
      c.fillStyle = '#fff'; c.fillRect(0, 0, cv.width, cv.height);
      c.drawImage(g.img, 0, 0, cv.width, cv.height);
      const jadi = (blob: Blob) => ({ blob, w: cv.width, h: cv.height });
      const terbaik = await keBlob(cv, 0.92);
      if (terbaik.size <= target) return jadi(terbaik);
      let lo = 0.4, hi = 0.92, muat: Blob | null = null;
      const bawah = await keBlob(cv, lo);
      if (bawah.size <= target) {
        muat = bawah;
        for (let i = 0; i < 5; i++) { const m = (lo + hi) / 2; const b = await keBlob(cv, m); if (b.size <= target) { muat = b; lo = m; } else hi = m; }
        return jadi(muat);
      }
      if (!terkecil || bawah.size < terkecil.blob.size) terkecil = jadi(bawah);
      if (sisi <= 400) break;
      sisi = Math.max(400, Math.round(sisi * Math.min(0.85, Math.sqrt(target / bawah.size) * 0.95)));
    }
    return terkecil!;
  } finally { g.tutup(); }
}
type HasilJpg = { id: string; nama: string; awal: number; file: File; url: string; w: number; h: number; tetap: boolean };
function KecilkanJpg() {
  const [kb, setKb] = useState<number>(200);
  const [kbSendiri, setKbSendiri] = useState('');
  const [list, setList] = useState<HasilJpg[]>([]);
  const [sibuk, setSibuk] = useState('');
  const [pesan, setPesan] = useState('');
  const semua = useRef<HasilJpg[]>([]);
  semua.current = list;
  useEffect(() => () => semua.current.forEach((f) => URL.revokeObjectURL(f.url)), []);
  const batas = Number(kbSendiri) > 0 ? Math.min(20_480, Number(kbSendiri)) : kb;
  const proses = async (files: File[]) => {
    setPesan('');
    // Sedikit di bawah batas supaya lolos baik batas 1 KB = 1000 maupun 1024 byte
    const target = Math.floor(batas * 1024 * 0.97);
    const baru: HasilJpg[] = [];
    let gagal = 0;
    for (const [i, f] of files.entries()) {
      setSibuk(`Mengecilkan foto ${i + 1}/${files.length}…`);
      try {
        const dasarNama = f.name.replace(/\.[^.]+$/, '').replace(/[\\/:*?"<>|]+/g, ' ').trim() || `Foto ${i + 1}`;
        // JPG yang sudah di bawah batas tidak diubah (kualitas tetap)
        if (/^image\/jpe?g$/i.test(f.type) && f.size <= target) {
          const bm = await bacaGambar(f); const w = bm.w, h = bm.h; bm.tutup();
          baru.push({ id: idAcak(i), nama: f.name, awal: f.size, file: f, url: URL.createObjectURL(f), w, h, tetap: true });
          continue;
        }
        const r = await kecilkanFoto(f, target);
        const file = new File([r.blob], `${dasarNama} - ${labelKb(batas).replace(' ', '')}.jpg`, { type: 'image/jpeg' });
        baru.push({ id: idAcak(i), nama: f.name, awal: f.size, file, url: URL.createObjectURL(file), w: r.w, h: r.h, tetap: false });
      } catch (e) { gagal++; setPesan(`${f.name}: ${(e as Error).message || 'gagal diproses'}`); }
    }
    setSibuk('');
    setList((x) => [...x, ...baru]);
    const lewat = baru.filter((x) => x.file.size > target).length;
    if (lewat) setPesan(`${lewat} foto masih di atas ${labelKb(batas)} walau sudah dikecilkan maksimal.`);
    else if (baru.length && !gagal) setPesan(`${baru.length} foto siap, semua di bawah ${labelKb(batas)}. Tekan Simpan / bagikan.`);
  };
  const hapus = (id: string) => setList((x) => { const y = x.find((f) => f.id === id); if (y) URL.revokeObjectURL(y.url); return x.filter((f) => f.id !== id); });
  const bersihkan = () => { list.forEach((f) => URL.revokeObjectURL(f.url)); setList([]); setPesan(''); };
  const totalAwal = list.reduce((a, f) => a + f.awal, 0), totalAkhir = list.reduce((a, f) => a + f.file.size, 0);
  return (
    <Kotak>
      <p className="text-[13px] font-semibold text-neutral-600 dark:text-neutral-300">Batas ukuran per foto</p>
      <div role="group" aria-label="Batas ukuran per foto" className="mt-1.5 flex flex-wrap gap-1.5">
        {BATAS_KB.map((x) => (
          <button key={x} onClick={() => { setKb(x); setKbSendiri(''); }} aria-pressed={!kbSendiri && kb === x} disabled={!!sibuk}
            className={`min-h-10 rounded-full px-3.5 text-[14px] font-semibold ${!kbSendiri && kb === x ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-900' : 'bg-neutral-100 dark:bg-neutral-800'}`}>{labelKb(x)}</button>
        ))}
        <label className="flex min-h-10 items-center gap-1 rounded-full bg-neutral-100 pl-3 pr-1 text-[14px] dark:bg-neutral-800">
          <input value={kbSendiri} onChange={(e) => setKbSendiri(e.target.value.replace(/\D/g, '').slice(0, 5))} inputMode="numeric" placeholder="lain" aria-label="Batas ukuran sendiri dalam KB"
            className="w-14 bg-transparent font-semibold outline-none placeholder:font-normal" />
          <span className="pr-2 text-neutral-500">KB</span>
        </label>
      </div>
      <div className="mt-3 flex gap-2">
        <div className="flex-1"><PilihFile label="+ Galeri" accept="image/*" multiple onPilih={proses} sibuk={!!sibuk} aria="Pilih foto dari galeri untuk dikecilkan" /></div>
        <label className={`inline-flex min-h-12 flex-1 cursor-pointer items-center justify-center rounded-xl border-2 border-dashed border-neutral-300 text-[14px] font-semibold dark:border-neutral-700 ${sibuk ? 'pointer-events-none opacity-50' : ''}`}>
          + Kamera
          <input type="file" accept="image/*" capture="environment" className="sr-only" aria-label="Ambil foto dengan kamera untuk dikecilkan"
            onChange={(e) => { const fs = [...(e.target.files || [])]; e.target.value = ''; if (fs.length) proses(fs); }} />
        </label>
      </div>
      <p className="mt-2 text-[12px] leading-snug text-neutral-500">Foto dikecilkan sampai di bawah {labelKb(batas)} dengan kualitas setinggi mungkin. Foto JPG yang sudah di bawah batas dibiarkan apa adanya.</p>
      {list.length > 0 && (<>
        <ul className="mt-3 space-y-1.5">
          {list.map((f) => (
            <li key={f.id} className="flex items-center gap-2 rounded-xl bg-neutral-100 px-2 py-1.5 dark:bg-neutral-900">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={f.url} alt="" className="h-11 w-11 shrink-0 rounded-md object-cover" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px] font-semibold">{f.nama}</span>
                <span className="block text-[12px] text-neutral-500">
                  {f.tetap ? `${mb(f.awal)} · sudah di bawah batas` : <>{mb(f.awal)} → <b className={f.file.size > batas * 1024 ? 'text-red-700 dark:text-red-400' : 'text-green-700 dark:text-green-400'}>{mb(f.file.size)}</b></>} · {f.w}×{f.h}
                </span>
              </span>
              <button onClick={() => hapus(f.id)} disabled={!!sibuk} aria-label={`Hapus ${f.nama}`} className="h-9 w-8 rounded-lg text-[15px] text-red-700 disabled:opacity-25 dark:text-red-400">✕</button>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-[12px] text-neutral-500">Total {mb(totalAwal)} → {mb(totalAkhir)}{totalAwal > totalAkhir ? ` (${Math.round((1 - totalAkhir / totalAwal) * 100)}% lebih kecil)` : ''}</p>
        <Tombol onClick={() => kirimFile(list.map((f) => f.file))} disabled={!!sibuk}>Simpan {list.length} foto</Tombol>
        <Tombol onClick={bersihkan} disabled={!!sibuk} utama={false}>Kosongkan daftar</Tombol>
      </>)}
      <Status sibuk={sibuk} pesan={pesan} />
    </Kotak>
  );
}

/* ---------- 8. Buka password ---------- */
function BukaPassword() {
  const [sibuk, setSibuk] = useState('');
  const [pesan, setPesan] = useState('');
  const proses = async (file: File) => {
    setPesan(''); setSibuk(`Memeriksa ${file.name}…`);
    try {
      try { await muatPdfLib(file); setSibuk(''); setPesan(`${file.name} tidak dikunci password, jadi tidak perlu dibuka.`); return; }
      catch (e) { if (!(e instanceof PdfTerkunci)) throw e; }
      setSibuk('');
      const { doc } = await bukaPdf(file);
      const bytes = await pdfDariRender(doc, 2, 0.85, dasar(file.name), setSibuk);
      const hasil = filePdf(bytes, `${dasar(file.name)} - tanpa password`);
      const [siap] = await kirimPdf([hasil], setSibuk);
      setPesan(`PDF tanpa password siap: ${siap.name} (${mb(siap.size)}).`);
    } catch (e) { setSibuk(''); setPesan(pesanError(e)); }
  };
  return (
    <Kotak>
      <PilihFile label="+ Pilih PDF berpassword" accept="application/pdf,.pdf" onPilih={(f) => proses(f[0])} sibuk={!!sibuk} aria="Pilih PDF berpassword" />
      <p className="mt-2 text-[12px] leading-snug text-neutral-500">Password-nya harus diketahui (mis. e-statement bank: biasanya tanggal lahir). Hasilnya PDF tanpa password dengan tampilan sama; tulisan jadi gambar.</p>
      <Status sibuk={sibuk} pesan={pesan} />
    </Kotak>
  );
}

/* ---------- Halaman ---------- */
export default function AlatPdf() {
  const [alat, setAlat] = useState<Alat | null>(null);
  useOverlay(alat !== null, () => setAlat(null));   // tombol kembali: dari alat → daftar alat dulu
  const a = ALAT.find((x) => x.k === alat);
  if (a) return (
    <div className="px-4 pb-10 pt-3">
      <button onClick={() => setAlat(null)} className="flex min-h-11 items-center gap-1 rounded-xl pr-3 text-[14px] font-semibold"><Ico n="left" className="h-5 w-5" sw={2} />Semua alat PDF</button>
      <h2 className="mt-1 text-[20px] font-bold tracking-tight">{a.ikon} {a.judul}</h2>
      <div className="mt-3 space-y-2"><PilihCaraSimpan /><PilihKualitas /></div>
      {a.k === 'perjelas' ? <PerjelasFoto /> : a.k === 'jpg2pdf' ? <JpgKePdf /> : a.k === 'gabung' ? <GabungPdf /> : a.k === 'pdf2jpg' ? <PdfKeJpg /> : a.k === 'pisah' ? <PisahPdf />
        : a.k === 'putar' ? <PutarPdf /> : a.k === 'kompres' ? <KompresPdf /> : a.k === 'kecilJpg' ? <KecilkanJpg /> : <BukaPassword />}
    </div>
  );
  return (
    <div className="px-4 pb-10 pt-4">
      <section className="rounded-3xl bg-neutral-900 p-5 text-white">
        <p className="text-[13px] font-bold uppercase tracking-wide text-neutral-400">Alat PDF</p>
        <p className="mt-1 text-[15px] leading-snug text-neutral-200">Semua diproses di HP ini. File konsumen tidak diunggah ke mana pun.</p>
      </section>
      <div className="mt-4 space-y-2"><PilihCaraSimpan /><PilihKualitas /></div>
      <div className="mt-4 grid grid-cols-2 gap-3">
        {ALAT.map((x) => (
          <button key={x.k} onClick={() => setAlat(x.k)} className={`flex min-h-28 flex-col items-start justify-between rounded-2xl p-4 text-left ${x.warna}`}>
            <span className="text-[28px] leading-none" aria-hidden>{x.ikon}</span>
            <span><span className="block text-[15px] font-bold">{x.judul}</span><span className="block text-[12px] opacity-80">{x.sub}</span></span>
          </button>
        ))}
      </div>
    </div>
  );
}
