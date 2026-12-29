<script setup>
// Tanda Terima Barang: barang hasil belanja diserahkan ke pemakai (mis. foto siswa / map rapor ke wali kelas).
// Kolektif dalam satu daftar atau satu lembar per penerima. Ikut Paket SPJ bila dicentang.
import InputTanggal from '@/components/InputTanggal.vue'
import { computed, ref } from 'vue'
import Ikon from '@/components/Ikon.vue'
import PilihOrang from '@/components/PilihOrang.vue'
import PilihPenanggungJawab from '@/components/PilihPenanggungJawab.vue'

const props = defineProps({ f: { type: Object, required: true }, pegawai: { type: Array, default: () => [] }, item: { type: Array, default: () => [] } })
const f = props.f
const acuanTgl = computed(() => f.tgl_kegiatan || f.tgl_terima || f.tgl_lunas || f.tgl_pesanan || '')
if (!Array.isArray(f.lampiran.terima_barang)) f.lampiran.terima_barang = []
const daftar = computed(() => f.lampiran.terima_barang)
const barangAwal = computed(() => props.item[0] || {})
// Satu penerima bisa menerima beberapa barang: barang_daftar [{ barang, jumlah, satuan }]
const daftarDari = (x) => { if (!Array.isArray(x.barang_daftar)) x.barang_daftar = x.barang || x.jumlah ? [{ barang: x.barang || '', jumlah: x.jumlah ?? '', satuan: x.satuan || '' }] : []; return x.barang_daftar }
daftar.value.forEach(daftarDari)
function tambah() {
  const akhir = daftar.value[daftar.value.length - 1]
  const salin = akhir?.barang_daftar?.length ? akhir.barang_daftar.map((y) => ({ ...y })) : [{ barang: barangAwal.value.nama || '', jumlah: '', satuan: barangAwal.value.satuan || '' }]
  daftar.value.push({ nama: '', jabatan: akhir?.jabatan?.replace(/\s+\S+$/, ' ') || 'Wali Kelas ', barang_daftar: salin, ket: '' })
  buka.value = daftar.value.length - 1
}
const tambahBarang = (x) => { const d = daftarDari(x); const sisa = props.item.find((it) => !d.some((y) => y.barang === it.nama)); d.push({ barang: sisa?.nama || '', jumlah: '', satuan: sisa?.satuan || '' }) }
const aktif = computed(() => props.pegawai.filter((p) => p.aktif !== false))
// Data lama memakai penyerah_barang ('' | 'pengurus_barang')
const pj = computed({
  get: () => f.lampiran.pj_terima_barang || { peran: f.lampiran.penyerah_barang === 'pengurus_barang' ? 'pengurus_barang' : '' },
  set: (v) => { f.lampiran.pj_terima_barang = v; f.lampiran.penyerah_barang = v.peran === 'pengurus_barang' ? 'pengurus_barang' : '' },
})
function pilihPegawai(x, p) { x.nip = p.nip || ''; x.jabatan = p.wali_kelas ? `Wali Kelas ${p.wali_kelas}` : p.jabatan || x.jabatan }
// Kartu penerima buka-tutup; penerima baru langsung terbuka
const buka = ref(daftar.value.length ? -1 : null)
const alih = (i) => { buka.value = buka.value === i ? -1 : i }
const ringkasBarang = (x) => (x.barang_daftar || []).filter((y) => y.barang).map((y) => `${y.barang}${y.jumlah ? ` (${y.jumlah} ${y.satuan || ''})` : ''}`).join(', ')
function pilihBarang(y, nama) { y.barang = nama; const it = props.item.find((i) => i.nama === nama); if (it) y.satuan = it.satuan || y.satuan }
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
        <div><label class="label text-xs" for="tgl-tb">Tanggal diterima</label><InputTanggal id="tgl-tb" v-model="f.lampiran.tgl_terima_barang" :acuan="acuanTgl" kelas="py-2" /></div>
        <p class="self-end pb-2 text-xs text-slate-500">Kosong = tanggal serah terima/BAST transaksi.</p>
      </div>
      <div v-for="(x, i) in daftar" :key="i" :class="['overflow-hidden rounded-lg bg-white ring-1 dark:bg-slate-900', buka === i ? 'ring-biru/40' : 'ring-slate-200 dark:ring-slate-700']">
        <div class="flex items-center gap-2 p-2">
          <button type="button" class="flex min-w-0 flex-1 items-center gap-2 text-left" :aria-expanded="buka === i" :aria-label="`${buka === i ? 'Tutup' : 'Buka'} penerima ${i + 1}`" @click="alih(i)">
            <span class="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-biru/10 text-xs font-bold text-biru">{{ i + 1 }}</span>
            <span class="min-w-0 flex-1"><b class="block truncate text-sm">{{ x.nama || 'Penerima belum diisi' }}<span v-if="x.jabatan" class="font-normal text-slate-500"> · {{ x.jabatan }}</span></b>
              <span class="block truncate text-xs text-slate-500">{{ ringkasBarang(x) || 'Ketuk untuk mengisi barang' }}</span></span>
            <Ikon :nama="buka === i ? 'ChevronUp' : 'ChevronDown'" :ukuran="16" class="shrink-0 text-slate-400" />
          </button>
          <button type="button" class="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-rose-600 hover:bg-rose-50" :aria-label="`Hapus ${x.nama || 'baris'}`" @click="daftar.splice(i, 1); buka = -1"><Ikon nama="Trash2" :ukuran="15" /></button>
        </div>
        <div v-if="buka === i" class="grid gap-2 border-t border-slate-100 p-2 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] dark:border-slate-800">
          <PilihOrang :model-value="x.nama" :pegawai="aktif" :placeholder="`Nama penerima ${i + 1} (pegawai/orang luar)`" @update:model-value="x.nama = $event" @pilih="(p) => pilihPegawai(x, p)" />
          <input v-model="x.jabatan" class="masukan py-2" placeholder="Jabatan, mis. Wali Kelas VII A" :aria-label="`Jabatan ${i + 1}`" />
          <!-- Barang dari rincian belanja (bisa lebih dari satu per penerima); satuan ikut otomatis -->
          <div class="space-y-1.5 rounded-lg bg-slate-50 p-2 sm:col-span-2 dark:bg-slate-800/60">
            <div v-for="(y, j) in daftarDari(x)" :key="j" class="grid grid-cols-[minmax(0,1fr)_4.5rem_5rem_2rem] gap-1.5">
              <input v-if="!item.length" v-model="y.barang" class="masukan py-1.5 text-sm" placeholder="Nama barang" :aria-label="`Barang ${j + 1} penerima ${i + 1}`" />
              <select v-else :value="y.barang" class="masukan py-1.5 text-sm" :aria-label="`Barang ${j + 1} penerima ${i + 1}`" @change="pilihBarang(y, $event.target.value)">
                <option value="" disabled>Pilih barang dari rincian belanja</option>
                <option v-for="it in item" :key="it.id" :value="it.nama">{{ it.nama }}</option>
                <option v-if="y.barang && !item.some((it) => it.nama === y.barang)" :value="y.barang">{{ y.barang }}</option>
              </select>
              <input v-model="y.jumlah" type="number" min="0" step="any" class="masukan angka py-1.5" placeholder="Qty" :aria-label="`Jumlah barang ${j + 1} penerima ${i + 1}`" />
              <input v-model="y.satuan" class="masukan py-1.5" placeholder="Satuan" :aria-label="`Satuan barang ${j + 1} penerima ${i + 1}`" />
              <button type="button" class="grid h-8 w-8 place-items-center self-center rounded-lg text-rose-500 hover:bg-rose-50" :aria-label="`Hapus barang ${j + 1}`" @click="x.barang_daftar.splice(j, 1)"><Ikon nama="X" :ukuran="15" /></button>
            </div>
            <button type="button" class="flex items-center gap-1 text-xs font-semibold text-biru hover:underline" @click="tambahBarang(x)"><Ikon nama="Plus" :ukuran="13" /> Tambah barang untuk penerima ini</button>
          </div>
          <textarea v-model="x.ket" rows="2" class="masukan py-2 sm:col-span-2" placeholder="Keterangan (opsional), mis. untuk kelas VII A — 32 siswa" :aria-label="`Keterangan ${i + 1}`" />
        </div>
      </div>
      <p v-if="daftar.length" class="text-xs text-slate-500">{{ daftar.length }} penerima</p>
      <button type="button" class="tombol-garis w-full justify-center bg-white py-1.5 text-xs dark:bg-slate-900" @click="tambah"><Ikon nama="Plus" :ukuran="14" /> Penerima</button>
      <!-- Yang menyerahkan: Bendahara, Pengurus Barang, atau pegawai lain (pangkat & NIP otomatis) -->
      <PilihPenanggungJawab v-model="pj" id="pj-tb" :pegawai="aktif" label="Yang menyerahkan" />
    </div>
  </div>
</template>
