<script setup>
// Tombol salin kecil: teks bisa ditampilkan bersama ikonnya, berubah menjadi centang sesaat setelah disalin.
// - teks: yang disalin · tampil: yang terlihat (bila beda, mis. NIP berspasi) · label: awalan kecil ("NIP")
import { ref } from 'vue'
import { salinTeks } from '@/utils/salin'
import Ikon from './Ikon.vue'

const props = defineProps({
  teks: { type: [String, Number], default: '' },
  tampil: { type: String, default: '' },
  label: { type: String, default: '' },
  nama: { type: String, default: '' }, // sebutan untuk pesan & pembaca layar, mis. "NPWP Ramli"
  ukuran: { type: Number, default: 13 },
  ikonSaja: Boolean,
  chip: Boolean, // bentuk lencana (HP)
  utuh: Boolean, // teks tidak dipotong (kolom tabel)
})
const sudah = ref(false)
let tunda = null
async function salin() {
  if (!props.teks) return
  await salinTeks(String(props.teks), `${props.nama || props.label || 'Teks'} disalin.`)
  sudah.value = true
  clearTimeout(tunda)
  tunda = setTimeout(() => (sudah.value = false), 1600)
}
</script>

<template>
  <button type="button" :title="`Salin ${props.nama || props.label}`" :aria-label="`Salin ${props.nama || props.label}`"
          :class="['group/salin inline-flex items-center gap-1.5 rounded-md text-left transition', props.utuh ? 'whitespace-nowrap' : 'max-w-full',
                   props.ikonSaja ? 'h-7 w-7 shrink-0 justify-center hover:bg-blue-50 dark:hover:bg-slate-700'
                   : props.chip ? 'border border-slate-200 bg-white px-1.5 py-1 text-xs font-semibold dark:border-slate-700 dark:bg-slate-800' : '-mx-1 px-1 py-0.5 hover:bg-blue-50 dark:hover:bg-slate-700']"
          @click.stop.prevent="salin">
    <span v-if="props.label && !props.ikonSaja" :class="['shrink-0 text-[10px] font-bold uppercase tracking-wide text-slate-400', props.chip ? '' : 'w-9']">{{ props.label }}</span>
    <span v-if="!props.ikonSaja && !props.chip" :class="['kode text-xs', props.utuh ? '' : 'min-w-0 truncate']">{{ props.tampil || props.teks }}</span>
    <Ikon :nama="sudah ? 'Check' : 'Copy'" :ukuran="props.ukuran" :class="sudah ? 'text-emerald-600' : 'text-biru/70 group-hover/salin:text-biru'" />
  </button>
</template>
