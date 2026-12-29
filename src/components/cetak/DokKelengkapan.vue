<script setup>
// Daftar Kelengkapan Laporan bulanan: setiap bagian bundel, ada/tidak, jumlah lembar, keterangan, dan tanda tangan.
import { computed } from 'vue'
import KopSurat from './KopSurat.vue'
import BlokTandaTangan from './BlokTandaTangan.vue'

const props = defineProps({
  profil: { type: Object, required: true }, periode: { type: String, required: true },
  kelompok: { type: Array, required: true }, // [{ huruf, judul, isi: [{ kunci, judul, status, ket, asli }] }]
  lembar: { type: Object, default: () => ({}) }, // { kunci: jumlah lembar }, terisi setelah bundel dibuka
  ttd: Object, tanggal: String,
})
const daftar = computed(() => { let n = 0; return props.kelompok.map((k) => ({ ...k, isi: k.isi.map((b) => ({ ...b, no: ++n })) })) })
const jumlah = computed(() => props.kelompok.flatMap((k) => k.isi).reduce((s, b) => s + (props.lembar[b.kunci] || 0), 0))
const ket = (b) => (b.status === 'nihil' ? 'Nihil' : b.status === 'kurang' ? b.ket : '')
const ada = (b) => b.status === 'siap' || (b.status === 'nihil' && b.format) // laporan nihil tetap dilampirkan
</script>

<template>
  <div class="lengkap">
    <KopSurat :profil="profil" />
    <div class="judul">DAFTAR KELENGKAPAN LAPORAN PERTANGGUNGJAWABAN</div>
    <div class="sub">Dana BOSP Reguler {{ periode }}</div>
    <table class="tabel">
      <thead><tr><th style="width: 0.9cm" rowspan="2">No</th><th rowspan="2">Dokumen</th><th colspan="2">Kelengkapan</th><th style="width: 1.6cm" rowspan="2">Lembar</th><th style="width: 5cm" rowspan="2">Keterangan</th></tr><tr><th style="width: 1.3cm">Ada</th><th style="width: 1.3cm">Tidak</th></tr></thead>
      <tbody>
        <template v-for="k in daftar" :key="k.judul">
          <tr class="kel"><td class="c">{{ k.huruf }}</td><td colspan="5">{{ k.judul }}</td></tr>
          <tr v-for="b in k.isi" :key="b.kunci"><td class="c">{{ b.no }}</td><td>{{ b.judul }}</td><td class="c">{{ ada(b) ? '✓' : '' }}</td><td class="c">{{ b.status === 'kurang' ? '✓' : '' }}</td><td class="c">{{ lembar[b.kunci] || '' }}</td><td>{{ ket(b) }}</td></tr>
        </template>
        <tr class="kel"><td colspan="4" class="c">Jumlah lembar</td><td class="c">{{ jumlah || '' }}</td><td /></tr>
      </tbody>
    </table>
    <BlokTandaTangan v-if="ttd" v-bind="ttd" :tanggal="tanggal" />
  </div>
</template>

<style scoped>
.lengkap { color: #000; }
.judul { margin-top: 0.45cm; text-align: center; font-weight: bold; font-size: 1.1em; }
.sub { text-align: center; margin-bottom: 0.3cm; }
.tabel { width: 100%; border-collapse: collapse; font-size: 0.86em; }
.tabel th, .tabel td { border: 1px solid #000; padding: 1.5px 4px; vertical-align: top; }
.tabel th { text-align: center; vertical-align: middle; background: #f1f1f1; }
.tabel tr { page-break-inside: avoid; break-inside: avoid; }
.kel td { font-weight: bold; background: #f7f7f7; } .c { text-align: center; }
@media print { .tabel th, .kel td { -webkit-print-color-adjust: exact; print-color-adjust: exact; } }
</style>
