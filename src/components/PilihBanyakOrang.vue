<script setup>
// Memilih beberapa orang (daftar hadir, penerima konsumsi): cari & pilih pegawai (jabatan ikut), atau ketik nama
// orang luar lalu Tambah. modelValue: [{ id, nama, jabatan }]
import { ref } from 'vue'
import { namaOrang } from '@/utils/dokumenSpj'
import { urutJabatan } from '@/utils/pegawai'
import Ikon from './Ikon.vue'
import PilihOrang from './PilihOrang.vue'

const props = defineProps({ modelValue: { type: Array, default: () => [] }, pegawai: { type: Array, default: () => [] } })
const emit = defineEmits(['update:modelValue'])
const ketik = ref('')
const ada = (nama) => props.modelValue.some((x) => x.nama === nama)
function tambahPegawai(p) {
  const nama = namaOrang(p)
  if (!ada(nama)) emit('update:modelValue', [...props.modelValue, { id: p.id, nama, jabatan: p.jabatan || '' }])
  ketik.value = ''
}
function tambahLuar() {
  const nama = ketik.value.trim()
  if (nama && !ada(nama)) emit('update:modelValue', [...props.modelValue, { id: null, nama, jabatan: '' }])
  ketik.value = ''
}
const semuaPegawai = () => emit('update:modelValue', [...props.modelValue, ...urutJabatan(props.pegawai.filter((p) => p.aktif !== false)).filter((p) => !ada(namaOrang(p))).map((p) => ({ id: p.id, nama: namaOrang(p), jabatan: p.jabatan || '' }))])
const hapus = (i) => emit('update:modelValue', props.modelValue.filter((_, j) => j !== i))
const ubahJabatan = (i, v) => emit('update:modelValue', props.modelValue.map((x, j) => (j === i ? { ...x, jabatan: v } : x)))
</script>

<template>
  <div class="space-y-2">
    <div class="flex gap-2">
      <PilihOrang v-model="ketik" :pegawai="pegawai.filter((p) => !ada(namaOrang(p)))" class="flex-1" placeholder="Cari pegawai, atau ketik nama orang luar" @pilih="tambahPegawai" @keydown.enter.prevent="tambahLuar" />
      <button type="button" class="tombol-garis px-2.5 text-xs" :disabled="!ketik.trim()" title="Tambah nama yang diketik (orang luar)" @click="tambahLuar"><Ikon nama="UserPlus" :ukuran="15" /> Tambah</button>
      <button type="button" class="tombol-garis px-2.5 text-xs" title="Tambahkan semua pegawai aktif" @click="semuaPegawai"><Ikon nama="Users" :ukuran="15" /> Semua</button>
    </div>
    <ol v-if="modelValue.length" class="max-h-72 space-y-1 overflow-y-auto">
      <li v-for="(x, i) in modelValue" :key="x.nama" class="flex items-center gap-2 rounded-lg bg-white px-2 py-1.5 text-sm dark:bg-slate-900">
        <span class="angka w-6 text-right text-xs text-slate-400">{{ i + 1 }}.</span>
        <span class="min-w-0 flex-1 truncate font-medium">{{ x.nama }}</span>
        <input :value="x.jabatan" class="masukan w-44 py-1 text-xs" placeholder="Jabatan/unsur" :aria-label="`Jabatan ${x.nama}`" @change="ubahJabatan(i, $event.target.value)" />
        <button type="button" class="text-slate-400 hover:text-rose-600" :aria-label="`Hapus ${x.nama}`" @click="hapus(i)"><Ikon nama="X" :ukuran="15" /></button>
      </li>
    </ol>
    <p class="text-xs text-slate-500">{{ modelValue.length }} nama dipilih — daftar dicetak sebanyak nama yang dipilih.</p>
  </div>
</template>
