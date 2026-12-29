// Menggabungkan beberapa berkas (PDF SIBOS + PDF/foto unggahan Drive) menjadi satu PDF lalu mencetaknya sekaligus.
// Foto (JPG/PNG) ditaruh di tengah halaman F4. Berkas yang gagal diambil dilewati dan dilaporkan.

const F4 = [609.45, 935.43] // 215 × 330 mm dalam pt

/** daftar: [{ judul, blob } | { judul, ambil: () => Promise<Blob> }] → { blob, gagal: [judul] } */
export async function gabungPdf(daftar, { kemajuan = () => {} } = {}) {
  const { PDFDocument } = await import('pdf-lib')
  const hasil = await PDFDocument.create()
  const gagal = []
  for (const [i, x] of daftar.entries()) {
    kemajuan(i, daftar.length, x.judul)
    try {
      const blob = x.blob || (await x.ambil())
      const bait = new Uint8Array(await blob.arrayBuffer())
      const jenis = blob.type || ''
      if (/pdf/i.test(jenis) || (bait[0] === 0x25 && bait[1] === 0x50)) {
        const sumber = await PDFDocument.load(bait, { ignoreEncryption: true })
        const hal = await hasil.copyPages(sumber, sumber.getPageIndices())
        hal.forEach((h) => hasil.addPage(h))
      } else if (/image\/(jpe?g|png)/i.test(jenis)) {
        const gambar = /png/i.test(jenis) ? await hasil.embedPng(bait) : await hasil.embedJpg(bait)
        const hal = hasil.addPage(F4)
        const tepi = 40
        const skala = Math.min((F4[0] - tepi * 2) / gambar.width, (F4[1] - tepi * 2) / gambar.height, 1)
        const w = gambar.width * skala, h = gambar.height * skala
        hal.drawImage(gambar, { x: (F4[0] - w) / 2, y: (F4[1] - h) / 2, width: w, height: h })
      } else gagal.push(`${x.judul} (format tidak didukung)`)
    } catch (e) { gagal.push(`${x.judul} (${e.message})`) }
  }
  kemajuan(daftar.length, daftar.length, '')
  if (!hasil.getPageCount()) throw new Error('Tidak ada halaman yang bisa dicetak.')
  return { blob: new Blob([await hasil.save()], { type: 'application/pdf' }), gagal }
}

/** Ambil halaman tertentu (nomor atau [nomor…]) menjadi berkas sendiri; bila seluruh halaman terpakai, berkas dikembalikan apa adanya */
export async function ambilHalaman(file, halaman) {
  const pilih = [halaman].flat()
  const { PDFDocument } = await import('pdf-lib')
  const sumber = await PDFDocument.load(await file.arrayBuffer(), { ignoreEncryption: true })
  if (sumber.getPageCount() <= pilih.length) return file
  const hasil = await PDFDocument.create()
  ;(await hasil.copyPages(sumber, pilih.map((h) => h - 1))).forEach((h) => hasil.addPage(h))
  return new File([await hasil.save()], `${String(file.name || 'berkas').replace(/\.pdf$/i, '')} hal ${pilih.length > 1 ? `${pilih[0]}-${pilih.at(-1)}` : pilih[0]}.pdf`, { type: 'application/pdf' })
}

let urlCetak = ''
let bingkai = null
export function bersihkanCetakGabung() { if (urlCetak) URL.revokeObjectURL(urlCetak); urlCetak = ''; bingkai?.remove(); bingkai = null }

/** Cetak PDF lewat bingkai tersembunyi; bila diblokir peramban, PDF dibuka di tab baru */
export function cetakPdf(blob) {
  bersihkanCetakGabung()
  urlCetak = URL.createObjectURL(blob)
  bingkai = document.createElement('iframe')
  bingkai.style.cssText = 'position:fixed;right:0;bottom:0;width:1px;height:1px;border:0;opacity:0'
  bingkai.src = urlCetak
  return new Promise((selesai) => {
    bingkai.onload = () => setTimeout(() => { try { bingkai.contentWindow.focus(); bingkai.contentWindow.print() } catch { window.open(urlCetak, '_blank') } selesai() }, 500)
    document.body.appendChild(bingkai)
  })
}
