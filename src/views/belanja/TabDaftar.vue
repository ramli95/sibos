<script setup>
import { ref, computed, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useBelanja } from '@/stores/belanja'
import { useAuth } from '@/stores/auth'
import { useNotifikasi } from '@/stores/notifikasi'
import { STATUS, KATEGORI_LABEL, JENIS_HONOR } from '@/config/belanja'
import { rupiah, rupiahRingkas, tanggalPendek, NAMA_BULAN, dariIso } from '@/utils/format'
import { tanggalRealisasi, jenisTransaksi, pihakTransaksi, bnuTransaksi, jumlahKeluar, urutTglBnu, JENIS_PILIHAN } from '@/utils/belanja'
import { eksporExcel } from '@/utils/excel'
import Ikon from '@/components/Ikon.vue'
import GridStat from '@/components/GridStat.vue'
import KartuBelanja from './KartuBelanja.vue'
import AmbilDariBelanja from './AmbilDariBelanja.vue'
import { condongHonor } from '@/utils/alihJenis'
import WaTransaksi from '@/components/WaTransaksi.vue'
import CetakDaftar from '@/components/cetak/CetakDaftar.vue'
import { salinTeks } from '@/utils/salin'
import { useBertahap } from '@/composables/bertahap'
import PemuatBertahap from '@/components/PemuatBertahap.vue'

const props = defineProps({ jenis: { type: String, default: 'pengadaan' } })
const belanja = useBelanja()
const waB = ref(null)
const router = useRouter()
const auth = useAuth()
const notif = useNotifikasi()
const honor = computed(() => props.jenis === 'honor')
// No. 3: daftar gabungan semua transaksi (belanja barang/jasa/modal + honor, transpor, narasumber, upah, …)
const semua = computed(() => props.jenis === 'semua')
const jenisPilih = ref('')
// Honor & Transpor: transaksi yang masih tercatat di Belanja
const bukaAmbil = ref(false)
const salahTempat = computed(() => (honor.value ? belanja.daftar.filter((b) => condongHonor(b)?.yakin).length : 0))

const cari = ref('')
const bulan = ref('')
const saring = ref('semua')
// Tampilan daftar: kartu atau baris (diingat per perangkat)
const KUNCI_TAMPIL = props.jenis === 'semua' ? 'sibos.tampilanSemua' : 'sibos.tampilanBelanja'
const tampilan = ref((() => { try { return localStorage.getItem(KUNCI_TAMPIL) || (props.jenis === 'semua' ? 'baris' : 'kartu') } catch { return 'kartu' } })())
function gantiTampilan(t) { tampilan.value = t; try { localStorage.setItem(KUNCI_TAMPIL, t) } catch { /* abaikan */ } }

const sumber = computed(() => belanja.daftar.filter((b) => (semua.value ? true : honor.value ? b.jenis === 'honor' : b.jenis !== 'honor')))
const hasil = computed(() => {
  const q = cari.value.trim().toLowerCase()
  return sumber.value
    .filter((b) => saring.value === 'semua' || (saring.value === 'belum_lunas' ? b.status !== 'lunas' : saring.value === 'belum_lengkap' ? (b.persen_lengkap || 0) < 100 : saring.value === 'siplah' ? b.cara === 'siplah' : saring.value === 'non_siplah' ? b.jenis !== 'honor' && b.cara !== 'siplah' : b.status === saring.value))
    .filter((b) => !jenisPilih.value || jenisTransaksi(b) === jenisPilih.value)
    .filter((b) => bulan.value === '' || dariIso(tanggalRealisasi(b))?.getMonth() === Number(bulan.value))
    .filter((b) => !q || [b.nama_pekerjaan, b.rekanan?.nama_usaha, ...(b.penerima || []).map((p) => p.nama), ...Object.values(b.nomor || {}), ...Object.values(b.bnu || {})].some((v) => String(v || '').toLowerCase().includes(q)))
    .sort((a, b) => (urutNaik.value ? 1 : -1) * urutTglBnu(a, b))
})
// Urutan tanggal: terbaru di atas (bawaan) atau terlama di atas; diingat di perangkat ini dan ikut ke cetakan/unduhan
const KUNCI_URUT = 'sibos.urutBelanja'
const urutNaik = ref((() => { try { return localStorage.getItem(KUNCI_URUT) === 'naik' } catch { return false } })())
function balikUrut() { urutNaik.value = !urutNaik.value; try { localStorage.setItem(KUNCI_URUT, urutNaik.value ? 'naik' : 'turun') } catch { /* abaikan */ } }
const { tampil, sisa, lagi } = useBertahap(hasil, () => [cari.value, bulan.value, saring.value, jenisPilih.value, urutNaik.value, tampilan.value, props.jenis])
// Urutan hasil dipakai juga oleh tombol Sebelumnya/Berikutnya di Rincian Belanja
watch(hasil, (h) => { try { sessionStorage.setItem('sibos.urutanLihat', JSON.stringify(h.map((b) => b.id))) } catch { /* abaikan */ } }, { immediate: true })

const statistik = computed(() => {
  const d = sumber.value
  const jml = (arr) => arr.reduce((s, b) => s + jumlahKeluar(b), 0)
  const lunas = d.filter((b) => b.status === 'lunas')
  const belum = d.filter((b) => b.status !== 'lunas')
  const kurang = d.filter((b) => (b.persen_lengkap || 0) < 100)
  const pr = (x) => (d.length ? Math.round((x / d.length) * 100) : 0)
  return [
    { judul: semua.value ? 'Semua transaksi' : honor.value ? 'Honor & transpor' : 'Semua belanja', nilai: rupiahRingkas(jml(d)), ikon: honor.value ? 'Wallet' : 'ShoppingCart', nada: 'gelap', s: 'semua', sub: `${d.length} transaksi`, ringkas: true },
    { judul: 'Lunas', nilai: rupiahRingkas(jml(lunas)), ikon: 'BadgeCheck', nada: 'sukses', s: 'lunas', sub: `${lunas.length} transaksi`, persen: pr(lunas.length), ringkas: true },
    { judul: 'Belum lunas', nilai: belum.length, ikon: 'Clock', nada: belum.length ? 'peringatan' : 'primer', s: 'belum_lunas', sub: rupiah(jml(belum)) },
    { judul: 'Belum lengkap', nilai: kurang.length, ikon: 'ListChecks', nada: kurang.length ? 'peringatan' : 'sukses', s: 'belum_lengkap', sub: 'Arsip/foto/BNU kurang', persen: pr(d.length - kurang.length) },
  ]
})

const chip = computed(() => [
  ['semua', 'Semua', 'Layers'],
  ...Object.entries(STATUS).filter(([k]) => !honor.value || ['draf', 'dipesan', 'lunas'].includes(k)).map(([k, v]) => [k, v.label, v.ikon]),
  ...(honor.value ? [] : [['siplah', 'SIPLah', 'ShoppingBag']]),
  ...(semua.value ? [['non_siplah', 'Non-SIPLah', 'Store']] : []),
  ['belum_lengkap', 'Belum lengkap', 'ListChecks'],
])

const cetakTerbuka = ref(false)
const kolomCetak = computed(() => (semua.value ? [
  { judul: 'Tanggal', nilai: (b) => tanggalPendek(tanggalRealisasi(b)), lebar: '2cm' },
  { judul: 'BNU', nilai: bnuTransaksi, lebar: '2.2cm' },
  { judul: 'Kegiatan / Pekerjaan', nilai: (b) => b.nama_pekerjaan },
  { judul: 'Penyedia / Penerima', nilai: pihakTransaksi, lebar: '4.2cm' },
  { judul: 'Jenis', nilai: jenisTransaksi, lebar: '2.4cm' },
  { judul: 'Status', nilai: (b) => STATUS[b.status]?.label || '', lebar: '1.7cm' },
  { judul: 'Jumlah (Rp)', nilai: (b) => rupiah(jumlahKeluar(b), { tanpaRp: true }), lebar: '2.8cm', rata: 'kanan' },
] : [
  { judul: 'Tanggal', nilai: (b) => tanggalPendek(tanggalRealisasi(b)), lebar: '2.2cm' },
  { judul: 'BNU', nilai: bnuTransaksi, lebar: '2.2cm' },
  { judul: honor.value ? 'Kegiatan' : 'Pekerjaan', nilai: (b) => b.nama_pekerjaan },
  { judul: honor.value ? 'Jenis' : 'Penyedia', nilai: (b) => (honor.value ? JENIS_HONOR[b.jenis_honor]?.label : b.rekanan?.nama_usaha) || '', lebar: '4.5cm' },
  { judul: 'Kategori', nilai: (b) => KATEGORI_LABEL[b.kategori] || '', lebar: '2.8cm' },
  { judul: 'Status', nilai: (b) => STATUS[b.status]?.label || '', lebar: '1.9cm' },
  { judul: 'Jumlah (Rp)', nilai: (b) => rupiah(jumlahKeluar(b), { tanpaRp: true }), lebar: '3cm', rata: 'kanan' },
]))
async function ekspor() {
  const kolom = [
    { judul: 'Tanggal', lebar: 12, nilai: (b) => tanggalPendek(tanggalRealisasi(b)) },
    { judul: 'BNU', lebar: 14, nilai: bnuTransaksi },
    { kunci: 'nama_pekerjaan', judul: semua.value ? 'Kegiatan / Pekerjaan' : honor.value ? 'Kegiatan' : 'Pekerjaan', lebar: 40 },
    ...(semua.value ? [{ judul: 'Penyedia / Penerima', lebar: 30, nilai: pihakTransaksi }, { judul: 'Jenis', lebar: 16, nilai: jenisTransaksi }]
      : [{ judul: honor.value ? 'Jenis' : 'Penyedia', lebar: 28, nilai: (b) => (honor.value ? JENIS_HONOR[b.jenis_honor]?.label : b.rekanan?.nama_usaha) || '' }]),
    { judul: 'Cara', lebar: 12, nilai: (b) => (b.jenis === 'honor' ? '-' : b.cara === 'siplah' ? 'SIPLah' : 'Non-SIPLah') },
    { judul: 'Kategori', lebar: 16, nilai: (b) => KATEGORI_LABEL[b.kategori] || '' },
    { judul: 'Kode Rekening', lebar: 30, nilai: (b) => [...new Set((b.item || []).map((i) => `${i.kode_kegiatan} ${i.kode_rekening}`))].join('; ') },
    { judul: 'Status', lebar: 10, nilai: (b) => STATUS[b.status]?.label || '' },
    { kunci: 'total', judul: 'Jumlah', lebar: 16, jenis: 'uang' },
    { judul: 'Kelengkapan (%)', lebar: 12, nilai: (b) => b.persen_lengkap || 0 },
  ]
  const judul = semua.value ? 'Daftar Semua Transaksi' : honor.value ? 'Daftar Honor & Transpor' : 'Daftar Belanja'
  try { await eksporExcel({ judul, kolom, baris: hasil.value, namaBerkas: `${judul} ${belanja.tahun}` }) } catch (e) { notif.kabari(e.message, 'galat') }
}
</script>

<template>
  <div class="space-y-5">
    <AmbilDariBelanja v-if="bukaAmbil" @tutup="bukaAmbil = false" />
    <GridStat :daftar="statistik" :memuat="belanja.memuat" :aktif="(s) => saring === s.s && s.s !== 'semua'" @klik="(s) => (saring = s.s)" />

    <div class="kartu space-y-3 p-3">
      <div class="flex flex-wrap items-center gap-2">
        <div class="relative min-w-[13rem] flex-1">
          <Ikon nama="Search" :ukuran="17" class="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input v-model="cari" class="masukan pl-9" :placeholder="honor ? 'Cari kegiatan, nama penerima, BNU…' : 'Cari pekerjaan, penyedia, nomor, BNU…'" />
        </div>
        <label class="sr-only" for="bulan-belanja">Bulan</label>
        <select id="bulan-belanja" v-model="bulan" class="masukan w-auto py-2.5">
          <option value="">Semua bulan</option>
          <option v-for="(n, i) in NAMA_BULAN" :key="n" :value="i">{{ n }}</option>
        </select>
        <template v-if="semua">
          <label class="sr-only" for="jenis-transaksi">Jenis transaksi</label>
          <select id="jenis-transaksi" v-model="jenisPilih" class="masukan w-auto py-2.5"><option value="">Semua jenis</option><option v-for="j in JENIS_PILIHAN" :key="j">{{ j }}</option></select>
        </template>
        <div class="flex shrink-0 gap-0.5 rounded-xl border border-slate-200/80 bg-slate-100/80 p-0.5 dark:border-slate-700/50 dark:bg-slate-800/60" role="group" aria-label="Tampilan daftar">
          <button v-for="[k, ik, j] in [['kartu', 'LayoutGrid', 'Kartu'], ['baris', 'Rows3', 'Baris']]" :key="k" type="button" :title="j" :aria-pressed="tampilan === k"
                  :class="['grid h-8 w-9 place-items-center rounded-lg', tampilan === k ? 'bg-white text-biru shadow-kartu ring-1 ring-slate-200/70 dark:bg-slate-700 dark:text-blue-300 dark:ring-slate-600/60' : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200']" @click="gantiTampilan(k)"><Ikon :nama="ik" :ukuran="16" /></button>
        </div>
        <button class="tombol-garis w-11 justify-center px-0" :title="urutNaik ? 'Urut tanggal A–Z (terlama di atas). Klik untuk Z–A.' : 'Urut tanggal Z–A (terbaru di atas). Klik untuk A–Z.'" :aria-label="urutNaik ? 'Urutan A sampai Z' : 'Urutan Z sampai A'" @click="balikUrut">
          <Ikon :nama="urutNaik ? 'ArrowDownAZ' : 'ArrowDownZA'" :ukuran="19" class="text-biru" />
        </button>
        <button v-if="honor && auth.bisa('belanja')" class="tombol-garis" title="Pindahkan transaksi yang tercatat di Belanja ke sini" @click="bukaAmbil = true"><Ikon nama="ArrowLeftRight" :ukuran="17" class="text-violet-600 dark:text-violet-300" /> Ambil dari Belanja<span v-if="salahTempat" class="lencana bg-violet-100 text-violet-700 dark:bg-violet-950/60 dark:text-violet-200">{{ salahTempat }}</span></button>
        <button class="tombol-garis" @click="cetakTerbuka = true"><Ikon nama="ScanEye" :ukuran="17" class="text-biru" /> <span class="hidden sm:inline">Preview</span></button>
      </div>
      <div class="tanpa-penggulir flex gap-1.5 overflow-x-auto">
        <button v-for="[k, l, ik] in chip" :key="k" type="button" @click="saring = k"
                :class="['flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition',
                         saring === k ? 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-400/15 dark:text-emerald-200' : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900 dark:border-slate-700 dark:bg-transparent dark:text-slate-300']">
          <Ikon :nama="ik" :ukuran="13" /> {{ l }}
        </button>
      </div>
    </div>

    <div v-if="belanja.memuat && !belanja.daftar.length" class="kartu p-10 text-center text-sm text-slate-500"><Ikon nama="RefreshCw" class="inline animate-spin" /> Memuat…</div>
    <div v-else-if="!hasil.length" class="kartu flex flex-col items-center gap-3 p-10 text-center">
      <span class="grid h-14 w-14 place-items-center rounded-2xl ikon-chip-sukses"><Ikon :nama="honor ? 'Wallet' : 'ShoppingCart'" :ukuran="26" /></span>
      <p class="font-semibold">{{ sumber.length ? 'Tidak ada yang cocok.' : honor ? 'Belum ada honor/transpor.' : 'Belum ada belanja.' }}</p>
      <RouterLink v-if="!sumber.length && auth.bisa('belanja')" :to="honor ? '/belanja/honor/baru' : '/belanja/baru'" class="tombol-utama"><Ikon nama="CirclePlus" :ukuran="17" /> {{ honor ? 'Catat honor/transpor' : 'Catat belanja pertama' }}</RouterLink>
    </div>
    <div v-else-if="tampilan === 'kartu'" class="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      <KartuBelanja v-for="b in tampil" :key="b.id" :b="b" @wa="waB = $event" />
    </div>
    <div v-else-if="semua" class="kartu overflow-x-auto">
      <table class="w-full min-w-[900px] text-sm">
        <thead class="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-400">
          <tr><th class="w-10 p-2.5 text-center">No.</th><th class="p-2.5 text-left">Tanggal</th><th class="p-2.5 text-left">BNU</th><th class="p-2.5 text-left">Kegiatan / Pekerjaan</th><th class="p-2.5 text-left">Penyedia / Penerima</th><th class="p-2.5 text-left">Jenis</th><th class="p-2.5">Status</th><th class="p-2.5 text-right">Jumlah</th></tr>
        </thead>
        <tbody>
          <tr v-for="(b, i) in tampil" :key="b.id" class="cursor-pointer border-t border-slate-100 hover:bg-emerald-50/50 dark:border-slate-800 dark:hover:bg-slate-800/50" @click="router.push(`/belanja/lihat/${b.id}`)">
            <td class="p-2.5 text-center text-xs text-slate-400">{{ i + 1 }}</td>
            <td class="whitespace-nowrap p-2.5 text-slate-500">{{ tanggalPendek(tanggalRealisasi(b)) || '—' }}</td>
            <td class="kode whitespace-nowrap p-2.5 text-xs">{{ bnuTransaksi(b) || '—' }}</td>
            <td class="p-2.5"><span class="flex items-center gap-1.5"><span class="line-clamp-1 font-semibold">{{ b.nama_pekerjaan || 'Tanpa nama' }}</span>
              <button type="button" class="grid h-6 w-6 shrink-0 place-items-center rounded-md text-slate-400 hover:bg-blue-50 hover:text-biru" title="Salin nama pekerjaan" @click.stop="salinTeks(b.nama_pekerjaan, 'Nama pekerjaan disalin.')"><Ikon nama="Copy" :ukuran="13" /></button></span></td>
            <td class="p-2.5"><span class="line-clamp-1">{{ pihakTransaksi(b) || '—' }}</span></td>
            <td class="p-2.5"><span :class="['lencana', b.jenis === 'honor' ? 'bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300' : b.cara === 'siplah' ? 'bg-biru/10 text-biru dark:bg-blue-400/15 dark:text-blue-300' : 'bg-teal-50 text-teal-700 dark:bg-teal-900/30 dark:text-teal-300']">
              <Ikon :nama="b.jenis === 'honor' ? JENIS_HONOR[b.jenis_honor]?.ikon || 'Wallet' : b.cara === 'siplah' ? 'ShoppingBag' : 'Package'" :ukuran="11" /> {{ jenisTransaksi(b) }}{{ b.cara === 'siplah' ? ' · SIPLah' : '' }}</span></td>
            <td class="p-2.5 text-center"><span :class="['lencana', (STATUS[b.status] || STATUS.draf).lencana]"><Ikon :nama="(STATUS[b.status] || STATUS.draf).ikon" :ukuran="11" /> {{ (STATUS[b.status] || STATUS.draf).label }}</span></td>
            <td class="angka whitespace-nowrap p-2.5 text-right font-bold">{{ rupiah(jumlahKeluar(b)) }}</td>
          </tr>
        </tbody>
        <tfoot><tr class="border-t-2 border-emerald-200 bg-emerald-50/60 font-bold dark:border-slate-700 dark:bg-slate-800/60"><td colspan="7" class="p-2.5 text-right">Jumlah {{ hasil.length }} transaksi</td><td class="angka whitespace-nowrap p-2.5 text-right">{{ rupiah(hasil.reduce((x, b) => x + jumlahKeluar(b), 0)) }}</td></tr></tfoot>
      </table>
    </div>
    <div v-else class="kartu overflow-x-auto">
      <table class="w-full min-w-[760px] text-sm">
        <thead class="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-400">
          <tr><th class="p-2.5 text-left">Tanggal</th><th class="p-2.5 text-left">BNU</th><th class="p-2.5 text-left">{{ honor ? 'Kegiatan' : 'Pekerjaan' }}</th><th class="p-2.5 text-left">{{ honor ? 'Jenis' : 'Penyedia' }}</th><th class="p-2.5">Status</th><th class="p-2.5">Lengkap</th><th class="p-2.5 text-right">Jumlah</th></tr>
        </thead>
        <tbody>
          <tr v-for="b in tampil" :key="b.id" class="cursor-pointer border-t border-slate-100 hover:bg-emerald-50/50 dark:border-slate-800 dark:hover:bg-slate-800/50" @click="router.push(`/belanja/lihat/${b.id}`)">
            <td class="whitespace-nowrap p-2.5 text-slate-500">{{ tanggalPendek(tanggalRealisasi(b)) || '—' }}</td>
            <td class="kode whitespace-nowrap p-2.5 text-xs">{{ bnuTransaksi(b) || '—' }}</td>
            <td class="p-2.5"><span class="flex items-center gap-1.5"><span class="line-clamp-1 font-semibold">{{ b.nama_pekerjaan || 'Tanpa nama' }}</span>
              <button type="button" class="grid h-6 w-6 shrink-0 place-items-center rounded-md text-slate-400 hover:bg-blue-50 hover:text-biru" title="Salin nama pekerjaan" @click.stop="salinTeks(b.nama_pekerjaan, 'Nama pekerjaan disalin.')"><Ikon nama="Copy" :ukuran="13" /></button></span>
              <span v-if="b.cara === 'siplah'" class="lencana mt-0.5 bg-biru/10 text-biru dark:bg-blue-400/15 dark:text-blue-300"><Ikon nama="ShoppingBag" :ukuran="11" /> SIPLah{{ b.mitra_siplah ? ` · ${b.mitra_siplah}` : '' }}</span></td>
            <td class="p-2.5"><span class="line-clamp-1">{{ honor ? `${JENIS_HONOR[b.jenis_honor]?.label || 'Honor'} · ${(b.penerima || []).length === 1 ? b.penerima[0].nama : `${(b.penerima || []).length} org`}` : b.rekanan?.nama_usaha || '—' }}</span></td>
            <td class="p-2.5 text-center"><span :class="['lencana', (STATUS[b.status] || STATUS.draf).lencana]"><Ikon :nama="(STATUS[b.status] || STATUS.draf).ikon" :ukuran="11" /> {{ (STATUS[b.status] || STATUS.draf).label }}</span></td>
            <td class="p-2.5"><div class="flex items-center gap-1.5"><div class="h-1.5 w-14 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"><div :class="['h-full rounded-full', (b.persen_lengkap || 0) === 100 ? 'bg-emerald-500' : (b.persen_lengkap || 0) >= 60 ? 'bg-biru' : 'bg-amber-500']" :style="{ width: Math.max(b.persen_lengkap || 0, 4) + '%' }" /></div><span class="text-[11px] text-slate-500">{{ b.persen_lengkap || 0 }}%</span></div></td>
            <td class="angka whitespace-nowrap p-2.5 text-right font-bold">{{ rupiah(jumlahKeluar(b)) }}</td>
          </tr>
        </tbody>
      </table>
    </div>

    <PemuatBertahap :sisa="sisa" @lagi="lagi" />

    <CetakDaftar v-if="cetakTerbuka" :judul="semua ? 'Daftar Semua Transaksi' : honor ? 'Daftar Honor dan Transpor' : 'Daftar Belanja'" :subjudul="`Tahun Anggaran ${belanja.tahun}`" :kolom="kolomCetak" :baris="hasil" excel
                 @tutup="cetakTerbuka = false" @excel="ekspor" />
    <WaTransaksi v-if="waB" :b="waB" @ubah="waB = $event" @tutup="waB = null" />
  </div>
</template>
