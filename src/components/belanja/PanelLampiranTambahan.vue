<script setup>
// Rincian Tanda Terima Perorangan (mis. sopir sewa mobil) — kolektif dalam satu daftar atau satu lembar per orang.
// Centangnya ada di "Dokumen yang dibuat".
import { computed } from 'vue'
import InputAngka from '@/components/InputAngka.vue'
import Ikon from '@/components/Ikon.vue'
import PilihOrang from '@/components/PilihOrang.vue'
import PilihPenanggungJawab from '@/components/PilihPenanggungJawab.vue'
import { rupiah } from '@/utils/format'

const props = defineProps({ f: { type: Object, required: true }, pegawai: { type: Array, default: () => [] } })
const f = props.f
if (!Array.isArray(f.lampiran.sopir)) f.lampiran.sopir = []
const daftar = computed(() => f.lampiran.sopir)
const tambah = () => daftar.value.push({ nama: '', peran: 'Sopir', qty: '', satuan: '', nilai: 0, uraian: '' })
const total = computed(() => daftar.value.reduce((s, x) => s + (Number(x.nilai) || 0), 0))
</script>

<template>
  <!-- Rincian Tanda Terima Perorangan (dicentang di "Dokumen yang dibuat") -->
  <div v-if="f.dokumen.tanda_terima_orang" class="space-y-2 rounded-xl bg-slate-50 p-3 dark:bg-slate-800/50">
    <p class="flex items-center gap-1.5 text-sm font-bold"><Ikon nama="Car" :ukuran="15" class="text-biru" /> Tanda Terima Perorangan</p>
    <div class="flex flex-wrap items-center gap-2">
      <span class="text-sm font-semibold">Bentuk:</span>
      <label v-for="m in [['kolektif', 'Kolektif (satu daftar)'], ['individu', 'Individu (satu lembar per orang)']]" :key="m[0]" :class="['cursor-pointer rounded-lg border px-2.5 py-1 text-xs font-semibold', f.lampiran.mode_terima === m[0] ? 'border-biru bg-biru text-white' : 'border-slate-300 bg-white dark:border-slate-600 dark:bg-slate-900']">
        <input v-model="f.lampiran.mode_terima" type="radio" :value="m[0]" class="sr-only" />{{ m[1] }}</label>
      <button type="button" class="tombol-garis ml-auto bg-white py-1.5 text-xs dark:bg-slate-900" @click="tambah"><Ikon nama="Plus" :ukuran="14" /> Orang</button>
    </div>
    <!-- Judul: DAFTAR TANDA TERIMA + teks tambahan, mis. SEWA MOBIL -->
    <div class="rounded-lg bg-white p-2 dark:bg-slate-900">
      <label class="label text-xs" for="tt-judul">Pelengkap judul</label>
      <div class="flex items-center gap-2"><span class="shrink-0 text-xs font-bold text-slate-500">DAFTAR TANDA TERIMA</span><input id="tt-judul" v-model="f.lampiran.judul_terima" class="masukan py-2 uppercase" placeholder="mis. SEWA MOBIL" /></div>
    </div>
    <div v-for="(x, i) in daftar" :key="i" class="flex gap-2 rounded-lg bg-white p-2 dark:bg-slate-900">
      <span class="grid h-9 w-7 shrink-0 place-items-center rounded-lg bg-biru/10 text-xs font-bold text-biru">{{ i + 1 }}</span>
      <div class="grid min-w-0 flex-1 gap-2 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <PilihOrang :model-value="x.nama" :pegawai="pegawai" :placeholder="`Nama penerima ${i + 1} (pegawai/orang luar)`" @update:model-value="x.nama = $event" @pilih="(p) => { x.peran = p.jabatan || x.peran }" />
        <input v-model="x.peran" class="masukan py-2" placeholder="Sebagai, mis. Sopir" :aria-label="`Sebagai ${i + 1}`" />
        <input v-model="x.uraian" class="masukan py-2 sm:col-span-2" placeholder="Uraian (mis. Jasa sopir sewa mobil O2SN)" :aria-label="`Uraian ${i + 1}`" />
        <div class="grid grid-cols-[5rem_6rem_1fr] gap-2 sm:col-span-2">
          <input v-model="x.qty" type="number" min="0" step="any" class="masukan angka py-2" placeholder="Qty" :aria-label="`Qty ${i + 1}`" />
          <input v-model="x.satuan" class="masukan py-2" placeholder="hari" :aria-label="`Satuan ${i + 1}`" />
          <InputAngka v-model="x.nilai" class="masukan angka py-2" placeholder="Jumlah (Rp)" :aria-label="`Jumlah ${i + 1}`" />
        </div>
      </div>
      <button type="button" class="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-rose-600 hover:bg-rose-50" :aria-label="`Hapus ${x.nama || 'baris'}`" @click="daftar.splice(i, 1)"><Ikon nama="Trash2" :ukuran="16" /></button>
    </div>
    <p v-if="daftar.length" class="text-xs text-slate-500">{{ daftar.length }} penerima</p>
    <p v-if="daftar.length" class="text-right text-xs">Jumlah: <b class="angka">{{ rupiah(total) }}</b></p>
    <PilihPenanggungJawab v-model="f.lampiran.pj_terima_orang" id="pj-tt" :pegawai="pegawai.filter((p) => p.aktif !== false)" label="Yang bertanda tangan (penanggung jawab)" />
  </div>
</template>
