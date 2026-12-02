<script setup>
// Lembar Kerja RKAS (Lembar Kertas Kerja Unit Kerja seperti ARKAS):
// Unit Kerja (per tahap/triwulan/bulan), Program & Kegiatan, Rincian per Rekening.
import { ref, computed, watch } from 'vue'
import { useRkas } from '@/stores/rkas'
import { useAuth } from '@/stores/auth'
import { useNotifikasi } from '@/stores/notifikasi'
import { simpanRencanaPendapatan, NAMA_REKENING } from '@/services/rkas'
import { rupiah, NAMA_BULAN } from '@/utils/format'
import { eksporExcel } from '@/utils/excel'
import { rincianRekening, rencanaPelaksanaan, programKegiatan, rincianPerRekening, RENCANA_AWAL } from '@/utils/lembarKerja'
import Ikon from '@/components/Ikon.vue'
import CetakLembarKerja from './CetakLembarKerja.vue'

const rkas = useRkas()
const auth = useAuth()
const notif = useNotifikasi()

const DOKUMEN = [
  { k: 'unit', j: 'Unit Kerja', ket: 'Rincian per rekening + rencana pelaksanaan', ikon: 'Building2', warna: 'sky' },
  { k: 'program', j: 'Program & Kegiatan', ket: 'Barang & jasa dan modal per kegiatan', ikon: 'FolderTree', warna: 'teal' },
  { k: 'rekening', j: 'Rincian per Rekening', ket: 'Uraian, volume, satuan, harga', ikon: 'ListTree', warna: 'violet' },
]
const WARNA = {
  sky: { lembut: 'border-sky-200 bg-sky-50/70 dark:border-sky-400/25 dark:bg-sky-400/[0.07]', pilih: 'border-sky-400 bg-sky-100 ring-4 ring-sky-100 dark:border-sky-400/60 dark:bg-sky-400/15 dark:ring-sky-400/10', chip: 'bg-sky-500' },
  teal: { lembut: 'border-teal-200 bg-teal-50/70 dark:border-teal-400/25 dark:bg-teal-400/[0.07]', pilih: 'border-teal-400 bg-teal-100 ring-4 ring-teal-100 dark:border-teal-400/60 dark:bg-teal-400/15 dark:ring-teal-400/10', chip: 'bg-teal-500' },
  violet: { lembut: 'border-violet-200 bg-violet-50/70 dark:border-violet-400/25 dark:bg-violet-400/[0.07]', pilih: 'border-violet-400 bg-violet-100 ring-4 ring-violet-100 dark:border-violet-400/60 dark:bg-violet-400/15 dark:ring-violet-400/10', chip: 'bg-violet-500' },
}
const dokumen = ref('unit')
const PERIODE = [{ k: 'tahap', j: 'Tahapan' }, { k: 'triwulan', j: 'Triwulan' }, { k: 'bulan', j: 'Bulanan' }]
const periode = ref('triwulan')

const v = computed(() => rkas.versi)
const pagu = computed(() => v.value?.pagu || rkas.uraian.reduce((s, u) => s + u.jumlah, 0))
const total = computed(() => rkas.uraian.reduce((s, u) => s + u.jumlah, 0))
const n = (x) => rupiah(x || 0, { tanpaRp: true })

/* ---------- Rencana pendapatan (persen dari pagu) ---------- */
const persen = ref([])
const isiPersen = () => { persen.value = [...(v.value?.rencana_pendapatan?.[periode.value] || RENCANA_AWAL[periode.value])] }
watch([periode, () => rkas.idVersi], isiPersen, { immediate: true })
const jumlahPersen = computed(() => Math.round(persen.value.reduce((a, b) => a + (Number(b) || 0), 0) * 100) / 100)
const berubah = computed(() => JSON.stringify(persen.value.map(Number)) !== JSON.stringify((v.value?.rencana_pendapatan?.[periode.value] || RENCANA_AWAL[periode.value]).map(Number)))
const menyimpan = ref(false)
async function simpanPersen() {
  if (jumlahPersen.value !== 100) return notif.kabari('Jumlah persen pendapatan harus 100%.', 'galat')
  menyimpan.value = true
  try {
    await simpanRencanaPendapatan(v.value, { ...(v.value?.rencana_pendapatan || {}), [periode.value]: persen.value.map(Number) })
    notif.kabari('Rencana pendapatan disimpan.', 'sukses')
  } catch (e) { notif.kabari(e.message, 'galat') } finally { menyimpan.value = false }
}
const labelKolom = computed(() => periode.value === 'tahap' ? ['Tahap I', 'Tahap II'] : periode.value === 'triwulan' ? ['TW I', 'TW II', 'TW III', 'TW IV'] : NAMA_BULAN.map((b) => b.slice(0, 3)))

/* ---------- Data ---------- */
const rekening = computed(() => rincianRekening(rkas.uraian))
const rencana = computed(() => rencanaPelaksanaan(rkas.uraian, pagu.value, periode.value, persen.value.map(Number)))
const program = computed(() => programKegiatan(rkas.uraian, rkas.nama))
const perRekening = computed(() => rincianPerRekening(rkas.uraian, rkas.nama, NAMA_REKENING))

const cetak = ref(false)
async function ekspor() {
  const nama = `RKAS ${rkas.tahun} ${v.value?.nama || ''}`
  try {
    if (dokumen.value === 'unit') {
      const kol = labelKolom.value
      const baris = [
        ...rekening.value.map((r) => ({ kode: r.kode, uraian: r.nama, jumlah: r.nilai })),
        { kode: '', uraian: 'JUMLAH BELANJA', jumlah: total.value },
        { kode: '', uraian: '' },
        { kode: 'No.', uraian: `RENCANA PELAKSANAAN ANGGARAN PER ${PERIODE.find((p) => p.k === periode.value).j.toUpperCase()}` },
        { kode: '1', uraian: 'Pendapatan', ...Object.fromEntries(rencana.value.pendapatan.map((x, i) => [`p${i}`, x])) },
        { kode: '2.1', uraian: 'Belanja Operasi', jumlah: rencana.value.jumlahOperasi, ...Object.fromEntries(rencana.value.operasi.map((x, i) => [`p${i}`, x])) },
        { kode: '2.2', uraian: 'Belanja Modal', jumlah: rencana.value.jumlahModal, ...Object.fromEntries(rencana.value.modal.map((x, i) => [`p${i}`, x])) },
      ]
      await eksporExcel({ judul: `Lembar Kertas Kerja Unit Kerja per ${PERIODE.find((p) => p.k === periode.value).j}`, namaBerkas: `${nama} - Lembar Kerja Unit ${periode.value}`, landscape: periode.value === 'bulan',
        kolom: [{ kunci: 'kode', judul: 'Kode Rekening', lebar: 14 }, { kunci: 'uraian', judul: 'Uraian', lebar: 44 }, { kunci: 'jumlah', judul: 'Jumlah (Rp)', lebar: 17, jenis: 'uang' },
          ...kol.map((j, i) => ({ kunci: `p${i}`, judul: j, lebar: periode.value === 'bulan' ? 13 : 16, jenis: 'uang' }))], baris })
    } else if (dokumen.value === 'program') {
      await eksporExcel({ judul: 'Rincian Anggaran Belanja Langsung Berdasarkan Program dan Kegiatan', namaBerkas: `${nama} - Lembar Kerja Program dan Kegiatan`,
        kolom: [{ kunci: 'rekening', judul: 'Kode Rekening', lebar: 11 }, { kunci: 'kode', judul: 'Kode', lebar: 11 }, { kunci: 'nama', judul: 'Uraian', lebar: 52 },
          { kunci: 'barang', judul: 'Barang & Jasa', lebar: 17, jenis: 'uang' }, { kunci: 'modal', judul: 'Modal', lebar: 16, jenis: 'uang' }, { kunci: 'jumlah', judul: 'Jumlah', lebar: 17, jenis: 'uang' }],
        baris: [...program.value.map((b) => ({ ...b, kode: b.kode.join('.') + '.', jumlah: b.barang + b.modal })), { nama: 'Jumlah', barang: program.value.filter((b) => b.tingkat === 1).reduce((s, b) => s + b.barang, 0), modal: program.value.filter((b) => b.tingkat === 1).reduce((s, b) => s + b.modal, 0), jumlah: total.value }] })
    } else {
      await eksporExcel({ judul: 'Rincian Anggaran Belanja Langsung Menurut Program dan Per Kegiatan Unit Kerja', namaBerkas: `${nama} - Lembar Kerja Rincian per Rekening`, landscape: false,
        kolom: [{ kunci: 'kode', judul: 'Kode Rekening', lebar: 18 }, { kunci: 'nama', judul: 'Uraian', lebar: 50 }, { kunci: 'volume', judul: 'Volume', lebar: 9, jenis: 'angka' },
          { kunci: 'satuan', judul: 'Satuan', lebar: 12 }, { kunci: 'harga', judul: 'Harga Satuan', lebar: 15, jenis: 'uang' }, { kunci: 'nilai', judul: 'Jumlah (Rp)', lebar: 17, jenis: 'uang' }],
        baris: [{ kode: '5.', nama: 'BELANJA', nilai: total.value }, ...perRekening.value.map((b) => ({ ...b, kode: b.kode || '' })), { nama: 'Jumlah', nilai: total.value }] })
    }
  } catch (e) { notif.kabari(e.message, 'galat') }
}
</script>

<template>
  <div class="space-y-4">
    <!-- Pilih dokumen -->
    <div class="grid gap-3 sm:grid-cols-3">
      <button v-for="d in DOKUMEN" :key="d.k" type="button" :aria-pressed="dokumen === d.k" @click="dokumen = d.k"
              :class="['flex items-center gap-3 rounded-2xl border p-4 text-left transition hover:-translate-y-0.5', dokumen === d.k ? [WARNA[d.warna].pilih, 'shadow-angkat'] : WARNA[d.warna].lembut]">
        <span :class="['grid h-11 w-11 shrink-0 place-items-center rounded-xl text-white', dokumen === d.k ? WARNA[d.warna].chip : 'bg-slate-300 dark:bg-slate-600']"><Ikon :nama="dokumen === d.k ? 'CircleCheck' : d.ikon" :ukuran="20" /></span>
        <span class="min-w-0"><span class="block font-bold text-slate-900 dark:text-white">{{ d.j }}</span><span class="block text-xs text-slate-500 dark:text-slate-400">{{ d.ket }}</span></span>
      </button>
    </div>

    <!-- Bilah aksi -->
    <div class="kartu flex flex-wrap items-center gap-2 p-3">
      <div v-if="dokumen === 'unit'" class="flex gap-1 rounded-xl border border-slate-200/80 bg-slate-100/80 p-0.5 dark:border-slate-700/50 dark:bg-slate-800/60" role="group" aria-label="Periode">
        <button v-for="p in PERIODE" :key="p.k" type="button" :aria-pressed="periode === p.k" @click="periode = p.k"
                :class="['rounded-lg px-3 py-1.5 text-sm font-semibold transition', periode === p.k ? 'bg-white text-biru shadow-kartu ring-1 ring-slate-200/70 dark:bg-slate-700 dark:text-blue-300 dark:ring-slate-600/60' : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200']">{{ p.j }}</button>
      </div>
      <p class="text-xs text-slate-500">{{ v?.nama }} · {{ rkas.uraian.length }} uraian · {{ rupiah(total) }}</p>
      <div class="ml-auto flex gap-2">
        <button class="tombol-garis" @click="cetak = true"><Ikon nama="ScanEye" :ukuran="17" class="text-biru" /> Preview</button>
        <button class="tombol-garis" @click="ekspor"><Ikon nama="FileSpreadsheet" :ukuran="17" class="text-emerald-600" /> Excel</button>
      </div>
    </div>

    <!-- 1. Unit kerja -->
    <template v-if="dokumen === 'unit'">
      <div class="grid gap-4 xl:grid-cols-[1fr_1.15fr]">
        <section class="kartu overflow-hidden">
          <h3 class="judul-bagian border-b border-slate-100 p-4 dark:border-slate-800"><Ikon nama="Building2" :ukuran="17" class="text-sky-600" /> Rincian Anggaran Pendapatan dan Belanja</h3>
          <table class="w-full text-sm">
            <tbody>
              <tr v-for="r in rekening" :key="r.kode" :class="['border-t border-slate-100 dark:border-slate-800', r.kode.split('.').length <= 2 && 'bg-sky-50/60 font-semibold dark:bg-sky-400/[0.06]']">
                <td class="kode w-28 px-4 py-2 text-xs text-slate-500">{{ r.kode }}</td><td class="py-2">{{ r.nama }}</td><td class="angka px-4 py-2 text-right">{{ n(r.nilai) }}</td>
              </tr>
              <tr class="border-t-2 border-slate-300 font-bold dark:border-slate-600"><td /><td class="py-2.5">JUMLAH BELANJA</td><td class="angka px-4 text-right">{{ n(total) }}</td></tr>
            </tbody>
          </table>
        </section>
        <section class="kartu overflow-hidden">
          <h3 class="judul-bagian border-b border-slate-100 p-4 dark:border-slate-800"><Ikon nama="CalendarRange" :ukuran="17" class="text-sky-600" /> Rencana Pelaksanaan per {{ { tahap: 'Tahap', triwulan: 'Triwulan', bulan: 'Bulan' }[periode] }}</h3>
          <div class="overflow-x-auto">
            <table class="w-full text-sm" :class="periode === 'bulan' && 'min-w-[1100px] text-xs'">
              <thead><tr class="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500 dark:bg-slate-800/50"><th class="px-4 py-2 text-left">Uraian</th><th v-for="l in labelKolom" :key="l" class="px-2 py-2 text-right">{{ l }}</th><th class="px-4 py-2 text-right">Jumlah</th></tr></thead>
              <tbody>
                <tr class="border-t border-slate-100 dark:border-slate-800"><td class="px-4 py-2 font-semibold">Pendapatan</td><td v-for="(x, i) in rencana.pendapatan" :key="i" class="angka px-2 py-2 text-right">{{ n(x) }}</td><td class="angka px-4 text-right text-slate-400">{{ n(rencana.pendapatan.reduce((a, b) => a + b, 0)) }}</td></tr>
                <tr class="border-t border-slate-100 dark:border-slate-800"><td class="px-4 py-2">Belanja Operasi</td><td v-for="(x, i) in rencana.operasi" :key="i" class="angka px-2 py-2 text-right">{{ n(x) }}</td><td class="angka px-4 text-right font-semibold">{{ n(rencana.jumlahOperasi) }}</td></tr>
                <tr class="border-t border-slate-100 dark:border-slate-800"><td class="px-4 py-2">Belanja Modal</td><td v-for="(x, i) in rencana.modal" :key="i" class="angka px-2 py-2 text-right">{{ n(x) }}</td><td class="angka px-4 text-right font-semibold">{{ n(rencana.jumlahModal) }}</td></tr>
              </tbody>
            </table>
          </div>
          <!-- Pengaturan persen pendapatan -->
          <div class="sorot nada-biru m-3 space-y-2 p-3">
            <p class="flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300"><Ikon nama="Percent" :ukuran="14" class="text-biru" /> Rencana pendapatan (% dari pagu {{ rupiah(pagu) }}) — ikuti angka di Lembar Kerja ARKAS
              <span :class="['lencana ml-auto', jumlahPersen === 100 ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300' : 'bg-rose-100 text-rose-700 dark:bg-rose-400/15 dark:text-rose-300']">Jumlah {{ jumlahPersen.toLocaleString('id-ID') }}%</span></p>
            <div :class="['grid gap-2', periode === 'bulan' ? 'grid-cols-4 sm:grid-cols-6' : periode === 'triwulan' ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-2']">
              <label v-for="(l, i) in labelKolom" :key="l" class="text-xs"><span class="mb-0.5 block text-slate-500">{{ l }}</span>
                <input v-model="persen[i]" type="number" step="0.1" min="0" max="100" class="masukan py-1.5 text-right" :disabled="!auth.isAdmin" :aria-label="`Persen pendapatan ${l}`" /></label>
            </div>
            <div v-if="auth.isAdmin && berubah" class="flex justify-end gap-2">
              <button class="tombol-garis py-1.5 text-xs" @click="isiPersen">Batal</button>
              <button class="tombol-utama py-1.5 text-xs" :disabled="menyimpan || jumlahPersen !== 100" @click="simpanPersen"><Ikon nama="Save" :ukuran="14" /> Simpan</button>
            </div>
          </div>
        </section>
      </div>
    </template>

    <!-- 2. Program & kegiatan -->
    <section v-else-if="dokumen === 'program'" class="kartu overflow-x-auto">
      <table class="w-full min-w-[820px] text-sm">
        <thead><tr class="bg-slate-50 text-left text-[11px] uppercase tracking-wide text-slate-500 dark:bg-slate-800/50">
          <th class="px-4 py-2.5">Rekening</th><th class="px-2 py-2.5">Kode</th><th class="px-2 py-2.5">Uraian</th><th class="px-2 py-2.5 text-right">Barang &amp; Jasa</th><th class="px-2 py-2.5 text-right">Modal</th><th class="px-4 py-2.5 text-right">Jumlah</th>
        </tr></thead>
        <tbody>
          <tr v-for="(b, i) in program" :key="i" class="border-t border-slate-100 dark:border-slate-800" :style="{ background: b.tingkat === 1 ? 'var(--arkas-snp)' : b.tingkat === 2 ? 'var(--arkas-komponen)' : null }">
            <td class="kode px-4 py-1.5 text-xs text-slate-500">{{ b.rekening }}</td>
            <td class="kode px-2 py-1.5 text-xs text-slate-500">{{ b.kode.join('.') }}.</td>
            <td :class="['px-2 py-1.5', b.tingkat === 1 ? 'font-bold' : b.tingkat === 3 ? 'italic' : 'font-semibold']">{{ b.nama }}</td>
            <td class="angka px-2 py-1.5 text-right">{{ n(b.barang) }}</td><td class="angka px-2 py-1.5 text-right">{{ n(b.modal) }}</td><td class="angka px-4 py-1.5 text-right font-semibold">{{ n(b.barang + b.modal) }}</td>
          </tr>
        </tbody>
      </table>
    </section>

    <!-- 3. Rincian per rekening -->
    <section v-else class="kartu overflow-x-auto">
      <table class="w-full min-w-[760px] text-sm">
        <thead><tr class="bg-slate-50 text-left text-[11px] uppercase tracking-wide text-slate-500 dark:bg-slate-800/50">
          <th class="px-4 py-2.5">Kode Rekening</th><th class="px-2 py-2.5">Uraian</th><th class="px-2 py-2.5 text-right">Volume</th><th class="px-2 py-2.5">Satuan</th><th class="px-2 py-2.5 text-right">Harga Satuan</th><th class="px-4 py-2.5 text-right">Jumlah</th>
        </tr></thead>
        <tbody>
          <tr v-for="(b, i) in perRekening" :key="i" :class="['border-t border-slate-100 dark:border-slate-800', b.jenis === 'grup' && 'bg-violet-50/70 font-bold dark:bg-violet-400/[0.07]', b.jenis === 'rek' && 'font-semibold']">
            <td class="kode px-4 py-1.5 text-xs text-slate-500">{{ b.jenis === 'uraian' ? '' : b.kode }}</td>
            <td :class="['px-2 py-1.5', b.jenis === 'uraian' && 'italic']">{{ b.nama }}</td>
            <td class="angka px-2 py-1.5 text-right">{{ b.jenis === 'uraian' ? Number(b.volume || 0).toLocaleString('id-ID') : '' }}</td>
            <td class="px-2 py-1.5">{{ b.jenis === 'uraian' ? b.satuan : '' }}</td>
            <td class="angka px-2 py-1.5 text-right">{{ b.jenis === 'uraian' ? n(b.harga) : '' }}</td>
            <td class="angka px-4 py-1.5 text-right">{{ n(b.nilai) }}</td>
          </tr>
          <tr class="border-t-2 border-slate-300 font-bold dark:border-slate-600"><td colspan="5" class="px-4 py-2.5 text-right">Jumlah</td><td class="angka px-4 text-right">{{ n(total) }}</td></tr>
        </tbody>
      </table>
    </section>

    <CetakLembarKerja v-if="cetak" :jenis="dokumen" :periode="periode" @tutup="cetak = false" @excel="ekspor" />
  </div>
</template>
