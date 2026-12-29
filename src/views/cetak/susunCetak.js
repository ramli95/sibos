// Menyusun satu dokumen Pusat Cetak dari data yang sudah dimuat: komponen cetak + isinya, nama berkas, kaki halaman, dan Excel.
import { DOK_CETAK } from '@/config/pusatCetak'
import { bukuArkas, objekArkas, barangArkas, k7Arkas, realisasiArkas, sptjmArkas, PROGRAM_K7 } from '@/utils/laporanArkas'
import { kejadianPajak } from '@/utils/bku'
import { AKUN_SIMAKDA, bkuSimakda, bukuPembantu, bukuPajakSimakda, spjBelanjaSimakda, bukuObjekSimakda, lrpbSimakda, sptjmSimakda, bmdSimakda, tanggalDmy } from '@/utils/simakda'
import { laporanRealisasi, laporanPenggunaan, laporanSisa, laporanPengadaan, laporanSiplah, laporanNonSiplah, laporanKategori, laporanMatriks, laporanPenutupan } from '@/utils/laporanSekolah'
import { susunGrafik } from '@/utils/grafikCetak'
import { excelRkas, excelKertasKerja, excelRekap, excelLembar } from '@/utils/excelRkas'
import DokArkas from '@/components/cetak/DokArkas.vue'
import DokPajakArkas from '@/components/cetak/DokPajakArkas.vue'
import DokSimakda from '@/components/cetak/DokSimakda.vue'
import DokSts from '@/components/cetak/DokSts.vue'
import DokBuku from '@/components/cetak/DokBuku.vue'
import DokGrafik from '@/components/cetak/DokGrafik.vue'
import DokRkas from '@/components/cetak/DokRkas.vue'
import DokLembarKerja from '@/components/cetak/DokLembarKerja.vue'

const K = (judul, nilai, uang = false, lebar) => ({ judul, nilai, jenis: uang ? 'uang' : 'teks', lebar: lebar || (uang ? 17 : 14) })
const tgl = (s) => (s ? String(s).split('-').reverse().join('-') : '')

/* ---------- RKAS ---------- */
const KAKI_RKAS = { kk: 'Kertas Kerja', tahap: 'Kertas Kerja perTahap', triwulan: 'Kertas Kerja perTriwulan', bulan: 'Kertas Kerja perBulan', program: 'Kertas Kerja' }
function susunRkas(kunci, x, per, opsi) {
  if (!x.rkas) return null
  const { uraian, versi } = x.rkas, k = { uraian, nama: x.nama, versi, tahun: x.tahun }, kategori = opsi.kategori || 'semua'
  const umum = { ...k, profil: x.profil, tanggal: x.tanggal, ks: x.pejabat('kepala_sekolah', x.tanggal) }, kaki = KAKI_RKAS[kunci], lembar = /^lembar-(\w+)$/.exec(kunci)?.[1]
  if (lembar || kunci === 'program' || kunci === 'rekening') {
    const jenis = lembar ? 'unit' : kunci
    return { komponen: DokLembarKerja, kaki, kosong: !uraian.length, excel: excelLembar(k, jenis, lembar), props: { ...umum, jenis, periode: lembar || 'triwulan' } }
  }
  const tahap = kunci === 'tahap' ? { tahap1: 1, tahap2: 2 }[per.kunci] || 0 : 0, bulan = per.bulanDari + 1, jumlahBulan = per.bulanSampai - per.bulanDari + 1
  const excel = { kk: () => excelKertasKerja(k, { kategori }), rekap: () => excelRekap(k), tahap: () => excelRkas(k, { tahap, kategori }), triwulan: () => excelRkas(k, { format: 'triwulan', kategori }), bulan: () => excelRkas(k, { bulan, kategori }),
    kolom: () => excelRkas(k, { kategori, kolomBulan: Array.from({ length: jumlahBulan }, (_, i) => per.bulanDari + i) }) }[kunci]()
  return { komponen: DokRkas, kaki, excel, kosong: !excel.baris.length, props: { ...umum, mode: kunci, kategori, tahap, bulan, bulanDari: bulan, jumlahBulan, komite: x.pejabat('ketua_komite', x.tanggal), bendahara: x.pejabat('bendahara_bosp', x.tanggal) } }
}

/* ---------- ARKAS ---------- */
const KAKI = { bku: 'BKU', bank: 'BKU Pembantu Bank', tunai: 'BKU Pembantu Tunai', pajak: 'BKU Pembantu Pajak', objek: 'Buku Pembantu Rincian Objek', bhp: 'BHP', bhm: 'BHM', k7: 'Rekapitulasi Penggunaan Dana BOSP', realisasi: 'Laporan Realisasi Penerimaan dan Belanja Dana BOSP Reguler' }
const kolomBuku = [K('Tanggal', (r) => tgl(r.tanggal)), K('Kode Kegiatan', (r) => r.kegiatan), K('Kode Rekening', (r) => r.rekening, false, 20), K('No. Bukti', (r) => r.bukti), K('Uraian', (r) => r.uraian + (r.siplah ? ' (Transaksi SIPLah)' : ''), false, 60),
  K('Penerimaan', (r) => r.masuk, true), K('Pengeluaran', (r) => r.keluar, true), K('Saldo', (r) => r.saldo, true)]
function susunArkas(kunci, x, per, opsi) {
  const { data, profil, pejabat, tanggal, sumberDana, nama } = x
  const umum = { profil, tanggal, sumberDana, ks: pejabat('kepala_sekolah', tanggal), bendahara: pejabat('bendahara_bosp', tanggal) }
  if (kunci === 'pajak') {
    const d = kejadianPajak(data.kewajiban, per)
    return { komponen: DokPajakArkas, props: { ...umum, data: d, judulPeriode: per.besar, sampai: tanggal, namaKegiatan: data.namaKegiatan },
      kosong: !d.kejadian.length, excel: { kolom: [K('Tanggal', (r) => tgl(r.tanggal)), K('Kode', (r) => r.p.kode_kegiatan || ''), K('Uraian', (r) => `${r.arah === 'terima' ? 'Terima' : 'Setor'} ${r.jenis} ${data.namaKegiatan(r.p.kode_kegiatan) || r.p.uraian}`, false, 60), K('Jenis Pajak', (r) => r.jenis), K('Penerimaan', (r) => (r.arah === 'terima' ? r.nilai : 0), true), K('Pengeluaran', (r) => (r.arah === 'setor' ? r.nilai : 0), true)], baris: d.kejadian } }
  }
  const { dari, sampai } = per
  const d = ['bku', 'bank', 'tunai'].includes(kunci) ? bukuArkas(data, dari, sampai, kunci) : kunci === 'objek' ? objekArkas(data, dari, sampai, opsi.rekening) : kunci === 'k7' ? k7Arkas(data, dari, sampai)
    : kunci === 'realisasi' ? realisasiArkas(data, dari, sampai) : kunci === 'sptjm' ? sptjmArkas(data, dari, sampai) : barangArkas(data, dari, sampai, kunci)
  const excel = {
    objek: () => ({ kolom: [K('Tanggal', (r) => tgl(r.tanggal)), K('No BKU', (r) => r.bukti), K('Uraian', (r) => r.uraian, false, 55), K('Realisasi', (r) => r.jumlah, true), K('Jumlah', (r) => r.berjalan, true), K('Sisa Anggaran', (r) => r.sisa, true)], baris: d.baris }),
    k7: () => ({ kolom: [K('Standar Nasional Pendidikan', (r) => r.nama, false, 34), ...PROGRAM_K7.map((p, i) => K(`${i + 1}. ${p}`.trim(), (r) => r.sel[i], true)), K('Jumlah', (r) => r.jumlah, true)], baris: d.baris }),
    realisasi: () => ({ kolom: [K('Uraian', (r) => r.nama, false, 45), K('Jumlah Anggaran', (r) => r.anggaran, true), K('Realisasi s/d Sebelumnya', (r) => r.lalu, true), K('Realisasi Ini', (r) => r.kini, true), K('Realisasi s/d Ini', (r) => r.sd, true), K('Selisih/Kurang', (r) => r.selisih, true)],
      baris: [{ nama: 'Penerimaan BOSP Reguler', ...d.terima }, ...d.baris, { nama: 'Jumlah Pengeluaran', ...d.total }] }),
    barang: () => ({ kolom: [K('Tanggal', (r) => tgl(r.tanggal)), K('Kode Kegiatan', (r) => r.kegiatan), K('Kode Rekening', (r) => r.rekening, false, 20), K('No. Bukti', (r) => r.bukti), K('Uraian', (r) => r.uraian, false, 50), K('Jumlah Barang', (r) => r.unit), K('Harga Satuan', (r) => r.harga, true), K('Realisasi', (r) => r.jumlah, true)], baris: d.baris }),
    buku: () => ({ kolom: kolomBuku, baris: d.baris }),
  }
  const jenisExcel = { bku: 'buku', bank: 'buku', tunai: 'buku', bhp: 'barang', bhm: 'barang' }[kunci] || kunci
  return { komponen: DokArkas, props: { ...umum, jenis: kunci, d, periode: { ...per, nomor: opsi.nomor }, namaRekening: opsi.rekening ? nama.rekening(opsi.rekening) || '' : '' },
    kosong: Array.isArray(d.baris) && !d.baris.length, excel: excel[jenisExcel]?.() }
}

/* ---------- SIMAKDA ---------- */
function excelSimakda(kunci, x) {
  const nota = (g, kepala) => [kepala, ...g.baris.map((l) => ({ uraian: l.label, masuk: l.masuk, keluar: l.keluar, saldo: l.saldo }))]
  const uang = [K('Penerimaan', (r) => r.masuk || '', true), K('Pengeluaran', (r) => r.keluar || '', true)]
  if (kunci === 'bku') return { baris: [{ uraian: 'Saldo Bulan Lalu', saldo: x.awal }, ...x.isi.flatMap((g) => nota(g, { nomor: g.nomor, tanggal: tanggalDmy(g.tanggal), bnu: g.bnu, uraian: g.judul }))],
    kolom: [K('Nomor', (r) => r.nomor ?? '', false, 8), K('Tanggal', (r) => r.tanggal || ''), K('No Bukti', (r) => r.bnu || ''), K('Uraian', (r) => r.uraian, false, 60), ...uang, K('Saldo', (r) => r.saldo ?? '', true)] }
  if (kunci === 'tunai' || kunci === 'bank') return { baris: [{ uraian: 'Saldo Lalu', saldo: x.awal }, ...x.isi.map((r) => ({ ...r, tanggal: tanggalDmy(r.tanggal) }))],
    kolom: [K('Tanggal', (r) => r.tanggal || ''), K('No. Bukti', (r) => r.bnu || ''), K('Uraian', (r) => r.uraian, false, 60), ...uang, K('Saldo', (r) => r.saldo, true)] }
  if (kunci === 'pajak') return { baris: [{ uraian: 'Saldo Pemotongan Bulan Lalu', saldo: x.awal }, ...x.isi.flatMap((e) => nota(e, { tanggal: tanggalDmy(e.tanggal), bnu: e.bnu, uraian: e.judul }))],
    kolom: [K('Tanggal', (r) => r.tanggal || ''), K('No. Bukti', (r) => r.bnu || ''), K('Uraian', (r) => r.uraian, false, 60), ...uang, K('Saldo', (r) => r.saldo ?? '', true)] }
  if (kunci === 'spj') {
    const n = (k, f) => (k.kepala ? '' : k[f])
    return { baris: [...x.baris, { kode: '', nama: 'Jumlah', ...x.total }, ...x.kas.map((k) => ({ kode: '', nama: k.judul, lalu: n(k, 'lalu'), kini: n(k, 'kini'), sd: n(k, 'sd'), anggaran: '', sisa: '' }))],
      kolom: [K('Kode Rekening', (r) => r.kode, false, 34), K('Uraian', (r) => r.nama, false, 50), K('Jumlah Anggaran', (r) => r.anggaran, true), K('s.d Bulan lalu', (r) => r.lalu, true), K('Bulan ini', (r) => r.kini, true), K('s.d Bulan ini', (r) => r.sd, true), K('Sisa Pagu Anggaran', (r) => r.sisa, true)] }
  }
  if (kunci === 'objek') return { judul: `Buku Subrincian Objek ${x.akun.kode}`, baris: [{ uraian: 'Saldo Lalu', sisa: x.awal }, ...x.isi.map((r) => ({ ...r, tanggal: tanggalDmy(r.tanggal) }))],
    kolom: [K('Tanggal', (r) => r.tanggal || ''), K('No. Bukti', (r) => r.bnu || ''), K('Uraian', (r) => r.uraian, false, 60), K('Realisasi', (r) => r.realisasi ?? '', true), K('Sisa Anggaran', (r) => r.sisa, true)] }
  if (kunci === 'bmd') { let n = 0; return { baris: x.isi.flatMap((g) => [{ nama: g.akun.nama, jumlah: g.total }, ...g.item.map((i) => ({ ...i, no: ++n }))]),
    kolom: [K('No.', (r) => r.no ?? '', false, 6), K('Nama Barang Milik Daerah', (r) => r.nama, false, 55), K('Jumlah Unit', (r) => r.volume ?? ''), K('Harga Satuan', (r) => r.harga ?? '', true), K('Jumlah', (r) => r.jumlah, true)] } }
  return null
}
function susunSimakda(kunci, x, per, opsi) {
  const { data, profil, pejabat, tanggal, tahun } = x, { dari, sampai } = per
  if (kunci === 'sts') return { komponen: DokSts, props: { profil, sts: opsi.sts, kepsek: pejabat('kepala_sekolah', opsi.sts.tanggal), bendahara: pejabat('bendahara_bosp', opsi.sts.tanggal) } }
  const s = { ...data, kodePajak: x.kodePajak }
  const d = { bku: () => bkuSimakda(s, dari, sampai), tunai: () => bukuPembantu(s, dari, sampai, 'tunai'), bank: () => bukuPembantu(s, dari, sampai, 'bank'), pajak: () => bukuPajakSimakda(s, dari, sampai),
    spj: () => spjBelanjaSimakda(s, dari, sampai, { kodeKegiatan: profil.kode_kegiatan_dpa || '1.01.02.2.02.0042' }), objek: () => bukuObjekSimakda(s, dari, sampai, opsi.akun || AKUN_SIMAKDA[0].kode),
    lrpb: () => lrpbSimakda(s, dari, sampai), sptjm: () => sptjmSimakda(s, dari, sampai), bmd: () => bmdSimakda(data.belanja, dari, sampai) }[kunci]()
  const e = excelSimakda(kunci, d)
  return { komponen: DokSimakda, props: { jenis: kunci, d, profil, dari, sampai, tahun, tanggal, nomor: opsi.nomor, kepsek: pejabat('kepala_sekolah', tanggal), bendahara: pejabat('bendahara_bosp', tanggal) }, kosong: Array.isArray(d.isi) && !d.isi.length, excel: e }
}

/* ---------- Laporan sekolah ---------- */
const TTD = { kiri: ['kepala_sekolah', 'Mengetahui, Kepala Sekolah'], kanan: ['bendahara_bosp', 'Bendahara BOSP'] }
export function konteksSekolah(x, per) {
  return { ...x.data, uraian: x.data.uraian || [], nama: x.nama, versi: x.versi, tahun: x.tahun, dari: per.bulanDari, sampai: per.bulanSampai, label: per.label }
}
function susunSekolah(kunci, x, per, opsi) {
  const c = konteksSekolah(x, per)
  const l = { realisasi: () => laporanRealisasi(c, opsi.susunan || 'snp'), penggunaan: () => laporanPenggunaan(c), sisa: () => laporanSisa(c), pengadaan: () => laporanPengadaan(c), siplah: () => laporanSiplah(c, { mitra: opsi.mitra, hanyaLunas: opsi.hanyaLunas }),
    'non-siplah': () => laporanNonSiplah(c), kategori: () => laporanKategori(c), matriks: () => laporanMatriks(c, opsi.isi || 'anggaran'), penutupan: () => laporanPenutupan({ ...c, ...x.tutup(per.bulanSampai) }) }[kunci]()
  const { excel, orientasi, judul, total: _t, ...isi } = l
  const pj = ([jab, label]) => ({ label, pejabat: x.pejabat(jab, x.tanggal) })
  return { komponen: DokBuku, judul, orientasi, props: { ...isi, judul, profil: x.profil, tanggal: x.tanggal, ttd: { kiri: pj(TTD.kiri), kanan: pj(TTD.kanan) } }, kosong: !l.baris.length, excel: { ...excel, baris: l.baris } }
}

/* ---------- Grafik ---------- */
function susunCetakGrafik(kunci, x, per) {
  const g = susunGrafik(kunci, { ...konteksSekolah(x, per), bulanKini: x.bulanKini, antarTahun: x.antarTahun, ditutup: (m) => x.tutup(m).isian?.status === 'ditutup' })
  if (!g) return null
  const { excel, kosong, judul, subjudul, gambar, kolom, baris, ringkasan, rapat } = g
  const pj = ([jab, label]) => ({ label, pejabat: x.pejabat(jab, x.tanggal) })
  return { komponen: DokGrafik, judul, kosong, excel, props: { profil: x.profil, judul, subjudul, gambar, kolom, baris, ringkasan, rapat: !!rapat, tanggal: x.tanggal, ttd: { kiri: pj(TTD.kiri), kanan: pj(TTD.kanan) } } }
}

/**
 * x: { data:{ belanja, kewajiban, setoran, baris, kas, bku, uraian, namaKegiatan }, profil, pejabat(jabatan, tanggal), tanggal, sumberDana, nama, versi, tahun, kodePajak, tutup(bulan), bulanKini, antarTahun, rkas: { uraian, versi } }
 * → { id, judul, namaBerkas, orientasi, komponen, props, kaki, kosong, excel } | null
 */
export function susunDokumen(format, kunci, x, per, opsi = {}) {
  const def = DOK_CETAK[format]?.find((d) => d.kunci === kunci)
  if (!def || !x.profil) return null
  const h = { rkas: susunRkas, arkas: susunArkas, simakda: susunSimakda, sekolah: susunSekolah, grafik: susunCetakGrafik }[format](kunci, x, per, opsi)
  if (!h) return null
  const label = { arkas: 'ARKAS', simakda: 'SIMAKDA' }[format], judul = h.judul || def.judul, npsn = `NPSN : ${x.profil.npsn}, Nama Sekolah : ${String(x.profil.nama_arkas || '').toUpperCase()}`
  const namaBerkas = format === 'rkas' ? h.excel.namaBerkas.replace(/[\\/:*?"<>|×]/g, '-') : `${judul}${label ? ` ${label}` : ''} ${kunci === 'sts' ? opsi.sts.nomor || opsi.sts.tanggal : h.judul && /\d{4}/.test(h.judul) ? '' : per.berkas}`.replace(/[\\/:*?"<>|×]/g, '-').replace(/\s+/g, ' ').trim()
  return {
    id: `${format}-${kunci}`, judul, namaBerkas, orientasi: h.orientasi || def.orientasi || 'portrait', komponen: h.komponen, props: h.props, kosong: !!h.kosong,
    kaki: h.kaki ? `${h.kaki} - ${npsn}` : format === 'arkas' && KAKI[kunci] ? `${KAKI[kunci]} ${per.berkas} - ${npsn}` : '',
    excel: format === 'rkas' ? h.excel : h.excel ? { judul: h.excel.judul && ['sekolah', 'grafik'].includes(format) ? h.excel.judul : `${h.excel.judul || judul} — ${per.label}`, namaBerkas: h.excel.namaBerkas || namaBerkas, kolom: h.excel.kolom, baris: h.excel.baris } : null,
  }
}
