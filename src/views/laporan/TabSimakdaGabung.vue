<script setup>
// Laporan → SIMAKDA: semua format SIMAKDA di satu tempat — 9 format resmi (sama dengan menu Laporan SIMAKDA),
// versi bulanan (LRPB, SPTJM, Rekap BMD), BKU per Nota/Simpanan Bank/SPJ Belanja, Buku Subrincian Objek, dan ekspor Excel.
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import Ikon from '@/components/Ikon.vue'
import TabFormatSimakda from './TabFormatSimakda.vue'
import TabPemda from './TabPemda.vue'
import TabPemdaLain from './TabPemdaLain.vue'
import TabObjek from './TabObjek.vue'
import TabSimakda from './TabSimakda.vue'

const BAGIAN = [
  { kunci: 'format', judul: 'Format resmi', ket: 'BKU, Tunai, Bank, Pajak, SPJ, Subrincian, SPTJM, LRPB, Rekap Barang', ikon: 'FileStack', k: TabFormatSimakda },
  { kunci: 'bulanan', judul: 'Bulanan', ket: 'Realisasi Penerimaan & Belanja, SPTJM, Rekap Pembelian BMD', ikon: 'Landmark', k: TabPemda },
  { kunci: 'nota', judul: 'BKU per Nota & SPJ', ket: 'BKU per Nota, Buku Simpanan Bank, SPJ Belanja Dana BOS', ikon: 'BookOpenText', k: TabPemdaLain },
  { kunci: 'objek', judul: 'Subrincian Objek', ket: 'Buku Subrincian Objek per rekening (rinci)', ikon: 'BookCopy', k: TabObjek },
  { kunci: 'ekspor', judul: 'Ekspor Excel', ket: 'Bahan input SIMAKDA per transaksi', ikon: 'FileSpreadsheet', k: TabSimakda },
]
const route = useRoute()
const router = useRouter()
const aktif = computed(() => BAGIAN.find((b) => b.kunci === route.query.bagian) || BAGIAN[0])
const pilih = (b) => router.replace({ query: { ...route.query, bagian: b.kunci === 'format' ? undefined : b.kunci } })
</script>

<template>
  <div class="space-y-4">
    <div class="grid gap-2 sm:grid-cols-3 xl:grid-cols-5" role="tablist" aria-label="Bagian SIMAKDA">
      <button v-for="b in BAGIAN" :key="b.kunci" role="tab" :aria-selected="aktif.kunci === b.kunci"
              :class="['flex items-start gap-2.5 rounded-2xl border p-3 text-left transition', aktif.kunci === b.kunci ? 'border-violet-300 bg-violet-50 text-violet-900 shadow-kartu ring-2 ring-violet-100 dark:border-violet-400/40 dark:bg-violet-400/15 dark:text-violet-100 dark:ring-0' : 'border-slate-200 bg-white hover:border-violet-300 dark:border-slate-700 dark:bg-slate-900']" @click="pilih(b)">
        <Ikon :nama="b.ikon" :ukuran="18" :class="['mt-0.5 shrink-0', aktif.kunci === b.kunci ? 'text-violet-600 dark:text-violet-300' : 'text-slate-400']" />
        <span class="min-w-0"><b class="block text-sm leading-tight">{{ b.judul }}</b><span :class="['line-clamp-2 text-[11px]', aktif.kunci === b.kunci ? 'text-violet-700 dark:text-violet-200' : 'text-slate-500']">{{ b.ket }}</span></span>
      </button>
    </div>
    <component :is="aktif.k" />
  </div>
</template>
