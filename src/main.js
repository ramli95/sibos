import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import router from './router'
// Huruf antarmuka disimpan di aplikasi (tanpa Google Fonts): tetap tampil saat sinyal lemah / luring
import '@fontsource-variable/inter/wght.css'
import '@fontsource-variable/jetbrains-mono/wght.css'
import './style.css'

import { pasangPenyegar } from './services/penyegar'
import { catatGalat, galatBerkas, muatUlangVersi } from './utils/galat'
import { useNotifikasi } from './stores/notifikasi'
import { pesanRamah } from './utils/pesanGalat'

// Alamat pendek /kalkulator-pajak/ (dibagikan ke luar) → halaman #/kalkulator-pajak
if (/\/kalkulator-pajak\/?$/.test(location.pathname)) location.replace(`${import.meta.env.BASE_URL}#/kalkulator-pajak`)

const pinia = createPinia()
const app = createApp(App).use(pinia).use(router)
app.config.errorHandler = (e) => catatGalat(e, location.hash.slice(1).split('?')[0]) // di luar pagar halaman (lihat PagarGalat.vue)
// SIBOS diperbarui saat masih terbuka: berkas halaman versi lama sudah tidak ada → muat ulang sekali, langsung ke halaman tujuan
router.onError((e, ke) => {
  if (galatBerkas(e) && muatUlangVersi(ke?.fullPath)) return
  useNotifikasi(pinia).kabari(galatBerkas(e) ? 'Halaman ini belum bisa dibuka. Periksa jaringan, lalu coba lagi.' : `Halaman gagal dibuka: ${pesanRamah(e?.message)}`, 'galat')
  if (!galatBerkas(e)) catatGalat(e, ke?.path)
})
addEventListener('vite:preloadError', (e) => { if (muatUlangVersi()) e.preventDefault() })
app.mount('#app')

// Tutup layar pembuka (logo beranimasi) setelah halaman pertama siap; tampil minimal ±1,4 detik agar animasinya terlihat
router.isReady().finally(() => {
  const el = document.getElementById('pembuka')
  if (!el) return
  const tunggu = Math.max(0, 1400 - performance.now())
  setTimeout(() => { el.classList.add('hilang'); setTimeout(() => el.remove(), 600) }, tunggu)
})
pasangPenyegar(pinia) // data di semua menu ikut diperbarui setelah ada perubahan (tanpa muat ulang halaman)
