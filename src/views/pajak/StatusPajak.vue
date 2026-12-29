<script setup>
// Status Pajak: satu halaman untuk pajak yang belum dan sudah dibayar, per transaksi seperti daftar BKU ARKAS (merah = belum dibayar, di atas).
// Setoran dicatat dari barisnya, bukti dibaca lewat "Baca e-billing/NTPN", dokumennya bisa dilihat langsung. Cetakannya di Pusat Cetak.
import { ref, computed, watch, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useKas } from '@/stores/kas'
import { useBelanja } from '@/stores/belanja'
import { useRkas } from '@/stores/rkas'
import { useAuth } from '@/stores/auth'
import { useNotifikasi } from '@/stores/notifikasi'
import { ubahBelanjaKas } from '@/services/kas'
import { WARNA_PAJAK } from '@/config/pajak'
import { keCetak } from '@/config/pusatCetak'
import { bedaBulat, idPajak, jatuhTempo, pajakBelumSama, pajakTerpilih, setoranLepas, susunPajak } from '@/utils/pajak'
import { dokPajakTransaksi } from '@/utils/dokPajak'
import { STATUS_PAJAK, pajakPerTransaksi, pajakBulan, jumlahStatus, ringkasJenis } from '@/utils/statusPajak'
import { konfirmasi } from '@/utils/konfirmasi'
import { rupiah, rupiahRingkas, tanggalPendek, keIso, NAMA_BULAN } from '@/utils/format'
import { eksporExcel } from '@/utils/excel'
import Ikon from '@/components/Ikon.vue'
import { useBertahap } from '@/composables/bertahap'
import PemuatBertahap from '@/components/PemuatBertahap.vue'
import GridStat from '@/components/GridStat.vue'
import PratinjauDrive from '@/components/PratinjauDrive.vue'
import FormSetoran from '@/components/pajak/FormSetoran.vue'
import BacaBuktiPajak from '@/components/pajak/BacaBuktiPajak.vue'
import RekapBuktiPajak from '@/components/pajak/RekapBuktiPajak.vue'
import SalinNtpn from '@/components/pajak/SalinNtpn.vue'
import AsistenPajak from './AsistenPajak.vue'
import ButirPajak from './ButirPajak.vue'

const kas = useKas()
const belanja = useBelanja()
const rkas = useRkas()
const auth = useAuth()
const notif = useNotifikasi()
const route = useRoute()
const router = useRouter()
onMounted(() => rkas.muat()) // nama kegiatan & rekening

/* ---------- Saringan ---------- */
const PILIHAN = { semua: 'Semua status', belum: 'Belum dibayar', sudah: 'Sudah dibayar', tanpa_bukti: 'Belum ada bukti', siplah: 'Dibayar SIPLah' }
const status = ref('semua')
watch(() => route.query.status, (s) => { if (PILIHAN[s]) status.value = s }, { immediate: true })
const bulan = ref('')
const menurut = ref('transaksi')
const jenis = ref('')
const cari = ref('')
const tanpaPajak = ref(false)
const satuTransaksi = computed(() => String(route.query.transaksi || ''))
const namaTransaksi = computed(() => belanja.daftar.find((b) => b.id === satuTransaksi.value)?.nama_pekerjaan || 'Satu transaksi')
const lepasTransaksi = () => router.replace('/pajak/terutang')
const adaSaring = computed(() => status.value !== 'semua' || !!jenis.value || bulan.value !== '')
function semuakan() { status.value = 'semua'; jenis.value = ''; bulan.value = '' }

const kewajiban = computed(() => pajakBulan(kas.kewajiban, bulan.value, menurut.value))
const perJenis = computed(() => ringkasJenis(kewajiban.value))
const baris = computed(() => pajakPerTransaksi(belanja.daftar, kas.kewajiban, satuTransaksi.value ? { id: satuTransaksi.value } : { bulan: bulan.value, menurut: menurut.value, status: status.value, jenis: jenis.value, cari: cari.value, tanpaPajak: tanpaPajak.value }))
const { tampil, sisa, lagi } = useBertahap(baris, () => [status.value, bulan.value, jenis.value, cari.value, satuTransaksi.value], 25)
const totalBaris = computed(() => ({ jumlah: baris.value.reduce((s, r) => s + r.jumlah, 0), pajak: baris.value.reduce((s, r) => s + r.pajak.reduce((n, p) => n + p.nilai, 0), 0), belum: baris.value.reduce((s, r) => s + r.belum, 0) }))
const statistik = computed(() => {
  const daftar = jenis.value ? kewajiban.value.filter((p) => p.jenis === jenis.value) : kewajiban.value
  const j = jumlahStatus(daftar), lewat = daftar.filter((p) => p.cara !== 'mitra' && p.status === 'terutang' && jatuhTempo(p) < keIso()).length
  return [
    { judul: 'Belum dibayar', nilai: rupiahRingkas(j.belum), ikon: 'CircleAlert', nada: j.belum ? 'bahaya' : 'sukses', sub: `${j.n.belum} pajak${lewat ? ` · ${lewat} terlambat` : ''}`, ringkas: true, kunci: 'belum' },
    { judul: 'Belum ada bukti', nilai: rupiahRingkas(j.tanpa_bukti), ikon: 'FileX', nada: 'peringatan', sub: `${j.n.tanpa_bukti} tanpa NTPN`, ringkas: true, kunci: 'tanpa_bukti' },
    { judul: 'Sudah dibayar', nilai: rupiahRingkas(j.sudah), ikon: 'CircleCheck', nada: j.belum ? 'sukses' : 'tosca', sub: `${j.n.sudah} pajak`, ringkas: true, kunci: 'sudah' },
    { judul: 'Dibayar SIPLah', nilai: rupiahRingkas(j.siplah), ikon: 'ShoppingBag', nada: 'langit', sub: `${j.n.siplah} pajak · bukti invoice`, ringkas: true, kunci: 'siplah' },
  ]
})
const klikStat = (k) => { status.value = status.value === k.kunci ? 'semua' : k.kunci }
// Transaksi berpajak yang belum lunas: pajaknya baru menjadi tagihan setelah tanggal lunas diisi
const menunggu = computed(() => (!['semua', 'belum'].includes(status.value) || bulan.value !== '' ? [] : belanja.daftar.filter((b) => b.status !== 'lunas' && (!satuTransaksi.value || b.id === satuTransaksi.value)
  && (b.pajak || []).some((p) => p.nilai && p.cara !== 'mitra' && (!jenis.value || p.jenis === jenis.value)) && (!cari.value.trim() || b.nama_pekerjaan.toLowerCase().includes(cari.value.trim().toLowerCase())))))

const namaKeg = (r) => (r.kegiatan.length ? rkas.nama.kegiatan(r.kegiatan[0]) || r.kegiatan[0] : 'Belum tertaut RKAS') + (r.kegiatan.length > 1 ? ` +${r.kegiatan.length - 1}` : '')
const namaRek = (r) => (r.rekening.length ? rkas.nama.rekening(r.rekening[0]) || r.rekening[0] : '—') + (r.rekening.length > 1 ? ` +${r.rekening.length - 1}` : '')

/* ---------- Dokumen (arsip transaksi, dokumen SIPLah, dan setoran jadi satu) ---------- */
const dokumen = computed(() => {
  const b = new Map(belanja.daftar.map((x) => [x.id, x]))
  return new Map(baris.value.filter((r) => r.pajak.length).map((r) => {
    const d = dokPajakTransaksi(b.get(r.id), kas.setoran), sendiri = r.pajak.filter((p) => p.st !== 'siplah'), mitra = r.pajak.filter((p) => p.st === 'siplah')
    const lunas = sendiri.length > 0 && !r.belum, chip = []
    const tambah = (label, daftar, { wajib = lunas, tanda = false } = {}) => { const f = daftar.at(-1); if (f || tanda || wajib) chip.push({ label, f, ada: !!f || tanda }) }
    if (sendiri.length) {
      tambah('E-Billing', d.ebilling); tambah('Bukti bayar', d.bukti_bayar)
      if (sendiri.some((p) => !['PPN', 'PPh 22'].includes(p.jenis))) tambah('Bupot', d.bupot, { tanda: sendiri.some((p) => p.no_bupot) })
    }
    if (mitra.length) tambah('Invoice', mitra.map((p) => p.bukti_mitra).filter(Boolean), { wajib: true })
    if (r.pajak.some((p) => p.jenis === 'PPN')) tambah('Faktur', d.faktur, { wajib: true })
    return [r.id, chip]
  }))
})
const lihat = ref(null)
const preview = (c, r) => { lihat.value = { ...c.f, judul: `${c.label} · ${r.uraian}` } }
// Satu kode billing untuk beberapa transaksi
const banyakTransaksi = computed(() => new Map(kas.setoran.map((s) => [s.id, new Set((s.butir || []).map((x) => x.id_belanja)).size])))
const bersama = (p) => banyakTransaksi.value.get(p.id_setoran) || 1
function seberkas(p) {
  if (!p.ntpn && !p.kode_billing) { form.value = { setoran: kas.setoran.find((s) => s.id === p.id_setoran) }; return }
  if (satuTransaksi.value) lepasTransaksi()
  semuakan(); cari.value = p.ntpn || p.kode_billing
}

/* ---------- Catat setoran ---------- */
const bisa = computed(() => auth.bisa('belanja'))
const form = ref(null) // { kewajiban } | { setoran }
const belumDari = (id) => kas.kewajiban.filter((p) => p.id_belanja === id && p.cara !== 'mitra' && p.status === 'terutang')
const setoranDari = (r, tanpaBukti = false) => { const p = r.pajak.find((x) => x.id_setoran && (!tanpaBukti || !x.berbukti)); return p ? kas.setoran.find((s) => s.id === p.id_setoran) || null : null }
function tindakan(r) {
  if (bisa.value && r.belum) return { label: 'Catat setoran', ikon: 'Landmark', kelas: 'tombol-utama', jalan: () => { form.value = { kewajiban: belumDari(r.id) } } }
  const kurang = bisa.value && setoranDari(r, true)
  if (kurang) return { label: 'Lengkapi bukti', ikon: 'Upload', kelas: 'tombol bg-amber-500 text-white hover:bg-amber-600', jalan: () => { form.value = { setoran: kurang } } }
  const s = bisa.value && setoranDari(r)
  if (s) return { label: 'Setoran', ikon: 'ScanEye', kelas: 'tombol-garis', jalan: () => { form.value = { setoran: s } } }
  return { label: 'Transaksi', ikon: 'ExternalLink', kelas: 'tombol-garis', jalan: () => router.push(`/belanja/lihat/${r.id}`) }
}
const pilih = ref(new Set())
const bisaPilih = (p) => bisa.value && p.st === 'belum'
function toggle(p) { const s = new Set(pilih.value); s.has(p.id) ? s.delete(p.id) : s.add(p.id); pilih.value = s }
const terpilih = computed(() => kas.kewajiban.filter((p) => pilih.value.has(p.id) && p.status === 'terutang'))
const bisaDipilih = computed(() => baris.value.flatMap((r) => r.pajak.filter(bisaPilih)))
const pilihSemua = () => { pilih.value = new Set(bisaDipilih.value.map((p) => p.id)) }
// Dari rincian belanja: ?transaksi=<id>&catat=1 → formulirnya langsung terbuka
watch([() => route.query.catat, () => kas.memuat, () => kas.kewajiban.length], () => {
  if (!route.query.catat || kas.memuat || form.value || !kas.kewajiban.length) return
  const belum = belumDari(satuTransaksi.value), tanpa = kas.kewajiban.find((p) => p.id_belanja === satuTransaksi.value && p.id_setoran && !p.berbukti)
  if (belum.length) form.value = { kewajiban: belum }
  else if (tanpa) form.value = { setoran: kas.setoran.find((s) => s.id === tanpa.id_setoran) }
  router.replace({ path: '/pajak/terutang', query: { transaksi: satuTransaksi.value } })
}, { immediate: true })
const asisten = ref(null)
const bukaPajak = (id) => { form.value = null; asisten.value = belanja.daftar.find((b) => b.id === id) || null }
const bacaBerkas = ref(false)
const salinNtpn = ref(false)
const rekap = ref(false)

/* ---------- Selaras dengan "Pajak yang dikenakan" di belanja ---------- */
const belumSama = computed(() => pajakBelumSama(belanja.daftar))
const lepas = computed(() => { const sama = new Set(belumSama.value.map((b) => b.id)); return setoranLepas(kas.kewajiban, kas.setoran).filter((x) => !sama.has(x.butir.id_belanja)) })
const bukaSelaras = ref(false)
const menyamakan = ref(false)
const teksPajak = (d) => (d || []).filter((p) => p.nilai > 0).map((p) => `${p.jenis} ${rupiah(p.nilai)}`).join(', ') || 'tanpa pajak'
async function samakan() {
  menyamakan.value = true
  try {
    const daftar = [...belumSama.value]
    for (const b of daftar) { const pajak = susunPajak(b); await ubahBelanjaKas(b, { pajak }, `Pajak disamakan dengan centang di belanja: ${teksPajak(pajak)}`); belanja.ganti({ ...b, pajak }) }
    notif.kabari(`${daftar.length} transaksi disamakan.`)
  } catch (e) { notif.kabari(e.message, 'galat') } finally { menyamakan.value = false }
}
// PPN belum dibayar yang beda Rp1 dengan ARKAS (pembulatan). Yang sudah disetor dibiarkan sesuai bukti bayarnya.
const bedaArkas = computed(() => (kas.aturan?.batas?.bulat_ppn === 'faktur' ? [] : kas.kewajiban.filter((p) => p.status === 'terutang' && bedaBulat(p, p.nilai_arkas))))
async function ikutiArkas() {
  const daftar = [...bedaArkas.value]
  if (!(await konfirmasi(`Samakan ${daftar.length} PPN dengan ARKAS & SIMAKDA? Masing-masing berubah Rp1. Bila faktur pajak dari toko sudah terbit dengan angka lama, biarkan sesuai fakturnya.`, { judul: 'Samakan dengan ARKAS', ya: 'Samakan', nada: 'info' }))) return
  menyamakan.value = true
  try {
    for (const p of daftar) {
      const b = belanja.daftar.find((x) => x.id === p.id_belanja)
      if (!b) continue
      const ubah = { pajak: b.pajak.map((x) => (idPajak(b.id, x) === p.id ? { ...x, nilai: p.nilai_arkas } : x)) }
      if (!b.pajak_manual) ubah.pajak_nilai = { ...(b.pajak_nilai || {}), [p.kunci]: p.nilai_arkas }
      await ubahBelanjaKas(b, ubah, `PPN ${rupiah(p.nilai)} disamakan dengan ARKAS menjadi ${rupiah(p.nilai_arkas)}`)
      belanja.ganti({ ...b, ...ubah })
    }
    notif.kabari(`${daftar.length} PPN sudah sama dengan ARKAS.`)
  } catch (e) { notif.kabari(e.message, 'galat') } finally { menyamakan.value = false }
}

async function excel() {
  const label = bulan.value === '' ? `TA ${kas.tahun}` : `${NAMA_BULAN[bulan.value]} ${kas.tahun}`
  const isi = baris.value.flatMap((r) => (r.pajak.length ? r.pajak : [null]).map((p, i) => ({ r, p, i })))
  try {
    await eksporExcel({ judul: `Status Pajak ${label}`, namaBerkas: `Status Pajak ${label}`, baris: isi, warnaBaris: (x) => (x.p?.st === 'belum' ? 'FEE2E2' : null), kolom: [
      { judul: 'BNU', lebar: 12, nilai: (x) => x.r.bnu }, { judul: 'Tanggal', lebar: 12, jenis: 'tanggal', nilai: (x) => x.r.tanggal }, { judul: 'Transaksi', lebar: 50, nilai: (x) => x.r.uraian }, { judul: 'Penyedia/Penerima', lebar: 28, nilai: (x) => x.r.pihak }, { judul: 'Kegiatan', lebar: 34, nilai: (x) => namaKeg(x.r) }, { judul: 'Rekening Belanja', lebar: 32, nilai: (x) => namaRek(x.r) },
      { judul: 'Dibelanjakan', lebar: 15, jenis: 'uang', nilai: (x) => (x.i ? null : x.r.jumlah) }, { judul: 'Jenis Pajak', lebar: 11, nilai: (x) => x.p?.jenis || '-' }, { judul: 'Pajak', lebar: 14, jenis: 'uang', nilai: (x) => x.p?.nilai || 0 },
      { judul: 'Status', lebar: 16, nilai: (x) => (x.p ? STATUS_PAJAK[x.p.st].label : 'Tanpa pajak') }, { judul: 'Tanggal Bayar', lebar: 13, jenis: 'tanggal', nilai: (x) => x.p?.tgl_setor || '' }, { judul: 'Kode Billing', lebar: 18, nilai: (x) => x.p?.kode_billing || '' }, { judul: 'NTPN', lebar: 20, nilai: (x) => x.p?.ntpn || '' }] })
  } catch (e) { notif.kabari(e.message, 'galat') }
}
</script>

<template>
  <div class="space-y-4">
    <GridStat :daftar="statistik" :memuat="kas.memuat" :aktif="(k) => k.kunci === status" @klik="klikStat" />

    <!-- Belum selaras dengan belanja -->
    <section v-if="!kas.memuat && (belumSama.length || lepas.length)" class="rounded-2xl border border-amber-300 bg-amber-50 p-3.5 dark:border-amber-800 dark:bg-amber-950/30">
      <button type="button" class="flex w-full items-center gap-3 text-left" :aria-expanded="bukaSelaras" @click="bukaSelaras = !bukaSelaras">
        <span class="grid h-9 w-9 shrink-0 place-items-center rounded-xl ikon-chip-peringatan"><Ikon nama="ArrowRightLeft" :ukuran="18" /></span>
        <span class="min-w-0 flex-1 text-sm"><b>{{ belumSama.length + lepas.length }} pajak belum selaras dengan belanja</b><span class="block truncate text-xs text-amber-900/80 dark:text-amber-200/80">{{ [belumSama.length && `${belumSama.length} centang belum tersimpan`, lepas.length && `${lepas.length} setoran tanpa pajak`].filter(Boolean).join(' · ') }}</span></span>
        <Ikon nama="ChevronDown" :ukuran="18" :class="['shrink-0 transition', bukaSelaras && 'rotate-180']" />
      </button>
      <div v-if="bukaSelaras" class="mt-3 space-y-2">
        <div v-for="b in belumSama" :key="b.id" class="rounded-xl bg-white p-3 text-sm dark:bg-slate-900">
          <RouterLink :to="`/belanja/lihat/${b.id}`" class="font-semibold hover:text-biru">{{ b.nama_pekerjaan }}</RouterLink>
          <p class="text-xs text-slate-500">Dicentang <b class="text-emerald-700 dark:text-emerald-300">{{ teksPajak(pajakTerpilih(b)) }}</b> · tersimpan <b class="text-rose-600">{{ teksPajak(b.pajak) }}</b></p>
        </div>
        <button v-if="belumSama.length && bisa" class="tombol-utama w-full justify-center sm:w-auto" :disabled="menyamakan" @click="samakan"><Ikon :nama="menyamakan ? 'RefreshCw' : 'CheckCheck'" :ukuran="17" :class="menyamakan && 'animate-spin'" /> Samakan dengan centang belanja</button>
        <div v-for="x in lepas" :key="x.setoran.id + x.butir.id_pajak" class="flex flex-wrap items-center gap-2 rounded-xl bg-white p-3 text-sm dark:bg-slate-900">
          <div class="min-w-0 flex-1"><p class="truncate font-semibold">{{ belanja.daftar.find((b) => b.id === x.butir.id_belanja)?.nama_pekerjaan || 'Transaksi sudah dihapus' }}</p>
            <p class="text-xs text-slate-500">Setoran {{ x.butir.jenis }} {{ rupiah(x.butir.nilai) }} · {{ tanggalPendek(x.setoran.tanggal) }} · {{ x.ganda ? `ganda, yang dipakai NTPN ${x.ganda.ntpn || '-'}` : 'pajaknya tidak ada di belanja' }}</p></div>
          <button v-if="bisa" class="tombol-garis px-3 py-1.5 text-xs" @click="form = { setoran: x.setoran }"><Ikon nama="ScanEye" :ukuran="15" class="text-biru" /> {{ x.ganda ? 'Buka & hapus' : 'Buka' }}</button>
        </div>
      </div>
    </section>

    <section v-if="!kas.memuat && bedaArkas.length && bisa" class="flex flex-wrap items-center gap-3 rounded-2xl border border-sky-200 bg-sky-50 p-3.5 dark:border-sky-900 dark:bg-sky-950/30">
      <span class="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-sky-100 text-sky-700 dark:bg-sky-900/50 dark:text-sky-200"><Ikon nama="Scale" :ukuran="18" /></span>
      <span class="min-w-0 flex-1 basis-56 text-sm"><b>{{ bedaArkas.length }} PPN belum dibayar beda Rp1 dengan ARKAS</b><span class="block text-xs text-slate-600 dark:text-slate-300">ARKAS dan SIMAKDA membuang angka di belakang koma.</span></span>
      <button type="button" class="tombol-garis" :disabled="menyamakan" @click="ikutiArkas"><Ikon :nama="menyamakan ? 'RefreshCw' : 'CheckCheck'" :ukuran="16" :class="['text-sky-600', menyamakan && 'animate-spin']" /> Samakan</button>
    </section>

    <!-- Pajak apa saja -->
    <section v-if="perJenis.length" class="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5" aria-label="Per jenis pajak" data-tur="status-pajak-jenis">
      <button v-for="j in perJenis" :key="j.jenis" type="button" :aria-pressed="jenis === j.jenis" @click="jenis = jenis === j.jenis ? '' : j.jenis"
              :class="['rounded-2xl border bg-white p-3 text-left transition hover:-translate-y-0.5 dark:bg-slate-900', jenis === j.jenis ? 'border-biru ring-2 ring-blue-100 dark:ring-blue-400/20' : 'border-slate-200 dark:border-slate-700']">
        <span class="flex items-center justify-between gap-2"><span :class="['lencana', WARNA_PAJAK[j.jenis]]">{{ j.jenis }}</span><Ikon :nama="j.belum ? 'CircleAlert' : 'CircleCheck'" :ukuran="16" :class="j.belum ? 'text-rose-500' : 'text-emerald-500'" /></span>
        <span :class="['angka mt-2 block text-base font-extrabold', j.belum ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400']">{{ j.belum ? rupiah(j.belum) : 'Lunas' }}</span>
        <span class="block text-[11px] text-slate-500">{{ j.belum ? `${j.jumlahBelum} belum dibayar · ` : '' }}{{ j.wajib ? `dari ${rupiah(j.wajib)}` : `SIPLah ${rupiah(j.siplah)}` }}</span>
      </button>
    </section>

    <div class="kartu space-y-2 p-3">
      <div class="flex flex-wrap items-center gap-2">
        <div class="relative min-w-[13rem] flex-1 basis-full lg:basis-0"><Ikon nama="Search" :ukuran="17" class="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input v-model="cari" class="masukan pl-9" placeholder="Cari transaksi, penyedia, BNU, nominal, NTPN…" aria-label="Cari pajak" /></div>
        <select v-model="status" class="masukan w-auto flex-1 py-2.5 sm:flex-none" aria-label="Status"><option v-for="(l, k) in PILIHAN" :key="k" :value="k">{{ l }}</option></select>
        <select v-model="bulan" class="masukan w-auto flex-1 py-2.5 sm:flex-none" aria-label="Bulan"><option value="">Setahun</option><option v-for="(n, i) in NAMA_BULAN" :key="n" :value="i">{{ n }}</option></select>
        <select v-if="bulan !== ''" v-model="menurut" class="masukan w-auto flex-1 py-2.5 sm:flex-none" aria-label="Bulan menurut"><option value="transaksi">Tanggal transaksi</option><option value="bayar">Tanggal bayar pajak</option></select>
        <label class="flex items-center gap-2 px-1 py-2 text-sm"><input v-model="tanpaPajak" type="checkbox" class="h-4 w-4 accent-[#1A56DB]" :disabled="status !== 'semua' || !!jenis" /> Belanja tanpa pajak</label>
      </div>
      <div class="grid grid-cols-2 gap-2 border-t border-slate-100 pt-2 sm:flex sm:flex-wrap dark:border-slate-800">
        <button v-if="bisa" class="tombol-utama col-span-2 justify-center" data-tur="pajak-baca" @click="bacaBerkas = true"><Ikon nama="ScanSearch" :ukuran="17" /> Baca e-billing/NTPN</button>
        <button class="tombol-garis justify-center sm:ml-auto" @click="salinNtpn = true"><Ikon nama="Copy" :ukuran="17" class="text-[#22A08D]" /> Salin NTPN</button>
        <button class="tombol-garis justify-center" :disabled="!kas.kewajiban.length" @click="rekap = true"><Ikon nama="Files" :ukuran="17" class="text-violet-600" /> Rekap 1 PDF</button>
        <button class="tombol-garis justify-center" @click="excel"><Ikon nama="FileSpreadsheet" :ukuran="17" class="text-emerald-600" /> Excel</button>
        <RouterLink class="tombol-garis justify-center" :to="keCetak('arkas', 'pajak', bulan === '' ? 'tahun' : Number(bulan))" title="Cetak Buku Pembantu Pajak format ARKAS/SIMAKDA"><Ikon nama="Printer" :ukuran="17" class="text-biru" /> Cetak</RouterLink>
      </div>
    </div>
    <p v-if="satuTransaksi" class="flex items-center gap-2 text-sm"><span class="lencana max-w-full bg-blue-50 text-blue-800 dark:bg-blue-950/40 dark:text-blue-200"><Ikon nama="Filter" :ukuran="13" class="shrink-0" /> <span class="truncate">{{ namaTransaksi }}</span>
      <button type="button" class="ml-1 shrink-0" aria-label="Tampilkan semua transaksi" @click="lepasTransaksi"><Ikon nama="X" :ukuran="14" /></button></span></p>

    <div v-if="kas.memuat" class="kartu p-10 text-center text-sm text-slate-500"><Ikon nama="RefreshCw" class="inline animate-spin" /> Memuat pajak…</div>
    <div v-else-if="!baris.length && !menunggu.length" class="kartu flex flex-col items-center gap-3 p-10 text-center">
      <span class="grid h-14 w-14 place-items-center rounded-2xl ikon-chip-sukses"><Ikon nama="BadgeCheck" :ukuran="26" /></span>
      <p class="font-semibold">{{ status === 'belum' && !cari ? 'Semua pajak sudah dibayar.' : 'Tidak ada yang cocok.' }}</p>
      <button v-if="cari && adaSaring" type="button" class="tombol-garis" @click="semuakan"><Ikon nama="Search" :ukuran="16" class="text-biru" /> Cari di semua pajak</button>
      <p v-else-if="cari || satuTransaksi" class="text-sm text-slate-500">Pajaknya mungkin belum dicentang di belanja.</p>
    </div>
    <div v-else-if="baris.length" class="kartu overflow-hidden" data-tur="status-pajak-daftar">
      <!-- Layar lebar: susunan kolom BKU ARKAS -->
      <div class="hidden overflow-x-auto xl:block">
        <table class="w-full text-sm">
          <thead class="bg-slate-50 text-left text-xs text-slate-600 dark:bg-slate-800/60 dark:text-slate-300"><tr>
            <th class="px-3 py-3">BNU</th><th class="px-3 py-3">Tanggal</th><th class="px-3 py-3">Transaksi & kegiatan</th><th class="hidden px-3 py-3 2xl:table-cell">Rekening belanja</th><th class="px-3 py-3 text-right">Dibelanjakan</th><th class="px-3 py-3">Pajak</th><th class="px-3 py-3" />
          </tr></thead>
          <tbody class="divide-y divide-slate-100 dark:divide-slate-800">
            <tr v-for="r in tampil" :key="r.id" :class="['align-top', r.belum ? 'bg-rose-50/60 dark:bg-rose-950/20' : 'hover:bg-slate-50 dark:hover:bg-slate-800/40']">
              <td :class="['kode whitespace-nowrap border-l-4 px-3 py-3 text-xs', r.belum ? 'border-l-rose-500' : r.pajak.length ? 'border-l-emerald-400' : 'border-l-transparent']">{{ r.bnu || '—' }}</td>
              <td class="whitespace-nowrap px-3 py-3 text-slate-600 dark:text-slate-300">{{ tanggalPendek(r.tanggal) }}</td>
              <td class="min-w-[15rem] px-3 py-3 2xl:max-w-[26rem]"><RouterLink :to="`/belanja/lihat/${r.id}`" class="line-clamp-2 font-semibold hover:text-biru">{{ r.uraian }}</RouterLink><span class="mt-0.5 line-clamp-1 text-xs text-slate-500">{{ [r.pihak, namaKeg(r)].filter(Boolean).join(' · ') }}</span></td>
              <td class="hidden min-w-[10rem] max-w-[13rem] px-3 py-3 text-xs 2xl:table-cell"><span class="line-clamp-2">{{ namaRek(r) }}</span><span class="text-slate-500">{{ r.tunai ? 'Tunai' : 'Non tunai' }}</span></td>
              <td class="angka whitespace-nowrap px-3 py-3 text-right">{{ rupiah(r.jumlah) }}</td>
              <td class="w-[19rem] min-w-[17rem] px-3 py-3">
                <span v-if="!r.pajak.length" class="text-slate-400">Rp0</span>
                <ButirPajak v-for="p in r.pajak" :key="p.id" :p="p" class="[&+&]:mt-2" :bisa-pilih="bisaPilih(p)" :dipilih="pilih.has(p.id)" :bersama="bersama(p)" @pilih="toggle(p)" @seberkas="seberkas(p)" />
                <span v-if="dokumen.get(r.id)?.length" class="mt-1.5 flex flex-wrap gap-1">
                  <template v-for="c in dokumen.get(r.id)" :key="c.label"><button v-if="c.f" type="button" class="chip-dok bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:text-emerald-300" :title="`Lihat ${c.label}`" @click="preview(c, r)"><Ikon nama="ScanEye" :ukuran="12" /> {{ c.label }}</button>
                    <span v-else :class="['chip-dok', c.ada ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300' : 'bg-slate-100 text-slate-500 dark:bg-slate-800']"><Ikon :nama="c.ada ? 'Check' : 'Minus'" :ukuran="11" /> {{ c.label }}</span></template></span>
              </td>
              <td class="px-3 py-3 text-right">
                <template v-for="t in [tindakan(r)]" :key="t.label"><button type="button" :class="[t.kelas, 'whitespace-nowrap px-3 py-1.5 text-xs']" @click="t.jalan"><Ikon :nama="t.ikon" :ukuran="15" /> {{ t.label }}</button></template>
                <button v-if="bisa" type="button" class="ml-auto mt-1.5 flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-slate-500 hover:bg-slate-100 hover:text-biru dark:hover:bg-slate-800" :aria-label="`Ubah pajak ${r.uraian}`" @click="bukaPajak(r.id)"><Ikon nama="Percent" :ukuran="13" /> Ubah pajak</button>
              </td>
            </tr>
          </tbody>
          <tfoot class="bg-slate-50 font-bold dark:bg-slate-800/60"><tr><td colspan="3" class="px-3 py-3">Jumlah · {{ baris.length }} transaksi</td><td class="hidden 2xl:table-cell" /><td class="angka whitespace-nowrap px-3 py-3 text-right">{{ rupiah(totalBaris.jumlah) }}</td><td colspan="2" class="px-3 py-3"><span class="angka">{{ rupiah(totalBaris.pajak) }}</span> · belum dibayar <span :class="['angka', totalBaris.belum ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600']">{{ rupiah(totalBaris.belum) }}</span></td></tr></tfoot>
        </table>
      </div>
      <!-- HP & tablet -->
      <div class="divide-y divide-slate-100 xl:hidden dark:divide-slate-800">
        <article v-for="r in tampil" :key="r.id" :class="['border-l-4 p-3.5', r.belum ? 'border-l-rose-500 bg-rose-50/60 dark:bg-rose-950/20' : r.pajak.length ? 'border-l-emerald-400' : 'border-l-transparent']">
          <RouterLink :to="`/belanja/lihat/${r.id}`" class="line-clamp-2 text-sm font-semibold">{{ r.uraian }}</RouterLink>
          <p class="mt-0.5 text-xs text-slate-500">{{ [r.bnu, tanggalPendek(r.tanggal), r.pihak, rupiah(r.jumlah)].filter(Boolean).join(' · ') }}</p>
          <ButirPajak v-for="p in r.pajak" :key="p.id" :p="p" class="mt-2" :bisa-pilih="bisaPilih(p)" :dipilih="pilih.has(p.id)" :bersama="bersama(p)" @pilih="toggle(p)" @seberkas="seberkas(p)" />
          <p v-if="dokumen.get(r.id)?.length" class="mt-2 flex flex-wrap gap-1">
            <template v-for="c in dokumen.get(r.id)" :key="c.label"><button v-if="c.f" type="button" class="chip-dok bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300" @click="preview(c, r)"><Ikon nama="ScanEye" :ukuran="12" /> {{ c.label }}</button>
              <span v-else :class="['chip-dok', c.ada ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300' : 'bg-slate-100 text-slate-500 dark:bg-slate-800']"><Ikon :nama="c.ada ? 'Check' : 'Minus'" :ukuran="11" /> {{ c.label }}</span></template></p>
          <div v-if="r.pajak.length" class="mt-3 flex items-center gap-2">
            <template v-for="t in [tindakan(r)]" :key="t.label"><button type="button" :class="[t.kelas, 'flex-1 justify-center py-2 text-xs']" @click="t.jalan"><Ikon :nama="t.ikon" :ukuran="15" /> {{ t.label }}</button></template>
            <button v-if="bisa" type="button" class="tombol-garis px-3 py-2 text-xs" :aria-label="`Ubah pajak ${r.uraian}`" @click="bukaPajak(r.id)"><Ikon nama="Percent" :ukuran="15" class="text-biru" /></button>
          </div>
        </article>
        <p class="flex justify-between p-3.5 text-sm font-bold"><span>Belum dibayar</span><span :class="['angka', totalBaris.belum ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600']">{{ rupiah(totalBaris.belum) }}</span></p>
      </div>
      <PemuatBertahap :sisa="sisa" @lagi="lagi" />
    </div>

    <section v-if="!kas.memuat && menunggu.length" class="kartu divide-y divide-slate-100 dark:divide-slate-800">
      <p class="flex items-center gap-2 p-3.5 text-sm font-bold"><Ikon nama="Hourglass" :ukuran="16" class="text-amber-500" /> {{ menunggu.length }} transaksi belum lunas <span class="font-normal text-slate-500">· pajaknya ditagih setelah lunas</span></p>
      <div v-for="b in menunggu" :key="b.id" class="flex flex-wrap items-baseline justify-between gap-x-3 px-3.5 py-2.5 text-sm"><RouterLink :to="`/belanja/lihat/${b.id}`" class="min-w-0 flex-1 basis-60 font-semibold hover:text-biru">{{ b.nama_pekerjaan }}</RouterLink><span class="text-xs text-slate-500">{{ teksPajak((b.pajak || []).filter((p) => p.cara !== 'mitra')) }}</span></div>
    </section>

    <div v-if="terpilih.length" class="sticky bottom-20 z-20 lg:bottom-4">
      <div class="bilah-melayang flex flex-wrap items-center gap-3 p-3">
        <span class="grid h-10 w-10 place-items-center rounded-xl ikon-chip"><Ikon nama="Landmark" :ukuran="19" /></span>
        <div class="min-w-0 flex-1"><p class="text-sm font-bold">{{ terpilih.length }} pajak dipilih</p><p class="angka text-xs text-slate-500">{{ rupiah(terpilih.reduce((s, p) => s + p.nilai, 0)) }} · satu kode billing</p></div>
        <button v-if="terpilih.length < bisaDipilih.length" class="tombol-garis bg-white dark:bg-slate-900" @click="pilihSemua"><Ikon nama="CopyCheck" :ukuran="16" class="text-biru" /> Semua</button>
        <button class="tombol-garis bg-white dark:bg-slate-900" @click="pilih = new Set()">Batal</button>
        <button class="tombol-utama" @click="form = { kewajiban: terpilih }"><Ikon nama="Landmark" :ukuran="17" /> Catat setoran</button>
      </div>
    </div>

    <FormSetoran v-if="form" :key="form.setoran?.id || 'baru'" v-bind="form" @tutup="form = null" @tersimpan="pilih = new Set()" @pajak="bukaPajak" />
    <AsistenPajak v-if="asisten" :belanja="asisten" @tutup="asisten = null" />
    <PratinjauDrive v-if="lihat" :berkas="lihat" :judul="lihat.judul" @tutup="lihat = null" />
    <SalinNtpn v-if="salinNtpn" @tutup="salinNtpn = false" @baca="salinNtpn = false; bacaBerkas = true" />
    <BacaBuktiPajak v-if="bacaBerkas" @tutup="bacaBerkas = false" @tersimpan="pilih = new Set()" />
    <RekapBuktiPajak v-if="rekap" :tahun="kas.tahun" @tutup="rekap = false" />
  </div>
</template>

<style scoped>
.chip-dok { display: inline-flex; align-items: center; gap: 0.25rem; border-radius: 0.375rem; padding: 0.125rem 0.375rem; font-size: 11px; font-weight: 600; white-space: nowrap; }
</style>
