<script setup>
// Dasbor Bulanan uang BOSP (menu Buku Kas). Catatan Kas pindah ke Kas Lain & Iuran; Catatan Pribadi dihapus dari menu.
import Ikon from '@/components/Ikon.vue'
import TabBulanan from './TabBulanan.vue'
</script>

<template>
  <div class="space-y-5">
    <div class="kartu flex flex-wrap items-center gap-3 p-4 sm:p-5">
      <span class="grid h-12 w-12 shrink-0 place-items-center rounded-2xl ikon-chip-tosca"><Ikon nama="ChartColumn" :ukuran="24" /></span>
      <div class="min-w-0 flex-1">
        <p class="text-xs font-semibold uppercase tracking-wider text-[#167A6B] dark:text-teal-300">Buku kas</p>
        <h1 class="text-lg font-extrabold sm:text-xl">Dasbor Bulanan</h1>
      </div>
    </div>
    <TabBulanan />
  </div>
</template>
