// Pusat Cetak: satu pintu untuk RKAS, laporan format ARKAS & SIMAKDA, laporan sekolah, dan grafik.
// dok: { kunci, judul, ikon, orientasi, opsi (pilihan tambahan), periode ('bulan'|'tahun'|[kunci…] = hanya itu), paket (ikut "Satu paket" bawaan), excel }
import { NAMA_BULAN, dariIso, keIso } from '@/utils/format'

export const TAB_CETAK = [
  { kunci: 'rkas', judul: 'RKAS', ikon: 'ClipboardList' },
  { kunci: 'arkas', judul: 'ARKAS', ikon: 'BookOpenText' },
  { kunci: 'simakda', judul: 'SIMAKDA', ikon: 'Building2' },
  { kunci: 'sekolah', judul: 'Laporan Sekolah', ikon: 'School' },
  { kunci: 'grafik', judul: 'Grafik', ikon: 'ChartColumn' },
]

export const DOK_CETAK = {
  // Penganggaran: susunan cetakan Kertas Kerja & Lembar Kertas Kerja ARKAS, ditambah dua bentuk SIBOS (rekap & kolom). kategori: bisa disaring per kategori belanja
  rkas: [
    { kunci: 'tahap', judul: 'Kertas Kerja per Tahap', ikon: 'Layers', orientasi: 'landscape', periode: ['tahun', 'tahap1', 'tahap2'], paket: true, excel: true, kategori: true },
    { kunci: 'triwulan', judul: 'Kertas Kerja per Triwulan', ikon: 'LayoutGrid', orientasi: 'landscape', periode: 'tahun', excel: true, kategori: true },
    { kunci: 'bulan', judul: 'Rincian Kertas Kerja per Bulan', ikon: 'CalendarDays', orientasi: 'landscape', periode: 'bulan', excel: true, kategori: true },
    { kunci: 'kk', judul: 'Kertas Kerja RKAS (Semua Sumber Dana)', ikon: 'ListTree', orientasi: 'landscape', periode: 'tahun', excel: true, kategori: true },
    { kunci: 'lembar-tahap', judul: 'Lembar Kertas Kerja per Tahap', ikon: 'Building2', periode: 'tahun', paket: true, excel: true },
    { kunci: 'lembar-triwulan', judul: 'Lembar Kertas Kerja per Triwulan', ikon: 'Building2', periode: 'tahun', paket: true, excel: true },
    { kunci: 'lembar-bulan', judul: 'Lembar Kertas Kerja per Bulan', ikon: 'Building2', orientasi: 'landscape', periode: 'tahun', excel: true },
    { kunci: 'program', judul: 'Lembar Kertas Kerja 2.2 (Program & Kegiatan)', ikon: 'FolderTree', orientasi: 'landscape', periode: 'tahun', paket: true, excel: true },
    { kunci: 'rekening', judul: 'Lembar Kertas Kerja 2.2.1 (Rincian Belanja)', ikon: 'NotebookTabs', periode: 'tahun', paket: true, excel: true },
    { kunci: 'rekap', judul: 'Rekapitulasi 12 Bulan', ikon: 'Table2', orientasi: 'landscape', periode: 'tahun', excel: true },
    { kunci: 'kolom', judul: 'Uraian per Bulan', ikon: 'Columns3', orientasi: 'landscape', periode: ['tahap1', 'tahap2', 'tw1', 'tw2', 'tw3', 'tw4'], excel: true, kategori: true },
  ],
  arkas: [
    { kunci: 'bku', judul: 'Buku Kas Umum', ikon: 'BookOpenText', orientasi: 'landscape', paket: true, excel: true },
    { kunci: 'bank', judul: 'Buku Kas Pembantu Bank', ikon: 'Landmark', orientasi: 'landscape', paket: true, excel: true },
    { kunci: 'tunai', judul: 'Buku Kas Pembantu Tunai', ikon: 'Banknote', orientasi: 'landscape', paket: true, excel: true },
    { kunci: 'pajak', judul: 'Buku Pembantu Pajak', ikon: 'ReceiptText', orientasi: 'landscape', paket: true, excel: true },
    { kunci: 'objek', judul: 'Buku Pembantu Rincian Objek Belanja', ikon: 'NotebookTabs', orientasi: 'portrait', paket: true, excel: true, opsi: 'rekening' },
    { kunci: 'bhp', judul: 'Realisasi Barang Habis Pakai', ikon: 'PackageSearch', orientasi: 'landscape', paket: true, excel: true },
    { kunci: 'bhm', judul: 'Realisasi Barang Modal / Aset', ikon: 'Boxes', orientasi: 'landscape', paket: true, excel: true },
    { kunci: 'k7', judul: 'Rekapitulasi Penggunaan Dana (K7)', ikon: 'Grid3x3', orientasi: 'landscape', paket: true, excel: true },
    { kunci: 'realisasi', judul: 'Realisasi Penerimaan dan Belanja', ikon: 'FileBarChart', orientasi: 'portrait', paket: true, excel: true },
    { kunci: 'sptjm', judul: 'SPTJM', ikon: 'Stamp', orientasi: 'portrait', paket: true, opsi: 'nomor' },
  ],
  simakda: [
    { kunci: 'bku', judul: 'Buku Kas Umum', ikon: 'BookOpenText', paket: true, excel: true },
    { kunci: 'tunai', judul: 'Buku Pembantu Tunai', ikon: 'Banknote', paket: true, excel: true },
    { kunci: 'bank', judul: 'Buku Simpanan Bank', ikon: 'Landmark', paket: true, excel: true },
    { kunci: 'pajak', judul: 'Buku Pembantu Pajak', ikon: 'ReceiptText', paket: true, excel: true },
    { kunci: 'spj', judul: 'LPJ Bendahara (SPJ Belanja BOS)', ikon: 'FileCheck', orientasi: 'landscape', paket: true, excel: true },
    { kunci: 'objek', judul: 'Buku Subrincian Objek', ikon: 'BookCopy', paket: true, excel: true, opsi: 'akun' },
    { kunci: 'lrpb', judul: 'Realisasi Penerimaan & Belanja', ikon: 'ChartColumn', paket: true },
    { kunci: 'sptjm', judul: 'SPTJM', ikon: 'Stamp', paket: true, opsi: 'nomor' },
    { kunci: 'bmd', judul: 'Rekap Pembelian BMD', ikon: 'Boxes', paket: true, excel: true },
    { kunci: 'sts', judul: 'Surat Tanda Setoran (STS)', ikon: 'HandCoins', opsi: 'sts' },
  ],
  sekolah: [
    { kunci: 'realisasi', judul: 'Realisasi Anggaran', ikon: 'ChartPie', orientasi: 'landscape', excel: true, opsi: 'susunan' },
    { kunci: 'penggunaan', judul: 'Penggunaan Dana Setahun', ikon: 'ChartColumn', periode: 'tahun', excel: true },
    { kunci: 'sisa', judul: 'Sisa Dana Setahun', ikon: 'PiggyBank', periode: 'tahun', excel: true },
    { kunci: 'pengadaan', judul: 'Hasil Pengadaan Barang/Jasa', ikon: 'PackageCheck', orientasi: 'landscape', periode: 'tahun', excel: true },
    { kunci: 'siplah', judul: 'Rekap Belanja SIPLah', ikon: 'ShoppingBag', orientasi: 'landscape', paket: true, excel: true, opsi: 'siplah' },
    { kunci: 'non-siplah', judul: 'Daftar Belanja Non-SIPLah', ikon: 'Store', orientasi: 'landscape', paket: true, excel: true },
    { kunci: 'kategori', judul: 'Rekap per Kategori Belanja', ikon: 'Layers', orientasi: 'landscape', paket: true, excel: true },
    { kunci: 'matriks', judul: 'Matriks SNP × Komponen', ikon: 'Sheet', orientasi: 'landscape', excel: true, opsi: 'isi' },
    { kunci: 'penutupan', judul: 'Penutupan Kas Bulanan', ikon: 'CalendarCheck', orientasi: 'landscape', periode: 'bulan', paket: true, excel: true },
  ],
  // Grafik + tabel angkanya (utils/grafikCetak.js); semuanya tegak
  grafik: [
    { kunci: 'bulanan', judul: 'Rencana & Realisasi per Bulan', ikon: 'ChartColumn', periode: 'tahun', paket: true, excel: true },
    { kunci: 'snp', judul: 'Anggaran & Realisasi per SNP', ikon: 'Layers', paket: true, excel: true },
    { kunci: 'komponen', judul: 'Anggaran & Realisasi per Komponen', ikon: 'Grid3x3', paket: true, excel: true },
    { kunci: 'jenis', judul: 'Jenis Belanja', ikon: 'ChartPie', paket: true, excel: true },
    { kunci: 'juknis', judul: 'Batas Penggunaan Dana (Juknis)', ikon: 'Scale', paket: true, excel: true },
    { kunci: 'arus', judul: 'Arus Uang & Saldo Kas', ikon: 'TrendingUp', periode: 'tahun', paket: true, excel: true },
    { kunci: 'pajak', judul: 'Pajak Dipungut & Disetor', ikon: 'ReceiptText', periode: 'tahun', paket: true, excel: true },
    { kunci: 'tahun', judul: 'Perbandingan Antar Tahun', ikon: 'GitCompareArrows', periode: 'tahun', excel: true },
  ],
}
/** Format yang bisa memakai rentang tanggal bebas (yang lain dihitung per bulan) */
export const BISA_RENTANG = ['arkas', 'simakda']
/** Apakah periode k bisa dipakai dokumen d */
export const cocokPeriode = (format, d, k) => (k !== 'rentang' || BISA_RENTANG.includes(format)) && (!d.periode || (d.periode === 'bulan' ? /^b\d/.test(k) : [d.periode].flat().includes(k)))

const pad = (n) => String(n).padStart(2, '0')
/** Pilihan periode (kunci dipakai di alamat halaman): b1–b12, tw1–tw4, tahap1, tahap2, tahun, rentang */
export const PILIHAN_PERIODE = [
  { grup: 'Bulan', isi: NAMA_BULAN.map((n, i) => ({ kunci: `b${i + 1}`, judul: n })) },
  { grup: 'Triwulan', isi: ['I', 'II', 'III', 'IV'].map((r, i) => ({ kunci: `tw${i + 1}`, judul: `Triwulan ${r}` })) },
  { grup: 'Gabungan', isi: [{ kunci: 'tahap1', judul: 'Tahap I / Semester I' }, { kunci: 'tahap2', judul: 'Tahap II / Semester II' }, { kunci: 'tahun', judul: 'Setahun' }, { kunci: 'rentang', judul: 'Rentang tanggal' }] },
]

/**
 * Periode terpilih → { kunci, tahun, dari, sampai (ISO), bulanDari, bulanSampai (0–11), bulanan, judul, kecil, besar, berkas }
 * kecil "Mei Tahun 2026" · besar "BULAN : MEI TAHUN : 2026" (kepala laporan ARKAS) · label "Bulan Mei 2026"
 */
export function periodeCetak(kunci, tahun, { dari = '', sampai = '' } = {}) {
  const buat = (a, z, x) => ({ kunci, tahun: Number(tahun), dari: `${tahun}-${pad(a + 1)}-01`, sampai: keIso(new Date(Number(tahun), z + 1, 0)), bulanDari: a, bulanSampai: z, bulanan: false, ...x })
  const b = /^b(\d{1,2})$/.exec(kunci || '')
  if (b && Number(b[1]) >= 1 && Number(b[1]) <= 12) {
    const m = Number(b[1]) - 1, n = NAMA_BULAN[m]
    return buat(m, m, { bulanan: true, label: `Bulan ${n} ${tahun}`, kecil: `${n} Tahun ${tahun}`, besar: `BULAN : ${n.toUpperCase()} TAHUN : ${tahun}`, berkas: `${n} ${tahun}` })
  }
  const w = /^tw([1-4])$/.exec(kunci || '')
  if (w) {
    const n = Number(w[1]) - 1, r = ['I', 'II', 'III', 'IV'][n], a = n * 3
    return buat(a, a + 2, { label: `Triwulan ${r} (${NAMA_BULAN[a]}–${NAMA_BULAN[a + 2]}) ${tahun}`, kecil: `Triwulan ${r} Tahun ${tahun}`, besar: `TRIWULAN ${r} TAHUN : ${tahun}`, berkas: `Triwulan ${r} ${tahun}` })
  }
  if (kunci === 'tahap1' || kunci === 'tahap2') {
    const dua = kunci === 'tahap2', t = dua ? 'II' : 'I', r = dua ? 'Juli–Desember' : 'Januari–Juni'
    return buat(dua ? 6 : 0, dua ? 11 : 5, { label: `Tahap ${t} (${r}) ${tahun}`, kecil: `Tahap ${t} Tahun ${tahun}`, besar: `TAHAP ${t} TAHUN : ${tahun}`, berkas: `Tahap ${t} ${tahun}` })
  }
  if (kunci === 'rentang' && dari && sampai) {
    const [a, z] = dari <= sampai ? [dari, sampai] : [sampai, dari], f = (s) => { const d = dariIso(s); return `${pad(d.getDate())} ${NAMA_BULAN[d.getMonth()]} ${d.getFullYear()}` }
    return { ...buat(dariIso(a).getMonth(), dariIso(z).getMonth(), {}), dari: a, sampai: z, label: `${f(a)} s.d. ${f(z)}`, kecil: `${f(a)} s.d. ${f(z)}`, besar: `PERIODE : ${f(a)} S.D. ${f(z)}`.toUpperCase(), berkas: `${a} sd ${z}` }
  }
  return { ...buat(0, 11, { label: `Tahun Anggaran ${tahun}`, kecil: `Tahun ${tahun}`, besar: `TAHUN : ${tahun}`, berkas: `Tahun ${tahun}` }), kunci: 'tahun' }
}
/** Kunci periode di tab Laporan (config/laporan.js → PERIODE_BUKU, b0 = Januari) → kunci Pusat Cetak (b1 = Januari) */
export const periodeDariBuku = (k) => String(k).replace(/^b(\d+)$/, (_, n) => `b${Number(n) + 1}`)
/** Alamat Pusat Cetak untuk tombol cetak di halaman lain (popup pratinjaunya langsung terbuka). periode: 'b5' | bulan 0–11 | 'tahun' … */
export const keCetak = (format, dok, periode, lain = {}) => ({ path: `/cetak/${format}`, query: { dok, ...(periode === '' || periode == null ? {} : { periode: typeof periode === 'number' ? `b${periode + 1}` : periode }), lihat: 1, ...lain } })
