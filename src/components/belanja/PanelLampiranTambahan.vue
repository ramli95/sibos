<script setup>
// Rincian Tanda Terima Perorangan — kolektif dalam satu daftar atau satu lembar per orang.
// Tiap penerima berupa kartu buka-tutup agar daftar panjang (mis. 20 orang) tetap ringkas.
import { computed, ref } from 'vue'
import InputAngka from '@/components/InputAngka.vue'
import Ikon from '@/components/Ikon.vue'
import PilihOrang from '@/components/PilihOrang.vue'
import PilihPenanggungJawab from '@/components/PilihPenanggungJawab.vue'
import { rupiah } from '@/utils/format'

const props = defineProps({ f: { type: Object, required: true }, pegawai: { type: Array, default: () => [] } })
const f = props.f
if (!Array.isArray(f.lampiran.sopir)) f.lampiran.sopir = []
const daftar = computed(() => f.lampiran.sopir)
// Jumlah = Qty × harga satuan. Data lama (tanpa harga satuan) dilengkapi dari jumlah ÷ qty.
const angka = (v) => Number(String(v ?? '').replace(',', '.')) || 0
daftar.value.forEach((x) => { if (!x.harga && angka(x.qty) && angka(x.nilai)) x.harga = Math.round(angka(x.nilai) / angka(x.qty)) })
function hitung(x) { if (angka(x.qty) && angka(x.harga)) x.nilai = Math.round(angka(x.qty) * angka(x.harga)) }
const buka = ref(daftar.value.length ? -1 : null)
function tambah() {
  const akhir = daftar.value[daftar.value.length - 1]
  daftar.value.push({ nama: '', peran: akhir?.peran || '', qty: akhir?.qty || '', satuan: akhir?.satuan || '', harga: akhir?.harga || 0, nilai: akhir?.nilai || 0, uraian: akhir?.uraian || '' })
  buka.value = daftar.value.length - 1
}
const alih = (i) => { buka.value = buka.value === i ? -1 : i }
function hapus(i) { daftar.value.splice(i, 1); buka.value = -1 }
const total = computed(() => daftar.value.reduce((s, x) => s + (Number(x.nilai) || 0), 0))
</script>

<template>
  <!-- Rincian Tanda Terima Perorangan (dicentang di "Dokumen Pendukung") -->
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
    <div v-for="(x, i) in daftar" :key="i" :class="['overflow-hidden rounded-lg bg-white ring-1 dark:bg-slate-900', buka === i ? 'ring-biru/40' : 'ring-slate-200 dark:ring-slate-700']">
      <div class="flex items-center gap-2 p-2">
        <button type="button" class="flex min-w-0 flex-1 items-center gap-2 text-left" :aria-expanded="buka === i" :aria-label="`${buka === i ? 'Tutup' : 'Buka'} penerima ${i + 1}`" @click="alih(i)">
          <span class="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-biru/10 text-xs font-bold text-biru">{{ i + 1 }}</span>
          <span class="min-w-0 flex-1"><b class="block truncate text-sm">{{ x.nama || 'Penerima belum diisi' }}</b>
            <span class="block truncate text-xs text-slate-500">{{ [x.peran, x.qty && `${x.qty} ${x.satuan || ''}`].filter(Boolean).join(' · ') || 'Ketuk untuk mengisi' }}</span></span>
          <span class="angka shrink-0 text-sm font-semibold">{{ rupiah(x.nilai) }}</span>
          <Ikon :nama="buka === i ? 'ChevronUp' : 'ChevronDown'" :ukuran="16" class="shrink-0 text-slate-400" />
        </button>
        <button type="button" class="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-rose-600 hover:bg-rose-50" :aria-label="`Hapus ${x.nama || 'baris'}`" @click="hapus(i)"><Ikon nama="Trash2" :ukuran="15" /></button>
      </div>
      <div v-if="buka === i" class="grid gap-2 border-t border-slate-100 p-2 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] dark:border-slate-800">
        <PilihOrang :model-value="x.nama" :pegawai="pegawai" :placeholder="`Nama penerima ${i + 1} (pegawai/orang luar)`" @update:model-value="x.nama = $event" @pilih="(p) => { x.peran = p.jabatan || x.peran }" />
        <input v-model="x.peran" class="masukan py-2" placeholder="Sebagai, mis. Sopir / Juri" :aria-label="`Sebagai ${i + 1}`" />
        <input v-model="x.uraian" class="masukan py-2 sm:col-span-2" placeholder="Uraian, mis. Jasa sopir sewa mobil O2SN" :aria-label="`Uraian ${i + 1}`" />
        <div class="grid grid-cols-2 gap-2 sm:col-span-2 sm:grid-cols-[5rem_6rem_1fr_1fr]">
          <div><label class="label text-[11px]" :for="`tt-q${i}`">Qty</label><input :id="`tt-q${i}`" v-model="x.qty" type="number" min="0" step="any" class="masukan angka py-2" placeholder="1" @input="hitung(x)" /></div>
          <div><label class="label text-[11px]" :for="`tt-s${i}`">Satuan</label><input :id="`tt-s${i}`" v-model="x.satuan" class="masukan py-2" placeholder="hari/OK" /></div>
          <div><label class="label text-[11px]" :for="`tt-h${i}`">Harga satuan (Rp)</label><InputAngka :id="`tt-h${i}`" v-model="x.harga" class="masukan angka py-2" placeholder="0" @update:model-value="$nextTick(() => hitung(x))" /></div>
          <div><label class="label text-[11px]" :for="`tt-j${i}`">Jumlah (Rp) <span v-if="angka(x.qty) && angka(x.harga)" class="font-normal text-emerald-600">= Qty × harga</span></label>
            <InputAngka :id="`tt-j${i}`" v-model="x.nilai" :class="['masukan angka py-2', angka(x.qty) && angka(x.harga) && 'bg-emerald-50 dark:bg-emerald-950/30']" :readonly="!!(angka(x.qty) && angka(x.harga))" placeholder="0" /></div>
        </div>
      </div>
    </div>
    <p v-if="daftar.length" class="text-xs text-slate-500">{{ daftar.length }} penerima</p>
    <p v-if="daftar.length" class="text-right text-xs">Jumlah: <b class="angka">{{ rupiah(total) }}</b></p>
    <PilihPenanggungJawab v-model="f.lampiran.pj_terima_orang" id="pj-tt" :pegawai="pegawai.filter((p) => p.aktif !== false)" label="Penanggung jawab" />
  </div>
</template>
