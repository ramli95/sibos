<script setup>
import { ref, computed } from 'vue'
import { useRouter } from 'vue-router'
import { useRkas } from '@/stores/rkas'
import { useNotifikasi } from '@/stores/notifikasi'
import { bangunPohon, ringkasan } from '@/utils/rkasPohon'
import { rupiah, rupiahRingkas, NAMA_BULAN } from '@/utils/format'
import Ikon from '@/components/Ikon.vue'
import CetakRkas from './CetakRkas.vue'
import DetailAnggaran from './DetailAnggaran.vue'
import { pakaiDetail } from './pakaiDetail'
import { eksporRkas } from './eksporRkas'

const rkas = useRkas()
const router = useRouter()
const notif = useNotifikasi()
const kini = new Date()
const bulan = ref(kini.getFullYear() === rkas.tahun ? kini.getMonth() + 1 : 1)
const r = computed(() => ringkasan(rkas.uraian))
const maks = computed(() => Math.max(1, ...r.value.bulan))
const pohon = computed(() => bangunPohon(rkas.uraian, rkas.nama, { saring: (u) => (u.bulan?.[bulan.value - 1] || 0) > 0 }))
const kegiatan = computed(() => pohon.value.flatMap((s) => s.anak.flatMap((c) => c.anak.map((g) => ({ ...g, snp: s, uraian: g.anak.flatMap((x) => x.uraian) })))))
const totalBulan = computed(() => r.value.bulan[bulan.value - 1])
const jumlahItem = computed(() => kegiatan.value.reduce((s, g) => s + g.uraian.length, 0))
const cetak = ref(null)
const { detail, menyimpan, bolehUbah, buka, simpan, hapus } = pakaiDetail()
// Warna lembut tiap kartu bulan (kartu terpilih tetap biru penuh)
const LEMBUT = [
  'bg-sky-50 border-sky-200 dark:bg-sky-400/10 dark:border-sky-400/25', 'bg-teal-50 border-teal-200 dark:bg-teal-400/10 dark:border-teal-400/25',
  'bg-emerald-50 border-emerald-200 dark:bg-emerald-400/10 dark:border-emerald-400/25', 'bg-lime-50 border-lime-200 dark:bg-lime-400/10 dark:border-lime-400/25',
  'bg-amber-50 border-amber-200 dark:bg-amber-400/10 dark:border-amber-400/25', 'bg-orange-50 border-orange-200 dark:bg-orange-400/10 dark:border-orange-400/25',
  'bg-rose-50 border-rose-200 dark:bg-rose-400/10 dark:border-rose-400/25', 'bg-pink-50 border-pink-200 dark:bg-pink-400/10 dark:border-pink-400/25',
  'bg-violet-50 border-violet-200 dark:bg-violet-400/10 dark:border-violet-400/25', 'bg-indigo-50 border-indigo-200 dark:bg-indigo-400/10 dark:border-indigo-400/25',
  'bg-cyan-50 border-cyan-200 dark:bg-cyan-400/10 dark:border-cyan-400/25', 'bg-slate-100 border-slate-200 dark:bg-slate-400/10 dark:border-slate-400/25',
]
const BATANG = ['bg-sky-500', 'bg-teal-500', 'bg-emerald-500', 'bg-lime-500', 'bg-amber-500', 'bg-orange-500', 'bg-rose-500', 'bg-pink-500', 'bg-violet-500', 'bg-indigo-500', 'bg-cyan-500', 'bg-slate-500']
const persen = (v) => (r.value.jumlah ? Math.round((v / r.value.jumlah) * 1000) / 10 : 0)

// Kartu kegiatan bisa dibuka/ditutup; awalnya terbuka semua
const tertutup = ref(new Set())
const semuaTertutup = computed(() => kegiatan.value.length > 0 && kegiatan.value.every((g) => tertutup.value.has(g.kode)))
function alih(kode) { const x = new Set(tertutup.value); x.has(kode) ? x.delete(kode) : x.add(kode); tertutup.value = x }
function alihSemua() { tertutup.value = semuaTertutup.value ? new Set() : new Set(kegiatan.value.map((g) => g.kode)) }

async function ekspor(b = bulan.value) { try { await eksporRkas(rkas, { bulan: b }) } catch (e) { notif.kabari(e.message, 'galat') } }
</script>

<template>
  <div class="space-y-4">
    <div v-if="!r.adaBulanan" class="kartu flex flex-col items-center gap-3 p-8 text-center">
      <span class="grid h-14 w-14 place-items-center rounded-2xl ikon-chip"><Ikon nama="CalendarRange" :ukuran="26" /></span>
      <p class="font-bold">Rencana per bulan belum ada untuk versi ini</p>
      <p class="max-w-lg text-sm text-slate-500">Kertas Kerja per Tahap dari ARKAS hanya memuat Tahap I dan II. Impor <b>Rincian Kertas Kerja Perbulan</b> (PDF dari ARKAS) untuk mengisi rencana setiap bulan.</p>
      <button class="tombol-utama" @click="router.replace('/rkas/versi')"><Ikon nama="FileUp" :ukuran="17" /> Impor rincian per bulan</button>
    </div>

    <template v-else>
      <!-- Pilihan bulan: nama bulan penuh, nominal Rp utuh, tahap & persentase dari setahun -->
      <div class="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
        <button v-for="(v, i) in r.bulan" :key="i" type="button" @click="bulan = i + 1" :aria-pressed="bulan === i + 1"
                :class="['relative overflow-hidden rounded-2xl border p-3 text-left transition',
                         bulan === i + 1 ? 'border-transparent bg-biru text-white shadow-lg shadow-biru/25' : ['hover:-translate-y-0.5 hover:shadow-kartu', LEMBUT[i]]]">
          <p class="text-sm font-bold">{{ NAMA_BULAN[i] }}</p>
          <p class="angka mt-1 whitespace-nowrap text-[15px] font-extrabold tracking-tight">{{ rupiah(v) }}</p>
          <p :class="['mt-0.5 text-[11px] font-semibold', bulan === i + 1 ? 'text-blue-100' : 'text-slate-500 dark:text-slate-400']">Tahap {{ i < 6 ? 1 : 2 }} · {{ persen(v).toLocaleString('id-ID') }}%</p>
          <div :class="['mt-2 h-1.5 rounded-full', bulan === i + 1 ? 'bg-white/30' : 'bg-white/80 dark:bg-slate-800']">
            <div :class="['h-full rounded-full', bulan === i + 1 ? 'bg-white' : BATANG[i]]" :style="{ width: (v / maks) * 100 + '%' }" />
          </div>
        </button>
      </div>

      <div class="kartu flex flex-wrap items-center gap-3 p-4">
        <span class="grid h-11 w-11 place-items-center rounded-xl ikon-chip"><Ikon nama="CalendarDays" :ukuran="20" /></span>
        <div class="min-w-0 flex-1">
          <p class="font-bold">{{ NAMA_BULAN[bulan - 1] }} {{ rkas.tahun }}</p>
          <p class="text-xs text-slate-500">{{ kegiatan.length }} kegiatan · {{ jumlahItem }} uraian · Tahap {{ bulan <= 6 ? 'I' : 'II' }} · <span class="text-biru">klik uraian untuk {{ bolehUbah ? 'mengubah' : 'melihat rincian' }}</span></p>
        </div>
        <p class="angka text-xl font-extrabold">{{ rupiah(totalBulan) }}</p>
        <div class="flex w-full flex-wrap gap-2 sm:w-auto">
          <button v-if="kegiatan.length" class="tombol-garis" @click="alihSemua"><Ikon :nama="semuaTertutup ? 'ChevronsUpDown' : 'ChevronsDownUp'" :ukuran="17" class="text-biru" /> {{ semuaTertutup ? 'Buka semua' : 'Tutup semua' }}</button>
          <button class="tombol-garis" @click="cetak = { mode: 'bulan', bulan }"><Ikon nama="ScanEye" :ukuran="17" class="text-biru" /> Preview</button>
          <button class="tombol-garis" @click="cetak = { mode: 'rekap' }"><Ikon nama="Table2" :ukuran="17" class="text-biru" /> Rekapitulasi</button>
          <button class="tombol-garis" @click="ekspor()"><Ikon nama="FileSpreadsheet" :ukuran="17" class="text-emerald-600" /> Excel</button>
        </div>
      </div>

      <div v-if="!kegiatan.length" class="kartu p-8 text-center text-sm text-slate-500"><Ikon nama="Info" class="inline" /> Tidak ada rencana belanja pada bulan ini.</div>
      <div v-for="g in kegiatan" :key="g.kode" class="kartu overflow-hidden">
        <button type="button" class="flex w-full items-start gap-3 border-b border-slate-100 px-4 py-3 text-left hover:brightness-[0.98] dark:border-slate-800" style="background: var(--arkas-kegiatan)" :aria-expanded="!tertutup.has(g.kode)" @click="alih(g.kode)">
          <Ikon nama="FolderTree" :ukuran="17" class="mt-0.5 text-amber-500" />
          <p class="min-w-0 flex-1 text-sm font-semibold leading-snug"><span class="kode mr-1.5 text-xs text-slate-500">{{ g.kode }}</span>{{ g.nama }}<span class="ml-1.5 text-xs font-normal text-slate-500">· {{ g.uraian.length }} uraian</span></p>
          <p class="angka text-sm font-bold">{{ rupiah(g.bulan[bulan - 1]) }}</p>
          <Ikon nama="ChevronDown" :ukuran="16" :class="['mt-0.5 text-slate-500 transition', !tertutup.has(g.kode) && 'rotate-180']" />
        </button>
        <div v-if="!tertutup.has(g.kode)" class="overflow-x-auto">
          <table class="w-full min-w-[640px] text-sm">
            <tbody>
              <tr v-for="u in g.uraian" :key="u.id" class="cursor-pointer border-b border-slate-100 last:border-0 hover:bg-blue-50/60 dark:border-slate-800 dark:hover:bg-slate-800/50" :title="bolehUbah ? 'Klik untuk mengubah' : 'Klik untuk melihat rincian'" @click="buka(u)">
                <td class="px-4 py-2">{{ u.uraian }}<span class="kode ml-2 text-[11px] text-slate-400">{{ u.kode_rekening }}</span></td>
                <td class="angka w-24 px-2 py-2 text-right">{{ (u.bulan[bulan - 1] / (u.harga || 1)).toLocaleString('id-ID', { maximumFractionDigits: 2 }) }}</td>
                <td class="w-32 px-2 py-2 text-slate-600 dark:text-slate-300">{{ u.satuan }}</td>
                <td class="angka w-28 px-2 py-2 text-right">{{ rupiah(u.harga, { tanpaRp: true }) }}</td>
                <td class="angka w-32 px-4 py-2 text-right font-semibold">{{ rupiah(u.bulan[bulan - 1], { tanpaRp: true }) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </template>

    <DetailAnggaran v-if="detail" :uraian="detail.uraian" :dibelanjakan="detail.dibelanjakan" :boleh-ubah="bolehUbah" :menyimpan="menyimpan" @tutup="detail = null" @simpan="simpan" @hapus="hapus" />
    <CetakRkas v-if="cetak" v-bind="cetak" @tutup="cetak = null" @excel="ekspor(cetak.mode === 'bulan' ? cetak.bulan : 0)" />
  </div>
</template>
