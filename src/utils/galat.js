// Galat yang tidak tertangani: dicatat ke Log Aktivitas (paling banyak 5 per sesi) agar bisa ditelusuri, dan
// berkas halaman versi lama yang sudah tidak ada (sesudah SIBOS diperbarui) diatasi dengan memuat ulang sekali.
import { catatAktivitas } from '@/services/log'

const POLA_BERKAS = /dynamically imported module|importing a module script failed|error loading dynamically|unable to preload css|loading (css )?chunk/i
export const galatBerkas = (e) => POLA_BERKAS.test(String(e?.message || e || ''))

/** Galat yang membuat halaman tidak tampil (penyiapan/penggambaran), bukan galat saat menekan tombol. info dari Vue: teks (pengembangan) atau kode (tayang) */
export const galatHalaman = (info) => /setup function|render function|component update|runtime-(0|1|15)$/.test(String(info || ''))

const tercatat = new Set()
export function catatGalat(e, tempat = '') {
  console.error(e)
  const pesan = String(e?.message || e || '').slice(0, 200), kunci = `${tempat}|${pesan}`
  if (!pesan || tercatat.has(kunci) || tercatat.size >= 5) return
  tercatat.add(kunci)
  catatAktivitas('galat', `Galat di ${tempat || 'SIBOS'}: ${pesan}`, { sesudah: { jejak: String(e?.stack || '').slice(0, 600) } }).catch(() => {})
}

const KUNCI = 'sibos.muatUlangVersi'
/** Muat ulang sekali ke halaman tujuan. false bila baru saja dilakukan (supaya tidak berputar) atau sedang luring */
export function muatUlangVersi(tujuan = '') {
  if (navigator.onLine === false) return false
  try {
    if (Date.now() - Number(sessionStorage.getItem(KUNCI) || 0) < 60000) return false
    sessionStorage.setItem(KUNCI, String(Date.now()))
  } catch { return false }
  if (tujuan) location.hash = `#${tujuan}`
  location.reload()
  return true
}
