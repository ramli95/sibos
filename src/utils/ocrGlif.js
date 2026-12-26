// Pemeriksa huruf demi huruf untuk kode acak (NTPN) hasil OCR.
// OCR biasa menebak dari konteks kata sehingga pada kode acak "4" bisa terbaca "A", "0" terbaca "O", dan seterusnya.
// Di sini tiap huruf NTPN dibandingkan dengan BENTUK huruf yang sama di dokumen itu sendiri (kode billing, nominal,
// NPWP, nama wajib pajak: hurufnya sejenis), jadi tidak bergantung pada tebakan. Modul murni: bekerja pada citra abu-abu.
// citra: { w, h, d: Uint8Array/Uint8ClampedArray abu-abu (0 hitam … 255 putih) }

const GW = 16, GH = 24 // ukuran baku satu glif
// Ambang hasil penalaan pada 216 struk uji (2 struk asli dalam 8 kondisi + 200 struk buatan, 13 jenis huruf):
// tidak ada huruf salah yang lolos tanpa tanda; rata-rata ± 6 huruf ditandai, jauh lebih sedikit pada struk yang memuat nama & alamat.
const SETEL = { rasio: 0.5, ganti: 0.75, nol: 0.06, asing: 0.22, dekat: 1.25, jauh: 0.14 }

/** RGBA → abu-abu; latar gelap dibalik agar tulisan selalu gelap di atas terang */
export function keAbu(rgba, w, h) {
  const d = new Uint8Array(w * h)
  let jml = 0
  for (let i = 0, j = 0; j < d.length; i += 4, j++) { const v = (rgba[i] * 77 + rgba[i + 1] * 150 + rgba[i + 2] * 29) >> 8; d[j] = v; jml += v }
  if (jml / d.length < 110) for (let j = 0; j < d.length; j++) d[j] = 255 - d[j]
  return { w, h, d }
}

/** Ambang gelap–terang di satu kotak (metode Otsu) */
function ambang(c, x0, y0, x1, y1) {
  const hist = new Uint32Array(256)
  let n = 0, jml = 0
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const v = c.d[y * c.w + x]; hist[v]++; n++; jml += v }
  let wB = 0, sB = 0, terbaik = 127, maks = -1
  for (let t = 0; t < 256; t++) {
    wB += hist[t]; if (!wB) continue
    const wF = n - wB; if (!wF) break
    sB += t * hist[t]
    const m = (jml - sB) / wF - sB / wB
    const antar = wB * wF * m * m
    if (antar > maks) { maks = antar; terbaik = t }
  }
  return terbaik
}

/** Belah glif terlebar pada kolom paling sedikit tintanya (dua huruf yang menempel) sampai jumlahnya n */
function belah(c, daftar, n, t) {
  const g = [...daftar]
  while (g.length < n) {
    const k = g.reduce((a, x, i) => (x.x1 - x.x0 > g[a].x1 - g[a].x0 ? i : a), 0), x = g[k], w = x.x1 - x.x0
    if (w < 6) return daftar
    let pos = -1, sedikit = Infinity
    for (let i = Math.floor(x.x0 + w * 0.25); i <= x.x0 + w * 0.75; i++) {
      let tinta = 0
      for (let y = x.y0; y < x.y1; y++) if (c.d[y * c.w + i] <= t) tinta++
      tinta += Math.abs(i - (x.x0 + w / 2)) / w
      if (tinta < sedikit) { sedikit = tinta; pos = i }
    }
    const rapat = (a, b) => { // rapatkan tinggi potongan
      let y0 = x.y1, y1 = x.y0
      for (let y = x.y0; y < x.y1; y++) for (let i = a; i < b; i++) if (c.d[y * c.w + i] <= t) { if (y < y0) y0 = y; if (y + 1 > y1) y1 = y + 1 }
      return { x0: a, x1: b, y0: Math.min(y0, y1 - 1), y1 }
    }
    g.splice(k, 1, rapat(x.x0, pos), rapat(pos, x.x1))
  }
  return g
}

/** Potong satu kata menjadi glif. kotak: { x0, y0, x1, y1 }. Hasil: [{ x0, x1, y0, y1 }] kiri → kanan. n = jumlah huruf yang diharapkan */
export function potongGlif(c, kotak, n = 0) {
  const pad = Math.max(2, Math.round((kotak.y1 - kotak.y0) * 0.12))
  const X0 = Math.max(0, kotak.x0 - pad), X1 = Math.min(c.w, kotak.x1 + pad), Y0 = Math.max(0, kotak.y0 - pad), Y1 = Math.min(c.h, kotak.y1 + pad)
  const w = X1 - X0, h = Y1 - Y0
  if (w < 4 || h < 6) return []
  const t = ambang(c, X0, Y0, X1, Y1)
  const label = new Int32Array(w * h).fill(-1)
  const komp = []
  const antre = new Int32Array(w * h)
  for (let s = 0; s < label.length; s++) {
    if (label[s] !== -1 || c.d[(Y0 + ((s / w) | 0)) * c.w + X0 + (s % w)] > t) continue
    const k = { x0: w, x1: 0, y0: h, y1: 0, n: 0 }
    let a = 0, b = 0
    antre[b++] = s; label[s] = komp.length
    while (a < b) {
      const p = antre[a++], px = p % w, py = (p / w) | 0
      k.n++; if (px < k.x0) k.x0 = px; if (px > k.x1) k.x1 = px; if (py < k.y0) k.y0 = py; if (py > k.y1) k.y1 = py
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = px + dx, ny = py + dy
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue
        const q = ny * w + nx
        if (label[q] !== -1 || c.d[(Y0 + ny) * c.w + X0 + nx] > t) continue
        label[q] = komp.length; antre[b++] = q
      }
    }
    komp.push(k)
  }
  const tinggi = Math.max(0, ...komp.map((k) => k.y1 - k.y0 + 1))
  // buang bintik; gabungkan bagian yang bertumpuk mendatar (titik huruf i, huruf patah)
  const isi = komp.filter((k) => k.y1 - k.y0 + 1 >= tinggi * 0.25 || k.n > tinggi).sort((a, b) => a.x0 - b.x0)
  const gab = []
  for (const k of isi) {
    const p = gab.at(-1)
    const tumpuk = p ? Math.min(p.x1, k.x1) - Math.max(p.x0, k.x0) + 1 : 0
    if (p && tumpuk > 0.5 * Math.min(p.x1 - p.x0 + 1, k.x1 - k.x0 + 1)) { p.x0 = Math.min(p.x0, k.x0); p.x1 = Math.max(p.x1, k.x1); p.y0 = Math.min(p.y0, k.y0); p.y1 = Math.max(p.y1, k.y1) } else gab.push({ ...k })
  }
  const hasil = gab.map((k) => ({ x0: X0 + k.x0, x1: X0 + k.x1 + 1, y0: Y0 + k.y0, y1: Y0 + k.y1 + 1 }))
  return n && hasil.length >= n - 3 && hasil.length < n ? belah(c, hasil, n, t) : hasil
}

/** Bentuk baku satu glif: abu-abu dinormalkan ke GW×GH + rasio lebar/tinggi */
function bentuk(c, g) {
  const w = g.x1 - g.x0, h = g.y1 - g.y0
  let min = 255, maks = 0
  for (let y = g.y0; y < g.y1; y++) for (let x = g.x0; x < g.x1; x++) { const v = c.d[y * c.w + x]; if (v < min) min = v; if (v > maks) maks = v }
  const rent = Math.max(1, maks - min)
  const px = new Float32Array(GW * GH)
  for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) {
    const sx = Math.min(w - 1, Math.max(0, (i + 0.5) * w / GW - 0.5)), sy = Math.min(h - 1, Math.max(0, (j + 0.5) * h / GH - 0.5))
    const x = sx | 0, y = sy | 0, fx = sx - x, fy = sy - y
    const at = (xx, yy) => c.d[(g.y0 + Math.min(h - 1, yy)) * c.w + g.x0 + Math.min(w - 1, xx)]
    const v = (at(x, y) * (1 - fx) + at(x + 1, y) * fx) * (1 - fy) + (at(x, y + 1) * (1 - fx) + at(x + 1, y + 1) * fx) * fy
    px[j * GW + i] = (maks - v) / rent
  }
  return { px, rasio: w / h }
}
function jarak(a, b) {
  let s = 0
  for (let i = 0; i < a.px.length; i++) s += Math.abs(a.px[i] - b.px[i])
  return s / a.px.length + Math.abs(a.rasio - b.rasio) * SETEL.rasio
}

/**
 * Kumpulan contoh bentuk huruf dari kata-kata yang sudah pasti (kata: [{ teks, x0, y0, x1, y1 }]).
 * Hanya kata yang jumlah potongannya sama dengan jumlah hurufnya yang dipakai.
 */
export function kumpulanBentuk(c, kata) {
  const peta = new Map()
  for (const k of kata) {
    const teks = String(k.teks).replace(/[^A-Z0-9]/g, '')
    if (!teks || teks.length !== String(k.teks).length) continue
    const g = potongGlif(c, k)
    if (g.length !== teks.length) continue
    g.forEach((x, i) => { const a = peta.get(teks[i]) || []; if (a.length < 6) { a.push(bentuk(c, x)); peta.set(teks[i], a) } })
  }
  return peta
}

// Huruf yang bentuknya mirip dan sering tertukar
const MIRIP = ['4A', '0ODQ', '1ILT7', '5S', '8B3', '2Z7', '6G', '9G', 'UV', 'CG', 'EF', 'PF', 'KX', 'HN', 'MN', 'VY', '9S', '3J']
const kerabat = (ch) => new Set(MIRIP.filter((m) => m.includes(ch)).join('').split('').filter((x) => x !== ch))

/**
 * Periksa ulang kode hasil OCR. kotak = kotak kata kode di citra; peta = kumpulanBentuk().
 * Hasil: { teks, ragu: [indeks huruf yang perlu dicocokkan mata], koreksi: [{ i, dari, jadi }] }
 */
export function periksaKode(c, kotak, kode, peta) {
  const huruf = kode.split('')
  const g = potongGlif(c, kotak, huruf.length)
  const ragu = new Set(), koreksi = []
  if (g.length !== huruf.length) return { teks: kode, ragu: huruf.map((_, i) => i).filter((i) => kerabat(huruf[i]).size), koreksi, terpotong: g.length }
  const rinci = []
  const hasil = huruf.map((ch, i) => {
    const b = bentuk(c, g[i])
    const nilai = new Map()
    for (const [k, daftar] of peta) nilai.set(k, Math.min(...daftar.map((x) => jarak(b, x))))
    const urut = [...nilai.entries()].filter(([k]) => k !== ch).sort((x, y) => x[1] - y[1])
    const mirip = kerabat(ch)
    const sendiri = nilai.get(ch) ?? null
    const [lawan, dL] = urut[0] || [null, Infinity]
    rinci.push({ ch, sendiri, lawan, dL })
    const ganti = () => { koreksi.push({ i, dari: ch, jadi: lawan }); ragu.add(i); return lawan }
    if (sendiri == null) { // tidak ada contoh huruf ini di dokumen
      if (dL < SETEL.nol) return ganti()
      if (mirip.size && dL < SETEL.asing) ragu.add(i)
      return ch
    }
    if (dL < 0.1 && dL < sendiri * SETEL.ganti) return ganti()
    if (dL < sendiri * SETEL.dekat || sendiri > SETEL.jauh) ragu.add(i)
    return ch
  })
  return { teks: hasil.join(''), ragu: [...ragu].sort((a, b) => a - b), koreksi, rinci }
}

/**
 * Baca ulang kode dari bentuk hurufnya bila panjang hasil OCR tidak sesuai (mis. satu huruf terbaca dua).
 * n = jumlah huruf seharusnya. Hasil sama dengan periksaKode, atau null bila potongannya tidak tepat n.
 */
export function bacaGlif(c, kotak, n, peta, ocr = '') {
  const g = potongGlif(c, kotak, n)
  if (g.length !== n || !peta.size) return null
  const ragu = []
  // sejajarkan dengan hasil OCR dari kiri dan dari kanan (sisipan hanya di satu tempat)
  const kiri = (i) => ocr[i], kanan = (i) => ocr[ocr.length - n + i]
  const teks = g.map((x, i) => {
    const b = bentuk(c, x)
    const urut = [...peta].map(([k, d]) => [k, Math.min(...d.map((y) => jarak(b, y)))]).sort((p, q) => p[1] - q[1])
    const [k1, d1] = urut[0], d2 = urut[1]?.[1] ?? 1
    const saran = [kiri(i), kanan(i)].filter(Boolean)
    // huruf yang tak punya contoh di dokumen (mis. F, H, V): pakai tebakan OCR
    const tanpaContoh = saran.find((s) => !peta.has(s))
    const pilih = d1 < 0.1 || !tanpaContoh ? k1 : tanpaContoh
    // daerah tempat OCR berselisih jumlah huruf selalu ditandai untuk dicocokkan mata
    if (pilih !== k1 || kiri(i) !== kanan(i) || d1 > 0.08 || d2 < d1 * 1.25 || !saran.includes(pilih)) ragu.push(i)
    return pilih
  }).join('')
  return { teks, ragu, koreksi: [] }
}
