// Membaca berkas dokumen pajak di perangkat (tanpa layanan AI, tanpa mengirim berkas ke mana pun):
//   PDF berisi teks → teksnya dibaca langsung (tepat 100%).
//   Gambar/tangkapan layar/PDF pindaian → OCR Tesseract di peramban; NTPN diperiksa ulang huruf demi huruf (utils/ocrGlif.js).
//   PDF gabungan (e-billing + gambar bukti setor, satu atau banyak halaman) → tiap halaman dibaca dua-duanya.
import { uraiDokumenPajak, rapiNtpn } from '@/utils/bacaPajak'
import { teksBaris } from '@/utils/rekon/baca'
import { keAbu, kumpulanBentuk, bacaKode, bukaBaku, potongGlif, padukanBacaan } from '@/utils/ocrGlif'

/* global __FOLDER_OCR__ -- diisi vite.config.js */
/* ---------------- Mesin OCR (dimuat saat pertama dipakai, ± 7 MB, lalu tersimpan di perangkat) ---------------- */
let mesin = null
let tidur = null
let baku = null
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
  baku ??= bukaBaku((await import('@/utils/hurufBaku')).default)
  return mesin
}
function tidurkan() { clearTimeout(tidur); tidur = setTimeout(async () => { const m = mesin; mesin = null; (await m?.catch(() => null))?.terminate?.() }, 90000) }

/* ---------------- Gambar ---------------- */
function kanvas(w, h) { const k = document.createElement('canvas'); k.width = w; k.height = h; return k }
const skalaBaca = (lebar) => (lebar < 900 ? Math.min(2, 900 / lebar) : lebar > 1700 ? 1700 / lebar : 1)
async function gambarKeKanvas(file) {
  let b
  try { b = await createImageBitmap(file) } catch { throw new Error('Gambar tidak dapat dibuka. Gunakan JPG, PNG, atau PDF.') }
  const skala = skalaBaca(b.width)
  const k = kanvas(Math.round(b.width * skala), Math.round(b.height * skala))
  const x = k.getContext('2d', { willReadFrequently: true })
  x.imageSmoothingQuality = 'high'
  x.fillStyle = '#fff'; x.fillRect(0, 0, k.width, k.height)
  x.drawImage(b, 0, 0, k.width, k.height)
  b.close?.()
  return k
}
/** Putar kanvas searah jarum jam (90/180/270), untuk foto yang miring */
function putar(k, derajat) {
  const tegak = derajat % 180 !== 0
  const p = kanvas(tegak ? k.height : k.width, tegak ? k.width : k.height), c = p.getContext('2d', { willReadFrequently: true })
  c.translate(p.width / 2, p.height / 2); c.rotate(derajat * Math.PI / 180); c.drawImage(k, -k.width / 2, -k.height / 2)
  return p
}
/** Potongan gambar di sekitar kotak → kanvas */
function potong(k, b, { sisi = 0.5, atas = 0.35, skala } = {}) {
  const t = b.y1 - b.y0, px = Math.round(t * sisi), py = Math.round(t * atas)
  const x = Math.max(0, b.x0 - px), y = Math.max(0, b.y0 - py), w = Math.min(k.width - x, b.x1 - b.x0 + px * 2), h = Math.min(k.height - y, t + py * 2)
  const s = skala || Math.min(3, Math.max(1, 640 / w))
  const p = kanvas(Math.round(w * s), Math.round(h * s))
  const c = p.getContext('2d'); c.imageSmoothingQuality = 'high'
  c.drawImage(k, x, y, w, h, 0, 0, p.width, p.height)
  return p
}

/** Cari kata NTPN pada hasil OCR: sesudah label NTPN di baris yang sama, atau baris sesudahnya */
function kataNtpn(garis, c) {
  for (let i = 0; i < garis.length; i++) {
    if (!/N\s?T\s?P\s?N|Penerimaan\s+Negara\s*\)?\s*:/i.test(garis[i].text)) continue
    for (const g of [garis[i], garis[i + 1], garis[i + 2]]) {
      if (!g) continue
      const label = g === garis[i] ? g.words.findIndex((w) => /NTPN/i.test(rapiNtpn(w.text))) : -1
      const kata = g.words.slice(Math.max(0, label)).map((w) => ({ t: rapiNtpn(w.text), b: { ...w.bbox } })).filter((w) => w.t && !/^(NO|NOMOR)?NTPN$/.test(w.t))
      // "NTPN:7B07…" terbaca menyatu: buang labelnya, geser kotaknya
      const menyatu = kata.find((w) => /^(NO|NOMOR)?NTPN[A-Z0-9]{14,19}$/.test(w.t))
      if (menyatu) { const gl = potongGlif(c, menyatu.b); if (gl.length >= 16) return { t: menyatu.t.replace(/^(NO|NOMOR)?NTPN/, ''), b: { ...menyatu.b, x0: gl.at(-16).x0 } } }
      const satu = kata.find((w) => w.t.length >= 14 && w.t.length <= 19 && /\d/.test(w.t))
      if (satu) return satu
      const pecah = kata.filter((w) => w.t.length >= 3 && w.t.length <= 12 && /^[A-Z0-9]+$/.test(w.t))
      const gab = pecah.map((w) => w.t).join('')
      if (pecah.length > 1 && gab.length >= 15 && gab.length <= 17 && /\d/.test(gab)) return { t: gab, b: { x0: Math.min(...pecah.map((w) => w.b.x0)), x1: Math.max(...pecah.map((w) => w.b.x1)), y0: Math.min(...pecah.map((w) => w.b.y0)), y1: Math.max(...pecah.map((w) => w.b.y1)) } }
    }
  }
  return null
}

async function kenali(m, k) {
  const { data } = await m.recognize(k, {}, { text: true, blocks: true })
  const garis = (data.blocks || []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines))
  return { garis, teks: garis.length ? garis.map((g) => g.text.trim()) : String(data.text || '').split('\n') }
}
/** Baca ulang satu baris yang diperbesar, hanya dengan huruf yang mungkin ada di NTPN */
async function kenaliBaris(m, k) {
  await m.setParameters({ tessedit_char_whitelist: '0123456789ABCDEFGHIJKLMNOPQRSTUV', tessedit_pageseg_mode: '7' })
  try { return rapiNtpn((await m.recognize(k)).data.text) } finally { await m.setParameters({ tessedit_char_whitelist: '', tessedit_pageseg_mode: '6' }) }
}

/** OCR satu kanvas → { h, sumber:'gambar', ntpn } */
async function ocrKanvas(k, kemajuan) {
  const m = await ambilMesin(kemajuan)
  kemajuan?.('Membaca gambar…')
  const x = k.getContext('2d', { willReadFrequently: true })
  const c = keAbu(x.getImageData(0, 0, k.width, k.height).data, k.width, k.height)
  // OCR memakai versi abu-abu (latar gelap sudah dibalik)
  const abu = kanvas(k.width, k.height), ax = abu.getContext('2d'), citra = ax.createImageData(k.width, k.height)
  for (let i = 0, j = 0; i < c.d.length; i++, j += 4) { citra.data[j] = citra.data[j + 1] = citra.data[j + 2] = c.d[i]; citra.data[j + 3] = 255 }
  ax.putImageData(citra, 0, 0)
  const { garis, teks } = await kenali(m, abu)
  const kn = kataNtpn(garis, c)
  let ntpn = null
  if (kn) {
    const contoh = garis.flatMap((g) => g.words).filter((w) => w.confidence > 70 && !(w.bbox.x0 === kn.b.x0 && w.bbox.y0 === kn.b.y0)).map((w) => ({ teks: w.text.replace(/[.,:]$/, ''), ...w.bbox }))
    const peta = kumpulanBentuk(c, contoh)
    const angka = contoh.filter((w) => /^\d+$/.test(w.teks))
    let r = bacaKode(c, kn.b, [kn.t], peta, baku, 16, angka)
    // tulisan kecil/buram: minta bacaan kedua dari potongan yang diperbesar
    if (!r || r.ragu.length > 5) { const lagi = await kenaliBaris(m, potong(abu, kn.b, { sisi: 1, skala: 2 })); r = bacaKode(c, kn.b, [kn.t, lagi], peta, baku, 16, angka) || r || (lagi.length === 16 ? { teks: lagi, ragu: [...Array(16).keys()] } : null) }
    // sebagian struk (mis. DANA) mencetak NTPN dua kali: sekali lagi sebagai nomor invoice
    const kembar = r && garis.flatMap((g) => g.words).map((w) => ({ t: rapiNtpn(w.text), b: { ...w.bbox } })).find((w) => (w.b.x0 !== kn.b.x0 || w.b.y0 !== kn.b.y0) && w.t.length === 16 && r.teks.length === 16 && [...w.t].filter((h, i) => h === r.teks[i]).length >= 12)
    if (kembar) r = padukanBacaan(r, bacaKode(c, kembar.b, [kembar.t], peta, baku, 16, angka))
    ntpn = { teks: r?.teks || kn.t, ragu: r?.ragu || [...kn.t].map((_, i) => i), gambar: potong(k, kn.b).toDataURL('image/png') }
  }
  tidurkan()
  const h = uraiDokumenPajak(teks)
  if (ntpn) { h.ntpn = ntpn.teks; if (!h.jenis || h.jenis === 'bukti_bayar') { h.jenis = 'bukti_bayar'; h.tanpaNtpn = false } }
  return { h, sumber: 'gambar', ntpn, panjang: teks.join('').length }
}
/** OCR; foto yang tidak terbaca dicoba lagi dengan posisi diputar */
async function ocrSegalaArah(k, kemajuan) {
  let hasil = await ocrKanvas(k, kemajuan)
  for (const d of [90, 270, 180]) { if (hasil.h.jenis) break; const r = await ocrKanvas(putar(k, d), kemajuan); if (r.h.jenis) hasil = r }
  return hasil
}

/* ---------------- Halaman PDF ---------------- */
const kali = (a, b) => [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]]
/** Gambar besar di satu halaman → [{ m: matriks penempatan, w, h piksel }] */
async function gambarHalaman(hal, OPS) {
  const { fnArray, argsArray } = await hal.getOperatorList()
  let m = [1, 0, 0, 1, 0, 0]
  const tumpuk = [], out = []
  fnArray.forEach((fn, i) => {
    const a = argsArray[i]
    if (fn === OPS.save) tumpuk.push(m)
    else if (fn === OPS.restore) m = tumpuk.pop() || m
    else if (fn === OPS.transform) m = kali(m, a)
    else if (fn === OPS.paintFormXObjectBegin) { tumpuk.push(m); if (a[0]) m = kali(m, a[0]) } else if (fn === OPS.paintFormXObjectEnd) m = tumpuk.pop() || m
    else if (fn === OPS.paintImageXObject || fn === OPS.paintInlineImageXObject) { const w = fn === OPS.paintImageXObject ? a[1] : a[0].width, h = fn === OPS.paintImageXObject ? a[2] : a[0].height; if (w >= 300 && h >= 200) out.push({ m, w, h }) }
  })
  return out
}
/** Gambar satu daerah halaman ke kanvas (kotak dalam satuan halaman; tanpa kotak = seluruh halaman) */
async function gambarDaerah(hal, m, lebarAsli) {
  const dasar = hal.getViewport({ scale: 1 })
  let x0 = 0, y0 = 0, x1 = dasar.width, y1 = dasar.height
  if (m) {
    const t = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([u, v]) => dasar.convertToViewportPoint(m[0] * u + m[2] * v + m[4], m[1] * u + m[3] * v + m[5]))
    x0 = Math.max(0, Math.min(...t.map((p) => p[0]))); x1 = Math.min(dasar.width, Math.max(...t.map((p) => p[0])))
    y0 = Math.max(0, Math.min(...t.map((p) => p[1]))); y1 = Math.min(dasar.height, Math.max(...t.map((p) => p[1])))
  }
  const w = x1 - x0, h = y1 - y0
  if (w < 20 || h < 20) return null
  const px = m ? lebarAsli * skalaBaca(lebarAsli) : 1500
  const s = Math.min(px / w, 4200 / h)
  const k = kanvas(Math.round(w * s), Math.round(h * s)), x = k.getContext('2d', { willReadFrequently: true })
  x.fillStyle = '#fff'; x.fillRect(0, 0, k.width, k.height)
  await hal.render({ canvas: k, canvasContext: x, viewport: hal.getViewport({ scale: s, offsetX: -x0 * s, offsetY: -y0 * s }) }).promise
  return k
}
const bedaAngka = (a, b) => (a.length === b.length ? [...a].filter((x, i) => x !== b[i]).length : 99)

async function bacaPdf(file, kemajuan, henti) {
  kemajuan?.('Membaca PDF…')
  const { bacaItemPdf, muatPdfjs } = await import('@/utils/bacaPdf')
  const halaman = await bacaItemPdf(file)
  const lib = await muatPdfjs()
  const tugas = lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false })
  const out = []
  try {
    const dok = await tugas.promise, n = dok.numPages
    for (let i = 1; i <= n; i++) {
      if (henti?.()) break
      const ket = (t) => kemajuan?.(n > 1 ? `Halaman ${i} dari ${n}…` : t)
      ket('Membaca PDF…')
      const teks = teksBaris([halaman[i - 1]]), isi = [], hal = await dok.getPage(i)
      const berteks = teks.join('').length >= 40
      if (berteks) { const h = uraiDokumenPajak(teks); if (h.jenis) isi.push({ h, sumber: 'teks', ntpn: null }) }
      // halaman bukti potong/faktur dan bukti bayar berteks tidak perlu dicari gambarnya
      if (!isi.some((d) => d.h.jenis !== 'ebilling')) {
        const gbr = await gambarHalaman(hal, lib.OPS)
        const daerah = gbr.length && gbr.length <= 6 ? gbr : berteks ? [] : [null]
        for (const g of daerah) {
          const k = await gambarDaerah(hal, g?.m, g?.w)
          if (!k) continue
          const r = await (berteks ? ocrKanvas(k, ket) : ocrSegalaArah(k, ket))
          if (r.h.jenis) isi.push(r)
        }
      }
      // e-billing dan bukti setornya di halaman yang sama: kode billing dari teks PDF lebih pasti daripada hasil OCR
      const eb = isi.filter((d) => d.h.jenis === 'ebilling'), bb = isi.filter((d) => d.h.jenis === 'bukti_bayar' && d.sumber === 'gambar')
      if (eb.length === 1 && bb.length === 1 && eb[0].h.kode_billing !== bb[0].h.kode_billing && (eb[0].h.nominal === bb[0].h.nominal || bedaAngka(eb[0].h.kode_billing, bb[0].h.kode_billing) <= 3)) bb[0].h.kode_billing = eb[0].h.kode_billing
      isi.forEach((d) => out.push({ h: d.h, sumber: d.sumber, ntpn: d.ntpn, halaman: i, jumlahHalaman: n }))
      hal.cleanup()
    }
    // dokumen yang isinya terbagi ke beberapa halaman
    if (!out.length) { const h = uraiDokumenPajak(teksBaris(halaman.slice(0, 3))); if (h.jenis) out.push({ h, sumber: 'teks', ntpn: null, halaman: 1, jumlahHalaman: 1 }) }
  } finally { await tugas.destroy() }
  return out
}

/* ---------------- Pintu masuk ---------------- */
/**
 * file → [{ h: hasil uraiDokumenPajak, sumber: 'teks'|'gambar', ntpn: { teks, ragu:[indeks], gambar }|null, halaman, jumlahHalaman }]
 * Satu berkas bisa berisi banyak dokumen (PDF gabungan). Larik kosong = tidak ada dokumen pajak yang dikenali.
 */
export async function bacaDokumenPajak(file, { kemajuan, henti } = {}) {
  if (/\.pdf$/i.test(file.name || '') || file.type === 'application/pdf') return bacaPdf(file, kemajuan, henti)
  const r = await ocrSegalaArah(await gambarKeKanvas(file), kemajuan)
  return r.h.jenis ? [{ h: r.h, sumber: r.sumber, ntpn: r.ntpn, halaman: 1, jumlahHalaman: 1 }] : []
}
