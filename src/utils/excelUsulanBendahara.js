// Ekspor "Usulan Bendahara Dana BOS" ke Excel persis tata letak format Dinas Pendidikan Kota Makassar (lembar "SD - SMP"):
// kop A1:J5, judul A7:J8, tabel A10:J12 (No HP di bawah nama), tanda tangan Kepala Sekolah mulai H15. F4 mendatar.
import { unduhBlob } from './excel'
import { formatNip } from './validasi'
import { tanggalPanjang } from './format'
import { kopUsulanBendahara } from '@/config/usulanBendahara'

const HURUF = 'Times New Roman'
const CM = 1 / 2.54
const tipis = { style: 'thin' }
const tebal = { style: 'medium' }

// Logo kop: data URL langsung, tautan diunduh dulu (dilewati bila gagal, mis. diblokir CORS)
async function gambar(src) {
  if (!src) return null
  try {
    let url = src
    if (!src.startsWith('data:')) {
      const blob = await (await fetch(src)).blob()
      url = await new Promise((ok, gagal) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = gagal; r.readAsDataURL(blob) })
    }
    const m = String(url).match(/^data:image\/(png|jpe?g|gif);base64,(.+)$/i)
    return m ? { base64: m[2], extension: m[1].toLowerCase().replace('jpg', 'jpeg') } : null
  } catch { return null }
}

export async function unduhExcelUsulanBendahara(u, profil) {
  const ExcelJS = (await import('exceljs')).default
  const wb = new ExcelJS.Workbook()
  wb.creator = 'SIBOS'
  const ws = wb.addWorksheet('SD - SMP')
  ws.pageSetup = {
    paperSize: 14, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 1, horizontalCentered: true,
    margins: { left: 1.3 * CM, right: 1.3 * CM, top: 1.9 * CM, bottom: 1.9 * CM, header: 0.8 * CM, footer: 0.8 * CM },
  }
  ;[5.3, 25.6, 31.4, 24.1, 18.8, 15.1, 35.4, 24.1, 19, 20.3].forEach((w, i) => { ws.getColumn(i + 1).width = w })
  const tinggi = { 1: 30.75, 2: 30.75, 3: 30.75, 4: 30.75, 5: 30, 6: 12, 7: 31.5, 8: 31.5, 9: 21.75, 10: 52.8, 11: 57.6, 12: 27, 13: 14.25, 14: 17.4 }
  Object.entries(tinggi).forEach(([r, h]) => { ws.getRow(+r).height = h })

  const kop = kopUsulanBendahara(profil, u.unit_kerja)
  const baris = (r, teks, font, horizontal = 'center') => {
    ws.mergeCells(r, 1, r, 10)
    const c = ws.getCell(r, 1)
    c.value = teks
    c.font = { name: HURUF, ...font }
    c.alignment = { horizontal, vertical: 'middle' }
  }
  baris(1, kop.pemda, { size: 22 })
  baris(2, 'DINAS PENDIDIKAN', { size: 22 })
  baris(3, kop.unit, { size: 22, bold: true })
  baris(4, kop.kecamatan, { size: 22 })
  baris(5, kop.alamat, { size: 15, italic: true })
  baris(7, 'USULAN BENDAHARA DANA BANTUAN OPERASIONAL SEKOLAH ( BOS )', { size: 22, bold: true })
  baris(8, `TAHUN ANGGARAN ${u.ta}`, { size: 22, bold: true })

  const [kiri, kanan] = await Promise.all([gambar(profil.logo_pemkot), gambar(profil.logo_tutwuri)])
  if (kiri) ws.addImage(wb.addImage(kiri), { tl: { col: 1.55, row: 0.3 }, ext: { width: 120, height: 140 } })
  if (kanan) ws.addImage(wb.addImage(kanan), { tl: { col: 7.35, row: 0.3 }, ext: { width: 135, height: 135 } })

  const b = u.bendahara || {}
  const ks = u.kepsek || {}
  const judul = ['NO', 'UNIT KERJA', 'BENDAHARA DANA BOS', 'NIP', 'PANGKAT/ GOL', 'JABATAN', 'KUASA PENGGUNA ANGGARAN\n( KEPALA SEKOLAH )', 'NIP', 'PANGKAT/ GOL', 'JABATAN']
  const isi = [1, u.unit_kerja, b.nama, b.nip ? String(b.nip).replace(/\D/g, '') : '-', b.pangkat || '-', b.jenjang || '-', ks.nama, ks.nip ? String(ks.nip).replace(/\D/g, '') : '-', ks.pangkat || '-', ks.jenjang || '-']
  const pinggir = (k) => ({ left: k === 1 ? tebal : tipis, right: k === 10 ? tebal : tipis })
  judul.forEach((t, i) => {
    const c = ws.getCell(10, i + 1)
    c.value = t
    c.font = { name: HURUF, size: 11, bold: true }
    c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true }
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF6B183' } }
    c.border = { ...pinggir(i + 1), top: tebal, bottom: tipis }
  })
  isi.forEach((v, i) => {
    const c = ws.getCell(11, i + 1)
    c.value = v ?? ''
    c.font = { name: HURUF, size: 12, bold: true }
    c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true }
    c.border = { ...pinggir(i + 1), top: tipis }
    const d = ws.getCell(12, i + 1)
    d.border = { ...pinggir(i + 1), bottom: tebal }
  })
  ;[[3, b.hp], [7, ks.hp]].forEach(([k, hp]) => {
    const c = ws.getCell(12, k)
    c.value = `NO HP :  ${hp || '…………………'}`
    c.font = { name: HURUF, size: 12, bold: true, italic: true }
    c.alignment = { vertical: 'middle' }
  })

  const ttd = [
    [15, `${u.kota || 'Makassar'}, ${u.tanggal ? tanggalPanjang(u.tanggal) : '……………… ' + u.ta}`, {}],
    [16, `Kepala ${u.unit_kerja}`, {}],
    [20, ks.nama || '……………………………', { bold: true, underline: true }],
    [21, `NIP. ${ks.nip ? formatNip(ks.nip) : '……………………'}`, {}],
  ]
  ttd.forEach(([r, t, f]) => {
    ws.getRow(r).height = 18.75
    const c = ws.getCell(r, 8)
    c.value = t
    c.font = { name: HURUF, size: 14, ...f }
    c.alignment = { horizontal: 'left', vertical: 'middle' }
  })

  const buf = await wb.xlsx.writeBuffer()
  unduhBlob(buf, `Usulan Bendahara Dana BOS TA ${u.ta}.xlsx`, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
}
