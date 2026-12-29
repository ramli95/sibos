// Isi Excel RKAS & Lembar Kerja: dipakai tab RKAS dan Pusat Cetak, sehingga hasilnya selalu sama.
// Hasil setiap fungsi: { judul, namaBerkas, kolom, baris, warnaBaris?, landscape? } untuk eksporExcel. k: { uraian, nama, versi, tahun }
import { WARNA_TINGKAT_ARKAS } from '@/config/kodeArkas'
import { NAMA_REKENING } from '@/config/rekening'
import { eksporExcel } from './excel'
import { bangunPohon, barisDatar, barisKertasKerja } from './rkasPohon'
import { rincianRekening, rencanaPelaksanaan, programKegiatan, rincianPerRekening } from './lembarKerja'
import { KATEGORI } from './arkas'
import { NAMA_BULAN } from './format'

const berkas = (k, x) => `RKAS ${k.tahun} ${k.versi?.nama || ''} - ${x}`.replace(/\s+/g, ' ')
const warnaBaris = (b) => (b.induk ? WARNA_TINGKAT_ARKAS[b.tingkat] || null : null)

/** Baris induk (SNP/komponen/kegiatan) + uraian. format: 'tahapan' (Tahap 1 & 2) | 'triwulan' (TW I–IV) | 'lengkap' (tahap + kategori + 12 bulan, untuk cadangan) */
export function excelRkas(k, { bulan = 0, tahap = 0, kategori = 'semua', kolomBulan = null, format = 'tahapan' } = {}) {
  const nilaiKolom = (u) => (kolomBulan || []).reduce((s, i) => s + (u.bulan?.[i] || 0), 0)
  // Kolom bulan: hanya uraian yang punya nilai pada bulan/tahap/triwulan terpilih (no. 58)
  const nilai = (u) => (kolomBulan ? nilaiKolom(u) : bulan ? u.bulan?.[bulan - 1] || 0 : tahap === 1 ? u.tahap1 : tahap === 2 ? u.tahap2 : u.jumlah)
  const ikut = (u) => kategori === 'semua' || u.kategori === kategori
  const pohon = bangunPohon(k.uraian, k.nama, { saring: (u) => ikut(u) && nilai(u) > 0 })
  const baris = barisDatar(pohon).map((b) => ({ ...b, nilaiPeriode: b.induk ? (bulan ? b.bulan[bulan - 1] : tahap === 1 ? b.tahap1 : tahap === 2 ? b.tahap2 : b.jumlah) : nilai(b) }))
  const adaBulan = k.uraian.every((u) => u.bulan)
  const kolom = [
    { judul: 'Kode Rekening', lebar: 20, nilai: (b) => (b.induk ? '' : b.kode_rekening) },
    { judul: 'Kode Program', lebar: 12, nilai: (b) => (b.induk ? b.kode : b.kode_kegiatan) },
    // SNP, komponen, kegiatan: Title Case seperti di layar (tidak lagi kapital semua)
    { judul: 'Uraian', lebar: 48, nilai: (b) => (b.induk ? hurufJudul(b.nama) : b.uraian) },
    { judul: 'Volume', lebar: 9, jenis: 'angka', nilai: (b) => (b.induk ? null : bulan ? nilai(b) / (b.harga || 1) : b.volume) },
    { judul: 'Satuan', lebar: 14, nilai: (b) => (b.induk ? '' : b.satuan) },
    { judul: 'Tarif Harga', lebar: 14, jenis: 'uang', nilai: (b) => (b.induk ? null : b.harga) },
    { judul: bulan ? `Jumlah ${NAMA_BULAN[bulan - 1]}` : tahap ? `Jumlah Tahap ${tahap}` : 'Jumlah', lebar: 16, jenis: 'uang', nilai: (b) => b.nilaiPeriode },
  ]
  if (kolomBulan) {
    // Kolom bulan terpilih (3/6 bulan): volume & jumlah per bulan
    kolomBulan.forEach((i) => kolom.push(
      { judul: `Vol ${NAMA_BULAN[i].slice(0, 3)}`, lebar: 8, jenis: 'angka', nilai: (b) => (b.induk ? null : (b.bulan?.[i] || 0) / (b.harga || 1) || null) },
      { judul: NAMA_BULAN[i], lebar: 14, jenis: 'uang', nilai: (b) => b.bulan?.[i] || 0 },
    ))
  } else if (!bulan && !tahap && format === 'triwulan') {
    ['I', 'II', 'III', 'IV'].forEach((r, q) => kolom.push({ judul: `Triwulan ${r}`, lebar: 15, jenis: 'uang', nilai: (b) => (b.bulan || []).slice(q * 3, q * 3 + 3).reduce((a, c) => a + (c || 0), 0) }))
  } else if (!bulan && !tahap) {
    kolom.push({ judul: 'Tahap 1', lebar: 15, jenis: 'uang', nilai: (b) => b.tahap1 }, { judul: 'Tahap 2', lebar: 15, jenis: 'uang', nilai: (b) => b.tahap2 })
    if (format === 'lengkap') {
      kolom.push({ judul: 'Kategori', lebar: 16, nilai: (b) => (b.induk ? '' : KATEGORI[b.kategori]?.nama) })
      if (adaBulan) NAMA_BULAN.forEach((n, i) => kolom.push({ judul: n, lebar: 13, jenis: 'uang', nilai: (b) => b.bulan?.[i] || 0 }))
    }
  }
  const periode = (kolomBulan ? `${NAMA_BULAN[kolomBulan[0]]}-${NAMA_BULAN[kolomBulan[kolomBulan.length - 1]]}` : bulan ? NAMA_BULAN[bulan - 1] : tahap ? `Tahap ${tahap}` : format === 'triwulan' ? 'Triwulan I-IV' : 'Tahap I dan II')
    + (kategori === 'semua' ? '' : ` ${KATEGORI[kategori]?.nama || kategori}`)
  return { judul: `RKAS ${k.tahun} ${k.versi?.nama || ''} ${periode}`.slice(0, 120), kolom, baris, namaBerkas: berkas(k, periode), warnaBaris }
}

/** Unduh Excel dari versi yang sedang dibuka di menu RKAS */
export const eksporRkas = (rkas, opsi) => eksporExcel(excelRkas({ uraian: rkas.uraian, nama: rkas.nama, versi: rkas.versi, tahun: rkas.tahun }, opsi))

const uang = (judul, nilai, lebar = 16) => ({ judul, lebar, jenis: 'uang', nilai })
/** Kertas Kerja semua sumber dana: sampai tingkat rekening, dengan Belanja Operasi & Modal */
export function excelKertasKerja(k, { kategori = 'semua' } = {}) {
  return { judul: `RKAS ${k.tahun} ${k.versi?.nama || ''} Kertas Kerja`, namaBerkas: berkas(k, 'Kertas Kerja'), baris: barisKertasKerja(k.uraian, k.nama, kategori), warnaBaris: (b) => WARNA_TINGKAT_ARKAS[b.t] || null, kolom: [
    { judul: 'Kode Rekening', lebar: 20, nilai: (b) => b.rek }, { judul: 'Kode Kegiatan', lebar: 12, nilai: (b) => b.kode }, { judul: 'Uraian Kegiatan', lebar: 55, nilai: (b) => (b.t < 4 ? hurufJudul(b.teks) : b.teks) },
    uang('Jumlah', (b) => b.jumlah), uang('Belanja Operasi', (b) => b.jumlah - b.modal), uang('Belanja Modal', (b) => b.modal)] }
}
/** Rekapitulasi: satu baris per kegiatan, 12 bulan */
export function excelRekap(k) {
  const baris = barisDatar(bangunPohon(k.uraian, k.nama)).filter((b) => b.induk && b.tingkat !== 2)
  return { judul: `RKAS ${k.tahun} ${k.versi?.nama || ''} Rekap Bulanan`, namaBerkas: berkas(k, 'Rekapitulasi Bulanan'), baris, warnaBaris: (b) => (b.tingkat === 1 ? WARNA_TINGKAT_ARKAS[1] : null),
    kolom: [{ judul: 'Kode', lebar: 11, nilai: (b) => b.kode }, { judul: 'Kegiatan', lebar: 50, nilai: (b) => hurufJudul(b.nama) }, ...NAMA_BULAN.map((b, i) => uang(b, (x) => x.bulan[i], 13)), uang('Jumlah', (b) => b.jumlah)] }
}
/** Lembar Kertas Kerja Unit Kerja. jenis: unit | program | rekening; periode (jenis unit): tahap | triwulan | bulan; persen: rencana pendapatan */
export function excelLembar(k, jenis, periode = 'triwulan', persen = k.versi?.rencana_pendapatan?.[periode]) {
  const total = k.uraian.reduce((s, u) => s + u.jumlah, 0)
  if (jenis === 'unit') {
    const r = rencanaPelaksanaan(k.uraian, k.versi?.pagu || total, periode, persen), namaP = { tahap: 'Tahap', triwulan: 'Triwulan', bulan: 'Bulan' }[periode]
    const kol = periode === 'tahap' ? ['Tahap I', 'Tahap II'] : periode === 'triwulan' ? ['TW I', 'TW II', 'TW III', 'TW IV'] : NAMA_BULAN.map((b) => b.slice(0, 3)), isi = (a) => Object.fromEntries(a.map((x, i) => [`p${i}`, x]))
    return { judul: `Lembar Kertas Kerja Unit Kerja per ${namaP}`, namaBerkas: berkas(k, `Lembar Kerja Unit per ${namaP}`), landscape: periode === 'bulan',
      kolom: [{ kunci: 'kode', judul: 'Kode Rekening', lebar: 14 }, { kunci: 'uraian', judul: 'Uraian', lebar: 44 }, { kunci: 'jumlah', judul: 'Jumlah (Rp)', lebar: 17, jenis: 'uang' }, ...kol.map((j, i) => ({ kunci: `p${i}`, judul: j, lebar: periode === 'bulan' ? 13 : 16, jenis: 'uang' }))],
      baris: [...rincianRekening(k.uraian).map((x) => ({ kode: x.kode, uraian: x.nama, jumlah: x.nilai })), { kode: '', uraian: 'JUMLAH BELANJA', jumlah: total }, { kode: '', uraian: '' }, { kode: 'No.', uraian: `RENCANA PELAKSANAAN ANGGARAN PER ${namaP.toUpperCase()}` },
        { kode: '1', uraian: 'Pendapatan', ...isi(r.pendapatan) }, { kode: '2.1', uraian: 'Belanja Operasi', jumlah: r.jumlahOperasi, ...isi(r.operasi) }, { kode: '2.2', uraian: 'Belanja Modal', jumlah: r.jumlahModal, ...isi(r.modal) }] }
  }
  if (jenis === 'program') {
    const p = programKegiatan(k.uraian, k.nama), jml = (f) => p.filter((b) => b.tingkat === 1).reduce((s, b) => s + b[f], 0)
    return { judul: 'Rincian Anggaran Belanja Langsung Berdasarkan Program dan Kegiatan', namaBerkas: berkas(k, 'Lembar Kerja Program dan Kegiatan'),
      kolom: [{ kunci: 'rekening', judul: 'Kode Rekening', lebar: 11 }, { kunci: 'kode', judul: 'Kode', lebar: 11 }, { kunci: 'nama', judul: 'Uraian', lebar: 52 }, { kunci: 'barang', judul: 'Barang & Jasa', lebar: 17, jenis: 'uang' }, { kunci: 'modal', judul: 'Modal', lebar: 16, jenis: 'uang' }, { kunci: 'jumlah', judul: 'Jumlah', lebar: 17, jenis: 'uang' }],
      baris: [...p.map((b) => ({ ...b, kode: b.kode.join('.') + '.', jumlah: b.barang + b.modal })), { nama: 'Jumlah', barang: jml('barang'), modal: jml('modal'), jumlah: total }] }
  }
  return { judul: 'Rincian Anggaran Belanja Langsung Menurut Program dan Per Kegiatan Unit Kerja', namaBerkas: berkas(k, 'Lembar Kerja Rincian per Rekening'), landscape: false,
    kolom: [{ kunci: 'kode', judul: 'Kode Rekening', lebar: 18 }, { kunci: 'nama', judul: 'Uraian', lebar: 50 }, { kunci: 'volume', judul: 'Volume', lebar: 9, jenis: 'angka' }, { kunci: 'satuan', judul: 'Satuan', lebar: 12 }, { kunci: 'harga', judul: 'Harga Satuan', lebar: 15, jenis: 'uang' }, { kunci: 'nilai', judul: 'Jumlah (Rp)', lebar: 17, jenis: 'uang' }],
    baris: [{ kode: '5.', nama: 'BELANJA', nilai: total }, ...rincianPerRekening(k.uraian, k.nama, NAMA_REKENING).map((b) => ({ ...b, kode: b.kode || '' })), { nama: 'Jumlah', nilai: total }] }
}

// "STANDAR SARANA DAN PRASARANA" → "Standar Sarana dan Prasarana"; nama yang sudah huruf campur dibiarkan
const KECIL = new Set(['dan', 'di', 'ke', 'dari', 'untuk', 'yang', 'atau', 'pada', 'dengan', 'serta', 'bagi', 'oleh'])
function hurufJudul(t = '') {
  if (t !== t.toUpperCase()) return t
  return t.toLowerCase().replace(/\S+/g, (w, i) => (i > 0 && KECIL.has(w) ? w : w.charAt(0).toUpperCase() + w.slice(1)))
}
