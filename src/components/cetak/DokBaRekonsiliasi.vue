<script setup>
// Berita Acara Rekonsiliasi Bank bulanan: saldo rekening koran vs BKU ARKAS (dan SIMAKDA), rincian penyebab selisih,
// ditandatangani Bendahara & Kepala Sekolah. Bahan dari bahanBaRekon() (utils/rekon/cocok.js).
import { computed } from 'vue'
import KopSurat from './KopSurat.vue'
import BlokTandaTangan from './BlokTandaTangan.vue'
import { rupiah, terbilang, tanggalPanjang } from '@/utils/format'
import { namaBulan } from '@/utils/rekon/cocok'

const props = defineProps({
  profil: { type: Object, required: true },
  kepsek: Object, bendahara: Object,
  ba: { type: Object, required: true }, // bahanBaRekon()
  tanggal: { type: String, required: true },
  nomor: { type: String, default: '' },
  rekening: { type: String, default: '' },
})
const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu']
const hari = computed(() => HARI[new Date(props.tanggal + 'T00:00:00').getDay()])
const unit = computed(() => props.profil.nama_arkas || 'UPT SPF SMP NEGERI 19 MAKASSAR')
const periode = computed(() => namaBulan(props.ba.bulan))
const sesuai = computed(() => props.ba.selisih === 0)
const kini = computed(() => props.ba.rinci.filter((x) => !x.bawaan))
const bawaan = computed(() => props.ba.rinci.filter((x) => x.bawaan))
const jml = (a) => a.reduce((t, x) => t + x.nilai, 0)
const tanda = (n) => (n > 0 ? '+' : n < 0 ? '−' : '') + rupiah(Math.abs(n))
</script>

<template>
  <div class="ba">
    <KopSurat :profil="props.profil" />
    <div class="judul">BERITA ACARA REKONSILIASI BANK</div>
    <div class="sub">DANA BOSP REGULER — BULAN {{ periode.toUpperCase() }}</div>
    <div v-if="props.nomor" class="sub">Nomor: {{ props.nomor }}</div>
    <p>Pada hari ini {{ hari }}, tanggal {{ tanggalPanjang(props.tanggal) }}, kami yang bertanda tangan di bawah ini telah melakukan rekonsiliasi antara saldo Buku Kas Umum (BKU) Dana BOSP Reguler pada aplikasi ARKAS dengan saldo rekening koran {{ props.rekening ? `nomor ${props.rekening} ` : '' }}{{ unit }} per akhir bulan {{ periode }}, dengan hasil sebagai berikut:</p>
    <table class="saldo">
      <tr><td class="no">1.</td><td>Saldo menurut rekening koran bank</td><td class="kanan">{{ props.ba.saldoBank != null ? rupiah(props.ba.saldoBank) : '-' }}</td></tr>
      <tr><td class="no">2.</td><td>Saldo menurut BKU ARKAS</td><td class="kanan">{{ props.ba.saldoArkas != null ? rupiah(props.ba.saldoArkas) : '-' }}</td></tr>
      <tr class="tebal"><td class="no">3.</td><td>Selisih (2 − 1)</td><td class="kanan">{{ props.ba.selisih != null ? tanda(props.ba.selisih) : '-' }}</td></tr>
      <tr v-if="props.ba.saldoSimakda != null"><td class="no">4.</td><td>Saldo menurut BKU SIMAKDA<span v-if="props.ba.pajakSimakda"> (termasuk saldo pajak {{ rupiah(props.ba.pajakSimakda) }})</span></td><td class="kanan">{{ rupiah(props.ba.saldoSimakda) }}</td></tr>
    </table>
    <p v-if="sesuai">Saldo BKU ARKAS <b>sama</b> dengan saldo rekening koran ({{ terbilang(props.ba.saldoBank || 0) }}).</p>
    <template v-else-if="props.ba.selisih != null">
      <p>Selisih sebesar <b>{{ rupiah(Math.abs(props.ba.selisih)) }}</b> disebabkan oleh:</p>
      <table class="rinci">
        <thead><tr><th class="no">No</th><th>Uraian</th><th class="kanan">Pengaruh ke selisih</th></tr></thead>
        <tbody>
          <tr v-if="bawaan.length" class="kelompok"><td colspan="3">a. Bawaan bulan sebelumnya yang belum diperbaiki</td></tr>
          <tr v-for="(x, i) in bawaan" :key="'b' + i"><td class="no">{{ i + 1 }}</td><td>{{ x.ket }}</td><td class="kanan">{{ tanda(x.nilai) }}</td></tr>
          <tr v-if="bawaan.length" class="sub-jml"><td /><td>Jumlah a</td><td class="kanan">{{ tanda(jml(bawaan)) }}</td></tr>
          <tr v-if="kini.length" class="kelompok"><td colspan="3">{{ bawaan.length ? 'b.' : '' }} Transaksi bulan {{ periode }}</td></tr>
          <tr v-for="(x, i) in kini" :key="'k' + i"><td class="no">{{ i + 1 }}</td><td>{{ x.ket }}</td><td class="kanan">{{ tanda(x.nilai) }}</td></tr>
          <tr class="tebal"><td /><td>Jumlah penyebab selisih</td><td class="kanan">{{ tanda(props.ba.terjelaskan) }}</td></tr>
          <tr v-if="props.ba.sisa"><td /><td>Selisih yang belum dapat dijelaskan</td><td class="kanan">{{ tanda(props.ba.sisa) }}</td></tr>
        </tbody>
      </table>
      <p>Atas selisih tersebut, Bendahara akan melakukan perbaikan pencatatan pada BKU ARKAS sesuai rekening koran.</p>
    </template>
    <p>Demikian berita acara ini dibuat dengan sebenarnya untuk dipergunakan sebagaimana mestinya.</p>
    <BlokTandaTangan :kiri="{ label: 'Mengetahui, Kepala Sekolah', pejabat: props.kepsek }" :kanan="{ label: 'Bendahara BOSP', pejabat: props.bendahara }" :tanggal="props.tanggal" />
  </div>
</template>

<style scoped>
.ba { color: #000; text-align: justify; }
.judul { margin-top: 0.4cm; text-align: center; font-weight: bold; text-decoration: underline; }
.sub { text-align: center; }
p { margin: 0.2cm 0; }
.saldo { margin: 0.15cm 0 0.2cm 0.4cm; border-collapse: collapse; min-width: 13cm; }
.saldo td { padding: 1px 6px; }
.saldo .no { width: 0.7cm; }
.tebal td { font-weight: bold; border-top: 1px solid #000; }
.kanan { text-align: right; white-space: nowrap; }
.rinci { width: 100%; border-collapse: collapse; font-size: 0.92em; margin: 0.1cm 0 0.2cm; }
.rinci th, .rinci td { border: 1px solid #000; padding: 2px 5px; vertical-align: top; text-align: left; }
.rinci th { background: #eee; }
.rinci .no { width: 0.9cm; text-align: center; }
.rinci .kanan { text-align: right; }
.rinci .kelompok td { font-weight: bold; background: #f6f6f6; }
.rinci .sub-jml td { font-style: italic; }
</style>
