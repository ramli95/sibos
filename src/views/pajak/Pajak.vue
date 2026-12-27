<script setup>
import { computed, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { TAB_PAJAK } from '@/config/pajak'
import { useKas } from '@/stores/kas'
import { useBelanja } from '@/stores/belanja'
import { rupiah } from '@/utils/format'
import Ikon from '@/components/Ikon.vue'
import TabHalaman from '@/components/TabHalaman.vue'
import PilihTahun from '@/components/PilihTahun.vue'
import PitaArsip from '@/components/PitaArsip.vue'
import TabTerutang from './TabTerutang.vue'
import TabRiwayat from './TabRiwayat.vue'
import TabBukuPajak from './TabBukuPajak.vue'
import TabPenerima from './TabPenerima.vue'
import TabAturan from './TabAturan.vue'
import TabKalkulator from './TabKalkulator.vue'

const route = useRoute()
const router = useRouter()
const kas = useKas()
const belanja = useBelanja()
const aktif = computed(() => route.params.tab || 'terutang')
onMounted(() => kas.muat())
</script>

<template>
  <div class="space-y-5">
    <div class="kepala-halaman nada-kuning flex flex-wrap items-center gap-3 p-4 sm:p-5">
      <span class="grid h-12 w-12 shrink-0 place-items-center rounded-2xl sorot-chip"><Ikon nama="ReceiptText" :ukuran="24" /></span>
      <div class="min-w-0 flex-1">
        <p class="text-xs font-semibold uppercase tracking-wider sorot-teks">Pajak</p>
        <h1 class="truncate text-lg font-extrabold sm:text-xl">Tahun Anggaran {{ belanja.tahun }}</h1>
        <p class="flex flex-wrap items-center gap-x-3 text-xs text-slate-500">
          <span class="flex items-center gap-1 whitespace-nowrap"><Ikon nama="TriangleAlert" :ukuran="13" :class="kas.totalTerutang ? 'text-amber-500' : 'text-emerald-500'" /> Belum dibayar <b class="angka text-slate-700 dark:text-slate-200">{{ rupiah(kas.totalTerutang) }}</b></span>
          <span class="flex items-center gap-1 whitespace-nowrap"><Ikon nama="Landmark" :ukuran="13" class="text-[#22A08D]" /> {{ kas.setoran.length }} setoran</span>
        </p>
      </div>
      <div class="flex w-full items-center gap-2 sm:w-auto">
        <PilihTahun id="tahun-pajak" :model-value="belanja.tahun" @update:model-value="kas.muat({ tahun: $event })" />
        <button class="tombol-garis" :disabled="kas.memuat" aria-label="Muat ulang" @click="kas.segarkan()"><Ikon nama="RefreshCw" :ukuran="17" :class="['text-biru', kas.memuat && 'animate-spin']" /></button>
      </div>
    </div>

    <TabHalaman :daftar="TAB_PAJAK" :aktif="aktif" label="Bagian pajak" @pilih="(k) => router.replace(`/pajak/${k}`)" />

    <PitaArsip :tahun="belanja.tahun" />

    <div v-if="kas.galat" class="kartu flex items-center gap-3 p-5 text-sm text-rose-600"><Ikon nama="CircleAlert" /> {{ kas.galat }}</div>
    <TabRiwayat v-else-if="aktif === 'riwayat'" />
    <TabBukuPajak v-else-if="aktif === 'buku'" />
    <TabPenerima v-else-if="aktif === 'penerima'" />
    <TabAturan v-else-if="aktif === 'aturan'" />
    <TabKalkulator v-else-if="aktif === 'kalkulator'" />
    <TabTerutang v-else />
  </div>
</template>
