// Jurnal Dana BOS di Google Sheets: dikirim ke Penghubung Apps Script (aksi 'jurnal', v15+; lembar Rekanan & SIPLah butuh v17) dan statusnya disimpan di
// sekolah/jurnal_<tahun> { id_spreadsheet, url, nama, waktu, sidik, jumlah, otomatis } agar terlihat dari perangkat mana pun.
import { panggilPenghubung } from './penghubung'
import { muatSatu, simpanSatu } from './catatan'
import { susunJurnal, sidikJurnal } from '@/utils/jurnal'

export const muatInfoJurnal = (tahun) => muatSatu('sekolah', `jurnal_${tahun}`).catch(() => null)
export const simpanInfoJurnal = (tahun, info, ket = '') => simpanSatu('sekolah', `jurnal_${tahun}`, info, ket)

/** Jurnal dari isi store yang sedang dimuat (tahun yang sama) */
export function jurnalDariStore({ kas, belanja, rkas }) {
  const j = susunJurnal({ tahun: kas.tahun, belanja: belanja.daftar, kas: kas.kas, kewajiban: kas.kewajiban, uraian: rkas.uraian, pagu: rkas.versiBerlaku?.pagu, aturan: kas.aturan })
  return { j, sidik: sidikJurnal(j) }
}

export async function kirimJurnal(tahun, j, sidik, info = {}) {
  // v17 menulis daftar 'lembar' (urut); v15–16 hanya membaca simakda/tax/ototax/ketentuan
  const lembar = [j.simakda, j.tax, j.ototax, j.ketentuan, j.rekanan, j.transaksiRekanan, j.siplah].filter(Boolean)
  const h = await panggilPenghubung('jurnal', { tahun, simakda: j.simakda, tax: j.tax, ototax: j.ototax, ketentuan: j.ketentuan, lembar })
  if (!h.url) throw new Error('Penghubung belum mendukung jurnal. Perbarui Kode.gs ke versi 17 lalu Terapkan → Kelola deployment → Versi baru.')
  const baru = { ...info, tahun, versi_penghubung: Number(h.versi) || 15, id_spreadsheet: h.id, url: h.url, nama: h.nama, waktu: new Date().toISOString(), sidik, jumlah: j.jumlah, otomatis: info.otomatis ?? true }
  delete baru.id
  delete baru.diperbarui
  delete baru.diperbarui_oleh
  await simpanInfoJurnal(tahun, baru) // tanpa log agar log aktivitas tidak penuh oleh pembaruan otomatis
  return baru
}
