// Membaca berkas dokumen pajak di perangkat (tanpa layanan AI, tanpa mengirim berkas ke mana pun):
//   PDF berisi teks → teksnya dibaca langsung (tepat 100%).
//   Gambar/tangkapan layar/PDF pindaian → OCR Tesseract di peramban; NTPN diperiksa ulang huruf demi huruf (utils/ocrGlif.js).
import { uraiDokumenPajak, rapiNtpn } from '@/utils/bacaPajak'
import { teksBaris } from '@/utils/rekon/baca'
import { keAbu, kumpulanBentuk, periksaKode, bacaGlif } from '@/utils/ocrGlif'

/* global __FOLDER_OCR__ -- diisi vite.config.js */
/* ---------------- Mesin OCR (dimuat saat pertama dipakai, ± 7 MB, lalu tersimpan di perangkat) ---------------- */
let mesin = null
let tidur = null
const SIMD = new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11])
async function ambilMesin(kemajuan) {
  clearTimeout(tidur)
  mesin ??= (async () => {
    kemajuan?.('Menyiapkan pembaca gambar…')
    const simd = WebAssembly.validate(SIMD)
    const [lib, pekerja, inti] = await Promise.all([
      import('tesseract.js'),
      import('tesseract.js/dist/worker.min.js?url'),
      simd ? import('tesseract.js-core/tesseract-core-simd-lstm.wasm.js?url') : import('tesseract.js-core/tesseract-core-lstm.wasm.js?url'),
    ])
    const abs = (u) => new URL(u.default, location.href).href
    const buat = lib.createWorker || lib.default.createWorker
    return buat('eng', 1, { workerPath: abs(pekerja), corePath: abs(inti), langPath: new URL(import.meta.env.BASE_URL + __FOLDER_OCR__, location.href).href, workerBlobURL: false, cacheMethod: 'none' })
  })().catch((e) => { mesin = null; throw new Error(navigator.onLine === false ? 'Pembaca gambar perlu diunduh sekali saat online.' : `Pembaca gambar gagal dimuat: ${e?.message || e}`) })
  return mesin
}
function tidurkan() { clearTimeout(tidur); tidur = setTimeout(async () => { const m = mesin; mesin = null; (await m?.catch(() => null))?.terminate?.() }, 90000) }

/* ---------------- Gambar ---------------- */
function kanvas(w, h) { const k = document.createElement('canvas'); k.width = w; k.height = h; return k }
async function gambarKeKanvas(file) {
  let b
  try { b = await createImageBitmap(file) } catch { throw new Error('Gambar tidak dapat dibuka. Gunakan JPG, PNG, atau PDF.') }
  const skala = b.width < 900 ? Math.min(2, 900 / b.width) : b.width > 1700 ? 1700 / b.width : 1
  const k = kanvas(Math.round(b.width * skala), Math.round(b.height * skala))
  const x = k.getContext('2d', { willReadFrequently: true })
  x.imageSmoothingQuality = 'high'
  x.fillStyle = '#fff'; x.fillRect(0, 0, k.width, k.height)
  x.drawImage(b, 0, 0, k.width, k.height)
  b.close?.()
  return k
}
/** Potongan gambar di sekitar kotak → data URL (untuk dicocokkan mata) */
function potong(k, b) {
  const t = b.y1 - b.y0, px = Math.round(t * 0.5), py = Math.round(t * 0.35)
  const x = Math.max(0, b.x0 - px), y = Math.max(0, b.y0 - py), w = Math.min(k.width - x, b.x1 - b.x0 + px * 2), h = Math.min(k.height - y, t + py * 2)
  const s = Math.min(3, Math.max(1, 640 / w))
  const p = kanvas(Math.round(w * s), Math.round(h * s))
  const c = p.getContext('2d'); c.imageSmoothingQuality = 'high'
  c.drawImage(k, x, y, w, h, 0, 0, p.width, p.height)
  return p.toDataURL('image/png')
}

/** Cari kata NTPN pada hasil OCR: di baris berlabel NTPN (atau baris sesudahnya) */
function kataNtpn(garis) {
  for (let i = 0; i < garis.length; i++) {
    if (!/N\s?T\s?P\s?N\b|Penerimaan\s+Negara\s*\)?\s*:/i.test(garis[i].text)) continue
    for (const g of [garis[i], garis[i + 1], garis[i + 2]]) {
      if (!g) continue
      const kata = g.words.map((w) => ({ t: rapiNtpn(w.text), b: w.bbox })).filter((w) => w.t && !/^(NO|NOMOR)?NTPN$/.test(w.t))
      const satu = kata.find((w) => w.t.length >= 14 && w.t.length <= 19 && /\d/.test(w.t))
      if (satu) return satu
      const pecah = kata.filter((w) => w.t.length >= 3 && w.t.length <= 12 && /^[A-Z0-9]+$/.test(w.t))
      const gab = pecah.map((w) => w.t).join('')
      if (pecah.length > 1 && gab.length >= 15 && gab.length <= 17 && /\d/.test(gab)) return { t: gab, b: { x0: Math.min(...pecah.map((w) => w.b.x0)), x1: Math.max(...pecah.map((w) => w.b.x1)), y0: Math.min(...pecah.map((w) => w.b.y0)), y1: Math.max(...pecah.map((w) => w.b.y1)) } }
    }
  }
  return null
}

async function ocrKanvas(k, kemajuan) {
  const m = await ambilMesin(kemajuan)
  kemajuan?.('Membaca gambar…')
  const x = k.getContext('2d', { willReadFrequently: true })
  const c = keAbu(x.getImageData(0, 0, k.width, k.height).data, k.width, k.height)
  // OCR memakai versi abu-abu (latar gelap sudah dibalik)
  const abu = kanvas(k.width, k.height), ax = abu.getContext('2d'), citra = ax.createImageData(k.width, k.height)
  for (let i = 0, j = 0; i < c.d.length; i++, j += 4) { citra.data[j] = citra.data[j + 1] = citra.data[j + 2] = c.d[i]; citra.data[j + 3] = 255 }
  ax.putImageData(citra, 0, 0)
  const { data } = await m.recognize(abu, {}, { text: true, blocks: true })
  tidurkan()
  const garis = (data.blocks || []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines))
  const teks = garis.length ? garis.map((g) => g.text.trim()) : String(data.text || '').split('\n')
  const kn = kataNtpn(garis)
  let ntpn = null
  if (kn) {
    const contoh = garis.flatMap((g) => g.words).filter((w) => w.confidence > 70 && !(w.bbox.x0 === kn.b.x0 && w.bbox.y0 === kn.b.y0)).map((w) => ({ teks: w.text.replace(/[.,:]$/, ''), ...w.bbox }))
    const peta = kumpulanBentuk(c, contoh)
    const r = kn.t.length === 16 ? periksaKode(c, kn.b, kn.t, peta) : bacaGlif(c, kn.b, 16, peta, kn.t)
    const hasil = r || { teks: kn.t, ragu: [...kn.t].map((_, i) => i), koreksi: [] }
    ntpn = { teks: hasil.teks, ragu: hasil.ragu, gambar: potong(k, kn.b) }
  }
  return { teks, ntpn }
}

/* ---------------- Pintu masuk ---------------- */
/**
 * file → { h: hasil uraiDokumenPajak, sumber: 'teks'|'gambar', ntpn: { teks, ragu:[indeks], gambar }|null }
 */
export async function bacaDokumenPajak(file, { kemajuan } = {}) {
  const pdf = /\.pdf$/i.test(file.name || '') || file.type === 'application/pdf'
  let teks, ntpn = null, sumber = 'teks'
  if (pdf) {
    kemajuan?.('Membaca PDF…')
    const { bacaItemPdf, muatPdfjs } = await import('@/utils/bacaPdf')
    const halaman = await bacaItemPdf(file)
    teks = teksBaris(halaman.slice(0, 3))
    if (teks.join('').length < 40) { // PDF hasil pindai/foto
      sumber = 'gambar'
      const lib = await muatPdfjs()
      const tugas = lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false })
      const dok = await tugas.promise
      teks = []
      for (let i = 1; i <= Math.min(2, dok.numPages); i++) {
        const hal = await dok.getPage(i)
        const dasar = hal.getViewport({ scale: 1 })
        const vp = hal.getViewport({ scale: Math.min(3, 1500 / dasar.width) })
        const k = kanvas(Math.round(vp.width), Math.round(vp.height))
        const x = k.getContext('2d', { willReadFrequently: true })
        x.fillStyle = '#fff'; x.fillRect(0, 0, k.width, k.height)
        await hal.render({ canvas: k, canvasContext: x, viewport: vp }).promise
        const r = await ocrKanvas(k, kemajuan)
        teks.push(...r.teks); ntpn ||= r.ntpn
      }
      await tugas.destroy()
    }
  } else {
    sumber = 'gambar'
    const r = await ocrKanvas(await gambarKeKanvas(file), kemajuan)
    teks = r.teks; ntpn = r.ntpn
  }
  const h = uraiDokumenPajak(teks)
  if (ntpn) { h.ntpn = ntpn.teks; if (!h.jenis || h.jenis === 'bukti_bayar') { h.jenis = 'bukti_bayar'; h.tanpaNtpn = false } }
  return { h, sumber, ntpn }
}
