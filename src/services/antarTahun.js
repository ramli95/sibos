// Data perbandingan antar tahun: RKAS berlaku, belanja Lunas, dan riwayat (impor/isian) tiap tahun anggaran.
// Dipakai Laporan → Realisasi → Antar Tahun dan grafik di Pusat Cetak.
import { muatDaftarVersi, muatUraian } from './rkas'
import { muatDaftarBelanja } from './belanja'
import { muatSatu } from './catatan'
import { itemLunas } from '@/utils/laporan'
import { ringkasTahun } from '@/utils/antarTahun'

/** belanja: store belanja (tahun yang sedang dibuka tidak dimuat ulang) → { tahun, riwayat, versi, ringkas } */
export async function muatTahunBanding(t, belanja) {
  const [versi, riwayat] = await Promise.all([muatDaftarVersi(t).catch(() => []), muatSatu('sekolah', `riwayat_${t}`).catch(() => null)])
  const v = versi.filter((x) => !x.draf), pilih = v.find((x) => x.berlaku) || v.at(-1) || null
  const uraian = pilih ? await muatUraian(pilih.id).catch(() => []) : []
  const daftar = t === belanja.tahun && belanja.daftar.length ? belanja.daftar : await muatDaftarBelanja(t).catch(() => [])
  return { tahun: t, riwayat, versi: pilih, ringkas: ringkasTahun({ tahun: t, uraian, item: itemLunas(daftar), riwayat, namaVersi: pilih?.nama || '' }) }
}

/** Semua tahun sejak 2024 (atau tahun mulai SIBOS bila lebih awal) sampai tahun aktif */
export function muatAntarTahun(ta, belanja) {
  const daftar = []
  for (let t = Math.min(2024, ta.mulai); t <= ta.aktif; t++) daftar.push(t)
  return Promise.all(daftar.map((t) => muatTahunBanding(t, belanja)))
}
