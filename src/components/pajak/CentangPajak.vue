<script setup>
// "Pajak yang dikenakan": daftar centang pajak. Dipakai formulir Belanja dan menu Pajak (Asisten Pajak),
// sehingga keduanya mengubah catatan yang sama: pajak_pilih (centang) dan pajak_nilai (nilai yang diubah).
import { ref } from 'vue'
import { WARNA_PAJAK } from '@/config/pajak'
import { rupiah } from '@/utils/format'
import InputAngka from '@/components/InputAngka.vue'
import Ikon from '@/components/Ikon.vue'

defineProps({ kandidat: { type: Array, default: () => [] }, kosong: { type: String, default: 'Tambahkan item dulu.' } })
const pilih = defineModel('pilih', { type: Object, default: () => ({}) })
const nilai = defineModel('nilai', { type: Object, default: () => ({}) })
// Pembeda jenis pajak yang sama (mis. dua PPh 23: jasa dan sewa harta)
const SUB = { pph23_jasa: 'jasa', pph23_sewa: 'sewa harta', pph42_sewa: 'sewa tanah/bangunan', pph42_konstruksi: 'konstruksi', ppn_siplah: 'SIPLah', pph22_siplah: 'SIPLah', pph21_bukan_pegawai: 'bukan pegawai' }
const ubah = ref('') // kunci pajak yang nilainya sedang diubah
const alih = (p) => { pilih.value = { ...pilih.value, [p.kunci]: !p.aktif } }
function aturNilai(k, v) { const n = { ...nilai.value }; if (v === '' || v == null) delete n[k]; else n[k] = Math.round(Number(v) || 0); nilai.value = n }
</script>

<template>
  <div class="space-y-3">
    <div v-if="!kandidat.length" class="text-sm text-slate-500">{{ kosong }}</div>
    <label v-for="p in kandidat" :key="p.kunci" :class="['flex cursor-pointer flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border p-3 text-sm', p.aktif ? 'border-biru bg-biru/5 dark:bg-blue-950/30' : 'border-slate-200 dark:border-slate-700']">
      <input type="checkbox" :checked="p.aktif" class="h-5 w-5 shrink-0 accent-biru" @change="alih(p)" />
      <span :class="['lencana shrink-0', WARNA_PAJAK[p.jenis]]">{{ p.jenis }}<template v-if="SUB[p.kunci]"> · {{ SUB[p.kunci] }}</template></span>
      <span class="order-last w-full pl-8 text-xs text-slate-500 sm:order-none sm:w-auto sm:min-w-0 sm:flex-1 sm:pl-0"><span v-if="p.usulan" class="mr-1 rounded bg-emerald-100 px-1.5 py-0.5 font-semibold text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">usulan</span><template v-if="p.tarif != null">{{ p.tarif }}% × </template>{{ rupiah(p.dasar) }} — {{ p.ket }}<span v-if="p.dasar_hukum && p.aktif" class="block text-[11px] italic">{{ p.dasar_hukum }}</span></span>
      <span class="ml-auto flex items-center gap-1.5" @click.prevent>
        <InputAngka v-if="ubah === p.kunci" :model-value="p.nilai" class="masukan angka w-32 py-1 text-right" :aria-label="`Nilai ${p.jenis}`" @update:model-value="aturNilai(p.kunci, $event)" @keyup.enter="ubah = ''" @blur="ubah = ''" />
        <b v-else :class="['angka', !p.aktif && 'text-slate-400 line-through']">{{ rupiah(p.nilai) }}</b>
        <span v-if="p.diubah" class="lencana bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200" :title="`Usulan ${rupiah(p.nilai_usulan)}`">manual</span>
        <button v-if="p.aktif" type="button" class="grid h-7 w-7 place-items-center rounded-lg text-slate-400 hover:bg-biru/10 hover:text-biru" :title="ubah === p.kunci ? 'Selesai' : 'Ubah nilai pajak'" :aria-label="`Ubah nilai ${p.jenis}`" @click="ubah = ubah === p.kunci ? '' : p.kunci"><Ikon :nama="ubah === p.kunci ? 'Check' : 'Pencil'" :ukuran="14" /></button>
        <button v-if="p.diubah" type="button" class="grid h-7 w-7 place-items-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600" title="Kembalikan nilai usulan" :aria-label="`Kembalikan nilai ${p.jenis}`" @click="aturNilai(p.kunci, '')"><Ikon nama="RotateCcw" :ukuran="14" /></button>
      </span>
    </label>
  </div>
</template>
