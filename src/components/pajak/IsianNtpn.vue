<script setup>
// Isian NTPN + potongan gambar aslinya, dengan huruf yang mirip (4/A, 0/O, …) ditandai agar cukup dicocokkan sekilas.
// info: { teks, ragu:[indeks], gambar } dari services/bacaDokumenPajak.js (null = diketik/dibaca dari teks PDF)
import { computed } from 'vue'
import Ikon from '@/components/Ikon.vue'
import TombolSalin from '@/components/TombolSalin.vue'

const props = defineProps({ id: { type: String, required: true }, modelValue: { type: String, default: '' }, info: { type: Object, default: null }, cocok: Boolean })
const emit = defineEmits(['update:modelValue', 'update:cocok'])
const rapi = computed(() => String(props.modelValue || '').toUpperCase().replace(/[^A-Z0-9]/g, ''))
const asli = computed(() => props.info && rapi.value === props.info.teks)
const ragu = computed(() => new Set(asli.value ? props.info.ragu : []))
</script>

<template>
  <div>
    <label class="label flex items-center gap-1" :for="id">NTPN (16 karakter)
      <span v-if="rapi && rapi.length !== 16" class="font-semibold text-amber-600">· {{ rapi.length }}</span>
      <TombolSalin v-if="rapi.length === 16" class="ml-auto" ikon-saja :teks="rapi" nama="NTPN" /></label>
    <input :id="id" :value="modelValue" class="masukan kode uppercase tracking-wider" autocomplete="off" spellcheck="false" @input="emit('update:modelValue', $event.target.value)" />
    <div v-if="info?.gambar" class="mt-1.5 rounded-xl border border-slate-200 bg-white p-2 dark:border-slate-700 dark:bg-slate-900">
      <img :src="info.gambar" alt="Potongan NTPN dari gambar" class="mx-auto max-h-12 w-auto max-w-full rounded" />
      <div v-if="rapi" class="mt-1.5 flex justify-center gap-px sm:gap-0.5" aria-hidden="true">
        <span v-for="(h, i) in rapi" :key="i" :class="['kode grid h-6 min-w-0 flex-1 place-items-center rounded text-xs font-bold sm:max-w-6', ragu.has(i) && !cocok ? 'bg-amber-200 text-amber-900' : 'bg-slate-100 dark:bg-slate-800']">{{ h }}</span>
      </div>
      <button v-if="ragu.size && !cocok" type="button" class="mx-auto mt-2 flex items-center gap-1.5 rounded-lg bg-amber-100 px-2.5 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-200 dark:bg-amber-900/40 dark:text-amber-200" @click="emit('update:cocok', true)"><Ikon nama="ScanEye" :ukuran="14" /> Huruf kuning sudah cocok</button>
      <p v-else class="mt-1.5 flex items-center justify-center gap-1 text-[11px] font-semibold text-emerald-600"><Ikon nama="CircleCheck" :ukuran="13" /> {{ ragu.size ? 'Sudah dicocokkan' : 'Terbaca jelas' }}</p>
    </div>
  </div>
</template>
