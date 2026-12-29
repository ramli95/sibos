<script setup>
// Satu halaman untuk semua transaksi: belanja barang/jasa/modal dan honor/transpor, disaring lewat ?jenis=belanja|honor.
import { ref, computed, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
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
import WaTransaksi from '@/components/WaTransaksi.vue'
import CetakDaftar from '@/components/cetak/CetakDaftar.vue'
import { salinTeks } from '@/utils/salin'

const belanja = useBelanja()
const waB = ref(null)
const route = useRoute()
const router = useRouter()
const auth = useAuth()
const notif = useNotifikasi()

const KELOMPOK = {
  semua: { label: 'Semua', ikon: 'Rows3', judul: 'Daftar Semua Transaksi', cocok: () => true },
  belanja: { label: 'Belanja', ikon: 'ShoppingCart', judul: 'Daftar Belanja', cocok: (b) => b.jenis !== 'honor' },
  honor: { label: 'Honor', ikon: 'Wallet', judul: 'Daftar Honor dan Transpor', cocok: (b) => b.jenis === 'honor' },
}
const kelompok = computed(() => (KELOMPOK[route.query.jenis] ? route.query.jenis : 'semua'))
const honor = computed(() => kelompok.value === 'honor')
const banyak = computed(() => Object.fromEntries(Object.entries(KELOMPOK).map(([k, v]) => [k, belanja.daftar.filter(v.cocok).length])))
function pilihKelompok(k) { router.replace({ path: '/belanja/semua', query: k === 'semua' ? {} : { jenis: k } }) }

const cari = ref('')
const bulan = ref('')
const saring = ref('semua')
const jenisPilih = ref('')
// Tampilan daftar: kartu atau baris (diingat per perangkat; bawaan di HP kartu)
const KUNCI_TAMPIL = 'sibos.tampilanSemua'
const tampilan = ref((() => { try { return localStorage.getItem(KUNCI_TAMPIL) } catch { return '' } })() || (matchMedia('(min-width: 1024px)').matches ? 'baris' : 'kartu'))
function gantiTampilan(t) { tampilan.value = t; try { localStorage.setItem(KUNCI_TAMPIL, t) } catch { /* abaikan */ } }

const sumber = computed(() => belanja.daftar.filter(KELOMPOK[kelompok.value].cocok))
const pilihanJenis = computed(() => { const ada = new Set(sumber.value.map(jenisTransaksi)); return JENIS_PILIHAN.filter((j) => ada.has(j)) })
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
    { judul: { semua: 'Semua transaksi', belanja: 'Semua belanja', honor: 'Honor & transpor' }[kelompok.value], nilai: rupiahRingkas(jml(d)), ikon: KELOMPOK[kelompok.value].ikon, nada: 'gelap', s: 'semua', sub: `${d.length} transaksi`, ringkas: true },
    { judul: 'Lunas', nilai: rupiahRingkas(jml(lunas)), ikon: 'BadgeCheck', nada: 'sukses', s: 'lunas', sub: `${lunas.length} transaksi`, persen: pr(lunas.length), ringkas: true },
    { judul: 'Belum lunas', nilai: belum.length, ikon: 'Clock', nada: belum.length ? 'peringatan' : 'primer', s: 'belum_lunas', sub: rupiah(jml(belum)) },
    { judul: 'Belum lengkap', nilai: kurang.length, ikon: 'ListChecks', nada: kurang.length ? 'peringatan' : 'sukses', s: 'belum_lengkap', sub: 'Arsip/foto/BNU kurang', persen: pr(d.length - kurang.length) },
  ]
})

const chip = computed(() => [
  ['semua', 'Semua', 'Layers'],
  ...Object.entries(STATUS).filter(([k]) => !honor.value || ['draf', 'dipesan', 'lunas'].includes(k)).map(([k, v]) => [k, v.label, v.ikon]),
  ...(honor.value ? [] : [['siplah', 'SIPLah', 'ShoppingBag'], ['non_siplah', 'Non-SIPLah', 'Store']]),
  ['belum_lengkap', 'Belum lengkap', 'ListChecks'],
])
// Saringan yang tidak ada di jenis yang baru dipilih dilepas
watch(kelompok, () => { if (!['belum_lunas', ...chip.value.map(([k]) => k)].includes(saring.value)) saring.value = 'semua'; if (!pilihanJenis.value.includes(jenisPilih.value)) jenisPilih.value = '' })

const cetakTerbuka = ref(false)
const kolomCetak = [
  { judul: 'Tanggal', nilai: (b) => tanggalPendek(tanggalRealisasi(b)), lebar: '2cm' },
  { judul: 'BNU', nilai: bnuTransaksi, lebar: '2.2cm' },
  { judul: 'Kegiatan / Pekerjaan', nilai: (b) => b.nama_pekerjaan },
  { judul: 'Penyedia / Penerima', nilai: pihakTransaksi, lebar: '4.2cm' },
  { judul: 'Jenis', nilai: jenisTransaksi, lebar: '2.4cm' },
  { judul: 'Status', nilai: (b) => STATUS[b.status]?.label || '', lebar: '1.7cm' },
  { judul: 'Jumlah (Rp)', nilai: (b) => rupiah(jumlahKeluar(b), { tanpaRp: true }), lebar: '2.8cm', rata: 'kanan' },
]
async function ekspor() {
  const { judul } = KELOMPOK[kelompok.value]
  try {
    await eksporExcel({ judul, namaBerkas: `${judul} ${belanja.tahun}`, baris: hasil.value, kolom: [
      { judul: 'Tanggal', lebar: 12, nilai: (b) => tanggalPendek(tanggalRealisasi(b)) },
      { judul: 'BNU', lebar: 14, nilai: bnuTransaksi },
      { kunci: 'nama_pekerjaan', judul: 'Kegiatan / Pekerjaan', lebar: 40 },
      { judul: 'Penyedia / Penerima', lebar: 30, nilai: pihakTransaksi },
      { judul: 'Jenis', lebar: 16, nilai: jenisTransaksi },
      { judul: 'Cara', lebar: 12, nilai: (b) => (b.jenis === 'honor' ? '-' : b.cara === 'siplah' ? 'SIPLah' : 'Non-SIPLah') },
      { judul: 'Kategori', lebar: 16, nilai: (b) => KATEGORI_LABEL[b.kategori] || '' },
      { judul: 'Kode Rekening', lebar: 30, nilai: (b) => [...new Set((b.item || []).map((i) => `${i.kode_kegiatan} ${i.kode_rekening}`))].join('; ') },
      { judul: 'Status', lebar: 10, nilai: (b) => STATUS[b.status]?.label || '' },
      { judul: 'Jumlah', lebar: 16, jenis: 'uang', nilai: jumlahKeluar },
      { judul: 'Kelengkapan (%)', lebar: 12, nilai: (b) => b.persen_lengkap || 0 },
    ] })
  } catch (e) { notif.kabari(e.message, 'galat') }
}
</script>

<template>
  <div class="space-y-5">
    <div class="tanpa-penggulir flex w-full gap-1 overflow-x-auto rounded-2xl border border-slate-200/80 bg-white p-1 sm:w-fit dark:border-slate-700/50 dark:bg-slate-900" role="tablist" aria-label="Jenis transaksi" data-tur="belanja-jenis">
      <button v-for="(k, n) in KELOMPOK" :key="n" type="button" role="tab" :aria-selected="kelompok === n" @click="pilihKelompok(n)"
              :class="['flex flex-1 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-3 py-2 text-sm font-semibold transition sm:px-4', kelompok === n ? 'bg-emerald-600 text-white shadow-kartu' : 'text-slate-600 hover:bg-emerald-50 dark:text-slate-300 dark:hover:bg-slate-800']">
        <Ikon :nama="k.ikon" :ukuran="16" class="hidden sm:block" /> <span>{{ k.label }}<span v-if="n === 'honor'" class="hidden sm:inline"> &amp; transpor</span></span> <span :class="['rounded-full px-1.5 text-[11px]', kelompok === n ? 'bg-white/25' : 'bg-slate-100 text-slate-500 dark:bg-slate-800']">{{ banyak[n] }}</span></button>
    </div>
    <GridStat :daftar="statistik" :memuat="belanja.memuat" :aktif="(s) => saring === s.s && s.s !== 'semua'" @klik="(s) => (saring = s.s)" />

    <div class="kartu space-y-3 p-3">
      <div class="flex flex-wrap items-center gap-2">
        <div class="relative min-w-[13rem] flex-1">
          <Ikon nama="Search" :ukuran="17" class="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input v-model="cari" class="masukan pl-9" :placeholder="honor ? 'Cari kegiatan, nama penerima, BNU…' : 'Cari pekerjaan, penyedia, penerima, BNU…'" aria-label="Cari transaksi" />
        </div>
        <label class="sr-only" for="bulan-belanja">Bulan</label>
        <select id="bulan-belanja" v-model="bulan" class="masukan w-auto py-2.5">
          <option value="">Semua bulan</option>
          <option v-for="(n, i) in NAMA_BULAN" :key="n" :value="i">{{ n }}</option>
        </select>
        <label class="sr-only" for="jenis-transaksi">Rincian jenis</label>
        <select id="jenis-transaksi" v-model="jenisPilih" class="masukan w-auto py-2.5"><option value="">Semua jenis</option><option v-for="j in pilihanJenis" :key="j">{{ j }}</option></select>
        <div class="flex shrink-0 gap-0.5 rounded-xl border border-slate-200/80 bg-slate-100/80 p-0.5 dark:border-slate-700/50 dark:bg-slate-800/60" role="group" aria-label="Tampilan daftar">
          <button v-for="[k, ik, j] in [['kartu', 'LayoutGrid', 'Kartu'], ['baris', 'Rows3', 'Baris']]" :key="k" type="button" :title="j" :aria-pressed="tampilan === k"
                  :class="['grid h-8 w-9 place-items-center rounded-lg', tampilan === k ? 'bg-white text-biru shadow-kartu ring-1 ring-slate-200/70 dark:bg-slate-700 dark:text-blue-300 dark:ring-slate-600/60' : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200']" @click="gantiTampilan(k)"><Ikon :nama="ik" :ukuran="16" /></button>
        </div>
        <button class="tombol-garis w-11 justify-center px-0" :title="urutNaik ? 'Urut tanggal A–Z (terlama di atas). Klik untuk Z–A.' : 'Urut tanggal Z–A (terbaru di atas). Klik untuk A–Z.'" :aria-label="urutNaik ? 'Urutan A sampai Z' : 'Urutan Z sampai A'" @click="balikUrut">
          <Ikon :nama="urutNaik ? 'ArrowDownAZ' : 'ArrowDownZA'" :ukuran="19" class="text-biru" />
        </button>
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
      <span class="grid h-14 w-14 place-items-center rounded-2xl ikon-chip-sukses"><Ikon :nama="KELOMPOK[kelompok].ikon" :ukuran="26" /></span>
      <p class="font-semibold">{{ sumber.length ? 'Tidak ada yang cocok.' : honor ? 'Belum ada honor/transpor.' : 'Belum ada belanja.' }}</p>
      <RouterLink v-if="!sumber.length && auth.bisa('belanja')" :to="honor ? '/belanja/honor/baru' : '/belanja/baru'" class="tombol-utama"><Ikon nama="CirclePlus" :ukuran="17" /> {{ honor ? 'Catat honor/transpor' : 'Catat belanja pertama' }}</RouterLink>
    </div>
    <div v-else-if="tampilan === 'kartu'" class="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      <KartuBelanja v-for="b in hasil" :key="b.id" :b="b" @wa="waB = $event" />
    </div>
    <div v-else class="kartu overflow-x-auto">
      <table class="w-full min-w-[920px] text-sm">
        <thead class="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-400">
          <tr><th class="w-10 p-2.5 text-center">No.</th><th class="p-2.5 text-left">Tanggal</th><th class="p-2.5 text-left">BNU</th><th class="p-2.5 text-left">Kegiatan / Pekerjaan</th><th class="p-2.5 text-left">Penyedia / Penerima</th><th class="p-2.5 text-left">Jenis</th><th class="p-2.5">Status & kelengkapan</th><th class="p-2.5 text-right">Jumlah</th></tr>
        </thead>
        <tbody>
          <tr v-for="(b, i) in hasil" :key="b.id" class="cursor-pointer border-t border-slate-100 hover:bg-emerald-50/50 dark:border-slate-800 dark:hover:bg-slate-800/50" @click="router.push(`/belanja/lihat/${b.id}`)">
            <td class="p-2.5 text-center text-xs text-slate-400">{{ i + 1 }}</td>
            <td class="whitespace-nowrap p-2.5 text-slate-500">{{ tanggalPendek(tanggalRealisasi(b)) || '—' }}</td>
            <td class="kode w-24 min-w-[5rem] p-2.5 text-xs">{{ bnuTransaksi(b) || '—' }}</td>
            <td class="w-1/3 min-w-[14rem] p-2.5"><span class="flex items-center gap-1.5"><span class="line-clamp-2 font-semibold">{{ b.nama_pekerjaan || 'Tanpa nama' }}</span>
              <button type="button" class="grid h-6 w-6 shrink-0 place-items-center rounded-md text-slate-400 hover:bg-blue-50 hover:text-biru" title="Salin nama pekerjaan" @click.stop="salinTeks(b.nama_pekerjaan, 'Nama pekerjaan disalin.')"><Ikon nama="Copy" :ukuran="13" /></button></span></td>
            <td class="p-2.5"><span class="line-clamp-2">{{ pihakTransaksi(b) || '—' }}</span></td>
            <td class="p-2.5"><span :title="b.mitra_siplah || ''" :class="['lencana whitespace-nowrap', b.jenis === 'honor' ? 'bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300' : b.cara === 'siplah' ? 'bg-biru/10 text-biru dark:bg-blue-400/15 dark:text-blue-300' : 'bg-teal-50 text-teal-700 dark:bg-teal-900/30 dark:text-teal-300']">
              <Ikon :nama="b.jenis === 'honor' ? JENIS_HONOR[b.jenis_honor]?.ikon || 'Wallet' : b.cara === 'siplah' ? 'ShoppingBag' : 'Package'" :ukuran="11" /> {{ jenisTransaksi(b) }}{{ b.cara === 'siplah' ? ' · SIPLah' : '' }}</span></td>
            <td class="p-2.5 text-center"><span :class="['lencana', (STATUS[b.status] || STATUS.draf).lencana]"><Ikon :nama="(STATUS[b.status] || STATUS.draf).ikon" :ukuran="11" /> {{ (STATUS[b.status] || STATUS.draf).label }}</span>
              <span class="mt-1.5 flex items-center justify-center gap-1.5" :title="`Kelengkapan ${b.persen_lengkap || 0}%`"><span class="h-1.5 w-10 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"><span :class="['block h-full rounded-full', (b.persen_lengkap || 0) === 100 ? 'bg-emerald-500' : (b.persen_lengkap || 0) >= 60 ? 'bg-biru' : 'bg-amber-500']" :style="{ width: Math.max(b.persen_lengkap || 0, 4) + '%' }" /></span><span class="text-[11px] text-slate-500">{{ b.persen_lengkap || 0 }}%</span></span></td>
            <td class="angka whitespace-nowrap p-2.5 text-right font-bold">{{ rupiah(jumlahKeluar(b)) }}</td>
          </tr>
        </tbody>
        <tfoot><tr class="border-t-2 border-emerald-200 bg-emerald-50/60 font-bold dark:border-slate-700 dark:bg-slate-800/60"><td colspan="7" class="p-2.5 text-right">Jumlah {{ hasil.length }} transaksi</td><td class="angka whitespace-nowrap p-2.5 text-right">{{ rupiah(hasil.reduce((x, b) => x + jumlahKeluar(b), 0)) }}</td></tr></tfoot>
      </table>
    </div>

    <CetakDaftar v-if="cetakTerbuka" :judul="KELOMPOK[kelompok].judul" :subjudul="`Tahun Anggaran ${belanja.tahun}`" :kolom="kolomCetak" :baris="hasil" excel
                 @tutup="cetakTerbuka = false" @excel="ekspor" />
    <WaTransaksi v-if="waB" :b="waB" @ubah="waB = $event" @tutup="waB = null" />
  </div>
</template>
