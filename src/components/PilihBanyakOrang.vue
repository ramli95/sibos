<script setup>
// Memilih beberapa orang (daftar hadir, penerima konsumsi): cari & pilih pegawai (jabatan ikut), atau ketik nama
// orang luar lalu Tambah. modelValue: [{ id, nama, jabatan }]
import { ref } from 'vue'
import { namaOrang } from '@/utils/dokumenSpj'
import { urutFormal } from '@/utils/pegawai'
import Ikon from './Ikon.vue'
import PilihOrang from './PilihOrang.vue'

// tetap: orang yang selalu ada di urutan teratas & tidak bisa dihapus (mis. Kepala Sekolah di daftar hadir)
// penuh: daftar nama memenuhi tinggi popup. Daftar selalu diurutkan formal (KS, Wakasek, kepala lain, PNS, PPPK, honorer).
const props = defineProps({ modelValue: { type: Array, default: () => [] }, pegawai: { type: Array, default: () => [] }, tetap: { type: Array, default: () => [] }, penuh: Boolean })
const emit = defineEmits(['update:modelValue'])
const ketik = ref('')
const ada = (nama) => props.modelValue.some((x) => x.nama === nama) || props.tetap.some((x) => x.nama === nama)
// Urutan formal memakai data pegawai (status, golongan, NIP); orang luar di bawah sesuai urutan ditambahkan
function urut(daftar) {
  const peta = new Map(props.pegawai.map((p) => [p.id, p]))
  const pg = daftar.filter((x) => x.id && peta.has(x.id))
  const luar = daftar.filter((x) => !x.id || !peta.has(x.id))
  const ksLuar = luar.filter((x) => /kepala\s*(sekolah|upt)/i.test(x.jabatan || ''))
  return [...ksLuar, ...urutFormal(pg.map((x) => ({ ...peta.get(x.id), _x: x }))).map((p) => p._x), ...luar.filter((x) => !ksLuar.includes(x))]
}
const kirim = (d) => emit('update:modelValue', urut(d))
function tambahPegawai(p) {
  const nama = namaOrang(p)
  if (!ada(nama)) kirim([...props.modelValue, { id: p.id, nama, jabatan: p.jabatan || '' }])
  ketik.value = ''
}
function tambahLuar() {
  const nama = ketik.value.trim()
  if (nama && !ada(nama)) emit('update:modelValue', [...props.modelValue, { id: null, nama, jabatan: '' }])
  ketik.value = ''
}
const semuaPegawai = () => kirim([...props.modelValue, ...props.pegawai.filter((p) => p.aktif !== false).filter((p) => !ada(namaOrang(p))).map((p) => ({ id: p.id, nama: namaOrang(p), jabatan: p.jabatan || '' }))])
const hapus = (nama) => emit('update:modelValue', props.modelValue.filter((x) => x.nama !== nama))
const kosongkan = () => emit('update:modelValue', [])
// Tambah banyak nama orang luar sekaligus (tamu undangan, pengawas dinas, siswa, komite…): satu nama per baris
const UNSUR = ['Tamu Undangan', 'Pengawas Sekolah', 'Dinas Pendidikan', 'Komite Sekolah', 'Orang Tua Siswa', 'Siswa', 'Narasumber']
const banyak = ref(false)
const teksBanyak = ref('')
const unsur = ref('Tamu Undangan')
function tambahBanyak() {
  const baru = teksBanyak.value.split(/\n+/).map((t) => t.replace(/^\s*\d+[.)]\s*/, '').trim()).filter((n) => n && !ada(n))
  if (baru.length) kirim([...props.modelValue, ...[...new Set(baru)].map((nama) => ({ id: null, nama, jabatan: unsur.value }))])
  teksBanyak.value = ''
  banyak.value = false
}
const ubahJabatan = (nama, v) => emit('update:modelValue', props.modelValue.map((x) => (x.nama === nama ? { ...x, jabatan: v } : x)))
</script>

<template>
  <div :class="penuh ? 'flex min-h-0 flex-1 flex-col gap-2' : 'space-y-2'">
    <div class="flex gap-2">
      <PilihOrang v-model="ketik" :pegawai="pegawai.filter((p) => !ada(namaOrang(p)))" class="flex-1" placeholder="Cari pegawai, atau ketik nama orang luar" @pilih="tambahPegawai" @keydown.enter.prevent="tambahLuar" />
      <button type="button" class="tombol-garis px-2.5 text-xs" :disabled="!ketik.trim()" title="Tambah nama yang diketik (orang luar)" @click="tambahLuar"><Ikon nama="UserPlus" :ukuran="15" /> Tambah</button>
      <button type="button" class="tombol-garis px-2.5 text-xs" title="Tambahkan semua pegawai aktif" @click="semuaPegawai"><Ikon nama="Users" :ukuran="15" /> Semua</button>
      <button type="button" :class="['tombol-garis px-2.5 text-xs', banyak && 'border-biru text-biru']" title="Tambah banyak nama non pegawai: tamu, pengawas, siswa" :aria-expanded="banyak" @click="banyak = !banyak"><Ikon nama="ListPlus" :ukuran="15" /> Non pegawai</button>
    </div>
    <div v-if="banyak" class="space-y-2 rounded-xl border border-sky-200 bg-sky-50/60 p-2.5 dark:border-sky-900 dark:bg-sky-950/20">
      <div class="flex flex-wrap gap-1.5">
        <label v-for="u in UNSUR" :key="u" :class="['cursor-pointer rounded-full border px-2.5 py-1 text-xs font-semibold', unsur === u ? 'border-sky-600 bg-sky-600 text-white' : 'border-slate-300 bg-white dark:border-slate-600 dark:bg-slate-900']">
          <input v-model="unsur" type="radio" :value="u" class="sr-only" />{{ u }}</label>
        <input v-model="unsur" class="masukan w-40 py-1 text-xs" placeholder="Unsur lain…" aria-label="Unsur/jabatan nama yang ditambahkan" />
      </div>
      <textarea v-model="teksBanyak" rows="4" class="masukan text-sm" placeholder="Satu nama per baris, mis.&#10;Hasmawati, S.Pd., M.Pd.&#10;Andi Ahmad (bisa ditempel dari Excel/WhatsApp)" aria-label="Daftar nama non pegawai" />
      <button type="button" class="tombol-utama py-1.5 text-xs" :disabled="!teksBanyak.trim()" @click="tambahBanyak"><Ikon nama="UserPlus" :ukuran="14" /> Tambahkan sebagai {{ unsur || 'non pegawai' }}</button>
    </div>
    <ol v-if="modelValue.length || tetap.length" :class="['space-y-1 overflow-y-auto rounded-xl bg-slate-50 p-1.5 dark:bg-slate-800/50', penuh ? 'min-h-[12rem] flex-1' : 'max-h-72']">
      <li v-for="(x, i) in tetap" :key="`t-${x.nama}`" class="flex items-center gap-2 rounded-lg bg-violet-50 px-2 py-1.5 text-sm ring-1 ring-violet-200 dark:bg-violet-950/30 dark:ring-violet-900">
        <span class="angka w-6 text-right text-xs text-slate-400">{{ i + 1 }}.</span>
        <span class="min-w-0 flex-1 truncate font-medium">{{ x.nama }}</span>
        <span class="lencana bg-violet-100 text-violet-700 dark:bg-violet-900/40 dark:text-violet-200"><Ikon nama="Lock" :ukuran="11" /> {{ x.jabatan }} · wajib</span>
      </li>
      <li v-for="(x, i) in modelValue.filter((y) => !tetap.some((t) => t.nama === y.nama))" :key="x.nama" class="flex items-center gap-2 rounded-lg bg-white px-2 py-1.5 text-sm dark:bg-slate-900">
        <span class="angka w-6 text-right text-xs text-slate-400">{{ i + 1 + tetap.length }}.</span>
        <span class="min-w-0 flex-1 truncate font-medium">{{ x.nama }}</span>
        <input :value="x.jabatan" class="masukan w-44 py-1 text-xs" placeholder="Jabatan/unsur" :aria-label="`Jabatan ${x.nama}`" @change="ubahJabatan(x.nama, $event.target.value)" />
        <button type="button" class="text-slate-400 hover:text-rose-600" :aria-label="`Hapus ${x.nama}`" @click="hapus(x.nama)"><Ikon nama="X" :ukuran="15" /></button>
      </li>
    </ol>
    <p class="flex items-center gap-2 text-xs text-slate-500"><span class="flex-1">{{ modelValue.length + tetap.filter((t) => !modelValue.some((y) => y.nama === t.nama)).length }} nama — dicetak sebanyak nama yang dipilih, diurutkan otomatis sesuai pangkat, jabatan &amp; status.</span>
      <button v-if="modelValue.length" type="button" class="shrink-0 font-semibold text-rose-600 hover:underline" @click="kosongkan">Kosongkan</button></p>
  </div>
</template>
