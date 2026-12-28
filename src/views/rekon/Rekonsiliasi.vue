<script setup>
// Menu Rekonsiliasi: Rekening Koran (acuan) → BKU ARKAS → BKU SIMAKDA, ditambah RKAS, rekap BMD & catatan manual,
// serta saldo bulanan SIBOS dan tanda input ARKAS/SIMAKDA.
import { computed, onMounted, watch, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useKas } from '@/stores/kas'
import { useRkas } from '@/stores/rkas'
import { useRekon } from '@/stores/rekon'
import { namaBulan } from '@/utils/rekon/cocok'
import { TAB_REKON } from '@/config/menu'
import Ikon from '@/components/Ikon.vue'
import TabHalaman from '@/components/TabHalaman.vue'
import PilihTahun from '@/components/PilihTahun.vue'
import RekonRingkasan from './RekonRingkasan.vue'
import RekonDokumen from './RekonDokumen.vue'
import RekonTemuan from './RekonTemuan.vue'
import RekonPencocokan from './RekonPencocokan.vue'
import RekonAnggaran from './RekonAnggaran.vue'
import RekonPerbaikan from './RekonPerbaikan.vue'
import RekonPajak from './RekonPajak.vue'
import RekonBnu from './RekonBnu.vue'
import TabRekonsiliasi from '@/views/laporan/TabRekonsiliasi.vue'

const route = useRoute()
const router = useRouter()
const kas = useKas()
const rkas = useRkas()
const r = useRekon()
const aktif = computed(() => (TAB_REKON.some((t) => t.kunci === route.params.tab) ? route.params.tab : 'ringkasan'))
const tingkatAwal = ref('')
function ke(tab, tingkat = '') { tingkatAwal.value = tingkat; router.replace(`/rekonsiliasi/${tab}`) }
const daftarTab = computed(() => TAB_REKON.map((t) => ({ ...t, n: t.kunci === 'temuan' ? r.hitung.penting + r.hitung.periksa : null })))
const pakaiBulan = computed(() => ['temuan', 'pencocokan'].includes(aktif.value) && r.semuaBulan.length > 1)

async function muat(tahun) {
  await kas.muat(tahun ? { tahun } : {})
  if (rkas.tahun !== kas.tahun) await rkas.gantiTahun(kas.tahun); else await rkas.muat()
  await r.muat(kas.tahun)
}
onMounted(() => muat())
watch(() => kas.tahun, (t) => r.muat(t))
const memuat = computed(() => kas.memuat || r.memuat)
</script>

<template>
  <div class="space-y-4">
    <div class="kepala-halaman nada-mawar flex flex-wrap items-center gap-3 p-4 sm:p-5" data-tur="rekon-kepala">
      <span class="grid h-12 w-12 shrink-0 place-items-center rounded-2xl sorot-chip"><Ikon nama="GitCompareArrows" :ukuran="24" /></span>
      <div class="min-w-0 flex-1">
        <p class="text-xs font-semibold uppercase tracking-wider sorot-teks">Rekonsiliasi</p>
        <h1 class="truncate text-lg font-extrabold sm:text-xl">Tahun Anggaran {{ kas.tahun }}</h1>
        <p class="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
          <span class="lencana bg-sky-100 text-sky-800 dark:bg-sky-950/50 dark:text-sky-200"><Ikon nama="Landmark" :ukuran="11" /> Rekening Koran</span><Ikon nama="ArrowRight" :ukuran="12" />
          <span class="lencana bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-200"><Ikon nama="BookOpenText" :ukuran="11" /> BKU ARKAS</span><Ikon nama="ArrowRight" :ukuran="12" />
          <span class="lencana bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200"><Ikon nama="Building2" :ukuran="11" /> BKU SIMAKDA</span>
        </p>
      </div>
      <div class="flex w-full items-center gap-2 sm:w-auto">
        <PilihTahun id="tahun-rekon" :model-value="kas.tahun" @update:model-value="muat($event)" />
        <button class="tombol-garis" :disabled="memuat" aria-label="Muat ulang" @click="r.muat(kas.tahun, { segar: true })"><Ikon nama="RefreshCw" :ukuran="17" :class="['text-biru', memuat && 'animate-spin']" /></button>
      </div>
    </div>

    <TabHalaman :daftar="daftarTab" :aktif="aktif" label="Bagian rekonsiliasi" data-tur="rekon-tab" @pilih="(k) => ke(k)">
      <template #akhir="{ t, aktif: a }"><span v-if="t.n" :class="['ml-1 rounded-full px-1.5 text-[11px] font-bold', a ? 'bg-rose-500 text-white' : 'bg-rose-100 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300']">{{ t.n }}</span></template>
    </TabHalaman>

    <section v-if="pakaiBulan" class="kartu flex flex-wrap items-center gap-1.5 p-2.5">
      <span class="mr-1 flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300"><Ikon nama="CalendarRange" :ukuran="15" class="text-indigo-600" /> Bulan</span>
      <button type="button" :class="['rounded-lg px-2.5 py-1 text-xs font-semibold', !r.pilihBulan.length ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300']" @click="r.pilihBulan = []">Semua</button>
      <button v-for="b in r.semuaBulan" :key="b" type="button" :class="['rounded-lg px-2.5 py-1 text-xs font-semibold', r.pilihBulan.includes(b) ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300']" @click="r.alihBulan(b)">{{ namaBulan(b).slice(0, 3) }}</button>
    </section>

    <div v-if="kas.galat" class="kartu flex items-center gap-3 p-5 text-sm text-rose-600"><Ikon nama="CircleAlert" /> {{ kas.galat }}</div>
    <RekonDokumen v-else-if="aktif === 'dokumen'" />
    <TabRekonsiliasi v-else-if="aktif === 'input'" />
    <RekonPajak v-else-if="aktif === 'pajak'" />
    <RekonBnu v-else-if="aktif === 'bnu'" @ke="ke" />
    <template v-else-if="aktif !== 'ringkasan' && !r.hasil">
      <div class="kartu flex flex-col items-center gap-3 p-8 text-center text-sm text-slate-500">
        <Ikon nama="ScanSearch" :ukuran="34" class="text-indigo-400" /> Belum ada dokumen yang bisa dicocokkan.
        <button class="tombol-utama" @click="ke('dokumen')"><Ikon nama="Upload" :ukuran="17" /> Unggah dokumen</button>
      </div>
    </template>
    <RekonTemuan v-else-if="aktif === 'temuan'" :tingkat-awal="tingkatAwal" />
    <RekonPerbaikan v-else-if="aktif === 'perbaikan'" />
    <RekonPencocokan v-else-if="aktif === 'pencocokan'" />
    <RekonAnggaran v-else-if="aktif === 'anggaran'" />
    <RekonRingkasan v-else @ke="ke" />
  </div>
</template>
