<script setup>
// Pembaruan versi SIBOS (PWA) dipasang diam-diam: begitu versi baru siap, SIBOS memuat ulang sendiri saat
// pengguna berpindah ke halaman yang bukan formulir (tidak ada isian yang hilang). Pemberitahuan hanya muncul
// bila pengguna lama berada di satu halaman. Juga memberi tahu bila koneksi terputus.
import { ref, onMounted, onBeforeUnmount } from 'vue'
import { useRouter } from 'vue-router'
import { registerSW } from 'virtual:pwa-register'
import Ikon from './Ikon.vue'
import { useAuth } from '@/stores/auth'

const auth = useAuth()

const adaPembaruan = ref(false)
const siap = ref(false)
const router = useRouter()
const halamanFormulir = (path) => /\/(baru|ubah|impor)(\/|$)/.test(path)
let pemberitahu = null
let lepasRute = () => {}
const luring = ref(!navigator.onLine)
let perbarui = () => {}

const setOnline = () => (luring.value = false)
const setOffline = () => (luring.value = true)

onMounted(() => {
  perbarui = registerSW({
    onNeedRefresh: () => {
      siap.value = true
      // Pengguna diam di satu halaman cukup lama → baru tampilkan pemberitahuan kecil
      clearTimeout(pemberitahu)
      pemberitahu = setTimeout(() => { if (siap.value) adaPembaruan.value = true }, 30 * 60 * 1000)
    },
  })
  lepasRute = router.afterEach((ke) => { if (siap.value && !halamanFormulir(ke.path)) { siap.value = false; perbarui(true) } })
  addEventListener('online', setOnline)
  addEventListener('offline', setOffline)
})
onBeforeUnmount(() => { lepasRute(); clearTimeout(pemberitahu); removeEventListener('online', setOnline); removeEventListener('offline', setOffline) })
</script>

<template>
  <!-- Indikator luring/sinkron: StatusLuring.vue (pengguna masuk); di sini hanya untuk halaman login -->
  <div v-if="luring && !auth.pengguna" class="tanpa-cetak fixed left-1/2 top-3 z-50 flex -translate-x-1/2 items-center gap-2 rounded-full bg-arang px-4 py-2 text-sm font-medium text-white shadow-lg">
    <Ikon nama="WifiOff" :ukuran="16" /> Sedang luring — login pertama kali memerlukan jaringan
  </div>
  <div v-if="adaPembaruan" class="tanpa-cetak fixed bottom-[calc(5.5rem+env(safe-area-inset-bottom))] right-4 z-50 flex items-center gap-3 rounded-2xl bg-navy lg:bottom-4 px-4 py-3 text-sm text-white shadow-xl">
    <Ikon nama="RefreshCw" :ukuran="18" class="text-biru" />
    <span>Versi SIBOS terbaru tersedia.</span>
    <button class="rounded-lg bg-white/15 px-3 py-1.5 font-semibold hover:bg-white/25" @click="perbarui(true)">Muat ulang</button>
    <button class="grid h-7 w-7 place-items-center rounded-lg hover:bg-white/15" aria-label="Nanti saja" @click="adaPembaruan = false"><Ikon nama="X" :ukuran="15" /></button>
  </div>
</template>
