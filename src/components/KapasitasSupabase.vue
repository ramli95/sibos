<script setup>
// Kapasitas database Supabase: pemakaian dari batas paket (gratis 500 MB), riwayat harian, dan jenis data terbesar.
// Riwayat dicatat sekali sehari (saat Bendahara masuk atau membuka halaman ini) di private.kapasitas_harian.
import { keIso } from '@/utils/format'
import { ref, computed, onMounted } from 'vue'
import { panggilFungsi } from '@/services/basisdata'
import { modePratinjau } from '@/services/supabase'
import { useNotifikasi } from '@/stores/notifikasi'
import Ikon from '@/components/Ikon.vue'

const notif = useNotifikasi()
const d = ref(null)
const memuat = ref(false)
const PAKET = [{ mb: 500, label: '500 MB (Free)' }, { mb: 8192, label: '8 GB (Pro)' }]
const batas = ref(Number((() => { try { return localStorage.getItem('sibos.batasDb') } catch { return null } })()) || 500)
function simpanBatas() { try { localStorage.setItem('sibos.batasDb', String(batas.value)) } catch { /* abaikan */ } }

const NAMA = {
  belanja: 'Belanja, item & foto', log_aktivitas: 'Log aktivitas', standar_harga: 'Standar harga', notifikasi: 'Notifikasi', agenda_surat: 'Agenda surat',
  pegawai: 'Data pegawai', gaji_dasar: 'Dasar gaji', setoran_pajak: 'Setoran pajak', kgb: 'KGB', rkas: 'RKAS (semua versi)', rekening_koran: 'Rekening koran',
  rekanan: 'Rekanan', referensi: 'Referensi', sistem: 'Sistem', pejabat: 'Pejabat', sekolah: 'Profil & pengaturan sekolah', kas: 'Buku kas manual', publik: 'Halaman publik',
  penomoran: 'Penomoran', akun_login: 'Akun login', pengguna: 'Pengguna', gaji: 'Daftar gaji', tutup_buku: 'Tutup buku', aset: 'Barang & aset',
}
const namaTabel = (n) => NAMA[n] || n.replace(/_/g, ' ')

const contoh = () => {
  const r = []
  for (let i = 44; i >= 0; i -= 3) { const t = new Date(Date.now() - i * 864e5); r.push({ tanggal: keIso(t), bait: (22 + (44 - i) * 0.37) * 1048576 }) }
  return { bait: 38.6 * 1048576, dokumen: 25.1 * 1048576, storage: 0, riwayat: r, sistem: [{ nama: 'auth.users', bait: 212992 }],
    tabel: [['belanja', 312, 9.4], ['log_aktivitas', 702, 4.1], ['standar_harga', 342, 1.6], ['notifikasi', 105, 0.4], ['agenda_surat', 97, 0.3], ['pegawai', 77, 0.3]].map(([nama, baris, mb]) => ({ nama, baris, bait: mb * 1048576 })) }
}
async function muat() {
  memuat.value = true
  try { d.value = modePratinjau ? contoh() : await panggilFungsi('sibos_kapasitas') } catch (e) { notif.kabari(e.message, 'galat') } finally { memuat.value = false }
}
onMounted(muat)

const mb = (b) => (Number(b) || 0) / 1048576
const fmt = (b) => { const m = mb(b); return m >= 1 ? `${m.toLocaleString('id-ID', { maximumFractionDigits: 1 })} MB` : `${Math.max(1, Math.round((Number(b) || 0) / 1024)).toLocaleString('id-ID')} KB` }
const persen = computed(() => (d.value ? (mb(d.value.bait) / batas.value) * 100 : 0))
const nada = computed(() => (persen.value >= 85 ? 'bg-rose-500' : persen.value >= 65 ? 'bg-amber-500' : 'bg-emerald-600'))
const maksTabel = computed(() => Math.max(1, ...(d.value?.tabel || []).map((t) => t.bait)))

// Perkiraan: laju rata-rata harian dari riwayat → kapan penuh
const laju = computed(() => {
  const r = d.value?.riwayat || []
  if (r.length < 2) return null
  const a = r[0], b = r[r.length - 1]
  const hari = (new Date(b.tanggal) - new Date(a.tanggal)) / 864e5
  return hari > 0 ? (mb(b.bait) - mb(a.bait)) / hari : null
})
const sisaHari = computed(() => (laju.value > 0.01 ? Math.floor((batas.value - mb(d.value.bait)) / laju.value) : null))

/* Grafik garis riwayat */
const G = { w: 680, h: 220, kiri: 44, kanan: 12, atas: 12, bawah: 28 }
const titik = computed(() => {
  const r = d.value?.riwayat || []
  if (!r.length) return []
  const t0 = new Date(r[0].tanggal).getTime(), t1 = new Date(r[r.length - 1].tanggal).getTime()
  return r.map((x) => ({ ...x, x: G.kiri + (t1 > t0 ? (new Date(x.tanggal).getTime() - t0) / (t1 - t0) : 0.5) * (G.w - G.kiri - G.kanan), m: mb(x.bait) }))
})
const atapY = computed(() => { const m = Math.max(10, ...titik.value.map((t) => t.m)) * 1.25; const p = 10 ** Math.floor(Math.log10(m)); return Math.ceil(m / p) * p })
const y = (m) => G.atas + (1 - m / atapY.value) * (G.h - G.atas - G.bawah)
const garis = computed(() => titik.value.map((t, i) => `${i ? 'L' : 'M'}${t.x},${y(t.m)}`).join(''))
const label = (iso) => { const [, b, h] = iso.split('-'); return `${h}/${b}` }
const labelX = computed(() => { const t = titik.value; if (t.length <= 6) return t; const k = Math.ceil(t.length / 6); return t.filter((_, i) => i % k === 0 || i === t.length - 1) })
const sorot = ref(null)
</script>

<template>
  <section class="kartu space-y-5 p-4 sm:p-5">
    <div class="flex flex-wrap items-center gap-3">
      <span class="grid h-11 w-11 place-items-center rounded-xl ikon-chip-sukses"><Ikon nama="Gauge" :ukuran="20" /></span>
      <div class="min-w-0 flex-1">
        <h2 class="font-bold">Kapasitas database Supabase</h2>
        <p class="text-xs text-slate-500">Dicatat otomatis sekali sehari · berkas foto & PDF disimpan di Google Drive, tidak memakan kuota database</p>
      </div>
      <label class="flex items-center gap-2 text-sm"><span class="text-slate-500">Paket</span>
        <select v-model.number="batas" class="masukan w-auto py-1.5" @change="simpanBatas"><option v-for="p in PAKET" :key="p.mb" :value="p.mb">{{ p.label }}</option></select></label>
      <button class="tombol-garis px-3" :disabled="memuat" aria-label="Muat ulang" @click="muat"><Ikon nama="RefreshCw" :ukuran="16" :class="['text-biru', memuat && 'animate-spin']" /></button>
    </div>

    <div v-if="!d" class="py-6 text-center text-sm text-slate-500">{{ memuat ? 'Membaca ukuran database…' : 'Belum ada data.' }}</div>
    <template v-else>
      <div>
        <div class="flex items-baseline justify-between gap-2">
          <p class="font-bold">Pemakaian <span class="angka">{{ fmt(d.bait) }}</span> dari {{ batas >= 1024 ? `${batas / 1024} GB` : `${batas} MB` }}</p>
          <p class="angka text-sm text-slate-500">{{ persen.toLocaleString('id-ID', { maximumFractionDigits: 1 }) }}%</p>
        </div>
        <div class="mt-2 h-3.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"><div :class="['h-full rounded-full transition-all', nada]" :style="{ width: `${Math.min(100, Math.max(1, persen))}%` }" /></div>
        <p class="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
          <span class="flex items-center gap-1"><Ikon nama="Database" :ukuran="13" /> Data SIBOS {{ fmt(d.dokumen) }}</span>
          <span class="flex items-center gap-1"><Ikon nama="Settings" :ukuran="13" /> Sistem Supabase {{ fmt(d.bait - d.dokumen) }}</span>
          <span v-if="d.storage" class="flex items-center gap-1"><Ikon nama="HardDrive" :ukuran="13" /> Storage Supabase {{ fmt(d.storage) }} (kuota terpisah 1 GB)</span>
          <span v-if="laju != null" class="flex items-center gap-1"><Ikon nama="TrendingUp" :ukuran="13" /> ± {{ laju.toLocaleString('id-ID', { maximumFractionDigits: 2 }) }} MB/hari<template v-if="sisaHari != null"> · penuh dalam ± {{ sisaHari > 3650 ? '10+ tahun' : sisaHari > 365 ? `${Math.round(sisaHari / 365)} tahun` : `${sisaHari} hari` }}</template></span>
        </p>
        <p class="mt-1 flex items-start gap-1.5 text-xs text-slate-500"><Ikon nama="Info" :ukuran="13" class="mt-0.5 shrink-0" /> Ruang dari data yang dihapus dipakai ulang oleh database, jadi ukurannya tidak langsung turun tetapi berhenti bertambah untuk sementara.</p>
      </div>

      <div v-if="titik.length > 1" class="relative">
        <svg :viewBox="`0 0 ${G.w} ${G.h}`" class="w-full" role="img" aria-label="Riwayat ukuran database" @mouseleave="sorot = null">
          <g v-for="i in 5" :key="i">
            <line :x1="G.kiri" :x2="G.w - G.kanan" :y1="y((atapY * (i - 1)) / 4)" :y2="y((atapY * (i - 1)) / 4)" stroke="var(--viz-grid)" />
            <text :x="G.kiri - 6" :y="y((atapY * (i - 1)) / 4)" text-anchor="end" dominant-baseline="middle" font-size="10" fill="var(--viz-teks)">{{ Math.round((atapY * (i - 1)) / 4) }}</text>
          </g>
          <text v-for="t in labelX" :key="'l' + t.tanggal" :x="t.x" :y="G.h - 8" text-anchor="middle" font-size="10" fill="var(--viz-teks)">{{ label(t.tanggal) }}</text>
          <path :d="garis" fill="none" stroke="var(--viz-rencana)" stroke-width="2" stroke-linejoin="round" />
          <line v-if="sorot" :x1="sorot.x" :x2="sorot.x" :y1="G.atas" :y2="G.h - G.bawah" stroke="var(--viz-teks)" stroke-dasharray="3 3" />
          <g v-for="t in titik" :key="t.tanggal">
            <circle :cx="t.x" :cy="y(t.m)" :r="sorot === t ? 5 : 3" fill="var(--viz-rencana)" />
            <rect :x="t.x - 10" :y="G.atas" width="20" :height="G.h - G.atas - G.bawah" fill="transparent" @mouseenter="sorot = t" @focus="sorot = t" />
          </g>
        </svg>
        <div v-if="sorot" class="pointer-events-none absolute top-0 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs shadow dark:border-slate-700 dark:bg-slate-900" :style="{ left: `min(calc(${(sorot.x / G.w) * 100}% + 8px), calc(100% - 9rem))` }">
          <b>{{ label(sorot.tanggal) }}</b><br />Ukuran database <b class="angka">{{ fmt(sorot.bait) }}</b>
        </div>
      </div>
      <p v-else class="rounded-xl bg-slate-50 p-3 text-xs text-slate-500 dark:bg-slate-800/50">Grafik riwayat muncul setelah tercatat minimal dua hari (dicatat saat Bendahara masuk SIBOS).</p>

      <div class="grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div>
          <h3 class="mb-2 flex items-center gap-2 text-sm font-bold"><Ikon nama="Layers" :ukuran="16" class="text-biru" /> Data terbesar</h3>
          <ul class="space-y-2">
            <li v-for="t in d.tabel.slice(0, 10)" :key="t.nama" class="text-sm">
              <div class="flex items-baseline justify-between gap-2"><span class="truncate"><b>{{ namaTabel(t.nama) }}</b> <span class="text-xs text-slate-500">· {{ Number(t.baris).toLocaleString('id-ID') }} baris</span></span><span class="angka shrink-0 text-xs">{{ fmt(t.bait) }}</span></div>
              <div class="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"><div class="h-full rounded-full bg-indigo-500" :style="{ width: `${Math.max(1, (t.bait / maksTabel) * 100)}%` }" /></div>
            </li>
          </ul>
        </div>
        <div class="space-y-2 rounded-2xl bg-slate-50 p-3 text-xs text-slate-600 dark:bg-slate-800/50 dark:text-slate-300">
          <p class="flex items-center gap-1.5 text-sm font-bold text-slate-800 dark:text-slate-100"><Ikon nama="Lightbulb" :ukuran="15" class="text-amber-500" /> Supaya hemat</p>
          <p>• Foto dokumentasi & PDF SPJ disimpan di Google Drive — database hanya menyimpan tautannya.</p>
          <p>• Log aktivitas & notifikasi bertambah setiap hari; keduanya ikut tercadang ke Drive.</p>
          <p>• Dengan laju saat ini, paket gratis 500 MB cukup untuk bertahun-tahun data SIBOS satu sekolah.</p>
          <p v-if="d.sistem?.length" class="pt-1 text-slate-500">Sistem terbesar: {{ d.sistem.slice(0, 3).map((s) => `${s.nama} ${fmt(s.bait)}`).join(' · ') }}</p>
        </div>
      </div>
    </template>
  </section>
</template>
