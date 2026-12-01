<script setup>
// Tombol tampilan Kartu / Baris untuk setiap daftar. Pilihan diingat per perangkat (localStorage `sibos.tampil.<kunci>`).
import { onMounted } from 'vue'
import Ikon from './Ikon.vue'
const props = defineProps({ modelValue: { type: String, default: 'kartu' }, kunci: { type: String, required: true } })
const emit = defineEmits(['update:modelValue'])
onMounted(() => { try { const v = localStorage.getItem(`sibos.tampil.${props.kunci}`); if (v && v !== props.modelValue) emit('update:modelValue', v) } catch { /* abaikan */ } })
function pilih(v) { emit('update:modelValue', v); try { localStorage.setItem(`sibos.tampil.${props.kunci}`, v) } catch { /* abaikan */ } }
</script>

<template>
  <div class="flex shrink-0 rounded-xl border border-slate-200/80 bg-slate-100/80 p-0.5 dark:border-slate-700/50 dark:bg-slate-800/60" role="group" aria-label="Tampilan daftar">
    <button v-for="[k, ik, j] in [['kartu', 'LayoutGrid', 'Kartu'], ['baris', 'Rows3', 'Baris']]" :key="k" type="button" :title="j" :aria-label="`Tampilan ${j}`" :aria-pressed="props.modelValue === k"
            :class="['grid h-8 w-9 place-items-center rounded-lg', props.modelValue === k ? 'bg-white text-biru shadow-kartu ring-1 ring-slate-200/70 dark:bg-slate-700 dark:text-blue-300 dark:ring-slate-600/60' : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200']" @click="pilih(k)"><Ikon :nama="ik" :ukuran="16" /></button>
  </div>
</template>
