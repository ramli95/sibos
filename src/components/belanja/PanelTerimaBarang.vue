<script setup>
// Tanda Terima Barang: barang hasil belanja diserahkan ke pemakai (mis. foto siswa / map rapor ke wali kelas).
// Kolektif dalam satu daftar atau satu lembar per penerima. Ikut Paket SPJ bila dicentang.
import { computed } from 'vue'
import Ikon from '@/components/Ikon.vue'

const props = defineProps({ f: { type: Object, required: true }, pegawai: { type: Array, default: () => [] }, item: { type: Array, default: () => [] } })
const f = props.f
if (!Array.isArray(f.lampiran.terima_barang)) f.lampiran.terima_barang = []
const daftar = computed(() => f.lampiran.terima_barang)
const barangAwal = computed(() => props.item[0] || {})
function tambah() {
  const akhir = daftar.value[daftar.value.length - 1]
  daftar.value.push({ nama: '', jabatan: akhir?.jabatan?.replace(/\s+\S+$/, ' ') || 'Wali Kelas ', barang: akhir?.barang || barangAwal.value.nama || '', jumlah: akhir?.jumlah ?? '', satuan: akhir?.satuan || barangAwal.value.satuan || '', ket: '' })
}
const aktif = computed(() => props.pegawai.filter((p) => p.aktif !== false))
// Nama dipilih dari data pegawai → jabatan & NIP ikut terisi (tetap bisa diubah)
function cocokkan(x) {
  const p = aktif.value.find((y) => y.nama === x.nama || `${y.gelar_depan ? y.gelar_depan + ' ' : ''}${y.nama}${y.gelar_belakang ? ', ' + y.gelar_belakang : ''}` === x.nama)
  if (!p) return
  x.nip = p.nip || ''
  if (!x.jabatan || /^Wali Kelas\s*$/.test(x.jabatan)) x.jabatan = p.wali_kelas ? `Wali Kelas ${p.wali_kelas}` : x.jabatan || p.jabatan || ''
}
</script>

<template>
  <div class="space-y-3">
    <label class="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 p-3 dark:border-slate-700">
      <input v-model="f.dokumen.tanda_terima_barang" type="checkbox" class="mt-0.5 h-5 w-5 accent-biru" />
      <span><b class="flex items-center gap-1.5 text-sm"><Ikon nama="HandHelping" :ukuran="15" class="text-biru" /> Tanda Terima Barang</b>
        <span class="text-xs text-slate-500">Penyerahan barang ke pemakai, mis. foto siswa atau map rapor yang diambil wali kelas. Ikut tercetak di Paket SPJ.</span></span>
    </label>
    <div v-if="f.dokumen.tanda_terima_barang" class="space-y-2 rounded-xl bg-slate-50 p-3 dark:bg-slate-800/50">
      <div class="flex flex-wrap items-center gap-2">
        <span class="text-sm font-semibold">Bentuk:</span>
        <label v-for="m in [['kolektif', 'Kolektif (satu daftar)'], ['individu', 'Individu (satu lembar per orang)']]" :key="m[0]" :class="['cursor-pointer rounded-lg border px-2.5 py-1 text-xs font-semibold', (f.lampiran.mode_terima_barang || 'kolektif') === m[0] ? 'border-biru bg-biru text-white' : 'border-slate-300 bg-white dark:border-slate-600 dark:bg-slate-900']">
          <input v-model="f.lampiran.mode_terima_barang" type="radio" :value="m[0]" class="sr-only" />{{ m[1] }}</label>
        <label class="ml-auto flex items-center gap-1.5 text-xs"><span class="text-slate-500">Diserahkan oleh</span>
          <select v-model="f.lampiran.penyerah_barang" class="masukan w-auto py-1 text-xs"><option value="">Bendahara BOSP</option><option value="pengurus_barang">Pengurus Barang</option></select></label>
      </div>
      <div class="grid gap-2 sm:grid-cols-[12rem_1fr]">
        <div><label class="label text-xs" for="tgl-tb">Tanggal diterima</label><input id="tgl-tb" v-model="f.lampiran.tgl_terima_barang" type="date" class="masukan py-2" /></div>
        <p class="self-end pb-2 text-xs text-slate-500">Kosong = tanggal serah terima/BAST transaksi.</p>
      </div>
      <datalist id="dl-pegawai-tb"><option v-for="p in aktif" :key="p.id" :value="p.nama">{{ p.jabatan }}</option></datalist>
      <div v-for="(x, i) in daftar" :key="i" class="grid gap-2 rounded-lg bg-white p-2 sm:grid-cols-[1fr_10rem_auto] dark:bg-slate-900">
        <input v-model="x.nama" list="dl-pegawai-tb" class="masukan py-2" placeholder="Nama penerima (ketik/pilih pegawai)" :aria-label="`Nama penerima barang ${i + 1}`" @change="cocokkan(x)" />
        <input v-model="x.jabatan" class="masukan py-2" placeholder="Wali Kelas VII A" :aria-label="`Jabatan ${i + 1}`" />
        <button type="button" class="tombol px-2 text-rose-600" :aria-label="`Hapus ${x.nama || 'baris'}`" @click="daftar.splice(i, 1)"><Ikon nama="Trash2" :ukuran="16" /></button>
        <div class="grid gap-2 sm:col-span-3 sm:grid-cols-[1fr_6rem_7rem_1fr]">
          <input v-model="x.barang" class="masukan py-2" :list="`dl-item-tb`" placeholder="Nama barang" :aria-label="`Barang ${i + 1}`" />
          <input v-model="x.jumlah" type="number" min="0" step="any" class="masukan angka py-2" placeholder="Jumlah" :aria-label="`Jumlah ${i + 1}`" />
          <input v-model="x.satuan" class="masukan py-2" placeholder="lembar" :aria-label="`Satuan ${i + 1}`" />
          <input v-model="x.ket" class="masukan py-2" placeholder="Keterangan (opsional)" :aria-label="`Keterangan ${i + 1}`" />
        </div>
      </div>
      <datalist id="dl-item-tb"><option v-for="it in item" :key="it.id" :value="it.nama" /></datalist>
      <button type="button" class="tombol-garis w-full justify-center bg-white py-1.5 text-xs dark:bg-slate-900" @click="tambah"><Ikon nama="Plus" :ukuran="14" /> Penerima</button>
    </div>
  </div>
</template>
