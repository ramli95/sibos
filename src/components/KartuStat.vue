<script setup>
import { computed } from 'vue'
// Kartu statistik ringkas: ikon di kiri atas, angka besar, label di bawahnya.
// Warna dibatasi pada "nada": primer & gelap (biru/navy) untuk data biasa,
// sukses / peringatan / bahaya hanya bila angkanya bermakna status.
import Ikon from './Ikon.vue'

const props = defineProps({
  judul: String,
  nilai: [Number, String],
  ikon: String,
  nada: { type: String, default: 'primer' },
  sub: String,
  persen: Number, // 0–100, menampilkan bilah kemajuan
  aktif: Boolean,
  memuat: Boolean,
  bisaKlik: { type: Boolean, default: true },
  ringkas: Boolean, // nilai panjang (rupiah): huruf lebih kecil, satu baris
})
const emit = defineEmits(['klik'])

// Redesain: kartu putih bersih dengan aksen warna (garis atas, chip ikon, bilah kemajuan).
// Hanya nada "gelap" yang tetap kartu navy penuh sebagai satu kartu penekanan.
const NADA = {
  primer: { garis: 'bg-biru', chip: 'bg-blue-100 text-blue-700 dark:bg-blue-400/15 dark:text-blue-300', isi: 'bg-biru', cincin: 'ring-biru' },
  tosca: { garis: 'bg-tosca', chip: 'bg-teal-100 text-teal-700 dark:bg-teal-400/15 dark:text-teal-300', isi: 'bg-tosca', cincin: 'ring-tosca' },
  kuning: { garis: 'bg-kuning', chip: 'bg-amber-100 text-amber-700 dark:bg-amber-400/15 dark:text-amber-300', isi: 'bg-kuning', cincin: 'ring-kuning' },
  sukses: { garis: 'bg-emerald-500', chip: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300', isi: 'bg-emerald-500', cincin: 'ring-emerald-500' },
  peringatan: { garis: 'bg-orange-500', chip: 'bg-orange-100 text-orange-700 dark:bg-orange-400/15 dark:text-orange-300', isi: 'bg-orange-500', cincin: 'ring-orange-500' },
  bahaya: { garis: 'bg-rose-500', chip: 'bg-rose-100 text-rose-700 dark:bg-rose-400/15 dark:text-rose-300', isi: 'bg-rose-500', cincin: 'ring-rose-500' },
}
const gelap = computed(() => props.nada === 'gelap')
const n = computed(() => NADA[props.nada] || NADA.primer)
// Angka selalu utuh (tidak disingkat/terpotong): huruf mengecil sesuai panjang angka
const ukuranAngka = computed(() => {
  const n = String(props.nilai ?? '').length
  if (n >= 17) return 'text-[0.8rem] sm:text-base'
  if (n >= 15) return 'text-[0.95rem] sm:text-lg'
  if (n >= 12) return 'text-lg sm:text-xl'
  return props.ringkas ? 'text-xl sm:text-2xl' : 'text-[1.75rem] sm:text-3xl'
})
</script>

<template>
  <component :is="props.bisaKlik ? 'button' : 'div'" :type="props.bisaKlik ? 'button' : null" @click="props.bisaKlik && emit('klik')"
             :class="['group relative isolate flex min-h-[124px] w-full flex-col overflow-hidden rounded-2xl p-4 text-left transition duration-200 sm:min-h-[132px] sm:p-5',
                      gelap ? 'bg-gradient-to-br from-navy to-navy-tua text-white shadow-md shadow-navy/20 dark:from-[#1F3C8F] dark:to-[#15296A]'
                            : 'border border-slate-200/80 bg-white text-slate-900 shadow-kartu dark:border-slate-700/50 dark:bg-[#161D2B] dark:text-white',
                      props.bisaKlik && 'hover:-translate-y-0.5 hover:shadow-angkat focus-visible:outline-none active:scale-[0.98]',
                      props.aktif ? ['ring-2 ring-offset-2 ring-offset-latar dark:ring-offset-[#0E131D]', gelap ? 'ring-navy' : n.cincin] : '']">
    <span v-if="!gelap" :class="['absolute inset-x-0 top-0 h-1', n.garis]" aria-hidden="true" />
    <span v-else class="pointer-events-none absolute -right-6 -top-8 -z-10 h-24 w-24 rounded-full bg-white/10 transition group-hover:scale-110" aria-hidden="true" />

    <div class="flex items-start justify-between gap-2">
      <span :class="['grid h-10 w-10 shrink-0 place-items-center rounded-xl', gelap ? 'bg-white/15 ring-1 ring-white/20' : n.chip]">
        <Ikon :nama="props.ikon" :ukuran="19" />
      </span>
      <Ikon v-if="props.aktif" nama="Filter" :ukuran="15" :class="gelap ? 'text-white/80' : 'text-slate-400'" />
    </div>
    <p :class="['angka mt-3 whitespace-nowrap font-extrabold leading-none tracking-tight', ukuranAngka]" :title="String(props.nilai ?? '')">
      <span v-if="props.memuat" :class="['inline-block h-7 w-12 animate-pulse rounded-lg align-middle', gelap ? 'bg-white/25' : 'bg-slate-200 dark:bg-slate-700']" />
      <template v-else>{{ props.nilai }}</template>
    </p>
    <p :class="['mt-1.5 text-[13px] font-semibold leading-tight sm:text-sm', gelap ? 'text-white/95' : 'text-slate-700 dark:text-slate-200']">{{ props.judul }}</p>
    <p v-if="props.sub" :class="['mt-0.5 truncate text-[11px] sm:text-xs', gelap ? 'text-white/75' : 'text-slate-500 dark:text-slate-400']">{{ props.sub }}</p>
    <div v-if="props.persen != null" :class="['mt-auto h-1.5 overflow-hidden rounded-full pt-0', gelap ? 'bg-white/25' : 'bg-slate-100 dark:bg-slate-700/70']" style="margin-top: 0.6rem">
      <div :class="['h-full rounded-full transition-all duration-500', gelap ? 'bg-white/90' : n.isi]" :style="{ width: Math.min(100, Math.max(0, props.persen)) + '%' }" />
    </div>
  </component>
</template>
