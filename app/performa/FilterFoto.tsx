'use client';
// Layar filter foto dokumen: pilih filter, atur kekuatan, bandingkan dengan aslinya. Semua diproses di HP.
import { useEffect, useRef, useState } from 'react';
import { FILTER, olahPiksel, type NamaFilter } from '../../lib/filter-foto';
import { useOverlay } from '../overlay';
import { Ico } from './parts';

async function keKanvas(blob: Blob, sisi: number): Promise<HTMLCanvasElement> {
  const url = URL.createObjectURL(blob);
  try {
    let img: CanvasImageSource, w = 0, h = 0, tutup = () => {};
    try { const bm = await createImageBitmap(blob); img = bm; w = bm.width; h = bm.height; tutup = () => bm.close(); } catch {
      const i = await new Promise<HTMLImageElement>((ok, no) => { const x = new Image(); x.onload = () => ok(x); x.onerror = no; x.src = url; });
      img = i; w = i.naturalWidth; h = i.naturalHeight;
    }
    const k = Math.min(1, sisi / Math.max(w, h));
    const cv = document.createElement('canvas');
    cv.width = Math.max(1, Math.round(w * k)); cv.height = Math.max(1, Math.round(h * k));
    const g = cv.getContext('2d', { willReadFrequently: true })!;
    g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height);
    g.drawImage(img, 0, 0, cv.width, cv.height);
    tutup();
    return cv;
  } finally { URL.revokeObjectURL(url); }
}
function pakaiKe(sumber: HTMLCanvasElement, tujuan: HTMLCanvasElement, f: NamaFilter, kuat: number) {
  const px = sumber.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, sumber.width, sumber.height);
  olahPiksel(px.data, sumber.width, sumber.height, f, kuat);
  tujuan.width = sumber.width; tujuan.height = sumber.height;
  tujuan.getContext('2d')!.putImageData(px, 0, 0);
}

// Foto asli + filter → JPEG baru (ukuran gambar tetap)
export async function terapkanFilter(asli: Blob, f: NamaFilter, kuat: number, sisi = 2600, q = 0.85): Promise<{ blob: Blob; w: number; h: number }> {
  const cv = await keKanvas(asli, sisi);
  if (f !== 'asli') pakaiKe(cv, cv, f, kuat);
  const w = cv.width, h = cv.height;
  const blob = await new Promise<Blob | null>((ok) => cv.toBlob(ok, 'image/jpeg', q));
  cv.width = cv.height = 0;
  if (!blob) throw new Error('Foto gagal diproses.');
  return { blob, w, h };
}

export type PilihanFilter = { f: NamaFilter; kuat: number };
export const FILTER_AWAL: PilihanFilter = { f: 'ajaib', kuat: 0.5 };

export default function FilterFoto({ asli, awal = FILTER_AWAL, jumlah = 1, onClose, onPakai }: {
  asli: Blob; awal?: PilihanFilter; jumlah?: number; onClose: () => void; onPakai: (p: PilihanFilter, semua: boolean) => void;
}) {
  const [f, setF] = useState<NamaFilter>(awal.f);
  const [kuat, setKuat] = useState(awal.kuat);
  const [semua, setSemua] = useState(false);
  const [lihatAsli, setLihatAsli] = useState(false);
  const [zoom, setZoom] = useState(false);
  const [siap, setSiap] = useState(0);
  const [err, setErr] = useState('');
  const [kecil, setKecil] = useState<Record<string, string>>({});
  const sumber = useRef<HTMLCanvasElement | null>(null);
  const layar = useRef<HTMLCanvasElement>(null);
  useOverlay(true, onClose);

  useEffect(() => {
    let mati = false;
    (async () => {
      try {
        const cv = await keKanvas(asli, 1300);
        if (mati) return;
        sumber.current = cv; setSiap((n) => n + 1);
        // Contoh kecil tiap filter
        const mini = await keKanvas(asli, 260);
        const t = document.createElement('canvas');
        for (const x of FILTER) {
          if (mati) return;
          pakaiKe(mini, t, x.k, 0.5);
          const url = t.toDataURL('image/jpeg', 0.7);
          setKecil((k) => ({ ...k, [x.k]: url }));
          await new Promise((ok) => setTimeout(ok, 0));
        }
      } catch { if (!mati) setErr('Foto tidak bisa dibaca.'); }
    })();
    return () => { mati = true; };
  }, [asli]);

  useEffect(() => {
    if (!siap) return;
    const t = setTimeout(() => { if (sumber.current && layar.current) pakaiKe(sumber.current, layar.current, lihatAsli ? 'asli' : f, kuat); }, 30);
    return () => clearTimeout(t);
  }, [siap, f, kuat, lihatAsli]);

  const atur = FILTER.find((x) => x.k === f)?.atur;
  return (
    <div role="dialog" aria-modal="true" aria-label="Filter foto" className="fixed inset-0 z-[80] flex flex-col bg-neutral-950 text-white">
      <div className="flex shrink-0 items-center justify-between px-2 pt-[calc(env(safe-area-inset-top)+6px)]">
        <button onClick={onClose} className="min-h-12 px-3 text-[15px]">Batal</button>
        <p className="text-[16px] font-bold">Filter foto</p>
        <button onClick={() => onPakai({ f, kuat }, semua)} disabled={!siap} className="min-h-12 px-3 text-[15px] font-bold text-[#F6D16B] disabled:opacity-40">Pakai</button>
      </div>
      <div className={`relative min-h-0 flex-1 ${zoom ? 'overflow-auto overscroll-contain' : 'flex items-center justify-center overflow-hidden px-3'}`}>
        {err ? <p className="text-[15px] text-neutral-300">{err}</p>
          : <canvas ref={layar} onClick={() => setZoom((z) => !z)} aria-label="Pratinjau foto, ketuk untuk memperbesar" className={zoom ? 'block w-[260%] max-w-none' : 'max-h-full max-w-full'} />}
        {!siap && !err && <p className="absolute text-[14px] text-neutral-400">Memuat foto…</p>}
      </div>
      <div className="flex shrink-0 items-center justify-between gap-3 px-4 pt-2 text-[13px] text-neutral-400">
        <span>{zoom ? 'Ketuk foto untuk kembali' : 'Ketuk foto untuk memperbesar'}</span>
        <button onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); setLihatAsli(true); }} onPointerUp={() => setLihatAsli(false)} onPointerCancel={() => setLihatAsli(false)}
          onContextMenu={(e) => e.preventDefault()} className="min-h-11 w-44 shrink-0 touch-none select-none rounded-xl bg-neutral-800 px-4 text-[14px] font-semibold text-white">{lihatAsli ? 'Foto asli' : 'Tahan: bandingkan'}</button>
      </div>
      <div className="shrink-0 rounded-t-3xl bg-neutral-900 pb-[calc(env(safe-area-inset-bottom)+14px)] pt-3">
        <label className={`flex min-h-11 items-center gap-3 px-4 text-[13px] ${atur ? '' : 'pointer-events-none opacity-30'}`}>
          <span className="w-16 shrink-0 text-neutral-300">Kekuatan</span>
          <input type="range" min={0} max={100} value={Math.round(kuat * 100)} disabled={!atur} onChange={(e) => setKuat(Number(e.target.value) / 100)} className="h-8 min-w-0 flex-1 accent-[#EDBB3F]" />
          <span className="w-9 shrink-0 text-right tabular-nums">{Math.round(kuat * 100)}</span>
        </label>
        <div role="radiogroup" aria-label="Pilihan filter" className="flex gap-2.5 overflow-x-auto px-4 pb-1 pt-1 [scrollbar-width:none]">
          {FILTER.map((x) => (
            <button key={x.k} role="radio" aria-checked={f === x.k} onClick={() => setF(x.k)}
              className={`w-[88px] shrink-0 overflow-hidden rounded-xl border-2 ${f === x.k ? 'border-[#EDBB3F]' : 'border-transparent'}`}>
              <span className="block h-[70px] bg-neutral-800">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {kecil[x.k] && <img src={kecil[x.k]} alt="" className="h-full w-full object-cover" />}
              </span>
              <span className={`flex min-h-9 items-center justify-center px-1 text-center text-[12px] leading-tight ${f === x.k ? 'bg-[#EDBB3F] font-bold text-[#18213F]' : 'bg-neutral-800'}`}>{x.nama}</span>
            </button>
          ))}
        </div>
        {jumlah > 1 && (
          <button role="checkbox" aria-checked={semua} onClick={() => setSemua((v) => !v)} className="mx-4 mt-2 flex min-h-11 items-center gap-2.5 text-[14px]">
            <span className={`flex h-6 w-6 items-center justify-center rounded-md border-2 ${semua ? 'border-[#EDBB3F] bg-[#EDBB3F] text-[#18213F]' : 'border-neutral-500'}`}>{semua && <Ico n="check" className="h-4 w-4" sw={3} />}</span>
            Pakai untuk {jumlah} foto sekaligus
          </button>
        )}
      </div>
    </div>
  );
}
