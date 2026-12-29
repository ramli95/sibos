<script setup>
// Menu Laporan: realisasi, tahap & tahunan, rekap, kesiapan & reviu SPJ, monev, dan bantu input SIMAKDA. Cetakan ARKAS/SIMAKDA ada di Pusat Cetak.
import { computed, onMounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { TAB_LAPORAN } from '@/config/laporan'
import { keCetak } from '@/config/pusatCetak'
import { useKas } from '@/stores/kas'
import { useBelanja } from '@/stores/belanja'
import { useRkas } from '@/stores/rkas'
import { rupiah } from '@/utils/format'
import Ikon from '@/components/Ikon.vue'
import TabHalaman from '@/components/TabHalaman.vue'
import PilihTahun from '@/components/PilihTahun.vue'
import PitaArsip from '@/components/PitaArsip.vue'
import TabRealisasi from './TabRealisasi.vue'
import TabTahunan from './TabTahunan.vue'
import TabKesiapan from './TabKesiapan.vue'
import TabReviu from './TabReviu.vue'
import TabSiplah from './TabSiplah.vue'
import TabRekapLain from './TabRekapLain.vue'
import TabSimakda from './TabSimakda.vue'
import TabMonev from './TabMonev.vue'

const route = useRoute()
const router = useRouter()
const kas = useKas()
const belanja = useBelanja()
const rkas = useRkas()
const aktif = computed(() => route.params.tab || 'realisasi')
// Laporan format SIMAKDA & Pemda kini di Pusat Cetak (tautan lama tetap berfungsi)
const SIMAKDA = { bulanan: 'lrpb', nota: 'bku', objek: 'objek' }
const LAMA = { pemda: 'lrpb', 'pemda-lain': 'bku', objek: 'objek', simakda: '' }
const KE_REKON = { rekonsiliasi: '/rekonsiliasi/input', 'cocok-dokumen': '/rekonsiliasi/ringkasan' }
watch(aktif, (t) => {
  if (t === 'pra-reviu') router.replace('/laporan/reviu')
  else if (t === 'simakda' || (t === 'format-simakda' && route.query.bagian === 'ekspor')) router.replace('/laporan/input-simakda')
  else if (t === 'format-simakda' || LAMA[t]) router.replace(keCetak('simakda', LAMA[t] || SIMAKDA[route.query.bagian] || 'bku'))
  else if (KE_REKON[t]) router.replace(KE_REKON[t])
}, { immediate: true })
const memuat = computed(() => kas.memuat || rkas.memuat || belanja.memuat)

async function muat(tahun) {
  await kas.muat(tahun ? { tahun } : {})
  if (rkas.tahun !== kas.tahun) await rkas.gantiTahun(kas.tahun)
  else await rkas.muat()
}
const segarkan = async () => { await Promise.all([kas.segarkan(), rkas.muat({ segar: true })]) }
onMounted(() => muat())
</script>

<template>
  <div class="space-y-5">
    <div class="kepala-halaman nada-ungu flex flex-wrap items-center gap-3 p-4 sm:p-5" data-tur="laporan-kepala">
      <span class="grid h-12 w-12 shrink-0 place-items-center rounded-2xl sorot-chip"><Ikon nama="FileBarChart" :ukuran="24" /></span>
      <div class="min-w-0 flex-1">
        <p class="text-xs font-semibold uppercase tracking-wider sorot-teks">Laporan</p>
        <h1 class="truncate text-lg font-extrabold sm:text-xl">Tahun Anggaran {{ kas.tahun }}</h1>
        <p class="flex flex-wrap items-center gap-x-3 text-xs text-slate-500">
          <span class="flex items-center gap-1 whitespace-nowrap"><Ikon nama="ClipboardList" :ukuran="13" class="text-[#E3A414]" /> RKAS {{ rkas.versiBerlaku?.nama || 'belum diimpor' }}</span>
          <span class="flex items-center gap-1 whitespace-nowrap"><Ikon nama="ShoppingCart" :ukuran="13" class="text-[#22A08D]" /> Realisasi <b class="angka text-slate-700 dark:text-slate-200">{{ rupiah(belanja.totalRealisasi) }}</b></span>
        </p>
      </div>
      <div class="flex w-full items-center gap-2 sm:w-auto">
        <PilihTahun id="tahun-laporan" :model-value="kas.tahun" @update:model-value="muat($event)" />
        <button class="tombol-garis" :disabled="memuat" aria-label="Muat ulang" @click="segarkan"><Ikon nama="RefreshCw" :ukuran="17" :class="['text-biru', memuat && 'animate-spin']" /></button>
      </div>
    </div>

    <TabHalaman :daftar="TAB_LAPORAN" :aktif="aktif" label="Bagian laporan" data-tur="laporan-tab" @pilih="(k) => router.replace(`/laporan/${k}`)" />

    <PitaArsip :tahun="kas.tahun" />

    <div v-if="kas.galat || rkas.galat" class="kartu flex items-center gap-3 p-5 text-sm text-rose-600"><Ikon nama="CircleAlert" /> {{ kas.galat || rkas.galat }}</div>
    <TabSimakda v-else-if="aktif === 'input-simakda'" />
    <TabTahunan v-else-if="aktif === 'tahunan'" />
    <TabKesiapan v-else-if="aktif === 'kesiapan'" />
    <TabReviu v-else-if="aktif === 'reviu'" />

    <TabSiplah v-else-if="aktif === 'siplah'" />
    <TabRekapLain v-else-if="aktif === 'rekap-lain'" />
    <TabMonev v-else-if="aktif === 'monev'" />
    <TabRealisasi v-else />
  </div>
</template>
