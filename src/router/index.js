import { createRouter, createWebHashHistory } from 'vue-router'
import { useAuth } from '@/stores/auth'
import { useTahun } from '@/stores/tahun'

// Hash history (#/dasbor) supaya semua halaman tetap terbuka di GitHub Pages tanpa error 404.
const routes = [
  { path: '/masuk', name: 'masuk', component: () => import('@/views/akun/Masuk.vue'), meta: { publik: true, judul: 'Masuk' } },
  { path: '/lupa-password', name: 'lupa', component: () => import('@/views/akun/LupaPassword.vue'), meta: { publik: true, judul: 'Lupa Password' } },
  // Halaman publik tanpa login (QR di papan pengumuman)
  { path: '/info-bos', component: () => import('@/views/PublikBos.vue'), meta: { terbuka: true, judul: 'Informasi Dana BOSP' } },
  { path: '/info-kas', component: () => import('@/views/PublikKas.vue'), meta: { terbuka: true, judul: 'Laporan Kas Iuran' } },
  { path: '/kalkulator-pajak', component: () => import('@/views/PublikPajak.vue'), meta: { terbuka: true, judul: 'Kalkulator Pajak' } },
  { path: '/buat-password', name: 'buat-password', component: () => import('@/views/akun/BuatPassword.vue'), meta: { judul: 'Buat Password' } },
  {
    path: '/',
    component: () => import('@/layouts/TataLetakUtama.vue'),
    children: [
      { path: '', redirect: '/dasbor' },
      { path: 'dasbor', component: () => import('@/views/Dasbor.vue'), meta: { judul: 'Dasbor', ikon: 'LayoutDashboard' } },
      { path: 'pegawai', component: () => import('@/views/master/Pegawai.vue'), meta: { judul: 'Data Pegawai', ikon: 'Users', peran: ['bendahara', 'tim_bos', 'kepala_sekolah', 'bendahara_pembantu', 'tata_usaha'] } },
      { path: 'rekanan', component: () => import('@/views/master/Rekanan.vue'), meta: { judul: 'Rekanan', ikon: 'Store' } },
      { path: 'referensi', component: () => import('@/views/master/Referensi.vue'), meta: { judul: 'Referensi', ikon: 'BookMarked' } },
      { path: 'rkas', redirect: '/rkas/ringkasan' },
      { path: 'rkas/:tab', component: () => import('@/views/rkas/Rkas.vue'), meta: { judul: 'RKAS', ikon: 'ClipboardList' } },
      { path: 'belanja', redirect: '/belanja/semua' },
      { path: 'belanja/daftar', redirect: { path: '/belanja/semua', query: { jenis: 'belanja' } } },
      { path: 'belanja/honor', redirect: { path: '/belanja/semua', query: { jenis: 'honor' } } },
      { path: 'belanja/baru', component: () => import('@/views/belanja/FormBelanja.vue'), meta: { judul: 'Belanja Baru', ikon: 'CirclePlus', peran: ['bendahara', 'bendahara_pembantu'] } },
      { path: 'belanja/ubah/:id', component: () => import('@/views/belanja/FormBelanja.vue'), meta: { judul: 'Ubah Belanja', ikon: 'Pencil', peran: ['bendahara', 'bendahara_pembantu'] } },
      { path: 'belanja/honor/baru', component: () => import('@/views/belanja/FormHonor.vue'), meta: { judul: 'Honor & Transpor Baru', ikon: 'Wallet', peran: ['bendahara', 'bendahara_pembantu'] } },
      { path: 'belanja/honor/ubah/:id', component: () => import('@/views/belanja/FormHonor.vue'), meta: { judul: 'Ubah Honor & Transpor', ikon: 'Pencil', peran: ['bendahara', 'bendahara_pembantu'] } },
      { path: 'belanja/lihat/:id', component: () => import('@/views/belanja/LihatBelanja.vue'), meta: { judul: 'Rincian Belanja', ikon: 'ShoppingCart' } },
      { path: 'rekonsiliasi/bnu', redirect: { path: '/belanja/tautkan', query: { bagian: 'bnu' } } }, // Samakan BNU kini di Belanja & Dokumen
      { path: 'buku-kas/paralel', redirect: '/rekonsiliasi/input' }, // Uji Paralel kini di Rekonsiliasi → Saldo & Input
      { path: 'belanja/:tab', component: () => import('@/views/belanja/Belanja.vue'), meta: { judul: 'Belanja & Dokumen', ikon: 'ShoppingCart' } },
      { path: 'agenda-surat', redirect: '/agenda-surat/daftar' },
      { path: 'agenda-surat/:tab', component: () => import('@/views/belanja/AgendaSurat.vue'), meta: { judul: 'Administrasi', ikon: 'FolderKanban' } },
      { path: 'pajak', redirect: '/pajak/terutang' },
      { path: 'pajak/riwayat', redirect: { path: '/pajak/terutang', query: { status: 'sudah' } } },
      { path: 'pajak/:tab', component: () => import('@/views/pajak/Pajak.vue'), meta: { judul: 'Pajak', ikon: 'ReceiptText' } },
      { path: 'buku-kas', redirect: '/buku-kas/bku' },
      { path: 'buku-kas/:tab', component: () => import('@/views/kas/BukuKas.vue'), meta: { judul: 'Buku Kas', ikon: 'BookOpenText' } },
      { path: 'laporan', redirect: '/laporan/realisasi' },
      { path: 'laporan/rekap-lain', redirect: { path: '/cetak/sekolah', query: { dok: 'matriks', periode: 'tahun' } } }, // Non-SIPLah, kategori & matriks kini di Pusat Cetak; SK di Administrasi
      { path: 'laporan/:tab', component: () => import('@/views/laporan/Laporan.vue'), meta: { judul: 'Laporan', ikon: 'FileBarChart' } },
      { path: 'cetak', redirect: (ke) => ({ path: '/cetak/arkas', query: ke.query }) },
      { path: 'cetak/:format', component: () => import('@/views/cetak/PusatCetak.vue'), meta: { judul: 'Pusat Cetak', ikon: 'Printer' } },
      { path: 'rekonsiliasi', redirect: '/rekonsiliasi/ringkasan' },
      { path: 'rekonsiliasi/:tab', component: () => import('@/views/rekon/Rekonsiliasi.vue'), meta: { judul: 'Rekonsiliasi', ikon: 'GitCompareArrows', peran: ['bendahara', 'bendahara_pembantu', 'kepala_sekolah', 'tim_bos'] } },
      { path: 'barang', redirect: '/barang/klasifikasi' },
      { path: 'barang/referensi', redirect: { path: '/referensi', query: { tabel: 'arkas-barang-modal' } } },
      { path: 'barang/aset/:id', component: () => import('@/views/aset/LihatAset.vue'), meta: { judul: 'Rincian Barang', ikon: 'Boxes' } },
      { path: 'barang/:tab', component: () => import('@/views/aset/Aset.vue'), meta: { judul: 'Barang & Aset', ikon: 'Boxes', peran: ['bendahara', 'pengurus_barang', 'kepala_sekolah', 'tim_bos', 'tata_usaha'] } },
      { path: 'gaji', redirect: '/gaji/daftar' },
      { path: 'gaji/impor', redirect: '/data/ampra-gaji' }, // dipindah ke Ekspor & Impor
      { path: 'gaji/:tab', component: () => import('@/views/gaji/Gaji.vue'), meta: { judul: 'Kepegawaian & Gaji', ikon: 'Banknote', peran: ['bendahara'] } },
      // Panduan Input kini di Pengaturan (Bendahara); peran lain tetap bisa membuka daftar tur di /panduan
      { path: 'panduan', component: () => import('@/views/Panduan.vue'), meta: { judul: 'Panduan', ikon: 'Compass' }, beforeEnter: () => (useAuth().isAdmin ? '/pengaturan/panduan' : true) },
      { path: 'data', redirect: '/data/excel' },
      { path: 'data/:tab', component: () => import('@/views/data/DataSibos.vue'), meta: { judul: 'Ekspor & Impor', ikon: 'ArrowDownUp', peran: ['bendahara'] } },
      { path: 'standar-harga', component: () => import('@/views/master/StandarHarga.vue'), meta: { judul: 'Standar Harga Satuan', ikon: 'Tags' } },
      { path: 'impor', redirect: (ke) => ({ path: '/data/format-lain', query: ke.query }) },
      { path: 'log', component: () => import('@/views/LogAktivitas.vue'), meta: { judul: 'Log Aktivitas', ikon: 'History', peran: ['bendahara', 'kepala_sekolah'] } },
      { path: 'pengaturan/:tab?', component: () => import('@/views/pengaturan/Pengaturan.vue'), meta: { judul: 'Pengaturan', ikon: 'Settings', peran: ['bendahara'] } },
      { path: 'serah-terima', redirect: '/serah-terima/berita-acara' },
      { path: 'serah-terima/:tab', component: () => import('@/views/serah/SerahTerima.vue'), meta: { judul: 'Serah Terima Bendahara', ikon: 'Repeat', peran: ['bendahara', 'kepala_sekolah'] } },
      { path: 'informasi', redirect: '/informasi/komite' },
      { path: 'informasi/:tab', component: () => import('@/views/informasi/Informasi.vue'), meta: { judul: 'Papan Informasi', ikon: 'Megaphone' } },
      { path: 'whatsapp', redirect: '/whatsapp/kirim' },
      { path: 'whatsapp/:tab', component: () => import('@/views/whatsapp/WhatsApp.vue'), meta: { judul: 'WhatsApp', ikon: 'MessageCircle', peran: ['bendahara'] } },
      { path: 'kas-lain', redirect: '/kas-lain/ringkasan' },
      { path: 'kas-lain/publik', redirect: '/informasi/kas' },
      { path: 'kas-lain/:tab', component: () => import('@/views/kaslain/KasLain.vue'), meta: { judul: 'Kas Lain & Iuran', ikon: 'Vault', peran: ['bendahara', 'kepala_sekolah', 'bendahara_kas'] } },
      { path: 'keuangan/kas-sekolah', redirect: '/kas-lain/catatan' },
      { path: 'keuangan/:tab?', redirect: '/laporan/realisasi' }, // Dasbor Bulanan lama
      { path: 'notifikasi', component: () => import('@/views/Notifikasi.vue'), meta: { judul: 'Notifikasi', ikon: 'Bell' } },
    ],
  },
  { path: '/:pathMatch(.*)*', redirect: '/dasbor' },
]

const router = createRouter({ history: createWebHashHistory(), routes, scrollBehavior: () => ({ top: 0 }) })

router.beforeEach(async (ke) => {
  if (ke.meta.terbuka) return true
  const auth = useAuth()
  if (!auth.siap) await auth.mulai()
  if (ke.meta.publik) return auth.pengguna ? '/dasbor' : true
  if (!auth.pengguna) return { path: '/masuk', query: { lanjut: ke.fullPath } }
  if (auth.pengguna.wajib_ganti_password && ke.name !== 'buat-password') return '/buat-password'
  // Bendahara Kas (tanpa peran lain) hanya membuka Kas Lain & Iuran, notifikasi, dan akunnya
  if (auth.hanyaKas && !/^\/(kas-lain|informasi\/kas|notifikasi|buat-password)/.test(ke.path)) return '/kas-lain/ringkasan'
  if (auth.hanyaTu && !/^\/(agenda-surat|pegawai|barang\/persediaan|notifikasi|buat-password)/.test(ke.path)) return '/agenda-surat/daftar'
  if (ke.meta.peran && !auth.punyaPeran(...ke.meta.peran)) return '/dasbor'
  const tahun = useTahun()
  if (!tahun.siap) await tahun.muat()
  return true
})

router.afterEach((ke) => { document.title = `${ke.meta.judul || 'SIBOS'} · SIBOS` })

export default router
