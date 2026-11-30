<script setup>
// Gelombang 3 (no. 24, 41): lampiran nota/kuitansi (foto nota diunggah di rincian) dan tanda terima perorangan
// (mis. sopir sewa mobil) — kolektif dalam satu daftar atau satu lembar per orang.
import { computed } from 'vue'
import InputAngka from '@/components/InputAngka.vue'
import Ikon from '@/components/Ikon.vue'
import { rupiah } from '@/utils/format'

const props = defineProps({ f: { type: Object, required: true } })
const f = props.f
const daftar = computed(() => f.lampiran.sopir || (f.lampiran.sopir = []))
const tambah = () => daftar.value.push({ nama: '', peran: 'Sopir', nilai: 0, uraian: '' })
const total = computed(() => daftar.value.reduce((s, x) => s + (Number(x.nilai) || 0), 0))
</script>

<template>
  <div class="space-y-3">
    <h2 class="flex items-center gap-2 font-bold"><span class="grid h-8 w-8 place-items-center rounded-lg ikon-chip"><Ikon nama="Paperclip" :ukuran="17" /></span> Lampiran tambahan</h2>
    <label class="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 p-3 dark:border-slate-700">
      <input v-model="f.dokumen.lampiran_nota" type="checkbox" class="mt-0.5 h-5 w-5 accent-biru" />
      <span><b class="flex items-center gap-1.5 text-sm"><Ikon nama="ReceiptText" :ukuran="15" class="text-biru" /> Lampiran Nota/Kuitansi Toko</b>
        <span class="text-xs text-slate-500">Setelah disimpan, unggah foto nota/struk di halaman rincian (bagian "Foto nota/kuitansi"); SIBOS menyusunnya menjadi lembar lampiran — tidak perlu ditempel lagi.</span></span>
    </label>
    <label class="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 p-3 dark:border-slate-700">
      <input v-model="f.dokumen.tanda_terima_orang" type="checkbox" class="mt-0.5 h-5 w-5 accent-biru" />
      <span><b class="flex items-center gap-1.5 text-sm"><Ikon nama="Car" :ukuran="15" class="text-biru" /> Tanda Terima Perorangan (sopir, dll.)</b>
        <span class="text-xs text-slate-500">Untuk sewa mobil/transpor: nama dan besaran yang diterima sopir atau pihak lain.</span></span>
    </label>
    <div v-if="f.dokumen.tanda_terima_orang" class="space-y-2 rounded-xl bg-slate-50 p-3 dark:bg-slate-800/50">
      <div class="flex flex-wrap items-center gap-2">
        <span class="text-sm font-semibold">Bentuk:</span>
        <label v-for="m in [['kolektif', 'Kolektif (satu daftar)'], ['individu', 'Individu (satu lembar per orang)']]" :key="m[0]" :class="['cursor-pointer rounded-lg border px-2.5 py-1 text-xs font-semibold', f.lampiran.mode_terima === m[0] ? 'border-biru bg-biru text-white' : 'border-slate-300 bg-white dark:border-slate-600 dark:bg-slate-900']">
          <input v-model="f.lampiran.mode_terima" type="radio" :value="m[0]" class="sr-only" />{{ m[1] }}</label>
        <button type="button" class="tombol-garis ml-auto bg-white py-1.5 text-xs dark:bg-slate-900" @click="tambah"><Ikon nama="Plus" :ukuran="14" /> Orang</button>
      </div>
      <div v-for="(x, i) in daftar" :key="i" class="grid gap-2 sm:grid-cols-[1fr_8rem_9rem_auto]">
        <input v-model="x.nama" class="masukan py-2" placeholder="Nama penerima" :aria-label="`Nama penerima ${i + 1}`" />
        <input v-model="x.peran" class="masukan py-2" placeholder="Sopir" :aria-label="`Peran ${i + 1}`" />
        <InputAngka v-model="x.nilai" class="masukan angka py-2" placeholder="Besaran" :aria-label="`Besaran ${i + 1}`" />
        <button type="button" class="tombol px-2 text-rose-600" :aria-label="`Hapus ${x.nama || 'baris'}`" @click="daftar.splice(i, 1)"><Ikon nama="Trash2" :ukuran="16" /></button>
        <input v-model="x.uraian" class="masukan py-2 sm:col-span-3" placeholder="Uraian (mis. Jasa sopir sewa mobil kegiatan O2SN, 2 hari)" :aria-label="`Uraian ${i + 1}`" />
      </div>
      <p v-if="daftar.length" class="text-right text-xs">Jumlah: <b class="angka">{{ rupiah(total) }}</b></p>
    </div>
  </div>
</template>
