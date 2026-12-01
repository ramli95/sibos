<script setup>
// Pengaturan → Database: info Supabase, tabel per jenis (Table Editor), dan jumlah data per koleksi.
import { ref, computed, onMounted } from 'vue'
import { modePratinjau } from '@/services/supabase'
import { panggilFungsi } from '@/services/basisdata'
import { useNotifikasi } from '@/stores/notifikasi'
import Ikon from '@/components/Ikon.vue'

const notif = useNotifikasi()
const hitung = ref([])
const sibuk = ref('')
const urlProyek = import.meta.env.VITE_SUPABASE_URL || ''
const refProyek = computed(() => (urlProyek.match(/https:\/\/([a-z0-9]+)\./) || [])[1] || '')
const total = computed(() => hitung.value.reduce((s, x) => s + Number(x.jumlah), 0))

async function muat() {
  if (modePratinjau) return
  sibuk.value = 'muat'
  try {
    hitung.value = (await panggilFungsi('sibos_hitung')) || []
  } catch (e) { notif.kabari(e.message, 'galat') } finally { sibuk.value = '' }
}
onMounted(muat)

async function segarkanTabel() {
  sibuk.value = 'tabel'
  try { const n = await panggilFungsi('sibos_segarkan_tabel'); notif.kabari(`Tabel per jenis di Supabase diperbarui (${n} jenis data + rincian).`) } catch (e) { notif.kabari(e.message, 'galat') } finally { sibuk.value = '' }
}

</script>

<template>
  <div class="space-y-5">
    <section class="relative overflow-hidden rounded-2xl bg-gradient-to-br from-emerald-600 to-teal-700 p-5 text-white shadow">
      <Ikon nama="DatabaseZap" :ukuran="90" class="absolute -bottom-4 -right-3 opacity-15" />
      <div class="relative flex flex-wrap items-center gap-4">
        <span class="grid h-12 w-12 place-items-center rounded-2xl bg-white/20"><Ikon nama="Database" :ukuran="24" /></span>
        <div class="min-w-0 flex-1">
          <h2 class="text-lg font-bold">Database Supabase</h2>
          <p class="text-sm text-white/85">Proyek <span class="font-mono">{{ refProyek || '—' }}</span> · {{ total }} dokumen · aturan akses dijaga di database (RLS).</p>
        </div>
        <a v-if="refProyek" :href="`https://supabase.com/dashboard/project/${refProyek}`" target="_blank" rel="noopener" class="tombol bg-white text-emerald-700 hover:bg-emerald-50">
          <Ikon nama="ExternalLink" :ukuran="16" /> Buka dasbor
        </a>
      </div>
    </section>

    <!-- Tabel per jenis -->
    <section class="kartu flex flex-wrap items-center gap-3 p-4">
      <span class="grid h-10 w-10 shrink-0 place-items-center rounded-xl ikon-chip"><Ikon nama="Sheet" :ukuran="18" /></span>
      <div class="min-w-0 flex-1">
        <h3 class="font-bold">Tabel per jenis di Supabase</h3>
        <p class="text-sm text-slate-500">Di Table Editor tampil tabel <b>rekanan, pegawai, belanja, belanja_item, belanja_penerima, agenda_surat, rkas_uraian, setoran_pajak, kas</b>, dan lainnya. Tabel ini hanya-baca, jadi ubah datanya tetap lewat SIBOS. Kolom baru otomatis ikut setiap hari.</p>
      </div>
      <button class="tombol-garis" :disabled="!!sibuk" @click="segarkanTabel"><Ikon nama="RefreshCw" :ukuran="16" :class="sibuk === 'tabel' && 'animate-spin'" /> Segarkan sekarang</button>
    </section>

    <!-- Jumlah per koleksi -->
    <section class="kartu overflow-hidden">
      <header class="flex items-center gap-2 border-b border-slate-200 p-4 dark:border-slate-700">
        <h3 class="flex flex-1 items-center gap-2 font-bold"><Ikon nama="Layers" :ukuran="18" class="text-biru" /> Isi database</h3>
        <button class="tombol-garis px-3" :disabled="!!sibuk" @click="muat"><Ikon nama="RefreshCw" :ukuran="16" :class="sibuk === 'muat' && 'animate-spin'" /> Muat ulang</button>
      </header>
      <div class="grid grid-cols-2 gap-px bg-slate-100 sm:grid-cols-3 dark:bg-slate-800">
        <div v-for="x in hitung" :key="x.koleksi" class="flex items-center justify-between gap-2 bg-white px-3 py-2 text-sm dark:bg-slate-900">
          <span class="truncate font-mono text-xs text-slate-600 dark:text-slate-300">{{ x.koleksi }}</span><b class="tabular-nums">{{ x.jumlah }}</b>
        </div>
      </div>
    </section>
  </div>
</template>
