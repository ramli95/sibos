import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import router from './router'
import './style.css'

import { pasangPenyegar } from './services/penyegar'

const pinia = createPinia()
createApp(App).use(pinia).use(router).mount('#app')
pasangPenyegar(pinia) // data di semua menu ikut diperbarui setelah ada perubahan (tanpa muat ulang halaman)
