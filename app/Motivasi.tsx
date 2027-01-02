'use client';
import { useEffect, useState } from 'react';
import { hariIni, motivasiHari } from '../lib/motivasi';
import { nama } from './performa/ui';

// Kata motivasi: muncul satu kali saja, saat aplikasi pertama dibuka setiap harinya (dicatat di HP masing-masing).
const KUNCI = 'mkt-kudus-motivasi';
let terakhir = ''; // cadangan kalau penyimpanan HP tidak bisa dipakai: tetap sekali selama aplikasi terbuka

const sudahTampil = (tgl: string) => {
  if (terakhir === tgl) return true;
  try { return localStorage.getItem(KUNCI) === tgl; } catch { return false; }
};
const sapaan = () => { const j = new Date().getHours(); return j < 11 ? 'Selamat pagi' : j < 15 ? 'Selamat siang' : j < 18 ? 'Selamat sore' : 'Selamat malam'; };

export default function Motivasi({ nama: n }: { nama?: string | null }) {
  const [teks, setTeks] = useState('');

  useEffect(() => {
    // Diperiksa juga saat aplikasi dibuka lagi dari latar belakang, karena harinya bisa sudah berganti
    const cek = () => {
      if (document.visibilityState !== 'visible') return;
      const tgl = hariIni();
      if (sudahTampil(tgl)) return;
      terakhir = tgl;
      try { localStorage.setItem(KUNCI, tgl); } catch { /* abaikan */ }
      setTeks(motivasiHari(tgl));
    };
    cek();
    document.addEventListener('visibilitychange', cek);
    return () => document.removeEventListener('visibilitychange', cek);
  }, []);

  if (!teks) return null;
  const panggil = nama(String(n || '').trim().split(/\s+/)[0] || '');
  const tutup = () => setTeks('');
  return (
    <div role="dialog" aria-modal="true" aria-label="Motivasi hari ini" onClick={tutup}
      className="fixed inset-0 z-[90] flex flex-col bg-gradient-to-b from-[#18213F] to-[#0D1226] px-7 pb-[calc(env(safe-area-inset-bottom)+28px)] pt-[calc(env(safe-area-inset-top)+28px)] text-white"
      style={{ fontFamily: 'var(--font-instrument), system-ui, sans-serif' }}>
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col">
        <p className="text-[15px] text-white/75">{sapaan()}{panggil ? `, ${panggil}` : ''}</p>
        <div className="flex flex-1 flex-col justify-center">
          <img src="/icon-192.png" alt="" width={72} height={72} className="h-[72px] w-[72px] rounded-[20px] ring-1 ring-white/15" />
          <p className="mt-7 text-balance text-[27px] font-bold leading-[1.3] text-[#F6D16B]">{teks}</p>
        </div>
        <button onClick={tutup} className="min-h-13 w-full rounded-full bg-[#EDBB3F] py-3.5 text-[16px] font-bold text-[#18213F] outline-none focus-visible:ring-2 focus-visible:ring-white active:opacity-90">
          Siap, mulai hari ini
        </button>
      </div>
    </div>
  );
}
