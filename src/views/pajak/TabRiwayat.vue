<script setup>
// Riwayat Setoran: semua pajak yang sudah dibayar, dikenali dari NAMA TRANSAKSINYA — disetor sendiri (kode billing & NTPN)
// maupun yang dipotong SIPLah (buktinya invoice). Tampilan kartu atau baris.
import { ref, computed } from 'vue'
import { useRouter } from 'vue-router'
import { useKas } from '@/stores/kas'
import { useBelanja } from '@/stores/belanja'
import { useAuth } from '@/stores/auth'
import { riwayatSetoran } from '@/utils/dokPajak'
import { WARNA_PAJAK } from '@/config/pajak'
import { DOKUMEN_SETORAN, labelAsal } from '@/config/setoranPajak'
import { rupiah, rupiahRingkas, tanggalPendek, NAMA_BULAN, dariIso } from '@/utils/format'
import Ikon from '@/components/Ikon.vue'
import GridStat from '@/components/GridStat.vue'
import PilihTampilan from '@/components/PilihTampilan.vue'
import TombolSalin from '@/components/TombolSalin.vue'
import PratinjauDrive from '@/components/PratinjauDrive.vue'
import AsistenPajak from './AsistenPajak.vue'
import FormSetoran from '@/components/pajak/FormSetoran.vue'
import RekapBuktiPajak from '@/components/pajak/RekapBuktiPajak.vue'
import SalinNtpn from '@/components/pajak/SalinNtpn.vue'
import BacaBuktiPajak from '@/components/pajak/BacaBuktiPajak.vue'

const kas = useKas()
const belanja = useBelanja()
const auth = useAuth()
const router = useRouter()

const saring = ref('semua')
const jenis = ref('')
const bulan = ref('')
const cari = ref('')
const tampilan = ref('kartu')
const semua = computed(() => riwayatSetoran(kas.setoran, kas.kewajiban, belanja.daftar))
const hasil = computed(() => {
  const q = cari.value.trim().toLowerCase(), angka = q.replace(/\D/g, '')
  return semua.value.filter((r) => (saring.value === 'semua' || r.kelompok === saring.value) && (!jenis.value || r.jenis.includes(jenis.value))
    && (bulan.value === '' || dariIso(r.tanggal)?.getMonth() === Number(bulan.value))
    && (!q || [...r.transaksi.flatMap((t) => [t.nama, t.pihak, t.bnu]), r.ntpn, r.kode_billing, r.nomor].some((v) => String(v || '').toLowerCase().includes(q)) || (angka.length > 3 && String(r.total).includes(angka))))
})
const jml = (d) => d.reduce((s, r) => s + r.total, 0)
const statistik = computed(() => {
  const g = (k) => semua.value.filter((r) => r.kelompok === k), n = g('lunas'), t = g('tanpa_bukti'), m = g('siplah')
  return [
    { judul: 'Semua setoran', nilai: rupiahRingkas(jml(semua.value)), ikon: 'History', nada: 'primer', sub: `${semua.value.length} setoran`, ringkas: true, kunci: 'semua' },
    { judul: 'Ada NTPN/bukti', nilai: rupiahRingkas(jml(n)), ikon: 'BadgeCheck', nada: 'sukses', sub: `${n.length} setoran`, ringkas: true, kunci: 'lunas' },
    { judul: 'Belum ada bukti', nilai: rupiahRingkas(jml(t)), ikon: 'FileX', nada: 'peringatan', sub: `${t.length} setoran`, ringkas: true, kunci: 'tanpa_bukti' },
    { judul: 'Dipotong SIPLah', nilai: rupiahRingkas(jml(m)), ikon: 'ShoppingBag', nada: 'langit', sub: `${m.length} transaksi · bukti invoice`, ringkas: true, kunci: 'siplah' },
  ]
})
const LABEL = Object.fromEntries(DOKUMEN_SETORAN.map((d) => [d.kunci, d]))
const CHIP = { lunas: ['ikon-chip-sukses', 'BadgeCheck'], tanpa_bukti: ['ikon-chip-peringatan', 'FileX'], siplah: ['ikon-chip', 'ShoppingBag'] }
const daftarDok = (r) => (r.kelompok === 'siplah' ? [['bukti_bayar', 'Invoice'], ['faktur', 'Faktur Pajak']] : ['ebilling', 'bukti_bayar', ...(r.jenis.includes('PPN') ? ['faktur'] : []), ...(r.jenis.some((j) => !['PPN', 'PPh 22'].includes(j)) ? ['bupot'] : [])].map((k) => [k, LABEL[k].label]))
  .map(([k, label]) => ({ k, label, f: r.dokumen[k] || null })).filter((x) => x.f || r.kelompok !== 'siplah' || x.k === 'bukti_bayar')

const form = ref(null)
const asisten = ref(null)
const lihat = ref(null)
const rekap = ref(false)
const salin = ref(false)
const baca = ref(false)
function buka(r) { if (r.setoran && auth.bisa('belanja')) form.value = r.setoran; else router.push(`/belanja/lihat/${r.transaksi[0]?.id}`) }
const preview = (d, r) => { lihat.value = { ...d.f, judul: `${d.label} · ${r.transaksi[0]?.nama || ''}` } }
const bukaPajak = (id) => { form.value = null; asisten.value = belanja.daftar.find((b) => b.id === id) || null }
</script>

<template>
  <div class="space-y-5">
    <GridStat :daftar="statistik" :memuat="kas.memuat" :aktif="(k) => k.kunci === saring" @klik="(k) => (saring = k.kunci)" />

    <div class="kartu flex flex-wrap items-center gap-2 p-3">
      <div class="relative min-w-[12rem] flex-1"><Ikon nama="Search" :ukuran="17" class="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input v-model="cari" class="masukan pl-9" placeholder="Cari transaksi, penyedia, nominal, NTPN…" aria-label="Cari setoran" /></div>
      <select v-model="jenis" class="masukan w-auto py-2.5" aria-label="Jenis pajak"><option value="">Semua jenis</option><option v-for="j in ['PPN', 'PPh 21', 'PPh 22', 'PPh 23', 'PPh 4(2)']" :key="j">{{ j }}</option></select>
      <select v-model="bulan" class="masukan w-auto py-2.5" aria-label="Bulan setor"><option value="">Semua bulan</option><option v-for="(n, i) in NAMA_BULAN" :key="n" :value="i">{{ n }}</option></select>
      <PilihTampilan v-model="tampilan" kunci="riwayatPajak" />
      <div class="flex w-full flex-wrap gap-2 sm:ml-auto sm:w-auto">
        <button class="tombol-garis flex-1 px-3 sm:flex-none" @click="salin = true"><Ikon nama="Copy" :ukuran="17" class="text-[#22A08D]" /> Salin NTPN</button>
        <button class="tombol-utama flex-1 px-3 sm:flex-none" :disabled="!semua.length" @click="rekap = true"><Ikon nama="Files" :ukuran="17" /> Rekap 1 PDF</button>
      </div>
    </div>

    <div v-if="kas.memuat" class="kartu p-10 text-center text-sm text-slate-500"><Ikon nama="RefreshCw" class="inline animate-spin" /> Memuat setoran…</div>
    <div v-else-if="!hasil.length" class="kartu flex flex-col items-center gap-3 p-10 text-center">
      <span class="grid h-14 w-14 place-items-center rounded-2xl ikon-chip"><Ikon nama="History" :ukuran="26" /></span>
      <p class="font-semibold">{{ semua.length ? 'Tidak ada setoran yang cocok.' : 'Belum ada setoran.' }}</p>
      <RouterLink v-if="!semua.length" to="/pajak/terutang" class="tombol-garis"><Ikon nama="ReceiptText" :ukuran="17" class="text-biru" /> Pajak Terutang</RouterLink>
    </div>
    <div v-else :class="tampilan === 'kartu' ? 'grid gap-3 sm:grid-cols-2 xl:grid-cols-3' : 'kartu divide-y divide-slate-100 dark:divide-slate-800'">
      <article v-for="r in hasil" :key="r.id" :class="['flex gap-3', tampilan === 'kartu' ? 'kartu flex-col p-4' : 'flex-wrap items-start p-3.5 sm:flex-nowrap']">
        <div :class="['flex min-w-0 flex-1 items-start gap-3', tampilan !== 'kartu' && 'basis-full sm:basis-auto']">
          <span :class="['grid h-9 w-9 shrink-0 place-items-center rounded-xl', CHIP[r.kelompok][0]]"><Ikon :nama="CHIP[r.kelompok][1]" :ukuran="18" /></span>
          <div class="min-w-0 flex-1">
            <button type="button" class="line-clamp-2 text-left text-sm font-semibold leading-snug hover:text-biru" @click="buka(r)">{{ r.transaksi[0]?.nama || 'Transaksi sudah dihapus' }}</button>
            <p v-if="r.transaksi.length > 1" class="text-xs font-semibold text-biru" :title="r.transaksi.slice(1).map((t) => t.nama).join('\n')">+ {{ r.transaksi.length - 1 }} transaksi lain</p>
            <p class="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-slate-500"><span v-for="j in r.jenis" :key="j" :class="['lencana', WARNA_PAJAK[j]]">{{ j }}</span>
              <span>{{ [r.transaksi[0]?.bnu, tanggalPendek(r.tanggal), r.kelompok === 'siplah' ? r.nomor && `Invoice ${r.nomor}` : labelAsal(r.setoran?.dari || 'bank')].filter(Boolean).join(' · ') }}</span></p>
            <p v-if="r.kelompok !== 'siplah'" class="mt-1 text-xs"><TombolSalin v-if="r.ntpn" label="NTPN" :teks="r.ntpn" nama="NTPN" /><span v-else class="font-semibold text-amber-600">NTPN belum diisi</span><span v-if="r.kode_billing" class="kode block text-slate-500">Billing {{ r.kode_billing }}</span></p>
            <p class="mt-1.5 flex flex-wrap gap-1">
              <template v-for="d in daftarDok(r)" :key="d.k">
                <button v-if="d.f" type="button" class="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-1.5 py-0.5 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:text-emerald-300" :title="`Preview ${d.label}`" @click="preview(d, r)"><Ikon nama="ScanEye" :ukuran="12" /> {{ d.label }}</button>
                <span v-else class="inline-flex items-center gap-1 rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-semibold text-slate-500 dark:bg-slate-800"><Ikon nama="Minus" :ukuran="11" /> {{ d.label }}</span>
              </template></p>
          </div>
        </div>
        <div :class="['flex shrink-0 items-center gap-2', tampilan === 'kartu' ? 'mt-auto border-t border-slate-100 pt-3 dark:border-slate-800' : 'w-full justify-between pl-12 sm:w-auto sm:flex-col sm:items-end sm:pl-0']">
          <p :class="['angka text-base font-bold', tampilan === 'kartu' && 'flex-1']">{{ rupiah(r.total) }}</p>
          <button type="button" :class="['whitespace-nowrap px-3 py-1.5 text-xs', r.kelompok === 'tanpa_bukti' ? 'tombol bg-amber-500 text-white hover:bg-amber-600' : 'tombol-garis']" @click="buka(r)"><Ikon :nama="r.kelompok === 'siplah' ? 'ExternalLink' : r.kelompok === 'tanpa_bukti' ? 'Upload' : 'Pencil'" :ukuran="14" /> {{ r.kelompok === 'siplah' ? 'Transaksi' : r.kelompok === 'tanpa_bukti' ? 'Lengkapi bukti' : 'Ubah' }}</button>
        </div>
      </article>
    </div>

    <FormSetoran v-if="form" :key="form.id" :setoran="form" @tutup="form = null" @pajak="bukaPajak" />
    <AsistenPajak v-if="asisten" :belanja="asisten" @tutup="asisten = null" />
    <PratinjauDrive v-if="lihat" :berkas="lihat" :judul="lihat.judul" @tutup="lihat = null" />
    <SalinNtpn v-if="salin" @tutup="salin = false" @baca="salin = false; baca = true" />
    <BacaBuktiPajak v-if="baca" @tutup="baca = false" />
    <RekapBuktiPajak v-if="rekap" :tahun="kas.tahun" @tutup="rekap = false" />
  </div>
</template>
