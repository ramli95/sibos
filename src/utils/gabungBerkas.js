// Menggabungkan beberapa berkas (PDF/gambar) menjadi satu PDF F4 untuk dicetak sekaligus.
// PDF dirender per halaman lewat pdf.js lalu ditempel ke jsPDF (tanpa pustaka tambahan);
// gambar dipasang utuh di tengah halaman. Setiap halaman diberi catatan kecil di kaki (urutan & keterangan).
import { muatPdfjs } from './bacaPdf'

const F4 = [215, 330] // mm

const bacaGambar = (blob) => new Promise((ok, gagal) => {
  const url = URL.createObjectURL(blob)
  const img = new Image()
  img.onload = () => { ok({ img, url }) }
  img.onerror = () => { URL.revokeObjectURL(url); gagal(new Error('Gambar tidak bisa dibaca')) }
  img.src = url
})

function pasangGambar(pdf, sumber, lebarPx, tinggiPx, format = 'JPEG') {
  const [W, H] = F4
  const m = 8, kaki = 8
  const skala = Math.min((W - 2 * m) / lebarPx, (H - 2 * m - kaki) / tinggiPx)
  const w = lebarPx * skala, h = tinggiPx * skala
  pdf.addImage(sumber, format, (W - w) / 2, m, w, h, undefined, 'FAST')
}

function tulisKaki(pdf, teks) {
  const [W, H] = F4
  pdf.setFont('times', 'italic'); pdf.setFontSize(8); pdf.setTextColor(90)
  pdf.text(teks, W / 2, H - 5, { align: 'center', maxWidth: W - 20 })
  pdf.setTextColor(0)
}

/**
 * berkas: [{ blob, kaki }]; pengantar: { judul, sub, kolom: [judul…], baris: [[…]] } (opsional)
 * kemajuan(i, n) dipanggil per berkas. Hasil: Blob PDF.
 */
export async function gabungKePdf(berkas, { pengantar, kemajuan } = {}) {
  const { jsPDF } = await import('jspdf')
  const pdf = new jsPDF({ unit: 'mm', format: F4, orientation: 'portrait' })
  let kosong = true
  if (pengantar) { halamanPengantar(pdf, pengantar); kosong = false }
  const lib = await muatPdfjs()
  for (let i = 0; i < berkas.length; i++) {
    kemajuan?.(i, berkas.length)
    const { blob, kaki } = berkas[i]
    if (/pdf/i.test(blob.type)) {
      const dok = await lib.getDocument({ data: new Uint8Array(await blob.arrayBuffer()), isEvalSupported: false }).promise
      for (let p = 1; p <= dok.numPages; p++) {
        const hal = await dok.getPage(p)
        const vp = hal.getViewport({ scale: 2 })
        const kanvas = document.createElement('canvas')
        kanvas.width = vp.width; kanvas.height = vp.height
        const ctx = kanvas.getContext('2d')
        ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, vp.width, vp.height)
        await hal.render({ canvasContext: ctx, viewport: vp }).promise
        if (!kosong) pdf.addPage(F4, 'portrait'); kosong = false
        pasangGambar(pdf, kanvas.toDataURL('image/jpeg', 0.85), vp.width, vp.height)
        tulisKaki(pdf, `${kaki}${dok.numPages > 1 ? ` · hal. ${p}/${dok.numPages}` : ''}`)
      }
      dok.destroy?.()
    } else {
      const { img, url } = await bacaGambar(blob)
      const kanvas = document.createElement('canvas')
      kanvas.width = img.naturalWidth; kanvas.height = img.naturalHeight
      const ctx = kanvas.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, kanvas.width, kanvas.height); ctx.drawImage(img, 0, 0)
      URL.revokeObjectURL(url)
      if (!kosong) pdf.addPage(F4, 'portrait'); kosong = false
      pasangGambar(pdf, kanvas.toDataURL('image/jpeg', 0.88), kanvas.width, kanvas.height)
      tulisKaki(pdf, kaki)
    }
  }
  kemajuan?.(berkas.length, berkas.length)
  return pdf.output('blob')
}

function halamanPengantar(pdf, { judul, sub, kolom, lebar, baris, kanan = [], tebalAkhir = false }) {
  const [W, H] = F4
  const kiri = 15, atas = 20
  pdf.setFont('times', 'bold'); pdf.setFontSize(13)
  pdf.text(judul, W / 2, atas, { align: 'center' })
  pdf.setFont('times', 'normal'); pdf.setFontSize(11)
  if (sub) pdf.text(sub, W / 2, atas + 6, { align: 'center' })
  let y = atas + 14
  const total = lebar.reduce((a, b) => a + b, 0)
  const sk = (W - 2 * kiri) / total
  const xs = lebar.reduce((a, l, i) => [...a, a[i] + l * sk], [kiri])
  const tinggiBaris = (sel) => Math.max(...sel.map((t, i) => pdf.splitTextToSize(String(t ?? ''), lebar[i] * sk - 2).length)) * 4.2 + 2
  const gambarBaris = (sel, tebal) => {
    pdf.setFont('times', tebal ? 'bold' : 'normal'); pdf.setFontSize(9.5)
    const h = tinggiBaris(sel)
    if (y + h > H - 15) { pdf.addPage(F4, 'portrait'); y = 15 }
    sel.forEach((t, i) => {
      pdf.rect(xs[i], y, lebar[i] * sk, h)
      const baris = pdf.splitTextToSize(String(t ?? ''), lebar[i] * sk - 2)
      if (kanan.includes(i)) baris.forEach((b, j) => pdf.text(b, xs[i + 1] - 1, y + 4.2 + j * 4.2, { align: 'right' }))
      else baris.forEach((b, j) => pdf.text(b, xs[i] + 1, y + 4.2 + j * 4.2))
    })
    y += h
  }
  gambarBaris(kolom, true)
  baris.forEach((r, i) => gambarBaris(r, tebalAkhir && i === baris.length - 1))
}
