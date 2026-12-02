// Rapor Pendidikan & Perencanaan Berbasis Data (PBD).
// Sumber: berkas Excel "RAPOR-PBD-…xlsx" yang diunduh dari raporpendidikan.kemendikdasmen.go.id (menu Unduh).
// Disimpan per tahun data di koleksi rapor_pendidikan/{tahun}:
//   indikator[]   lembar "2. Laporan Rapor" (indikator utama & sub-indikator)
//   prioritas[]   lembar "2.2 Rekom. Prioritas"   keseluruhan[] lembar "2.1 Rekom. Keseluruhan"
//   rkjp[]        Lembar Rencana Kerja Jangka Pendek (diisi di SIBOS)
//   arkas[]       Lembar Kerja Rancangan ARKAS (kegiatan benahi yang butuh biaya → uraian RKAS)
import { muatSemua, muatSatu, simpanSatu } from './catatan'
import { bacaBerkas, unduhBlob } from '@/utils/excel'

const KOLEKSI = 'rapor_pendidikan'
const teks = (v) => (v == null ? '' : String(v).replace(/\r/g, '').trim())
const barisPertama = (v) => teks(v).split('\n')[0].trim()
const sisaBaris = (v) => teks(v).split('\n').slice(1).join(' ').trim()

/** Kategori capaian → warna: baik | sedang | kurang | lain */
export function tingkatCapaian(c = '') {
  const t = c.toLowerCase()
  if (t.startsWith('baik') || t.startsWith('di atas') || t.startsWith('tinggi')) return 'baik'
  if (t.startsWith('sedang') || t.startsWith('cukup') || t.startsWith('mencapai')) return 'sedang'
  if (t.startsWith('kurang') || t.startsWith('rendah') || t.startsWith('di bawah') || t.startsWith('jauh')) return 'kurang'
  return 'lain'
}
/** Arah perubahan dari teks "Naik 4,09" / "Turun 5,27" */
export const arahPerubahan = (p = '') => (/^naik/i.test(p) ? 'naik' : /^turun/i.test(p) ? 'turun' : 'tetap')

function cariLembar(lembar, awalan) {
  return lembar.find((l) => l.nama.toUpperCase().replace(/\s+/g, ' ').startsWith(awalan))
}

function uraiRekomendasi(l) {
  if (!l) return []
  const out = []
  for (const r of l.baris.slice(7)) {
    if (!/^\d+$/.test(teks(r[0]))) continue
    out.push({
      no: Number(teks(r[0])), identifikasi: teks(r[1]), capaian: teks(r[2]), skor: teks(r[3]),
      akar1: teks(r[4]), akar2: teks(r[5]), benahi: teks(r[6]), inspirasi: teks(r[7]), tautan: teks(r[8]).replace(/\\$/, ''), arkas: teks(r[9]),
    })
  }
  return out
}

/** Baca Excel Rapor Pendidikan → { tahun, sekolah, diperbarui, indikator, prioritas, keseluruhan } */
export async function bacaRaporExcel(file) {
  const lembar = await bacaBerkas(file, { tersembunyi: true })
  const lap = cariLembar(lembar, '2. LAPORAN')
  if (!lap) throw new Error('Lembar "2. Laporan Rapor" tidak ditemukan. Pastikan berkas diunduh dari menu Unduh di Rapor Pendidikan.')
  const judul = teks(lap.baris[0]?.[0])
  const tahun = Number((judul.match(/TAHUN\s+(\d{4})/i) || [])[1]) || new Date().getFullYear()
  const sekolah = (judul.match(/PENDIDIKAN\s+(.+?)\s+TAHUN/i) || [])[1] || ''
  const diperbarui = lap.baris.slice(0, 7).flat().map(teks).find((x) => /^Laporan diperbarui/i.test(x)) || ''
  const kepala = lap.baris[6] || []
  const tahunLalu = (teks(kepala[6]).match(/(\d{4})/) || [])[1] || String(tahun - 1)

  const indikator = []
  let induk = null
  for (const r of lap.baris.slice(7)) {
    const kode = teks(r[0])
    if (kode) {
      induk = {
        kode, nama: barisPertama(r[1]), keterangan: sisaBaris(r[1]), capaian: teks(r[2]), skor: teks(r[3]), definisi: teks(r[4]),
        perubahan: teks(r[5]), skor_lalu: teks(r[6]), peringkat_kota: teks(r[7]), peringkat_nasional: teks(r[8]), sumber: teks(r[9]), rincian: [],
      }
      indikator.push(induk)
    } else if (induk && teks(r[2])) {
      // baris proporsi (Di atas / Mencapai / Di bawah / Jauh di bawah) milik indikator di atasnya
      induk.rincian.push({ nama: barisPertama(r[1]), capaian: teks(r[2]), skor: teks(r[3]), definisi: teks(r[4]), perubahan: teks(r[5]), skor_lalu: teks(r[6]) })
    }
  }
  if (!indikator.length) throw new Error('Tidak ada indikator yang terbaca dari lembar "2. Laporan Rapor".')
  return {
    tahun, sekolah, diperbarui: diperbarui.replace(/^Laporan diperbarui\s*/i, ''), tahun_lalu: tahunLalu, nama_berkas: file.name,
    indikator, prioritas: uraiRekomendasi(cariLembar(lembar, '2.2')), keseluruhan: uraiRekomendasi(cariLembar(lembar, '2.1')),
  }
}

export const muatDaftarRapor = async () => (await muatSemua(KOLEKSI)).sort((a, b) => b.tahun - a.tahun)
export const muatRapor = (tahun) => muatSatu(KOLEKSI, String(tahun))

/** Simpan hasil impor (RKJP & Lembar ARKAS yang sudah ada dipertahankan) */
export async function simpanImporRapor(data) {
  const lama = await muatRapor(data.tahun)
  const isi = { ...data, rkjp: lama?.rkjp || [], arkas: lama?.arkas || [], diimpor: new Date().toISOString() }
  await simpanSatu(KOLEKSI, String(data.tahun), JSON.parse(JSON.stringify(isi)), `Mengimpor Rapor Pendidikan tahun data ${data.tahun} (${data.indikator.length} indikator)`)
  return { ...isi, id: String(data.tahun) }
}
export async function simpanLembarPbd(rapor, { rkjp, arkas }, ket) {
  await simpanSatu(KOLEKSI, String(rapor.tahun), JSON.parse(JSON.stringify({ rkjp, arkas })), ket)
  rapor.rkjp = rkjp; rapor.arkas = arkas
}

/** Unduh Lembar RKJP & Lembar Kerja ARKAS dalam susunan templat Rapor Pendidikan */
export async function eksporLembarPbd(rapor, { npsn, namaSekolah }) {
  const ExcelJS = (await import('exceljs')).default
  const wb = new ExcelJS.Workbook()
  const huruf = { name: 'Times New Roman', size: 11 }
  const garis = { top: { style: 'thin' }, left: { style: 'thin' }, bottom: { style: 'thin' }, right: { style: 'thin' } }
  const buat = (nama, judul, kolom, baris, identitas = false) => {
    const ws = wb.addWorksheet(nama)
    ws.pageSetup = { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, paperSize: 9 }
    ws.mergeCells(1, 1, 1, kolom.length)
    ws.getCell(1, 1).value = judul; ws.getCell(1, 1).font = { ...huruf, size: 14, bold: true }
    let r = 3
    if (identitas) {
      ws.getCell(r, 1).value = 'Nama Satuan'; ws.getCell(r, 2).value = namaSekolah; r++
      ws.getCell(r, 1).value = 'NPSN'; ws.getCell(r, 2).value = npsn; r += 2
    }
    kolom.forEach((k, i) => {
      const c = ws.getCell(r, i + 1); c.value = k.judul; c.font = { ...huruf, bold: true }; c.border = garis
      c.alignment = { wrapText: true, vertical: 'middle', horizontal: 'center' }; c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDDEBF7' } }
      ws.getColumn(i + 1).width = k.lebar
    })
    baris.forEach((b, j) => kolom.forEach((k, i) => {
      const c = ws.getCell(r + 1 + j, i + 1); c.value = k.nilai(b, j); c.font = huruf; c.border = garis
      c.alignment = { wrapText: true, vertical: 'top' }
      if (k.uang) c.numFmt = '#,##0'
    }))
    return ws
  }
  buat('3. LEMBAR KERJA RKJP', 'LEMBAR RENCANA KERJA JANGKA PENDEK (RKJP)', [
    { judul: 'No', lebar: 5, nilai: (_, j) => j + 1 },
    { judul: 'Identifikasi', lebar: 30, nilai: (b) => b.identifikasi },
    { judul: 'Akar Masalah', lebar: 30, nilai: (b) => b.akar },
    { judul: 'Kegiatan Benahi', lebar: 40, nilai: (b) => b.benahi },
    { judul: 'Penjelasan Implementasi Kegiatan', lebar: 45, nilai: (b) => b.implementasi },
    { judul: 'Apakah Kegiatan Membutuhkan Biaya?', lebar: 14, nilai: (b) => (b.biaya ? 'Ya' : 'Tidak') },
  ], rapor.rkjp || [], true)
  buat('4. LEMBAR KERJA ARKAS', 'LEMBAR KERJA RANCANGAN ARKAS', [
    { judul: 'No', lebar: 5, nilai: (_, j) => j + 1 },
    { judul: 'Kegiatan Benahi', lebar: 32, nilai: (b) => b.benahi },
    { judul: 'Penjelasan Implementasi Kegiatan', lebar: 34, nilai: (b) => b.implementasi },
    { judul: 'Kegiatan ARKAS', lebar: 34, nilai: (b) => [b.kode_kegiatan, b.nama_kegiatan].filter(Boolean).join(' ') },
    { judul: 'Uraian Kegiatan ARKAS', lebar: 30, nilai: (b) => b.uraian },
    { judul: 'Bulan Dianggarkan', lebar: 14, nilai: (b) => b.nama_bulan || '' },
    { judul: 'Jumlah', lebar: 9, nilai: (b) => Number(b.volume) || 0 },
    { judul: 'Satuan', lebar: 12, nilai: (b) => b.satuan },
    { judul: 'Harga Satuan', lebar: 15, uang: true, nilai: (b) => Number(b.harga) || 0 },
    { judul: 'Total', lebar: 16, uang: true, nilai: (b) => (Number(b.volume) || 0) * (Number(b.harga) || 0) },
  ], rapor.arkas || [])
  const isi = await wb.xlsx.writeBuffer()
  unduhBlob(isi, `PBD ${namaSekolah} ${rapor.tahun} - RKJP dan Lembar Kerja ARKAS.xlsx`, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
}
