<script setup>
// Buku Pembantu Pajak: "Status pajak" (per transaksi, merah = belum dibayar) dan "Terima–setor" (buku dengan saldo, susunan cetakan).
import { ref } from 'vue'
import Ikon from '@/components/Ikon.vue'
import StatusPajak from './StatusPajak.vue'
import BukuTerimaSetor from './BukuTerimaSetor.vue'

const tampilan = ref('status')
const TAMPILAN = [['status', 'Status pajak', 'ListChecks'], ['buku', 'Terima–setor', 'BookOpenText']]
</script>

<template>
  <div class="space-y-4">
    <div class="flex w-fit gap-1 rounded-xl border border-slate-200/80 bg-slate-100/80 p-0.5 dark:border-slate-700/50 dark:bg-slate-800/60" role="tablist" aria-label="Tampilan buku pajak" data-tur="buku-pajak-tampilan">
      <button v-for="[k, l, ik] in TAMPILAN" :key="k" type="button" role="tab" :aria-selected="tampilan === k" @click="tampilan = k"
              :class="['flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-semibold transition', tampilan === k ? 'bg-white text-biru shadow-kartu ring-1 ring-slate-200/70 dark:bg-slate-700 dark:text-blue-300 dark:ring-slate-600/60' : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200']"><Ikon :nama="ik" :ukuran="16" /> {{ l }}</button>
    </div>
    <StatusPajak v-if="tampilan === 'status'" />
    <BukuTerimaSetor v-else />
  </div>
</template>
