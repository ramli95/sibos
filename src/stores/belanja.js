import { pesanRamah } from '@/utils/pesanGalat'
// Daftar belanja per tahun + realisasi (dipakai Belanja, RKAS, Dasbor).
// Realisasi = transaksi berstatus Lunas, dibukukan pada bulan tanggal lunas.
// Pemakaian pagu (untuk peringatan sisa pagu) = transaksi yang sudah dipesan/diterima/lunas; draf tidak dihitung.
import { defineStore } from 'pinia'
import { ref, shallowRef, computed } from 'vue'
import { muatDaftarBelanja } from '@/services/belanja'
import { kunciUraian, tanggalRealisasi, jumlahKeluar, itemRealisasi } from '@/utils/belanja'
import { dariIso } from '@/utils/format'
import { useTahun } from './tahun'

export const useBelanja = defineStore('belanja', () => {
  const tahun = ref(2026)
  const daftar = shallowRef([]) // isinya tidak dibungkus reaktif satu per satu (ratusan transaksi × puluhan kolom); perubahan selalu mengganti daftarnya
  const memuat = ref(false)
  const galat = ref('')
  let dimuat = null

  async function muat({ segar = false, tahun: t, latar = false } = {}) {
    if (!t && dimuat == null && !daftar.value.length) { const ta = useTahun(); if (ta.siap) tahun.value = ta.aktif }
    if (t && Number(t) !== tahun.value) { tahun.value = Number(t); dimuat = null }
    if (dimuat === tahun.value && !segar) return
    if (!latar) memuat.value = true
    galat.value = ''
    try { daftar.value = await muatDaftarBelanja(tahun.value); dimuat = tahun.value } catch (e) { galat.value = pesanRamah(e.message) } finally { memuat.value = false }
  }
  const sudahDimuat = () => dimuat != null

  const bulanDari = (b) => { const d = dariIso(tanggalRealisasi(b)); return d ? d.getMonth() : null }

  /** Per kunci uraian: { rencana… tidak di sini }, { lunas, komitmen, bulan[12] lunas, bulanKomitmen[12] } */
  function hitungPemakaian(kecualiId = null) {
    const peta = new Map()
    daftar.value.forEach((b) => {
      if (b.id === kecualiId || b.status === 'draf') return // draf belum menjadi komitmen
      const m = bulanDari(b)
      ;itemRealisasi(b).forEach((i) => {
        const k = kunciUraian(i)
        if (!peta.has(k)) peta.set(k, { lunas: 0, komitmen: 0, bulan: Array(12).fill(0), bulanKomitmen: Array(12).fill(0) })
        const x = peta.get(k)
        x.komitmen += i.jumlah
        if (m != null) x.bulanKomitmen[m] += i.jumlah
        if (b.status === 'lunas') { x.lunas += i.jumlah; if (m != null) x.bulan[m] += i.jumlah }
      })
    })
    return peta
  }
  const pemakaian = computed(() => hitungPemakaian())

  const lunas = computed(() => daftar.value.filter((b) => b.status === 'lunas'))
  const totalRealisasi = computed(() => lunas.value.reduce((s, b) => s + jumlahKeluar(b), 0))
  const realisasiBulanan = computed(() => {
    const r = Array(12).fill(0)
    lunas.value.forEach((b) => { const m = bulanDari(b); if (m != null) r[m] += jumlahKeluar(b) })
    return r
  })
  const realisasiKategori = computed(() => {
    const r = { operasional: 0, alat_mesin: 0, aset_lain: 0 }
    lunas.value.forEach((b) => itemRealisasi(b).forEach((i) => { r[i.kategori] = (r[i.kategori] || 0) + i.jumlah }))
    return r
  })

  function ganti(b) {
    daftar.value = daftar.value.some((x) => x.id === b.id) ? daftar.value.map((x) => (x.id === b.id ? b : x)) : [b, ...daftar.value]
  }
  function buang(id) { daftar.value = daftar.value.filter((x) => x.id !== id) }

  return { tahun, daftar, memuat, galat, muat, sudahDimuat, pemakaian, hitungPemakaian, lunas, totalRealisasi, realisasiBulanan, realisasiKategori, ganti, buang }
})
