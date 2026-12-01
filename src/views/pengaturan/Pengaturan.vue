<script setup>
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { TAB_PENGATURAN } from '@/config/menu'
import Ikon from '@/components/Ikon.vue'
import TabHalaman from '@/components/TabHalaman.vue'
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
    <TabHalaman :daftar="TAB_PENGATURAN" :aktif="aktif" label="Bagian pengaturan" @pilih="(k) => router.replace(`/pengaturan/${k}`)" />
    <component :is="komponen[aktif] || SegeraHadir" v-bind="aktif === 'database' ? { awal: awalPenyimpanan, key: awalPenyimpanan } : {}" />
  </div>
</template>
