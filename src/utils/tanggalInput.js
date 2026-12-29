// Pembantu isian tanggal: membaca tanggal yang diketik, susunan kalender sebulan, dan tanggal acuan
// (tanggal terisi yang paling dekat) supaya kalender isian kosong tidak terbuka di bulan sekarang. Modul murni.
const pad = (n) => String(n).padStart(2, '0')
const iso = (y, m, d) => { const t = new Date(y, m - 1, d); return t.getFullYear() === y && t.getMonth() === m - 1 && t.getDate() === d ? `${y}-${pad(m)}-${pad(d)}` : null }

/** "12/2/2026", "12-02-26", "12022026", "12/2" (tahun acuan) → 'YYYY-MM-DD'; '' bila kosong, null bila bukan tanggal */
export function bacaTanggal(teks, tahun = new Date().getFullYear()) {
  const t = String(teks || '').trim()
  if (!t) return ''
  if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return iso(...t.split('-').map(Number))
  const angka = /^\d{4}(\d{2}|\d{4})?$/.test(t) ? [t.slice(0, 2), t.slice(2, 4), t.slice(4)] : t.split(/[^\d]+/).filter(Boolean)
  if (angka.length < 2 || angka.length > 3) return null
  const y = angka[2] ? Number(angka[2].length === 2 ? `20${angka[2]}` : angka[2]) : tahun
  return y >= 1900 && y <= 2200 ? iso(y, Number(angka[1]), Number(angka[0])) : null
}
export const teksTanggal = (v) => (/^\d{4}-\d{2}-\d{2}/.test(v || '') ? `${v.slice(8, 10)}/${v.slice(5, 7)}/${v.slice(0, 4)}` : '')

/** Kotak kalender (Senin–Minggu), 6 pekan → [{ iso, tgl, luar }] */
export function kotakBulan(tahun, bulan) {
  const awal = (new Date(tahun, bulan, 1).getDay() + 6) % 7
  return Array.from({ length: 42 }, (_, i) => { const d = new Date(tahun, bulan, 1 - awal + i); return { iso: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, tgl: d.getDate(), luar: d.getMonth() !== bulan } })
}
export const geserHari = (v, n) => { const [y, m, d] = v.split('-').map(Number); const t = new Date(y, m - 1, d + n); return `${t.getFullYear()}-${pad(t.getMonth() + 1)}-${pad(t.getDate())}` }

/** Tanggal terisi terdekat dari isian `kunci` menurut urutannya; yang sebelumnya didahulukan → { iso, kunci, label } atau null */
export function tanggalSekitar(b, kunci, urutan) {
  const i = urutan.findIndex(([k]) => k === kunci)
  const ada = ([k, label]) => (b[k] ? { iso: b[k], kunci: k, label } : null)
  return [...urutan.slice(0, Math.max(0, i)).reverse(), ...urutan.slice(i + 1)].map(ada).find(Boolean) || null
}
/** Isian kosong yang bisa dilengkapi tanpa mengubah status: diapit tanggal lain, atau kwitansi setelah lunas → { kunci: iso } */
export function lengkapiTanggal(b, urutan) {
  const hasil = {}
  urutan.forEach(([k], i) => {
    if (b[k]) return
    const sebelum = urutan.slice(0, i).reverse().map(([x]) => b[x]).find(Boolean), sesudah = urutan.slice(i + 1).map(([x]) => b[x]).find(Boolean)
    if (k === 'tgl_kwitansi' ? b.tgl_lunas : k !== 'tgl_lunas' && sesudah) hasil[k] = sebelum || sesudah
  })
  return hasil
}
