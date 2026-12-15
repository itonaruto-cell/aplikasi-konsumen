'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { bandingBaru, rapikanBanding, type Banding } from '../../lib/banding-types';
import { cariBanding, isiDariReport } from '../../lib/banding-report';
import { PENGAJUAN, REKOMENDASI, UNSUR, dariTeksWa, fmtPersen, hitungKapasitas, labaOf, rapikanReport, reportBaru, teksWa, type Penghasilan, type ReportSurvey } from '../../lib/report-survey';
import { todayJkt } from '../../lib/performa-calc';
import { AngkaInput, FIELD } from './form';
import { Bagian, Isian, Pilih } from './bagian';
import { Ico } from './parts';
import { useOverlay } from '../overlay';
import { cariBcp } from '../../lib/bcp-types';
import { daftarBcp, simpanBcpDariReport } from './bcp-dari-report';

type Akun = { email: string; name?: string; role: 'owner' | 'spv' | 'konsumen' | 'tim'; perfName?: string | null };
const TA = `${FIELD} py-2.5 leading-relaxed`;
const PROGRAM = ['Normal Kilat', 'RO Super', 'NC Super', 'Take Over Super', 'Pre Approval', 'MotorKu Reguler'];
const STATUS = ['NC', 'RO', 'AO', 'Top Up'];
const tglId = (iso: string) => (iso ? new Date(iso + 'T00:00:00Z').toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : '');

function Editor({ awal, onTutup, onSimpan, onBanding, onBcp, akunBcp }: { awal: ReportSurvey; onTutup: () => void; onSimpan: (r: ReportSurvey) => void; onBanding?: () => void; onBcp?: () => void; akunBcp: { email: string; nama: string } }) {
  useOverlay(true, onTutup);
  const [r, setR] = useState<ReportSurvey>(awal);
  const [simpan, setSimpan] = useState<'' | 'menyimpan' | 'tersimpan' | 'gagal'>(awal.id ? 'tersimpan' : '');
  const [pesan, setPesan] = useState('');
  const [lihat, setLihat] = useState(false);
  const ubah = useRef(0);
  const terakhir = useRef(r);
  terakhir.current = r;
  const set = <K extends keyof ReportSurvey>(k: K, v: ReportSurvey[K]) => { setR((x) => ({ ...x, [k]: v })); ubah.current++; setSimpan(''); };

  const kirim = useCallback(async (data: ReportSurvey): Promise<ReportSurvey | null> => {
    if (!data.nama.trim() && !data.appNo.trim()) return null;
    setSimpan('menyimpan');
    const n = ubah.current;
    try {
      const res = await fetch('/api/report-survey', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ report: data }) });
      const j = await res.json().catch(() => null);
      if (!res.ok) throw new Error(j?.error || 'Gagal menyimpan.');
      const h = j.report as ReportSurvey;
      setR((x) => ({ ...x, id: h.id, dibuat: h.dibuat, diubah: h.diubah, oleh: h.oleh }));
      setSimpan(n === ubah.current ? 'tersimpan' : '');
      onSimpan(h);
      return h;
    } catch (e) { setSimpan('gagal'); setPesan((e as Error).message); return null; }
  }, [onSimpan]);
  useEffect(() => {
    if (simpan !== '') return;
    const t = setTimeout(() => { kirim(terakhir.current); }, 2000);
    return () => clearTimeout(t);
  }, [r, simpan, kirim]);

  const teks = teksWa(r);
  const salin = async () => {
    try { await navigator.clipboard.writeText(teks); setPesan('Teks report tersalin. Tempel di WhatsApp.'); } catch {
      setLihat(true); setPesan('Tidak bisa menyalin otomatis. Tekan lama teks di bawah lalu Salin.');
    }
  };
  const keWa = () => { window.open(`https://wa.me/?text=${encodeURIComponent(teks)}`, '_blank', 'noopener'); };
  // Form banding dengan nama konsumen / App No yang sama: dilengkapi dari report ini (isian banding tidak ditimpa)
  const [bandingAda, setBandingAda] = useState<Banding | null>(null);
  useEffect(() => {
    if (!onBanding) return;
    let batal = false;
    const t = setTimeout(() => {
      fetch('/api/banding', { cache: 'no-store' }).then((x) => (x.ok ? x.json() : null))
        .then((j) => { if (!batal) setBandingAda(cariBanding(r, (j?.list || []).map(rapikanBanding))); }).catch(() => {});
    }, 600);
    return () => { batal = true; clearTimeout(t); };
  }, [r.nama, r.appNo, onBanding]); // eslint-disable-line react-hooks/exhaustive-deps
  const jadiBanding = async () => {
    setPesan('');
    try {
      const lr = await fetch('/api/banding', { cache: 'no-store' });
      const lj = lr.ok ? await lr.json().catch(() => null) : null;
      const ada = cariBanding(r, (lj?.list || []).map(rapikanBanding));
      const dasar = ada || bandingBaru({ nama: r.nama.toUpperCase(), brand: r.brand, tanggal: todayJkt() });
      const { b: isi } = isiDariReport(dasar, r, false);
      const res = await fetch('/api/banding', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ banding: isi }),
      });
      const j = await res.json().catch(() => null);
      if (!res.ok) throw new Error(j?.error || 'Form banding gagal disimpan.');
      onBanding?.();
    } catch (e) { setPesan((e as Error).message); }
  };

  // Format BCP konsumen yang sama: dilengkapi dari report ini (isian BCP tidak ditimpa), atau dibuat baru
  const [bcpAda, setBcpAda] = useState(false);
  const [bcpProses, setBcpProses] = useState(false);
  useEffect(() => {
    if (!onBcp || !r.nama.trim()) return;
    let batal = false;
    const t = setTimeout(() => { daftarBcp().then((l) => { if (!batal) setBcpAda(!!cariBcp(r, l)); }).catch(() => {}); }, 600);
    return () => { batal = true; clearTimeout(t); };
  }, [r.nama, onBcp]); // eslint-disable-line react-hooks/exhaustive-deps
  const jadiBcp = async () => {
    setPesan(''); setBcpProses(true);
    try {
      // Simpan report dulu supaya BCP tertaut ke report ini
      const h = r.id && simpan === 'tersimpan' ? r : await kirim(terakhir.current);
      await simpanBcpDariReport({ ...terakhir.current, ...(h ? { id: h.id } : {}) }, akunBcp);
      onBcp?.();
    } catch (e) { setPesan((e as Error).message); }
    setBcpProses(false);
  };

  const kap = hitungKapasitas(r);
  const terisi = UNSUR.filter(([k]) => k !== 'tambahan' && (r.c6[k].trim() || (k === 'capacity' && kap.penghasilan > 0))).length;
  const status = simpan === 'menyimpan' ? 'Menyimpan…' : simpan === 'tersimpan' ? 'Tersimpan' : simpan === 'gagal' ? 'Gagal tersimpan' : r.nama || r.appNo ? 'Belum tersimpan' : 'Isi nama konsumen dulu';
  return (
    <div className="px-4 pb-40 pt-3">
      <div className="flex items-center gap-2">
        <button onClick={onTutup} className="flex min-h-11 items-center gap-1 rounded-xl pr-3 text-[14px] font-semibold"><Ico n="left" className="h-5 w-5" sw={2} />Daftar report</button>
        <span role="status" className={`ml-auto rounded-full px-2.5 py-1 text-[12px] font-semibold ${simpan === 'gagal' ? 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300' : simpan === 'tersimpan' ? 'bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300' : 'bg-neutral-100 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300'}`}>{status}</span>
      </div>

      <Bagian judul="Data konsumen" sub={[r.nama, r.appNo, tglId(r.tglSurvey)].filter(Boolean).join(' · ') || 'Nama, App No, tanggal & surveyor'}>
        <Isian label="Nama konsumen"><input value={r.nama} onChange={(e) => set('nama', e.target.value.toUpperCase())} className={`${FIELD} min-h-11`} /></Isian>
        <div className="grid grid-cols-2 gap-3">
          <Isian label="App No. (opsional)"><input value={r.appNo} onChange={(e) => set('appNo', e.target.value.toUpperCase())} className={`${FIELD} min-h-11 font-mono`} /></Isian>
          <Isian label="Tanggal survey"><input type="date" value={r.tglSurvey} onChange={(e) => set('tglSurvey', e.target.value)} className={`${FIELD} min-h-11`} /></Isian>
        </div>
        <Isian label="Surveyor"><input value={r.surveyor} onChange={(e) => set('surveyor', e.target.value)} className={`${FIELD} min-h-11`} /></Isian>
        <Isian grup label="Brand"><Pilih label="Brand" opsi={['MOBILKU', 'MOTORKU']} value={r.brand} onChange={(v) => set('brand', (v || r.brand) as ReportSurvey['brand'])} /></Isian>
        <Isian grup label="Pengajuan"><Pilih label="Pengajuan" opsi={PENGAJUAN} value={r.pengajuan} onChange={(v) => set('pengajuan', v)} /></Isian>
        <Isian grup label="Program"><Pilih label="Program" opsi={PROGRAM} value={r.program} onChange={(v) => set('program', v)} /></Isian>
        <Isian grup label="Status konsumen"><Pilih label="Status konsumen" opsi={STATUS} value={r.status} onChange={(v) => set('status', v)} /></Isian>
        <Isian label="Pekerjaan / usaha"><input value={r.pekerjaan} onChange={(e) => set('pekerjaan', e.target.value)} placeholder="mis. Wiraswasta warung makan" className={`${FIELD} min-h-11`} /></Isian>
        <Isian label="Alamat survey"><input value={r.alamat} onChange={(e) => set('alamat', e.target.value)} placeholder="Desa/kelurahan, kecamatan" className={`${FIELD} min-h-11`} /></Isian>
      </Bagian>

      <Bagian judul="Pengajuan" sub={[r.unit, r.pencairan ? `Rp ${r.pencairan.toLocaleString('id-ID')}` : '', r.tenor ? `${r.tenor} bln` : ''].filter(Boolean).join(' · ') || 'Unit, pencairan, tenor, angsuran'}>
        <Isian label="Unit / jaminan"><input value={r.unit} onChange={(e) => set('unit', e.target.value)} placeholder="mis. Daihatsu Ayla 1.0 AT 2016 a.n. sendiri" className={`${FIELD} min-h-11`} /></Isian>
        <div className="grid grid-cols-2 gap-3">
          <Isian label="Pencairan (Rp)"><AngkaInput label="Pencairan" value={r.pencairan} onChange={(v) => set('pencairan', v)} className="min-h-11" /></Isian>
          <Isian label="Tenor (bulan)"><AngkaInput label="Tenor" value={r.tenor} onChange={(v) => set('tenor', Math.min(120, v))} className="min-h-11" /></Isian>
        </div>
        <Isian label="Angsuran (Rp)"><AngkaInput label="Angsuran" value={r.angsuran} onChange={(v) => set('angsuran', v)} className="min-h-11" /></Isian>
      </Bagian>

      <Bagian judul="Analisa 6C + 1E + 1P" sub={`${terisi}/8 terisi · satu poin per baris`}>
        {UNSUR.map(([k, label, hint]) => k === 'capacity' ? (
          <div key={k} className="mt-3">
            <p className="text-[13px] font-semibold text-neutral-600 dark:text-neutral-300">{label}</p>
            <p className="text-[12px] leading-snug text-neutral-500">Isi omzet × margin kalau usaha, gaji kalau pegawai (tanpa margin), atau keduanya. Ditambah penghasilan tambahan, lalu IIR & DSR dihitung otomatis.</p>
            {([['kons', 'Konsumen'], ['pas', 'Pasangan (kalau ada)']] as const).map(([pk, pl]) => {
              const p = r.kapasitas[pk];
              const ubahP = (x: Partial<Penghasilan>) => set('kapasitas', { ...r.kapasitas, [pk]: { ...p, ...x } });
              return (
                <div key={pk} className="mt-3 rounded-xl bg-neutral-50 p-3 dark:bg-neutral-900">
                  <p className="text-[13px] font-bold">{pl}</p>
                  <div className="mt-1 grid grid-cols-[1fr_6rem] items-end gap-2">
                    <Isian label="Omzet usaha"><AngkaInput label={`Omzet ${pl}`} value={p.omzet} onChange={(v) => ubahP({ omzet: v })} className="min-h-11" /></Isian>
                    <Isian label="Margin (%)"><AngkaInput label={`Margin ${pl}`} value={p.margin} placeholder="15–100" onChange={(v) => ubahP({ margin: Math.min(100, v) })} className="min-h-11" /></Isian>
                  </div>
                  {p.omzet > 0 && <p className="mt-1 text-[12px] text-neutral-500">Margin ({p.margin || 0}%) = <b className="text-neutral-800 dark:text-neutral-200">{labaOf(p).toLocaleString('id-ID')}</b>{p.margin > 0 && p.margin < 15 ? ' · margin biasanya 15–100%' : ''}</p>}
                  <Isian label="Gaji (pegawai, tanpa margin)"><AngkaInput label={`Gaji ${pl}`} value={p.gaji} onChange={(v) => ubahP({ gaji: v })} className="min-h-11" /></Isian>
                  <div className="grid grid-cols-[1fr_7rem] items-end gap-2">
                    <Isian label="Penghasilan tambahan"><AngkaInput label={`Penghasilan tambahan ${pl}`} value={p.tambahan} onChange={(v) => ubahP({ tambahan: v })} className="min-h-11" /></Isian>
                    <Isian label="Dari"><input value={p.tambahanKet} onChange={(e) => ubahP({ tambahanKet: e.target.value })} placeholder="sawah" aria-label={`Sumber penghasilan tambahan ${pl}`} className={`${FIELD} min-h-11`} /></Isian>
                  </div>
                </div>
              );
            })}
            <div className="mt-3 grid grid-cols-2 items-end gap-2">
              <Isian label="Angsuran tempat lain"><AngkaInput label="Angsuran tempat lain" value={r.kapasitas.angsLain} onChange={(v) => set('kapasitas', { ...r.kapasitas, angsLain: v })} className="min-h-11" /></Isian>
              <Isian label="Angsuran WOM" hint={!r.kapasitas.angsWom && r.angsuran ? 'Ikut angsuran pengajuan' : undefined}><AngkaInput label="Angsuran WOM" value={r.kapasitas.angsWom} placeholder={r.angsuran ? r.angsuran.toLocaleString('id-ID') : '0'} onChange={(v) => set('kapasitas', { ...r.kapasitas, angsWom: v })} className="min-h-11" /></Isian>
            </div>
            <div className="mt-3 grid grid-cols-3 gap-2 text-center" aria-label="Hasil capacity">
              <div className="rounded-xl bg-neutral-100 px-2 py-2 dark:bg-neutral-900"><p className="text-[11px] text-neutral-500">Total angsuran</p><p className="text-[14px] font-bold">{kap.total.toLocaleString('id-ID')}</p></div>
              <div className="rounded-xl bg-neutral-100 px-2 py-2 dark:bg-neutral-900"><p className="text-[11px] text-neutral-500">IIR</p><p className="text-[14px] font-bold">{fmtPersen(kap.iir)}</p></div>
              <div className="rounded-xl bg-neutral-100 px-2 py-2 dark:bg-neutral-900"><p className="text-[11px] text-neutral-500">DSR</p><p className="text-[14px] font-bold">{fmtPersen(kap.dsr)}</p></div>
            </div>
            <Isian label="Catatan capacity (opsional)" hint="Mis. lama usaha, ramai tidaknya usaha, bukti mutasi/nota.">
              <textarea aria-label="Catatan capacity" value={r.c6.capacity} onChange={(e) => set('c6', { ...r.c6, capacity: e.target.value })} rows={2} className={TA} />
            </Isian>
          </div>
        ) : (
          <Isian key={k} label={label} hint={hint}>
            <textarea aria-label={label} value={r.c6[k]} onChange={(e) => set('c6', { ...r.c6, [k]: e.target.value })} rows={k === 'character' || k === 'eksistensi' ? 4 : 2} className={TA} />
          </Isian>
        ))}
      </Bagian>

      <Bagian judul="Kesimpulan">
        <Pilih label="Rekomendasi" opsi={REKOMENDASI} value={r.rekomendasi} onChange={(v) => set('rekomendasi', v)} />
        <Isian label="Catatan (opsional)"><textarea aria-label="Catatan" value={r.catatan} onChange={(e) => set('catatan', e.target.value)} rows={3} className={TA} /></Isian>
      </Bagian>

      <Bagian judul="Teks untuk WhatsApp" sub="Pratinjau teks yang disalin" buka={lihat}>
        <pre className="whitespace-pre-wrap rounded-xl bg-[#E7FFDB] p-3 font-sans text-[13px] leading-relaxed text-neutral-900 dark:bg-[#0B3B2C] dark:text-neutral-100">{teks}</pre>
        {onBanding && (
          <button onClick={jadiBanding} disabled={!(r.nama || r.appNo)} className="mt-3 min-h-11 w-full rounded-xl border border-neutral-300 text-[14px] font-semibold disabled:opacity-40 dark:border-neutral-700">
            {bandingAda ? 'Lengkapi form banding (F-761) yang sudah ada' : 'Buat form banding (F-761) dari report ini'}
          </button>
        )}
        {onBcp && (
          <button onClick={jadiBcp} disabled={!r.nama.trim() || bcpProses} className="mt-2 min-h-11 w-full rounded-xl border border-neutral-300 text-[14px] font-semibold disabled:opacity-40 dark:border-neutral-700">
            {bcpProses ? 'Menyiapkan format BCP…' : bcpAda ? 'Lengkapi format BCP yang sudah ada' : 'Buat format BCP dari report ini'}
          </button>
        )}
      </Bagian>

      {pesan && <p role="status" className="mt-3 rounded-xl bg-neutral-100 px-3 py-2 text-[13px] dark:bg-neutral-900">{pesan}</p>}

      <div className="fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+64px)] z-30 border-t border-neutral-200 bg-white/95 px-4 py-2.5 backdrop-blur dark:border-neutral-800 dark:bg-neutral-950/95">
        <div className="mx-auto grid max-w-xl grid-cols-2 gap-2">
          <button onClick={salin} disabled={!(r.nama || r.appNo)} className="min-h-12 rounded-2xl bg-neutral-900 text-[15px] font-bold text-white disabled:opacity-40 dark:bg-white dark:text-neutral-900">Salin teks</button>
          <button onClick={keWa} disabled={!(r.nama || r.appNo)} className="min-h-12 rounded-2xl bg-[#0F8048] text-[15px] font-bold text-white disabled:opacity-40">Kirim ke WA</button>
        </div>
      </div>
    </div>
  );
}

export default function ReportSurveyPage({ akun, reloadKey = 0, onBanding, onBcp }: { akun: Akun; reloadKey?: number; onBanding?: () => void; onBcp?: () => void }) {
  const [list, setList] = useState<ReportSurvey[] | null>(null);
  const [err, setErr] = useState('');
  const [buka, setBuka] = useState<ReportSurvey | null>(null);
  const [cari, setCari] = useState('');

  const muat = useCallback(async () => {
    setErr('');
    try {
      const res = await fetch('/api/report-survey', { cache: 'no-store' });
      const j = await res.json().catch(() => null);
      if (!res.ok) throw new Error(j?.error || 'Gagal memuat.');
      setList((j.list || []).map(rapikanReport));
    } catch (e) { setErr((e as Error).message); setList([]); }
  }, []);
  useEffect(() => { muat(); }, [muat, reloadKey]);
  const [tempel, setTempel] = useState<string | null>(null);
  const simpanLokal = useCallback((r: ReportSurvey) => setList((l) => [r, ...(l || []).filter((x) => x.id !== r.id)]), []);
  const hapus = async (r: ReportSurvey) => {
    if (!window.confirm(`Hapus report survey ${r.nama || r.appNo}?`)) return;
    const res = await fetch(`/api/report-survey?id=${encodeURIComponent(r.id)}`, { method: 'DELETE' });
    if (res.ok) setList((l) => (l || []).filter((x) => x.id !== r.id)); else window.alert((await res.json().catch(() => null))?.error || 'Gagal menghapus. Coba lagi.');
  };

  if (buka) return <Editor key={buka.id || 'baru'} awal={buka} onTutup={() => { setBuka(null); muat(); }} onSimpan={simpanLokal} onBanding={onBanding} onBcp={onBcp} akunBcp={{ email: akun.email, nama: akun.perfName || akun.name || '' }} />;
  const q = cari.trim().toUpperCase();
  const tampil = (list || []).filter((r) => !q || `${r.nama} ${r.appNo} ${r.surveyor}`.toUpperCase().includes(q));
  return (
    <div className="px-4 pb-10 pt-4">
      <section className="rounded-3xl bg-neutral-900 p-5 text-white">
        <p className="text-[13px] font-bold uppercase tracking-wide text-neutral-400">Report survey · 6C + 1E + 1P</p>
        <p className="mt-1 text-[15px] leading-snug text-neutral-200">Isi hasil survey per unsur 6C + 1E + 1P (Panduan Survey 031), lalu salin teksnya ke grup WA. Semua tim bisa melihat dan melengkapi.</p>
        <button onClick={() => setBuka(reportBaru({ tglSurvey: todayJkt(), surveyor: akun.perfName || akun.name || '' }))} className="mt-3 min-h-12 w-full rounded-2xl bg-white text-[15px] font-bold text-neutral-900">+ Buat report survey</button>
        <button onClick={() => setTempel((t) => (t === null ? '' : null))} className="mt-2 min-h-12 w-full rounded-2xl border border-white/30 text-[15px] font-bold text-white">Tempel dari WhatsApp</button>
        {tempel !== null && (
          <div className="mt-3">
            <p className="text-[13px] leading-snug text-neutral-300">Tempel teks report survey (yang diawali *REPORT SURVEY*). Semua kolom terisi otomatis; periksa lalu ketuk Simpan.</p>
            <textarea value={tempel} onChange={(e) => setTempel(e.target.value)} rows={8} aria-label="Teks report dari WhatsApp" placeholder="*REPORT SURVEY*&#10;Nama : …" className="mt-2 w-full rounded-2xl bg-white p-3 text-[14px] text-neutral-900" />
            <button disabled={!/Nama\s*:/i.test(tempel)} onClick={() => { setBuka(dariTeksWa(tempel, reportBaru({ tglSurvey: todayJkt(), surveyor: akun.perfName || akun.name || '' }))); setTempel(null); }} className="mt-2 min-h-12 w-full rounded-2xl bg-white text-[15px] font-bold text-neutral-900 disabled:opacity-40">Isi form dari teks</button>
          </div>
        )}
      </section>
      {(list?.length || 0) > 4 && <input value={cari} onChange={(e) => setCari(e.target.value)} placeholder="Cari nama / App No / surveyor" aria-label="Cari report" className={`${FIELD} mt-4 min-h-11`} />}
      <p className="mt-6 text-[15px] font-bold">Report tersimpan</p>
      {err && <p className="mt-2 text-[13px] text-red-700 dark:text-red-300">{err}</p>}
      {list === null ? <p className="mt-2 text-[13px] text-neutral-500">Memuat…</p> : !tampil.length ? (
        <p className="mt-2 text-[14px] text-neutral-500">{list.length ? 'Tidak ada yang cocok.' : 'Belum ada report survey.'}</p>
      ) : (
        <ul className="mt-2 overflow-hidden rounded-2xl border border-neutral-200 dark:border-neutral-800">
          {tampil.map((r) => (
            <li key={r.id} className="flex items-center border-b border-neutral-200 last:border-0 dark:border-neutral-800">
              <button onClick={() => setBuka(r)} className="flex min-h-16 min-w-0 flex-1 flex-col justify-center px-4 py-2 text-left active:bg-neutral-50 dark:active:bg-neutral-900">
                <span className="flex items-center gap-2">
                  <span className="truncate text-[15px] font-bold">{r.nama || '(tanpa nama)'}</span>
                  {r.rekomendasi && <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold ${r.rekomendasi === 'Layak' ? 'bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300' : r.rekomendasi === 'Tidak layak' ? 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300' : 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-300'}`}>{r.rekomendasi}</span>}
                </span>
                <span className="truncate text-[12px] text-neutral-500">{[r.brand === 'MOTORKU' ? 'MotorKu' : 'MobilKu', tglId(r.tglSurvey), r.surveyor, `${UNSUR.filter(([k]) => k !== 'tambahan' && r.c6[k].trim()).length}/8 unsur`].filter(Boolean).join(' · ')}</span>
              </button>
              <button onClick={() => hapus(r)} aria-label={`Hapus report ${r.nama}`} className="flex h-12 w-12 shrink-0 items-center justify-center text-neutral-400"><Ico n="x" className="h-4 w-4" sw={2} /></button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
