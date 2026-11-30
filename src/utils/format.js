// Format standar SIBOS
const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember']
export const NAMA_BULAN = BULAN

const keTanggal = (t) => (t?.toDate ? t.toDate() : t instanceof Date ? t : t ? new Date(t) : null)

/** Rp2.510.000 (penulisan EYD: tanpa spasi; selalu angka utuh, tidak pernah disingkat) */
export function rupiah(n, { tanpaRp = false } = {}) {
  const s = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(Math.round(Number(n) || 0))
  return tanpaRp ? s : `Rp${s}`
}

/** 31 Oktober 2026 (dokumen) */
export function tanggalPanjang(t) {
  const d = keTanggal(t)
  return d ? `${d.getDate()} ${BULAN[d.getMonth()]} ${d.getFullYear()}` : ''
}

/** 31/10/2026 (tabel) */
export function tanggalPendek(t) {
  const d = keTanggal(t)
  if (!d) return ''
  const dd = String(d.getDate()).padStart(2, '0')
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  return `${dd}/${mm}/${d.getFullYear()}`
}

/** Filter bawaan: mundur 90 hari dari hari ini */
export function rentangBawaan(hari = 90) {
  const sampai = new Date()
  const dari = new Date()
  dari.setDate(dari.getDate() - hari)
  return { dari, sampai }
}

export function formatWaktuRelatif(t) {
  const d = keTanggal(t)
  if (!d) return ''
  const detik = Math.round((Date.now() - d.getTime()) / 1000)
  if (detik < 60) return 'baru saja'
  if (detik < 3600) return `${Math.floor(detik / 60)} menit lalu`
  if (detik < 86400) return `${Math.floor(detik / 3600)} jam lalu`
  if (detik < 172800) return 'kemarin'
  return tanggalPendek(d)
}

/** Ucapan sesuai jam WITA */
export function sapaan() {
  const jam = Number(new Intl.DateTimeFormat('id-ID', { hour: 'numeric', hourCycle: 'h23', timeZone: 'Asia/Makassar' }).format(new Date()))
  if (jam < 11) return 'Selamat pagi'
  if (jam < 15) return 'Selamat siang'
  if (jam < 18) return 'Selamat sore'
  return 'Selamat malam'
}

/** Dulu "Rp 1,18 M"; kini selalu angka utuh (Rp1.180.000.000) sesuai permintaan pengguna. */
export const rupiahRingkas = (n) => rupiah(n)

/** Label sumbu grafik saja (bukan nilai): 1,2 M · 500 jt · 750 rb */
export function angkaSumbu(n) {
  const x = Math.round(Number(n) || 0)
  const a = Math.abs(x)
  const f = (v, d) => new Intl.NumberFormat('id-ID', { maximumFractionDigits: d }).format(v)
  if (a >= 1e9) return `${f(x / 1e9, 2)} M`
  if (a >= 1e6) return `${f(x / 1e6, 1)} jt`
  if (a >= 1e3) return `${f(x / 1e3, 0)} rb`
  return f(x, 0)
}

/** 14,42% */
export const persen = (n, d = 2) => `${new Intl.NumberFormat('id-ID', { minimumFractionDigits: d, maximumFractionDigits: d }).format(Number(n) || 0)}%`

/* ---------------- Dokumen SPJ ---------------- */

const SATUAN = ['', 'satu', 'dua', 'tiga', 'empat', 'lima', 'enam', 'tujuh', 'delapan', 'sembilan', 'sepuluh', 'sebelas']
function eja(n) {
  n = Math.floor(n)
  if (n < 12) return SATUAN[n]
  if (n < 20) return `${eja(n - 10)} belas`
  if (n < 100) return `${eja(n / 10)} puluh${n % 10 ? ' ' + eja(n % 10) : ''}`
  if (n < 200) return `seratus${n - 100 ? ' ' + eja(n - 100) : ''}`
  if (n < 1000) return `${eja(n / 100)} ratus${n % 100 ? ' ' + eja(n % 100) : ''}`
  if (n < 2000) return `seribu${n - 1000 ? ' ' + eja(n - 1000) : ''}`
  if (n < 1e6) return `${eja(n / 1000)} ribu${n % 1000 ? ' ' + eja(n % 1000) : ''}`
  if (n < 1e9) return `${eja(n / 1e6)} juta${n % 1e6 ? ' ' + eja(n % 1e6) : ''}`
  if (n < 1e12) return `${eja(n / 1e9)} miliar${n % 1e9 ? ' ' + eja(n % 1e9) : ''}`
  return `${eja(n / 1e12)} triliun${n % 1e12 ? ' ' + eja(n % 1e12) : ''}`
}

/** 2510000 → "Dua juta lima ratus sepuluh ribu rupiah" */
export function terbilang(n, { rupiah: pakaiRupiah = true } = {}) {
  const x = Math.round(Math.abs(Number(n) || 0))
  const s = x === 0 ? 'nol' : eja(x)
  const t = `${Number(n) < 0 ? 'minus ' : ''}${s}${pakaiRupiah ? ' rupiah' : ''}`
  return t.charAt(0).toUpperCase() + t.slice(1)
}

/** Angka kecil dalam kata: 3 → "tiga" */
export const kata = (n) => (Number(n) ? eja(Number(n)) : 'nol')

const ROMAWI = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII']
/** Bulan 1–12 → Romawi */
export const romawi = (bulan) => ROMAWI[(Number(bulan) || 1) - 1]

export const NAMA_HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu']

/** 'yyyy-mm-dd' → Date lokal (tanpa geser zona waktu) */
export function dariIso(s) {
  if (!s) return null
  if (s instanceof Date) return s
  const [y, m, d] = String(s).slice(0, 10).split('-').map(Number)
  return y ? new Date(y, (m || 1) - 1, d || 1) : null
}

/** Date → 'yyyy-mm-dd' (zona lokal) */
export function keIso(d = new Date()) {
  const x = d instanceof Date ? d : new Date(d)
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`
}

/** "Sabtu tanggal tiga puluh satu bulan Oktober tahun dua ribu dua puluh enam" (berita acara) */
export function tanggalKata(iso) {
  const d = dariIso(iso)
  if (!d) return '……'
  return `${NAMA_HARI[d.getDay()]} tanggal ${eja(d.getDate())} bulan ${BULAN[d.getMonth()]} tahun ${eja(d.getFullYear())}`
}

/** 1250000 → "1.250.000" (pemisah ribuan titik, desimal koma) */
export const angka = (n, d = 0) => (Number(n) || 0).toLocaleString('id-ID', { maximumFractionDigits: d })
