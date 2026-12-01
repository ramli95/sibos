<script setup>
// Pengaturan → Database: tiga bagian — Database (Supabase), Drive & Cadangan, Kapasitas.
import { ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import Ikon from '@/components/Ikon.vue'
import KapasitasSupabase from '@/components/KapasitasSupabase.vue'
import TabDrive from './TabDrive.vue'
import TabDatabase from './TabDatabase.vue'

const props = defineProps({ awal: { type: String, default: 'database' } })
const router = useRouter()
const BAGIAN = [
  ['database', 'Database', 'DatabaseZap', 'Supabase, tabel per jenis, isi data', 'from-emerald-500 to-teal-600'],
  ['drive', 'Drive & Cadangan', 'HardDrive', 'Folder Google Drive, penghubung, cadangan harian', 'from-blue-500 to-indigo-600'],
  ['kapasitas', 'Kapasitas', 'Gauge', 'Pemakaian paket Supabase gratis', 'from-amber-500 to-orange-600'],
]
const bagian = ref(BAGIAN.some((b) => b[0] === props.awal) ? props.awal : 'database')
watch(bagian, (b) => router.replace(`/pengaturan/${b === 'database' ? 'database' : b}`))
</script>

<template>
  <div class="space-y-5">
    <div class="grid gap-2 sm:grid-cols-3" role="tablist" aria-label="Bagian database">
      <button v-for="[k, l, ik, ket, g] in BAGIAN" :key="k" role="tab" :aria-selected="bagian === k"
              :class="['flex items-center gap-3 rounded-2xl border px-4 py-3 text-left transition', bagian === k ? 'border-slate-300 bg-white shadow-kartu ring-2 ring-slate-200/80 dark:border-slate-500 dark:bg-slate-800 dark:ring-0' : 'border-slate-200 bg-white/60 hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900']" @click="bagian = k">
        <span :class="['grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br text-white', g]"><Ikon :nama="ik" :ukuran="19" /></span>
        <span><b class="block text-sm leading-tight">{{ l }}</b><span :class="['text-[11px]', 'text-slate-500 dark:text-slate-400']">{{ ket }}</span></span>
      </button>
    </div>
    <TabDatabase v-if="bagian === 'database'" />
    <TabDrive v-else-if="bagian === 'drive'" />
    <KapasitasSupabase v-else />
  </div>
</template>
