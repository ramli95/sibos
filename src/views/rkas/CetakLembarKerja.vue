<script setup>
// Lembar Kertas Kerja Unit Kerja (susunan ARKAS), kertas F4, Times New Roman.
// jenis: 'unit' (rincian per rekening + rencana per tahap/triwulan/bulan) | 'program' (program & kegiatan) | 'rekening' (rincian per rekening & uraian)
import { ref, computed, onMounted } from 'vue'
import { modePratinjau } from '@/services/supabase'
import { muatProfilSekolah, kotaTtd } from '@/services/cetak'
import { muatPejabat, pejabatPada } from '@/services/pejabat'
import { PEJABAT_AWAL } from '@/config/sekolahAwal'
import { NAMA_REKENING } from '@/services/rkas'
import { useRkas } from '@/stores/rkas'
import { rupiah, tanggalPanjang, NAMA_BULAN } from '@/utils/format'
import { rincianRekening, rencanaPelaksanaan, programKegiatan, rincianPerRekening } from '@/utils/lembarKerja'
import JendelaCetak from '@/components/cetak/JendelaCetak.vue'

const props = defineProps({
  jenis: { type: String, default: 'unit' },
  periode: { type: String, default: 'triwulan' }, // tahap | triwulan | bulan (untuk jenis unit)
})
const emit = defineEmits(['tutup', 'excel'])
const rkas = useRkas()
const profil = ref(null)
const pejabat = ref([])
onMounted(async () => {
  profil.value = await muatProfilSekolah()
  pejabat.value = modePratinjau ? PEJABAT_AWAL : await muatPejabat().catch(() => [])
})
const v = computed(() => rkas.versi)
const pagu = computed(() => v.value?.pagu || rkas.uraian.reduce((s, u) => s + u.jumlah, 0))
const total = computed(() => rkas.uraian.reduce((s, u) => s + u.jumlah, 0))
const n = (x) => rupiah(x || 0, { tanpaRp: true })
const tglDok = computed(() => v.value?.tanggal_dokumen_iso || new Date().toISOString().slice(0, 10))
const kepsek = computed(() => pejabatPada(pejabat.value, 'kepala_sekolah', tglDok.value))
const namaKepsek = computed(() => (kepsek.value ? [kepsek.value.nama, kepsek.value.gelar].filter(Boolean).join(', ') : '……………………………'))

const rekening = computed(() => rincianRekening(rkas.uraian))
const rencana = computed(() => rencanaPelaksanaan(rkas.uraian, pagu.value, props.periode, v.value?.rencana_pendapatan?.[props.periode]))
const judulPeriode = computed(() => (props.periode === 'tahap' ? 'Tahap' : props.periode === 'triwulan' ? 'Triwulan' : 'Bulan'))
const labelKolom = computed(() => props.periode === 'tahap' ? ['I', 'II'] : props.periode === 'triwulan' ? ['I', 'II', 'III', 'IV'] : NAMA_BULAN.map((b) => b.slice(0, 3)))
const program = computed(() => programKegiatan(rkas.uraian, rkas.nama))
const perRekening = computed(() => rincianPerRekening(rkas.uraian, rkas.nama, NAMA_REKENING))
const jumlahBarang = computed(() => rkas.uraian.filter((u) => !u.kode_rekening?.startsWith('5.2')).reduce((s, u) => s + u.jumlah, 0))
const jumlahModal = computed(() => total.value - jumlahBarang.value)

const mendatar = computed(() => props.jenis === 'program' || (props.jenis === 'unit' && props.periode === 'bulan'))
const judulJendela = computed(() => props.jenis === 'unit' ? `Lembar Kertas Kerja Unit Kerja per ${judulPeriode.value}` : props.jenis === 'program' ? 'Lembar Kertas Kerja · Program dan Kegiatan' : 'Lembar Kertas Kerja · Rincian per Rekening')
const namaBerkas = computed(() => `RKAS ${rkas.tahun} ${v.value?.nama || ''} - ${judulJendela.value}`.replace(/\s+/g, ' '))
// Nama sekolah dalam Title Case: "UPT SPF SMP NEGERI 19 MAKASSAR" → "UPT SPF SMP Negeri 19 Makassar" (singkatan tetap kapital)
const SINGKATAN = new Set(['UPT', 'SPF', 'SMP', 'SD', 'SMA', 'SMK', 'MTS', 'MI', 'MA', 'SLB', 'TK', 'PAUD', 'UPTD', 'SDN', 'SMPN', 'SMAN', 'SMKN'])
const titleCase = (t = '') => t.toLowerCase().replace(/\S+/g, (w) => (SINGKATAN.has(w.toUpperCase()) ? w.toUpperCase() : w.charAt(0).toUpperCase() + w.slice(1)))
const namaSekolah = computed(() => titleCase(profil.value?.nama_arkas || 'UPT SPF SMP NEGERI 19 MAKASSAR'))
const nip = (x = '') => String(x).replace(/\s/g, '')
</script>

<template>
  <JendelaCetak :judul="judulJendela" :nama-berkas="namaBerkas" :orientasi="mendatar ? 'landscape' : 'portrait'" excel @tutup="emit('tutup')" @excel="emit('excel')">
    <div v-if="profil" class="lk">
      <!-- Kepala (bingkai) -->
      <table class="bingkai">
        <tr><td class="tengah tebal">LEMBAR KERTAS KERJA<br />UNIT KERJA</td></tr>
        <tr><td class="tengah tebal">PEMERINTAH KOTA {{ (profil.kota || 'Makassar').toUpperCase() }}<br />TAHUN ANGGARAN {{ rkas.tahun }}</td></tr>
        <tr><td class="identitas">
          <table>
            <tr><td>Urusan Pemerintahan</td><td>: 1.01 - PENDIDIKAN</td></tr>
            <tr><td>Organisasi</td><td>: {{ profil.npsn || '40307324' }} - {{ namaSekolah }}</td></tr>
            <template v-if="jenis === 'rekening'">
              <tr><td>Program</td><td>: <span class="geser">-</span></td></tr>
              <tr><td>Sub Program</td><td>:</td></tr>
              <tr><td>Kegiatan</td><td>: <span class="geser">-</span></td></tr>
              <tr><td>Lokasi Kegiatan</td><td>: {{ namaSekolah }}</td></tr>
              <tr><td>Jumlah Tahun n-1</td><td>: Rp. 0,00</td></tr>
              <tr><td>Jumlah Tahun n</td><td>: Rp.</td></tr>
              <tr><td>Jumlah Tahun n+1</td><td>: Rp. 0,00</td></tr>
            </template>
          </table>
        </td></tr>
      </table>

      <!-- 1. UNIT KERJA -->
      <template v-if="jenis === 'unit'">
        <table class="tabel">
          <thead>
            <tr><th colspan="3" class="judul-tabel">Rincian Anggaran Pendapatan dan Belanja<br />Unit Kerja</th></tr>
            <tr><th style="width:28%">Kode Rekening</th><th>Uraian</th><th style="width:20%">Jumlah (Rp)</th></tr>
            <tr class="nomor"><th>1</th><th>2</th><th>3</th></tr>
          </thead>
          <tbody>
            <tr><td /><td>JUMLAH PENDAPATAN</td><td /></tr>
            <tr v-for="r in rekening" :key="r.kode"><td>{{ r.kode }}</td><td>{{ r.nama }}</td><td class="kanan">{{ n(r.nilai) }}</td></tr>
            <tr><td /><td>JUMLAH BELANJA</td><td class="kanan">{{ n(total) }}</td></tr>
            <tr><td /><td>DEFISIT</td><td /></tr>
          </tbody>
        </table>

        <table class="tabel rencana" :class="periode === 'bulan' && 'kecil'">
          <thead>
            <tr><th :colspan="3 + rencana.kolom" class="judul-tabel">Rencana Pelaksanaan Anggaran<br />Unit Kerja per {{ judulPeriode }}</th></tr>
            <tr><th rowspan="2" style="width:1.2cm">No.</th><th rowspan="2" :style="{ width: periode === 'bulan' ? '3.6cm' : '4.2cm' }">Uraian</th><th :colspan="rencana.kolom + 1">{{ judulPeriode }}</th></tr>
            <tr><th v-for="l in labelKolom" :key="l">{{ l }}</th><th>Jumlah</th></tr>
            <tr class="nomor"><th>1</th><th>2</th><th v-for="i in rencana.kolom + 1" :key="i">{{ i + 2 }}</th></tr>
          </thead>
          <tbody>
            <tr><td class="tengah">1</td><td>Pendapatan</td><td v-for="(x, i) in rencana.pendapatan" :key="i" class="kanan">{{ n(x) }}</td><td /></tr>
            <tr><td class="tengah">2.1</td><td>Belanja Operasi</td><td v-for="(x, i) in rencana.operasi" :key="i" class="kanan">{{ n(x) }}</td><td class="kanan">{{ n(rencana.jumlahOperasi) }}</td></tr>
            <tr><td class="tengah">2.2</td><td>Belanja Modal</td><td v-for="(x, i) in rencana.modal" :key="i" class="kanan">{{ n(x) }}</td><td class="kanan">{{ n(rencana.jumlahModal) }}</td></tr>
            <tr><td class="tengah">3.1</td><td>Penerimaan Pembiayaan</td><td v-for="i in rencana.kolom + 1" :key="i" class="kanan">0</td></tr>
            <tr><td class="tengah">4.1</td><td>Pengeluaran Pembiayaan</td><td v-for="i in rencana.kolom + 1" :key="i" class="kanan">0</td></tr>
          </tbody>
        </table>
      </template>

      <!-- 2. PROGRAM DAN KEGIATAN -->
      <table v-else-if="jenis === 'program'" class="tabel kecil">
        <thead>
          <tr><th colspan="11" class="judul-tabel">Rincian Anggaran Belanja Langsung Berdasarkan Program dan Kegiatan</th></tr>
          <tr><th rowspan="3" style="width:1.4cm">Kode Rekening</th><th colspan="3">Kode</th><th rowspan="3">Uraian</th><th rowspan="3" style="width:3.6cm">Lokasi Kegiatan</th><th rowspan="3" style="width:3cm">Target Kinerja (Kuantitatif)</th><th colspan="4">Jumlah</th></tr>
          <tr><th rowspan="2" style="width:0.8cm">Prog ram</th><th rowspan="2" style="width:0.8cm">Sub Prog</th><th rowspan="2" style="width:0.8cm">Kegi atan</th><th colspan="3">Tahun {{ rkas.tahun }}</th><th rowspan="2" style="width:2.1cm">Tahun {{ rkas.tahun }}</th></tr>
          <tr><th style="width:2.4cm">Barang &amp; Jasa</th><th style="width:2.2cm">Modal</th><th style="width:2.4cm">Jumlah</th></tr>
          <tr class="nomor"><th>0</th><th>1</th><th>2</th><th>3</th><th>4</th><th>5</th><th>6</th><th>7</th><th>8</th><th>9=7+8</th><th>10</th></tr>
        </thead>
        <tbody>
          <tr v-for="(b, i) in program" :key="i" :class="b.tingkat === 1 ? 'tebal' : b.tingkat === 3 ? 'miring' : ''">
            <td>{{ b.rekening }}</td>
            <td>{{ b.kode[0] }}.</td><td>{{ b.kode[1] ? b.kode[1] + '.' : '' }}</td><td>{{ b.kode[2] ? b.kode[2] + '.' : '' }}</td>
            <td>{{ b.nama }}</td>
            <td>{{ b.tingkat === 3 ? (namaSekolah) : '' }}</td><td />
            <td class="kanan">{{ n(b.barang) }}</td><td class="kanan">{{ n(b.modal) }}</td><td class="kanan">{{ n(b.barang + b.modal) }}</td><td />
          </tr>
          <tr class="tebal"><td colspan="7" class="tengah">Jumlah</td><td class="kanan">{{ n(jumlahBarang) }}</td><td class="kanan">{{ n(jumlahModal) }}</td><td class="kanan">{{ n(total) }}</td><td /></tr>
        </tbody>
      </table>

      <!-- 3. RINCIAN PER REKENING -->
      <template v-else>
        <table class="tabel">
          <thead>
            <tr><th colspan="3" class="judul-tabel">Indikator &amp; Tolok Ukur Kinerja Belanja Langsung</th></tr>
            <tr><th style="width:24%">Indikator</th><th>Tolok Ukur Kinerja</th><th style="width:34%">Target Kinerja</th></tr>
          </thead>
          <tbody>
            <tr><td>Capaian Program</td><td /><td /></tr>
            <tr><td>Masukan</td><td>Dana</td><td class="kanan">Rp. {{ n(total) }}</td></tr>
            <tr><td>Keluaran</td><td /><td /></tr>
            <tr><td>Hasil</td><td /><td /></tr>
            <tr><td>Kelompok Sasaran Kegiatan</td><td /><td /></tr>
          </tbody>
        </table>
        <table class="tabel rencana">
          <thead>
            <tr><th colspan="6" class="judul-tabel">Rincian Anggaran Belanja Langsung<br />Menurut Program dan Per Kegiatan Unit Kerja</th></tr>
            <tr><th rowspan="2" style="width:2.4cm">Kode Rekening</th><th rowspan="2">Uraian</th><th colspan="3">Rincian Perhitungan</th><th rowspan="2" style="width:2.6cm">Jumlah (Rp)</th></tr>
            <tr><th style="width:1.4cm">Volume</th><th style="width:1.6cm">Satuan</th><th style="width:2.3cm">Harga Satuan</th></tr>
            <tr class="nomor"><th>1</th><th>2</th><th>3</th><th>4</th><th>5</th><th>6=(3 x 5)</th></tr>
          </thead>
          <tbody>
            <tr class="tebal"><td>5.</td><td>BELANJA</td><td /><td /><td /><td class="kanan">{{ n(total) }}</td></tr>
            <tr v-for="(b, i) in perRekening" :key="i" :class="b.jenis === 'grup' ? 'tebal' : b.jenis === 'uraian' ? 'miring' : ''">
              <template v-if="b.jenis === 'grup'"><td>{{ b.kode }}</td><td /><td /><td /><td /><td class="kanan">{{ n(b.nilai) }}</td></template>
              <template v-else-if="b.jenis === 'rek'"><td class="kd">{{ b.kode }}</td><td>{{ b.nama }}</td><td /><td /><td /><td class="kanan">{{ n(b.nilai) }}</td></template>
              <template v-else><td /><td>{{ b.nama }}</td><td class="kanan">{{ Number(b.volume || 0).toLocaleString('id-ID') }}</td><td class="tengah">{{ b.satuan }}</td><td class="kanan">{{ n(b.harga) }}</td><td class="kanan">{{ n(b.nilai) }}</td></template>
            </tr>
            <tr class="tebal"><td colspan="5" class="kanan">Jumlah</td><td class="kanan">{{ n(total) }}</td></tr>
          </tbody>
        </table>
      </template>

      <!-- Tanda tangan: Mengetahui, Kepala Sekolah -->
      <div class="ttd">
        <p>{{ kotaTtd }}, {{ tanggalPanjang(tglDok) }}</p>
        <p>Mengetahui,</p>
        <p>Kepala Sekolah</p>
        <p class="nama">{{ namaKepsek }}</p>
        <p class="nip">NIP : {{ nip(kepsek?.nip) }}</p>
      </div>

      <!-- Lembar pembahasan (rincian per rekening) -->
      <template v-if="jenis === 'rekening'">
        <table class="tabel pembahasan">
          <tr><td colspan="6">Keterangan</td></tr>
          <tr><td colspan="6">Tanggal Pembahasan</td></tr>
          <tr><td colspan="6">Catatan Hasil Pembahasan</td></tr>
          <tr><td colspan="6">1.</td></tr><tr><td colspan="6">2.</td></tr><tr><td colspan="6">dst.</td></tr>
          <tr><th colspan="3">TAPD</th><th colspan="3">PD</th></tr>
          <tr><th style="width:1cm">NO</th><th>NAMA</th><th style="width:3cm">TANDATANGAN</th><th style="width:1cm">NO</th><th>NAMA</th><th style="width:3cm">TANDATANGAN</th></tr>
          <tr v-for="i in 2" :key="i"><td class="tengah">{{ i }}.</td><td /><td /><td class="tengah">{{ i }}.</td><td /><td /></tr>
        </table>
      </template>
      <p class="kaki">Kertas Kerja - NPSN : {{ profil.npsn || '40307324' }}, Nama Sekolah : {{ namaSekolah }}</p>
    </div>
  </JendelaCetak>
</template>

<style scoped>
.lk { color: #000; font-size: 0.85em; }
.bingkai { width: 100%; border-collapse: collapse; }
.bingkai td.tengah, .bingkai td.identitas { border: 1px solid #000; padding: 4px 6px; }
.identitas table td { padding: 1px 4px 1px 0; vertical-align: top; }
.identitas table td:first-child { width: 4.2cm; }
.geser { margin-left: 3cm; }
.tabel { width: 100%; border-collapse: collapse; margin-top: -1px; }
.tabel.rencana { margin-top: 0.9cm; }
.tabel th, .tabel td { border: 1px solid #000; padding: 2px 4px; vertical-align: top; }
.tabel th { font-weight: normal; text-align: center; vertical-align: middle; }
.tabel .judul-tabel { font-weight: bold; }
.tabel thead { display: table-header-group; }
.tabel tr { page-break-inside: avoid; break-inside: avoid; }
.tabel.kecil { font-size: 0.86em; }
.tebal td { font-weight: bold; }
.miring td { font-style: italic; }
.tengah { text-align: center; }
.tebal.tengah, td.tengah.tebal { font-weight: bold; }
.kanan { text-align: right; white-space: nowrap; }
.kd { white-space: nowrap; }
.ttd { margin: 0.35cm 0 0 auto; width: 7.5cm; text-align: center; page-break-inside: avoid; break-inside: avoid; }
.ttd p { margin: 0; }
.ttd .nama { margin-top: 1.9cm; font-weight: bold; border-bottom: 1px solid #000; padding-bottom: 2px; }
.ttd .nip { margin-top: 2px; }
.pembahasan { margin-top: 0.6cm; }
.kaki { margin-top: 0.4cm; font-size: 0.8em; font-style: italic; }
</style>
