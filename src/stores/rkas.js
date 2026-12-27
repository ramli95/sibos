import { pesanRamah } from '@/utils/pesanGalat'
// Keadaan RKAS yang dipakai bersama (halaman RKAS, Dasbor, Standar Harga).
import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { muatDaftarVersi, muatUraian, sinkronHargaRkas } from '@/services/rkas'
import { muatReferensi } from '@/services/referensi'
import { pencariNama } from '@/utils/rkasPohon'
import { useTahun } from './tahun'
import { useAuth } from './auth'
import { useNotifikasi } from './notifikasi'

export const useRkas = defineStore('rkas', () => {
  const tahun = ref(2026)
  const daftarVersi = ref([])
  const idVersi = ref(null)
  const uraian = ref([])
  const memuat = ref(false)
  const galat = ref('')
  const nama = ref(pencariNama())
  const refKegiatan = ref([])
  const refRekening = ref([])
  let dimuat = false

  const versi = computed(() => daftarVersi.value.find((v) => v.id === idVersi.value) || null)
  const cariBerlaku = (d) => d.find((v) => v.berlaku) || d.filter((v) => !v.draf).slice(-1)[0] || null
  const versiBerlaku = computed(() => cariBerlaku(daftarVersi.value))

  async function muatNama() {
    const [keg, rek] = await Promise.all([muatReferensi('kegiatan_arkas').catch(() => ({ butir: [] })), muatReferensi('rekening_arkas').catch(() => ({ butir: [] }))])
    nama.value = pencariNama(keg.butir, rek.butir)
    refKegiatan.value = keg.butir; refRekening.value = rek.butir
  }

  let tahunDiatur = false
  async function muat({ segar = false, latar = false } = {}) {
    if (dimuat && !segar) return
    if (!tahunDiatur) { const ta = useTahun(); if (ta.siap) { tahun.value = ta.aktif; tahunDiatur = true } }
    if (!latar) memuat.value = true
    galat.value = ''
    try {
      const [d] = await Promise.all([muatDaftarVersi(tahun.value), muatNama()])
      const berlakuLama = versiBerlaku.value?.id
      daftarVersi.value = d
      // versi terbuka sudah dihapus, atau tadinya versi berlaku lalu digantikan versi baru → ikut versi berlaku
      if (!d.find((v) => v.id === idVersi.value) || (idVersi.value === berlakuLama && versiBerlaku.value?.id !== berlakuLama)) idVersi.value = versiBerlaku.value?.id || null
      await pilihVersi(idVersi.value, { segar })
      dimuat = true
    } catch (e) { galat.value = pesanRamah(e.message) } finally { memuat.value = false }
  }

  async function pilihVersi(id, { segar = false } = {}) {
    idVersi.value = id
    uraian.value = id ? await muatUraian(id, { segar }) : []
  }

  /**
   * Dipakai formulir belanja & Standar Harga: uraian harus dari RKAS berlaku yang terbaru, walau RKAS-nya diimpor di
   * tab/perangkat lain atau versi lama baru saja dibuka di menu RKAS. Hanya daftar versi yang dibaca ulang bila tidak ada perubahan.
   */
  async function pastikanBerlaku() {
    const ta = useTahun()
    if (ta.siap && dimuat && tahun.value !== ta.aktif) return gantiTahun(ta.aktif)
    if (!dimuat) await muat()
    else {
      const d = await muatDaftarVersi(tahun.value).catch(() => null)
      if (d) {
        const baru = cariBerlaku(d), berubah = JSON.stringify(baru?.diperbarui) !== JSON.stringify(versiBerlaku.value?.diperbarui)
        daftarVersi.value = d
        if (baru && (berubah || idVersi.value !== baru.id)) await pilihVersi(baru.id, { segar: berubah })
      }
    }
    if (versiBerlaku.value && idVersi.value !== versiBerlaku.value.id) await pilihVersi(versiBerlaku.value.id)
  }

  /** Item RKAS berlaku yang belum ada di Standar Harga ditambahkan (sekali per versi RKAS; hanya Bendahara) */
  async function sinkronHarga() {
    const v = versiBerlaku.value
    if (!v || !useAuth().isAdmin) return null
    const r = await sinkronHargaRkas(v, { namaKegiatan: nama.value.kegiatan }).catch((e) => { console.warn('Standar harga:', e.message); return null })
    if (r) { v.harga_disinkron = new Date().toISOString(); if (r.tambah || r.ubah) useNotifikasi().kabari(`Standar Harga mengikuti RKAS ${v.nama}: ${r.tambah} item baru, ${r.ubah} harga diperbarui.`) }
    return r
  }

  async function gantiTahun(t) { tahunDiatur = true; tahun.value = Number(t); dimuat = false; idVersi.value = null; await muat() }

  /** Ganti isi uraian versi aktif tanpa memuat ulang (setelah edit draf) */
  function pasangUraian(daftar) { uraian.value = [...daftar] }
  async function muatDaftar() { daftarVersi.value = await muatDaftarVersi(tahun.value) }

  return { sudahDimuat: () => dimuat, tahun, daftarVersi, idVersi, versi, versiBerlaku, uraian, refKegiatan, refRekening, pasangUraian, muatDaftar, memuat, galat, nama, muat, muatNama, pilihVersi, gantiTahun, pastikanBerlaku, sinkronHarga }
})
