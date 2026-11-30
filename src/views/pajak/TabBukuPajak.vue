<script setup>
// Buku Pembantu Pajak: penerimaan (pungut/potong) dan penyetoran per jenis pajak; tanggal pungut & setor terpisah.
import { ref, computed } from 'vue'
import { useKas } from '@/stores/kas'
import { useNotifikasi } from '@/stores/notifikasi'
import { bukuPajak, JENIS_KOLOM_PAJAK } from '@/utils/bku'
import { rupiah, rupiahRingkas, tanggalPendek, NAMA_BULAN, dariIso } from '@/utils/format'
import { eksporExcel } from '@/utils/excel'
import Ikon from '@/components/Ikon.vue'
import GridStat from '@/components/GridStat.vue'
import CetakBuku from '@/components/cetak/CetakBuku.vue'
import CetakSurat from '@/components/cetak/CetakSurat.vue'
import DokPajakArkas from '@/components/cetak/DokPajakArkas.vue'
import DokPajakSimakda from '@/components/cetak/DokPajakSimakda.vue'
import { rentangPeriode, kejadianPajak } from '@/utils/bku'
import { useRkas } from '@/stores/rkas'
import { useAuth } from '@/stores/auth'
import { muatSatu, simpanSatu } from '@/services/catatan'
import { onMounted, reactive } from 'vue'

const kas = useKas()
const rkas = useRkas()
const auth = useAuth()

/* ---------- Format resmi ARKAS & SIMAKDA (bulanan, tahap, tahunan) ---------- */
const resmi = reactive({ jenis: 'bulan', bulan: new Date().getMonth(), tahap: new Date().getMonth() < 6 ? 1 : 2 })
const rentang = computed(() => rentangPeriode({ ...resmi, tahun: kas.tahun }))
const dataResmi = computed(() => kejadianPajak(kas.kewajiban, rentang.value))
const BLN = NAMA_BULAN.map((n) => n.toUpperCase())
const tglBesar = (iso) => { const [y, m, d] = iso.split('-'); return `${d} ${BLN[Number(m) - 1]} ${y}` }
const judulArkas = computed(() => (resmi.jenis === 'bulan' ? `BULAN : ${BLN[resmi.bulan]} TAHUN : ${kas.tahun}` : resmi.jenis === 'tahap' ? `TAHAP ${resmi.tahap} (${tglBesar(rentang.value.dari)} S.D. ${tglBesar(rentang.value.sampai)}) TAHUN : ${kas.tahun}` : `TAHUN : ${kas.tahun}`))
const judulSimakda = computed(() => (resmi.jenis === 'bulan' ? `PERIODE : ${BLN[resmi.bulan]}` : `PERIODE : ${tglBesar(rentang.value.dari)} S.D. ${tglBesar(rentang.value.sampai)}`))
const sumberDana = computed(() => `BOSP Reguler${rkas.versiBerlaku?.jenis && rkas.versiBerlaku.jenis !== 'murni' ? ' ' + (rkas.versiBerlaku.jenis === 'perubahan' ? 'Perubahan' : 'Pergeseran') : ''}`)
const cetakResmi = ref('') // 'arkas' | 'simakda'
const KODE_AWAL = { PPN: '2110402', 'PPh 21': '', 'PPh 22': '', 'PPh 23': '2110314', 'PPh 4(2)': '' }
const kodeAkun = reactive({ ...KODE_AWAL })
const bukaKode = ref(false)
onMounted(async () => { rkas.muat().catch(() => {}); const x = await muatSatu('sekolah', 'kode_pajak_simakda').catch(() => null); if (x?.kode) Object.assign(kodeAkun, x.kode) })
async function simpanKode() { try { await simpanSatu('sekolah', 'kode_pajak_simakda', { kode: { ...kodeAkun } }, 'Mengubah kode akun pajak SIMAKDA'); notif.kabari('Kode akun pajak SIMAKDA disimpan.'); bukaKode.value = false } catch (e) { notif.kabari(e.message, 'galat') } }
const notif = useNotifikasi()
const bulan = ref('')
const mitra = ref(false)
const semua = computed(() => bukuPajak(kas.kewajiban, { termasukMitra: mitra.value }))
const awalBulan = computed(() => (bulan.value === '' ? null : `${kas.tahun}-${String(Number(bulan.value) + 1).padStart(2, '0')}-01`))
const saldoAwal = computed(() => (awalBulan.value ? semua.value.filter((r) => r.tanggal < awalBulan.value).reduce((s, r) => s + r.terima - r.setor, 0) : 0))
const baris = computed(() => (bulan.value === '' ? semua.value : semua.value.filter((r) => dariIso(r.tanggal)?.getMonth() === Number(bulan.value))))
const jml = (k) => baris.value.reduce((s, r) => s + (r[k] || 0), 0)
const saldoAkhir = computed(() => saldoAwal.value + jml('terima') - jml('setor'))
const statistik = computed(() => [
  { judul: 'Saldo awal', nilai: rupiahRingkas(saldoAwal.value), sub: rupiah(saldoAwal.value), ikon: 'PiggyBank', nada: 'gelap', ringkas: true },
  { judul: 'Diterima (pungut/potong)', nilai: rupiahRingkas(jml('terima')), sub: rupiah(jml('terima')), ikon: 'ArrowDownLeft', nada: 'primer', ringkas: true },
  { judul: 'Disetor', nilai: rupiahRingkas(jml('setor')), sub: rupiah(jml('setor')), ikon: 'ArrowUpRight', nada: 'primer', ringkas: true },
  { judul: 'Saldo pajak', nilai: rupiahRingkas(saldoAkhir.value), sub: rupiah(saldoAkhir.value), ikon: 'Scale', nada: saldoAkhir.value ? 'peringatan' : 'sukses', ringkas: true },
])

const periode = computed(() => (bulan.value === '' ? `Tahun Anggaran ${kas.tahun}` : `Bulan ${NAMA_BULAN[bulan.value]} ${kas.tahun}`))
const tglAkhir = computed(() => (bulan.value === '' ? `${kas.tahun}-12-31` : new Date(kas.tahun, Number(bulan.value) + 1, 0).toISOString().slice(0, 10)))
const kolomCetak = [
  { judul: 'Tanggal', nilai: (r) => tanggalPendek(r.tanggal), lebar: '2cm', rata: 'tengah' },
  { judul: 'No. Bukti', nilai: (r) => r.bnu, lebar: '2cm', kode: true },
  { judul: 'Uraian', nilai: (r) => r.uraian },
  ...JENIS_KOLOM_PAJAK.map((j) => ({ judul: j, nilai: (r) => r[j] || 0, lebar: '2cm', uang: true })),
  { judul: 'Penerimaan', nilai: (r) => r.terima, lebar: '2.4cm', uang: true, jumlah: true },
  { judul: 'Pengeluaran', nilai: (r) => r.setor, lebar: '2.4cm', uang: true, jumlah: true },
  { judul: 'Saldo', nilai: (r) => r.saldo, lebar: '2.4cm', uang: true },
]
const cetak = ref(false)
async function excel() {
  try {
    await eksporExcel({ judul: `Buku Pembantu Pajak ${periode.value}`, namaBerkas: `Buku Pembantu Pajak ${periode.value}`, baris: baris.value,
      kolom: kolomCetak.map((k) => ({ judul: k.judul, lebar: k.uang ? 16 : k.judul === 'Uraian' ? 60 : 14, nilai: k.nilai, jenis: k.uang ? 'uang' : 'teks' })) })
  } catch (e) { notif.kabari(e.message, 'galat') }
}
</script>

<template>
  <div class="space-y-5">
    <GridStat :daftar="statistik" :memuat="kas.memuat" :bisa-klik="false" />
    <div class="kartu flex flex-wrap items-center gap-2 p-3">
      <select v-model="bulan" class="masukan w-auto py-2.5" aria-label="Bulan"><option value="">Setahun</option><option v-for="(n, i) in NAMA_BULAN" :key="n" :value="i">{{ n }}</option></select>
      <label class="flex items-center gap-2 rounded-xl px-3 py-2 text-sm hover:bg-slate-50 dark:hover:bg-slate-800/50"><input v-model="mitra" type="checkbox" class="h-4 w-4 accent-[#1A56DB]" /> Tampilkan pajak SIPLah (terima-setor)</label>
      <div class="ml-auto flex gap-2">
        <button class="tombol-garis" @click="excel"><Ikon nama="FileSpreadsheet" :ukuran="17" class="text-emerald-600" /> <span class="hidden sm:inline">Excel</span></button>
        <button class="tombol-garis" @click="cetak = true"><Ikon nama="ScanEye" :ukuran="17" class="text-biru" /> <span class="hidden sm:inline">Preview</span></button>
      </div>
    </div>

    <!-- Format resmi ARKAS & SIMAKDA -->
    <section class="kartu space-y-3 p-4 sm:p-5">
      <h2 class="flex items-center gap-2 font-bold"><span class="grid h-8 w-8 place-items-center rounded-lg ikon-chip-kuning"><Ikon nama="FileStack" :ukuran="17" /></span> Format resmi ARKAS &amp; SIMAKDA</h2>
      <div class="flex flex-wrap items-center gap-2">
        <div class="flex rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
          <button v-for="[k, l] in [['bulan', 'Bulanan'], ['tahap', 'Tahap'], ['tahun', 'Tahunan']]" :key="k" type="button" :class="['rounded-lg px-3 py-1.5 text-sm font-semibold', resmi.jenis === k ? 'bg-white text-biru shadow dark:bg-slate-900 dark:text-blue-300' : 'text-slate-600 dark:text-slate-300']" @click="resmi.jenis = k">{{ l }}</button>
        </div>
        <select v-if="resmi.jenis === 'bulan'" v-model.number="resmi.bulan" class="masukan w-auto py-2" aria-label="Bulan buku pajak"><option v-for="(n, i) in NAMA_BULAN" :key="n" :value="i">{{ n }}</option></select>
        <select v-if="resmi.jenis === 'tahap'" v-model.number="resmi.tahap" class="masukan w-auto py-2" aria-label="Tahap buku pajak"><option :value="1">Tahap 1 (Januari–Juni)</option><option :value="2">Tahap 2 (Juli–Desember)</option></select>
        <span class="text-xs text-slate-500">{{ dataResmi.kejadian.length }} baris pajak</span>
      </div>
      <div class="grid gap-2 sm:grid-cols-2">
        <button type="button" class="flex items-center gap-3 rounded-xl border border-blue-200 bg-blue-50/60 p-3 text-left hover:border-biru dark:border-blue-900 dark:bg-blue-950/30" @click="cetakResmi = 'arkas'">
          <span class="grid h-10 w-10 place-items-center rounded-xl bg-biru text-white"><Ikon nama="Landmark" :ukuran="19" /></span>
          <span class="min-w-0 flex-1"><b class="block">Format ARKAS (BKU - Pajak)</b><span class="text-xs text-slate-500">F4 mendatar · kolom PPN, PPh 21, PPh 23, PPh 4, SSPD</span></span><Ikon nama="ScanEye" :ukuran="18" class="text-biru" /></button>
        <button type="button" class="flex items-center gap-3 rounded-xl border border-teal-200 bg-teal-50/60 p-3 text-left hover:border-[#22A08D] dark:border-teal-900 dark:bg-teal-950/30" @click="cetakResmi = 'simakda'">
          <span class="grid h-10 w-10 place-items-center rounded-xl bg-[#22A08D] text-white"><Ikon nama="BookOpenText" :ukuran="19" /></span>
          <span class="min-w-0 flex-1"><b class="block">Format SIMAKDA</b><span class="text-xs text-slate-500">F4 tegak · terima/setor per transaksi dengan kode akun</span></span><Ikon nama="ScanEye" :ukuran="18" class="text-[#22A08D]" /></button>
      </div>
      <button type="button" class="text-xs font-semibold text-biru hover:underline" @click="bukaKode = !bukaKode"><Ikon nama="Hash" :ukuran="13" class="inline" /> Kode akun pajak SIMAKDA</button>
      <div v-if="bukaKode" class="grid gap-2 rounded-xl bg-slate-50 p-3 sm:grid-cols-5 dark:bg-slate-800/50">
        <label v-for="(v, j) in kodeAkun" :key="j" class="text-xs text-slate-500">{{ j }}<input v-model="kodeAkun[j]" class="masukan kode py-1.5" placeholder="mis. 2110402" /></label>
        <button v-if="auth.isAdmin" class="tombol-simpan py-1.5 text-sm sm:col-span-5 sm:justify-self-end" @click="simpanKode"><Ikon nama="Save" :ukuran="15" /> Simpan kode</button>
      </div>
    </section>

    <div class="kartu overflow-hidden">
      <div class="hidden overflow-x-auto lg:block">
        <table class="w-full text-sm">
          <thead class="bg-slate-50 text-xs uppercase text-slate-500 dark:bg-slate-800/60"><tr>
            <th class="px-3 py-2.5 text-left">Tanggal</th><th class="px-3 py-2.5 text-left">Bukti</th><th class="px-3 py-2.5 text-left">Uraian</th>
            <th v-for="j in JENIS_KOLOM_PAJAK" :key="j" class="px-3 py-2.5 text-right">{{ j }}</th><th class="px-3 py-2.5 text-right">Saldo</th></tr></thead>
          <tbody class="divide-y divide-slate-100 dark:divide-slate-800">
            <tr v-if="bulan !== ''" class="bg-slate-50/60 dark:bg-slate-800/30"><td colspan="3" class="px-3 py-2 font-semibold">Saldo awal</td><td :colspan="JENIS_KOLOM_PAJAK.length" /><td class="angka px-3 py-2 text-right font-semibold">{{ rupiah(saldoAwal, { tanpaRp: true }) }}</td></tr>
            <tr v-for="r in baris" :key="r.id" class="hover:bg-slate-50 dark:hover:bg-slate-800/40">
              <td class="whitespace-nowrap px-3 py-2">{{ tanggalPendek(r.tanggal) }}</td><td class="kode whitespace-nowrap px-3 py-2 text-xs">{{ r.bnu }}</td>
              <td class="px-3 py-2"><span :class="['mr-1.5 inline-block h-2 w-2 rounded-full', r.arah === 'terima' ? 'bg-[#E3A414]' : 'bg-[#22A08D]']" />{{ r.uraian }}</td>
              <td v-for="j in JENIS_KOLOM_PAJAK" :key="j" :class="['angka whitespace-nowrap px-3 py-2 text-right', r.arah === 'setor' && r[j] ? 'text-[#167A6C] dark:text-[#5FD3C0]' : '']">{{ r[j] ? (r.arah === 'setor' ? '(' : '') + rupiah(r[j], { tanpaRp: true }) + (r.arah === 'setor' ? ')' : '') : '' }}</td>
              <td class="angka whitespace-nowrap px-3 py-2 text-right font-semibold">{{ rupiah(r.saldo, { tanpaRp: true }) }}</td>
            </tr>
            <tr v-if="!baris.length"><td :colspan="JENIS_KOLOM_PAJAK.length + 4" class="px-3 py-8 text-center text-slate-500">Tidak ada pajak pada periode ini.</td></tr>
          </tbody>
        </table>
      </div>
      <div class="divide-y divide-slate-100 lg:hidden dark:divide-slate-800">
        <div v-for="r in baris" :key="r.id" class="flex items-start gap-3 p-3">
          <span :class="['mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg', r.arah === 'terima' ? 'ikon-chip-kuning' : 'ikon-chip-tosca']"><Ikon :nama="r.arah === 'terima' ? 'ArrowDownLeft' : 'ArrowUpRight'" :ukuran="16" /></span>
          <div class="min-w-0 flex-1"><p class="line-clamp-2 text-sm">{{ r.uraian }}</p><p class="text-xs text-slate-500">{{ tanggalPendek(r.tanggal) }}<template v-if="r.bnu"> · {{ r.bnu }}</template> · saldo {{ rupiah(r.saldo) }}</p></div>
          <b :class="['angka shrink-0 text-sm', r.arah === 'setor' && 'text-[#167A6C] dark:text-[#5FD3C0]']">{{ r.arah === 'setor' ? '−' : '+' }}{{ rupiah(r.terima || r.setor) }}</b>
        </div>
        <p v-if="!baris.length" class="p-8 text-center text-sm text-slate-500">Tidak ada pajak pada periode ini.</p>
      </div>
    </div>

    <CetakSurat v-if="cetakResmi === 'arkas'" :judul="`Buku Pembantu Pajak (ARKAS) ${judulArkas}`" orientasi="landscape" @tutup="cetakResmi = ''">
      <template #default="{ profil, pejabat }"><DokPajakArkas :profil="profil" :data="dataResmi" :judul-periode="judulArkas" :sampai="rentang.sampai" :nama-kegiatan="(k) => rkas.nama.kegiatan(k)"
        :sumber-dana="sumberDana" :ks="pejabat('kepala_sekolah', rentang.sampai)" :bendahara="pejabat('bendahara_bosp', rentang.sampai)" /></template>
    </CetakSurat>
    <CetakSurat v-if="cetakResmi === 'simakda'" :judul="`Buku Pembantu Pajak (SIMAKDA) ${judulSimakda}`" @tutup="cetakResmi = ''">
      <template #default="{ profil, pejabat }"><DokPajakSimakda :profil="profil" :data="dataResmi" :judul-periode="judulSimakda" :tahun="kas.tahun" :sampai="rentang.sampai" :kode="kodeAkun"
        :ks="pejabat('kepala_sekolah', rentang.sampai)" :bendahara="pejabat('bendahara_bosp', rentang.sampai)" /></template>
    </CetakSurat>
    <CetakBuku v-if="cetak" judul="Buku Pembantu Pajak" :subjudul="periode" :kolom="kolomCetak" :baris="baris" :tanggal="tglAkhir" excel kecil
               :ringkasan="[['Saldo awal', saldoAwal], ['Jumlah penerimaan', jml('terima')], ['Jumlah penyetoran', jml('setor')], ['Saldo akhir (pajak belum disetor)', saldoAkhir]]"
               @excel="excel" @tutup="cetak = false" />
  </div>
</template>
