<script setup>
// Perbandingan antar tahun: rencana & realisasi Dana BOSP per SNP atau komponen, 2024 → tahun berjalan.
// Tahun sebelum SIBOS (2024, 2025): rencana dari RKAS yang diimpor di RKAS → Versi Anggaran (pilih tahunnya),
// realisasi dari impor Excel BKU/realisasi ARKAS atau isian manual.
import { ref, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { useTahun } from '@/stores/tahun'
import { useRkas } from '@/stores/rkas'
import { useBelanja } from '@/stores/belanja'
import { useAuth } from '@/stores/auth'
import { useNotifikasi } from '@/stores/notifikasi'
import { muatDaftarVersi, muatUraian } from '@/services/rkas'
import { muatDaftarBelanja } from '@/services/belanja'
import { muatSatu, simpanSatu } from '@/services/catatan'
import { itemLunas } from '@/utils/laporan'
import { ringkasTahun, bandingkan, KELOMPOK, realisasiDariLembar, keObjek, keLarik } from '@/utils/antarTahun'
import { bacaBerkas, eksporExcel } from '@/utils/excel'
import { unduhSvgPng } from '@/utils/grafik'
import { rupiah, rupiahRingkas, persen } from '@/utils/format'
import { konfirmasi } from '@/utils/konfirmasi'
import Ikon from '@/components/Ikon.vue'
import Laci from '@/components/Laci.vue'
import InputAngka from '@/components/InputAngka.vue'

const ta = useTahun()
const rkas = useRkas()
const belanja = useBelanja()
const auth = useAuth()
const notif = useNotifikasi()
const router = useRouter()

const mode = ref('snp')
const ukuran = ref('realisasi')
const memuat = ref(true)
const data = ref([])       // [{ tahun, ringkas, riwayat, versi }]
const aktifTahun = ref(new Set())

const warnaTahun = (t) => `var(--viz-th-${((Number(t) - 2024) % 6 + 6) % 6})`

async function muatTahun(t) {
  const [versi, riwayat] = await Promise.all([muatDaftarVersi(t).catch(() => []), muatSatu('sekolah', `riwayat_${t}`).catch(() => null)])
  const v = versi.filter((x) => !x.draf)
  const pilih = v.find((x) => x.berlaku) || v.at(-1) || null
  const uraian = pilih ? await muatUraian(pilih.id).catch(() => []) : []
  const daftar = t === belanja.tahun && belanja.daftar.length ? belanja.daftar : await muatDaftarBelanja(t).catch(() => [])
  const item = itemLunas(daftar)
  return { tahun: t, riwayat, versi: pilih, ringkas: ringkasTahun({ tahun: t, uraian, item, riwayat, namaVersi: pilih?.nama || '' }) }
}
async function muat() {
  memuat.value = true
  try {
    await ta.muat()
    const daftar = []
    for (let t = Math.min(2024, ta.mulai); t <= ta.aktif; t++) daftar.push(t)
    data.value = await Promise.all(daftar.map(muatTahun))
    if (!aktifTahun.value.size) aktifTahun.value = new Set(daftar)
  } catch (e) { notif.kabari(e.message, 'galat') } finally { memuat.value = false }
}
onMounted(muat)

const terpilih = computed(() => data.value.filter((d) => aktifTahun.value.has(d.tahun)))
const tabel = computed(() => bandingkan(terpilih.value.map((d) => d.ringkas), mode.value))
const K = computed(() => KELOMPOK[mode.value])
const v = (sel) => (ukuran.value === 'rencana' ? sel?.r : sel?.p) || 0
const dUkuran = (sel) => (ukuran.value === 'rencana' ? sel?.dR : sel?.dP)
function alihTahun(t) { const s = new Set(aktifTahun.value); s.has(t) ? s.size > 1 && s.delete(t) : s.add(t); aktifTahun.value = s }

const tandaPersen = (n) => (n == null ? '—' : `${n > 0 ? '+' : ''}${persen(n, 1)}`)
const kelasNaik = (n) => (n == null ? 'text-slate-400' : n > 0.05 ? 'text-emerald-600 dark:text-emerald-400' : n < -0.05 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-500')
const ikonNaik = (n) => (n == null ? 'Minus' : n > 0.05 ? 'TrendingUp' : n < -0.05 ? 'TrendingDown' : 'Equal')

/* ---------- Grafik 1: total per tahun (rencana vs realisasi) ---------- */
const G1 = { w: 640, h: 250, kiri: 84, bawah: 34, atas: 16 }
const maks1 = computed(() => Math.max(1, ...tabel.value.tahun.map((t) => Math.max(tabel.value.total[t].r, tabel.value.total[t].p))))
const skala = (m) => { const p = 10 ** Math.floor(Math.log10(m)); const n = m / p; return (n <= 2 ? 2 : n <= 5 ? 5 : 10) * p }
const atap1 = computed(() => skala(maks1.value))
const y1 = (n) => G1.atas + (1 - n / atap1.value) * (G1.h - G1.atas - G1.bawah)
const lebarKelompok = computed(() => (G1.w - G1.kiri - 12) / Math.max(1, tabel.value.tahun.length))
function batangAtas(x, y, w, h) {
  if (h <= 0) return ''
  const r = Math.min(4, w / 2, h)
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`
}
function batangKanan(x, y, w, h) {
  if (w <= 0) return ''
  const r = Math.min(4, w, h / 2)
  return `M${x},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h - r}Q${x + w},${y + h} ${x + w - r},${y + h}H${x}Z`
}

/* ---------- Grafik 2: per SNP/komponen, batang per tahun ---------- */
const G2 = { w: 760, kiri: 230, kanan: 120, baris: 0, atas: 8 }
const tinggiBatang = 10
const tinggiBaris = computed(() => tabel.value.tahun.length * (tinggiBatang + 2) + 16)
const tinggi2 = computed(() => G2.atas + tabel.value.baris.length * tinggiBaris.value + 24)
const maks2 = computed(() => skala(Math.max(1, ...tabel.value.baris.flatMap((b) => tabel.value.tahun.map((t) => v(b.tahun[t]))))))
const x2 = (n) => (n / maks2.value) * (G2.w - G2.kiri - G2.kanan)

/* ---------- Grafik kecil per kode ---------- */
const MW = 220, MH = 70
function garisKecil(b) {
  const th = tabel.value.tahun
  const nilai = th.map((t) => v(b.tahun[t]))
  const m = Math.max(1, ...nilai)
  const x = (i) => (th.length === 1 ? MW / 2 : 14 + (i / (th.length - 1)) * (MW - 28))
  const y = (n) => 8 + (1 - n / m) * (MH - 26)
  return { titik: nilai.map((n, i) => ({ x: x(i), y: y(n), n, t: th[i] })), d: nilai.map((n, i) => `${i ? 'L' : 'M'}${x(i)},${y(n)}`).join('') }
}

const svg1 = ref(null)
const svg2 = ref(null)
const unduh = (el, nama) => unduhSvgPng(el, nama).catch((e) => notif.kabari(e.message, 'galat'))

function excel() {
  const th = tabel.value.tahun
  const kolom = [{ judul: 'Kode', nilai: (r) => r.kode, lebar: 8 }, { judul: K.value.judul, nilai: (r) => r.nama, lebar: 34 }]
  th.forEach((t) => {
    kolom.push({ judul: `Rencana ${t}`, nilai: (r) => r.tahun[t]?.r || 0, uang: true })
    kolom.push({ judul: `Realisasi ${t}`, nilai: (r) => r.tahun[t]?.p || 0, uang: true })
    kolom.push({ judul: `% Serapan ${t}`, nilai: (r) => (r.tahun[t]?.serap == null ? '' : Number(r.tahun[t].serap.toFixed(2))) })
    kolom.push({ judul: `% Naik/Turun Realisasi ${t}`, nilai: (r) => (r.tahun[t]?.dP == null ? '' : Number(r.tahun[t].dP.toFixed(2))) })
  })
  const baris = [...tabel.value.baris, { kode: '', nama: 'JUMLAH', tahun: tabel.value.total }]
  eksporExcel({ judul: `Perbandingan Rencana & Realisasi Dana BOSP per ${K.value.singkat} TA ${th[0]}–${th.at(-1)}`, kolom, baris, namaBerkas: `Perbandingan ${K.value.singkat} ${th[0]}-${th.at(-1)}` })
    .catch((e) => notif.kabari(e.message, 'galat'))
}

/* ---------- Data tahun lalu: impor & isian ---------- */
const bisaUbah = computed(() => auth.isAdmin)
async function bukaRkas(t) {
  if (rkas.tahun !== t) await rkas.gantiTahun(t)
  router.push('/rkas/versi')
}
const masukanExcel = ref(null)
const tahunImpor = ref(null)
const pratinjauImpor = ref(null)
function pilihExcel(t) { tahunImpor.value = t; masukanExcel.value.click() }
async function bacaExcel(e) {
  const file = e.target.files?.[0]
  e.target.value = ''
  if (!file) return
  try {
    const h = realisasiDariLembar(await bacaBerkas(file, { tersembunyi: true }))
    if (!h) { notif.kabari('Kolom kode kegiatan & pengeluaran/realisasi tidak ditemukan. Pakai Excel BKU/realisasi ARKAS, atau isi manual.', 'galat'); return }
    pratinjauImpor.value = { ...h, file: file.name, tahun: tahunImpor.value, total: Object.values(h.kegiatan).reduce((s, n) => s + n, 0) }
  } catch (err) { notif.kabari(err.message, 'galat') }
}
async function simpanImpor() {
  const p = pratinjauImpor.value
  try {
    await simpanSatu('sekolah', `riwayat_${p.tahun}`, { tahun: p.tahun, realisasi_kegiatan: keLarik(p.kegiatan), sumber_realisasi: `Impor ${p.file}` }, `Mengimpor realisasi Dana BOSP TA ${p.tahun} dari ${p.file}`)
    notif.kabari(`Realisasi TA ${p.tahun} tersimpan (${Object.keys(p.kegiatan).length} kegiatan).`)
    pratinjauImpor.value = null
    await muat()
  } catch (err) { notif.kabari(err.message, 'galat') }
}
async function hapusImpor(d) {
  if (!(await konfirmasi(`Hapus realisasi hasil impor TA ${d.tahun}?`))) return
  try { await simpanSatu('sekolah', `riwayat_${d.tahun}`, { realisasi_kegiatan: [], sumber_realisasi: '' }, `Menghapus realisasi impor TA ${d.tahun}`); await muat() } catch (err) { notif.kabari(err.message, 'galat') }
}

const manual = ref(null) // { tahun, mode, baris: [{kode,nama,r,p}] }
function bukaManual(d) {
  const rm = keObjek(d.riwayat?.rencana_manual?.[mode.value])
  const pm = keObjek(d.riwayat?.realisasi_manual?.[mode.value])
  manual.value = { tahun: d.tahun, mode: mode.value, adaRkas: !!d.versi, baris: K.value.daftar.map((k) => ({ ...k, r: rm[k.kode] || d.ringkas.rencana[mode.value][k.kode] || 0, p: pm[k.kode] || 0 })) }
}
async function simpanManual() {
  const m = manual.value
  const r = Object.fromEntries(m.baris.map((b) => [b.kode, Number(b.r) || 0]))
  const p = Object.fromEntries(m.baris.map((b) => [b.kode, Number(b.p) || 0]))
  try {
    await simpanSatu('sekolah', `riwayat_${m.tahun}`, { tahun: m.tahun, ...(m.adaRkas ? {} : { rencana_manual: { [m.mode]: keLarik(r) } }), realisasi_manual: { [m.mode]: keLarik(p) } },
      `Mengisi rencana/realisasi manual per ${KELOMPOK[m.mode].singkat} TA ${m.tahun}`)
    manual.value = null
    await muat()
    notif.kabari('Isian tersimpan.')
  } catch (err) { notif.kabari(err.message, 'galat') }
}
const jmlManual = (k) => (manual.value?.baris || []).reduce((s, b) => s + (Number(b[k]) || 0), 0)
</script>

<template>
  <div class="space-y-5">
    <!-- Pengatur -->
    <div class="kartu flex flex-wrap items-center gap-3 p-3 sm:p-4">
      <div class="flex rounded-xl bg-slate-100 p-1 text-sm font-semibold dark:bg-slate-800">
        <button v-for="[k, l, ik] in [['snp', 'SNP', 'Layers'], ['komponen', 'Komponen', 'Grid3x3']]" :key="k" :class="['flex items-center gap-1.5 rounded-lg px-3 py-1.5', mode === k ? (k === 'snp' ? 'bg-[#ffd7d7] text-rose-700 shadow dark:bg-rose-950/50 dark:text-rose-300' : 'bg-[#d5ffd5] text-[#167A6B] shadow dark:bg-emerald-950/50 dark:text-emerald-300') : 'text-slate-500']" @click="mode = k"><Ikon :nama="ik" :ukuran="15" /> {{ l }}</button>
      </div>
      <div class="flex rounded-xl bg-slate-100 p-1 text-sm font-semibold dark:bg-slate-800">
        <button v-for="[k, l, ik] in [['rencana', 'Rencana', 'ClipboardList'], ['realisasi', 'Realisasi', 'ShoppingCart']]" :key="k" :class="['flex items-center gap-1.5 rounded-lg px-3 py-1.5', ukuran === k ? 'bg-white text-biru shadow dark:bg-slate-700 dark:text-blue-300' : 'text-slate-500']" @click="ukuran = k"><Ikon :nama="ik" :ukuran="15" /> {{ l }}</button>
      </div>
      <div class="flex flex-wrap gap-1.5">
        <button v-for="d in data" :key="d.tahun" :class="['flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm font-semibold transition', aktifTahun.has(d.tahun) ? 'border-slate-300 bg-white shadow-sm dark:border-slate-600 dark:bg-slate-800' : 'border-dashed border-slate-300 text-slate-400 dark:border-slate-700']" :aria-pressed="aktifTahun.has(d.tahun)" @click="alihTahun(d.tahun)">
          <span class="h-2.5 w-2.5 rounded-full" :style="{ background: aktifTahun.has(d.tahun) ? warnaTahun(d.tahun) : 'transparent', border: `2px solid ${warnaTahun(d.tahun)}` }" /> {{ d.tahun }}
        </button>
      </div>
      <div class="ml-auto flex gap-2">
        <button class="tombol-garis" :disabled="memuat" @click="muat"><Ikon nama="RefreshCw" :ukuran="16" :class="['text-biru', memuat && 'animate-spin']" /></button>
        <button class="tombol-garis" :disabled="memuat" @click="excel"><Ikon nama="FileSpreadsheet" :ukuran="17" class="text-emerald-600" /> <span class="hidden sm:inline">Excel</span></button>
      </div>
    </div>

    <div v-if="memuat" class="kartu p-8 text-center text-sm text-slate-500"><Ikon nama="RefreshCw" class="mx-auto mb-2 animate-spin text-biru" /> Memuat RKAS & realisasi tiap tahun…</div>
    <template v-else>
      <!-- Ringkasan per tahun -->
      <div class="grid gap-3" :style="{ gridTemplateColumns: `repeat(auto-fit, minmax(210px, 1fr))` }">
        <div v-for="t in tabel.tahun" :key="t" class="kartu relative overflow-hidden p-4">
          <span class="absolute inset-y-0 left-0 w-1.5" :style="{ background: warnaTahun(t) }" />
          <p class="flex items-center gap-2 text-sm font-bold"><Ikon nama="CalendarRange" :ukuran="16" class="text-slate-400" /> TA {{ t }}</p>
          <p class="mt-1 text-xs text-slate-500">Rencana</p>
          <p class="angka font-extrabold">{{ rupiah(tabel.total[t].r) }} <span :class="['ml-1 text-xs font-semibold', kelasNaik(tabel.total[t].dR)]">{{ tandaPersen(tabel.total[t].dR) }}</span></p>
          <p class="mt-1 text-xs text-slate-500">Realisasi</p>
          <p class="angka font-extrabold">{{ rupiah(tabel.total[t].p) }} <span :class="['ml-1 text-xs font-semibold', kelasNaik(tabel.total[t].dP)]">{{ tandaPersen(tabel.total[t].dP) }}</span></p>
          <div class="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"><div class="h-full rounded-full" :style="{ width: `${Math.min(100, tabel.total[t].serap || 0)}%`, background: warnaTahun(t) }" /></div>
          <p class="mt-1 text-xs text-slate-500">Serapan {{ tabel.total[t].serap == null ? '—' : persen(tabel.total[t].serap, 1) }}</p>
        </div>
      </div>

      <!-- Grafik total -->
      <section class="kartu p-4 sm:p-5">
        <div class="mb-2 flex flex-wrap items-center gap-3">
          <span class="grid h-10 w-10 place-items-center rounded-xl ikon-chip"><Ikon nama="ChartColumn" :ukuran="19" /></span>
          <div class="min-w-0 flex-1"><h2 class="judul-bagian">Total rencana & realisasi per tahun</h2><p class="text-xs text-slate-500">Persentase di atas batang realisasi = serapan terhadap rencana tahun itu</p></div>
          <div class="flex items-center gap-3 text-xs"><span class="flex items-center gap-1.5"><span class="h-2.5 w-2.5 rounded-sm" style="background: var(--viz-rencana)" /> Rencana</span><span class="flex items-center gap-1.5"><span class="h-2.5 w-2.5 rounded-sm" style="background: var(--viz-realisasi)" /> Realisasi</span></div>
          <button class="tombol-garis px-2 py-1 text-xs" @click="unduh(svg1, 'Total per tahun')"><Ikon nama="ImageDown" :ukuran="14" class="text-biru" /> PNG</button>
        </div>
        <svg ref="svg1" :viewBox="`0 0 ${G1.w} ${G1.h}`" class="w-full" role="img" aria-label="Grafik total rencana dan realisasi per tahun">
          <g v-for="i in 5" :key="i">
            <line :x1="G1.kiri" :x2="G1.w - 8" :y1="y1((atap1 * (i - 1)) / 4)" :y2="y1((atap1 * (i - 1)) / 4)" stroke="var(--viz-grid)" />
            <text :x="G1.kiri - 6" :y="y1((atap1 * (i - 1)) / 4)" text-anchor="end" dominant-baseline="middle" font-size="10" fill="var(--viz-teks)">{{ rupiahRingkas((atap1 * (i - 1)) / 4).replace('Rp', '') }}</text>
          </g>
          <g v-for="(t, i) in tabel.tahun" :key="t">
            <template v-for="(k, j) in ['r', 'p']" :key="k">
              <path :d="batangAtas(G1.kiri + i * lebarKelompok + lebarKelompok / 2 - 30 + j * 32, y1(tabel.total[t][k]), 28, y1(0) - y1(tabel.total[t][k]))" :fill="k === 'r' ? 'var(--viz-rencana)' : 'var(--viz-realisasi)'">
                <title>{{ t }} · {{ k === 'r' ? 'Rencana' : 'Realisasi' }} {{ rupiah(tabel.total[t][k]) }}</title>
              </path>
            </template>
            <text v-if="tabel.total[t].serap != null" :x="G1.kiri + i * lebarKelompok + lebarKelompok / 2 + 16" :y="y1(tabel.total[t].p) - 6" text-anchor="middle" font-size="11" font-weight="700" fill="currentColor">{{ persen(tabel.total[t].serap, 0) }}</text>
            <text :x="G1.kiri + i * lebarKelompok + lebarKelompok / 2" :y="G1.h - 12" text-anchor="middle" font-size="12" font-weight="700" fill="currentColor">{{ t }}</text>
          </g>
          <line :x1="G1.kiri" :x2="G1.w - 8" :y1="y1(0)" :y2="y1(0)" stroke="var(--viz-teks)" />
        </svg>
      </section>

      <!-- Grafik per kode -->
      <section class="kartu p-4 sm:p-5">
        <div class="mb-2 flex flex-wrap items-center gap-3">
          <span :class="['grid h-10 w-10 place-items-center rounded-xl', mode === 'snp' ? 'ikon-chip-bahaya' : 'ikon-chip-sukses']"><Ikon :nama="mode === 'snp' ? 'Layers' : 'Grid3x3'" :ukuran="19" /></span>
          <div class="min-w-0 flex-1"><h2 class="judul-bagian">{{ ukuran === 'rencana' ? 'Rencana' : 'Realisasi' }} per {{ K.judul }}</h2><p class="text-xs text-slate-500">Satu batang per tahun · angka kanan = perubahan tahun terakhir dibanding tahun sebelumnya</p></div>
          <div class="flex flex-wrap items-center gap-3 text-xs"><span v-for="t in tabel.tahun" :key="t" class="flex items-center gap-1.5"><span class="h-2.5 w-2.5 rounded-sm" :style="{ background: warnaTahun(t) }" /> {{ t }}</span></div>
          <button class="tombol-garis px-2 py-1 text-xs" @click="unduh(svg2, `${ukuran} per ${K.singkat}`)"><Ikon nama="ImageDown" :ukuran="14" class="text-biru" /> PNG</button>
        </div>
        <p v-if="!tabel.baris.length" class="py-6 text-center text-sm text-slate-500">Belum ada data. Impor RKAS/realisasi tiap tahun di bagian bawah.</p>
        <div v-else class="overflow-x-auto">
          <svg ref="svg2" :viewBox="`0 0 ${G2.w} ${tinggi2}`" class="w-full min-w-[620px]" role="img" :aria-label="`Grafik ${ukuran} per ${K.singkat}`">
            <g v-for="i in 5" :key="i">
              <line :x1="G2.kiri + x2((maks2 * (i - 1)) / 4)" :x2="G2.kiri + x2((maks2 * (i - 1)) / 4)" :y1="G2.atas" :y2="tinggi2 - 20" stroke="var(--viz-grid)" />
              <text :x="G2.kiri + x2((maks2 * (i - 1)) / 4)" :y="tinggi2 - 6" text-anchor="middle" font-size="10" fill="var(--viz-teks)">{{ rupiahRingkas((maks2 * (i - 1)) / 4).replace('Rp', '') }}</text>
            </g>
            <g v-for="(b, i) in tabel.baris" :key="b.kode" :transform="`translate(0 ${G2.atas + i * tinggiBaris})`">
              <circle cx="10" :cy="tinggiBaris / 2 - 4" r="8" :fill="b.warna" />
              <text x="10" :y="tinggiBaris / 2 - 4" text-anchor="middle" dominant-baseline="central" font-size="9" font-weight="700" fill="#fff">{{ b.huruf }}</text>
              <text x="24" :y="tinggiBaris / 2 - 4" dominant-baseline="central" font-size="11" fill="currentColor">{{ b.nama.length > 34 ? b.nama.slice(0, 33) + '…' : b.nama }}</text>
              <g v-for="(t, j) in tabel.tahun" :key="t">
                <path :d="batangKanan(G2.kiri, 4 + j * (tinggiBatang + 2), x2(v(b.tahun[t])), tinggiBatang)" :fill="warnaTahun(t)"><title>{{ b.nama }} · {{ t }}: {{ rupiah(v(b.tahun[t])) }}{{ dUkuran(b.tahun[t]) != null ? ` (${tandaPersen(dUkuran(b.tahun[t]))})` : '' }}</title></path>
                <text :x="G2.kiri + x2(v(b.tahun[t])) + 4" :y="4 + j * (tinggiBatang + 2) + tinggiBatang / 2" dominant-baseline="central" font-size="9" fill="var(--viz-teks)">{{ v(b.tahun[t]) ? rupiahRingkas(v(b.tahun[t])).replace('Rp', '') : '' }}</text>
              </g>
              <text :x="G2.w - 6" :y="tinggiBaris / 2 - 4" text-anchor="end" dominant-baseline="central" font-size="11" font-weight="700" :class="kelasNaik(dUkuran(b.tahun[tabel.tahun.at(-1)]))" fill="currentColor">{{ tabel.tahun.length > 1 ? tandaPersen(dUkuran(b.tahun[tabel.tahun.at(-1)])) : '' }}</text>
            </g>
          </svg>
        </div>
      </section>

      <!-- Fluktuasi per kode -->
      <section v-if="tabel.baris.length && tabel.tahun.length > 1" class="kartu p-4 sm:p-5">
        <div class="mb-3 flex items-center gap-3">
          <span class="grid h-10 w-10 place-items-center rounded-xl ikon-chip-kuning"><Ikon nama="Activity" :ukuran="19" /></span>
          <div><h2 class="judul-bagian">Fluktuasi tiap {{ K.singkat }}</h2><p class="text-xs text-slate-500">{{ ukuran === 'rencana' ? 'Rencana' : 'Realisasi' }} dari tahun ke tahun, dengan persentase naik/turun dan porsi terhadap total tahun itu</p></div>
        </div>
        <div class="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          <div v-for="b in tabel.baris" :key="b.kode" class="rounded-2xl border border-slate-200 p-3 dark:border-slate-700">
            <p class="flex items-center gap-2 text-sm font-semibold"><span class="grid h-5 w-5 shrink-0 place-items-center rounded-full text-[10px] font-bold text-white" :style="{ background: b.warna }">{{ b.huruf }}</span><span class="truncate">{{ b.nama }}</span></p>
            <svg :viewBox="`0 0 ${MW} ${MH}`" class="mt-1 w-full" role="img" :aria-label="`Tren ${b.nama}`">
              <path :d="garisKecil(b).d" fill="none" stroke="var(--viz-teks)" stroke-width="2" stroke-linejoin="round" />
              <g v-for="pt in garisKecil(b).titik" :key="pt.t">
                <circle :cx="pt.x" :cy="pt.y" r="5" :fill="warnaTahun(pt.t)" stroke="var(--surface, #fff)" stroke-width="2"><title>{{ pt.t }}: {{ rupiah(pt.n) }}</title></circle>
                <text :x="pt.x" :y="MH - 4" text-anchor="middle" font-size="9" fill="var(--viz-teks)">{{ pt.t }}</text>
              </g>
            </svg>
            <div class="mt-1 grid gap-1 text-xs" :style="{ gridTemplateColumns: `repeat(${tabel.tahun.length}, minmax(0, 1fr))` }">
              <div v-for="t in tabel.tahun" :key="t" class="text-center">
                <p class="angka font-semibold">{{ rupiahRingkas(v(b.tahun[t])) }}</p>
                <p :class="['flex items-center justify-center gap-0.5 font-semibold', kelasNaik(dUkuran(b.tahun[t]))]"><Ikon :nama="ikonNaik(dUkuran(b.tahun[t]))" :ukuran="11" /> {{ tandaPersen(dUkuran(b.tahun[t])) }}</p>
                <p class="text-slate-400">porsi {{ (ukuran === 'rencana' ? b.tahun[t].porsiR : b.tahun[t].porsiP) == null ? '—' : persen(ukuran === 'rencana' ? b.tahun[t].porsiR : b.tahun[t].porsiP, 1) }}</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- Tabel -->
      <section class="kartu overflow-hidden">
        <div class="flex items-center gap-3 p-4 sm:p-5">
          <span class="grid h-10 w-10 place-items-center rounded-xl ikon-chip-tosca"><Ikon nama="Table2" :ukuran="19" /></span>
          <div><h2 class="judul-bagian">Tabel perbandingan per {{ K.singkat }}</h2><p class="text-xs text-slate-500">Serapan = realisasi ÷ rencana · ▲▼ = perubahan realisasi dari tahun sebelumnya</p></div>
        </div>
        <div class="overflow-x-auto">
          <table class="w-full min-w-[720px] border-collapse text-xs">
            <thead>
              <tr class="bg-slate-50 text-slate-600 dark:bg-slate-800/60 dark:text-slate-300">
                <th rowspan="2" class="border-b border-slate-200 px-3 py-2 text-left dark:border-slate-700">{{ K.judul }}</th>
                <th v-for="t in tabel.tahun" :key="t" colspan="4" class="border-b border-l border-slate-200 px-2 py-1.5 dark:border-slate-700"><span class="mr-1 inline-block h-2 w-2 rounded-full" :style="{ background: warnaTahun(t) }" />{{ t }}</th>
              </tr>
              <tr class="bg-slate-50 text-slate-500 dark:bg-slate-800/60">
                <template v-for="t in tabel.tahun" :key="t"><th class="border-b border-l border-slate-200 px-2 py-1 dark:border-slate-700">Rencana</th><th class="border-b border-slate-200 px-2 py-1 dark:border-slate-700">Realisasi</th><th class="border-b border-slate-200 px-2 py-1 dark:border-slate-700">Serap</th><th class="border-b border-slate-200 px-2 py-1 dark:border-slate-700">±</th></template>
              </tr>
            </thead>
            <tbody>
              <tr v-for="b in tabel.baris" :key="b.kode" :class="mode === 'snp' ? 'bg-[var(--arkas-snp)]/40' : 'bg-[var(--arkas-komponen)]/40'">
                <td class="border-b border-slate-100 px-3 py-1.5 dark:border-slate-800"><span class="mr-1.5 inline-grid h-5 w-5 place-items-center rounded-full text-[10px] font-bold text-white" :style="{ background: b.warna }">{{ b.huruf }}</span>{{ b.nama }}</td>
                <template v-for="t in tabel.tahun" :key="t">
                  <td class="angka border-b border-l border-slate-100 px-2 py-1.5 text-right dark:border-slate-800">{{ b.tahun[t].r ? rupiah(b.tahun[t].r, { tanpaRp: true }) : '-' }}</td>
                  <td class="angka border-b border-slate-100 px-2 py-1.5 text-right dark:border-slate-800">{{ b.tahun[t].p ? rupiah(b.tahun[t].p, { tanpaRp: true }) : '-' }}</td>
                  <td class="angka border-b border-slate-100 px-2 py-1.5 text-right text-slate-500 dark:border-slate-800">{{ b.tahun[t].serap == null ? '—' : persen(b.tahun[t].serap, 0) }}</td>
                  <td :class="['angka border-b border-slate-100 px-2 py-1.5 text-right font-semibold dark:border-slate-800', kelasNaik(b.tahun[t].dP)]">{{ tandaPersen(b.tahun[t].dP) }}</td>
                </template>
              </tr>
            </tbody>
            <tfoot>
              <tr class="bg-amber-50 font-bold dark:bg-amber-950/30">
                <td class="px-3 py-2">JUMLAH</td>
                <template v-for="t in tabel.tahun" :key="t">
                  <td class="angka border-l border-slate-200 px-2 py-2 text-right dark:border-slate-700">{{ rupiah(tabel.total[t].r, { tanpaRp: true }) }}</td>
                  <td class="angka px-2 py-2 text-right">{{ rupiah(tabel.total[t].p, { tanpaRp: true }) }}</td>
                  <td class="angka px-2 py-2 text-right">{{ tabel.total[t].serap == null ? '—' : persen(tabel.total[t].serap, 0) }}</td>
                  <td :class="['angka px-2 py-2 text-right', kelasNaik(tabel.total[t].dP)]">{{ tandaPersen(tabel.total[t].dP) }}</td>
                </template>
              </tr>
            </tfoot>
          </table>
        </div>
      </section>

      <!-- Sumber data tiap tahun -->
      <section class="kartu p-4 sm:p-5">
        <div class="mb-3 flex items-center gap-3">
          <span class="grid h-10 w-10 place-items-center rounded-xl ikon-chip-peringatan"><Ikon nama="DatabaseZap" :ukuran="19" /></span>
          <div><h2 class="judul-bagian">Sumber data tiap tahun</h2><p class="text-xs text-slate-500">Rencana: RKAS ARKAS (Excel/PDF) diimpor di RKAS → Versi & Impor. Realisasi tahun sebelum SIBOS: impor Excel BKU/realisasi ARKAS atau isi manual.</p></div>
        </div>
        <div class="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          <div v-for="d in data" :key="d.tahun" class="rounded-2xl border border-slate-200 p-3 dark:border-slate-700">
            <p class="flex items-center gap-2 font-bold"><span class="h-3 w-3 rounded-full" :style="{ background: warnaTahun(d.tahun) }" /> TA {{ d.tahun }}</p>
            <p :class="['mt-1.5 flex items-center gap-1.5 text-xs', d.ringkas.sumberRencana ? 'text-emerald-700 dark:text-emerald-300' : 'text-amber-600']"><Ikon :nama="d.ringkas.sumberRencana ? 'CircleCheck' : 'CircleAlert'" :ukuran="13" /> Rencana: {{ d.ringkas.sumberRencana || 'belum ada' }}</p>
            <p :class="['flex items-center gap-1.5 text-xs', d.ringkas.sumberRealisasi ? 'text-emerald-700 dark:text-emerald-300' : 'text-amber-600']"><Ikon :nama="d.ringkas.sumberRealisasi ? 'CircleCheck' : 'CircleAlert'" :ukuran="13" /> Realisasi: {{ d.ringkas.sumberRealisasi || 'belum ada' }}</p>
            <div v-if="bisaUbah" class="mt-2 flex flex-wrap gap-1.5">
              <button class="tombol-garis px-2 py-1 text-xs" @click="bukaRkas(d.tahun)"><Ikon nama="FileUp" :ukuran="13" class="text-[#E3A414]" /> {{ d.versi ? 'RKAS' : 'Impor RKAS' }}</button>
              <template v-if="d.ringkas.sumberRealisasi !== 'Belanja lunas SIBOS'">
                <button class="tombol-garis px-2 py-1 text-xs" @click="pilihExcel(d.tahun)"><Ikon nama="FileSpreadsheet" :ukuran="13" class="text-emerald-600" /> Impor realisasi</button>
                <button class="tombol-garis px-2 py-1 text-xs" @click="bukaManual(d)"><Ikon nama="Pencil" :ukuran="13" class="text-biru" /> Isi manual</button>
                <button v-if="keLarik(keObjek(d.riwayat?.realisasi_kegiatan)).length" class="tombol px-2 py-1 text-xs text-rose-600" @click="hapusImpor(d)"><Ikon nama="Trash2" :ukuran="13" /> Hapus impor</button>
              </template>
            </div>
          </div>
        </div>
        <input ref="masukanExcel" type="file" accept=".xlsx,.csv" class="sr-only" @change="bacaExcel" />
      </section>
    </template>

    <Laci v-if="pratinjauImpor" :judul="`Impor realisasi TA ${pratinjauImpor.tahun}`" :subjudul="pratinjauImpor.file" ikon="FileSpreadsheet" @tutup="pratinjauImpor = null">
      <div class="space-y-3 p-5 text-sm">
        <p>Terbaca <b>{{ pratinjauImpor.baris }}</b> baris belanja dari lembar <b>{{ pratinjauImpor.lembar }}</b> (kolom nilai “{{ pratinjauImpor.kolom }}”), <b>{{ Object.keys(pratinjauImpor.kegiatan).length }}</b> kode kegiatan, total <b class="angka">{{ rupiah(pratinjauImpor.total) }}</b>.</p>
        <div class="max-h-80 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-700">
          <div v-for="[k, n] in Object.entries(pratinjauImpor.kegiatan).sort()" :key="k" class="flex justify-between px-3 py-1.5"><span class="kode">{{ k }}</span><span class="angka">{{ rupiah(n) }}</span></div>
        </div>
        <p class="text-xs text-slate-500">Baris penerimaan, pajak, dan saldo dilewati. Hasil impor menggantikan impor sebelumnya untuk tahun ini.</p>
      </div>
      <template #kaki><button class="tombol-utama" @click="simpanImpor"><Ikon nama="Save" :ukuran="17" /> Simpan</button><button class="tombol-garis" @click="pratinjauImpor = null">Batal</button></template>
    </Laci>

    <Laci v-if="manual" :judul="`Isi manual TA ${manual.tahun}`" :subjudul="`Per ${KELOMPOK[manual.mode].judul}`" ikon="Pencil" @tutup="manual = null">
      <div class="space-y-3 p-5">
        <p class="text-xs text-slate-500">{{ manual.adaRkas ? 'Rencana diambil dari RKAS yang sudah diimpor; isi realisasinya saja.' : 'RKAS tahun ini belum diimpor — rencana boleh diisi manual.' }} Bila juga butuh tampilan {{ manual.mode === 'snp' ? 'Komponen' : 'SNP' }}, ganti mode lalu isi lagi.</p>
        <div class="divide-y divide-slate-100 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-700">
          <div v-for="b in manual.baris" :key="b.kode" class="grid grid-cols-[minmax(0,1fr)_8rem_8rem] items-center gap-2 p-2 text-sm">
            <span class="flex min-w-0 items-center gap-2"><span class="grid h-5 w-5 shrink-0 place-items-center rounded-full text-[10px] font-bold text-white" :style="{ background: b.warna }">{{ b.huruf }}</span><span class="truncate">{{ b.nama }}</span></span>
            <InputAngka v-model="b.r" class="masukan angka py-1.5 text-right" :disabled="manual.adaRkas" :aria-label="`Rencana ${b.nama}`" />
            <InputAngka v-model="b.p" class="masukan angka py-1.5 text-right" :aria-label="`Realisasi ${b.nama}`" />
          </div>
          <div class="grid grid-cols-[minmax(0,1fr)_8rem_8rem] gap-2 bg-slate-50 p-2 text-sm font-bold dark:bg-slate-800/50"><span>Jumlah</span><span class="angka text-right">{{ rupiah(jmlManual('r')) }}</span><span class="angka text-right">{{ rupiah(jmlManual('p')) }}</span></div>
        </div>
      </div>
      <template #kaki><button class="tombol-utama" @click="simpanManual"><Ikon nama="Save" :ukuran="17" /> Simpan</button><button class="tombol-garis" @click="manual = null">Batal</button></template>
    </Laci>
  </div>
</template>
