<script setup>
// Tanda Terima Barang: barang hasil belanja diserahkan ke pemakai (mis. foto siswa / map rapor ke wali kelas).
// Kolektif dalam satu daftar atau satu lembar per penerima. Ikut Paket SPJ bila dicentang.
import { computed } from 'vue'
import Ikon from '@/components/Ikon.vue'
import PilihOrang from '@/components/PilihOrang.vue'
import PilihPenanggungJawab from '@/components/PilihPenanggungJawab.vue'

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
// Data lama memakai penyerah_barang ('' | 'pengurus_barang')
const pj = computed({
  get: () => f.lampiran.pj_terima_barang || { peran: f.lampiran.penyerah_barang === 'pengurus_barang' ? 'pengurus_barang' : '' },
  set: (v) => { f.lampiran.pj_terima_barang = v; f.lampiran.penyerah_barang = v.peran === 'pengurus_barang' ? 'pengurus_barang' : '' },
})
function pilihPegawai(x, p) { x.nip = p.nip || ''; x.jabatan = p.wali_kelas ? `Wali Kelas ${p.wali_kelas}` : p.jabatan || x.jabatan }
function pilihBarang(x, nama) { x.barang = nama; const it = props.item.find((i) => i.nama === nama); if (it) x.satuan = it.satuan || x.satuan }
</script>

<template>
  <div>
    <div v-if="f.dokumen.tanda_terima_barang" class="space-y-2 rounded-xl bg-slate-50 p-3 dark:bg-slate-800/50">
      <p class="flex items-center gap-1.5 text-sm font-bold"><Ikon nama="HandHelping" :ukuran="15" class="text-biru" /> Tanda Terima Barang</p>
      <div class="flex flex-wrap items-center gap-2">
        <span class="text-sm font-semibold">Bentuk:</span>
        <label v-for="m in [['kolektif', 'Kolektif (satu daftar)'], ['individu', 'Individu (satu lembar per orang)']]" :key="m[0]" :class="['cursor-pointer rounded-lg border px-2.5 py-1 text-xs font-semibold', (f.lampiran.mode_terima_barang || 'kolektif') === m[0] ? 'border-biru bg-biru text-white' : 'border-slate-300 bg-white dark:border-slate-600 dark:bg-slate-900']">
          <input v-model="f.lampiran.mode_terima_barang" type="radio" :value="m[0]" class="sr-only" />{{ m[1] }}</label>
      </div>
      <div class="grid gap-2 sm:grid-cols-[12rem_1fr]">
        <div><label class="label text-xs" for="tgl-tb">Tanggal diterima</label><input id="tgl-tb" v-model="f.lampiran.tgl_terima_barang" type="date" class="masukan py-2" /></div>
        <p class="self-end pb-2 text-xs text-slate-500">Kosong = tanggal serah terima/BAST transaksi.</p>
      </div>
      <div v-for="(x, i) in daftar" :key="i" class="flex gap-2 rounded-lg bg-white p-2 dark:bg-slate-900">
        <span class="grid h-9 w-7 shrink-0 place-items-center rounded-lg bg-biru/10 text-xs font-bold text-biru">{{ i + 1 }}</span>
        <div class="grid min-w-0 flex-1 gap-2 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
          <PilihOrang :model-value="x.nama" :pegawai="aktif" :placeholder="`Nama penerima ${i + 1} (pegawai/orang luar)`" @update:model-value="x.nama = $event" @pilih="(p) => pilihPegawai(x, p)" />
          <input v-model="x.jabatan" class="masukan py-2" placeholder="Jabatan, mis. Wali Kelas VII A" :aria-label="`Jabatan ${i + 1}`" />
          <!-- Nama barang dari rincian belanja; satuan ikut otomatis -->
          <select :value="x.barang" class="masukan py-2" :aria-label="`Barang ${i + 1}`" @change="pilihBarang(x, $event.target.value)">
            <option value="" disabled>Pilih barang dari rincian belanja</option>
            <option v-for="it in item" :key="it.id" :value="it.nama">{{ it.nama }}</option>
            <option v-if="x.barang && !item.some((it) => it.nama === x.barang)" :value="x.barang">{{ x.barang }}</option>
          </select>
          <div class="grid grid-cols-2 gap-2">
            <input v-model="x.jumlah" type="number" min="0" step="any" class="masukan angka py-2" placeholder="Qty" :aria-label="`Jumlah ${i + 1}`" />
            <input v-model="x.satuan" class="masukan py-2" placeholder="Satuan" :aria-label="`Satuan ${i + 1}`" />
          </div>
          <textarea v-model="x.ket" rows="2" class="masukan py-2 sm:col-span-2" placeholder="Keterangan (opsional), mis. untuk kelas VII A — 32 siswa" :aria-label="`Keterangan ${i + 1}`" />
        </div>
        <button type="button" class="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-rose-600 hover:bg-rose-50" :aria-label="`Hapus ${x.nama || 'baris'}`" @click="daftar.splice(i, 1)"><Ikon nama="Trash2" :ukuran="16" /></button>
      </div>
      <p v-if="daftar.length" class="text-xs text-slate-500">{{ daftar.length }} penerima</p>
      <button type="button" class="tombol-garis w-full justify-center bg-white py-1.5 text-xs dark:bg-slate-900" @click="tambah"><Ikon nama="Plus" :ukuran="14" /> Penerima</button>
      <!-- Yang menyerahkan: Bendahara, Pengurus Barang, atau pegawai lain (pangkat & NIP otomatis) -->
      <PilihPenanggungJawab v-model="pj" id="pj-tb" :pegawai="aktif" label="Diserahkan oleh" />
    </div>
  </div>
</template>
