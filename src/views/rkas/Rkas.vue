<script setup>
import { computed, onMounted, onBeforeUnmount } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { TAB_RKAS } from '@/config/menu'
import { useRkas } from '@/stores/rkas'
import { useAuth } from '@/stores/auth'
import { JENIS_VERSI } from '@/services/rkas'
import { rupiah } from '@/utils/format'
import Ikon from '@/components/Ikon.vue'
import TabHalaman from '@/components/TabHalaman.vue'
import PilihTahun from '@/components/PilihTahun.vue'
import PitaArsip from '@/components/PitaArsip.vue'
import TabRingkasan from './TabRingkasan.vue'
import TabKertasKerja from './TabKertasKerja.vue'
import TabLembarKerja from './TabLembarKerja.vue'
import TabRapor from './TabRapor.vue'
import TabPerBulan from './TabPerBulan.vue'
import TabPerTahap from './TabPerTahap.vue'
import TabPergeseran from './TabPergeseran.vue'
import TabVersi from './TabVersi.vue'
import TabGrafik from './TabGrafik.vue'

const route = useRoute()
const router = useRouter()
const rkas = useRkas()
const auth = useAuth()
const aktif = computed(() => route.params.tab || 'ringkasan')
const komponen = { ringkasan: TabRingkasan, 'kertas-kerja': TabKertasKerja, 'lembar-kerja': TabLembarKerja, 'per-bulan': TabPerBulan, 'per-tahap': TabPerTahap, pergeseran: TabPergeseran, grafik: TabGrafik, versi: TabVersi, rapor: TabRapor }
const tab = computed(() => TAB_RKAS.find((t) => t.kunci === aktif.value) || TAB_RKAS[0])
onMounted(() => rkas.muat())
// Draf & versi lama hanya dilihat di halaman RKAS: saat keluar, kembali ke versi berlaku agar belanja & laporan memakai uraian yang benar
onBeforeUnmount(() => { if (rkas.versiBerlaku && rkas.idVersi !== rkas.versiBerlaku.id) rkas.pilihVersi(rkas.versiBerlaku.id) })

const v = computed(() => rkas.versi)
const cocokPagu = computed(() => v.value && v.value.pagu && v.value.total === v.value.pagu)
</script>

<template>
  <div class="space-y-5">
    <!-- Bilah versi -->
    <div class="kepala-halaman nada-biru relative overflow-hidden p-4 sm:p-5">
            <div class="relative flex flex-wrap items-center gap-3">
        <span class="grid h-12 w-12 shrink-0 place-items-center rounded-2xl sorot-chip">
          <Ikon nama="ClipboardList" :ukuran="24" />
        </span>
        <div class="min-w-0 flex-1">
          <p class="text-xs font-semibold uppercase tracking-wider sorot-teks">Rencana Kegiatan dan Anggaran Sekolah</p>
          <h1 class="truncate text-lg font-extrabold sm:text-xl">
            RKAS {{ rkas.tahun }}<template v-if="v"> · {{ v.nama }}</template>
          </h1>
          <p v-if="v" class="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
            <span class="flex items-center gap-1"><Ikon nama="Sigma" :ukuran="13" class="text-biru" /> <b class="angka text-slate-700 dark:text-slate-200">{{ rupiah(v.total) }}</b></span>
            <span v-if="v.pagu" class="flex items-center gap-1 font-semibold">
              <Ikon :nama="cocokPagu ? 'CircleCheck' : 'TriangleAlert'" :ukuran="13" /> {{ cocokPagu ? 'Sama dengan pagu ARKAS' : `Pagu ${rupiah(v.pagu)}` }}
            </span>
            <span class="flex items-center gap-1"><Ikon nama="ListChecks" :ukuran="13" class="text-biru" /> {{ v.jumlah_uraian }} uraian</span>
            <span v-if="v.tanggal_dokumen" class="flex items-center gap-1"><Ikon nama="CalendarDays" :ukuran="13" class="text-biru" /> {{ v.tanggal_dokumen }}</span>
          </p>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <PilihTahun id="tahun-rkas" :model-value="rkas.tahun" @update:model-value="rkas.gantiTahun($event)" />
        </div>
      </div>
      <div v-if="rkas.daftarVersi.length" class="relative mt-4 flex gap-2 overflow-x-auto pb-1">
        <button v-for="x in rkas.daftarVersi" :key="x.id" type="button" @click="rkas.pilihVersi(x.id)"
                :class="['flex shrink-0 items-center gap-2 rounded-2xl border px-3 py-2 text-left text-sm transition',
                         x.id === rkas.idVersi ? 'border-white bg-white font-semibold text-[#1D4ED8] shadow-kartu' : 'border-white/35 bg-white/10 text-white hover:bg-white/20']">
          <Ikon :nama="JENIS_VERSI[x.jenis]?.ikon || 'FileText'" :ukuran="16" />
          <span class="font-semibold">{{ x.nama }}</span>
          <span v-if="x.draf" class="lencana tetap bg-amber-100 text-amber-800"><Ikon nama="FilePen" :ukuran="12" /> Draf</span>
          <span v-if="x.berlaku" class="lencana tetap bg-emerald-600 text-white"><Ikon nama="BadgeCheck" :ukuran="12" /> Berlaku</span>
        </button>
      </div>
    </div>

    <!-- Tab -->
    <TabHalaman :daftar="TAB_RKAS" :aktif="aktif" label="Bagian RKAS" @pilih="(k) => router.replace(`/rkas/${k}`)" />

    <PitaArsip :tahun="rkas.tahun" />

    <div v-if="rkas.memuat && !rkas.daftarVersi.length" class="kartu p-10 text-center text-sm text-slate-500"><Ikon nama="RefreshCw" class="inline animate-spin" /> Memuat RKAS…</div>
    <div v-else-if="rkas.galat" class="kartu flex items-center gap-3 p-5 text-sm text-rose-600"><Ikon nama="CircleAlert" /> {{ rkas.galat }}</div>
    <div v-else-if="!rkas.daftarVersi.length && !['versi', 'rapor'].includes(aktif)" class="kartu flex flex-col items-center gap-3 p-10 text-center">
      <span class="grid h-16 w-16 place-items-center rounded-3xl ikon-chip"><Ikon nama="FileUp" :ukuran="28" /></span>
      <p class="text-lg font-bold">RKAS {{ rkas.tahun }} belum ada</p>
      <p class="max-w-md text-sm text-slate-500">Impor Kertas Kerja RKAS per Tahap (PDF dari ARKAS). Rincian per Bulan bisa ditambahkan untuk mengisi rencana bulanan.</p>
      <button v-if="auth.isAdmin" class="tombol-utama" @click="router.replace('/rkas/versi')"><Ikon nama="FileUp" :ukuran="17" /> Impor dari ARKAS</button>
    </div>
    <component v-else :is="komponen[aktif] || TabRingkasan" :key="tab.kunci" />
  </div>
</template>
