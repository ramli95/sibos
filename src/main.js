import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import router from './router'
// Huruf antarmuka disimpan di aplikasi (tanpa Google Fonts): tetap tampil saat sinyal lemah / luring
import '@fontsource-variable/inter/wght.css'
import '@fontsource-variable/jetbrains-mono/wght.css'
import './style.css'

import { pasangPenyegar } from './services/penyegar'

// Alamat pendek /kalkulator-pajak/ (dibagikan ke luar) → halaman #/kalkulator-pajak
if (/\/kalkulator-pajak\/?$/.test(location.pathname)) location.replace(`${import.meta.env.BASE_URL}#/kalkulator-pajak`)

const pinia = createPinia()
createApp(App).use(pinia).use(router).mount('#app')

// Tutup layar pembuka (logo beranimasi) setelah halaman pertama siap; tampil minimal ±1,4 detik agar animasinya terlihat
router.isReady().finally(() => {
  const el = document.getElementById('pembuka')
  if (!el) return
  const tunggu = Math.max(0, 1400 - performance.now())
  setTimeout(() => { el.classList.add('hilang'); setTimeout(() => el.remove(), 600) }, tunggu)
})
pasangPenyegar(pinia) // data di semua menu ikut diperbarui setelah ada perubahan (tanpa muat ulang halaman)
