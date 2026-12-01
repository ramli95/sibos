<script setup>
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { TAB_PENGATURAN } from '@/config/menu'
import Ikon from '@/components/Ikon.vue'
import TabProfil from './TabProfil.vue'
import TabPejabat from './TabPejabat.vue'
import TabPengguna from './TabPengguna.vue'
import TabPenyimpanan from './TabPenyimpanan.vue'
import TabTahun from './TabTahun.vue'
import TabKop from './TabKop.vue'
import TabCetak from './TabCetak.vue'
import SegeraHadir from '@/views/SegeraHadir.vue'
import Panduan from '@/views/Panduan.vue'

const route = useRoute()
const router = useRouter()
// Database punya 3 bagian (database, drive & cadangan, kapasitas); tautan lama diarahkan ke bagiannya
const LAMA = { notifikasi: 'drive', drive: 'drive', penyimpanan: 'database', database: 'database', kapasitas: 'kapasitas' }
const aktif = computed(() => (LAMA[route.params.tab] ? 'database' : route.params.tab || 'profil'))
const awalPenyimpanan = computed(() => LAMA[route.params.tab] || 'database')
const komponen = { profil: TabProfil, kop: TabKop, pejabat: TabPejabat, pengguna: TabPengguna, cetak: TabCetak, database: TabPenyimpanan, tahun: TabTahun, panduan: Panduan }
</script>

<template>
  <div class="space-y-5">
    <div class="kartu flex gap-1 overflow-x-auto p-1.5" role="tablist" aria-label="Bagian pengaturan">
      <button v-for="t in TAB_PENGATURAN" :key="t.kunci" role="tab" :aria-selected="aktif === t.kunci"
              :class="['flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition',
                       aktif === t.kunci ? 'bg-biru text-white shadow' : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800']"
              @click="router.replace(`/pengaturan/${t.kunci}`)">
        <Ikon :nama="t.ikon" :ukuran="17" :class="aktif === t.kunci ? 'text-white' : 'text-slate-400'" /> {{ t.judul }}
      </button>
    </div>
    <component :is="komponen[aktif] || SegeraHadir" v-bind="aktif === 'database' ? { awal: awalPenyimpanan, key: awalPenyimpanan } : {}" />
  </div>
</template>
