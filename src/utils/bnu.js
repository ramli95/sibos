// Nomor Buku Kas (BNU): pengguna cukup mengetik angka; awalan "BNU" ditambahkan sistem.
// Satu transaksi = satu BNU (disimpan untuk setiap kelompok rekening agar BKU tetap per rekening seperti ARKAS).
export const angkaBnu = (v) => String(v || '').replace(/^\s*BNU\s*/i, '').trim()

/** BNU terbesar yang sudah dipakai transaksi lain → { maks, lebar } (lebar = jumlah digit, untuk nol di depan) */
export function bnuTerakhir(daftar, kecualiId) {
  let maks = 0, lebar = 0
  ;(daftar || []).filter((x) => x.id !== kecualiId).forEach((x) => Object.values(x.bnu || {}).forEach((v) => {
    const a = angkaBnu(v)
    if (/^\d+$/.test(a) && Number(a) >= maks) { maks = Number(a); lebar = a.length }
  }))
  return { maks, lebar }
}

/** Isi semua kunci kelompok dengan satu BNU */
export function bnuSemua(kunci, angka) {
  const a = String(angka || '').replace(/\D/g, '')
  return Object.fromEntries(kunci.map((k) => [k, a ? `BNU ${a}` : '']))
}

export const bnuBerikut = ({ maks, lebar }) => (maks ? String(maks + 1).padStart(lebar, '0') : '')
