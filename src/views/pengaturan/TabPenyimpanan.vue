<script setup>
// Pengaturan → Penyimpanan & Database: kapasitas Supabase, Google Drive & cadangan, dan isi database dalam satu halaman.
import { ref } from 'vue'
import Ikon from '@/components/Ikon.vue'
import KapasitasSupabase from '@/components/KapasitasSupabase.vue'
import TabDrive from './TabDrive.vue'
import TabDatabase from './TabDatabase.vue'

const props = defineProps({ awal: { type: String, default: 'drive' } })
const bagian = ref(props.awal === 'database' ? 'database' : 'drive')
</script>

<template>
  <div class="space-y-5">
    <KapasitasSupabase />
    <div class="flex flex-wrap gap-2" role="tablist" aria-label="Bagian penyimpanan">
      <button v-for="[k, l, ik, ket] in [['drive', 'Drive & Cadangan', 'HardDrive', 'Folder Google Drive, penghubung, cadangan harian'], ['database', 'Database', 'DatabaseZap', 'Supabase, tabel per jenis, akun login, isi data']]" :key="k" role="tab" :aria-selected="bagian === k"
              :class="['flex items-center gap-2.5 rounded-2xl border px-4 py-2.5 text-left transition', bagian === k ? 'border-biru bg-biru text-white shadow' : 'border-slate-200 bg-white hover:border-biru/50 dark:border-slate-700 dark:bg-slate-900']" @click="bagian = k">
        <Ikon :nama="ik" :ukuran="18" /><span><b class="block text-sm leading-tight">{{ l }}</b><span :class="['text-[11px]', bagian === k ? 'text-blue-100' : 'text-slate-500']">{{ ket }}</span></span>
      </button>
    </div>
    <TabDrive v-if="bagian === 'drive'" />
    <TabDatabase v-else />
  </div>
</template>
