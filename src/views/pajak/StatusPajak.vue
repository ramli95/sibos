<script setup>
// Status pajak per transaksi, mengikuti daftar BKU ARKAS: yang belum dibayar berwarna merah, yang sudah dibayar hijau, lengkap dengan jenis pajaknya.
// Hanya tampilan; cetakannya tetap susunan ARKAS/SIMAKDA di Pusat Cetak.
import { ref, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { useKas } from '@/stores/kas'
import { useBelanja } from '@/stores/belanja'
import { useRkas } from '@/stores/rkas'
import { useAuth } from '@/stores/auth'
import { useNotifikasi } from '@/stores/notifikasi'
import { WARNA_PAJAK } from '@/config/pajak'
import { keCetak } from '@/config/pusatCetak'
import { jatuhTempo } from '@/utils/pajak'
import { pajakPerTransaksi, jumlahStatus, ringkasJenis } from '@/utils/statusPajak'
import { rupiah, rupiahRingkas, tanggalPendek, keIso, NAMA_BULAN } from '@/utils/format'
import { eksporExcel } from '@/utils/excel'
import Ikon from '@/components/Ikon.vue'
import GridStat from '@/components/GridStat.vue'
import TombolSalin from '@/components/TombolSalin.vue'
import FormSetoran from '@/components/pajak/FormSetoran.vue'
import AsistenPajak from './AsistenPajak.vue'

const kas = useKas()
const belanja = useBelanja()
const rkas = useRkas()
const auth = useAuth()
const notif = useNotifikasi()
const router = useRouter()
onMounted(() => rkas.muat()) // nama kegiatan & rekening

const STATUS = {
  belum: { label: 'Belum dibayar', ikon: 'CircleAlert', teks: 'text-rose-600 dark:text-rose-400' },
  sudah: { label: 'Sudah dibayar', ikon: 'CircleCheck', teks: 'text-emerald-600 dark:text-emerald-400' },
  siplah: { label: 'Dibayar SIPLah', ikon: 'ShoppingBag', teks: 'text-sky-700 dark:text-sky-300' },
}
const bulan = ref('')
const status = ref('semua')
const jenis = ref('')
const cari = ref('')
const tanpaPajak = ref(false)

const kewajiban = computed(() => (bulan.value === '' ? kas.kewajiban : kas.kewajiban.filter((p) => Number(String(p.tgl_pungut).slice(5, 7)) === Number(bulan.value) + 1)))
const jumlah = computed(() => jumlahStatus(jenis.value ? kewajiban.value.filter((p) => p.jenis === jenis.value) : kewajiban.value))
const perJenis = computed(() => ringkasJenis(kewajiban.value))
const baris = computed(() => pajakPerTransaksi(belanja.daftar, kas.kewajiban, { bulan: bulan.value, status: status.value, jenis: jenis.value, cari: cari.value, tanpaPajak: tanpaPajak.value }))
const totalBaris = computed(() => ({ jumlah: baris.value.reduce((s, r) => s + r.jumlah, 0), belum: baris.value.reduce((s, r) => s + r.belum, 0) }))
const statistik = computed(() => {
  const n = (st) => pajakPerTransaksi(belanja.daftar, kas.kewajiban, { bulan: bulan.value, status: st, jenis: jenis.value }).reduce((s, r) => s + r.pajak.length, 0), j = jumlah.value
  return [
    { judul: 'Belum dibayar', nilai: rupiahRingkas(j.belum), ikon: 'CircleAlert', nada: j.belum ? 'bahaya' : 'sukses', sub: `${n('belum')} pajak`, ringkas: true, kunci: 'belum' },
    { judul: 'Sudah dibayar', nilai: rupiahRingkas(j.sudah), ikon: 'CircleCheck', nada: 'sukses', sub: `${n('sudah')} pajak`, ringkas: true, kunci: 'sudah' },
    { judul: 'Harus dibayar sekolah', nilai: rupiahRingkas(j.wajib), ikon: 'ReceiptText', nada: 'kuning', sub: 'Sudah + belum dibayar', ringkas: true, kunci: 'semua' },
    { judul: 'Dibayar SIPLah', nilai: rupiahRingkas(j.siplah), ikon: 'ShoppingBag', nada: 'langit', sub: `${n('siplah')} pajak`, ringkas: true, kunci: 'siplah' },
  ]
})

const hariIni = keIso()
const ket = (p) => (p.st === 'belum' ? `paling lambat ${tanggalPendek(jatuhTempo(p))}` : [tanggalPendek(p.tgl_setor), p.st === 'sudah' && !p.berbukti && 'belum ada bukti'].filter(Boolean).join(' · '))
const namaKeg = (r) => (r.kegiatan.length ? rkas.nama.kegiatan(r.kegiatan[0]) || r.kegiatan[0] : 'Belum tertaut RKAS') + (r.kegiatan.length > 1 ? ` +${r.kegiatan.length - 1}` : '')
const namaRek = (r) => (r.rekening.length ? rkas.nama.rekening(r.rekening[0]) || r.rekening[0] : '—') + (r.rekening.length > 1 ? ` +${r.rekening.length - 1}` : '')

/* ---------- Tindakan ---------- */
const bisa = computed(() => auth.bisa('belanja'))
const form = ref(null) // { kewajiban } | { setoran }
const belumDari = (r) => kas.kewajiban.filter((p) => p.id_belanja === r.id && p.status === 'terutang')
const setoranDari = (r) => { const p = r.pajak.find((x) => x.id_setoran); return p ? kas.setoran.find((s) => s.id === p.id_setoran) : null }
const bayar = (r) => { form.value = { kewajiban: belumDari(r) } }
const lihat = (r) => { const s = bisa.value && setoranDari(r); if (s) form.value = { setoran: s }; else router.push(`/belanja/lihat/${r.id}`) }
const asisten = ref(null)
const bukaPajak = (id) => { form.value = null; asisten.value = belanja.daftar.find((b) => b.id === id) || null }

async function excel() {
  const label = bulan.value === '' ? `TA ${kas.tahun}` : `${NAMA_BULAN[bulan.value]} ${kas.tahun}`
  const isi = baris.value.flatMap((r) => (r.pajak.length ? r.pajak : [null]).map((p, i) => ({ r, p, i })))
  try {
    await eksporExcel({ judul: `Status Pajak ${label}`, namaBerkas: `Status Pajak ${label}`, baris: isi, warnaBaris: (x) => (x.p?.st === 'belum' ? 'FEE2E2' : null), kolom: [
      { judul: 'BNU', lebar: 12, nilai: (x) => x.r.bnu }, { judul: 'Tanggal', lebar: 12, jenis: 'tanggal', nilai: (x) => x.r.tanggal }, { judul: 'Transaksi', lebar: 50, nilai: (x) => x.r.uraian }, { judul: 'Kegiatan', lebar: 34, nilai: (x) => namaKeg(x.r) }, { judul: 'Rekening Belanja', lebar: 32, nilai: (x) => namaRek(x.r) },
      { judul: 'Dibelanjakan', lebar: 15, jenis: 'uang', nilai: (x) => (x.i ? null : x.r.jumlah) }, { judul: 'Jenis Pajak', lebar: 11, nilai: (x) => x.p?.jenis || '-' }, { judul: 'Pajak', lebar: 14, jenis: 'uang', nilai: (x) => x.p?.nilai || 0 },
      { judul: 'Status', lebar: 16, nilai: (x) => (x.p ? STATUS[x.p.st].label : 'Tanpa pajak') }, { judul: 'Tanggal Bayar', lebar: 13, jenis: 'tanggal', nilai: (x) => x.p?.tgl_setor || '' }, { judul: 'NTPN', lebar: 20, nilai: (x) => x.p?.ntpn || '' }] })
  } catch (e) { notif.kabari(e.message, 'galat') }
}
</script>

<template>
  <div class="space-y-4">
    <GridStat :daftar="statistik" :memuat="kas.memuat" :aktif="(k) => k.kunci === status" @klik="(k) => (status = k.kunci)" />

    <!-- Pajak apa saja -->
    <section v-if="perJenis.length" class="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5" aria-label="Per jenis pajak" data-tur="status-pajak-jenis">
      <button v-for="j in perJenis" :key="j.jenis" type="button" :aria-pressed="jenis === j.jenis" @click="jenis = jenis === j.jenis ? '' : j.jenis"
              :class="['rounded-2xl border bg-white p-3 text-left transition hover:-translate-y-0.5 dark:bg-slate-900', jenis === j.jenis ? 'border-biru ring-2 ring-blue-100 dark:ring-blue-400/20' : 'border-slate-200 dark:border-slate-700']">
        <span class="flex items-center justify-between gap-2"><span :class="['lencana', WARNA_PAJAK[j.jenis]]">{{ j.jenis }}</span><Ikon :nama="j.belum ? 'CircleAlert' : 'CircleCheck'" :ukuran="16" :class="j.belum ? 'text-rose-500' : 'text-emerald-500'" /></span>
        <span :class="['angka mt-2 block text-base font-extrabold', j.belum ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400']">{{ j.belum ? rupiah(j.belum) : 'Lunas' }}</span>
        <span class="block text-[11px] text-slate-500">{{ j.belum ? `${j.jumlahBelum} belum dibayar · ` : '' }}{{ j.wajib ? `dari ${rupiah(j.wajib)}` : `SIPLah ${rupiah(j.siplah)}` }}</span>
      </button>
    </section>

    <div class="kartu flex flex-wrap items-center gap-2 p-3">
      <div class="relative min-w-[13rem] flex-1"><Ikon nama="Search" :ukuran="17" class="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input v-model="cari" class="masukan pl-9" placeholder="Cari transaksi, BNU, nominal, NTPN…" aria-label="Cari" /></div>
      <select v-model="bulan" class="masukan w-auto py-2.5" aria-label="Bulan"><option value="">Setahun</option><option v-for="(n, i) in NAMA_BULAN" :key="n" :value="i">{{ n }}</option></select>
      <select v-model="status" class="masukan w-auto py-2.5" aria-label="Status"><option value="semua">Semua status</option><option v-for="(s, k) in STATUS" :key="k" :value="k">{{ s.label }}</option></select>
      <label class="flex items-center gap-2 rounded-xl px-2 py-2 text-sm"><input v-model="tanpaPajak" type="checkbox" class="h-4 w-4 accent-[#1A56DB]" :disabled="status !== 'semua' || !!jenis" /> Belanja tanpa pajak</label>
      <div class="ml-auto flex gap-2">
        <button class="tombol-garis" @click="excel"><Ikon nama="FileSpreadsheet" :ukuran="17" class="text-emerald-600" /> <span class="hidden sm:inline">Excel</span></button>
        <RouterLink class="tombol-garis" :to="keCetak('arkas', 'pajak', bulan === '' ? 'tahun' : Number(bulan))" title="Cetak Buku Pembantu Pajak format ARKAS/SIMAKDA"><Ikon nama="Printer" :ukuran="17" class="text-biru" /> <span class="hidden sm:inline">Cetak</span></RouterLink>
      </div>
    </div>

    <div v-if="kas.memuat" class="kartu p-10 text-center text-sm text-slate-500"><Ikon nama="RefreshCw" class="inline animate-spin" /> Memuat pajak…</div>
    <div v-else-if="!baris.length" class="kartu flex flex-col items-center gap-3 p-10 text-center">
      <span class="grid h-14 w-14 place-items-center rounded-2xl ikon-chip-sukses"><Ikon nama="BadgeCheck" :ukuran="26" /></span>
      <p class="font-semibold">{{ status === 'belum' && !cari ? 'Semua pajak sudah dibayar.' : 'Tidak ada yang cocok.' }}</p>
    </div>
    <div v-else class="kartu overflow-hidden" data-tur="status-pajak-daftar">
      <!-- Layar lebar: susunan kolom BKU ARKAS -->
      <div class="hidden overflow-x-auto lg:block">
        <table class="w-full text-sm">
          <thead class="bg-slate-50 text-left text-xs text-slate-600 dark:bg-slate-800/60 dark:text-slate-300"><tr>
            <th class="px-3 py-3">BNU</th><th class="px-3 py-3">Tanggal</th><th class="px-3 py-3">Transaksi & kegiatan</th><th class="px-3 py-3">Rekening belanja</th><th class="px-3 py-3 text-right">Dibelanjakan</th><th class="px-3 py-3">Pajak</th><th class="px-3 py-3" />
          </tr></thead>
          <tbody class="divide-y divide-slate-100 dark:divide-slate-800">
            <tr v-for="r in baris" :key="r.id" :class="['align-top', r.belum ? 'bg-rose-50/60 dark:bg-rose-950/20' : 'hover:bg-slate-50 dark:hover:bg-slate-800/40']">
              <td :class="['kode whitespace-nowrap border-l-4 px-3 py-3 text-xs', r.belum ? 'border-l-rose-500' : r.pajak.length ? 'border-l-emerald-400' : 'border-l-transparent']">{{ r.bnu || '—' }}</td>
              <td class="whitespace-nowrap px-3 py-3 text-slate-600 dark:text-slate-300">{{ tanggalPendek(r.tanggal) }}</td>
              <td class="max-w-[26rem] px-3 py-3"><RouterLink :to="`/belanja/lihat/${r.id}`" class="line-clamp-2 font-semibold hover:text-biru">{{ r.uraian }}</RouterLink><span class="mt-0.5 line-clamp-1 text-xs text-slate-500">{{ namaKeg(r) }}</span></td>
              <td class="max-w-[13rem] px-3 py-3 text-xs"><span class="line-clamp-2">{{ namaRek(r) }}</span><span class="text-slate-500">{{ r.tunai ? 'Tunai' : 'Non tunai' }}</span></td>
              <td class="angka whitespace-nowrap px-3 py-3 text-right">{{ rupiah(r.jumlah) }}</td>
              <td class="min-w-[17rem] px-3 py-3">
                <span v-if="!r.pajak.length" class="text-slate-400">Rp0</span>
                <div v-for="p in r.pajak" :key="p.id" class="flex items-start gap-2 [&+&]:mt-2">
                  <span :class="['lencana mt-0.5 min-w-[3.75rem] shrink-0 justify-center whitespace-nowrap', WARNA_PAJAK[p.jenis]]">{{ p.jenis }}</span>
                  <span class="min-w-0"><b :class="['angka', STATUS[p.st].teks]">{{ rupiah(p.nilai) }}</b>
                    <span class="flex flex-wrap items-center gap-x-1 text-xs"><Ikon :nama="STATUS[p.st].ikon" :ukuran="13" :class="STATUS[p.st].teks" /><span :class="['font-semibold', STATUS[p.st].teks]">{{ STATUS[p.st].label }}</span>
                      <span :class="p.st === 'belum' && jatuhTempo(p) < hariIni ? 'font-semibold text-rose-600 dark:text-rose-400' : 'text-slate-500'">{{ ket(p) }}{{ p.st === 'belum' && jatuhTempo(p) < hariIni ? ' (terlambat)' : '' }}</span><TombolSalin v-if="p.ntpn" :teks="p.ntpn" nama="NTPN" /></span></span>
                </div>
              </td>
              <td class="px-3 py-3 text-right">
                <button v-if="bisa && r.belum" type="button" class="tombol-utama whitespace-nowrap px-3 py-1.5 text-xs" @click="bayar(r)"><Ikon nama="Landmark" :ukuran="15" /> Catat setoran</button>
                <button v-else type="button" class="tombol-garis whitespace-nowrap px-3 py-1.5 text-xs" @click="lihat(r)"><Ikon nama="ScanEye" :ukuran="15" class="text-biru" /> Lihat</button>
              </td>
            </tr>
          </tbody>
          <tfoot class="bg-slate-50 font-bold dark:bg-slate-800/60"><tr><td colspan="4" class="px-3 py-3">Jumlah · {{ baris.length }} transaksi</td><td class="angka whitespace-nowrap px-3 py-3 text-right">{{ rupiah(totalBaris.jumlah) }}</td><td colspan="2" class="px-3 py-3">Belum dibayar <span :class="['angka', totalBaris.belum ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600']">{{ rupiah(totalBaris.belum) }}</span></td></tr></tfoot>
        </table>
      </div>
      <!-- HP -->
      <div class="divide-y divide-slate-100 lg:hidden dark:divide-slate-800">
        <article v-for="r in baris" :key="r.id" :class="['border-l-4 p-3.5', r.belum ? 'border-l-rose-500 bg-rose-50/60 dark:bg-rose-950/20' : r.pajak.length ? 'border-l-emerald-400' : 'border-l-transparent']">
          <RouterLink :to="`/belanja/lihat/${r.id}`" class="line-clamp-2 text-sm font-semibold">{{ r.uraian }}</RouterLink>
          <p class="mt-0.5 text-xs text-slate-500">{{ [r.bnu, tanggalPendek(r.tanggal), rupiah(r.jumlah)].filter(Boolean).join(' · ') }}</p>
          <div v-for="p in r.pajak" :key="p.id" class="mt-2 flex items-center gap-2 text-sm"><span :class="['lencana shrink-0', WARNA_PAJAK[p.jenis]]">{{ p.jenis }}</span><span class="min-w-0 flex-1 text-xs"><span :class="['font-semibold', STATUS[p.st].teks]">{{ STATUS[p.st].label }}</span> <span class="text-slate-500">{{ ket(p) }}</span></span><b :class="['angka shrink-0', STATUS[p.st].teks]">{{ rupiah(p.nilai) }}</b></div>
          <button v-if="bisa && r.belum" type="button" class="tombol-utama mt-3 w-full justify-center py-2 text-xs" @click="bayar(r)"><Ikon nama="Landmark" :ukuran="15" /> Catat setoran</button>
        </article>
        <p class="flex justify-between p-3.5 text-sm font-bold"><span>Belum dibayar</span><span :class="['angka', totalBaris.belum ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600']">{{ rupiah(totalBaris.belum) }}</span></p>
      </div>
    </div>

    <FormSetoran v-if="form" :key="form.setoran?.id || 'baru'" v-bind="form" @tutup="form = null" @tersimpan="form = null" @pajak="bukaPajak" />
    <AsistenPajak v-if="asisten" :belanja="asisten" @tutup="asisten = null" />
  </div>
</template>
