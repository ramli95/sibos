// Pembantu teks Surat Tugas & SPPD (modul murni)
import { NAMA_HARI, NAMA_BULAN } from './format'

const tgl = (iso) => (iso ? new Date(`${iso}T00:00:00`) : null)
const HARI = (d) => (NAMA_HARI[d.getDay()] === 'Jumat' ? "Jum'at" : NAMA_HARI[d.getDay()])

/** Hari/Tgl: "Sabtu, 5 September 2026" atau "Jum'at - Minggu / 11 s.d 13 September 2026" */
export function hariTanggal(mulai, selesai) {
  const a = tgl(mulai), b = tgl(selesai)
  if (!a) return ''
  const panjang = (d) => `${d.getDate()} ${NAMA_BULAN[d.getMonth()]} ${d.getFullYear()}`
  if (!b || selesai === mulai) return `${HARI(a)}, ${panjang(a)}`
  const rentang = a.getFullYear() !== b.getFullYear() ? `${panjang(a)} s.d ${panjang(b)}`
    : a.getMonth() !== b.getMonth() ? `${a.getDate()} ${NAMA_BULAN[a.getMonth()]} s.d ${panjang(b)}` : `${a.getDate()} s.d ${panjang(b)}`
  return `${HARI(a)} - ${HARI(b)} / ${rentang}`
}
/** Lama perjalanan dalam hari (inklusif) */
export function lamaHari(mulai, selesai) {
  const a = tgl(mulai), b = tgl(selesai || mulai)
  return a && b ? Math.max(1, Math.round((b - a) / 864e5) + 1) : 1
}
/** Nama + gelar dari data pegawai/pejabat */
export const namaGelar = (p) => (p ? [p.gelar_depan, p.nama].filter(Boolean).join(' ') + (p.gelar ? `, ${p.gelar}` : '') : '')
/** "MUHAMMAD WARHAM, S.Ag., M.Pd.I" — huruf besar sebelum gelar */
export const besarNama = (n) => { const s = String(n || ''); const i = s.indexOf(','); return i > 0 ? s.slice(0, i).toUpperCase() + s.slice(i) : s.toUpperCase() }
