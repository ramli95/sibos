// Reviu SPJ: deteksi potensi temuan dari data SIBOS. Ambang bisa diubah Admin (tersimpan di sekolah/pra_reviu_<tahun>).
// Setiap "Kriteria" hanya mengutip ketentuan yang teksnya ada di dokumen Project (Juknis BOS 2026, Permendikbud 18/2022)
// atau yang dipakai tabel aturan Asisten Pajak SIBOS. Hasilnya penanda, bukan pendapat audit.

export const AMBANG_AWAL = {
  honor_persen: 20, // Juknis BOS 2026 Pasal 42 ayat (4) huruf a (sekolah negeri; swasta 40%)
  pemeliharaan_persen: 20, // Pasal 42 ayat (3)
  perpustakaan_persen: 10, // Pasal 42 ayat (2)
  batas_pecah: 2_000_000, // batas pembayaran yang PPN-nya tidak dipungut instansi pemerintah (ikut tabel aturan pajak)
  jendela_pecah_hari: 3, // nota dari rekanan sama dalam rentang ini dianggap satu rangkaian
  batas_pengadaan: 50_000_000, // Permendikbud 18/2022 Pasal 16 ayat (1)
  jendela_pengadaan_hari: 14,
  dominasi_persen: 40, // porsi belanja non-SIPLah ke satu penyedia
  saldo_tunai: 10_000_000, // kebijakan kas tunai sekolah (tidak ada angka di dokumen Project)
  saldo_tunai_hari: 30,
  harga_ssh_tinggi_persen: 25, // di atas SSH sejauh ini → prioritas tinggi
  harga_rkas_persen: 10, // harga satuan di atas perencanaan RKAS sejauh ini → catatan
  batas_meterai: 5_000_000, // UU 10/2020 Pasal 3 ayat (2) huruf g
}

export const KELOMPOK_TEMUAN = {
  anggaran: { judul: 'Batas penggunaan dana', ikon: 'ChartPie', warna: 'text-violet-600', chip: 'bg-violet-100 text-violet-700 dark:bg-violet-950/50 dark:text-violet-300' },
  honor: { judul: 'Syarat penerima honor', ikon: 'UsersRound', warna: 'text-sky-600', chip: 'bg-sky-100 text-sky-700 dark:bg-sky-950/50 dark:text-sky-300' },
  tanggal: { judul: 'Urutan & tanggal dokumen', ikon: 'CalendarClock', warna: 'text-amber-600', chip: 'bg-amber-100 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300' },
  pajak: { judul: 'Pajak & penyedia', ikon: 'ReceiptText', warna: 'text-emerald-600', chip: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300' },
  pecah: { judul: 'Pemecahan & rekanan', ikon: 'Split', warna: 'text-rose-600', chip: 'bg-rose-100 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300' },
  harga: { judul: 'Kewajaran harga', ikon: 'Tags', warna: 'text-orange-600', chip: 'bg-orange-100 text-orange-700 dark:bg-orange-950/50 dark:text-orange-300' },
  kas: { judul: 'Kas & pembukuan', ikon: 'Vault', warna: 'text-indigo-600', chip: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300' },
  dokumen: { judul: 'Kelengkapan bukti', ikon: 'FileCheck2', warna: 'text-teal-600', chip: 'bg-teal-100 text-teal-700 dark:bg-teal-950/50 dark:text-teal-300' },
}

export const PRIORITAS = {
  tinggi: { label: 'Tinggi', urut: 0, chip: 'bg-rose-600 text-white', garis: 'border-l-rose-500' },
  sedang: { label: 'Sedang', urut: 1, chip: 'bg-amber-500 text-white', garis: 'border-l-amber-400' },
  rendah: { label: 'Rendah', urut: 2, chip: 'bg-slate-500 text-white', garis: 'border-l-slate-300' },
}

export const STATUS_TEMUAN = {
  perlu: { label: 'Perlu tindakan', ikon: 'CircleAlert', chip: 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300' },
  dijelaskan: { label: 'Sudah dijelaskan', ikon: 'MessageSquareText', chip: 'bg-sky-50 text-sky-700 dark:bg-sky-950/40 dark:text-sky-300' },
  selesai: { label: 'Sudah diperbaiki', ikon: 'CircleCheck', chip: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300' },
  diterima: { label: 'Diterima (bukan masalah)', ikon: 'BadgeCheck', chip: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300' },
}

// Rujukan ketentuan (teks diringkas dari dokumen di Project)
export const DASAR = {
  honor: (p) => `Penggunaan komponen pembayaran honor paling banyak ${p}% dari keseluruhan alokasi Dana BOS Reguler yang diterima (Permendikdasmen 8/2026, Pasal 42 ayat (4)).`,
  pemeliharaan: (p) => `Penggunaan komponen pemeliharaan sarana dan prasarana sekolah paling banyak ${p}% dari keseluruhan alokasi Dana BOS Reguler (Permendikdasmen 8/2026, Pasal 42 ayat (3)).`,
  perpustakaan: (p) => `Pengembangan perpustakaan adalah komponen wajib, paling sedikit ${p}% dari keseluruhan alokasi Dana BOS Reguler untuk penyediaan buku (Permendikdasmen 8/2026, Pasal 42 ayat (2)).`,
  syarat_guru: 'Guru penerima honor bulanan harus bukan ASN, tercatat di Dapodik, memiliki nomor unik pendidik dan tenaga kependidikan (NUPTK), dan belum mendapat tunjangan profesi guru (Permendikdasmen 8/2026, Pasal 43 ayat (2)).',
  syarat_tendik: 'Tenaga kependidikan penerima honor bulanan harus bukan ASN dan ditugaskan kepala sekolah dengan surat penugasan/SK (Permendikdasmen 8/2026, Pasal 43 ayat (3)).',
  bayar_setelah_terima: 'Pembayaran pengadaan di luar SIPLah dilakukan Pelaksana kepada Penyedia setelah penerimaan barang/jasa (Permendikbud 18/2022, Pasal 18 ayat (6)); penerimaan dilakukan bila hasil pemeriksaan sesuai kesepakatan (Pasal 18 ayat (5)).',
  urutan: 'Tahapan pelaksanaan kesepakatan pengadaan: pengiriman, pemeriksaan, penerimaan, lalu pembayaran (Permendikbud 18/2022, Pasal 18 ayat (1)).',
  npwp: 'Penyedia harus memiliki nomor pokok wajib pajak (Permendikbud 18/2022, Pasal 9 ayat (2) huruf a).',
  setor: 'Pajak yang dipotong/dipungut disetor paling lambat tanggal 15 bulan berikutnya (PPh) dan akhir bulan berikutnya (PPN), sesuai batas setor yang dipakai Asisten Pajak SIBOS (PMK 81/2024).',
  ntpn: 'Setoran pajak dibuktikan dengan NTPN pada bukti penerimaan negara; NTPN dicatat di Buku Pembantu Pajak.',
  pajak_aturan: 'Tabel aturan Asisten Pajak SIBOS (Pengaturan → Aturan Pajak) menetapkan pajak ini untuk jenis belanja dan status penyedia tersebut.',
  pecah_pajak: (b) => `Pembayaran sampai ${b} tidak dipungut PPN oleh instansi pemerintah hanya bila bukan pembayaran yang dipecah dari satu transaksi yang nilai sebenarnya lebih dari batas tersebut (PMK 81/2024, ketentuan pemungutan PPN oleh instansi pemerintah).`,
  ketersediaan: 'Bendahara melaksanakan pembayaran dengan meneliti kelengkapan dokumen, menguji kebenaran perhitungan tagihan, dan menguji ketersediaan dana; bila tidak terpenuhi, bendahara menolak permintaan pembayaran (Permendagri 3/2023, Pasal 30 ayat (1) dan (2)).',
  bku: 'Penerimaan dan belanja dicatat bendahara pada buku kas umum dan buku pembantu, termasuk buku pembantu kas (Permendagri 3/2023, Pasal 31 ayat (1) dan (2)).',
  tutup_buku: 'Buku kas umum dan buku pembantu dilakukan penutupan setiap akhir bulan, ditandatangani Bendahara dan Penanggungjawab, dengan melampirkan bukti belanja yang sah dan lengkap (Permendagri 3/2023, Pasal 31 ayat (3) dan Pasal 32).',
  saldo_tunai: (b, h) => `Dokumen di Project tidak menetapkan batas angka kas tunai. Ambang SIBOS: saldo tunai di atas ${b} lebih dari ${h} hari (dapat diubah). Uang tunai tetap wajib dicatat di buku pembantu kas (Permendagri 3/2023, Pasal 31 ayat (2)).`,
  bukti_lengkap: 'Bendahara meneliti kelengkapan dokumen pembayaran beserta bukti transaksinya (Permendagri 3/2023, Pasal 30 ayat (1) huruf a); penutupan buku bulanan melampirkan bukti belanja yang sah dan lengkap (Pasal 32 ayat (2)).',
  harga_ssh: 'Standar Harga Satuan pemerintah daerah (SSH Pemkot Makassar, Perwali Makassar No. 22 Tahun 2025, sebagaimana tercatat di SIBOS) dipakai sebagai referensi harga tertinggi belanja.',
  harga_rkas: 'Bendahara menguji kebenaran perhitungan tagihan dan ketersediaan dana sebelum membayar (Permendagri 3/2023, Pasal 30 ayat (1) huruf b dan c); harga satuan mengacu pada perencanaan di RKAS.',
  meterai: (b) => `Dokumen yang menyatakan jumlah uang dengan nilai nominal lebih dari ${b} dan menyebutkan penerimaan uang dikenai Bea Meterai dengan tarif tetap Rp10.000 (UU 10/2020 tentang Bea Meterai, Pasal 3 ayat (2) huruf g dan Pasal 5). Tanda terima pembayaran yang berkaitan dengan hubungan kerja (mis. honor) tidak dikenai (Pasal 7).`,
  ttd_penyedia: 'Bendahara meneliti kelengkapan dokumen pembayaran beserta bukti transaksinya (Permendagri 3/2023, Pasal 30 ayat (1) huruf a); bukti belanja yang dilampirkan harus sah dan lengkap (Pasal 32 ayat (2)).',
  rekanan: 'Pelaku pengadaan wajib tidak saling mempengaruhi yang mengakibatkan persaingan usaha tidak sehat, serta menghindari pertentangan kepentingan (Permendikbud 18/2022, Pasal 10 huruf c dan e).',
  pecah_pengadaan: (b) => `Pengadaan bernilai di atas ${b} sampai Rp200.000.000 harus dilakukan melalui perbandingan harga dan kualitas paling sedikit dengan 2 calon penyedia (Permendikbud 18/2022, Pasal 16 ayat (1)).`,
}

export const BATAS_REVIU = 'Reviu ini hanya membaca data yang tercatat di SIBOS. SIBOS tidak memeriksa dokumen asli, tanda tangan, cap, meterai, atau fisik barang. Hasilnya penanda untuk diperiksa ulang, bukan pendapat audit. Aturan, ambang, dan tarif bisa berubah — pastikan dengan ketentuan yang berlaku.'
