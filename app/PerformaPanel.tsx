'use client';
import { CABANG, CABANG_JUDUL } from '../lib/cabang';
import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type TouchEvent } from 'react';
import { KUNCI_PERFORMA, ambilPerformaAwal, bacaCache, hapusCache, simpanCache } from '../lib/cache-hp';
import { AktifCtx, OverlayCtx } from './overlay';
import type { Orang, Pengumuman, Performa } from '../lib/performa-types';
import { PengumumanForm } from './performa/Pengumuman';
import { refreshPush } from './push-client';
import { brandOf, buildCtx, findMe, keyOf, ranking, stories, streak, type BrandKey, type Story } from '../lib/performa-calc';
import { ThemeToggle } from './theme';
import { Sheet, type View } from './performa/ui';
import { Confetti, Ico, vibrate } from './performa/parts';
import Pantau from './performa/Pantau';
const Wrapped = lazy(() => import('./performa/Wrapped'));
const Juara = lazy(() => import('./performa/Juara'));
const Rute = lazy(() => import('./performa/Rute'));
import Saya from './performa/Saya';
const Sorotan = lazy(() => import('./performa/Sorotan'));
const BahanSurvey = lazy(() => import('./performa/Bahan'));
const Insentif = lazy(() => import('./performa/Insentif'));
const InjectP3 = lazy(() => import('./performa/Inject'));
const Plan = lazy(() => import('./performa/Plan'));
import Kejar from './performa/Kejar';
import type { Jenis as JenisLaporan } from './performa/Laporan';
const Laporan = lazy(() => import('./performa/Laporan'));
import { posisiKosong } from '../lib/kesehatan-data';
import { NAMA_OWNER, PIC_TAMBAHAN, TIM_TETAP, gabungTim } from '../lib/posisi-isi';
import { aturBulanArsip, BULAN_KENDAL } from '../lib/arsip-aktif';
import { namaBulan } from '../lib/performa-calc';
const ProspekPage = lazy(() => import('./performa/Prospek'));
const Sinkron = lazy(() => import('./performa/Sinkron'));
const TanyaSK = lazy(() => import('./performa/TanyaSK'));
const BandingPage = lazy(() => import('./performa/Banding'));
const SuratPage = lazy(() => import('./performa/Surat'));
import { suratTerbuka } from '../lib/surat-buka';
const AlatPdf = lazy(() => import('./performa/AlatPdf'));
const TargetMaintain = lazy(() => import('./performa/TargetMaintain'));
const Kudus = lazy(() => import('./performa/Kudus'));
import { bacaBuka } from '../lib/banding-draf';
const PdfSurvey = lazy(() => import('./performa/PdfSurvey'));
const ReportSurveyPage = lazy(() => import('./performa/ReportSurvey'));
const BcpPage = lazy(() => import('./performa/Bcp'));
const ProyeksiPage = lazy(() => import('./performa/Proyeksi'));
const RekapMutasi = lazy(() => import('./performa/RekapMutasi'));
const Kesehatan = lazy(() => import('./performa/Kesehatan'));
const PeringatanData = lazy(() => import('./performa/Kesehatan').then((m) => ({ default: m.PeringatanData })));

// Kerangka aplikasi (gaya sosmed): Pantau (pantauan cabang / Mobilku / Motorku), Plan (plan aktivitas harian), Rute,
// Cari (khusus owner/konsumen), Saya.
// Bahan survey, Insentif, dan Inject P3 dibuka dari halaman Saya.
// Data performa boleh dilihat semua akun terdaftar; nomor HP / kontrak / alamat konsumen tidak pernah dikirim ke sini.

type Akun = { email: string; name?: string; role: 'owner' | 'spv' | 'konsumen' | 'tim'; perfName?: string | null; rekap?: 'penuh' | 'baca' | '' };
type Page = 'pantau' | 'plan' | 'juara' | 'rute' | 'cari' | 'saya' | 'aktivitas' | 'bahan' | 'insentif' | 'inject' | 'laporan' | 'prospek' | 'sinkron' | 'sk' | 'kesehatan' | 'banding' | 'pdf' | 'report' | 'proyeksi' | 'mutasi' | 'surat' | 'alatpdf' | 'bcp' | 'targetma' | 'kudus';
type Slot = (reloadKey: number) => ReactNode;
const SEEN_KEY = 'ck_story_seen';

const readSeen = (): string[] => { try { return JSON.parse(localStorage.getItem(SEEN_KEY) || '[]'); } catch { return []; } };
const storyKey = (s: Story) => `${s.o.nama}|${s.d}`;

// Kerangka singkat saat bagian halaman baru pertama kali diunduh
function MemuatHalaman() {
  return (
    <div aria-label="Memuat" className="space-y-3 px-4 pt-4">
      {Array.from({ length: 3 }).map((_, i) => <div key={i} className="h-24 animate-pulse rounded-[20px] bg-neutral-200/70 dark:bg-neutral-800/70" />)}
    </div>
  );
}
// Setelah layar pertama tampil, bagian aplikasi lain diunduh pelan-pelan di belakang supaya pindah halaman instan
const SIAPKAN: (() => Promise<unknown>)[] = [
  () => import('./performa/Plan'), () => import('./performa/Bahan'), () => import('./performa/Rute'), () => import('./performa/Juara'),
  () => import('./performa/Insentif'), () => import('./performa/Laporan'), () => import('./performa/Proyeksi'), () => import('./performa/ReportSurvey'),
  () => import('./performa/PdfSurvey'), () => import('./performa/Banding'), () => import('./performa/Surat'), () => import('./performa/AlatPdf'), () => import('./performa/Bcp'), () => import('./performa/TargetMaintain'),
  () => import('./performa/Prospek'), () => import('./performa/Inject'), () => import('./performa/RekapMutasi'), () => import('./performa/TanyaSK'),
  () => import('./performa/Sorotan'), () => import('./performa/Wrapped'), () => import('./CariKonsumen'),
];
function siapkanDiBelakang() {
  const idle = (f: () => void) => ((window as { requestIdleCallback?: (f: () => void, o?: { timeout: number }) => void }).requestIdleCallback || ((g: () => void) => setTimeout(g, 300)))(f, { timeout: 3000 });
  let i = 0;
  const lanjut = () => { const f = SIAPKAN[i++]; if (!f) return; f().catch(() => {}).finally(() => idle(lanjut)); };
  idle(lanjut);
}

const PERFORMA_KOSONG: Performa = {
  cabang: CABANG, updated: null, dikirim: '', bulan: { lalu: '', ini: '' }, cabangTotal: { unit: null, amount: null, oi: null }, orang: [],
};

export default function PerformaPanel({ me: akun, cari, aktivitas }: { me: Akun; cari?: Slot; aktivitas?: Slot }) {
  const [dataLive, setData] = useState<Performa | null>(null);
  // Arsip bulan lalu yang sedang dilihat (hanya dibaca); null = bulan berjalan
  const [arsip, setArsip] = useState<{ bulan: string; data: Performa; pilihan: string[]; kendal?: boolean } | null>(null);
  const [kosong, setKosong] = useState(false);
  // Pantauan cabang belum tersambung: halaman lain (Saya, Cari, surat, PDF, …) tetap bisa dipakai dengan data kosong
  const data = arsip?.data || dataLive || (kosong ? PERFORMA_KOSONG : null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const loadedAt = useRef(0);

  const [page, setPage] = useState<Page>('pantau');
  // Halaman sebelumnya, supaya tombol kembali mundur satu halaman (mis. Form banding → Saya → Pantau)
  const [riwayatHal, setRiwayatHal] = useState<Page[]>([]);
  const posisi = useRef<Partial<Record<Page, number>>>({});
  const arah = useRef<'maju' | 'mundur' | 'tab' | null>(null);
  const [lapAwal, setLapAwal] = useState<JenisLaporan>('achievement');
  const brand: BrandKey = 'semua';
  const [wrap, setWrap] = useState(false);
  const [rayakan, setRayakan] = useState<string | null>(null);
  const [rute] = useState<{ mode: 'belum' | 'ulang'; brand: BrandKey; n: number }>({ mode: 'belum', brand: 'semua', n: 0 });
  const [stack, setStack] = useState<View[]>([]);
  const [story, setStory] = useState<number | null>(null);
  const [seen, setSeen] = useState<string[]>([]);
  const [pull, setPull] = useState(0);
  const pullStart = useRef<number | null>(null);
  const [pengumuman, setPengumuman] = useState<Pengumuman[]>([]);
  const [pKey, setPKey] = useState(0);
  const [formP, setFormP] = useState(false);
  const [toast, setToast] = useState('');

  // Lembar/panel dari halaman lain (mis. detail di Cari) ikut ditutup tombol kembali Android
  const overlays = useRef<(() => void)[]>([]);
  const [ovN, setOvN] = useState(0);
  const registerOverlay = useCallback((close: () => void) => {
    overlays.current.push(close);
    setOvN((n) => n + 1);
    return () => {
      const i = overlays.current.lastIndexOf(close);
      if (i >= 0) overlays.current.splice(i, 1);
      setOvN((n) => n - 1);
    };
  }, []);

  /* ---------- Muat data ---------- */
  useEffect(() => {
    let alive = true;
    // Pertama dibuka: tampilkan data terakhir yang tersimpan di HP dulu, sambil mengambil yang baru
    if (reloadKey === 0) { const c = bacaCache<Performa>(KUNCI_PERFORMA, akun.email); if (c) setData((d) => d || c); }
    (async () => {
      setLoading(true); setErr('');
      try {
        const res = await ((reloadKey === 0 && ambilPerformaAwal()) || fetch('/api/performa', { cache: 'no-store' }));
        if (res.status === 401) { hapusCache(); window.location.href = '/login'; return; }
        const json = await res.json();
        if (!alive) return;
        if (!res.ok) setErr(json?.error || 'Performa gagal dimuat.');
        else if (json?.kosong) { setKosong(true); setData(null); }
        else { setKosong(false); setData(json as Performa); loadedAt.current = Date.now(); simpanCache(KUNCI_PERFORMA, json, akun.email); }
      } catch {
        if (alive) setErr('Koneksi bermasalah. Periksa internet lalu coba lagi.');
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => { alive = false; };
  }, [reloadKey]); // eslint-disable-line react-hooks/exhaustive-deps
  // Versi aplikasi saat halaman dibuka; tombol muat ulang memuat kode terbaru kalau sudah ada versi baru
  const versiAwal = useRef('');
  const reload = async () => {
    try {
      const j = await (await fetch('/api/versi', { cache: 'no-store' })).json();
      const v = String(j?.v || '');
      if (v && versiAwal.current && v !== versiAwal.current) { window.location.reload(); return; }
    } catch { /* abaikan */ }
    setReloadKey((k) => k + 1);
  };

  // Pengumuman owner
  useEffect(() => {
    let alive = true;
    fetch('/api/pengumuman', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : { list: [] }))
      .then((j) => { if (alive) setPengumuman(Array.isArray(j?.list) ? j.list : []); }).catch(() => {});
    return () => { alive = false; };
  }, [reloadKey, pKey]);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(''), 2500);
    return () => clearTimeout(t);
  }, [toast]);

  // Versi baru di-deploy saat aplikasi masih terbuka → tawarkan muat ulang (supaya fitur baru, mis. upload foto, muncul)
  const [versiBaru, setVersiBaru] = useState(false);
  // Aplikasi dibuka lagi dari latar dan ternyata versinya sudah lama → langsung dimuat ulang otomatis,
  // kecuali sedang di halaman isian (form banding, surat, report, dst.) supaya ketikan tidak hilang.
  const halamanRef = useRef(page);
  halamanRef.current = page;
  useEffect(() => {
    let disembunyikan = 0;
    const AMAN = ['pantau', 'rute', 'cari', 'saya', 'juara', 'aktivitas', 'insentif', 'laporan', 'proyeksi', 'kesehatan'];
    const cek = async (dariLatar = false) => {
      try {
        const j = await (await fetch('/api/versi', { cache: 'no-store' })).json();
        const v = String(j?.v || '');
        if (!v) return;
        if (!versiAwal.current) { versiAwal.current = v; return; }
        if (v === versiAwal.current) return;
        // Balik dari aplikasi lain (mis. WA) di halaman tanpa isian → langsung pakai versi terbaru, walau ada lembar detail
        // terbuka; kecuali lembar itu berisi isian yang sedang diketik (mis. pengumuman).
        const adaKetikan = [...document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('div.fixed.inset-0 textarea, div.fixed.inset-0 input')]
          .some((el) => !el.hasAttribute('data-boleh-muat') && el.type !== 'file' && el.type !== 'checkbox' && el.type !== 'radio' && !!el.value.trim());
        if (dariLatar && AMAN.includes(halamanRef.current) && !adaKetikan) { window.location.reload(); return; }
        setVersiBaru(true);
      } catch { /* abaikan */ }
    };
    cek();
    const t = setInterval(cek, 10 * 60_000);
    const onVis = () => {
      if (document.visibilityState === 'hidden') { disembunyikan = Date.now(); return; }
      cek(!!disembunyikan && Date.now() - disembunyikan > 30_000);
    };
    document.addEventListener('visibilitychange', onVis);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', onVis); };
  }, []);

  // Halaman dimuat ulang saat form banding masih terbuka (Android mematikan tab di latar) → langsung ke form itu lagi
  useEffect(() => {
    if (bacaBuka()) { setRiwayatHal(['pantau', 'saya']); setPage('banding'); }
    else if (suratTerbuka()) { setRiwayatHal(['pantau', 'saya']); setPage('surat'); }
  }, []);

  // Balik ke aplikasi setelah >5 menit → muat ulang diam-diam
  useEffect(() => {
    const onVis = () => { if (document.visibilityState === 'visible' && Date.now() - loadedAt.current > 300_000) reload(); };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  useEffect(() => { setSeen(readSeen()); }, []);
  const markSeen = (s: Story) => setSeen((prev) => {
    const k = storyKey(s);
    if (prev.includes(k)) return prev;
    const next = [...prev, k].slice(-200);
    try { localStorage.setItem(SEEN_KEY, JSON.stringify(next)); } catch { /* abaikan */ }
    return next;
  });

  /* ---------- Hitungan ---------- */
  const bukaArsip = useCallback(async (bulan?: string) => {
    try {
      const pilihan: string[] = (!arsip?.kendal && arsip?.pilihan) || ((await (await fetch('/api/performa/arsip', { cache: 'no-store' })).json())?.bulan || []);
      const bulanIni = String(dataLive?.updated || '').slice(0, 7);
      const ada = pilihan.filter((b) => b !== bulanIni);
      const b = bulan || ada[0];
      if (!b) {
        const bln = bulanIni ? `${namaBulan(bulanIni)} ${bulanIni.slice(0, 4)}` : 'saat ini';
        // Owner: data yang tampil sekarang bisa langsung diarsipkan (mis. sebelum menyambungkan file bulan baru)
        if (akun.role === 'owner' && dataLive && window.confirm(`Belum ada arsip bulan lalu.\n\nSimpan data ${bln} yang tampil sekarang sebagai arsip? Lakukan ini sebelum menyambungkan file pantauan bulan baru.`)) {
          const r = await fetch('/api/performa/arsip', { method: 'POST' });
          const j = await r.json().catch(() => null);
          setToast(r.ok ? `Arsip ${bln} tersimpan. Bisa dibuka setelah data bulan baru masuk.` : j?.error || 'Arsip gagal disimpan.');
        } else setToast('Belum ada arsip. Data bulan lalu tersimpan otomatis begitu data bulan baru masuk.');
        return;
      }
      const r = await fetch(`/api/performa?bulan=${b}`, { cache: 'no-store' });
      const j = await r.json().catch(() => null);
      if (!r.ok || !j?.arsip) { setToast(j?.error || 'Arsip tidak bisa dibuka.'); return; }
      aturBulanArsip(b);
      setStack([]);
      setArsip({ bulan: b, data: j as Performa, pilihan: ada });
      go('pantau');
    } catch { setToast('Arsip tidak bisa dibuka. Periksa internet.'); }
  }, [arsip, dataLive, page]); // eslint-disable-line react-hooks/exhaustive-deps
  // Arsip Marketing Kendal (Saya › Marketing Kendal): bulan yang sudah lewat, hanya dilihat
  const bukaKendal = async (b: string) => {
    try {
      const r = await fetch(`/api/performa?bulan=${b}&cabang=kendal`, { cache: 'no-store' });
      const j = await r.json().catch(() => null);
      if (!r.ok || !j?.arsip) { setToast(j?.error || 'Arsip Kendal tidak bisa dibuka.'); return; }
      aturBulanArsip(b, 'kendal');
      setStack([]);
      setArsip({ bulan: b, data: j as Performa, pilihan: BULAN_KENDAL, kendal: true });
      go('pantau');
    } catch { setToast('Arsip Kendal tidak bisa dibuka. Periksa internet.'); }
  };
  const tutupArsip = useCallback(() => { aturBulanArsip(''); setStack([]); setArsip(null); }, []);

  const c = useMemo(() => {
    if (!data) return null;
    if (!data.arsip) return buildCtx(data);
    // Arsip: hitungan hari mengikuti akhir bulan arsip
    const [y, m] = data.arsip.split('-').map(Number);
    const akhir = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
    return buildCtx(data, akhir);
  }, [data]);
  const disiapkan = useRef(false);
  useEffect(() => { if (data && !disiapkan.current) { disiapkan.current = true; window.setTimeout(siapkanDiBelakang, 1500); } }, [data]);
  const me: Orang | null = useMemo(() => (data ? findMe(data, akun.perfName, akun.name, akun.email) : null), [data, akun.perfName, akun.name, akun.email]);
  const storyList = useMemo(() => (c ? stories(c, brand, me) : []), [c, brand, me]);
  // Owner adalah SPV: tidak ikut ditagih plan, bukan pilihan PIC survey, dan tidak punya hitungan insentif perorangan
  const spv = akun.role === 'owner' ? me : null;
  // Pilihan PIC survey di Bahan survey: anggota Mobilku dari pantauan, ditambah PIC_TAMBAHAN (Agus & Yoga, Motorku)
  const tim = useMemo(() => gabungTim((data?.orang || []).filter((o) => o !== spv && !posisiKosong(o.nama)
    && (brandOf(o) === 'mobilku' || String(o.nama).toUpperCase().split(/\s+/).some((w) => PIC_TAMBAHAN.includes(w)))).map((o) => o.nama), TIM_TETAP), [data, spv]);
  // PIC survey: tim + Niko (owner juga bisa jadi PIC survey)
  const timSurvey = useMemo(() => gabungTim(tim, [...TIM_TETAP, spv?.nama || NAMA_OWNER]), [tim, spv]);
  // Yang ditagih plan aktivitas: semua anggota di pantauan (Mobilku dan Motorku), kecuali owner sendiri
  const staf = useMemo(() => (data?.orang || []).filter((o) => o !== spv).map((o) => ({ nama: o.nama, brand: brandOf(o) })), [data, spv]);
  const myStreak = c && me ? streak(c, me.nama) : 0;
  // Simpan nama anggota di langganan notifikasi (supaya pesan pagi/sore sesuai orangnya)
  useEffect(() => { if (me) refreshPush(me.nama).catch(() => {}); }, [me?.nama]); // eslint-disable-line react-hooks/exhaustive-deps

  /* ---------- Perayaan: target tembus (sekali per bulan per ukuran) & naik peringkat (sekali per hari) ---------- */
  useEffect(() => {
    if (!c || !me) return;
    const bln = c.today.slice(0, 7);
    const get = (k: string) => { try { return localStorage.getItem(k); } catch { return '1'; } };
    const set = (k: string) => { try { localStorage.setItem(k, '1'); } catch { /* abaikan */ } };
    for (const m of ['amount', 'unit'] as const) {
      const ach = me[m]?.ach;
      const k = `ck_rayakan_${m}_${bln}`;
      if (typeof ach === 'number' && ach >= 1 && !get(k)) {
        set(k); vibrate();
        setRayakan(m === 'amount' ? 'Target amount tembus!' : 'Target unit tembus!');
        const t = setTimeout(() => setRayakan(null), 3800);
        return () => clearTimeout(t);
      }
    }
    const kemarin = data?.riwayat?.kemarin?.rank?.amount;
    if (kemarin?.length) {
      const before = kemarin.indexOf(keyOf(me.nama)) + 1;
      const now = ranking(c, 'amount').find((r) => r.o === me)?.rank || 0;
      const k = `ck_naik_${c.today}`;
      if (before && now && now < before && !get(k)) { set(k); vibrate(); setToast(`Naik ke #${now} amount!`); }
    }
  }, [c, me]); // eslint-disable-line react-hooks/exhaustive-deps

  /* ---------- Tombol kembali Android: tutup panel / sorotan / balik ke Pantau ---------- */
  const push = (v: View) => {
    // Arsip yang hanya boleh dilihat angkanya: daftar konsumen & MA tidak dibuka
    if (data?.angkaSaja && v.t !== 'orang') { setToast('Arsip Kendal hanya menampilkan angka.'); return; }
    setStack((s) => [...s, v]);
  };
  const depth = ovN + stack.length + (story !== null ? 1 : 0) + riwayatHal.length;
  const prevDepth = useRef(0);
  const fromPop = useRef(false);
  const ignorePop = useRef(0);
  const backOne = useRef<() => void>(() => {});
  backOne.current = () => {
    if (overlays.current.length) overlays.current[overlays.current.length - 1]();
    else if (story !== null) setStory(null);
    else if (stack.length) setStack((s) => s.slice(0, -1));
    else if (riwayatHal.length) { arah.current = 'mundur'; setPage(riwayatHal[riwayatHal.length - 1]); setRiwayatHal((h) => h.slice(0, -1)); }
    else if (page !== 'pantau') { arah.current = 'mundur'; setPage('pantau'); }
  };
  useEffect(() => {
    const d = depth - prevDepth.current;
    if (d > 0) for (let i = 0; i < d; i++) window.history.pushState({ perf: true }, '');
    else if (d < 0 && !fromPop.current) { ignorePop.current += 1; window.history.go(d); }
    fromPop.current = false;
    prevDepth.current = depth;
  }, [depth]);
  // Posisi gulir diatur aplikasi sendiri (bawaan browser memulihkan posisi yang salah saat kembali)
  useEffect(() => { try { window.history.scrollRestoration = 'manual'; } catch { /* abaikan */ } }, []);
  useEffect(() => {
    const onPop = () => {
      if (ignorePop.current > 0) { ignorePop.current -= 1; return; }
      fromPop.current = true;
      backOne.current();
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  useEffect(() => {
    document.body.style.overflow = stack.length || story !== null || wrap ? 'hidden' : '';
    return () => { document.body.style.overflow = ''; };
  }, [stack.length, story, wrap]);

  // Dari menu bawah = mulai dari awal (kembali → Pantau); dari dalam halaman = tambah satu langkah
  const go = (p: Page) => {
    if (p === page) return;
    posisi.current[page] = window.scrollY; arah.current = 'maju';
    setRiwayatHal((h) => [...h.filter((x) => x !== p), page].slice(-10));
    setPage(p);
  };
  const goNav = (p: Page) => { posisi.current = {}; arah.current = 'tab'; setRiwayatHal(p === 'pantau' ? [] : ['pantau']); setPage(p); };
  // Tombol ← di header: lewat riwayat browser supaya sama persis dengan tombol kembali HP
  const kembali = () => { if (depth > 0) window.history.back(); else backOne.current(); };

  /* ---------- Halaman yang dibuka sebelumnya tetap hidup; posisi gulir dikembalikan; animasi geser ---------- */
  const hidup = useMemo(() => [...new Set([...riwayatHal, page])], [riwayatHal, page]);
  const wadah = useRef<Partial<Record<Page, HTMLDivElement | null>>>({});
  useLayoutEffect(() => {
    const a = arah.current;
    arah.current = null;
    window.scrollTo(0, a === 'mundur' ? posisi.current[page] ?? 0 : 0);
    const el = wadah.current[page];
    if (!el || (a !== 'maju' && a !== 'mundur')) return;
    // Animasi CSS (ck-in-right/left, otomatis mati kalau HP minta kurangi gerakan); kelas dilepas setelah selesai
    el.classList.remove('ck-in-right', 'ck-in-left');
    void el.offsetWidth;
    el.classList.add(a === 'maju' ? 'ck-in-right' : 'ck-in-left');
    // Kelas harus dilepas: transform yang masih menempel membuat bar "fixed" di halaman ikut bergeser
    const t = window.setTimeout(() => el.classList.remove('ck-in-right', 'ck-in-left'), 320);
    return () => { window.clearTimeout(t); el.classList.remove('ck-in-right', 'ck-in-left'); };
  }, [page]);

  /* ---------- Tarik ke bawah untuk muat ulang ---------- */
  const overlay = ovN > 0 || stack.length > 0 || story !== null || wrap;
  const onTouchStart = (e: TouchEvent) => { pullStart.current = !overlay && window.scrollY <= 0 ? e.touches[0].clientY : null; };
  const onTouchMove = (e: TouchEvent) => {
    if (pullStart.current === null) return;
    const dy = e.touches[0].clientY - pullStart.current;
    setPull(dy > 0 ? Math.min(90, dy * 0.45) : 0);
  };
  const onTouchEnd = () => { if (pull >= 64) reload(); setPull(0); pullStart.current = null; };

  const cabang = (data?.cabang || CABANG).toLowerCase();
  const namaApp = `Marketing ${cabang.replace(/\b\w/g, (h) => h.toUpperCase())}`;
  const TITLE: Record<Page, string> = { pantau: namaApp, plan: 'Plan aktivitas', juara: 'Papan juara', rute: 'Rute visit', cari: 'Cari konsumen', saya: 'Saya', aktivitas: 'Aktivitas tim', bahan: 'Bahan survey', insentif: 'Insentif', inject: 'Inject P3', laporan: 'Laporan', prospek: 'Database prospek', sinkron: 'Perbarui database', sk: 'Tanya SK', kesehatan: 'Kesehatan data', banding: 'Form banding', pdf: 'PDF berkas survey', report: 'Report survey', proyeksi: 'Proyeksi sales', mutasi: 'Rekap mutasi rekening', surat: 'Surat IM', alatpdf: 'Alat PDF', bcp: 'Format BCP', targetma: 'Target maintain MA', kudus: 'Rekap Kudus' };

  const halaman = (k: Page): ReactNode => (
    k === 'cari' ? (cari ? cari(reloadKey) : null) : k === 'aktivitas' ? (aktivitas ? aktivitas(reloadKey) : null)
          : k === 'bahan' ? <BahanSurvey akun={akun} me={me} tim={timSurvey} reloadKey={reloadKey} onInsentif={() => go('insentif')} onFoto={() => { setLapAwal('bahan'); go('laporan'); }} />
          : k === 'insentif' ? <Insentif c={c} me={me} akun={akun} reloadKey={reloadKey} onBahan={() => go('bahan')} />
          : k === 'plan' ? <Plan c={c} me={me} akun={akun} tim={timSurvey} staf={staf} cabang={data?.cabang || CABANG} reloadKey={reloadKey} onInsentif={() => go('insentif')} onFotoBahan={() => { setLapAwal('bahan'); go('laporan'); }} />
          : k === 'inject' ? <InjectP3 akun={akun} cabang={data?.cabang || CABANG} reloadKey={reloadKey} />
          : loading && !data ? (
          <div className="space-y-3 px-4 pt-4">
            <div className="flex gap-3">{Array.from({ length: 4 }).map((_, i) => <div key={i} className="h-16 w-16 animate-pulse rounded-full bg-neutral-200 dark:bg-neutral-800" />)}</div>
            {Array.from({ length: 4 }).map((_, i) => <div key={i} className="h-28 animate-pulse rounded-[20px] bg-neutral-200/70 dark:bg-neutral-800/70" />)}
          </div>
        ) : err && !data ? (
          <div className="mx-4 mt-4 rounded-2xl bg-red-50 p-4 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-300">
            {err}
            <button onClick={reload} className="mt-3 block min-h-11 rounded-full bg-red-700 px-5 font-semibold text-white">Coba lagi</button>
          </div>
        ) : k === 'pantau' && kosong && !arsip && akun.rekap ? <Kudus />
          : !data || !c || (kosong && !arsip && k === 'pantau') ? (
          <div className="mx-4 mt-4 rounded-2xl border border-neutral-200 p-8 text-center dark:border-neutral-800">
            <p className="font-semibold">Belum ada data performa</p>
            <p className="mt-1 text-sm text-neutral-500">Data muncul setelah Apps Script pantauan cabang mengirim kiriman pertamanya.</p>
          </div>
        ) : (
          <>
            {k === 'pantau' && (
              <Pantau c={c} me={me} akun={akun} push={push}
                pengumuman={pengumuman} isOwner={akun.role === 'owner'} onPengumuman={() => setPKey((k) => k + 1)} buatPengumuman={() => setFormP(true)}
                openWrapped={() => setWrap(true)} onInject={() => go('inject')} onTargetMa={() => go('targetma')}
                kejar={(cek) => <Kejar c={c} me={me} spv={spv} isOwner={akun.role === 'owner'} reloadKey={reloadKey} cek={cek} onBahan={() => go('bahan')} />} />
            )}
            {k === 'laporan' && <>{akun.role === 'owner' && data && <div className="px-4 pt-4"><PeringatanData data={data} onBuka={() => go('kesehatan')} /></div>}<Laporan key={lapAwal} c={c} spv={spv} awal={lapAwal} tim={tim} aku={me?.nama || akun.perfName || ''} semua={akun.role === 'owner' || akun.role === 'spv'} /></>}
            {k === 'sinkron' && akun.role === 'owner' && <Sinkron />}
            {k === 'sk' && <TanyaSK akun={akun} reloadKey={reloadKey} />}
            {k === 'kesehatan' && akun.role === 'owner' && <Kesehatan data={dataLive} />}
            {k === 'pdf' && <PdfSurvey petugas={akun.perfName || akun.name || ''} />}
            {k === 'mutasi' && <RekapMutasi />}
            {k === 'proyeksi' && <ProyeksiPage c={c} me={me} akun={akun} onFoto={() => { setLapAwal('proyeksi'); go('laporan'); }} />}
            {k === 'report' && <ReportSurveyPage akun={akun} reloadKey={reloadKey} onBanding={() => go('banding')} onBcp={() => go('bcp')} />}
            {k === 'bcp' && <BcpPage akun={akun} reloadKey={reloadKey} onBaBcp={() => go('surat')} />}
            {k === 'banding' && <BandingPage akun={akun} reloadKey={reloadKey} />}
            {k === 'surat' && <SuratPage akun={akun} reloadKey={reloadKey} />}
            {k === 'alatpdf' && <AlatPdf />}
            {k === 'targetma' && <TargetMaintain c={c} me={me} akun={akun} />}
            {k === 'kudus' && akun.rekap && <Kudus />}
            {k === 'prospek' && <ProspekPage akun={akun} tim={staf.map((x) => x.nama)} reloadKey={reloadKey} cabang={String(data?.cabang || CABANG_JUDUL)} />}
            {k === 'juara' && <Juara c={c} me={me} push={push} storyList={storyList} seen={(s) => seen.includes(storyKey(s))} openStory={setStory} />}
            {k === 'rute' && <Rute key={`${rute.mode}-${rute.brand}-${rute.n}`} data={data} push={push} mode0={rute.mode} brand0={rute.n ? rute.brand : (me && brandOf(me)) || 'semua'} />}
            {k === 'saya' && <Saya c={c} me={me} akun={akun} onKendal={akun.rekap ? bukaKendal : undefined} push={push} onCari={cari ? () => go('cari') : undefined} onAktivitas={aktivitas ? () => go('aktivitas') : undefined} onWrapped={() => setWrap(true)} onBahan={() => go('bahan')} onInsentif={() => go('insentif')} onInject={() => go('inject')} onJuara={() => go('juara')} onLaporan={() => { setLapAwal('achievement'); go('laporan'); }} onReportSore={() => { setLapAwal('sore'); go('laporan'); }} onArsip={() => bukaArsip()} onProspek={() => go('prospek')} onSK={() => go('sk')} onBanding={() => go('banding')} onPdf={() => go('pdf')} onReport={() => go('report')} onBcp={() => go('bcp')} onTargetMa={() => go('targetma')} onKudus={akun.rekap ? () => go('kudus') : undefined} onProyeksi={() => go('proyeksi')} onMutasi={() => go('mutasi')} onSurat={() => go('surat')} onAlatPdf={() => go('alatpdf')} onKesehatan={akun.role === 'owner' ? () => go('kesehatan') : undefined} onSinkron={akun.role === 'owner' ? () => go('sinkron') : undefined} onPengumuman={akun.role === 'owner' ? () => setFormP(true) : undefined} />}
          </>
        )
  );
  const UTAMA: Page[] = ['pantau', 'plan', 'rute', 'cari', 'saya'];
  const NAV: [Page, string, string][] = [
    ['pantau', 'chart', 'Pantau'], ['plan', 'list', 'Plan'], ['rute', 'pin', 'Rute'],
    ...(cari ? [['cari', 'search', 'Cari'] as [Page, string, string]] : []),
    ['saya', 'user', 'Saya'],
  ];

  return (
    <OverlayCtx.Provider value={registerOverlay}>
    <div className="min-h-dvh bg-white text-neutral-900 dark:bg-neutral-950 dark:text-neutral-50 lg:pl-24"
      style={{ fontFamily: 'var(--font-instrument), system-ui, sans-serif' }}
      onTouchStart={onTouchStart} onTouchMove={onTouchMove} onTouchEnd={onTouchEnd}>
      <div className={`mx-auto max-w-xl overflow-x-clip pb-[calc(84px+env(safe-area-inset-bottom))] lg:pb-8 ${page === 'cari' ? 'lg:max-w-6xl' : 'lg:max-w-5xl'}`}>
        {/* Header menempel di atas */}
        <header className="sticky top-0 z-30 bg-white/95 pt-[env(safe-area-inset-top)] backdrop-blur dark:bg-neutral-950/95">
          <div className={`flex items-center justify-between gap-2 pl-4 pr-1.5 pt-2 ${page === 'pantau' ? '' : 'border-b border-neutral-200 pb-2 dark:border-neutral-800'}`}>
            <div className="min-w-0">
              {page === 'pantau' ? (
                <h1 className="flex items-center gap-2.5 truncate text-[21px] font-bold tracking-tight">
                  <img src="/icon-192.png" alt="" width={30} height={30} className="h-[30px] w-[30px] shrink-0 rounded-full bg-white" />
                  <span className="truncate">{namaApp}</span>
                </h1>
              ) : UTAMA.includes(page) ? (
                <h1 className="truncate text-[22px] font-bold tracking-tight">{TITLE[page]}</h1>
              ) : (
                <div className="-ml-3 flex min-w-0 items-center">
                  <button onClick={kembali} aria-label="Kembali" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full active:bg-neutral-100 dark:active:bg-neutral-800">
                    <Ico n="left" className="h-6 w-6" sw={2.2} />
                  </button>
                  <h1 className="truncate text-[20px] font-bold tracking-tight">{TITLE[page]}</h1>
                </div>
              )}
            </div>
            <div className="flex shrink-0 items-center">
              {myStreak > 1 && (
                <button onClick={() => go('saya')} aria-label={`${myStreak} hari kerja beruntun ada aktivitas`}
                  className="mr-0.5 flex h-9 items-center gap-1 whitespace-nowrap rounded-full bg-[#FFF4E0] px-2.5 text-sm font-bold text-[#8A4700] dark:bg-[#2A1E0C] dark:text-[#F7C98A]">
                  <Ico n="flame" className="h-4 w-4" fill="#F2A33A" sw={1.6} />{myStreak}
                </button>
              )}
              <ThemeToggle className="h-12 w-12" />
              <button onClick={reload} aria-label="Muat ulang" className="flex h-12 w-12 items-center justify-center rounded-full active:scale-95">
                <Ico n="refresh" className={`h-[22px] w-[22px] ${loading ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>
        </header>

        {/* Indikator tarik untuk muat ulang */}
        {pull > 0 && (
          <div className="flex justify-center overflow-hidden" style={{ height: pull }}>
            <span className={`mt-3 flex h-9 w-9 items-center justify-center rounded-full bg-neutral-100 dark:bg-neutral-900 ${pull >= 64 ? 'text-neutral-900 dark:text-white' : 'text-neutral-400'}`}>
              <span style={{ transform: `translateX(${Math.round((pull / 90) * 12 - 6)}px)` }} className={pull >= 64 ? 'ck-pop' : ''}>
                <Ico n="car" className="h-5 w-5" sw={2} />
              </span>
            </span>
          </div>
        )}

        {arsip && (
          <div className="sticky top-[calc(env(safe-area-inset-top)+57px)] z-20 flex items-center gap-2 border-b border-amber-200 bg-amber-50 px-4 py-2 text-[13px] text-amber-900 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-200">
            <span className="min-w-0 flex-1">
              <b>Arsip {arsip.kendal ? 'Kendal' : `${namaBulan(arsip.bulan)} ${arsip.bulan.slice(0, 4)}`}</b>{arsip.kendal ? '' : ' · hanya dilihat'}{!arsip.kendal && arsip.data.updated ? ` · data per ${Number(arsip.data.updated.slice(8, 10))} ${namaBulan(arsip.data.updated.slice(0, 7))}` : ''}
            </span>
            {arsip.pilihan.length > 1 && (
              <select value={arsip.bulan} onChange={(e) => (arsip.kendal ? bukaKendal : bukaArsip)(e.target.value)} aria-label="Pilih bulan arsip" className="min-h-9 rounded-lg border border-amber-300 bg-white px-1 text-[13px] dark:border-amber-800 dark:bg-neutral-900">
                {arsip.pilihan.map((b) => <option key={b} value={b}>{namaBulan(b)} {b.slice(0, 4)}</option>)}
              </select>
            )}
            <button onClick={tutupArsip} className="min-h-9 shrink-0 rounded-lg bg-amber-900 px-3 font-semibold text-white dark:bg-amber-200 dark:text-amber-950">{arsip.kendal ? 'Tutup' : 'Bulan ini'}</button>
          </div>
        )}

        {hidup.map((k) => (
          <div key={k} hidden={k !== page} data-halaman={k} data-aktif={k === page ? '' : undefined} ref={(el) => { wadah.current[k] = el; }}>
            <AktifCtx.Provider value={k === page}><Suspense fallback={<MemuatHalaman />}>{halaman(k)}</Suspense></AktifCtx.Provider>
          </div>
        ))}
      </div>

      {/* Navigasi bawah gaya Android */}
      {versiBaru && (
        <div className="fixed inset-x-0 bottom-[calc(76px+env(safe-area-inset-bottom))] z-[60] flex justify-center px-4">
          <div className="flex w-full max-w-xl items-center gap-3 rounded-2xl bg-neutral-900 py-2 pl-4 pr-2 text-sm text-white shadow-lg dark:bg-white dark:text-neutral-900">
            <span className="min-w-0 flex-1 font-semibold">Versi baru aplikasi tersedia</span>
            <button onClick={() => window.location.reload()} className="min-h-10 rounded-xl bg-white px-4 font-bold text-neutral-900 dark:bg-neutral-900 dark:text-white">Muat ulang</button>
          </div>
        </div>
      )}
      <nav aria-label="Menu utama" className="fixed inset-x-0 bottom-0 z-30 border-t border-neutral-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur dark:border-neutral-800 dark:bg-neutral-950/95 lg:inset-x-auto lg:inset-y-0 lg:left-0 lg:flex lg:w-24 lg:items-center lg:border-r lg:border-t-0 lg:pb-0">
        <div className="mx-auto grid max-w-xl lg:flex lg:w-full lg:max-w-none lg:flex-col lg:gap-1" style={{ gridTemplateColumns: `repeat(${NAV.length}, minmax(0, 1fr))` }}>
          {NAV.map(([k, icon, label]) => {
            const on = k === page || (k === 'saya' && (page === 'aktivitas' || page === 'bahan' || page === 'insentif' || page === 'inject' || page === 'juara' || page === 'laporan' || page === 'prospek' || page === 'sinkron' || page === 'sk' || page === 'kesehatan' || page === 'banding' || page === 'pdf' || page === 'report' || page === 'proyeksi' || page === 'mutasi' || page === 'surat' || page === 'alatpdf' || page === 'bcp' || page === 'targetma' || page === 'kudus'));
            return (
              <button key={k} onClick={() => (k === page ? window.scrollTo({ top: 0, behavior: 'smooth' }) : goNav(k))}
                aria-current={on ? 'page' : undefined}
                className={`flex min-h-16 flex-col items-center justify-center gap-1 text-xs lg:min-h-[72px] lg:w-full ${on ? 'font-bold text-neutral-900 dark:text-white' : 'font-medium text-neutral-500 dark:text-neutral-400'}`}>
                <span className={`flex h-8 items-center justify-center rounded-full transition ${NAV.length > 5 ? 'w-12' : 'w-14'} ${on ? 'bg-neutral-200/80 dark:bg-neutral-800' : ''}`}>
                  <Ico n={icon} className="h-[22px] w-[22px]" sw={on ? 2.2 : 1.9} />
                </span>
                {label}
              </button>
            );
          })}
        </div>
      </nav>

      {stack.length > 0 && data && c && (
        <Sheet stack={stack} data={data} push={push}
          pop={() => setStack((s) => s.slice(0, -1))} close={() => setStack([])}
          rankOf={(n) => {
            const r = [...c.sales].filter((o) => typeof o.amount?.ach === 'number').sort((a, b) => (b.amount!.ach as number) - (a.amount!.ach as number));
            return [r.findIndex((o) => o.nama === n) + 1, r.length];
          }} />
      )}

      {formP && (
        <PengumumanForm onClose={() => setFormP(false)}
          onSaved={(n) => { setFormP(false); setPKey((k) => k + 1); setToast(n ? `Pengumuman terkirim ke ${n} HP` : 'Pengumuman disematkan'); }} />
      )}
      {toast && (
        <div className="fixed inset-x-0 bottom-[calc(96px+env(safe-area-inset-bottom))] z-50 flex justify-center px-5">
          <div className="rounded-full bg-neutral-900 px-4 py-2 text-sm font-semibold text-white dark:bg-white dark:text-neutral-900">{toast}</div>
        </div>
      )}

      {wrap && c && <Suspense fallback={null}><Wrapped c={c} me={me} onClose={() => setWrap(false)} /></Suspense>}

      {rayakan && (
        <div className="pointer-events-none fixed inset-0 z-[60]" aria-live="polite">
          <Confetti n={42} />
          <div className="absolute inset-x-0 top-[calc(env(safe-area-inset-top)+84px)] flex justify-center px-5">
            <div className="ck-pop rounded-2xl bg-neutral-900 px-5 py-3 text-center text-white shadow-lg dark:bg-white dark:text-neutral-900">
              <p className="text-lg font-bold">{rayakan}</p>
              <p className="text-[13px] opacity-75">Mantap! Pertahankan sampai akhir bulan.</p>
            </div>
          </div>
        </div>
      )}

      {story !== null && c && storyList.length > 0 && (
        <Suspense fallback={null}>
          <Sorotan list={storyList} start={Math.min(story, storyList.length - 1)} c={c} onSeen={markSeen}
            onClose={() => setStory(null)} onProfile={(o) => { setStory(null); push({ t: 'orang', o }); }} />
        </Suspense>
      )}
    </div>
    </OverlayCtx.Provider>
  );
}
