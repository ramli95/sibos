<script setup>
// Rekonsiliasi dokumen: Rekening Koran (acuan) → BKU ARKAS → BKU SIMAKDA, ditambah realisasi vs RKAS dan catatan manual bendahara.
// Unggah PDF (boleh sekaligus, jenis dikenali otomatis), hasil baca tersimpan; temuan disusun sebagai daftar perbaikan.
import { ref, computed, onMounted, watch } from 'vue'
import { useKas } from '@/stores/kas'
import { useRkas } from '@/stores/rkas'
import { useNotifikasi } from '@/stores/notifikasi'
import { muatDokRekon, simpanDokRekon, hapusDokRekon, muatTandaRekon, simpanTandaRekon } from '@/services/rekonDokumen'
import { JENIS_DOK, bacaDokumen, ringkasDok, gabungDok, koranDariBukuKas } from '@/utils/rekon/muat'
import { rekonsiliasi, barisPasangan, namaBulan, tglPendek } from '@/utils/rekon/cocok'
import { rupiah, rupiahRingkas } from '@/utils/format'
import { konfirmasi } from '@/utils/konfirmasi'
import Ikon from '@/components/Ikon.vue'

const kas = useKas()
const rkasStore = useRkas()
const notif = useNotifikasi()

/* ---------------- Dokumen ---------------- */
const berkas = ref([]) // [{ id, jenis_dok, nama, diunggah, hasil }]
const memuat = ref(true)
const sibuk = ref('') // jenis yang sedang dibaca
const kemajuan = ref('')
const pakaiBukuKas = ref(true)
const pakaiRkasSibos = ref(true)
const selesai = ref(new Set())

async function muat() {
  memuat.value = true
  try {
    const [d, t] = await Promise.all([muatDokRekon(kas.tahun), muatTandaRekon(kas.tahun).catch(() => [])])
    berkas.value = d
    selesai.value = new Set(t)
  } catch (e) { notif.kabari('Gagal memuat dokumen rekonsiliasi: ' + e.message, 'galat') } finally { memuat.value = false }
}
onMounted(muat)
watch(() => kas.tahun, muat)

const berkasJenis = (j) => berkas.value.filter((b) => b.jenis_dok === j)
const koranBukuKas = computed(() => koranDariBukuKas(kas.koran))
const rkasSibos = computed(() => (rkasStore.uraian?.length ? { uraian: rkasStore.uraian, total: rkasStore.uraian.reduce((s, u) => s + (Number(u.jumlah) || 0), 0) } : null))
const dok = computed(() => {
  const g = (j) => gabungDok(j, berkasJenis(j).map((b) => b.hasil))
  return {
    koran: g('koran') || (pakaiBukuKas.value ? koranBukuKas.value : null),
    arkas: g('arkas'), simakda: g('simakda'), jurnal: g('jurnal'), bmd: g('bmd'),
    rkas: g('rkas') || (pakaiRkasSibos.value ? rkasSibos.value : null),
  }
})

const masukan = ref(null)
const masukanJenis = ref(null)
const jenisUnggah = ref(null)
function pilihBerkas(jenis = null) { jenisUnggah.value = jenis; (jenis ? masukanJenis : masukan).value?.click() }

async function unggah(e) {
  const files = [...(e.target.files || [])]
  e.target.value = ''
  for (const f of files) {
    sibuk.value = jenisUnggah.value || 'semua'
    kemajuan.value = `Membaca ${f.name}…`
    try {
      const r = await bacaDokumen(f, { jenis: jenisUnggah.value, kemajuan: (i, n) => { kemajuan.value = `Membaca ${f.name} (halaman ${i}/${n})…` } })
      if (jenisUnggah.value && r.tebakan && r.tebakan !== jenisUnggah.value) {
        const ok = await konfirmasi(`${f.name} terlihat seperti ${JENIS_DOK[r.tebakan].judul}, bukan ${JENIS_DOK[jenisUnggah.value].judul}. Tetap simpan sebagai ${JENIS_DOK[jenisUnggah.value].judul}?`, { judul: 'Jenis dokumen berbeda', ya: 'Tetap simpan', nada: 'peringatan' })
        if (!ok) continue
      }
      const d = await simpanDokRekon(kas.tahun, r.jenis, f.name, r.hasil)
      berkas.value = [...berkas.value.filter((b) => b.id !== d.id), d]
      const rg = ringkasDok(r.jenis, r.hasil)
      notif.kabari(`${JENIS_DOK[r.jenis].judul}: ${rg.baris} baris terbaca${rg.peringatan ? `, ${rg.peringatan} catatan pembacaan` : ''}.`)
    } catch (err) { notif.kabari(`${f.name}: ${err.message}`, 'galat') }
  }
  sibuk.value = ''; kemajuan.value = ''
}
async function hapus(b) {
  if (!(await konfirmasi(`Hapus hasil baca ${b.nama} dari rekonsiliasi?`, { judul: 'Hapus dokumen?', ya: 'Hapus', nada: 'bahaya' }))) return
  try { await hapusDokRekon(b.id, b.nama); berkas.value = berkas.value.filter((x) => x.id !== b.id) } catch (e) { notif.kabari(e.message, 'galat') }
}

/* ---------------- Hasil ---------------- */
const pilihBulan = ref([])
const hasil = computed(() => {
  const d = dok.value
  if (!d.koran && !d.arkas && !d.simakda && !d.jurnal) return null
  try { return rekonsiliasi(d, pilihBulan.value) } catch (e) { console.error(e); return null }
})
const semuaBulan = computed(() => hasil.value ? [...new Set(Object.values(hasil.value.cakup).flat())].sort() : [])
function alihBulan(b) { const s = new Set(pilihBulan.value); if (s.has(b)) s.delete(b); else s.add(b); pilihBulan.value = [...s].sort() }

const TINGKAT = { penting: { label: 'Penting', kelas: 'bg-rose-100 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300', ikon: 'CircleAlert', garis: 'border-l-rose-500' }, periksa: { label: 'Periksa', kelas: 'bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300', ikon: 'TriangleAlert', garis: 'border-l-amber-500' }, info: { label: 'Info', kelas: 'bg-sky-100 text-sky-700 dark:bg-sky-950/50 dark:text-sky-300', ikon: 'Info', garis: 'border-l-sky-400' } }
const PASANGAN = {
  'koran-arkas': { label: 'Koran ↔ ARKAS', ikon: 'ArrowRightLeft', kelas: 'text-amber-700 dark:text-amber-300' },
  'arkas-simakda': { label: 'ARKAS ↔ SIMAKDA', ikon: 'ArrowRightLeft', kelas: 'text-emerald-700 dark:text-emerald-300' },
  'arkas-rkas': { label: 'ARKAS ↔ RKAS', ikon: 'ClipboardList', kelas: 'text-violet-700 dark:text-violet-300' },
  'koran-jurnal': { label: 'Koran ↔ Catatan', ikon: 'NotebookPen', kelas: 'text-rose-700 dark:text-rose-300' },
  arkas: { label: 'Dokumen ARKAS', ikon: 'BookOpenText', kelas: 'text-amber-700 dark:text-amber-300' },
  simakda: { label: 'Dokumen SIMAKDA', ikon: 'Building2', kelas: 'text-emerald-700 dark:text-emerald-300' },
  jurnal: { label: 'Catatan manual', ikon: 'NotebookPen', kelas: 'text-rose-700 dark:text-rose-300' },
  koran: { label: 'Rekening koran', ikon: 'Landmark', kelas: 'text-sky-700 dark:text-sky-300' },
  bmd: { label: 'Rekap BMD', ikon: 'Package', kelas: 'text-teal-700 dark:text-teal-300' },
}

/* Temuan */
const filterTingkat = ref('')
const filterPasangan = ref('')
const sembunyikanSelesai = ref(false)
const cari = ref('')
const batas = ref(60)
const buka = ref(new Set())
const temuan = computed(() => {
  const q = cari.value.trim().toLowerCase()
  return (hasil.value?.temuan || []).filter((t) => (!filterTingkat.value || t.tingkat === filterTingkat.value) && (!filterPasangan.value || t.pasangan === filterPasangan.value)
    && (!sembunyikanSelesai.value || !selesai.value.has(t.kunci)) && (!q || `${t.pesan} ${t.saran || ''}`.toLowerCase().includes(q)))
})
const hitung = computed(() => {
  const t = hasil.value?.temuan || []
  const per = (k) => t.filter((x) => x.tingkat === k && !selesai.value.has(x.kunci)).length
  return { penting: per('penting'), periksa: per('periksa'), info: per('info'), selesai: t.filter((x) => selesai.value.has(x.kunci)).length, total: t.length }
})
const pasanganAda = computed(() => [...new Set((hasil.value?.temuan || []).map((t) => t.pasangan))])
watch([filterTingkat, filterPasangan, cari, pilihBulan], () => { batas.value = 60 })
let tundaSimpan = null
function alihSelesai(t) {
  const s = new Set(selesai.value)
  if (s.has(t.kunci)) s.delete(t.kunci); else s.add(t.kunci)
  selesai.value = s
  clearTimeout(tundaSimpan)
  tundaSimpan = setTimeout(() => simpanTandaRekon(kas.tahun, s).catch((e) => notif.kabari(e.message, 'galat')), 800)
}
function alihBuka(k) { const s = new Set(buka.value); if (s.has(k)) s.delete(k); else s.add(k); buka.value = s }

/* Tab hasil */
const tab = ref('temuan')
const TAB = computed(() => [
  { kunci: 'temuan', judul: 'Daftar perbaikan', ikon: 'Wrench', n: hitung.value.penting + hitung.value.periksa },
  { kunci: 'saldo', judul: 'Saldo per bulan', ikon: 'Scale' },
  { kunci: 'koranArkas', judul: 'Koran ↔ ARKAS', ikon: 'Landmark', ada: !!hasil.value?.pasang.koranArkas },
  { kunci: 'arkasSimakda', judul: 'ARKAS ↔ SIMAKDA', ikon: 'Building2', ada: !!hasil.value?.pasang.arkasSimakda },
  { kunci: 'rkas', judul: 'ARKAS ↔ RKAS', ikon: 'ClipboardList', ada: !!hasil.value?.rkas },
  { kunci: 'bmd', judul: 'Barang Milik Daerah', ikon: 'Package', ada: !!hasil.value?.bmd },
  { kunci: 'koranJurnal', judul: 'Koran ↔ Catatan', ikon: 'NotebookPen', ada: !!hasil.value?.pasang.koranJurnal },
].filter((t) => t.ada !== false))

const STATUS = {
  cocok: { label: 'Cocok', kelas: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300', ikon: 'CircleCheck' },
  beda_tanggal: { label: 'Beda tanggal', kelas: 'bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300', ikon: 'CalendarDays' },
  gabungan: { label: 'Gabungan', kelas: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300', ikon: 'Link2' },
  beda_nominal: { label: 'Beda nilai', kelas: 'bg-rose-100 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300', ikon: 'Scale' },
  hanya_a: { label: 'Hanya kiri', kelas: 'bg-rose-100 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300', ikon: 'CircleX' },
  hanya_b: { label: 'Hanya kanan', kelas: 'bg-rose-100 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300', ikon: 'CircleX' },
}
const JUDUL_PASANG = { koranArkas: ['Rekening koran', 'BKU ARKAS'], arkasSimakda: ['BKU ARKAS', 'BKU SIMAKDA'], koranJurnal: ['Rekening koran', 'Catatan manual'] }
const filterStatus = ref('')
const cariBaris = ref('')
const batasBaris = ref(150)
watch([tab, filterStatus, cariBaris], () => { batasBaris.value = 150 })
const barisTab = computed(() => {
  const h = hasil.value?.pasang?.[tab.value]
  if (!h) return []
  const q = cariBaris.value.trim().toLowerCase()
  return barisPasangan(h).filter((r) => (!filterStatus.value || (filterStatus.value === 'masalah' ? r.status !== 'cocok' : r.status === filterStatus.value)) && (!q || `${r.teksA} ${r.teksB} ${r.nilaiA ?? ''} ${r.nilaiB ?? ''}`.toLowerCase().includes(q)))
})
const ringkasTab = computed(() => {
  const h = hasil.value?.pasang?.[tab.value]
  if (!h) return null
  const r = barisPasangan(h)
  const n = (s) => r.filter((x) => x.status === s).length
  return { total: r.length, cocok: n('cocok'), tanggal: n('beda_tanggal'), gabungan: n('gabungan'), nominal: n('beda_nominal'), hanyaA: n('hanya_a'), hanyaB: n('hanya_b'), persen: r.length ? Math.round((n('cocok') + n('gabungan')) / r.length * 100) : 0 }
})

/* Saldo */
const kolomSaldo = computed(() => [['koran', 'Rekening koran', 'Landmark'], ['arkas', 'BKU ARKAS', 'BookOpenText'], ['simakda_bank', 'SIMAKDA (tanpa pajak)', 'Building2'], ['jurnal', 'Catatan manual', 'NotebookPen']].filter(([k]) => hasil.value?.saldo.some((s) => s[k] != null)))
const acuanSaldo = (s) => s.koran ?? s.arkas

/* Ekspor */
async function unduhExcel() {
  try {
    const { eksporExcel } = await import('@/utils/excel')
    await eksporExcel({
      judul: `Temuan Rekonsiliasi ${kas.tahun}`, namaBerkas: `Temuan Rekonsiliasi ${kas.tahun}.xlsx`,
      kolom: [{ kunci: 'tingkat', judul: 'Tingkat', lebar: 10 }, { kunci: 'pasangan', judul: 'Bagian', lebar: 18 }, { kunci: 'tanggal', judul: 'Tanggal', lebar: 12 }, { kunci: 'nilai', judul: 'Nilai', lebar: 15, jenis: 'uang' }, { kunci: 'pesan', judul: 'Temuan', lebar: 70 }, { kunci: 'saran', judul: 'Perbaikan', lebar: 55 }, { kunci: 'status', judul: 'Status', lebar: 12 }],
      baris: (hasil.value?.temuan || []).map((t) => ({ tingkat: TINGKAT[t.tingkat].label, pasangan: PASANGAN[t.pasangan]?.label || t.pasangan, tanggal: t.tanggal ? tglPendek(t.tanggal) : '', nilai: t.nilai || 0, pesan: t.pesan, saran: t.saran || '', status: selesai.value.has(t.kunci) ? 'Selesai' : '' })),
    })
  } catch (e) { notif.kabari(e.message, 'galat') }
}
const WARNA = { sky: 'from-sky-500 to-cyan-500', amber: 'from-amber-500 to-orange-500', emerald: 'from-emerald-500 to-teal-500', violet: 'from-violet-500 to-fuchsia-500', rose: 'from-rose-500 to-pink-500', teal: 'from-teal-500 to-emerald-600' }
</script>

<template>
  <div class="space-y-4">
    <!-- Alur -->
    <section class="kartu overflow-hidden">
      <div class="flex flex-wrap items-center gap-3 bg-gradient-to-r from-indigo-600 via-violet-600 to-fuchsia-600 p-4 text-white">
        <span class="grid h-11 w-11 place-items-center rounded-2xl bg-white/20"><Ikon nama="ScanSearch" :ukuran="22" /></span>
        <div class="min-w-0 flex-1">
          <h2 class="text-base font-extrabold">Rekonsiliasi Dokumen</h2>
          <p class="text-xs text-white/85">Mencocokkan transaksi per tanggal &amp; nilai, lalu menyusun daftar yang perlu diperbaiki.</p>
        </div>
        <button class="tombol bg-white text-indigo-700 hover:bg-indigo-50" :disabled="!!sibuk" @click="pilihBerkas(null)"><Ikon :nama="sibuk ? 'RefreshCw' : 'Upload'" :ukuran="17" :class="sibuk && 'animate-spin'" /> Unggah dokumen</button>
        <input ref="masukan" type="file" accept=".pdf,.xlsx,.xls,.csv" multiple class="hidden" @change="unggah" />
        <input ref="masukanJenis" type="file" accept=".pdf,.xlsx,.xls,.csv" multiple class="hidden" @change="unggah" />
      </div>
      <div class="flex flex-wrap items-center gap-1.5 p-3 text-xs font-semibold">
        <span class="lencana bg-sky-100 text-sky-800 dark:bg-sky-950/50 dark:text-sky-200"><Ikon nama="Landmark" :ukuran="12" /> Rekening Koran</span>
        <Ikon nama="ArrowRight" :ukuran="14" class="text-slate-400" />
        <span class="lencana bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-200"><Ikon nama="BookOpenText" :ukuran="12" /> BKU ARKAS (tiap bulan)</span>
        <Ikon nama="ArrowRight" :ukuran="14" class="text-slate-400" />
        <span class="lencana bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200"><Ikon nama="Building2" :ukuran="12" /> BKU SIMAKDA</span>
        <span class="ml-auto font-normal text-slate-500">+ realisasi dibanding <b>RKAS</b> &amp; <b>catatan manual</b></span>
      </div>
      <p v-if="kemajuan" class="flex items-center gap-2 border-t border-slate-100 px-3 py-2 text-xs text-indigo-700 dark:border-slate-800 dark:text-indigo-300"><Ikon nama="RefreshCw" :ukuran="13" class="animate-spin" /> {{ kemajuan }}</p>
    </section>

    <!-- Kartu dokumen -->
    <section class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      <div v-for="(j, kunci) in JENIS_DOK" :key="kunci" class="kartu flex flex-col overflow-hidden">
        <div :class="['flex items-center gap-2.5 bg-gradient-to-r p-3 text-white', WARNA[j.warna]]">
          <span class="grid h-9 w-9 place-items-center rounded-xl bg-white/20"><Ikon :nama="j.ikon" :ukuran="18" /></span>
          <div class="min-w-0 flex-1"><p class="truncate text-sm font-bold">{{ j.judul }}</p><p class="truncate text-[11px] text-white/85">{{ j.ket }}</p></div>
        </div>
        <div class="flex flex-1 flex-col gap-2 p-3 text-xs">
          <template v-if="memuat"><p class="text-slate-400">Memuat…</p></template>
          <template v-else>
            <div v-for="b in berkasJenis(kunci)" :key="b.id" class="rounded-lg bg-slate-50 p-2 dark:bg-slate-800/60">
              <div class="flex items-start gap-1.5">
                <Ikon nama="FileCheck2" :ukuran="14" class="mt-0.5 shrink-0 text-emerald-600" />
                <p class="min-w-0 flex-1 break-words font-semibold leading-snug">{{ b.nama }}</p>
                <button type="button" class="grid h-6 w-6 shrink-0 place-items-center rounded text-slate-400 hover:bg-rose-50 hover:text-rose-600" :aria-label="`Hapus ${b.nama}`" @click="hapus(b)"><Ikon nama="Trash2" :ukuran="13" /></button>
              </div>
              <template v-for="rg in [ringkasDok(kunci, b.hasil)]" :key="rg.baris">
                <p class="mt-1 text-slate-500"><template v-if="rg.dari">{{ tglPendek(rg.dari) }} – {{ tglPendek(rg.sampai) }} · </template>{{ rg.baris }} baris<template v-if="kunci !== 'rkas'"> · saldo <b class="angka text-slate-700 dark:text-slate-200">{{ rupiahRingkas(rg.saldo) }}</b></template><template v-else> · <b class="angka">{{ rupiahRingkas(rg.saldo) }}</b></template></p>
                <p v-if="rg.draft" class="mt-0.5 font-semibold text-amber-700 dark:text-amber-300">Bertanda "Draft"</p>
                <p v-if="rg.peringatan" class="mt-0.5 text-amber-700 dark:text-amber-300">{{ rg.peringatan }} catatan pembacaan</p>
              </template>
            </div>
            <template v-if="!berkasJenis(kunci).length">
              <label v-if="kunci === 'koran' && koranBukuKas" class="flex items-start gap-2 rounded-lg bg-sky-50 p-2 text-sky-900 dark:bg-sky-950/30 dark:text-sky-200"><input v-model="pakaiBukuKas" type="checkbox" class="mt-0.5 h-4 w-4 accent-sky-600" /><span>Pakai rekening koran di Buku Kas ({{ koranBukuKas.dari_buku_kas.length }} bulan, {{ koranBukuKas.mutasi.length }} mutasi)</span></label>
              <label v-else-if="kunci === 'rkas' && rkasSibos" class="flex items-start gap-2 rounded-lg bg-violet-50 p-2 text-violet-900 dark:bg-violet-950/30 dark:text-violet-200"><input v-model="pakaiRkasSibos" type="checkbox" class="mt-0.5 h-4 w-4 accent-violet-600" /><span>Pakai RKAS di SIBOS ({{ rkasStore.versiBerlaku?.nama || 'versi aktif' }}, {{ rkasSibos.uraian.length }} uraian)</span></label>
              <p v-else class="text-slate-400">Belum diunggah.</p>
            </template>
            <button type="button" class="tombol-garis mt-auto justify-center py-1.5 text-xs" :disabled="!!sibuk" @click="pilihBerkas(kunci)"><Ikon nama="FileUp" :ukuran="14" /> {{ berkasJenis(kunci).length ? 'Tambah berkas' : 'Unggah PDF' }}</button>
          </template>
        </div>
      </div>
    </section>
    <p class="-mt-1 text-[11px] text-slate-500">BKU bulanan boleh diunggah satu per satu (mis. Januari–Juni); berkas sejenis digabung otomatis dan baris kembar dibuang. Hasil baca tersimpan sehingga tidak perlu diunggah ulang.</p>

    <div v-if="!memuat && !hasil" class="kartu flex flex-col items-center gap-2 p-8 text-center text-sm text-slate-500">
      <Ikon nama="ScanSearch" :ukuran="36" class="text-indigo-400" />
      Unggah minimal rekening koran dan BKU ARKAS untuk mulai mencocokkan.
    </div>

    <template v-if="hasil">
      <!-- Periode -->
      <section class="kartu flex flex-wrap items-center gap-1.5 p-3">
        <span class="mr-1 flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300"><Ikon nama="CalendarRange" :ukuran="15" class="text-indigo-600" /> Bulan</span>
        <button type="button" :class="['rounded-lg px-2.5 py-1 text-xs font-semibold', !pilihBulan.length ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300']" @click="pilihBulan = []">Semua</button>
        <button v-for="b in semuaBulan" :key="b" type="button" :class="['rounded-lg px-2.5 py-1 text-xs font-semibold', pilihBulan.includes(b) ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300']" @click="alihBulan(b)">{{ namaBulan(b).replace(/ \d{4}$/, '').slice(0, 3) }}</button>
      </section>

      <!-- Angka ringkas -->
      <section class="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <button v-for="k in ['penting', 'periksa', 'info']" :key="k" type="button" :class="['kartu flex items-center gap-3 p-3 text-left transition', filterTingkat === k && 'ring-2 ring-indigo-400']" @click="tab = 'temuan'; filterTingkat = filterTingkat === k ? '' : k">
          <span :class="['grid h-10 w-10 place-items-center rounded-xl', TINGKAT[k].kelas]"><Ikon :nama="TINGKAT[k].ikon" :ukuran="19" /></span>
          <span><b class="angka block text-xl">{{ hitung[k] }}</b><span class="text-xs text-slate-500">{{ TINGKAT[k].label }}</span></span>
        </button>
        <div class="kartu flex items-center gap-3 p-3">
          <span class="grid h-10 w-10 place-items-center rounded-xl ikon-chip-sukses"><Ikon nama="CheckCheck" :ukuran="19" /></span>
          <span><b class="angka block text-xl">{{ hitung.selesai }}<span class="text-sm font-normal text-slate-400">/{{ hitung.total }}</span></b><span class="text-xs text-slate-500">Sudah diperbaiki</span></span>
        </div>
      </section>

      <!-- Tab -->
      <div class="flex gap-1.5 overflow-x-auto pb-1 tanpa-penggulir">
        <button v-for="t in TAB" :key="t.kunci" type="button" :class="['flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-semibold transition', tab === t.kunci ? 'bg-indigo-600 text-white shadow' : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-700']" @click="tab = t.kunci">
          <Ikon :nama="t.ikon" :ukuran="15" /> {{ t.judul }}<span v-if="t.n" :class="['rounded-full px-1.5 text-[11px]', tab === t.kunci ? 'bg-white/25' : 'bg-rose-100 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300']">{{ t.n }}</span>
        </button>
      </div>

      <!-- Daftar perbaikan -->
      <section v-if="tab === 'temuan'" class="space-y-3">
        <div class="kartu flex flex-wrap items-center gap-2 p-3">
          <div class="relative min-w-[12rem] flex-1"><Ikon nama="Search" :ukuran="15" class="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input v-model="cari" class="masukan py-1.5 pl-9 text-sm" placeholder="Cari temuan (BNU, nama, nilai)…" aria-label="Cari temuan" /></div>
          <select v-model="filterPasangan" class="masukan w-auto py-1.5 text-sm" aria-label="Bagian">
            <option value="">Semua bagian</option>
            <option v-for="p in pasanganAda" :key="p" :value="p">{{ PASANGAN[p]?.label || p }}</option>
          </select>
          <label class="flex items-center gap-1.5 text-xs"><input v-model="sembunyikanSelesai" type="checkbox" class="h-4 w-4 accent-indigo-600" /> Sembunyikan yang selesai</label>
          <button type="button" class="tombol-garis py-1.5 text-xs" @click="unduhExcel"><Ikon nama="FileSpreadsheet" :ukuran="14" /> Excel</button>
        </div>
        <p v-if="!temuan.length" class="kartu flex items-center gap-2 p-5 text-sm text-emerald-700 dark:text-emerald-300"><Ikon nama="CircleCheck" :ukuran="18" /> Tidak ada temuan untuk pilihan ini.</p>
        <article v-for="t in temuan.slice(0, batas)" :key="t.kunci" :class="['kartu border-l-4 p-3', TINGKAT[t.tingkat].garis, selesai.has(t.kunci) && 'opacity-60']">
          <div class="flex items-start gap-2.5">
            <button type="button" class="mt-0.5 shrink-0 text-slate-400 hover:text-emerald-600" :aria-label="selesai.has(t.kunci) ? 'Tandai belum diperbaiki' : 'Tandai sudah diperbaiki'" :title="selesai.has(t.kunci) ? 'Sudah diperbaiki' : 'Tandai sudah diperbaiki'" @click="alihSelesai(t)">
              <Ikon :nama="selesai.has(t.kunci) ? 'SquareCheckBig' : 'Square'" :ukuran="19" :class="selesai.has(t.kunci) && 'text-emerald-600'" /></button>
            <div class="min-w-0 flex-1 space-y-1">
              <div class="flex flex-wrap items-center gap-1.5 text-[11px]">
                <span :class="['lencana', TINGKAT[t.tingkat].kelas]"><Ikon :nama="TINGKAT[t.tingkat].ikon" :ukuran="11" /> {{ TINGKAT[t.tingkat].label }}</span>
                <span :class="['flex items-center gap-1 font-semibold', PASANGAN[t.pasangan]?.kelas]"><Ikon :nama="PASANGAN[t.pasangan]?.ikon || 'Info'" :ukuran="12" /> {{ PASANGAN[t.pasangan]?.label || t.pasangan }}</span>
                <span v-if="t.tanggal" class="text-slate-500">{{ tglPendek(t.tanggal) }}</span>
                <b v-if="t.nilai" class="angka ml-auto text-slate-700 dark:text-slate-200">{{ rupiah(Math.abs(t.nilai)) }}</b>
              </div>
              <p :class="['text-sm', selesai.has(t.kunci) && 'line-through']">{{ t.pesan }}</p>
              <p v-if="t.saran" class="flex gap-1.5 text-xs text-indigo-800 dark:text-indigo-200"><Ikon nama="Wrench" :ukuran="13" class="mt-0.5 shrink-0" /> {{ t.saran }}</p>
              <template v-if="t.rincian?.length && t.rincian[0].teks">
                <button type="button" class="flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-indigo-600" @click="alihBuka(t.kunci)"><Ikon :nama="buka.has(t.kunci) ? 'ChevronUp' : 'ChevronDown'" :ukuran="13" /> {{ buka.has(t.kunci) ? 'Tutup' : `Lihat ${t.rincian.length} rincian` }}</button>
                <ul v-if="buka.has(t.kunci)" class="max-h-64 space-y-0.5 overflow-y-auto rounded-lg bg-slate-50 p-2 text-xs dark:bg-slate-800/60">
                  <li v-for="(r, i) in t.rincian" :key="i" class="flex gap-2"><span class="w-6 shrink-0 text-right text-slate-400">{{ i + 1 }}.</span><span class="min-w-0 flex-1">{{ r.teks }}</span></li>
                </ul>
              </template>
            </div>
          </div>
        </article>
        <button v-if="temuan.length > batas" type="button" class="tombol-garis w-full justify-center" @click="batas += 60"><Ikon nama="ChevronDown" :ukuran="16" /> Tampilkan lagi ({{ temuan.length - batas }} tersisa)</button>
      </section>

      <!-- Saldo per bulan -->
      <section v-else-if="tab === 'saldo'" class="kartu overflow-x-auto p-0">
        <table class="w-full min-w-[40rem] text-sm">
          <thead class="bg-slate-50 text-xs text-slate-500 dark:bg-slate-800/60"><tr>
            <th class="p-2.5 text-left">Akhir bulan</th>
            <th v-for="[k, l, ik] in kolomSaldo" :key="k" class="p-2.5 text-right"><span class="inline-flex items-center gap-1"><Ikon :nama="ik" :ukuran="13" /> {{ l }}</span></th>
          </tr></thead>
          <tbody>
            <tr v-for="s in hasil.saldo" :key="s.bulan" class="border-t border-slate-100 dark:border-slate-800">
              <td class="p-2.5 font-semibold">{{ namaBulan(s.bulan) }}</td>
              <td v-for="[k] in kolomSaldo" :key="k" class="p-2.5 text-right">
                <template v-if="s[k] != null">
                  <span class="angka">{{ rupiah(s[k]) }}</span>
                  <span v-if="k !== 'koran' && acuanSaldo(s) != null && s[k] !== acuanSaldo(s)" class="block text-[11px] font-semibold text-rose-600">selisih {{ rupiah(s[k] - acuanSaldo(s)) }}</span>
                  <span v-else-if="k !== 'koran' && acuanSaldo(s) != null" class="block text-[11px] font-semibold text-emerald-600">✓ sama</span>
                  <span v-if="k === 'simakda_bank' && s.pajak_simakda" class="block text-[11px] text-slate-400">+ saldo pajak {{ rupiah(s.pajak_simakda) }}</span>
                </template>
                <span v-else class="text-slate-300 dark:text-slate-600">—</span>
              </td>
            </tr>
          </tbody>
        </table>
        <p class="border-t border-slate-100 p-3 text-xs text-slate-500 dark:border-slate-800">Saldo SIMAKDA dikurangi pajak yang sudah dipungut tetapi belum disetor (SIMAKDA mencatatnya sebagai kas), agar sebanding dengan saldo bank.</p>
      </section>

      <!-- RKAS -->
      <section v-else-if="tab === 'rkas'" class="kartu overflow-x-auto p-0">
        <div class="flex flex-wrap items-center gap-2 p-3 text-sm"><Ikon nama="ClipboardList" :ukuran="17" class="text-violet-600" /> Realisasi BKU ARKAS dibanding anggaran RKAS <b>tahap {{ hasil.rkas.tahap }}</b> per kegiatan &amp; kode rekening.</div>
        <table class="w-full min-w-[44rem] text-sm">
          <thead class="bg-slate-50 text-xs text-slate-500 dark:bg-slate-800/60"><tr><th class="p-2.5 text-left">Kegiatan / rekening</th><th class="p-2.5 text-right">Anggaran</th><th class="p-2.5 text-right">Realisasi</th><th class="p-2.5 text-right">Sisa</th><th class="w-32 p-2.5"></th></tr></thead>
          <tbody>
            <tr v-for="r in hasil.rkas.baris" :key="r.kegiatan + r.rekening" :class="['border-t border-slate-100 dark:border-slate-800', r.status !== 'aman' && 'bg-rose-50/60 dark:bg-rose-950/20']">
              <td class="p-2.5"><span class="kode text-xs text-slate-500">{{ r.kegiatan }} · {{ r.rekening }}</span><span class="block">{{ r.uraian_rkas || r.uraian }}</span>
                <span v-if="r.status === 'tidak_ada'" class="lencana mt-0.5 bg-rose-100 text-rose-700">Tidak ada di RKAS</span><span v-else-if="r.status === 'lebih'" class="lencana mt-0.5 bg-rose-100 text-rose-700">Melebihi anggaran</span></td>
              <td class="angka p-2.5 text-right">{{ rupiah(r.batas) }}</td><td class="angka p-2.5 text-right">{{ rupiah(r.nilai) }}</td>
              <td :class="['angka p-2.5 text-right', r.sisa < 0 && 'font-bold text-rose-600']">{{ rupiah(r.sisa) }}</td>
              <td class="p-2.5"><div class="h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"><div :class="['h-full rounded-full', r.status === 'aman' ? 'bg-violet-500' : 'bg-rose-500']" :style="{ width: Math.min(100, r.batas ? r.nilai / r.batas * 100 : 100) + '%' }" /></div></td>
            </tr>
          </tbody>
        </table>
      </section>

      <!-- Barang milik daerah -->
      <section v-else-if="tab === 'bmd'" class="space-y-3">
        <div class="kartu overflow-x-auto p-0">
          <div class="flex flex-wrap items-center gap-2 p-3 text-sm"><Ikon nama="Package" :ukuran="17" class="text-teal-600" /> Rekap pembelian BMD {{ tglPendek(hasil.bmd.periode.dari) }} – {{ tglPendek(hasil.bmd.periode.sampai) }} dibanding belanja modal (kode 5.2.xx) di ARKAS dan akun modal di SIMAKDA.</div>
          <table class="w-full min-w-[36rem] text-sm">
            <thead class="bg-slate-50 text-xs text-slate-500 dark:bg-slate-800/60"><tr><th class="p-2.5 text-left">Jenis belanja modal</th><th class="p-2.5 text-right">Rekap BMD</th><th class="p-2.5 text-right">BKU ARKAS</th><th class="p-2.5 text-right">BKU SIMAKDA</th></tr></thead>
            <tbody>
              <tr v-for="k in hasil.bmd.kategori" :key="k.nama" class="border-t border-slate-100 dark:border-slate-800">
                <td class="p-2.5 font-semibold">{{ k.nama }}</td><td class="angka p-2.5 text-right">{{ rupiah(k.bmd) }}</td>
                <td v-for="x in [k.arkas, k.simakda]" :key="String(x)" class="angka p-2.5 text-right"><template v-if="x != null">{{ rupiah(x) }}<span :class="['block text-[11px] font-semibold', x === k.bmd ? 'text-emerald-600' : 'text-rose-600']">{{ x === k.bmd ? '✓ sama' : 'selisih ' + rupiah(x - k.bmd) }}</span></template><span v-else class="text-slate-300">—</span></td>
              </tr>
            </tbody>
          </table>
        </div>
        <div class="kartu overflow-x-auto p-0">
          <table class="w-full min-w-[44rem] text-sm">
            <thead class="bg-slate-50 text-xs text-slate-500 dark:bg-slate-800/60"><tr><th class="p-2.5 text-left">Barang (rekap BMD)</th><th class="p-2.5 text-right">Unit × harga</th><th class="p-2.5 text-right">Jumlah</th><th class="p-2.5 text-left">Di ARKAS</th></tr></thead>
            <tbody>
              <tr v-for="(b, i) in hasil.bmd.barang" :key="i" :class="['border-t border-slate-100 dark:border-slate-800', b.status !== 'cocok' && 'bg-rose-50/60 dark:bg-rose-950/20']">
                <td class="p-2.5"><span class="block">{{ b.nama }}</span><span class="text-[11px] text-slate-500">{{ b.kat }}</span></td>
                <td class="angka whitespace-nowrap p-2.5 text-right text-xs">{{ b.unit }} × {{ rupiah(b.harga) }}</td><td class="angka p-2.5 text-right">{{ rupiah(b.jumlah) }}</td>
                <td class="p-2.5 text-xs"><template v-if="b.arkas"><span :class="['lencana', b.status === 'cocok' ? STATUS.cocok.kelas : STATUS.beda_nominal.kelas]"><Ikon :nama="b.status === 'cocok' ? 'CircleCheck' : 'Scale'" :ukuran="11" /> {{ b.status === 'cocok' ? 'Cocok' : 'Beda akun' }}</span> {{ tglPendek(b.arkas.tanggal) }} {{ b.arkas.bukti }} · {{ b.arkas.uraian }}</template><span v-else :class="['lencana', STATUS.hanya_a.kelas]"><Ikon nama="CircleX" :ukuran="11" /> Tidak ditemukan</span></td>
              </tr>
              <tr v-for="(b, i) in hasil.bmd.sisaArkas" :key="'s' + i" class="border-t border-slate-100 bg-amber-50/60 dark:border-slate-800 dark:bg-amber-950/20">
                <td class="p-2.5" colspan="2"><span class="lencana bg-amber-100 text-amber-800">Belum di rekap BMD</span> {{ b.uraian }}</td><td class="angka p-2.5 text-right">{{ rupiah(b.keluar) }}</td><td class="p-2.5 text-xs">{{ tglPendek(b.tanggal) }} {{ b.bukti }} · {{ b.rekening }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <!-- Pasangan dokumen -->
      <section v-else class="space-y-3">
        <div v-if="ringkasTab" class="grid grid-cols-3 gap-2 sm:grid-cols-6">
          <div v-for="[k, l, n, w] in [['', 'Tercocokkan', ringkasTab.persen + '%', 'text-indigo-700 dark:text-indigo-300'], ['cocok', 'Cocok', ringkasTab.cocok, 'text-emerald-700 dark:text-emerald-300'], ['beda_tanggal', 'Beda tanggal', ringkasTab.tanggal, 'text-amber-700 dark:text-amber-300'], ['gabungan', 'Gabungan', ringkasTab.gabungan, 'text-indigo-700 dark:text-indigo-300'], ['beda_nominal', 'Beda nilai', ringkasTab.nominal, 'text-rose-700 dark:text-rose-300'], ['masalah', 'Tanpa pasangan', ringkasTab.hanyaA + ringkasTab.hanyaB, 'text-rose-700 dark:text-rose-300']]" :key="l"
               :class="['kartu cursor-pointer p-2.5 text-center', filterStatus === (k === 'masalah' ? 'tanpa' : k) && k && 'ring-2 ring-indigo-400']" @click="filterStatus = k === 'masalah' ? (filterStatus === 'tanpa' ? '' : 'tanpa') : (filterStatus === k ? '' : k)">
            <b :class="['angka block text-lg', w]">{{ n }}</b><span class="text-[11px] text-slate-500">{{ l }}</span>
          </div>
        </div>
        <div class="kartu flex flex-wrap items-center gap-2 p-3">
          <div class="relative min-w-[12rem] flex-1"><Ikon nama="Search" :ukuran="15" class="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input v-model="cariBaris" class="masukan py-1.5 pl-9 text-sm" placeholder="Cari uraian, nama, nilai…" aria-label="Cari transaksi" /></div>
          <select v-model="filterStatus" class="masukan w-auto py-1.5 text-sm" aria-label="Status">
            <option value="">Semua status</option><option value="masalah">Semua yang bermasalah</option>
            <option v-for="(s, k) in STATUS" :key="k" :value="k">{{ k === 'hanya_a' ? `Hanya di ${JUDUL_PASANG[tab][0]}` : k === 'hanya_b' ? `Hanya di ${JUDUL_PASANG[tab][1]}` : s.label }}</option>
          </select>
        </div>
        <div class="kartu overflow-x-auto p-0">
          <table class="w-full min-w-[52rem] text-sm">
            <thead class="bg-slate-50 text-xs text-slate-500 dark:bg-slate-800/60"><tr>
              <th class="w-28 p-2.5 text-left">Status</th>
              <th class="p-2.5 text-left" colspan="3">{{ JUDUL_PASANG[tab][0] }}</th>
              <th class="p-2.5 text-left" colspan="3">{{ JUDUL_PASANG[tab][1] }}</th>
            </tr></thead>
            <tbody>
              <tr v-for="(r, i) in barisTab.filter((x) => filterStatus !== 'tanpa' || x.status.startsWith('hanya')).slice(0, batasBaris)" :key="i" class="border-t border-slate-100 align-top dark:border-slate-800">
                <td class="p-2"><span :class="['lencana whitespace-nowrap', STATUS[r.status].kelas]"><Ikon :nama="STATUS[r.status].ikon" :ukuran="11" /> {{ r.status === 'hanya_a' ? `Hanya ${JUDUL_PASANG[tab][0].split(' ')[0].toLowerCase()}` : r.status === 'hanya_b' ? `Hanya ${JUDUL_PASANG[tab][1].replace('BKU ', '').split(' ')[0]}` : STATUS[r.status].label }}</span>
                  <span v-if="r.selisih && r.status !== 'hanya_a' && r.status !== 'hanya_b'" class="mt-0.5 block text-[11px] font-semibold text-rose-600">{{ rupiah(r.selisih) }}</span></td>
                <td :class="['whitespace-nowrap p-2 text-xs', r.status === 'beda_tanggal' && 'font-semibold text-amber-700 dark:text-amber-300']">{{ tglPendek(r.tglA) }}</td>
                <td class="max-w-xs p-2 text-xs">{{ r.teksA }}<span v-if="r.nA > 1" class="ml-1 text-slate-400">({{ r.nA }})</span></td>
                <td class="angka whitespace-nowrap p-2 text-right text-xs">{{ r.nilaiA != null ? rupiah(r.nilaiA) : '' }}</td>
                <td :class="['whitespace-nowrap border-l border-slate-100 p-2 text-xs dark:border-slate-800', r.status === 'beda_tanggal' && 'font-semibold text-amber-700 dark:text-amber-300']">{{ tglPendek(r.tglB) }}</td>
                <td class="max-w-xs p-2 text-xs">{{ r.teksB }}<span v-if="r.nB > 1" class="ml-1 text-slate-400">({{ r.nB }})</span></td>
                <td class="angka whitespace-nowrap p-2 text-right text-xs">{{ r.nilaiB != null ? rupiah(r.nilaiB) : '' }}</td>
              </tr>
            </tbody>
          </table>
          <button v-if="barisTab.length > batasBaris" type="button" class="tombol-garis m-3 justify-center" @click="batasBaris += 150"><Ikon nama="ChevronDown" :ukuran="16" /> Tampilkan lagi</button>
        </div>
      </section>
    </template>
  </div>
</template>
