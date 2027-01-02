// Kata-kata motivasi harian untuk tim marketing & sales. Satu kalimat per hari, berurutan, lalu berulang dari awal.
// Mau ganti atau menambah? Cukup ubah daftar ini.
export const MOTIVASI = [
  'Satu kunjungan hari ini lebih berharga daripada sepuluh rencana untuk besok.',
  'Penolakan bukan akhir. Itu cuma tanda kamu sudah selangkah lebih dekat ke "ya" berikutnya.',
  'Konsumen mungkin lupa angkanya, tapi tidak akan lupa cara kamu melayaninya.',
  'Target besar selesai dengan cara yang sama setiap hari: satu konsumen dulu.',
  'Jangan tunggu semangat datang. Mulai dulu, semangat biasanya menyusul.',
  'Yang rajin follow up sering menang dari yang paling pintar bicara.',
  'Dengarkan dulu kebutuhannya, baru tawarkan solusinya.',
  'Pintu yang belum kamu ketuk jawabannya pasti "tidak".',
  'Kepercayaan dibangun pelan-pelan, dan dijaga setiap hari.',
  'Hari ini mungkin capek, tapi hasilnya akan kamu syukuri di akhir bulan.',
  'Jualan terbaik adalah membantu orang mengambil keputusan yang tepat.',
  'Kalau caranya belum berhasil, ganti caranya. Targetnya tetap.',
  'Konsumen lama yang puas adalah marketing terbaikmu.',
  'Kerja keras membuka pintu, kejujuran membuatnya tetap terbuka.',
  'Mulai pagi dengan daftar nama, tutup sore dengan daftar hasil.',
  'Jangan bandingkan dirimu dengan orang lain. Kalahkan saja angkamu yang kemarin.',
  'Satu telepon lagi sebelum istirahat. Bisa jadi itu yang closing.',
  'Senyum dan sapa itu gratis, tapi nilainya mahal di mata konsumen.',
  'Rezeki sudah diatur, tugas kita menjemputnya dengan ikhtiar terbaik.',
  'Orang membeli karena percaya, bukan karena dipaksa.',
  'Prospek yang dicatat akan jadi peluang. Yang cuma diingat akan hilang.',
  'Hujan boleh turun, semangat jangan ikut turun.',
  'Setiap "nanti saya pikirkan" adalah undangan untuk follow up dengan sopan.',
  'Kuasai produkmu, maka rasa percaya dirimu ikut tumbuh.',
  'Disiplin kecil setiap hari mengalahkan usaha besar yang cuma sesekali.',
  'Jangan takut ditolak. Takutlah kalau hari ini tidak mencoba.',
  'Agent yang dirawat dengan baik akan terus mengirim kabar baik.',
  'Angka di papan adalah hasil. Kebiasaan hari ini adalah penyebabnya.',
  'Datang tepat waktu adalah cara paling sederhana menunjukkan kamu bisa dipercaya.',
  'Masalah konsumen adalah kesempatan untuk menunjukkan kualitasmu.',
  'Tim yang kuat saling mengoper bola, bukan saling menunggu.',
  'Awal bulan menentukan seberapa tenang akhir bulanmu.',
  'Kalau mudah, semua orang sudah melakukannya. Kamu dipilih karena kamu mampu.',
  'Berani bertanya "apa lagi yang bisa saya bantu?" sering membuka order berikutnya.',
  'Jelaskan dengan jujur sejak awal, supaya konsumen tenang sampai akhir.',
  'Jangan pulang dengan penyesalan. Pulanglah dengan usaha yang sudah maksimal.',
  'Satu langkah kecil ke lapangan lebih baik daripada seribu alasan di kantor.',
  'Yang konsisten akan sampai, walaupun jalannya tidak selalu cepat.',
  'Closing itu bonus. Hubungan baik itu investasi.',
  'Evaluasi bukan untuk mencari yang salah, tapi untuk mencari jalan yang lebih baik.',
  'Perlakukan setiap konsumen seolah dia konsumen pertamamu.',
  'Rasa malas cuma menang kalau kamu beri waktu untuk berpikir. Berangkat sekarang.',
  'Order hari ini adalah buah dari benih yang kamu tanam minggu lalu. Tanam lagi hari ini.',
  'Tidak ada wilayah yang sepi, yang ada wilayah yang belum cukup didatangi.',
  'Jadilah orang yang pertama diingat konsumen saat mereka butuh.',
  'Gagal hari ini boleh. Berhenti mencoba jangan.',
  'Bekerjalah dengan hati, karena konsumen bisa merasakannya.',
  'Saat yang lain mulai mengendur, justru itu waktumu untuk unggul.',
  'Keluarga di rumah adalah alasan terbaik untuk tetap semangat di lapangan.',
  'Hari ini adalah kesempatan baru. Bismillah, kita mulai!',
];

// Tanggal menurut jam HP, mis. 2027-01-02
export const hariIni = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

// Hari pertama (2 Jan 2027) = kalimat nomor 1, besoknya nomor 2, dan seterusnya
export function motivasiHari(tanggal: string): string {
  const hari = Math.round((Date.parse(`${tanggal}T00:00:00Z`) - Date.parse('2027-01-02T00:00:00Z')) / 86_400_000);
  return MOTIVASI[((hari % MOTIVASI.length) + MOTIVASI.length) % MOTIVASI.length];
}
