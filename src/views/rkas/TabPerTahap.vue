<script setup>
import { ref, computed } from 'vue'
import { useRkas } from '@/stores/rkas'
import { useNotifikasi } from '@/stores/notifikasi'
import { NAMA_KODE_ARKAS } from '@/config/kodeArkas'
import { bangunPohon, ringkasan } from '@/utils/rkasPohon'
import { KATEGORI } from '@/utils/arkas'
import { rupiah, rupiahRingkas, persen } from '@/utils/format'
import Ikon from '@/components/Ikon.vue'
import CetakRkas from './CetakRkas.vue'
import CetakTabelRkas from './CetakTabelRkas.vue'
import { eksporRkas } from './eksporRkas'

const rkas = useRkas()
const notif = useNotifikasi()
const tahap = ref(new Date().getMonth() < 6 ? 1 : 2)
const r = computed(() => ringkasan(rkas.uraian))
const nilai = (x) => (tahap.value === 1 ? x.tahap1 : x.tahap2)
const pohon = computed(() => bangunPohon(rkas.uraian, rkas.nama, { saring: (u) => nilai(u) > 0 }))
const pohonPenuh = computed(() => bangunPohon(rkas.uraian, rkas.nama))
const SNP_SEMUA = ['01', '02', '03', '04', '05', '06', '07', '08']
const kegiatan = computed(() => pohon.value.flatMap((s) => s.anak.flatMap((c) => c.anak.map((g) => ({ ...g, uraian: g.anak.flatMap((x) => x.uraian) })))))
// Porsi dilihat per SNP, komponen, atau kegiatan (awal: kegiatan)
const MODE = [{ k: 'snp', j: 'SNP', ikon: 'Layers' }, { k: 'komponen', j: 'Komponen', ikon: 'Boxes' }, { k: 'kegiatan', j: 'Kegiatan', ikon: 'FolderTree' }]
const mode = ref('kegiatan')
const barisPorsi = computed(() => {
  // SNP: kedelapan standar selalu tampil; komponen: semua komponen di RKAS ini, walau di tahap ini nol
  const peta = new Map()
  const isi = (n) => peta.set(n.kode, n)
  pohon.value.forEach((x) => { isi(x); x.anak.forEach(isi) })
  if (mode.value === 'snp') return SNP_SEMUA.map((kd) => { const x = peta.get(kd); return { kode: kd, nama: x?.nama || NAMA_KODE_ARKAS[kd] || `SNP ${kd}`, n: x?.jumlahUraian || 0, nilai: x ? nilai(x) : 0 } })
  if (mode.value === 'komponen') return pohonPenuh.value.flatMap((x) => x.anak).map((c) => { const y = peta.get(c.kode); return { kode: c.kode, nama: c.nama, n: y?.jumlahUraian || 0, nilai: y ? nilai(y) : 0 } })
  return kegiatan.value.map((x) => ({ kode: x.kode, nama: x.nama, n: x.uraian.length, nilai: nilai(x) }))
})
const namaMode = computed(() => MODE.find((m) => m.k === mode.value).j)
const cetakPorsi = ref(false)
const porsiCetak = computed(() => ({
  judul: `Rincian RKAS Tahap ${tahap.value === 1 ? 'I' : 'II'} per ${namaMode.value}`,
  sub: tahap.value === 1 ? 'Tahap I (Januari – Juni)' : 'Tahap II (Juli – Desember)',
  kolom: [{ judul: 'No.', tengah: true, lebar: '0.9cm' }, { judul: 'Kode', lebar: '1.8cm' }, { judul: namaMode.value }, { judul: 'Uraian', kanan: true, lebar: '1.4cm' }, { judul: `Tahap ${tahap.value === 1 ? 'I' : 'II'}`, kanan: true, lebar: '3cm' }, { judul: 'Porsi', kanan: true, lebar: '1.6cm' }],
  baris: barisPorsi.value.map((b, i) => ({ sel: [i + 1 + '.', b.kode, b.nama, String(b.n), b.nilai, persen((b.nilai / (total.value || 1)) * 100)] })),
  jumlah: ['', '', `Jumlah Tahap ${tahap.value === 1 ? 'I' : 'II'}`, String(barisPorsi.value.reduce((a, b) => a + b.n, 0)), total.value, '100%'],
}))
const perKategori = computed(() => Object.keys(KATEGORI).map((k) => ({ k, ...KATEGORI[k], nilai: rkas.uraian.filter((u) => u.kategori === k).reduce((s, u) => s + nilai(u), 0) })))
const total = computed(() => (tahap.value === 1 ? r.value.tahap1 : r.value.tahap2))
const cetak = ref(null)
async function ekspor() { try { await eksporRkas(rkas, { tahap: tahap.value }) } catch (e) { notif.kabari(e.message, 'galat') } }
const TAHAP = [
  { n: 1, judul: 'Tahap I', periode: 'Januari – Juni', ikon: 'Flag', lembut: 'border-sky-200 bg-sky-50/80 dark:border-sky-400/25 dark:bg-sky-400/[0.07]', terang: 'border-emerald-400 bg-emerald-50 ring-4 ring-emerald-100 dark:border-emerald-400/60 dark:bg-emerald-400/15 dark:ring-emerald-400/15', chip: 'bg-emerald-600', batang: 'bg-sky-500' },
  { n: 2, judul: 'Tahap II', periode: 'Juli – Desember', ikon: 'Target', lembut: 'border-indigo-200 bg-indigo-50/80 dark:border-indigo-400/25 dark:bg-indigo-400/[0.07]', terang: 'border-emerald-400 bg-emerald-50 ring-4 ring-emerald-100 dark:border-emerald-400/60 dark:bg-emerald-400/15 dark:ring-emerald-400/15', chip: 'bg-emerald-600', batang: 'bg-indigo-500' },
]
</script>

<template>
  <div class="space-y-4">
    <div class="grid gap-4 sm:grid-cols-2">
      <button v-for="t in TAHAP" :key="t.n" type="button" @click="tahap = t.n" :aria-pressed="tahap === t.n"
              :class="['relative overflow-hidden rounded-2xl border p-4 text-left transition hover:-translate-y-0.5 sm:p-5', tahap === t.n ? [t.terang, 'shadow-angkat'] : [t.lembut, 'opacity-90']]">
        <div class="flex items-center justify-between">
          <p class="text-sm font-bold uppercase tracking-wide text-slate-800 dark:text-slate-100">{{ t.judul }} <span class="font-medium normal-case text-slate-500 dark:text-slate-400">· {{ t.periode }}</span></p>
          <span :class="['grid h-10 w-10 place-items-center rounded-2xl text-white shadow-sm', tahap === t.n ? t.chip : 'bg-slate-300 dark:bg-slate-600']"><Ikon :nama="tahap === t.n ? 'CircleCheck' : t.ikon" :ukuran="19" /></span>
        </div>
        <p class="angka mt-3 text-2xl font-extrabold text-slate-900 sm:text-3xl dark:text-white">{{ rupiah(t.n === 1 ? r.tahap1 : r.tahap2) }}</p>
        <p class="mt-1 text-xs text-slate-600 dark:text-slate-300">{{ persen(((t.n === 1 ? r.tahap1 : r.tahap2) / (r.jumlah || 1)) * 100) }} dari total RKAS</p>
        <div class="mt-2.5 h-1.5 overflow-hidden rounded-full bg-white/80 dark:bg-slate-800"><div :class="['h-full rounded-full', t.batang]" :style="{ width: ((t.n === 1 ? r.tahap1 : r.tahap2) / (r.jumlah || 1)) * 100 + '%' }" /></div>
      </button>
    </div>

    <div class="kartu flex flex-wrap items-center gap-3 p-4">
      <div class="flex flex-1 flex-wrap gap-2">
        <span v-for="c in perKategori" :key="c.k" class="flex items-center gap-2 rounded-xl bg-slate-50 px-3 py-2 text-sm dark:bg-slate-800/60">
          <span :class="['grid h-7 w-7 place-items-center rounded-lg ikon-chip']"><Ikon :nama="c.ikon" :ukuran="14" /></span>
          <span class="text-slate-600 dark:text-slate-300">{{ c.nama }}</span><b class="angka">{{ rupiahRingkas(c.nilai) }}</b>
        </span>
      </div>
      <div class="flex flex-wrap gap-2">
        <button class="tombol-garis" @click="cetakPorsi = true"><Ikon nama="ScanEye" :ukuran="17" class="text-biru" /> Preview</button>
        <button class="tombol-garis" @click="cetak = { mode: 'tahap', tahap }"><Ikon nama="FileSpreadsheet" :ukuran="17" class="text-biru" /> Kertas Kerja</button>
        <button class="tombol-garis" @click="ekspor"><Ikon nama="FileSpreadsheet" :ukuran="17" class="text-emerald-600" /> Excel</button>
      </div>
    </div>

    <div class="kartu overflow-x-auto">
      <div class="flex flex-wrap items-center gap-2 border-b border-slate-100 p-3 dark:border-slate-800">
        <p class="judul-bagian mr-auto">Porsi Tahap {{ tahap === 1 ? 'I' : 'II' }} per {{ namaMode }}</p>
        <div class="flex gap-1 rounded-xl border border-slate-200/80 bg-slate-100/80 p-0.5 dark:border-slate-700/50 dark:bg-slate-800/60" role="group" aria-label="Lihat porsi per">
          <button v-for="m in MODE" :key="m.k" type="button" :aria-pressed="mode === m.k" @click="mode = m.k"
                  :class="['flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition', mode === m.k ? 'bg-white text-biru shadow-kartu ring-1 ring-slate-200/70 dark:bg-slate-700 dark:text-blue-300 dark:ring-slate-600/60' : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200']"><Ikon :nama="m.ikon" :ukuran="14" /> {{ m.j }}</button>
        </div>
      </div>
      <table class="w-full min-w-[640px] text-sm">
        <thead>
          <tr class="bg-slate-50 text-left text-[11px] uppercase tracking-wide text-slate-500 dark:bg-slate-800/50">
            <th class="px-4 py-2.5">Kode</th><th class="px-2 py-2.5">{{ namaMode }}</th><th class="px-2 py-2.5 text-right">Uraian</th>
            <th class="px-2 py-2.5 text-right">Tahap {{ tahap === 1 ? 'I' : 'II' }}</th><th class="w-48 px-4 py-2.5">Porsi</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="b in barisPorsi" :key="b.kode" :class="['border-t border-slate-100 dark:border-slate-800', mode === 'snp' && 'font-semibold']">
            <td class="kode px-4 py-2 text-xs text-slate-500">{{ b.kode }}</td>
            <td class="px-2 py-2">{{ b.nama }}</td>
            <td class="angka px-2 py-2 text-right text-slate-500">{{ b.n }}</td>
            <td class="angka px-2 py-2 text-right font-semibold">{{ rupiah(b.nilai) }}</td>
            <td class="px-4 py-2"><div class="flex items-center gap-2"><div class="h-2 flex-1 rounded-full bg-slate-100 dark:bg-slate-800"><div class="h-full rounded-full" style="background: var(--viz-rencana)" :style="{ width: (b.nilai / (total || 1)) * 100 + '%' }" /></div><span class="angka w-12 text-right text-xs text-slate-500">{{ persen((b.nilai / (total || 1)) * 100) }}</span></div></td>
          </tr>
          <tr class="border-t-2 border-slate-300 font-bold dark:border-slate-600"><td colspan="3" class="px-4 py-2.5">Jumlah Tahap {{ tahap === 1 ? 'I' : 'II' }}</td><td class="angka px-2 text-right">{{ rupiah(total) }}</td><td /></tr>
        </tbody>
      </table>
    </div>

    <CetakRkas v-if="cetak" v-bind="cetak" @tutup="cetak = null" @excel="ekspor" />
    <CetakTabelRkas v-if="cetakPorsi" v-bind="porsiCetak" @tutup="cetakPorsi = false" />
  </div>
</template>
