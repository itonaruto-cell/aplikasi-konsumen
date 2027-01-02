'use client';
// Keterangan / ralat di atas dokumen: bagian yang salah diberi kotak merah bernomor, koreksinya ditulis di lembar
// keterangan di bawah gambar. Isi dokumen asli TIDAK ditutup, dihapus, atau diganti, dan keterangannya selalu
// berlabel nama petugas & tanggal, supaya pembaca berkas tahu mana dokumen asli dan mana catatan kita.
import { useEffect, useRef, useState } from 'react';
import { useOverlay } from '../overlay';
import { Ico } from './parts';

// Posisi kotak = bagian (0..1) dari lebar & tinggi foto
export type Catatan = { x: number; y: number; w: number; h: number; teks: string };
export type Keterangan = { list: Catatan[]; petugas: string; tgl: string };

const MERAH = '#C81E1E';
const jepit = (v: number) => Math.max(0, Math.min(1, v));

export async function pasangKeterangan(foto: Blob, k: Keterangan, q = 0.85): Promise<{ blob: Blob; w: number; h: number }> {
  const url = URL.createObjectURL(foto);
  try {
    const img = await new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = url; });
    const W = img.naturalWidth, H = img.naturalHeight;
    const fs = Math.max(15, Math.round(W * 0.021)), tepi = Math.round(fs * 1.1), baris = Math.round(fs * 1.4);
    const cv = document.createElement('canvas');
    const g = cv.getContext('2d')!;
    // Pecah teks supaya muat selebar foto
    const pecah = (t: string, font: string, lebar: number) => {
      g.font = font;
      const out: string[] = [];
      for (const par of t.split('\n')) {
        let b = '';
        for (const kata of par.split(/\s+/).filter(Boolean)) {
          let s = kata;
          while (g.measureText(s).width > lebar) { let n = s.length; while (n > 1 && g.measureText(s.slice(0, n)).width > lebar) n--; if (b) { out.push(b); b = ''; } out.push(s.slice(0, n)); s = s.slice(n); }
          if (b && g.measureText(`${b} ${s}`).width > lebar) { out.push(b); b = s; } else b = b ? `${b} ${s}` : s;
        }
        if (b) out.push(b);
      }
      return out;
    };
    const biasa = `${fs}px Arial, sans-serif`, tebal = `bold ${fs}px Arial, sans-serif`;
    const kepala = pecah(`KETERANGAN PETUGAS (bukan bagian dari dokumen asli) - ${k.petugas || 'Marketing'}, ${k.tgl}`, tebal, W - tepi * 2);
    const isi = k.list.map((c) => pecah(c.teks.trim(), biasa, W - tepi * 2 - fs * 2));
    const tinggi = tepi * 2 + kepala.length * baris + isi.reduce((a, l) => a + Math.max(1, l.length) * baris + Math.round(fs * 0.35), 0);
    cv.width = W; cv.height = H + tinggi;
    g.fillStyle = '#fff'; g.fillRect(0, 0, W, H + tinggi);
    g.drawImage(img, 0, 0);
    // Kotak penanda: garis saja, tulisan di dalamnya tetap terbaca. Nomor ditaruh di luar kotak.
    const garis = Math.max(2, Math.round(W * 0.0026)), rad = Math.round(fs * 0.72);
    k.list.forEach((c, i) => {
      const x = c.x * W, y = c.y * H, w = c.w * W, h = c.h * H;
      g.strokeStyle = MERAH; g.lineWidth = garis; g.strokeRect(x, y, w, h);
      const nx = x - rad >= rad ? x - rad : Math.min(W - rad, x + w + rad), ny = Math.max(rad, Math.min(H - rad, y + h / 2));
      g.fillStyle = MERAH; g.beginPath(); g.arc(nx, ny, rad, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#fff'; g.font = `bold ${Math.round(fs * 0.85)}px Arial, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(i + 1), nx, ny);
    });
    g.textAlign = 'left'; g.textBaseline = 'top';
    g.fillStyle = MERAH; g.fillRect(0, H, W, garis);
    let y = H + tepi;
    g.font = tebal; kepala.forEach((t) => { g.fillText(t, tepi, y); y += baris; });
    isi.forEach((l, i) => {
      g.font = tebal; g.fillStyle = MERAH; g.fillText(`${i + 1}.`, tepi, y);
      g.font = biasa; g.fillStyle = '#111'; l.forEach((t, j) => g.fillText(t, tepi + fs * 2, y + j * baris));
      y += Math.max(1, l.length) * baris + Math.round(fs * 0.35);
    });
    const blob = await new Promise<Blob | null>((ok) => cv.toBlob(ok, 'image/jpeg', q));
    const hasil = { w: cv.width, h: cv.height };
    cv.width = cv.height = 0;
    if (!blob) throw new Error('Keterangan gagal dipasang.');
    return { blob, ...hasil };
  } finally { URL.revokeObjectURL(url); }
}

export default function KeteranganFoto({ foto, awal, onClose, onPakai }: { foto: Blob; awal?: Catatan[]; onClose: () => void; onPakai: (list: Catatan[]) => void }) {
  const [url, setUrl] = useState('');
  const [list, setList] = useState<Catatan[]>(awal || []);
  const [tarik, setTarik] = useState<Catatan | null>(null);
  const mulai = useRef<{ x: number; y: number } | null>(null);
  const bidang = useRef<HTMLDivElement>(null);
  useOverlay(true, onClose);
  useEffect(() => { const u = URL.createObjectURL(foto); setUrl(u); return () => URL.revokeObjectURL(u); }, [foto]);

  const titik = (e: React.PointerEvent) => { const r = bidang.current!.getBoundingClientRect(); return { x: jepit((e.clientX - r.left) / r.width), y: jepit((e.clientY - r.top) / r.height) }; };
  const kotak = (a: { x: number; y: number }, b: { x: number; y: number }): Catatan => ({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y), teks: '' });
  const lepas = (e: React.PointerEvent) => {
    if (!mulai.current) return;
    let k = kotak(mulai.current, titik(e));
    // Hanya diketuk: pakai kotak ukuran bawaan di titik itu
    if (k.w < 0.02 || k.h < 0.008) { const c = mulai.current; k = { x: jepit(Math.min(c.x - 0.13, 0.74)), y: jepit(Math.min(c.y - 0.02, 0.96)), w: 0.26, h: 0.04, teks: '' }; }
    mulai.current = null; setTarik(null); setList((l) => [...l, k]);
  };
  const kurang = list.some((c) => !c.teks.trim());
  return (
    <div role="dialog" aria-modal="true" aria-label="Keterangan dokumen" className="fixed inset-0 z-[80] flex flex-col bg-neutral-950 text-white">
      <div className="flex shrink-0 items-center justify-between px-2 pt-[calc(env(safe-area-inset-top)+6px)]">
        <button onClick={onClose} className="min-h-12 px-3 text-[15px]">Batal</button>
        <p className="text-[16px] font-bold">Keterangan dokumen</p>
        <button onClick={() => onPakai(list.map((c) => ({ ...c, teks: c.teks.trim() })))} disabled={kurang} className="min-h-12 px-3 text-[15px] font-bold text-[#F6D16B] disabled:opacity-40">Simpan</button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-[calc(env(safe-area-inset-bottom)+20px)]">
        <p className="px-4 py-2 text-[13px] leading-snug text-neutral-300">Geser jari di foto untuk mengotaki bagian yang salah, lalu tulis koreksinya di bawah.</p>
        <div ref={bidang} className="relative touch-none select-none"
          onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); mulai.current = titik(e); }}
          onPointerMove={(e) => { if (mulai.current) setTarik(kotak(mulai.current, titik(e))); }}
          onPointerUp={lepas} onPointerCancel={() => { mulai.current = null; setTarik(null); }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {url && <img src={url} alt="Dokumen" draggable={false} className="pointer-events-none block w-full" />}
          {[...list, ...(tarik ? [tarik] : [])].map((c, i) => (
            <span key={i} className="pointer-events-none absolute border-2 border-red-600" style={{ left: `${c.x * 100}%`, top: `${c.y * 100}%`, width: `${c.w * 100}%`, height: `${c.h * 100}%` }}>
              <span className="absolute -top-5 left-0 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-700 px-1 text-[11px] font-bold">{i + 1}</span>
            </span>
          ))}
        </div>
        <div className="space-y-2.5 px-4 pt-3">
          {list.map((c, i) => (
            <div key={i} className="flex items-start gap-2">
              <span className="mt-3 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-red-700 text-[12px] font-bold">{i + 1}</span>
              <textarea value={c.teks} rows={2} maxLength={300} aria-label={`Keterangan nomor ${i + 1}`} placeholder="mis. Alamat seharusnya RT 003 RW 001, sesuai KTP"
                onChange={(e) => setList((l) => l.map((x, j) => (j === i ? { ...x, teks: e.target.value } : x)))}
                className="min-w-0 flex-1 rounded-xl bg-neutral-800 px-3 py-2.5 text-[16px] outline-none placeholder:text-neutral-500 focus:ring-2 focus:ring-[#EDBB3F]" />
              <button onClick={() => setList((l) => l.filter((_, j) => j !== i))} aria-label={`Hapus keterangan nomor ${i + 1}`} className="flex h-11 w-10 shrink-0 items-center justify-center text-red-400"><Ico n="x" className="h-5 w-5" sw={2.2} /></button>
            </div>
          ))}
          <p className="pt-1 text-[12px] leading-snug text-neutral-400">Tulisan di dokumen asli tidak diubah. Koreksi tercetak di bawah foto dengan nama Anda dan tanggalnya.</p>
        </div>
      </div>
    </div>
  );
}
