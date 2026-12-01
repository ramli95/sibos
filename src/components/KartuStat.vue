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

// Kartu berwarna penuh (gradasi lembut satu warna). Setiap nada punya warna sendiri,
// GridStat memastikan kartu dalam satu kelompok tidak berwarna sama.
const NADA = {
  gelap: 'from-navy to-navy-tua shadow-navy/20 dark:from-[#1F3C8F] dark:to-[#15296A]',
  primer: 'from-[#2B6EF0] to-[#1A55C9] shadow-biru/20',
  tosca: 'from-[#22A896] to-[#16806F] shadow-[#22A08D]/20',
  kuning: 'from-[#EBA915] to-[#C2850A] shadow-[#E3A414]/20',
  sukses: 'from-[#1F9D5C] to-[#16784A] shadow-emerald-600/20',
  peringatan: 'from-[#F27A1A] to-[#D35F0B] shadow-orange-500/20',
  bahaya: 'from-[#E5485F] to-[#C42F48] shadow-rose-600/20',
  ungu: 'from-[#7B61F0] to-[#5B41D0] shadow-violet-500/20',
  langit: 'from-[#1E9BD7] to-[#1279B0] shadow-sky-500/20',
  mawar: 'from-[#D9488F] to-[#B32F72] shadow-pink-500/20',
}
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
             :class="['group relative isolate flex min-h-[124px] w-full flex-col overflow-hidden rounded-2xl bg-gradient-to-br p-4 text-left text-white shadow-md transition duration-200 sm:min-h-[132px] sm:p-5',
                      NADA[props.nada] || NADA.primer,
                      props.bisaKlik && 'hover:-translate-y-0.5 hover:shadow-lg focus-visible:outline-none active:scale-[0.98]',
                      props.aktif ? 'ring-[3px] ring-white/90 ring-offset-2 ring-offset-latar dark:ring-offset-[#0E131D]' : '']">
    <span class="pointer-events-none absolute -right-8 -top-10 -z-10 h-28 w-28 rounded-full bg-white/10 transition group-hover:scale-110" aria-hidden="true" />
    <span class="pointer-events-none absolute -bottom-12 -right-2 -z-10 h-24 w-24 rounded-full bg-white/[0.06]" aria-hidden="true" />

    <div class="flex items-start justify-between gap-2">
      <span class="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white/20 ring-1 ring-white/25">
        <Ikon :nama="props.ikon" :ukuran="19" />
      </span>
      <Ikon v-if="props.aktif" nama="Filter" :ukuran="15" class="text-white/80" />
    </div>
    <p :class="['angka mt-3 whitespace-nowrap font-extrabold leading-none tracking-tight', ukuranAngka]" :title="String(props.nilai ?? '')">
      <span v-if="props.memuat" class="inline-block h-7 w-12 animate-pulse rounded-lg bg-white/25 align-middle" />
      <template v-else>{{ props.nilai }}</template>
    </p>
    <p class="mt-1.5 text-[13px] font-semibold leading-tight text-white/95 sm:text-sm">{{ props.judul }}</p>
    <p v-if="props.sub" class="mt-0.5 truncate text-[11px] text-white/80 sm:text-xs">{{ props.sub }}</p>
    <div v-if="props.persen != null" class="mt-2.5 h-1.5 overflow-hidden rounded-full bg-white/25">
      <div class="h-full rounded-full bg-white/90 transition-all duration-500" :style="{ width: Math.min(100, Math.max(0, props.persen)) + '%' }" />
    </div>
  </component>
</template>
