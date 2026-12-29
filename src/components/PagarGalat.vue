<script setup>
// Pagar galat: bila satu halaman gagal digambar, hanya halaman itu yang diganti kartu penjelasan; menu dan halaman lain tetap jalan.
import { ref, watch, onErrorCaptured } from 'vue'
import { useRoute } from 'vue-router'
import Ikon from './Ikon.vue'
import { useNotifikasi } from '@/stores/notifikasi'
import { pesanRamah } from '@/utils/pesanGalat'
import { catatGalat, galatHalaman } from '@/utils/galat'

const route = useRoute()
const notif = useNotifikasi()
const galat = ref(null), kunci = ref(0)
onErrorCaptured((e, _k, info) => {
  catatGalat(e, route.path)
  if (galatHalaman(info)) galat.value = e
  else notif.kabari(`Terjadi kesalahan: ${pesanRamah(e?.message || e)}`, 'galat')
  return false
})
watch(() => route.fullPath, () => { galat.value = null })
const coba = () => { galat.value = null; kunci.value++ }
const muatUlang = () => location.reload()
</script>

<template>
  <div v-if="galat" class="kartu mx-auto flex max-w-xl flex-col items-center gap-3 p-8 text-center" role="alert">
    <span class="grid h-14 w-14 place-items-center rounded-2xl ikon-chip-bahaya"><Ikon nama="TriangleAlert" :ukuran="26" /></span>
    <p class="text-lg font-bold">Halaman ini gagal ditampilkan</p>
    <p class="text-sm text-slate-500">Data Bapak/Ibu aman. Coba tampilkan lagi, atau muat ulang SIBOS. Kejadian ini sudah dicatat di Log Aktivitas.</p>
    <p class="kode max-w-full break-words rounded-lg bg-slate-100 px-3 py-2 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300">{{ pesanRamah(galat?.message || galat) }}</p>
    <div class="flex flex-wrap justify-center gap-2">
      <button class="tombol-utama" @click="coba"><Ikon nama="RefreshCw" :ukuran="17" /> Coba lagi</button>
      <button class="tombol-garis" @click="muatUlang"><Ikon nama="RotateCw" :ukuran="17" class="text-biru" /> Muat ulang SIBOS</button>
      <RouterLink to="/dasbor" class="tombol-garis"><Ikon nama="LayoutDashboard" :ukuran="17" class="text-emerald-600" /> Beranda</RouterLink>
    </div>
  </div>
  <slot v-else :key="kunci" />
</template>
