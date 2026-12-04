// Instrumen Monitoring & Evaluasi Dana BOSP — gabungan format Dinas Pendidikan Kota Makassar:
// (1) Instrumen Monev BOSP TA 2025, (2) Instrumen Monitoring BOSP Tahap I & II TA 2024 (termasuk wawancara),
// (3) Kertas Kerja Pemeriksaan (KKP) Lapangan Dana BOSP & Berita Acara Pemeriksaan (SOP 2026).
// Butir bertanda `otomatis` diusulkan jawabannya dari data SIBOS (RKAS, BKU, belanja, pajak, aset).

export const PILIHAN_TAHAP = [
  { nilai: 1, label: 'Tahap I (Januari–Juni)', dari: 0, sampai: 5 },
  { nilai: 2, label: 'Tahap II (Juli–Desember)', dari: 6, sampai: 11 },
]

// Kategori PTK (Instrumen 2025 bagian I.D) — dicocokkan dari jabatan pegawai
export const KATEGORI_PTK = [
  { kunci: 'ks', nama: 'Kepala Sekolah', pola: /kepala\s*(sekolah|upt)/i },
  { kunci: 'waka', nama: 'Wakil Kepala Sekolah', pola: /wakil|wakasek|waka\b/i },
  { kunci: 'pustakawan', nama: 'Pustakawan', pola: /pustaka/i },
  { kunci: 'security', nama: 'Security / Satpam', pola: /satpam|security|keamanan/i },
  { kunci: 'cleaning', nama: 'Cleaning Service', pola: /cleaning|kebersihan/i },
  { kunci: 'bujang', nama: 'Bujang / Penjaga Sekolah', pola: /bujang|penjaga|pesuruh|caraka/i },
  { kunci: 'tendik', nama: 'Tenaga Kependidikan (TU/Administrasi/Operator)', pola: /tata\s*usaha|\btu\b|admin|operator|staf|bendahara(?!.*guru)|laboran|teknisi/i },
  { kunci: 'guru', nama: 'Tenaga Pendidik (Guru)', pola: /.*/ },
]
export const STATUS_PTK = [
  { kunci: 'pns', nama: 'PNS/CPNS' },
  { kunci: 'pppk', nama: 'PPPK' },
  { kunci: 'paruh', nama: 'PPPK Paruh Waktu' },
  { kunci: 'honor', nama: 'Honorer/PPJLP' },
]

// Sarana prasarana (Instrumen 2025 bagian I.E) — dihitung dari data Ruang & Aset bila namanya cocok
export const SARPRAS = [
  { kunci: 'kelas', nama: 'Ruang Belajar', pola: /ruang\s*(kelas|belajar)|^kelas\b/i, ruang: true },
  { kunci: 'kantor', nama: 'Kantor (Kepala Sekolah/TU)', pola: /kepala\s*sekolah|tata\s*usaha|kantor/i, ruang: true },
  { kunci: 'guru', nama: 'Ruang Guru', pola: /ruang\s*guru/i, ruang: true },
  { kunci: 'perpus', nama: 'Ruang Perpustakaan', pola: /perpustakaan/i, ruang: true },
  { kunci: 'uks', nama: 'Ruang UKS', pola: /uks/i, ruang: true },
  { kunci: 'gudang', nama: 'Gudang', pola: /gudang/i, ruang: true },
  { kunci: 'kantin', nama: 'Kantin', pola: /kantin/i, ruang: true },
  { kunci: 'labkom', nama: 'Laboratorium Komputer', pola: /lab\w*\s*komputer/i, ruang: true },
  { kunci: 'rapat', nama: 'Ruang Rapat', pola: /rapat|pertemuan/i, ruang: true },
  { kunci: 'musholla', nama: 'Musholla Sekolah', pola: /mus(h)?all?a|masjid/i, ruang: true },
  { kunci: 'wc', nama: 'WC / Toilet', pola: /wc|toilet|kamar\s*mandi/i, ruang: true },
  { kunci: 'komputer', nama: 'Komputer (PC)', pola: /komputer|\bpc\b|personal computer/i },
  { kunci: 'laptop', nama: 'Laptop', pola: /laptop|notebook|chromebook/i },
  { kunci: 'lcd', nama: 'LCD Proyektor', pola: /proyektor|projector|lcd/i },
]

// Kelengkapan dokumen pelaporan (Instrumen 2024 + daftar LPJ Instrumen 2025) — Ada / Tidak Ada
export const KELENGKAPAN = [
  { kode: 'sk_ks', teks: 'SK Kepala Sekolah' },
  { kode: 'sk_bdh', teks: 'SK Bendahara BOSP sekolah' },
  { kode: 'sk_tim', teks: 'SK Tim BOSP sekolah (Kepala Sekolah, Bendahara, unsur guru, Komite & orang tua)' },
  { kode: 'sk_pbj', teks: 'SK Tim Pengadaan Barang dan Jasa (PBJ)' },
  { kode: 'juknis', teks: 'Juknis BOSP (Permendikdasmen 8/2026) & pedoman PBJ (Permendikbudristek 18/2022)' },
  { kode: 'rkas', teks: 'RKAS/e-RKAS tahunan ditandatangani Kepala Sekolah & Komite', otomatis: true },
  { kode: 'buku_rek', teks: 'Fotokopi buku rekening BOSP' },
  { kode: 'bku', teks: 'Buku Kas Umum (BKU) — cetak/online ARKAS', otomatis: true },
  { kode: 'bp_tunai', teks: 'Buku Pembantu Kas Tunai', otomatis: true },
  { kode: 'bp_bank', teks: 'Buku Pembantu Bank', otomatis: true },
  { kode: 'bp_pajak', teks: 'Buku Pembantu Pajak', otomatis: true },
  { kode: 'realisasi', teks: 'Laporan realisasi penggunaan dana tiap jenis anggaran / SIMAKDA BPKAD', otomatis: true },
  { kode: 'siplah', teks: 'Bukti transaksi belanja melalui SIPLah', otomatis: true },
  { kode: 'spj', teks: 'Bukti pengeluaran: administrasi SPJ (surat pesanan, penawaran, negosiasi, BAST), kuitansi, nota/faktur, daftar penerima, SK & absensi penerima honor, dokumentasi', otomatis: true },
  { kode: 'pajak', teks: 'Rekening koran, bukti transfer & bukti setor pajak yang sah (NTPN)', otomatis: true },
  { kode: 'inventaris', teks: 'Buku inventaris / bukti pencatatan barang aset daerah', otomatis: true },
  { kode: 'opname', teks: 'Stock opname barang habis pakai / mutasi barang', otomatis: true },
  { kode: 'sptjm', teks: 'Surat Pernyataan Tanggung Jawab (Mutlak) Belanja' },
  { kode: 'lpj', teks: 'Laporan Pertanggungjawaban (LPJ) BOSP', otomatis: true },
  { kode: 'papan', teks: 'Papan pengumuman / informasi penggunaan dana BOSP' },
]

// Daftar periksa (Ya / Tidak + keterangan). kata: kata kunci pencarian anggaran di RKAS untuk usulan otomatis.
export const PERIKSA = [
  {
    kunci: 'rencana', judul: 'A. Perencanaan & Penganggaran', ikon: 'ClipboardList', warna: 'violet',
    butir: [
      { kode: 'a1', teks: 'Telah menetapkan tim/pengelola BOSP tingkat satuan pendidikan (dibuktikan dengan SK)' },
      { kode: 'a2', teks: 'Penyusunan RKAS melibatkan pendidik, tenaga kependidikan dan Komite Sekolah (berita acara/daftar hadir rapat)' },
      { kode: 'a3', teks: 'RKAS (dan perubahannya) disahkan di ARKAS serta linear dengan RKJM, RKT dan Rapor Pendidikan (PBD)', otomatis: true },
      { kode: 'a4', teks: 'RKAS disusun berdasarkan hasil evaluasi diri sekolah' },
      { kode: 'a5', teks: 'Mengikuti sosialisasi/bimbingan teknis BOSP dari Dinas Pendidikan' },
      { kode: 'a6', teks: 'Tidak ada duplikasi anggaran pada sumber dana BOSP, BOP dan APBD' },
      { kode: 'a7', teks: 'Tidak ada anggaran pembulatan' },
      { kode: 'a8', teks: 'Pengusulan komponen sesuai ketentuan Juknis' },
      { kode: 'a9', teks: 'Anggaran pembelian buku minimal 10% dari pagu satu tahun', otomatis: true },
      { kode: 'a10', teks: 'Pemeliharaan sarana prasarana tidak melebihi 20% dari pagu satu tahun', otomatis: true },
      { kode: 'a11', teks: 'Penganggaran honor guru/tendik maksimal 20% (negeri) / 40% (swasta)', otomatis: true },
    ],
  },
  {
    kunci: 'komponen', judul: 'B. Komponen RKAS — Belanja Rutin & Pemeliharaan', ikon: 'Wrench', warna: 'amber',
    butir: [
      { kode: 'b1', teks: 'Menganggarkan tagihan listrik, air dan internet setiap bulan', otomatis: true, kata: /listrik|air\s*(bersih|pam|pdam)|pdam|internet|wifi|langganan/i },
      { kode: 'b2', teks: 'Menganggarkan honor pelatih/instruktur ekstrakurikuler dengan tepat', otomatis: true, kata: /ekstrakurikuler|pelatih|instruktur|pembina\s*eks/i },
      { kode: 'b3', teks: 'Menganggarkan jasa sedot tinja (minimal sekali setiap 4 tahun)', otomatis: true, kata: /sedot|tinja|septic/i },
      { kode: 'b4', teks: 'Menganggarkan pemeliharaan solar panel/panel surya (bagi yang memiliki)', otomatis: true, kata: /solar|surya/i },
      { kode: 'b5', teks: 'Tersedia sarana kebersihan (sabun cuci tangan wastafel, toilet, kantin) dalam jumlah wajar', otomatis: true, kata: /sabun|hand\s*soap|pembersih|karbol|pewangi/i },
      { kode: 'b6', teks: 'Tersedia alat kebersihan (sapu, pel, sikat toilet, dll.)', otomatis: true, kata: /sapu|pel\b|alat\s*kebersihan|sikat|tempat\s*sampah|kemoceng/i },
      { kode: 'b7', teks: 'Menganggarkan pemeliharaan bangunan secara berkala (kusen, pintu, jendela)', otomatis: true, kata: /kusen|pintu|jendela|pengecatan|cat\b|bangunan/i },
      { kode: 'b8', teks: 'Menganggarkan pemeliharaan aset (laptop, PC, alat peraga)', otomatis: true, kata: /pemeliharaan.*(laptop|komputer|pc|printer|alat)|servis|service/i },
      { kode: 'b9', teks: 'Tersedia jaringan internet yang memadai di seluruh ruang kelas', otomatis: true, kata: /internet|wifi|jaringan|bandwidth/i },
      { kode: 'b10', teks: 'Tersedia air bersih tanpa tercemar limbah/PAM (uji kualitas air baku)', otomatis: true, kata: /air\s*(bersih|pam|pdam|minum|galon)|pdam|uji\s*air/i },
      { kode: 'b11', teks: 'Tersedia LCD proyektor untuk pembelajaran', otomatis: true, kata: /lcd|proyektor|projector/i },
      { kode: 'b12', teks: 'Tersedia CCTV untuk ruang kelas dan lingkungan sekolah', otomatis: true, kata: /cctv/i },
      { kode: 'b13', teks: 'Menganggarkan kegiatan keamanan & kenyamanan belajar (plafon, keramik, toilet)', otomatis: true, kata: /plafon|plafond|keramik|toilet|wc/i },
      { kode: 'b14', teks: 'Menganggarkan perangkat pendukung ANBK (komputer, server, dll.)', otomatis: true, kata: /anbk|server|komputer|laptop|chromebook/i },
      { kode: 'b15', teks: 'Menganggarkan biaya aplikasi PPDB/SPMB online (kecuali BLUD)', otomatis: true, kata: /ppdb|spmb|penerimaan\s*(murid|peserta)/i },
      { kode: 'b16', teks: 'Menganggarkan kelengkapan UKS', otomatis: true, kata: /uks|p3k|obat/i },
      { kode: 'b17', teks: 'Belanja rutin & pemeliharaan dianggarkan dengan kewajaran harga, jenis, spesifikasi dan jumlah' },
    ],
  },
  {
    kunci: 'salur', judul: 'C. Penyaluran & Penatausahaan Keuangan', ikon: 'Landmark', warna: 'sky',
    butir: [
      { kode: 'c1', teks: 'Memiliki surat edaran Kepala Dinas tentang monitoring & laporan realisasi tahun berjalan' },
      { kode: 'c2', teks: 'Telah mengonfirmasi penerimaan dana BOSP di laman bosp.kemendikdasmen.go.id / ARKAS', otomatis: true },
      { kode: 'c3', teks: 'Pencairan dana BOSP sesuai kebutuhan yang ada pada RKAS' },
      { kode: 'c4', teks: 'BKU ditutup setiap akhir bulan dan ditandatangani Kepala Sekolah serta Bendahara', otomatis: true },
      { kode: 'c5', teks: 'Buku Pembantu Kas, Bank dan Pajak diisi tertib dan sinkron dengan BKU', otomatis: true },
      { kode: 'c6', teks: 'Penarikan dana & pembayaran non-tunai sesuai Rekening Koran Bank atas nama sekolah', otomatis: true },
      { kode: 'c7', teks: 'Saldo kas tunai (brankas) tidak melebihi batas maksimal ketentuan Juknis', otomatis: true },
      { kode: 'c8', teks: 'Tidak ada transfer dana BOSP ke rekening pribadi/lainnya untuk kepentingan selain penggunaan BOSP' },
    ],
  },
  {
    kunci: 'spj', judul: 'D. Keabsahan Bukti Pengeluaran (SPJ)', ikon: 'ReceiptText', warna: 'emerald',
    butir: [
      { kode: 'd1', teks: 'Setiap pengeluaran didukung kuitansi sah, bernomor urut, bertanggal, bermeterai cukup dan disetujui Kepala Sekolah', otomatis: true },
      { kode: 'd2', teks: 'Nota/faktur/struk belanja asli dari penyedia, terinci volume & harga satuan, berstempel toko', otomatis: true },
      { kode: 'd3', teks: 'Belanja melalui SIPLah dilengkapi dokumen pemesanan, BAST dan bukti bayar', otomatis: true },
      { kode: 'd4', teks: 'Pemotongan & penyetoran pajak (PPN/PPh 21/PPh 22/PPh 23) sesuai ketentuan dan memiliki bukti setor (NTPN)', otomatis: true },
      { kode: 'd5', teks: 'Pembayaran honor guru/tendik memenuhi syarat Juknis (terdata Dapodik, bukan ASN, ber-SK) dan dilampiri daftar hadir', otomatis: true },
      { kode: 'd6', teks: 'Tidak ditemukan belanja yang dilarang Juknis (kegiatan tidak prioritas, meminjamkan dana, perangkat lunak ilegal, dll.)' },
    ],
  },
  {
    kunci: 'fisik', judul: 'E. Pemeriksaan Fisik Barang & Jasa', ikon: 'PackageCheck', warna: 'rose',
    butir: [
      { kode: 'e1', teks: 'Barang/aset modal (buku, ATK, perangkat TIK, meubelair) ada secara fisik di sekolah dan dalam kondisi baik', otomatis: true },
      { kode: 'e2', teks: 'Spesifikasi, merek, tipe dan jumlah barang fisik sesuai faktur/SPJ' },
      { kode: 'e3', teks: 'Barang modal dicatat dalam Buku Inventaris / Kartu Inventaris Ruangan (KIR) dan diberi label aset', otomatis: true },
      { kode: 'e4', teks: 'Pemeliharaan/perbaikan ringan sarpras selesai sesuai volume (foto sebelum-sesudah & daftar hadir tukang)' },
    ],
  },
  {
    kunci: 'lapor', judul: 'F. Pelaporan, Transparansi & Data', ikon: 'Megaphone', warna: 'teal',
    butir: [
      { kode: 'f1', teks: 'Telah membuat laporan penggunaan dana BOSP tahap berjalan (LPJ)', otomatis: true },
      { kode: 'f2', teks: 'Realisasi penggunaan dana diinput dan disinkronkan tepat waktu pada aplikasi ARKAS', otomatis: true },
      { kode: 'f3', teks: 'Rekapitulasi penggunaan BOSP dipublikasikan di papan informasi sekolah/media lainnya' },
      { kode: 'f4', teks: 'Sekolah meng-update dan sinkronisasi data ke aplikasi Dapodikdasmen' },
      { kode: 'f5', teks: 'Data Dapodikdasmen sesuai dengan kondisi riil di sekolah' },
    ],
  },
]

export const CATATAN = [
  { kunci: 'kendala_reguler', judul: 'Kendala dan hambatan BOSP Reguler' },
  { kunci: 'kendala_kinerja', judul: 'Kendala dan hambatan BOSP Kinerja', kinerja: true },
  { kunci: 'manfaat_reguler', judul: 'Manfaat Dana BOSP Reguler' },
  { kunci: 'manfaat_kinerja', judul: 'Manfaat BOSP Kinerja', kinerja: true },
  { kunci: 'masalah', judul: 'Masalah yang dihadapi sekolah dalam pengelolaan dana BOSP' },
  { kunci: 'saran', judul: 'Masukan dan saran terhadap kebijakan dana BOSP Dinas Pendidikan Kota Makassar' },
]

// Kolom realisasi per bulan (format Instrumen 2024): dikelompokkan dari kode rekening belanja
export const JENIS_BELANJA_MONEV = [
  { kunci: 'pegawai', nama: 'Belanja Pegawai', awalan: '5.1.01' },
  { kunci: 'barjas', nama: 'Belanja Barang dan Jasa', awalan: '5.1.02' },
  { kunci: 'mesin', nama: 'Belanja Modal Peralatan dan Mesin', awalan: '5.2.02' },
  { kunci: 'gedung', nama: 'Belanja Modal Gedung dan Bangunan', awalan: '5.2.03' },
  { kunci: 'atl', nama: 'Belanja Modal Aset Tetap Lainnya', awalan: '5.2.05' },
]
