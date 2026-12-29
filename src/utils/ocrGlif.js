// Pemeriksa huruf demi huruf untuk kode acak (NTPN) hasil OCR.
// OCR biasa menebak dari konteks kata sehingga pada kode acak "4" bisa terbaca "A", "0" terbaca "O", dan seterusnya.
// Di sini tiap huruf NTPN dibandingkan dengan BENTUK huruf dari dua sumber, jadi tidak bergantung pada tebakan:
//   1. huruf yang sama di dokumen itu sendiri (kode billing, nominal, NPWP, nama wajib pajak: hurufnya sejenis);
//   2. kumpulan huruf baku (hurufBaku.js): jenis huruf wondr BNI, BRImo, dan huruf umum — dipilih yang paling mirip dokumen.
// Modul murni: bekerja pada citra abu-abu.
// citra: { w, h, d: Uint8Array/Uint8ClampedArray abu-abu (0 hitam … 255 putih) }

const GW = 16, GH = 24 // ukuran baku satu glif
// Ambang hasil penalaan pada 44 bukti setor asli (BNI, BRI, Bank Sulselbar, KB, CIMB) + 216 struk buatan dengan 13 jenis huruf.
// Pada bukti wondr BNI diuji dengan huruf dari struk itu sendiri dikeluarkan dulu dari kumpulan: 38 dari 38 NTPN tepat.
// Tidak ada huruf salah yang lolos tanpa tanda, juga bila jenis hurufnya tidak ada di kumpulan; rata-rata ± 1 huruf ditandai.
const SETEL = { rasio: 0.5, set: 3, dokumen: 0.06, banding: 1.12, pasti: 0.055, maks: 0.2, nolO: 1.25, ikut: 1.35, celah: 0.22 }

// NTPN: 5 huruf pertama selalu 0–9 atau A–F, sisanya 0–9 atau A–V (tidak pernah W, X, Y, Z)
const HURUF = '0123456789ABCDEFGHIJKLMNOPQRSTUV'
export const hurufNtpn = (i) => (i < 5 ? HURUF.slice(0, 16) : HURUF)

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
export function bentuk(c, g) {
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

/** Buka kumpulan huruf baku: { nama: base64 } → [{ nama, m: Map(huruf → bentuk) }] */
export function bukaBaku(kumpulan) {
  return Object.entries(kumpulan).map(([nama, b64]) => {
    const b = Uint8Array.from(atob(b64), (x) => x.charCodeAt(0)), m = new Map(), n = GW * GH / 2 + 1
    ;[...HURUF].forEach((h, i) => {
      const o = i * n
      if (!b[o]) return // huruf ini tidak ada contohnya
      const px = new Float32Array(GW * GH)
      for (let k = 0; k < px.length; k++) { const v = b[o + 1 + (k >> 1)]; px[k] = (k & 1 ? v & 15 : v >> 4) / 15 }
      m.set(h, { px, rasio: b[o] / 100 })
    })
    return { nama, m }
  })
}
/** Kebalikan bukaBaku untuk satu jenis huruf (dipakai saat menyusun hurufBaku.js) */
export function kemasBaku(m) {
  const n = GW * GH / 2 + 1, b = new Uint8Array(HURUF.length * n)
  ;[...HURUF].forEach((h, i) => {
    const x = m.get(h); if (!x) return
    b[i * n] = Math.max(1, Math.min(255, Math.round(x.rasio * 100)))
    x.px.forEach((v, k) => { b[i * n + 1 + (k >> 1)] |= Math.round(Math.max(0, Math.min(1, v)) * 15) << (k & 1 ? 0 : 4) })
  })
  let s = ''; b.forEach((v) => { s += String.fromCharCode(v) })
  return btoa(s)
}

/** Lebar/tinggi angka 0 pada tulisan setinggi `tinggi` (dari kata yang isinya angka saja) → untuk membedakan O dari 0 */
export function rasioNol(c, kata, tinggi) {
  const out = []
  for (const k of kata) {
    if (!/^\d*0\d*$/.test(k.teks)) continue
    const g = potongGlif(c, k)
    if (g.length !== k.teks.length) continue
    g.forEach((x, i) => { const h = x.y1 - x.y0; if (k.teks[i] === '0' && Math.abs(h - tinggi) <= Math.max(1, tinggi * 0.12)) out.push((x.x1 - x.x0) / h) })
  }
  return out.sort((a, b) => a - b)
}
/** O hampir selalu lebih lebar daripada 0 di jenis huruf yang sama. Hasil: 'O' | '0' | '' (tidak bisa dipastikan) */
export function nolAtauO(rasio, nol) {
  if (nol.length < 4 || nol.at(-1) > nol[0] * 1.2) return ''
  const t = nol[nol.length >> 1]
  return rasio > t * 1.2 ? 'O' : rasio < t * 1.08 ? '0' : ''
}
/** Kode yang tercetak dua kali di dokumen yang sama: huruf yang sama di keduanya dan yakin di salah satunya tidak perlu dicocokkan lagi */
export function padukanBacaan(a, b) {
  if (!a || !b || a.teks.length !== b.teks.length) return a || b
  const A = new Set(a.ragu), B = new Set(b.ragu), ragu = []
  const teks = [...a.teks].map((h, i) => {
    if (h === b.teks[i]) { if (A.has(i) && B.has(i)) ragu.push(i); return h }
    ragu.push(i)
    return A.has(i) && !B.has(i) ? b.teks[i] : h
  }).join('')
  return { teks, ragu }
}

const terdekat = (b, daftar) => Math.min(...daftar.map((x) => jarak(b, x)))

/** Sejajarkan hasil OCR (bisa kelebihan/kekurangan huruf) dengan n potongan huruf → larik n berisi huruf atau '' */
function sejajarkan(teks, n, biaya) {
  if (teks.length === n) return [...teks]
  const m = teks.length, D = Array.from({ length: n + 1 }, () => new Float64Array(m + 1).fill(Infinity)), dari = Array.from({ length: n + 1 }, () => new Uint8Array(m + 1))
  D[0][0] = 0
  for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) {
    if (i && j && D[i - 1][j - 1] + biaya(i - 1, teks[j - 1]) < D[i][j]) { D[i][j] = D[i - 1][j - 1] + biaya(i - 1, teks[j - 1]); dari[i][j] = 1 }
    if (i && D[i - 1][j] + SETEL.celah < D[i][j]) { D[i][j] = D[i - 1][j] + SETEL.celah; dari[i][j] = 2 }
    if (j && D[i][j - 1] + SETEL.celah < D[i][j]) { D[i][j] = D[i][j - 1] + SETEL.celah; dari[i][j] = 3 }
  }
  const out = Array(n).fill('')
  for (let i = n, j = m; i || j;) { const d = dari[i][j]; if (d === 1) { out[i - 1] = teks[j - 1]; i--; j-- } else if (d === 2) i--; else j-- }
  return out
}

/**
 * Baca NTPN dari bentuk hurufnya. kotak = kotak kata di citra; bacaan = hasil OCR (satu atau beberapa bacaan);
 * peta = kumpulanBentuk(); baku = bukaBaku(). Hasil: { teks, ragu: [indeks huruf yang perlu dicocokkan mata] },
 * atau null bila potongan hurufnya tidak tepat n. nol = daftar kata berangka saja (rasioNol) untuk memastikan O atau 0.
 */
export function bacaKode(c, kotak, bacaan, peta, baku = [], n = 16, angka = []) {
  const g = potongGlif(c, kotak, n)
  if (g.length !== n) return null
  const f = g.map((x) => bentuk(c, x))
  const tinggi = g.map((x) => x.y1 - x.y0).sort((a, b) => a - b)[g.length >> 1], nol = rasioNol(c, angka, tinggi)
  // jenis huruf baku yang paling mirip huruf-huruf pasti di dokumen ini
  const set = baku.map((s) => {
    let j = 0, k = 0
    for (const [h, d] of peta) if (s.m.has(h)) { j += Math.min(...d.map((x) => jarak(x, s.m.get(h)))); k++ }
    return { m: s.m, r: k ? j / k : 9 }
  }).sort((a, b) => a.r - b.r).slice(0, SETEL.set)
  const semua = f.map((b, i) => {
    const izin = hurufNtpn(i), dok = new Map(), umum = new Map()
    for (const h of izin) {
      if (peta.has(h)) dok.set(h, terdekat(b, peta.get(h)))
      const d = Math.min(9, ...set.filter((s) => s.m.has(h)).map((s) => jarak(b, s.m.get(h))))
      umum.set(h, d < 9 ? d : dok.get(h) ?? 9)
    }
    return { dok, umum }
  })
  const saran = bacaan.filter((t) => t && Math.abs(t.length - n) <= 3).map((t) => sejajarkan(t, n, (i, h) => semua[i].umum.get(h) ?? 0.6))
  const ragu = []
  const teks = semua.map(({ dok, umum }, i) => {
    const urut = (m) => [...m].sort((a, b) => a[1] - b[1])
    const U = urut(umum), [A, dA] = U[0], beda = U[1][1] / Math.max(dA, 1e-3)
    const K = urut(dok), [B, dB] = K[0] || ['', 9], dokA = dok.get(A)
    const ocr = [...new Set(saran.map((s) => s[i]).filter((h) => umum.has(h)))]
    let hasil = A, yakin
    if (dB < SETEL.dokumen && B === A) yakin = beda >= 1.03
    else if (dB < SETEL.dokumen && dokA != null && (K[1]?.[1] ?? 9) > dB * 1.6) { hasil = B; yakin = false }
    else if (ocr.length === 1 && ocr[0] === A) yakin = beda >= SETEL.banding && (dokA == null ? dB >= 0.03 : A === B || dokA < dB * 1.15)
    else yakin = dA < SETEL.pasti && beda >= 1.6
    if (dA > SETEL.maks) yakin = false
    if ('0O'.includes(hasil) && Math.max(umum.get('0'), umum.get('O') ?? 9) < dA * SETEL.nolO) yakin = false
    if (!yakin) {
      ragu.push(i)
      // beda pendapat: utamakan huruf hasil OCR yang bentuknya paling dekat (dibanding huruf dokumen itu sendiri bila ada contohnya)
      const nilai = ocr.every((h) => dok.has(h)) ? dok : umum
      const c1 = ocr.map((h) => [h, nilai.get(h)]).sort((a, b) => a[1] - b[1])[0]
      if (c1 && umum.get(c1[0]) < dA * SETEL.ikut) hasil = c1[0]
    }
    // O atau 0: lebarnya dibandingkan dengan angka 0 lain di dokumen yang sama
    const pasti = '0O'.includes(hasil) && hurufNtpn(i).includes('O') ? nolAtauO(f[i].rasio, nol) : ''
    if (pasti) { hasil = pasti; if (ragu.at(-1) === i) ragu.pop() }
    return hasil
  }).join('')
  return { teks, ragu }
}
