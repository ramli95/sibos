// Nomor Buku Kas (BNU): pengguna cukup mengetik angka; awalan "BNU" ditambahkan sistem.
// Satu transaksi = satu BNU (disimpan untuk setiap kelompok rekening agar BKU tetap per rekening seperti ARKAS).
// Bila satu transaksi di ARKAS tercatat dalam beberapa nomor bukti (mis. gaji 5 orang), ditulis "BNU 16–20" atau "BNU 28, 31".
export const angkaBnu = (v) => String(v || '').replace(/^\s*BNU\s*/i, '').trim()

/** "BNU 16–20, 22" → [16, 17, 18, 19, 20, 22] */
export function uraiBnu(v) {
  const h = new Set()
  for (const m of String(v || '').matchAll(/(\d+)(?:\s*[-–]\s*(?:BNU\s*)?(\d+))?/gi)) {
    const a = Number(m[1]), z = m[2] ? Number(m[2]) : a
    if (z >= a && z - a <= 60) for (let i = a; i <= z; i++) h.add(i); else { h.add(a); h.add(z) }
  }
  return [...h].filter(Boolean).sort((a, b) => a - b)
}
/** [16, 17, 18, 19, 20, 22] → "BNU 16–20, 22" (dua digit seperti cetakan ARKAS) */
export function teksBnu(daftar) {
  const n = [...new Set(daftar)].filter(Boolean).sort((a, b) => a - b), d2 = (x) => String(x).padStart(2, '0'), r = []
  n.forEach((x) => { const a = r.at(-1); if (a && x === a[1] + 1) a[1] = x; else r.push([x, x]) })
  return n.length ? `BNU ${r.map(([a, z]) => (a === z ? d2(a) : z === a + 1 ? `${d2(a)}, ${d2(z)}` : `${d2(a)}–${d2(z)}`)).join(', ')}` : ''
}

/** BNU terbesar yang sudah dipakai transaksi lain → { maks, lebar } (lebar = jumlah digit, untuk nol di depan) */
export function bnuTerakhir(daftar, kecualiId) {
  let maks = 0, lebar = 0
  ;(daftar || []).filter((x) => x.id !== kecualiId).forEach((x) => Object.values(x.bnu || {}).forEach((v) => {
    const a = angkaBnu(v), n = uraiBnu(a).at(-1) || 0
    if (n && n >= maks) { maks = n; lebar = (a.match(/\d+/g) || ['']).at(-1).length }
  }))
  return { maks, lebar }
}

/** Isian pengguna: angka, atau rentang/daftar nomor ("16-20", "28, 31"); huruf dibuang */
export const isianBnu = (v) => angkaBnu(v).replace(/[^\d,\s–-]/g, '').replace(/^[\s,–-]+/, '')
/** Isi semua kunci kelompok dengan BNU yang sama */
export function bnuSemua(kunci, isi) {
  const a = isianBnu(isi)
  return Object.fromEntries(kunci.map((k) => [k, a ? `BNU ${a}` : '']))
}

/** Item dipindah ke uraian lain: BNU yang sudah ada ikut pindah ke kelompok rekening yang baru (hanya bila transaksinya memakai satu BNU) */
export function bnuIkutItem(bnu, kunci) {
  const ada = [...new Set(Object.values(bnu || {}).map(angkaBnu).filter(Boolean))]
  return ada.length === 1 && kunci.some((k) => !bnu[k]) ? bnuSemua(kunci, ada[0]) : bnu || {}
}

export const bnuBerikut = ({ maks, lebar }) => (maks ? String(maks + 1).padStart(lebar, '0') : '')

/** Usulan BNU otomatis: nomor berikutnya hanya untuk transaksi terbaru. Transaksi lama yang belum ber-BNU dibiarkan kosong (nomornya sudah ada di ARKAS) */
export function bnuUsulan(daftar, id, tanggal) {
  if (tanggal && (daftar || []).some((x) => x.id !== id && x.tgl_lunas > tanggal)) return ''
  return bnuBerikut(bnuTerakhir(daftar, id))
}
