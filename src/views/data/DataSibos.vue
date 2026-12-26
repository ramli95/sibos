<script setup>
// Menu Ekspor & Impor: semua yang berkaitan dengan ekspor/impor berkumpul di sini —
// Excel SIBOS (ekspor → perbaiki → impor), Impor Ampra Gaji (PDF), impor format lain, dan Jurnal Google Sheets.
import { computed, watch, defineAsyncComponent } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { TAB_DATA } from '@/config/menu'
import { useGaji } from '@/stores/gaji'
import Ikon from '@/components/Ikon.vue'
import TabHalaman from '@/components/TabHalaman.vue'

const TabExcel = defineAsyncComponent(() => import('./TabExcel.vue'))
const TabAmpra = defineAsyncComponent(() => import('./TabAmpra.vue'))
const TabFormatLain = defineAsyncComponent(() => import('./TabFormatLain.vue'))
const PanelJurnal = defineAsyncComponent(() => import('@/components/PanelJurnal.vue'))

const route = useRoute()
const router = useRouter()
const gaji = useGaji()
const aktif = computed(() => (TAB_DATA.some((t) => t.kunci === route.params.tab) ? route.params.tab : 'excel'))
const tab = computed(() => TAB_DATA.find((t) => t.kunci === aktif.value))
watch(aktif, (k) => { if (k === 'ampra-gaji') gaji.muat() }, { immediate: true })
</script>

<template>
  <div class="space-y-5">
    <div class="kepala-halaman nada-langit flex flex-wrap items-center gap-3 p-4 sm:p-5">
      <span class="grid h-12 w-12 shrink-0 place-items-center rounded-2xl sorot-chip"><Ikon nama="ArrowDownUp" :ukuran="24" /></span>
      <div class="min-w-0 flex-1">
        <p class="text-xs font-semibold uppercase tracking-wider sorot-teks">Ekspor & Impor</p>
        <h1 class="text-lg font-extrabold sm:text-xl">{{ tab.kepala }}</h1>
      </div>
    </div>

    <TabHalaman :daftar="TAB_DATA" :aktif="aktif" label="Bagian ekspor dan impor" data-tur="data-tab" @pilih="(k) => router.replace(`/data/${k}`)" />

    <template v-if="aktif === 'ampra-gaji'">
      <div v-if="gaji.galat" class="kartu flex items-center gap-3 p-5 text-sm text-rose-600"><Ikon nama="CircleAlert" /> {{ gaji.galat }}</div>
      <div v-else-if="gaji.memuat && !gaji.pegawai.length" class="kartu flex items-center gap-3 p-8 text-sm text-slate-500"><Ikon nama="RefreshCw" class="animate-spin text-biru" /> Memuat data pegawai & gaji…</div>
      <TabAmpra v-else />
    </template>
    <TabFormatLain v-else-if="aktif === 'format-lain'" />
    <PanelJurnal v-else-if="aktif === 'jurnal'" />
    <TabExcel v-else />
  </div>
</template>
