// Penyegar data: setelah data diubah di satu menu, semua menu lain yang memakai data itu ikut diperbarui
// tanpa perlu memuat ulang halaman (no. 7). Penyimpanan sementara (cache) dikosongkan, lalu store yang
// sudah pernah dimuat dimuat ulang di latar (digabung dalam jeda singkat agar tidak berulang-ulang).
import { padaPerubahan } from './basisdata'
import { lupakanBahan } from './bahanBelanja'
import { lupakanUrl } from './penghubung'
import { lupakanReferensi } from './referensi'
import { lupakanUraian } from './rkas'
import { useBelanja } from '@/stores/belanja'
import { useRkas } from '@/stores/rkas'
import { useKas } from '@/stores/kas'
import { useGaji } from '@/stores/gaji'
import { useAset } from '@/stores/aset'

// koleksi yang berubah → bagian yang perlu disegarkan
const PETA = {
  bahan: ['rekanan', 'pegawai', 'standar_harga', 'pejabat', 'orang_luar', 'sekolah', 'penomoran', 'referensi'],
  belanja: ['belanja', 'agenda_surat', 'penomoran'],
  rkas: ['rkas', 'rkas_pergeseran', 'referensi'],
  kas: ['kas', 'setoran_pajak', 'tutup_buku', 'rekening_koran', 'referensi'], // hitungannya mengikuti daftar belanja dengan sendirinya
  gaji: ['pegawai', 'gaji_dasar', 'gaji', 'kgb', 'skpg', 'sekolah'],
  aset: ['aset', 'aset_ruang', 'persediaan', 'barang_kelas', 'bast_barang'],
}
const kena = (akar, k) => PETA[k].some((x) => akar.has(x))

export function pasangPenyegar(pinia) {
  const tertunda = new Set()
  let jeda = null
  padaPerubahan((akar) => {
    if (akar.has('sistem')) lupakanUrl()
    if (akar.has('referensi')) lupakanReferensi()
    if (akar.has('rkas')) lupakanUraian()
    if (kena(akar, 'bahan')) lupakanBahan()
    for (const k of ['belanja', 'rkas', 'kas', 'gaji', 'aset']) if (kena(akar, k)) tertunda.add(k)
    clearTimeout(jeda)
    jeda = setTimeout(jalankan, 600)
  })
  async function jalankan() {
    const daftar = [...tertunda]
    tertunda.clear()
    const store = { belanja: useBelanja(pinia), rkas: useRkas(pinia), kas: useKas(pinia), gaji: useGaji(pinia), aset: useAset(pinia) }
    for (const k of daftar) {
      const s = store[k]
      if (!s.sudahDimuat?.()) continue
      if (s.memuat) { tertunda.add(k); continue } // sedang dimuat: disegarkan sesudahnya, jangan sampai terlewat
      try { await s.muat({ segar: true, latar: true, ikutBelanja: false }) } catch { /* abaikan */ }
    }
    if (tertunda.size) { clearTimeout(jeda); jeda = setTimeout(jalankan, 1500) }
  }
}
