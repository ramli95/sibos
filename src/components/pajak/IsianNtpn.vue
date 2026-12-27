<script setup>
// Isian NTPN. Bila dibaca dari gambar dan ada huruf yang mirip (4/A, 0/O, 5/S, …), potongan gambarnya tampil SEKALI untuk dicocokkan;
// setelah ditekan "Sudah sesuai" kotaknya hilang. Selanjutnya NTPN cukup diubah langsung di kolomnya.
// info: { teks, ragu:[indeks], gambar } dari services/bacaDokumenPajak.js (null = diketik/dibaca dari teks PDF)
import { computed, ref, watch } from 'vue'
import Ikon from '@/components/Ikon.vue'
import TombolSalin from '@/components/TombolSalin.vue'

const props = defineProps({ id: { type: String, required: true }, modelValue: { type: String, default: '' }, info: { type: Object, default: null }, cocok: Boolean })
const emit = defineEmits(['update:modelValue', 'update:cocok'])
const rapi = computed(() => String(props.modelValue || '').toUpperCase().replace(/[^A-Z0-9]/g, ''))
const asli = computed(() => props.info && rapi.value === props.info.teks)
const ragu = computed(() => new Set(asli.value ? props.info.ragu : []))
const lihat = ref(false) // dibuka lagi lewat ikon mata
watch(() => props.info, () => { lihat.value = false })
const perlu = computed(() => !!props.info?.gambar && !props.cocok && (props.info.ragu || []).length > 0)
function sesuai() { lihat.value = false; emit('update:cocok', true) }
</script>

<template>
  <div>
    <div class="label flex h-5 items-center gap-1"><label :for="id">NTPN (16 karakter)</label>
      <span v-if="rapi && rapi.length !== 16" class="font-semibold text-amber-600">· {{ rapi.length }}</span>
      <span class="ml-auto flex items-center gap-1.5">
        <button v-if="info?.gambar && !perlu" type="button" class="text-slate-400 hover:text-biru" :title="lihat ? 'Tutup gambar' : 'Lihat gambar NTPN'" :aria-label="lihat ? 'Tutup gambar NTPN' : 'Lihat gambar NTPN'" @click="lihat = !lihat"><Ikon :nama="lihat ? 'EyeOff' : 'Eye'" :ukuran="15" /></button>
        <TombolSalin v-if="rapi.length === 16" ikon-saja :teks="rapi" nama="NTPN" />
      </span></div>
    <input :id="id" :value="modelValue" class="masukan kode uppercase tracking-wider" autocomplete="off" spellcheck="false" @input="emit('update:modelValue', $event.target.value)" />
    <div v-if="perlu || lihat" class="mt-1.5 rounded-xl border border-slate-200 bg-white p-2 dark:border-slate-700 dark:bg-slate-900">
      <img :src="info.gambar" alt="Potongan NTPN dari gambar" class="mx-auto max-h-12 w-auto max-w-full rounded" />
      <template v-if="perlu">
        <div v-if="rapi" class="mt-1.5 flex justify-center gap-px sm:gap-0.5" aria-hidden="true">
          <span v-for="(h, i) in rapi" :key="i" :class="['kode grid h-6 min-w-0 flex-1 place-items-center rounded text-xs font-bold sm:max-w-6', ragu.has(i) ? 'bg-amber-200 text-amber-900' : 'bg-slate-100 dark:bg-slate-800']">{{ h }}</span>
        </div>
        <button type="button" class="mx-auto mt-2 flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700" @click="sesuai"><Ikon nama="Check" :ukuran="14" /> Sudah sesuai</button>
      </template>
    </div>
  </div>
</template>
