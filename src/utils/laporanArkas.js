// Laporan format ARKAS untuk periode bebas [dari, sampai] (ISO yyyy-mm-dd): Buku Kas Umum, Buku Kas Pembantu Bank & Tunai,
// Rincian Objek Belanja, Barang Habis Pakai/Modal, Rekapitulasi Penggunaan Dana (K7), Laporan Realisasi, dan SPTJM.
// Susunannya mengikuti cetakan ARKAS 4; angkanya dari data SIBOS (belanja lunas, pajak, baris kas), satu sumber untuk semua laporan.
// Modul murni. (Buku Pembantu Pajak: kejadianPajak di utils/bku.js.)
import { NAMA_BULAN, dariIso } from './format'
import { biayaAdmin, biayaKirim, itemRealisasi, nomorBnu } from './belanja'
import { kejadianPajak } from './bku'

const jml = (arr, f) => arr.reduce((s, x) => s + (Number(f(x)) || 0), 0)
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const titik = (kode) => (kode && kode !== '-' ? `${kode}.` : '')
/** "BNU 125" → "BNU125" (penulisan ARKAS) */
export const buktiArkas = (v) => String(v || '').replace(/\bBNU\s+(?=\d)/gi, 'BNU').trim()

/** Nama dana di kepala laporan: ARKAS menyebut "Perubahan Revisi Ke N" setelah RKAS Perubahan disahkan */
export function sumberDanaArkas(daftarVersi = []) {
  const v = daftarVersi.filter((x) => !x.draf), n = v.filter((x) => x.jenis === 'perubahan').length
  if (n) return `BOSP Reguler Perubahan Revisi Ke ${n}`
  return v.some((x) => x.berlaku && x.jenis === 'pergeseran') ? 'BOSP Reguler Pergeseran' : 'BOSP Reguler'
}

/**
 * Rincian belanja lunas seperti di ARKAS: satu baris per uraian RKAS, biaya admin bank baris tersendiri dengan nomor bukti yang sama.
 * [{ id, id_belanja, tanggal, bukti, kegiatan, rekening, uraian, unit, harga, jumlah, tunai }]
 */
export function belanjaArkas(belanja = []) {
  const out = []
  belanja.forEach((b) => {
    if (b.status !== 'lunas' || !b.tgl_lunas) return
    const bnu = b.bnu || {}, utama = Object.values(bnu).find(Boolean) || '', awal = (b.item || [])[0] || {}
    const baris = (i, n) => out.push({
      id: `${b.id}|${n}`, id_belanja: b.id, tanggal: b.tgl_lunas, bukti: buktiArkas(bnu[`${i.kode_kegiatan} ${i.kode_rekening}`] || utama), kegiatan: titik(i.kode_kegiatan), rekening: i.kode_rekening === '-' ? '' : i.kode_rekening || '',
      uraian: i.uraian_rkas || i.nama || b.nama_pekerjaan, unit: Number(i.volume) || 0, harga: Number(i.harga) || 0, jumlah: Number(i.jumlah) || 0, tunai: b.cara_bayar === 'tunai', urut: out.length,
    })
    const item = itemRealisasi(b)
    item.forEach(baris)
    const admin = biayaAdmin(b), kirim = biayaKirim(b)
    if (admin && !b.biaya_admin?.uraian) baris({ kode_kegiatan: awal.kode_kegiatan, kode_rekening: awal.kode_rekening, uraian_rkas: 'Biaya Admin Transfer Bank', volume: 1, harga: admin, jumlah: admin }, 'admin')
    if (kirim) baris({ kode_kegiatan: awal.kode_kegiatan, kode_rekening: awal.kode_rekening, uraian_rkas: 'Biaya Pengiriman', volume: 1, harga: kirim, jumlah: kirim }, 'kirim')
  })
  return out.sort((a, b) => a.tanggal.localeCompare(b.tanggal) || nomorBnu(a.bukti) - nomorBnu(b.bukti) || a.urut - b.urut)
}

const NAMA_KAS = { bunga: 'Bunga Bank', pajak_bunga: 'Pajak Bunga' }
const URUT_KAS = { terima_dana: 0, pengembalian: 1, tarik_tunai: 2, setor_tunai: 3, biaya_bank: 8, lainnya_keluar: 8, bunga: 9, pajak_bunga: 9.5 }

/**
 * Semua baris BKU ARKAS setahun, urut tanggal → nomor bukti; pajak (Terima lalu Setor) mendahului belanjanya.
 * data: { belanja, kewajiban, baris (baris kas SIBOS), namaKegiatan }
 */
function barisArkas({ belanja = [], kewajiban = [], baris = [], namaKegiatan = () => '' }) {
  const out = []
  const rinci = belanjaArkas(belanja), bukti = new Map(), rek = new Map()
  rinci.forEach((r) => { if (!bukti.has(r.id_belanja)) { bukti.set(r.id_belanja, r.bukti); rek.set(r.id_belanja, r) } })
  rinci.forEach((r) => out.push({ ...r, jenis: 'belanja', no: nomorBnu(r.bukti), lapis: 2, masuk: 0, keluar: r.jumlah, bank: r.tunai ? 0 : -r.jumlah, dari_tunai: r.tunai ? -r.jumlah : 0 }))
  kejadianPajak(kewajiban, { dari: '0000', sampai: '9999' }).kejadian.forEach((x, i) => {
    const b = rek.get(x.p.id_belanja), terima = x.arah === 'terima', keg = x.p.kode_kegiatan || (b?.kegiatan || '').replace(/\.$/, '')
    const tarif = x.jenis !== 'PPN' && x.p.tarif ? ` ${String(x.p.tarif).replace('.', ',')}%` : ''
    out.push({
      id: `${x.p.id}|${x.arah}`, jenis: 'pajak', tanggal: x.tanggal, bukti: '', kegiatan: titik(keg), rekening: b?.rekening || '', no: nomorBnu(bukti.get(x.p.id_belanja)), lapis: 1, urut: i,
      uraian: `${terima ? 'Terima' : 'Setor'} ${x.jenis}${tarif} ${namaKegiatan(keg) || x.p.uraian}`, siplah: x.p.siplah || x.p.cara === 'mitra', masuk: terima ? x.nilai : 0, keluar: terima ? 0 : x.nilai, bank: 0, dari_tunai: 0,
    })
  })
  let dana = 0
  baris.filter((r) => r.ref?.tipe === 'kas' && r.jenis !== 'saldo_awal').forEach((r, i) => {
    const n = r.bank + r.tunai
    if (r.jenis === 'terima_dana') dana++
    out.push({
      id: r.id, jenis: r.jenis, tanggal: r.tanggal, bukti: buktiArkas(r.bnu) || (r.jenis === 'terima_dana' ? `BBU${String(dana).padStart(2, '0')}` : ''), kegiatan: titik(r.kode_kegiatan), rekening: r.kode_rekening || '',
      no: r.jenis === 'terima_dana' ? -1 : 1e10, lapis: URUT_KAS[r.jenis] ?? 5, urut: i, uraian: NAMA_KAS[r.jenis] || r.uraian, masuk: Math.max(0, n), keluar: Math.max(0, -n), bank: r.bank, dari_tunai: r.tunai,
    })
  })
  return out.sort((a, b) => a.tanggal.localeCompare(b.tanggal) || a.no - b.no || a.lapis - b.lapis || a.urut - b.urut)
}

const PINDAH = ['tarik_tunai', 'setor_tunai']
const EFEK = { bku: (r) => (PINDAH.includes(r.jenis) ? 0 : r.masuk - r.keluar), bank: (r) => r.bank, tunai: (r) => r.dari_tunai, pajak: (r) => (r.jenis === 'pajak' ? r.masuk - r.keluar : 0) }
const saldoAwalTahun = (baris, k) => jml(baris.filter((r) => r.jenis === 'saldo_awal'), (r) => (k === 'tunai' ? r.tunai : k === 'bank' ? r.bank : 0))
/** Satu bulan penuh? → indeks bulan, selain itu null */
const bulanPenuh = (dari, sampai) => { const a = dariIso(dari); return a && a.getDate() === 1 && iso(new Date(a.getFullYear(), a.getMonth() + 1, 0)) === sampai ? a.getMonth() : null }
/** "April 2026": bulan sebelum tanggal mulai */
export const bulanSebelum = (dari) => { const a = dariIso(dari), d = new Date(a.getFullYear(), a.getMonth() - (a.getDate() === 1 ? 1 : 0), 1); return `${NAMA_BULAN[d.getMonth()]} ${d.getFullYear()}` }

/** Saldo bank, tunai, dan pajak yang belum disetor sampai sebelum `dari` dan sampai akhir `sampai` */
function posisi(data, semua, dari, sampai) {
  const p = (k, uji) => saldoAwalTahun(data.baris || [], k) + jml(semua.filter(uji), EFEK[k])
  const isi = (uji) => { const bank = p('bank', uji), tunai = p('tunai', uji), pajak = p('pajak', uji); return { bank, tunai, pajak, kas: bank + tunai, total: bank + tunai + pajak } }
  return { awal: isi((r) => r.tanggal < dari), akhir: isi((r) => r.tanggal <= sampai) }
}

/** buku: 'bku' | 'bank' | 'tunai' → { baris (termasuk baris saldo), masuk, keluar, awal, akhir } */
export function bukuArkas(data, dari, sampai, buku = 'bku') {
  const semua = barisArkas(data)
  const { awal, akhir } = posisi(data, semua, dari, sampai)
  const lalu = bulanSebelum(dari)
  const kepala = []
  const saldoBaris = (uraian, n) => kepala.push({ id: `awal-${kepala.length}`, tanggal: dari, bukti: '', kegiatan: '', rekening: '', uraian, masuk: n, keluar: 0 })
  if (buku !== 'tunai') saldoBaris(`Saldo Bank Bulan ${lalu}`, awal.bank)
  if (buku !== 'bank') saldoBaris(`Saldo Tunai Bulan ${lalu}`, awal.tunai)
  if (buku === 'bku' && awal.pajak) saldoBaris(`Pajak yang belum disetor s.d. ${lalu}`, awal.pajak)
  const dalam = semua.filter((r) => r.tanggal >= dari && r.tanggal <= sampai && (buku === 'bku' ? !PINDAH.includes(r.jenis) : EFEK[buku](r)))
    .map((r) => (buku === 'bku' ? r : { ...r, masuk: Math.max(0, EFEK[buku](r)), keluar: Math.max(0, -EFEK[buku](r)) }))
  // ARKAS selalu menutup cetakan bulanan dengan baris bunga bank, walaupun nol
  if (buku !== 'tunai' && bulanPenuh(dari, sampai) != null) Object.entries(NAMA_KAS).forEach(([k, uraian]) => { if (!dalam.some((r) => r.jenis === k)) dalam.push({ id: `nol-${k}`, jenis: k, tanggal: sampai, bukti: '', kegiatan: '', rekening: '', uraian, masuk: 0, keluar: 0 }) })
  let saldo = 0
  const baris = [...kepala, ...dalam].map((r) => { saldo += r.masuk - r.keluar; return { ...r, saldo } })
  return { baris, masuk: jml(baris, (r) => r.masuk), keluar: jml(baris, (r) => r.keluar), saldo, awal, akhir }
}

const danaMasuk = (data, dari, sampai) => jml((data.baris || []).filter((r) => r.ref?.tipe === 'kas' && !['saldo_awal', ...PINDAH].includes(r.jenis) && r.tanggal >= dari && r.tanggal <= sampai), (r) => Math.max(0, r.bank + r.tunai))
const biayaKas = (data, dari, sampai) => jml((data.baris || []).filter((r) => r.ref?.tipe === 'kas' && !['saldo_awal', ...PINDAH].includes(r.jenis) && r.tanggal >= dari && r.tanggal <= sampai), (r) => Math.max(0, -(r.bank + r.tunai)))

/** Buku Pembantu Rincian Objek Belanja. rekening kosong = semua belanja (Anggaran = dana tersedia pada periode itu, seperti ARKAS). */
export function objekArkas(data, dari, sampai, rekening = '') {
  const semua = belanjaArkas(data.belanja).filter((r) => !rekening || r.rekening === rekening)
  const dalam = semua.filter((r) => r.tanggal >= dari && r.tanggal <= sampai)
  let anggaran
  if (rekening) anggaran = jml((data.uraian || []).filter((u) => u.kode_rekening === rekening), (u) => u.jumlah) - jml(semua.filter((r) => r.tanggal < dari), (r) => r.jumlah)
  else anggaran = posisi(data, barisArkas(data), dari, sampai).awal.kas + danaMasuk(data, dari, sampai)
  let n = 0
  return { rekening, anggaran, baris: dalam.map((r) => { n += r.jumlah; return { ...r, berjalan: n, sisa: anggaran - n } }), total: n }
}

/** ARKAS tidak memasukkan konsumsi (…0052) ke Barang Habis Pakai */
const LINGKUP = { bhp: (k) => /^5\.1\.02\.01/.test(k) && k !== '5.1.02.01.01.0052', bhm: (k) => /^5\.2/.test(k) }
export function barangArkas(data, dari, sampai, jenis = 'bhp') {
  const baris = belanjaArkas(data.belanja).filter((r) => r.tanggal >= dari && r.tanggal <= sampai && LINGKUP[jenis](r.rekening))
  return { jenis, baris, total: jml(baris, (r) => r.jumlah) }
}

export const SNP_K7 = [['02', 'Pengembangan Standar Isi'], ['03', 'Standar Proses'], ['04', 'Standar Tenaga Kependidikan'], ['05', 'Standar Sarana dan Prasarana'], ['06', 'Standar Pengelolaan'], ['07', 'Pengembangan standar pembiayaan'], ['08', 'Standar Penilaian Pendidikan']]
export const PROGRAM_K7 = ['Penerimaan Peserta Didik Baru', 'Pengembangan Perpustakaan', 'Pembiayaan Kegiatan Pembelajaran dan Ekstrakurikuler', 'Pelaksanaan Kegiatan Asesmen/Evaluasi Pembelajaran', 'Pelaksanaan Administrasi Kegiatan Sekolah',
  'Pengembangan Profesi Pendidik dan Tenaga Kependidikan', 'Pembiayaan Langganan Daya dan Jasa', 'Pemeliharaan Sarana dan Prasarana Sekolah', 'Penyediaan Alat Multi Media Pembelajaran', 'Penyelenggaraan Kegiatan Peningkatan Kompetensi Keahlian', '', 'Pembayaran Honor']
/** Rekapitulasi Realisasi Penggunaan Dana (K7): SNP (angka pertama kode kegiatan) × sub program (angka kedua) */
export function k7Arkas(data, dari, sampai) {
  const nol = () => Array(12).fill(0)
  const peta = new Map(SNP_K7.map(([k, nama]) => [k, { kode: k, nama, sel: nol(), jumlah: 0 }]))
  belanjaArkas(data.belanja).filter((r) => r.tanggal >= dari && r.tanggal <= sampai).forEach((r) => {
    const [s, p] = r.kegiatan.split('.'), kunci = peta.has(s) ? s : s === '01' ? '01' : '-'
    if (!peta.has(kunci)) peta.set(kunci, { kode: kunci, nama: kunci === '01' ? 'Pengembangan Kompetensi Lulusan' : 'Belum ada kode kegiatan', sel: nol(), jumlah: 0 })
    const g = peta.get(kunci), i = Number(p) - 1
    if (i >= 0 && i < 12) g.sel[i] += r.jumlah
    g.jumlah += r.jumlah
  })
  const baris = [...peta.values()].sort((a, b) => (a.kode === '-') - (b.kode === '-') || a.kode.localeCompare(b.kode))
  const pos = posisi(data, barisArkas(data), dari, sampai), pakai = jml(baris, (g) => g.jumlah)
  return { baris, kolom: nol().map((_, i) => jml(baris, (g) => g.sel[i])), total: pakai, awal: pos.awal.kas, terima: danaMasuk(data, dari, sampai), biaya: biayaKas(data, dari, sampai), akhir: pos.akhir.kas }
}

const KELOMPOK = [['5.1', 'Belanja Operasional', 'operasi'], ['5.2.02', 'Belanja Modal Peralatan dan Mesin', 'modal'], ['5.2.03', 'Belanja Modal Gedung dan Bangunan', 'modal'], ['5.2.05', 'Belanja Modal Aset Tetap Lainnya', 'modal']]
const kelompok = (kode) => (KELOMPOK.find(([k]) => String(kode || '').startsWith(k)) || (/^5\.2/.test(kode) ? KELOMPOK[3] : KELOMPOK[0]))[0]
/** Laporan Realisasi Penerimaan dan Belanja */
export function realisasiArkas(data, dari, sampai) {
  const b = belanjaArkas(data.belanja)
  const r = (anggaran, lalu, kini) => ({ anggaran, lalu, kini, sd: lalu + kini, selisih: anggaran - lalu - kini })
  const pagu = (k) => jml((data.uraian || []).filter((u) => kelompok(u.kode_rekening) === k), (u) => u.jumlah)
  const baris = KELOMPOK.map(([k, nama, jenis]) => {
    const g = b.filter((x) => kelompok(x.rekening) === k)
    return { kode: k, nama, jenis, ...r(pagu(k), jml(g.filter((x) => x.tanggal < dari), (x) => x.jumlah), jml(g.filter((x) => x.tanggal >= dari && x.tanggal <= sampai), (x) => x.jumlah)) }
  }).filter((x) => x.jenis === 'operasi' || x.kode === '5.2.02' || x.kode === '5.2.05' || x.anggaran || x.sd)
  const total = r(jml(baris, (x) => x.anggaran), jml(baris, (x) => x.lalu), jml(baris, (x) => x.kini))
  const dana = (a, z) => jml((data.baris || []).filter((x) => x.jenis === 'terima_dana' && x.tanggal >= a && x.tanggal <= z), (x) => x.bank + x.tunai)
  const sebelum = iso(new Date(dariIso(dari).getTime() - 43200000))
  return { terima: r(total.anggaran, dana('0000', sebelum), dana(dari, sampai)), baris, total }
}

/** Surat Pernyataan Tanggung Jawab Mutlak */
export function sptjmArkas(data, dari, sampai) {
  const pos = posisi(data, barisArkas(data), dari, sampai)
  const kas = (data.baris || []).filter((r) => r.jenis === 'terima_dana' && r.tanggal >= dari && r.tanggal <= sampai)
  const tahap2 = (r) => /tahap\s*(2|ii)\b/i.test(r.uraian) || (!/tahap\s*(1|i)\b/i.test(r.uraian) && (dariIso(r.tanggal)?.getMonth() ?? 0) >= 6)
  const n = (d) => jml(d, (r) => r.bank + r.tunai)
  const tahapI = n(kas.filter((r) => !tahap2(r))), tahapII = n(kas.filter(tahap2)), lain = danaMasuk(data, dari, sampai) - tahapI - tahapII
  const b = belanjaArkas(data.belanja).filter((r) => r.tanggal >= dari && r.tanggal <= sampai)
  const modal = jml(b.filter((r) => /^5\.2/.test(r.rekening)), (r) => r.jumlah), operasi = jml(b, (r) => r.jumlah) - modal, biaya = biayaKas(data, dari, sampai)
  return { awal: pos.awal.kas, tahapI, tahapII, lain, terima: tahapI + tahapII + lain, operasi, modal, biaya, keluar: operasi + modal + biaya, sisa: pos.akhir.kas, tunai: pos.akhir.tunai, bank: pos.akhir.bank }
}
