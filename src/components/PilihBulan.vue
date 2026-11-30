<script setup>
// Pengganti <input type="month">: nama bulan selalu berbahasa Indonesia (input bawaan browser mengikuti bahasa perangkat).
// v-model berformat 'YYYY-MM'.
import { computed } from 'vue'
import { NAMA_BULAN } from '@/utils/format'

const props = defineProps({ modelValue: { type: String, default: '' }, id: { type: String, default: '' }, kosong: Boolean })
const emit = defineEmits(['update:modelValue', 'change'])
const tahunIni = new Date().getFullYear()
const th = computed(() => String(props.modelValue || '').slice(0, 4))
const bl = computed(() => String(props.modelValue || '').slice(5, 7))
const daftarTahun = computed(() => {
  const s = new Set([tahunIni - 2, tahunIni - 1, tahunIni, tahunIni + 1])
  if (th.value) s.add(Number(th.value))
  return [...s].sort((a, b) => b - a)
})
function ganti(t, b) {
  if (!t || !b) { if (props.kosong && !t && !b) { emit('update:modelValue', ''); emit('change', '') } return }
  const v = `${t}-${String(b).padStart(2, '0')}`
  emit('update:modelValue', v); emit('change', v)
}
</script>

<template>
  <span class="inline-flex w-full min-w-[12rem] gap-1.5">
    <select :id="props.id" class="masukan min-w-0 flex-[3]" :value="bl" aria-label="Bulan" @change="ganti(th || tahunIni, $event.target.value)">
      <option v-if="props.kosong || !bl" value="">— Bulan —</option>
      <option v-for="(n, i) in NAMA_BULAN" :key="n" :value="String(i + 1).padStart(2, '0')">{{ n }}</option>
    </select>
    <select class="masukan min-w-0 flex-[2]" :value="th" aria-label="Tahun" @change="ganti($event.target.value, bl || '01')">
      <option v-if="!th" value="">— Tahun —</option>
      <option v-for="t in daftarTahun" :key="t" :value="String(t)">{{ t }}</option>
    </select>
  </span>
</template>
