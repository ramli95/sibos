<script setup>
// Pembaruan otomatis Jurnal Dana BOS (Google Sheets): setiap kali data tahun berjalan berubah (belanja, pajak, kas, RKAS),
// isi jurnal disusun ulang; bila berbeda dari yang terakhir dikirim, dikirim ke Penghubung setelah jeda 15 detik.
// Hanya untuk Bendahara (Admin) dan hanya bila jurnal tahun itu sudah dibuat dengan pilihan "Perbarui otomatis".
// Pergantian tahun anggaran: jurnal tahun baru dibuat otomatis bila jurnal tahun lalu diperbarui otomatis.
import { computed, watch, onMounted, onBeforeUnmount } from 'vue'
import { useAuth } from '@/stores/auth'
import { useKas } from '@/stores/kas'
import { useBelanja } from '@/stores/belanja'
import { useRkas } from '@/stores/rkas'
import { useTahun } from '@/stores/tahun'
import { useNotifikasi } from '@/stores/notifikasi'
import { modePratinjau } from '@/services/supabase'
import { jurnalDariStore, kirimJurnal } from '@/services/jurnal'
import { keadaanJurnal, muatKeadaanJurnal, useTambahanJurnal } from '@/composables/jurnal'

const auth = useAuth()
const kas = useKas()
const belanja = useBelanja()
const rkas = useRkas()
const ta = useTahun()
const notif = useNotifikasi()
const info = computed({ get: () => keadaanJurnal.info, set: (v) => { keadaanJurnal.info = v } })
const tahunInfo = computed(() => keadaanJurnal.tahun)
let timer = null
const bahan = useTambahanJurnal({ kas, belanja, rkas })
let sedang = false
let gagalSidik = ''
let sudahDikabari = false

const muatInfo = (t) => muatKeadaanJurnal(t)
const aktif = computed(() => !modePratinjau && auth.isAdmin && info.value?.otomatis && (info.value?.url || info.value?.lanjutan) && tahunInfo.value === kas.tahun)
// Data harus satu tahun dan sudah termuat semua
const siap = computed(() => aktif.value && !kas.memuat && !belanja.memuat && !rkas.memuat && belanja.tahun === kas.tahun && rkas.tahun === kas.tahun && kas.sudahDimuat() && rkas.sudahDimuat() && bahan.siap.value)
const isi = computed(() => (siap.value ? jurnalDariStore({ kas, belanja, rkas, tambahan: bahan.tambahan.value }) : null))
// Bahan lembar tambahan dimuat begitu data tahun berjalan siap
watch(() => aktif.value && kas.tahun && kas.sudahDimuat() && rkas.tahun === kas.tahun, (ok) => { if (ok && !bahan.siap.value) bahan.muat() })

async function kirim() {
  const x = isi.value
  if (!x || sedang || !info.value || x.sidik === info.value.sidik || x.sidik === gagalSidik) return
  sedang = true
  try {
    info.value = await kirimJurnal(kas.tahun, x.j, x.sidik, info.value)
    keadaanJurnal.galat = ''
  } catch (e) {
    gagalSidik = x.sidik
    keadaanJurnal.galat = e.message
    if (!sudahDikabari) { sudahDikabari = true; notif.kabari(`Jurnal spreadsheet belum terbarui: ${e.message}`, 'galat') }
  } finally { sedang = false }
}
watch(() => isi.value?.sidik, (s) => {
  clearTimeout(timer)
  if (s && info.value && s !== info.value.sidik) timer = setTimeout(kirim, 15000)
})

// Saat SIBOS dibuka: bila jurnal otomatis aktif, muat data tahun berjalan agar perubahan dari perangkat lain ikut terkirim
onMounted(async () => {
  if (modePratinjau || !auth.isAdmin) return
  await muatInfo(ta.aktif)
  if (!info.value?.otomatis) return
  setTimeout(async () => {
    try {
      if (!kas.sudahDimuat()) await kas.muat({ tahun: ta.aktif })
      if (!rkas.sudahDimuat() && kas.tahun === ta.aktif) await rkas.gantiTahun(ta.aktif)
    } catch { /* dicoba lagi saat halaman terkait dibuka */ }
  }, 5000)
})
watch(() => kas.tahun, (t) => { if (t && t !== tahunInfo.value && auth.isAdmin && !modePratinjau) muatInfo(t) })
onBeforeUnmount(() => clearTimeout(timer))
</script>

<template><span hidden /></template>
