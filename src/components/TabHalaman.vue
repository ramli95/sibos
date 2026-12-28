<script setup>
// Tab halaman bersama (gaya segmen): satu tampilan untuk semua halaman bertab.
// - daftar: [{ kunci, judul, ikon }]
// - aktif: kunci tab aktif
// - nada: warna ikon tab aktif (lihat config/nada.js); bila kosong ikut menu rute ini
// - turAwalan: bila diisi, tiap tombol diberi data-tur="<turAwalan><kunci>"
// Slot: #awal="{ t, i, aktif }" (sebelum ikon), #akhir="{ t, i, aktif }" (mis. lencana jumlah)
import { computed, ref, watch, nextTick, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import { nada as ambilNada } from '@/config/nada'
import { nadaUntukRute } from '@/config/menu'
import Ikon from './Ikon.vue'

const props = defineProps({
  daftar: { type: Array, required: true },
  aktif: { type: String, default: '' },
  label: { type: String, default: 'Bagian halaman' },
  nada: { type: String, default: '' },
  turAwalan: { type: String, default: '' },
  penuh: Boolean, // tombol mengisi lebar (untuk 2–3 tab)
})
const emit = defineEmits(['pilih'])
const route = useRoute()
const warna = computed(() => ambilNada(props.nada || nadaUntukRute(route.path)).ikon)
// Tab banyak bisa digeser ke samping: tab aktif selalu terlihat utuh
const wadah = ref(null)
async function tampilkanAktif() {
  await nextTick()
  const w = wadah.value, el = w?.querySelector('[aria-selected="true"]')
  if (el && (el.offsetLeft < w.scrollLeft + 8 || el.offsetLeft + el.offsetWidth > w.scrollLeft + w.clientWidth - 8)) w.scrollTo({ left: el.offsetLeft - (w.clientWidth - el.offsetWidth) / 2 })
}
onMounted(tampilkanAktif)
watch(() => props.aktif, tampilkanAktif)
</script>

<template>
  <div ref="wadah" class="tanpa-penggulir relative flex gap-1 overflow-x-auto rounded-2xl border border-slate-200/80 bg-slate-100/80 p-1 dark:border-slate-700/50 dark:bg-slate-800/50"
       role="tablist" :aria-label="props.label">
    <button v-for="(t, i) in props.daftar" :key="t.kunci" type="button" role="tab" :aria-selected="props.aktif === t.kunci"
            :data-tur="props.turAwalan ? `${props.turAwalan}${t.kunci}` : null"
            :class="['relative flex shrink-0 items-center justify-center gap-2 rounded-xl px-3.5 py-2 text-sm font-semibold transition',
                     props.penuh ? 'flex-1 sm:flex-none' : '',
                     props.aktif === t.kunci
                       ? 'bg-white text-slate-900 shadow-kartu ring-1 ring-slate-200/70 dark:bg-slate-700 dark:text-white dark:ring-slate-600/60'
                       : 'text-slate-600 hover:bg-white/60 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-700/40 dark:hover:text-slate-100']"
            @click="emit('pilih', t.kunci)">
      <slot name="awal" :t="t" :i="i" :aktif="props.aktif === t.kunci" />
      <Ikon :nama="t.ikon" :ukuran="17" :class="props.aktif === t.kunci ? warna : 'text-slate-400 dark:text-slate-500'" />
      {{ t.judul }}
      <slot name="akhir" :t="t" :i="i" :aktif="props.aktif === t.kunci" />
    </button>
  </div>
</template>
