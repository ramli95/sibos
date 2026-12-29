// Susunan menu SIBOS. Setiap menu & submenu berikon (Lucide) dan berwarna aksen.
// `fase` > 1 berarti menu disiapkan, tetapi baru aktif pada fase tersebut.
// `peran` kosong = semua peran boleh melihat.
export const MENU = [
  { judul: 'Dasbor', ikon: 'LayoutDashboard', ke: '/dasbor', nada: 'biru', fase: 1 },
  {
    judul: 'RKAS', ikon: 'ClipboardList', nada: 'biru', fase: 2,
    anak: [
      { judul: 'Ringkasan', ikon: 'ChartPie', ke: '/rkas/ringkasan', fase: 2 },
      { judul: 'Rapor & PBD', ikon: 'Gauge', ke: '/rkas/rapor', fase: 2 },
      { judul: 'Kertas Kerja', ikon: 'ListTree', ke: '/rkas/kertas-kerja', fase: 2 },
      { judul: 'Lembar Kerja', ikon: 'Building2', ke: '/rkas/lembar-kerja', fase: 2 },
      { judul: 'Per Bulan', ikon: 'CalendarDays', ke: '/rkas/per-bulan', fase: 2 },
      { judul: 'Per Tahap', ikon: 'Layers', ke: '/rkas/per-tahap', fase: 2 },
      { judul: 'Perubahan', ikon: 'ArrowRightLeft', ke: '/rkas/pergeseran', fase: 2 },
      { judul: 'Grafik', ikon: 'ChartColumn', ke: '/rkas/grafik', fase: 2 },
      { judul: 'Anggaran', ikon: 'GitCompareArrows', ke: '/rkas/versi', fase: 2 },
    ],
  },
  {
    judul: 'Belanja & Dokumen', ikon: 'ShoppingCart', nada: 'hijau', fase: 3,
    anak: [
      { judul: 'Semua Transaksi', ikon: 'Rows3', ke: '/belanja/semua', fase: 3 },
      { judul: 'Daftar Belanja', ikon: 'ListChecks', ke: '/belanja/daftar', fase: 3 },
      { judul: 'Honor & Transpor', ikon: 'Wallet', ke: '/belanja/honor', fase: 3 },
      { judul: 'Kelengkapan', ikon: 'Archive', ke: '/belanja/arsip', fase: 3 },
      { judul: 'Tautkan RKAS', ikon: 'Link2', ke: '/belanja/tautkan', fase: 9, peran: ['bendahara', 'bendahara_pembantu'] },
      { judul: 'Cetak Massal SPJ', ikon: 'Files', ke: '/belanja/massal', fase: 7 },
      { judul: 'Belanja Baru', ikon: 'CirclePlus', ke: '/belanja/baru', fase: 3, peran: ['bendahara', 'bendahara_pembantu'] },
    ],
  },
  {
    judul: 'Pajak', ikon: 'ReceiptText', nada: 'kuning', fase: 4,
    anak: [
      { judul: 'Pajak Terutang', ikon: 'ReceiptText', ke: '/pajak/terutang', fase: 4 },
      { judul: 'Riwayat Setoran', ikon: 'History', ke: '/pajak/riwayat', fase: 9 },
      { judul: 'Buku Pembantu Pajak', ikon: 'BookOpenText', ke: '/pajak/buku', fase: 4 },
      { judul: 'Rekap Penerima', ikon: 'UsersRound', ke: '/pajak/penerima', fase: 4 },
      { judul: 'Kalkulator Pajak', ikon: 'Calculator', ke: '/pajak/kalkulator', fase: 4 },
      { judul: 'Aturan Tarif', ikon: 'Percent', ke: '/pajak/aturan', fase: 4 },
    ],
  },
  {
    judul: 'Buku Kas', ikon: 'BookOpenText', nada: 'tosca', fase: 4,
    anak: [
      { judul: 'Buku Kas Umum', ikon: 'BookOpenText', ke: '/buku-kas/bku', fase: 4 },
      { judul: 'Buku Bank', ikon: 'Landmark', ke: '/buku-kas/bank', fase: 4 },
      { judul: 'Kas Tunai', ikon: 'Banknote', ke: '/buku-kas/tunai', fase: 4 },
      { judul: 'Tutup Buku', ikon: 'CalendarCheck', ke: '/buku-kas/tutup', fase: 4 },
      { judul: 'Rekening Koran', ikon: 'FileSearch', ke: '/buku-kas/koran', fase: 4 },
      { judul: 'Uji Paralel', ikon: 'GitCompareArrows', ke: '/buku-kas/paralel', fase: 4 },
      { judul: 'Dasbor Bulanan', ikon: 'ChartColumn', ke: '/keuangan/bulanan', fase: 7 },
    ],
  },
  {
    judul: 'Laporan', ikon: 'FileBarChart', nada: 'ungu', fase: 5,
    anak: [
      { judul: 'Realisasi', ikon: 'ChartPie', ke: '/laporan/realisasi', fase: 5 },
      { judul: 'Tahap & Tahunan', ikon: 'CalendarRange', ke: '/laporan/tahunan', fase: 5 },
      { judul: 'Rekap SIPLah', ikon: 'ShoppingBag', ke: '/laporan/siplah', fase: 5 },
      { judul: 'Rekap, Matriks & SK', ikon: 'Sheet', ke: '/laporan/rekap-lain', fase: 7 },
      { judul: 'Kesiapan SPJ', ikon: 'Gauge', ke: '/laporan/kesiapan', fase: 5 },
      { judul: 'Reviu SPJ', ikon: 'ScanSearch', ke: '/laporan/reviu', fase: 5 },
      { judul: 'Monev', ikon: 'ClipboardCheck', ke: '/laporan/monev', fase: 5 },
      { judul: 'Input SIMAKDA', ikon: 'ClipboardCopy', ke: '/laporan/input-simakda', fase: 5 },
    ],
  },
  {
    judul: 'Pusat Cetak', ikon: 'Printer', nada: 'jingga', fase: 9,
    anak: [
      { judul: 'ARKAS', ikon: 'BookOpenText', ke: '/cetak/arkas', fase: 9 },
      { judul: 'SIMAKDA', ikon: 'Building2', ke: '/cetak/simakda', fase: 9 },
      { judul: 'Laporan Sekolah', ikon: 'School', ke: '/cetak/sekolah', fase: 9 },
    ],
  },
  {
    judul: 'Rekonsiliasi', ikon: 'GitCompareArrows', nada: 'mawar', fase: 8, peran: ['bendahara', 'bendahara_pembantu', 'kepala_sekolah', 'tim_bos'],
    anak: [
      { judul: 'Ringkasan', ikon: 'LayoutDashboard', ke: '/rekonsiliasi/ringkasan', fase: 8 },
      { judul: 'Dokumen', ikon: 'FileUp', ke: '/rekonsiliasi/dokumen', fase: 8 },
      { judul: 'Daftar', ikon: 'Wrench', ke: '/rekonsiliasi/temuan', fase: 8 },
      { judul: 'Perbaikan', ikon: 'ListTodo', ke: '/rekonsiliasi/perbaikan', fase: 8 },
      { judul: 'Pencocokan', ikon: 'ArrowRightLeft', ke: '/rekonsiliasi/pencocokan', fase: 8 },
      { judul: 'Cek Pajak', ikon: 'Percent', ke: '/rekonsiliasi/pajak', fase: 8 },
      { judul: 'Anggaran & BMD', ikon: 'ClipboardList', ke: '/rekonsiliasi/anggaran', fase: 8 },
      { judul: 'Samakan BNU', ikon: 'Hash', ke: '/rekonsiliasi/bnu', fase: 8 },
      { judul: 'Tandai', ikon: 'ListChecks', ke: '/rekonsiliasi/input', fase: 8 },
    ],
  },
  {
    judul: 'Papan Informasi', ikon: 'Megaphone', nada: 'langit', fase: 7, peran: ['bendahara', 'bendahara_pembantu', 'tim_bos', 'kepala_sekolah', 'komite', 'pengurus_barang', 'bendahara_kas'],
    anak: [
      { judul: 'Ringkasan Komite', ikon: 'Handshake', ke: '/informasi/komite', fase: 7 },
      { judul: 'Poster F4', ikon: 'Presentation', ke: '/informasi/poster', fase: 7 },
      { judul: 'Tabel Realisasi & Rencana', ikon: 'Table2', ke: '/informasi/realisasi', fase: 7 },
      { judul: 'Tautan Publik', ikon: 'Globe', ke: '/informasi/publik', fase: 7, peran: ['bendahara'] },
      { judul: 'Publikasi Kas', ikon: 'Vault', ke: '/informasi/kas', fase: 9, peran: ['bendahara', 'bendahara_kas'] },
    ],
  },

  {
    judul: 'Kas Lain & Iuran', ikon: 'Vault', nada: 'tosca', fase: 9, peran: ['bendahara', 'kepala_sekolah', 'bendahara_kas'],
    anak: [
      { judul: 'Ringkasan', ikon: 'LayoutDashboard', ke: '/kas-lain/ringkasan', fase: 9 },
      { judul: 'Tagihan', ikon: 'ListTodo', ke: '/kas-lain/tagihan', fase: 9 },
      { judul: 'Setoran', ikon: 'Contact', ke: '/kas-lain/per-orang', fase: 9 },
      { judul: 'Buku Kas', ikon: 'WalletCards', ke: '/kas-lain/pos', fase: 9 },
      { judul: 'Utang Piutang', ikon: 'HandCoins', ke: '/kas-lain/utang', fase: 9 },
      { judul: 'Catatan Kas', ikon: 'NotebookPen', ke: '/kas-lain/catatan', fase: 9 },
      { judul: 'Tempat Dana', ikon: 'Wallet', ke: '/kas-lain/dompet', fase: 9 },
      { judul: 'Laporan', ikon: 'FileBarChart', ke: '/kas-lain/laporan', fase: 9 },
    ],
  },
  {
    judul: 'Barang & Aset', ikon: 'Boxes', nada: 'jingga', fase: 5, peran: ['bendahara', 'pengurus_barang', 'kepala_sekolah', 'tim_bos', 'tata_usaha'],
    anak: [
      { judul: 'Barang dari Belanja', ikon: 'PackageSearch', ke: '/barang/klasifikasi', fase: 5, peran: ['bendahara', 'pengurus_barang', 'kepala_sekolah', 'tim_bos'] },
      { judul: 'KIB & Inventaris', ikon: 'Boxes', ke: '/barang/inventaris', fase: 5, peran: ['bendahara', 'pengurus_barang', 'kepala_sekolah', 'tim_bos'] },
      { judul: 'Ruangan & KIR', ikon: 'DoorOpen', ke: '/barang/ruang', fase: 5, peran: ['bendahara', 'pengurus_barang', 'kepala_sekolah', 'tim_bos'] },
      { judul: 'BAST Pengurus Barang', ikon: 'PackageCheck', ke: '/barang/bast', fase: 5, peran: ['bendahara', 'pengurus_barang', 'kepala_sekolah', 'tim_bos'] },
      { judul: 'Persediaan', ikon: 'Warehouse', ke: '/barang/persediaan', fase: 5, peran: ['bendahara', 'pengurus_barang', 'kepala_sekolah', 'tim_bos', 'tata_usaha'] },
      { judul: 'Referensi Modal', ikon: 'BookMarked', ke: '/barang/referensi', fase: 5, peran: ['bendahara', 'pengurus_barang', 'kepala_sekolah', 'tim_bos'] },
    ],
  },
  {
    judul: 'Kepegawaian', ikon: 'IdCard', nada: 'mawar', fase: 1, peran: ['bendahara', 'tim_bos', 'kepala_sekolah', 'bendahara_pembantu', 'tata_usaha'],
    anak: [
      { judul: 'Data Pegawai', ikon: 'Users', ke: '/pegawai', fase: 1, peran: ['bendahara', 'tim_bos', 'kepala_sekolah', 'bendahara_pembantu', 'tata_usaha'] },
      { judul: 'Daftar Gaji', ikon: 'Wallet', ke: '/gaji/daftar', fase: 6, peran: ['bendahara'] },
      { judul: 'Dasar Gaji', ikon: 'Calculator', ke: '/gaji/dasar', fase: 6, peran: ['bendahara'] },
      { judul: 'SKPG', ikon: 'FileSignature', ke: '/gaji/skpg', fase: 6, peran: ['bendahara'] },
      { judul: 'KGB', ikon: 'TrendingUp', ke: '/gaji/kgb', fase: 6, peran: ['bendahara'] },
      { judul: 'Tabel Gaji Pokok', ikon: 'Table2', ke: '/gaji/tabel', fase: 6, peran: ['bendahara'] },
    ],
  },
  {
    judul: 'Master Data', ikon: 'Database', nada: 'biru', fase: 1,
    anak: [
      { judul: 'Rekanan', ikon: 'Store', ke: '/rekanan', fase: 1 },
      { judul: 'Referensi', ikon: 'BookMarked', ke: '/referensi', fase: 1 },
      { judul: 'Standar Harga', ikon: 'Tags', ke: '/standar-harga', fase: 2 },
    ],
  },
  { judul: 'Administrasi', ikon: 'FolderKanban', ke: '/agenda-surat/daftar', nada: 'tosca', fase: 3, peran: ['bendahara', 'bendahara_pembantu', 'tim_bos', 'kepala_sekolah', 'komite', 'pengurus_barang', 'tata_usaha'] },
  { judul: 'WhatsApp', ikon: 'MessageCircle', ke: '/whatsapp/kirim', nada: 'hijau', fase: 7, peran: ['bendahara'] },
  { judul: 'Serah Terima', ikon: 'Repeat', ke: '/serah-terima/berita-acara', nada: 'kuning', fase: 7, peran: ['bendahara', 'kepala_sekolah'] },
  {
    judul: 'Ekspor & Impor', ikon: 'ArrowDownUp', nada: 'langit', fase: 1, peran: ['bendahara'],
    anak: [
      { judul: 'Excel SIBOS', ikon: 'FileSpreadsheet', ke: '/data/excel', fase: 1 },
      { judul: 'Impor Ampra Gaji', ikon: 'Banknote', ke: '/data/ampra-gaji', fase: 6 },
      { judul: 'Impor Format Lain', ikon: 'FileUp', ke: '/data/format-lain', fase: 1 },
      { judul: 'Jurnal', ikon: 'Sheet', ke: '/data/jurnal', fase: 1 },
    ],
  },
  { judul: 'Log Aktivitas', ikon: 'History', ke: '/log', nada: 'abu', fase: 1, peran: ['bendahara', 'kepala_sekolah'] },
  { judul: 'Pengaturan', ikon: 'Settings', ke: '/pengaturan', nada: 'abu', fase: 1, peran: ['bendahara'] },
]

// Tab halaman Pengaturan
export const TAB_PENGATURAN = [
  { kunci: 'profil', judul: 'Profil Sekolah', ikon: 'School', warna: '' },
  { kunci: 'tahun', judul: 'Tahun Anggaran', ikon: 'CalendarRange', warna: '' },
  { kunci: 'kop', judul: 'Kop & Logo', ikon: 'Image', warna: '' },
  { kunci: 'pejabat', judul: 'Pejabat', ikon: 'UserCheck', warna: '' },
  { kunci: 'pengguna', judul: 'Pengguna', ikon: 'UsersRound', warna: '' },
  { kunci: 'cetak', judul: 'Cetakan', ikon: 'Printer', warna: '' },
  { kunci: 'database', judul: 'Database', ikon: 'Database', warna: '' },
  { kunci: 'panduan', judul: 'Panduan', ikon: 'Compass', warna: '' },
]

// Tab halaman RKAS (rute /rkas/:tab)
export const TAB_RKAS = [
  { kunci: 'ringkasan', judul: 'Ringkasan', ikon: 'ChartPie', warna: '' },
  { kunci: 'rapor', judul: 'Rapor & PBD', ikon: 'Gauge', warna: '' },
  { kunci: 'kertas-kerja', judul: 'Kertas Kerja', ikon: 'ListTree', warna: '' },
  { kunci: 'lembar-kerja', judul: 'Lembar Kerja', ikon: 'Building2', warna: '' },
  { kunci: 'per-bulan', judul: 'Per Bulan', ikon: 'CalendarDays', warna: '' },
  { kunci: 'per-tahap', judul: 'Per Tahap', ikon: 'Layers', warna: '' },
  { kunci: 'pergeseran', judul: 'Perubahan', ikon: 'ArrowRightLeft', warna: '' },
  { kunci: 'grafik', judul: 'Grafik', ikon: 'ChartColumn', warna: '' },
  { kunci: 'versi', judul: 'Anggaran', ikon: 'GitCompareArrows', warna: '' },
]

// Tab halaman Belanja (rute /belanja/:tab)
export const TAB_BELANJA = [
  { kunci: 'semua', judul: 'Semua Transaksi', ikon: 'Rows3' },
  { kunci: 'daftar', judul: 'Daftar Belanja', ikon: 'ListChecks' },
  { kunci: 'honor', judul: 'Honor & Transpor', ikon: 'Wallet' },
  { kunci: 'arsip', judul: 'Kelengkapan', ikon: 'Archive' },
  { kunci: 'tautkan', judul: 'Tautkan RKAS', ikon: 'Link2', hak: 'belanja' },
  { kunci: 'massal', judul: 'Cetak Massal SPJ', ikon: 'Files' },
]

// Tab halaman Agenda Surat (rute /agenda-surat/:tab)
export const TAB_AGENDA = [
  { kunci: 'daftar', judul: 'Buku Agenda', ikon: 'Mailbox' },
  { kunci: 'pola', judul: 'Penomoran', ikon: 'Hash' },
  { kunci: 'sk-tim', judul: 'SK Tim BOS', ikon: 'UsersRound' },
  { kunci: 'usulan', judul: 'Pergeseran/Perubahan', ikon: 'ArrowRightLeft' },
  { kunci: 'bendahara', judul: 'Usulan Bendahara', ikon: 'UserCheck' },
]

// Tab Papan Informasi (rute /informasi/:tab) — Fase 7
export const TAB_INFORMASI = [
  { kunci: 'komite', judul: 'Ringkasan Komite', ikon: 'Handshake' },
  { kunci: 'poster', judul: 'Poster F4', ikon: 'Presentation' },
  { kunci: 'realisasi', judul: 'Tabel Realisasi & Rencana', ikon: 'Table2' },
  { kunci: 'publik', judul: 'Tautan Publik', ikon: 'Globe', peran: ['bendahara'] },
  { kunci: 'kas', judul: 'Publikasi Kas', ikon: 'Vault', peran: ['bendahara', 'bendahara_kas'] },
]

// Tab Serah Terima Bendahara (rute /serah-terima/:tab) — Fase 7
export const TAB_SERAH = [
  { kunci: 'berita-acara', judul: 'Berita Acara', ikon: 'FileSignature' },
  { kunci: 'akun', judul: 'Pindahkan Akun Admin', ikon: 'UserCog' },
]

// Tab WhatsApp (rute /whatsapp/:tab) — Fase 7
export const TAB_WA = [
  { kunci: 'kirim', judul: 'Kirim Pesan', ikon: 'Send' },
  { kunci: 'template', judul: 'Template', ikon: 'MessageSquareText' },
  { kunci: 'riwayat', judul: 'Riwayat', ikon: 'History' },
]

// Tab Keuangan Bendahara (rute /keuangan/:tab) — Fase 7
export const TAB_KAS_LAIN = [
  { kunci: 'ringkasan', judul: 'Ringkasan', ikon: 'LayoutDashboard' },
  { kunci: 'tagihan', judul: 'Tagihan', ikon: 'ListTodo' },
  { kunci: 'per-orang', judul: 'Setoran', ikon: 'Contact' },
  { kunci: 'pos', judul: 'Buku Kas', ikon: 'WalletCards' },
  { kunci: 'utang', judul: 'Utang Piutang', ikon: 'HandCoins' },
  { kunci: 'catatan', judul: 'Catatan Kas', ikon: 'NotebookPen' },
  { kunci: 'dompet', judul: 'Tempat Dana', ikon: 'Wallet' },
  { kunci: 'laporan', judul: 'Laporan', ikon: 'FileBarChart' },
]

// Tab halaman Ekspor & Impor (urutannya sama dengan submenu di sidebar)
export const TAB_DATA = [
  { kunci: 'excel', judul: 'Excel SIBOS', ikon: 'FileSpreadsheet', kepala: 'Ekspor → perbaiki di Excel → impor kembali' },
  { kunci: 'ampra-gaji', judul: 'Impor Ampra Gaji', ikon: 'Banknote', kepala: 'Impor Ampra Gaji (PDF)' },
  { kunci: 'format-lain', judul: 'Impor Format Lain', ikon: 'FileUp', kepala: 'Impor pegawai, rekanan & standar harga' },
  { kunci: 'jurnal', judul: 'Jurnal', ikon: 'Sheet', kepala: 'Jurnal Dana BOS di Google Sheets' },
]
export const TAB_REKON = [
  { kunci: 'ringkasan', judul: 'Ringkasan', ikon: 'LayoutDashboard' },
  { kunci: 'dokumen', judul: 'Dokumen', ikon: 'FileUp' },
  { kunci: 'temuan', judul: 'Daftar', ikon: 'Wrench' },
  { kunci: 'perbaikan', judul: 'Perbaikan', ikon: 'ListTodo' },
  { kunci: 'pencocokan', judul: 'Pencocokan', ikon: 'ArrowRightLeft' },
  { kunci: 'pajak', judul: 'Cek Pajak', ikon: 'Percent' },
  { kunci: 'anggaran', judul: 'Anggaran & BMD', ikon: 'ClipboardList' },
  { kunci: 'bnu', judul: 'Samakan BNU', ikon: 'Hash' },
  { kunci: 'input', judul: 'Tandai', ikon: 'ListChecks' },
]

// Nada (warna khas) menu untuk sebuah rute: dicocokkan dengan segmen pertama alamat menu & submenu.
const segmen = (ke) => (ke || '').split('/')[1] || ''
const PETA_NADA = (() => {
  const peta = {}
  for (const m of MENU) for (const ke of [m.ke, ...(m.anak || []).map((a) => a.ke)]) {
    const s = segmen(ke)
    if (s && !peta[s]) peta[s] = m.nada
  }
  return peta
})()
export const nadaUntukRute = (path) => PETA_NADA[segmen(path)] || 'biru'
