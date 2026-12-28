<script setup>
// Pajak Terutang = daftar tagihan pajak. Pajak yang dicentang di belanja (setelah lunas) masuk di sini sebagai "Belum dibayar",
// dan pindah ke "Sudah dibayar" begitu setorannya dicatat. Bukti diunggah langsung dari barisnya.
import { ref, computed, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useKas } from '@/stores/kas'
import { useBelanja } from '@/stores/belanja'
import { useAuth } from '@/stores/auth'
import { useNotifikasi } from '@/stores/notifikasi'
import { ubahBelanjaKas } from '@/services/kas'
import { bedaBulat, idPajak, jatuhTempo, kelompokPajak, pajakBelumSama, pajakTerpilih, setoranLepas, susunPajak } from '@/utils/pajak'
import { konfirmasi } from '@/utils/konfirmasi'
import { dokPajakTransaksi } from '@/utils/dokPajak'
import { WARNA_PAJAK, CARA_PAJAK } from '@/config/pajak'
import { rupiah, rupiahRingkas, tanggalPendek, NAMA_BULAN, keIso, dariIso } from '@/utils/format'
import Ikon from '@/components/Ikon.vue'
import GridStat from '@/components/GridStat.vue'
import PilihTampilan from '@/components/PilihTampilan.vue'
import TombolSalin from '@/components/TombolSalin.vue'
import AsistenPajak from './AsistenPajak.vue'
import FormSetoran from '@/components/pajak/FormSetoran.vue'
import BacaBuktiPajak from '@/components/pajak/BacaBuktiPajak.vue'

const kas = useKas()
const belanja = useBelanja()
const auth = useAuth()
const notif = useNotifikasi()
const route = useRoute()
const router = useRouter()

const KELOMPOK = {
  belum: { label: 'Belum dibayar', lencana: 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300' },
  tanpa_bukti: { label: 'Belum ada bukti', lencana: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300' },
  lunas: { label: 'Sudah dibayar', lencana: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300' },
  siplah: { label: 'Dipotong SIPLah', lencana: 'bg-sky-100 text-sky-700 dark:bg-sky-900/40 dark:text-sky-300' },
}
const status = ref('belum')
const jenis = ref('')
const bulan = ref('')
const cari = ref('')
const tampilan = ref('baris')
const semua = computed(() => kas.kewajiban.map((p) => ({ ...p, kelompok: kelompokPajak(p) })))
const satuTransaksi = computed(() => (route.query.transaksi ? String(route.query.transaksi) : ''))
const namaTransaksi = computed(() => belanja.daftar.find((b) => b.id === satuTransaksi.value)?.nama_pekerjaan || '')
const lepasSaringan = () => router.replace('/pajak/terutang')
// Mencari nama transaksi berlaku untuk semua status, supaya pajaknya selalu ketemu
const lintas = computed(() => !!cari.value.trim() || !!satuTransaksi.value)
const hasil = computed(() => {
  const q = cari.value.trim().toLowerCase(), angka = q.replace(/\D/g, '')
  return semua.value.filter((p) => (lintas.value || status.value === 'semua' || p.kelompok === status.value)
    && (!satuTransaksi.value || p.id_belanja === satuTransaksi.value)
    && (!jenis.value || p.jenis === jenis.value) && (bulan.value === '' || dariIso(p.tgl_pungut)?.getMonth() === Number(bulan.value))
    && (!q || [p.uraian, p.pihak, p.ntpn, p.kode_billing, p.bnu].some((v) => String(v || '').toLowerCase().includes(q)) || (angka.length > 3 && String(p.nilai).includes(angka))))
})
const jml = (a) => a.reduce((s, p) => s + p.nilai, 0)
const hariIni = keIso()
// Transaksi berpajak yang belum lunas: pajaknya baru menjadi tagihan setelah tanggal lunas diisi
const menunggu = computed(() => (status.value !== 'belum' && !lintas.value ? [] : belanja.daftar.filter((b) => b.status !== 'lunas' && (!satuTransaksi.value || b.id === satuTransaksi.value) && (b.pajak || []).some((p) => p.nilai && p.cara !== 'mitra')
  && (!cari.value.trim() || b.nama_pekerjaan.toLowerCase().includes(cari.value.trim().toLowerCase())))))

const statistik = computed(() => {
  const g = (k) => semua.value.filter((p) => p.kelompok === k)
  const belum = g('belum'), tanpa = g('tanpa_bukti'), lunas = g('lunas'), mitra = g('siplah')
  const lewat = belum.filter((p) => jatuhTempo(p) < hariIni).length
  return [
    { judul: 'Belum dibayar', nilai: rupiahRingkas(jml(belum)), ikon: 'TriangleAlert', nada: belum.length ? 'bahaya' : 'sukses', sub: `${belum.length} pajak${lewat ? ` · ${lewat} terlambat` : ''}`, ringkas: true, kunci: 'belum' },
    { judul: 'Belum ada bukti', nilai: rupiahRingkas(jml(tanpa)), ikon: 'FileX', nada: 'peringatan', sub: `${tanpa.length} tanpa NTPN`, ringkas: true, kunci: 'tanpa_bukti' },
    { judul: 'Sudah dibayar', nilai: rupiahRingkas(jml(lunas)), ikon: 'BadgeCheck', nada: 'sukses', sub: `${lunas.length} pajak berbukti`, ringkas: true, kunci: 'lunas' },
    { judul: 'Dipotong SIPLah', nilai: rupiahRingkas(jml(mitra)), ikon: 'ShoppingBag', nada: 'langit', sub: `${mitra.length} pajak · bukti invoice`, ringkas: true, kunci: 'siplah' },
  ]
})
function klikStat(k) { status.value = k.kunci; pilih.value = new Set() }

/* ---------- Dokumen tiap pajak (gabungan arsip transaksi, dokumen SIPLah, dan setoran) ---------- */
const dokumen = computed(() => {
  const peta = new Map(), b = new Map(belanja.daftar.map((x) => [x.id, x]))
  hasil.value.forEach((p) => { if (!peta.has(p.id_belanja)) peta.set(p.id_belanja, dokPajakTransaksi(b.get(p.id_belanja), kas.setoran)) })
  return peta
})
function chipDok(p) {
  const d = dokumen.value.get(p.id_belanja) || {}, ada = (k) => (d[k] || []).length > 0
  if (p.kelompok === 'siplah') return [{ label: 'Invoice', ada: p.berbukti }, ...(p.jenis === 'PPN' ? [{ label: 'Faktur', ada: ada('faktur') }] : [])]
  return [{ label: 'E-Billing', ada: ada('ebilling') }, { label: 'Bukti bayar', ada: ada('bukti_bayar') }, p.jenis === 'PPN' ? { label: 'Faktur', ada: ada('faktur') } : p.jenis === 'PPh 22' ? null : { label: 'Bupot', ada: ada('bupot') || !!p.no_bupot }].filter(Boolean)
}

/* ---------- Catat setoran ---------- */
const bisa = computed(() => auth.bisa('belanja'))
const pilih = ref(new Set())
const bisaPilih = (p) => bisa.value && p.kelompok === 'belum'
function toggle(p) { const s = new Set(pilih.value); s.has(p.id) ? s.delete(p.id) : s.add(p.id); pilih.value = s }
const terpilih = computed(() => semua.value.filter((p) => pilih.value.has(p.id)))
function pilihSemua() { pilih.value = new Set(hasil.value.filter(bisaPilih).map((p) => p.id)) }
const form = ref(null) // { kewajiban } | { setoran }
const buka = (p) => {
  if (p.kelompok === 'siplah' || !bisa.value) return router.push(`/belanja/lihat/${p.id_belanja}`)
  form.value = p.id_setoran ? { setoran: kas.setoran.find((s) => s.id === p.id_setoran) } : { kewajiban: [p] }
}
const TOMBOL = { belum: ['Catat setoran', 'Landmark', 'tombol-utama'], tanpa_bukti: ['Lengkapi bukti', 'Upload', 'tombol bg-amber-500 text-white hover:bg-amber-600'], lunas: ['Lihat', 'ScanEye', 'tombol-garis'], siplah: ['Transaksi', 'ExternalLink', 'tombol-garis'] }
// Dari rincian belanja: ?transaksi=<id>&catat=1 → formulirnya langsung terbuka
watch([() => route.query.catat, () => kas.memuat, () => semua.value.length], () => {
  if (!route.query.catat || kas.memuat || form.value) return
  const p = semua.value.filter((x) => x.id_belanja === satuTransaksi.value && ['belum', 'tanpa_bukti'].includes(x.kelompok))
  if (!semua.value.length) return
  if (p.length === 1) buka(p[0])
  router.replace({ path: '/pajak/terutang', query: { transaksi: satuTransaksi.value } })
}, { immediate: true })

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
const asisten = ref(null)
const bukaPajak = (id) => { form.value = null; asisten.value = belanja.daftar.find((b) => b.id === id) || null }
const bacaBerkas = ref(false)
</script>

<template>
  <div class="space-y-5">
    <GridStat :daftar="statistik" :memuat="kas.memuat" :aktif="(k) => !lintas && k.kunci === status" @klik="klikStat" />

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

    <div class="kartu flex flex-wrap items-center gap-2 p-3">
      <div class="relative w-full"><Ikon nama="Search" :ukuran="17" class="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input v-model="cari" class="masukan pl-9" placeholder="Cari transaksi, penyedia, nominal, NTPN…" aria-label="Cari pajak" /></div>
      <select v-model="status" class="masukan w-auto py-2.5" aria-label="Status" :disabled="lintas" @change="pilih = new Set()"><option v-for="(k, n) in KELOMPOK" :key="n" :value="n">{{ k.label }}</option><option value="semua">Semua</option></select>
      <select v-model="jenis" class="masukan w-auto py-2.5" aria-label="Jenis pajak"><option value="">Semua jenis</option><option v-for="j in ['PPN', 'PPh 21', 'PPh 22', 'PPh 23', 'PPh 4(2)']" :key="j">{{ j }}</option></select>
      <select v-model="bulan" class="masukan w-auto py-2.5" aria-label="Bulan"><option value="">Semua bulan</option><option v-for="(n, i) in NAMA_BULAN" :key="n" :value="i">{{ n }}</option></select>
      <PilihTampilan v-model="tampilan" kunci="pajakTerutang" />
      <button v-if="hasil.some(bisaPilih)" class="tombol-garis" title="Pilih semua yang belum dibayar" @click="pilihSemua"><Ikon nama="CopyCheck" :ukuran="17" class="text-biru" /> <span class="hidden sm:inline">Pilih semua</span></button>
      <button v-if="bisa" class="tombol-utama w-full sm:ml-auto sm:w-auto" data-tur="pajak-baca" @click="bacaBerkas = true"><Ikon nama="ScanSearch" :ukuran="17" /> Baca e-billing/NTPN</button>
    </div>
    <p v-if="satuTransaksi" class="flex items-center gap-2 text-sm"><span class="lencana max-w-full bg-blue-50 text-blue-800 dark:bg-blue-950/40 dark:text-blue-200"><Ikon nama="Filter" :ukuran="13" class="shrink-0" /> <span class="truncate">{{ namaTransaksi || 'Satu transaksi' }}</span>
      <button type="button" class="ml-1 shrink-0" aria-label="Tampilkan semua transaksi" @click="lepasSaringan"><Ikon nama="X" :ukuran="14" /></button></span></p>
    <p v-else-if="lintas && hasil.length" class="text-xs text-slate-500">{{ hasil.length }} pajak ditemukan di semua status.</p>

    <div v-if="kas.memuat" class="kartu p-10 text-center text-sm text-slate-500"><Ikon nama="RefreshCw" class="inline animate-spin" /> Memuat pajak…</div>
    <div v-else-if="!hasil.length && !menunggu.length" class="kartu flex flex-col items-center gap-3 p-10 text-center">
      <span class="grid h-14 w-14 place-items-center rounded-2xl ikon-chip-sukses"><Ikon nama="BadgeCheck" :ukuran="26" /></span>
      <p class="font-semibold">{{ status === 'belum' && !lintas ? 'Semua pajak sudah dibayar.' : 'Tidak ada pajak yang cocok.' }}</p>
      <p v-if="lintas" class="text-sm text-slate-500">Pajaknya mungkin belum dicentang di belanja.</p>
    </div>
    <div v-else :class="tampilan === 'kartu' ? 'grid gap-3 sm:grid-cols-2 xl:grid-cols-3' : 'kartu divide-y divide-slate-100 dark:divide-slate-800'">
      <article v-for="p in hasil" :key="p.id" :class="['flex gap-3', tampilan === 'kartu' ? 'kartu flex-col p-4' : 'flex-wrap items-start p-3.5 sm:flex-nowrap']">
        <div class="flex min-w-0 flex-1 items-start gap-3" :class="tampilan !== 'kartu' && 'basis-full sm:basis-auto'">
          <button v-if="bisaPilih(p)" type="button" :aria-label="`Pilih ${p.jenis} ${p.uraian}`" :aria-pressed="pilih.has(p.id)" @click="toggle(p)"
                  :class="['mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-md border-2 transition', pilih.has(p.id) ? 'border-biru bg-biru text-white' : 'border-slate-300 dark:border-slate-600']">
            <Ikon v-if="pilih.has(p.id)" nama="Check" :ukuran="14" />
          </button>
          <span v-else :class="['grid h-7 w-7 shrink-0 place-items-center rounded-lg', { tanpa_bukti: 'ikon-chip-peringatan', lunas: 'ikon-chip-sukses', siplah: 'ikon-chip' }[p.kelompok]]"><Ikon :nama="{ tanpa_bukti: 'FileX', lunas: 'BadgeCheck', siplah: 'ShoppingBag' }[p.kelompok] || 'ReceiptText'" :ukuran="15" /></span>
          <div class="min-w-0 flex-1">
            <button type="button" class="line-clamp-2 text-left text-sm font-semibold hover:text-biru" @click="buka(p)">{{ p.uraian }}</button>
            <p class="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-slate-500"><span :class="['lencana', WARNA_PAJAK[p.jenis]]">{{ p.jenis }}{{ p.tarif != null ? ` · ${String(p.tarif).replace('.', ',')}%` : '' }}</span>
              <span v-if="lintas || status === 'semua'" :class="['lencana', KELOMPOK[p.kelompok].lencana]">{{ KELOMPOK[p.kelompok].label }}</span>
              <span>{{ [p.bnu, tanggalPendek(p.tgl_pungut), p.pihak, p.kelompok !== 'siplah' && p.cara === 'luar' ? 'ditanggung sekolah' : CARA_PAJAK[p.cara]?.label?.toLowerCase()].filter(Boolean).join(' · ') }}</span></p>
            <p v-if="p.kelompok === 'belum'" :class="['mt-1 text-xs font-semibold', jatuhTempo(p) < hariIni ? 'text-rose-600' : 'text-amber-600']"><Ikon nama="Clock" :ukuran="12" class="inline" /> Jatuh tempo {{ tanggalPendek(jatuhTempo(p)) }}{{ jatuhTempo(p) < hariIni ? ' — terlambat' : '' }}</p>
            <p v-else class="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-slate-500">{{ p.kelompok === 'siplah' ? 'Dibayar SIPLah' : 'Disetor' }} {{ tanggalPendek(p.tgl_setor) }}<TombolSalin v-if="p.ntpn" label="NTPN" :teks="p.ntpn" nama="NTPN" />
              <span v-if="p.nilai_setor != null && p.nilai_setor !== p.nilai" class="font-semibold text-amber-700 dark:text-amber-300">disetor {{ rupiah(p.nilai_setor) }}</span><span v-if="p.kelompok !== 'siplah' && bedaBulat(p, p.nilai_arkas)">di ARKAS {{ rupiah(p.nilai_arkas) }}</span></p>
            <p class="mt-1.5 flex flex-wrap gap-1"><span v-for="c in chipDok(p)" :key="c.label" :class="['inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-semibold', c.ada ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300' : 'bg-slate-100 text-slate-500 dark:bg-slate-800']"><Ikon :nama="c.ada ? 'Check' : 'Minus'" :ukuran="11" /> {{ c.label }}</span></p>
          </div>
        </div>
        <div :class="['flex shrink-0 items-center gap-2', tampilan === 'kartu' ? 'mt-auto w-full border-t border-slate-100 pt-3 dark:border-slate-800' : 'w-full justify-between pl-9 sm:w-auto sm:flex-col sm:items-end sm:pl-0']">
          <p :class="['angka text-base font-bold', tampilan === 'kartu' && 'flex-1']">{{ rupiah(p.nilai) }}</p>
          <div class="flex items-center gap-1">
            <button v-if="bisa" type="button" class="grid h-8 w-8 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-biru dark:hover:bg-slate-800" title="Ubah pajak" :aria-label="`Ubah pajak ${p.uraian}`" @click="bukaPajak(p.id_belanja)"><Ikon nama="Percent" :ukuran="16" /></button>
            <RouterLink v-if="p.kelompok !== 'siplah'" :to="`/belanja/lihat/${p.id_belanja}`" class="grid h-8 w-8 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-biru dark:hover:bg-slate-800" title="Buka transaksi" :aria-label="`Buka transaksi ${p.uraian}`"><Ikon nama="ExternalLink" :ukuran="16" /></RouterLink>
            <button v-if="bisa || p.kelompok === 'siplah'" type="button" :class="[TOMBOL[p.kelompok][2], 'whitespace-nowrap px-3 py-1.5 text-xs']" @click="buka(p)"><Ikon :nama="TOMBOL[p.kelompok][1]" :ukuran="15" /> {{ TOMBOL[p.kelompok][0] }}</button>
          </div>
        </div>
      </article>
      <article v-for="b in menunggu" :key="`m-${b.id}`" :class="['flex items-start gap-3 text-sm', tampilan === 'kartu' ? 'kartu p-4' : 'p-3.5']">
        <span class="grid h-7 w-7 shrink-0 place-items-center rounded-lg ikon-chip"><Ikon nama="Hourglass" :ukuran="15" /></span>
        <div class="min-w-0 flex-1"><RouterLink :to="`/belanja/lihat/${b.id}`" class="line-clamp-2 font-semibold hover:text-biru">{{ b.nama_pekerjaan }}</RouterLink>
          <p class="text-xs text-slate-500">{{ teksPajak((b.pajak || []).filter((p) => p.cara !== 'mitra')) }} · menunggu transaksi lunas</p></div>
      </article>
    </div>

    <div v-if="pilih.size" class="sticky bottom-20 z-20 lg:bottom-4">
      <div class="bilah-melayang flex flex-wrap items-center gap-3 p-3">
        <span class="grid h-10 w-10 place-items-center rounded-xl ikon-chip"><Ikon nama="Landmark" :ukuran="19" /></span>
        <div class="min-w-0 flex-1"><p class="text-sm font-bold">{{ pilih.size }} pajak dipilih</p><p class="angka text-xs text-slate-500">{{ rupiah(jml(terpilih)) }} · satu kode billing</p></div>
        <button class="tombol-garis bg-white dark:bg-slate-900" @click="pilih = new Set()">Batal</button>
        <button class="tombol-utama" @click="form = { kewajiban: terpilih }"><Ikon nama="Landmark" :ukuran="17" /> Catat setoran</button>
      </div>
    </div>

    <FormSetoran v-if="form" :key="form.setoran?.id || 'baru'" v-bind="form" @tutup="form = null" @tersimpan="pilih = new Set()" @pajak="bukaPajak" />
    <AsistenPajak v-if="asisten" :belanja="asisten" @tutup="asisten = null" />
    <BacaBuktiPajak v-if="bacaBerkas" @tutup="bacaBerkas = false" @tersimpan="pilih = new Set()" />
  </div>
</template>
