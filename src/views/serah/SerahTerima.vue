<script setup>
// Serah Terima Bendahara (Fase 7): Berita Acara keadaan keuangan + pemindahan akun Admin SIBOS.
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { TAB_SERAH } from '@/config/menu'
import Ikon from '@/components/Ikon.vue'
import TabHalaman from '@/components/TabHalaman.vue'
import TabBeritaAcara from './TabBeritaAcara.vue'
import TabAkun from './TabAkun.vue'

const route = useRoute()
const router = useRouter()
const aktif = computed(() => (TAB_SERAH.some((t) => t.kunci === route.params.tab) ? route.params.tab : 'berita-acara'))
</script>

<template>
  <div class="space-y-5">
    <div class="kartu flex flex-wrap items-center gap-3 p-4 sm:p-5">
      <span class="grid h-12 w-12 shrink-0 place-items-center rounded-2xl ikon-chip-kuning"><Ikon nama="Repeat" :ukuran="24" /></span>
      <div class="min-w-0 flex-1">
        <p class="text-xs font-semibold uppercase tracking-wider text-[#B7820A] dark:text-amber-300">Paket serah terima</p>
        <h1 class="text-lg font-extrabold sm:text-xl">Serah Terima Bendahara Dana BOSP</h1>
        <p class="text-xs text-slate-500">1) Cetak & tanda tangani Berita Acara · 2) Pindahkan akun Admin SIBOS ke bendahara baru</p>
      </div>
    </div>
    <TabHalaman :daftar="TAB_SERAH" :aktif="aktif" label="Bagian serah terima" @pilih="(k) => router.replace(`/serah-terima/${k}`)">
      <template #awal="{ i, aktif: a }">
        <span :class="['grid h-5 w-5 place-items-center rounded-full text-[11px]', a ? 'bg-biru text-white' : 'bg-white text-slate-500 dark:bg-slate-700 dark:text-slate-300']">{{ i + 1 }}</span>
      </template>
    </TabHalaman>
    <TabAkun v-if="aktif === 'akun'" />
    <TabBeritaAcara v-else />
  </div>
</template>
