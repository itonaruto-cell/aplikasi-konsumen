import { NextResponse, after as diBelakang, type NextRequest } from 'next/server';
import { secretOk } from '../../../../lib/secret';
import { savePerforma } from '../../../../lib/performa';
import { listSubs, sameName, sendMany } from '../../../../lib/notif';
import { notifMove, rankMoves } from '../../../../lib/performa-calc';
import type { Performa } from '../../../../lib/performa-types';
import { notifInjectP3 } from '../../../../lib/notif-inject';
import { rapikanKalauPenuh, terlaluBesar } from '../../../../lib/rapikan-sheet';
import { pindahKalauDiminta } from '../../../../lib/pindah-master';
import { backupKalauPerlu } from '../../../../lib/jaga-sheet';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

const MAX_BYTES = 500_000;


// Dipanggil Apps Script (kirimPerforma) tiap 30 menit. Tidak butuh login,
// tapi wajib membawa header x-performa-secret yang sama dengan PERFORMA_SECRET di Vercel.
export async function POST(req: NextRequest) {
  if (!process.env.PERFORMA_SECRET) {
    return NextResponse.json({ error: 'PERFORMA_SECRET belum diisi di Vercel.' }, { status: 500 });
  }
  if (!secretOk(req.headers.get('x-performa-secret'))) {
    return NextResponse.json({ error: 'Kunci salah.' }, { status: 401 });
  }

  const text = await req.text();
  if (text.length > MAX_BYTES) return NextResponse.json({ error: 'Data terlalu besar.' }, { status: 413 });

  let data: Performa;
  try {
    data = JSON.parse(text) as Performa;
  } catch {
    return NextResponse.json({ error: 'Format data salah.' }, { status: 400 });
  }
  if (!data || !Array.isArray(data.orang)) {
    return NextResponse.json({ error: 'Data performa tidak lengkap.' }, { status: 400 });
  }

  try {
    let hasil;
    try { hasil = await savePerforma(data); }
    catch (err) {
      // File MASTER lama dikunci Google (terlalu besar) dan file baru sudah disiapkan → salin semua tab ke file baru
      if (terlaluBesar(err) && (await pindahKalauDiminta())) throw err;
      // File Sheets utama penuh → rapikan otomatis (baris/kolom kosong & foto visit lama), lalu coba sekali lagi
      if (!(await rapikanKalauPenuh(err))) throw err;
      hasil = await savePerforma(data);
    }
    const { before, after } = hasil;
    if (hasil.dilewati) {
      return NextResponse.json({ ok: true, dilewati: true, pesan: hasil.alasan === 'bulan-lalu'
        ? 'Kiriman dari file pantauan bulan lalu diabaikan (data bulan baru sudah masuk). Hapus jadwal Apps Script yang masih membaca file bulan lalu.'
        : 'Kiriman kosong diabaikan (file pantauan mungkin sedang diperbarui). Angka terakhir tetap dipakai.' });
    }
    // Notifikasi HP: yang naik peringkat amount & yang disalip
    let notif = 0;
    try {
      const moves = rankMoves(before?.amount, after!.amount);
      if (moves.length) {
        const subs = await listSubs();
        const r = await sendMany(subs, (s) => {
          const mv = moves.find((m) => sameName(m.nama, s.nama));
          return mv ? notifMove(mv) : null;
        });
        notif = r.terkirim;
      }
    } catch (err) { console.error('Notifikasi peringkat gagal:', err); }
    // Notifikasi "waktunya inject P3" saat visit prioritas sebuah brand mencapai 80%
    try { notif += await notifInjectP3(hasil.data); } catch (err) { console.error('Notifikasi inject P3 gagal:', err); }
    // Backup mingguan MASTER ke file cadangan, di belakang layar (tidak menahan balasan ke Apps Script)
    diBelakang(() => backupKalauPerlu());
    return NextResponse.json({ ok: true, orang: data.orang.length, notif });
  } catch (err) {
    console.error('Gagal menyimpan performa:', err);
    return NextResponse.json({ error: 'Gagal menyimpan. Pastikan service account punya akses Editor di Google Sheets.' }, { status: 500 });
  }
}
