<script setup>
// Kotak isian nama dengan pencarian pegawai: daftar hanya menampilkan nama. Memilih pegawai → emit 'pilih' (data
// pegawai lengkap); mengetik nama orang luar tetap boleh (emit 'update:modelValue' saja).
import { ref, computed } from 'vue'
import { namaOrang } from '@/utils/dokumenSpj'
import Ikon from './Ikon.vue'

const props = defineProps({ modelValue: { type: String, default: '' }, pegawai: { type: Array, default: () => [] }, id: String, placeholder: { type: String, default: 'Ketik nama pegawai atau orang luar' } })
const emit = defineEmits(['update:modelValue', 'pilih'])
const buka = ref(false)
const sorot = ref(0)
const daftar = computed(() => {
  const q = String(props.modelValue || '').trim().toLowerCase()
  return props.pegawai.filter((p) => p.aktif !== false).map((p) => ({ p, nama: namaOrang(p) }))
    .filter((x) => !q || x.nama.toLowerCase().includes(q)).slice(0, 8)
})
const tutupNanti = () => setTimeout(() => (buka.value = false), 150)
function pilih(x) { emit('update:modelValue', x.nama); emit('pilih', x.p); buka.value = false }
function tombol(e) {
  if (!buka.value || !daftar.value.length) return
  if (e.key === 'ArrowDown') { e.preventDefault(); sorot.value = (sorot.value + 1) % daftar.value.length }
  else if (e.key === 'ArrowUp') { e.preventDefault(); sorot.value = (sorot.value - 1 + daftar.value.length) % daftar.value.length }
  else if (e.key === 'Enter') { e.preventDefault(); pilih(daftar.value[sorot.value]) }
  else if (e.key === 'Escape') buka.value = false
}
</script>

<template>
  <div class="relative">
    <Ikon nama="Search" :ukuran="15" class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
    <input :id="id" :value="modelValue" class="masukan py-2 pl-9" :placeholder="placeholder" autocomplete="off" role="combobox" :aria-expanded="buka"
           @input="emit('update:modelValue', $event.target.value); buka = true; sorot = 0" @focus="buka = true" @blur="tutupNanti" @keydown="tombol" />
    <ul v-if="buka && daftar.length" class="absolute inset-x-0 top-full z-30 mt-1 max-h-64 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1 shadow-angkat dark:border-slate-700 dark:bg-slate-900" role="listbox">
      <li v-for="(x, i) in daftar" :key="x.p.id" role="option" :aria-selected="i === sorot"
          :class="['cursor-pointer rounded-lg px-3 py-2 text-sm', i === sorot ? 'bg-biru/10 text-biru' : 'hover:bg-slate-100 dark:hover:bg-slate-800']" @mousedown.prevent="pilih(x)">{{ x.nama }}</li>
    </ul>
  </div>
</template>
