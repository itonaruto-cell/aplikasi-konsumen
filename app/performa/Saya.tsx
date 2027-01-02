'use client';
import { CABANG_JUDUL } from '../../lib/cabang';
import { useEffect, useState, type ReactNode } from 'react';
import { periksaData } from '../../lib/kesehatan-data';
import type { Orang } from '../../lib/performa-types';
import { badges, ranking, streak, type Ctx } from '../../lib/performa-calc';
import { ThemeToggle } from '../theme';
import { OrangDetail, angka, nama, rp, type Push } from './ui';
import { Avatar, Card, Ico } from './parts';
import { NotifSetting } from './Notif';
import { BULAN_KENDAL } from '../../lib/arsip-aktif';

const namaBulanPanjang = (b: string) => new Date(`${b}-01T00:00:00Z`).toLocaleDateString('id-ID', { month: 'long', year: 'numeric', timeZone: 'UTC' });

type Me = { email: string; name?: string; role: 'owner' | 'spv' | 'konsumen' | 'tim'; rekap?: 'penuh' | 'baca' | '' };

export default function Saya({ c, me, akun, push, onCari, onAktivitas, onWrapped, onBahan, onInsentif, onInject, onJuara, onPengumuman, onLaporan, onProspek, onSinkron, onSK, onKesehatan, onBanding, onPdf, onReport, onProyeksi, onMutasi, onSurat, onAlatPdf, onReportSore, onArsip, onBcp, onTargetMa, onKudus, onKendal }: {
  c: Ctx; me: Orang | null; akun: Me; push: Push; onCari?: () => void; onAktivitas?: () => void; onWrapped?: () => void;
  onBahan?: () => void; onInsentif?: () => void; onInject?: () => void; onJuara?: () => void; onPengumuman?: () => void; onLaporan?: () => void; onProspek?: () => void; onSinkron?: () => void; onSK?: () => void; onKesehatan?: () => void; onBanding?: () => void; onPdf?: () => void; onReport?: () => void; onProyeksi?: () => void; onMutasi?: () => void; onSurat?: () => void; onAlatPdf?: () => void; onReportSore?: () => void; onArsip?: () => void; onBcp?: () => void; onTargetMa?: () => void; onKudus?: () => void; onKendal?: (bulan: string) => void;
}) {
  const amount = ranking(c, 'amount');
  const rank = me ? amount.find((r) => r.o === me)?.rank || 0 : 0;
  const st = me ? streak(c, me.nama) : 0;
  const mine = me ? badges(c).map((b) => ({ ...b, on: b.holders.includes(me) })) : [];
  const ico = (n: string) => <Ico n={n} className="h-5 w-5 shrink-0 text-neutral-500" />;
  const sehat = onKesehatan ? periksaData(c.data) : null;
  const masalah = sehat ? sehat.filter((x) => x.tingkat === 'bahaya').length : 0;
  const waspada = sehat ? sehat.filter((x) => x.tingkat === 'waspada').length : 0;
  type Item = { judul: string; sub: string; ico: ReactNode; on?: () => void; badge?: string; badgeCls?: string };
  const GRUP: [string, Item[], { id: string; ikon: string; warna: string }][] = [
    ['Kerja harian', [
      { judul: 'Database prospek', sub: 'Input, impor Google Maps, follow up dengan foto bukti', ico: ico('users'), on: onProspek },
      { judul: 'Bahan survey', sub: 'Belum disurvey dan sedang diproses', ico: ico('pin'), on: onBahan },
      { judul: 'Inject P3', sub: 'Ajukan konsumen, unduh daftar untuk HO', ico: ico('users'), on: onInject },
      { judul: 'Target maintain MA', sub: 'Target per MA (Kuning–Putih), sisa hari kerja, saran jadwal & report', ico: ico('check'), on: onTargetMa },
      { judul: 'Tanya SK', sub: 'Tanya jawab & dokumen SK approval, survey, BPKB, MobilKu', ico: ico('list'), on: onSK },
    ], { id: 'harian', ikon: 'pin', warna: WARNA.hijau }],
    ['Survey & dokumen', [
      { judul: 'Report survey (6C + 1E + 1P)', sub: 'Hasil survey per unsur, salin langsung ke WA', ico: ico('list'), on: onReport },
      { judul: 'Format aplikasi BCP', sub: 'Data aplikasi + Note MAO dari 6C 1EP, salin ke WA', ico: ico('edit'), on: onBcp },
      { judul: 'PDF berkas survey', sub: 'Foto per kategori → PDF, bagikan sekaligus ke WA', ico: ico('share'), on: onPdf },
      { judul: 'Alat PDF', sub: 'Perjelas foto (filter scan), JPG↔PDF, gabung, pisah, putar, kecilkan PDF & JPG, buka password', ico: ico('share'), on: onAlatPdf },
      { judul: 'Rekap mutasi rekening', sub: 'PDF Mandiri / BCA / BRI / BNI → kredit per bulan & rata-rata, ke WA', ico: ico('chart'), on: onMutasi },
      { judul: 'Form banding (F-761)', sub: 'Reason, analisa 6C, SWOT & foto → Excel untuk G Suite', ico: ico('edit'), on: onBanding },
      { judul: 'Surat IM / berita acara', sub: 'IM SAKPOLE, Copcan ubah POT, Take Over, Tidak revisi STNK → Word', ico: ico('list'), on: onSurat },
    ], { id: 'dokumen', ikon: 'edit', warna: WARNA.ungu }],
    ['Laporan & performa', [
      { judul: 'Proyeksi sales', sub: 'Tercapai + bahan vs target & bulan lalu', ico: ico('up'), on: onProyeksi },
      { judul: 'Report sore', sub: 'Plan & realisasi, achievement, follow up, update bahan · gambar', ico: ico('share'), on: onReportSore },
      { judul: 'Laporan bergambar', sub: 'Achievement, aktivitas & follow up, siap unduh', ico: ico('chart'), on: onLaporan },
      { judul: 'Performa bulan lalu', sub: 'Buka arsip pantauan bulan sebelumnya: angka & daftar konsumen', ico: ico('list'), on: onArsip },
      { judul: 'Papan juara', sub: 'Peringkat amount, unit, visit, dan maintain', ico: ico('trophy'), on: onJuara },
      { judul: 'Insentif', sub: 'Hasil hitungan HO dan simulasi bulan ini', ico: ico('value'), on: onInsentif },
    ], { id: 'laporan', ikon: 'chart', warna: WARNA.biru }],
    ['Rekap Kudus', [
      { judul: 'Rekap sales Kudus 2023–2026', sub: akun.rekap === 'penuh' ? 'LTV & status top up konsumen Mobilku, agent retail, No HP & noted' : 'LTV & status top up konsumen Mobilku', ico: ico('chart'), on: onKudus },
    ], { id: 'kudus', ikon: 'pin', warna: WARNA.emas }],
    ['Marketing Kendal (arsip)', BULAN_KENDAL.map((b) => ({
      judul: `Kendal ${namaBulanPanjang(b)}`, sub: akun.rekap === 'penuh' ? 'Sales, aktivitas, konsumen cair & order in tim Kendal' : 'Angka sales & aktivitas tim Kendal', ico: ico('list'),
      on: onKendal && (() => onKendal(b)),
    })), { id: 'kendal', ikon: 'list', warna: WARNA.biru }],
    ['Kelola (owner)', [
      { judul: 'Kesehatan data', sub: masalah || waspada ? 'Ada data pantauan yang perlu dicek' : 'Kiriman, tarikan sales & isi sheet pantauan', ico: ico('check'), on: onKesehatan,
        badge: masalah ? `${masalah} masalah` : waspada ? `${waspada} cek` : 'Aman',
        badgeCls: masalah ? 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300' : waspada ? 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-300' : 'bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300' },
      { judul: 'Perbarui database konsumen', sub: 'Dari tab KA, SALES & MAPS ke Sheet1', ico: ico('edit'), on: onSinkron },
      { judul: 'Buat pengumuman', sub: 'Disematkan di Pantau dan dikirim ke HP tim', ico: ico('share'), on: onPengumuman },
    ], { id: 'kelola', ikon: 'check', warna: WARNA.merah }],
  ];
  const [buka, toggle] = useLipat();
  const badgeOn = mine.filter((b) => b.on).length;
  const ringkas = me && (me.unit || me.amount)
    ? [me.unit && `${angka(me.unit.ini)}${me.unit.target ? `/${angka(me.unit.target)}` : ''} unit`, me.amount && rp(me.amount.ini)].filter(Boolean).join(' · ')
    : 'Sales, aktivitas & konsumen kamu';
  const role = akun.role === 'owner' ? 'Owner' : akun.role === 'spv' ? 'SPV · plan & bahan tim' : akun.role === 'konsumen' ? 'Tim + database konsumen' : 'Tim';

  return (
    <div className="px-4 pb-10 pt-4">
      {me ? (
        <>
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[22px] font-bold leading-tight tracking-tight">{nama(me.nama)}</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {me.brand && <span className="rounded-full bg-neutral-100 px-2.5 py-1 text-[13px] dark:bg-neutral-900">{nama(me.brand)}</span>}
                {rank > 0 && <span className="rounded-full bg-neutral-100 px-2.5 py-1 text-[13px] dark:bg-neutral-900">Peringkat {rank} amount</span>}
                {st > 0 && (
                  <span className="flex items-center gap-1 rounded-full bg-[#FFF4E0] px-2.5 py-1 text-[13px] font-bold text-[#8A4700] dark:bg-[#2A1E0C] dark:text-[#F7C98A]">
                    <Ico n="flame" className="h-3.5 w-3.5" fill="#F2A33A" sw={1.6} />{st} hari beruntun
                  </span>
                )}
              </div>
            </div>
            <Avatar o={me} size={72} className="text-2xl" />
          </div>

          <Lipat id="performa" judul="Performa saya" sub={ringkas} ikon="up" warna={WARNA.navy} buka={buka.has('performa')} onToggle={() => toggle('performa')} className="mt-6">
            <div className="px-1 pb-4 pt-1">
              <OrangDetail o={me} rank={rank} total={amount.filter((r) => r.rank).length} data={c.data} push={push} hideHeader />
            </div>
          </Lipat>

          {c.sales.includes(me) && mine.length > 0 && (
            <Lipat id="badge" judul="Badge kamu" sub={badgeOn ? `${badgeOn} dari ${mine.length} terbuka` : `${mine.length} badge menunggu dibuka`} ikon="trophy" warna={WARNA.emas}
              buka={buka.has('badge')} onToggle={() => toggle('badge')}>
              <div className="flex gap-2.5 overflow-x-auto px-4 pb-4 [scrollbar-width:none]">
                {mine.map((b) => (
                  <div key={b.id} className={`flex w-[124px] shrink-0 flex-col gap-1.5 rounded-2xl p-3 ${b.on
                    ? 'bg-neutral-900 text-white dark:ring-1 dark:ring-neutral-800'
                    : 'border border-dashed border-neutral-300 text-neutral-500 dark:border-neutral-700'}`}>
                    <span className={b.on ? 'text-[#F5C451]' : ''}><Ico n={b.on ? 'trophy' : 'lock'} className="h-6 w-6" sw={1.8} /></span>
                    <span className="text-sm font-bold">{b.label}</span>
                    <span className={`text-xs ${b.on ? 'text-neutral-300' : ''}`}>{b.desc}</span>
                  </div>
                ))}
              </div>
            </Lipat>
          )}
        </>
      ) : (
        <Card className="p-4">
          <p className="text-[15px] font-bold">{akun.name || akun.email}</p>
          <p className="mt-1 text-sm leading-relaxed text-neutral-500">
            Akun ini belum tertaut ke nama di pantauan cabang, jadi performa pribadi belum bisa ditampilkan.
            {akun.role === 'owner'
              ? ' Isi kolom C (NAMA) di tab AKSES dengan nama persis seperti di sheet pantauan untuk tiap email anggota.'
              : ' Minta owner mengisi nama kamu di kolom C tab AKSES.'}
          </p>
        </Card>
      )}

      <p className="mb-1 mt-7 px-1 text-[13px] font-bold uppercase tracking-wide text-neutral-500">Menu</p>
      {GRUP.map(([judul, isi, g]) => {
        const ada = isi.filter((x) => x.on);
        if (!ada.length) return null;
        const tanda = ada.find((x) => x.badge && x.badgeCls && !/aman/i.test(x.badge));
        return (
          <Lipat key={g.id} id={g.id} judul={judul} jumlah={ada.length} ikon={g.ikon} warna={g.warna}
            sub={ada.slice(0, 3).map((x) => x.judul).join(' · ') + (ada.length > 3 ? ' …' : '')}
            badge={tanda ? <span className={`rounded-full px-2 py-0.5 text-[12px] font-bold ${tanda.badgeCls}`}>{tanda.badge}</span> : undefined}
            buka={buka.has(g.id)} onToggle={() => toggle(g.id)}>
            {ada.map((x) => (
              <button key={x.judul} onClick={x.on} className={BARIS}>
                {x.ico}
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px]">{x.judul}</span>
                  <span className="block text-[13px] text-neutral-500">{x.sub}</span>
                </span>
                {!!x.badge && <span className={`rounded-full px-2 py-0.5 text-[12px] font-bold ${x.badgeCls}`}>{x.badge}</span>}
                <Ico n="right" className="h-[18px] w-[18px] text-neutral-400" sw={2} />
              </button>
            ))}
          </Lipat>
        );
      })}

      <Lipat id="akun" judul="Akun & pengaturan" sub={`${akun.email} · ${role}`} ikon="user" warna={WARNA.abu} buka={buka.has('akun')} onToggle={() => toggle('akun')}>
        <div className="border-t border-neutral-200 dark:border-neutral-800"><NotifSetting nama={me?.nama || ''} /></div>
        <div className="flex min-h-14 items-center gap-3 px-4">
          <span className="flex-1 text-[15px]">Mode terang / gelap</span>
          <ThemeToggle className="h-11 w-11 border border-neutral-200 dark:border-neutral-800" />
        </div>
        {onWrapped && (
          <button onClick={onWrapped} className={BARIS}>
            <Ico n="trophy" className="h-5 w-5 text-[#B07A00] dark:text-[#F5C451]" />
            <span className="flex-1 text-[15px]">{CABANG_JUDUL} Wrapped bulan ini</span>
            <Ico n="right" className="h-[18px] w-[18px] text-neutral-400" sw={2} />
          </button>
        )}
        {onAktivitas && (
          <button onClick={onAktivitas} className={BARIS}>
            <Ico n="users" className="h-5 w-5 text-neutral-500" />
            <span className="flex-1 text-[15px]">Aktivitas tim (siapa yang buka aplikasi)</span>
            <Ico n="right" className="h-[18px] w-[18px] text-neutral-400" sw={2} />
          </button>
        )}
        {onCari && (
          <button onClick={onCari} className={BARIS}>
            <Ico n="search" className="h-5 w-5 text-neutral-500" />
            <span className="flex-1 text-[15px]">Cari konsumen</span>
            <Ico n="right" className="h-[18px] w-[18px] text-neutral-400" sw={2} />
          </button>
        )}
      </Lipat>

      <a href="/api/auth/logout" className="mt-6 flex min-h-12 items-center justify-center gap-2 rounded-full text-[15px] font-semibold text-red-700 active:bg-red-50 dark:text-red-400 dark:active:bg-red-950/40">
        <Ico n="logout" className="h-5 w-5" />Keluar
      </a>
    </div>
  );
}

// Warna petak ikon tiap lipatan (lembut di mode terang, redup di mode gelap)
const WARNA = {
  navy: 'bg-[#E8EEF9] text-[#1B2F5B] dark:bg-[#16223D] dark:text-[#AFC3EC]',
  emas: 'bg-[#FFF4E0] text-[#8A4700] dark:bg-[#2A1E0C] dark:text-[#F7C98A]',
  hijau: 'bg-[#E5F3EC] text-[#1D6A4B] dark:bg-[#0F2A1F] dark:text-[#8FD1B0]',
  ungu: 'bg-[#EFEAFB] text-[#5B3FA8] dark:bg-[#211A36] dark:text-[#C3B3F2]',
  biru: 'bg-[#E3F2F7] text-[#0E6178] dark:bg-[#0E2830] dark:text-[#8ACFE2]',
  merah: 'bg-[#FCE9EC] text-[#9B1C31] dark:bg-[#2E1218] dark:text-[#F2A7B3]',
  abu: 'bg-neutral-100 text-neutral-700 dark:bg-neutral-900 dark:text-neutral-300',
};
const BARIS = 'flex min-h-14 w-full items-center gap-3 border-t border-neutral-200 px-4 py-2 text-left active:bg-neutral-50 dark:border-neutral-800 dark:active:bg-neutral-900';

// Lipatan yang sedang terbuka diingat di HP ini (semua tertutup saat pertama kali)
const KUNCI_LIPAT = 'saya-lipat-buka';
function useLipat(): [Set<string>, (id: string) => void] {
  const [buka, setBuka] = useState<Set<string>>(() => new Set());
  useEffect(() => {
    try { const x = JSON.parse(localStorage.getItem(KUNCI_LIPAT) || '[]'); if (Array.isArray(x)) setBuka(new Set(x.map(String))); } catch { /* abaikan */ }
  }, []);
  const toggle = (id: string) => setBuka((s) => {
    const n = new Set(s);
    if (n.has(id)) n.delete(id); else n.add(id);
    try { localStorage.setItem(KUNCI_LIPAT, JSON.stringify([...n])); } catch { /* abaikan */ }
    return n;
  });
  return [buka, toggle];
}

function Lipat({ id, judul, sub, ikon, warna, jumlah, badge, buka, onToggle, className = 'mt-3', children }: {
  id: string; judul: string; sub: string; ikon: string; warna: string; jumlah?: number; badge?: ReactNode;
  buka: boolean; onToggle: () => void; className?: string; children: ReactNode;
}) {
  // Isi baru dipasang saat pertama dibuka (Performa saya cukup berat), lalu tetap ada supaya animasi tutup mulus
  const [pernah, setPernah] = useState(buka);
  useEffect(() => { if (buka) setPernah(true); }, [buka]);
  return (
    <section className={`overflow-hidden rounded-[22px] border transition-colors ${buka ? 'border-neutral-300 dark:border-neutral-700' : 'border-neutral-200 dark:border-neutral-800'} ${className}`}>
      <button onClick={onToggle} aria-expanded={buka} aria-controls={`lipat-${id}`}
        className="flex min-h-[68px] w-full items-center gap-3 px-4 py-3 text-left active:bg-neutral-50 dark:active:bg-neutral-900">
        <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${warna}`}><Ico n={ikon} className="h-[22px] w-[22px]" sw={2} /></span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2">
            <span className="truncate text-[15px] font-bold">{judul}</span>
            {!!jumlah && <span className="shrink-0 rounded-full bg-neutral-100 px-2 py-px text-[12px] font-semibold text-neutral-500 dark:bg-neutral-900 dark:text-neutral-400">{jumlah}</span>}
            {badge}
          </span>
          <span className="mt-0.5 block truncate text-[13px] text-neutral-500">{sub}</span>
        </span>
        <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition duration-200 motion-reduce:transition-none ${buka ? 'rotate-180 bg-neutral-100 dark:bg-neutral-900' : ''}`}>
          <Ico n="down" className="h-5 w-5 text-neutral-500" sw={2} />
        </span>
      </button>
      <div id={`lipat-${id}`} inert={!buka}
        className={`grid transition-[grid-template-rows] duration-300 ease-out motion-reduce:transition-none ${buka ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`}>
        <div className="min-h-0 overflow-hidden">{pernah && children}</div>
      </div>
    </section>
  );
}
