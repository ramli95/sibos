<script setup>
// Daftar nama penerima honor/transpor/tukang di popup atur dokumen (yang akan tercetak)
import Ikon from '@/components/Ikon.vue'
import { rupiah } from '@/utils/format'
defineProps({ penerima: { type: Array, default: () => [] }, judul: { type: String, default: 'Nama penerima yang dicetak' }, nilai: Boolean })
</script>

<template>
  <div class="flex min-h-[10rem] flex-1 flex-col rounded-xl border border-sky-200 bg-sky-50/50 dark:border-sky-900 dark:bg-sky-950/20">
    <p class="flex items-center gap-2 border-b border-sky-200 px-3 py-2 text-sm font-semibold dark:border-sky-900"><Ikon nama="Users" :ukuran="15" class="text-sky-600" /> {{ judul }} <span class="lencana ml-auto bg-sky-100 text-sky-700 dark:bg-sky-900/40 dark:text-sky-200">{{ penerima.length }} orang</span></p>
    <ol v-if="penerima.length" class="flex-1 space-y-1 overflow-y-auto p-2">
      <li v-for="(p, i) in penerima" :key="i" class="flex items-center gap-2 rounded-lg bg-white px-2.5 py-1.5 text-sm dark:bg-slate-900">
        <span class="angka w-6 text-right text-xs text-slate-400">{{ i + 1 }}.</span>
        <span class="min-w-0 flex-1"><b class="block truncate">{{ p.nama || '(nama kosong)' }}</b><span class="block truncate text-xs text-slate-500">{{ p.jabatan || p.instansi || '' }}</span></span>
        <span v-if="nilai" class="angka shrink-0 text-xs font-semibold">{{ rupiah(p.diterima ?? p.bruto ?? 0) }}</span>
      </li>
    </ol>
    <p v-else class="grid flex-1 place-items-center p-4 text-center text-xs text-slate-500">Belum ada penerima. Tambahkan di langkah "Uraian &amp; penerima".</p>
  </div>
</template>
