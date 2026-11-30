<script setup>
// Tabel "Realisasi dan Rencana Penggunaan Dana BOSP" untuk papan informasi: per SNP atau komponen,
// realisasi (Tahap 1, Tahap 2, Jumlah) dan/atau rencana anggaran (Tahap 1, Tahap 2, Jumlah), opsional persentase.
import { computed } from 'vue'
import { rupiah } from '@/utils/format'
import { formatNip } from '@/utils/validasi'

const props = defineProps({
  profil: { type: Object, required: true },
  baris: { type: Array, required: true }, // [{ nama, r1, r2, p1, p2 }]
  opsi: { type: Object, required: true }, // { mode: 'snp'|'komponen', isi: 'gabung'|'realisasi'|'rencana', thR, thP, persen, kota, tanggalTeks }
  ks: Object, bendahara: Object,
})
const adaR = computed(() => props.opsi.isi !== 'rencana')
const adaP = computed(() => props.opsi.isi !== 'realisasi')
const j = (f) => props.baris.reduce((s, x) => s + (f(x) || 0), 0)
const tot = computed(() => ({ r1: j((x) => x.r1), r2: j((x) => x.r2), p1: j((x) => x.p1), p2: j((x) => x.p2) }))
const r = (n) => (n ? rupiah(n, { tanpaRp: true }) : '-')
const pct = (n, t) => (t ? `${((n / t) * 100).toFixed(1).replace('.', ',')}%` : '-')
const nm = (p) => (p ? [p.gelar_depan, p.nama].filter(Boolean).join(' ') + (p.gelar ? ', ' + p.gelar : '') : '……………………')
const tahunJudul = computed(() => (adaR.value && adaP.value && props.opsi.thR !== props.opsi.thP ? `${props.opsi.thR}/${props.opsi.thP}` : adaR.value ? props.opsi.thR : props.opsi.thP))
</script>

<template>
  <div class="rr">
    <div class="judul">REALISASI{{ adaP ? ' DAN RENCANA' : '' }} PENGGUNAAN DANA</div>
    <div class="judul" v-if="!adaR">RENCANA PENGGUNAAN DANA</div>
    <div class="judul">BANTUAN OPERASIONAL SATUAN PENDIDIKAN (BOSP)</div>
    <div class="judul">{{ (profil.nama_arkas || 'UPT SPF SMP NEGERI 19 MAKASSAR').toUpperCase() }}</div>
    <div class="judul">TAHUN {{ tahunJudul }}</div>
    <table class="tabel">
      <thead>
        <tr>
          <th rowspan="2" style="width: 1cm">No.</th><th rowspan="2" style="min-width: 5cm">{{ opsi.mode === 'snp' ? 'Standar Nasional Pendidikan' : 'Komponen' }}</th>
          <th v-if="adaR" :colspan="opsi.persen ? 4 : 3">Realisasi Dana BOS {{ opsi.thR }}</th>
          <th v-if="adaP" :colspan="opsi.persen ? 4 : 3">Rencana Anggaran BOS {{ opsi.thP }}</th>
        </tr>
        <tr>
          <template v-if="adaR"><th>Tahap 1</th><th>Tahap 2</th><th>Jumlah</th><th v-if="opsi.persen">%</th></template>
          <template v-if="adaP"><th>Tahap 1</th><th>Tahap 2</th><th>Jumlah</th><th v-if="opsi.persen">%</th></template>
        </tr>
      </thead>
      <tbody>
        <tr v-for="(x, i) in baris" :key="i">
          <td class="tengah">{{ i + 1 }}</td><td>{{ x.nama }}</td>
          <template v-if="adaR"><td class="kanan">{{ r(x.r1) }}</td><td class="kanan">{{ r(x.r2) }}</td><td class="kanan tebal">{{ r(x.r1 + x.r2) }}</td><td v-if="opsi.persen" class="kanan">{{ pct(x.r1 + x.r2, tot.r1 + tot.r2) }}</td></template>
          <template v-if="adaP"><td class="kanan">{{ r(x.p1) }}</td><td class="kanan">{{ r(x.p2) }}</td><td class="kanan tebal">{{ r(x.p1 + x.p2) }}</td><td v-if="opsi.persen" class="kanan">{{ pct(x.p1 + x.p2, tot.p1 + tot.p2) }}</td></template>
        </tr>
        <tr class="jml">
          <td colspan="2" class="tengah">Jumlah</td>
          <template v-if="adaR"><td class="kanan">{{ r(tot.r1) }}</td><td class="kanan">{{ r(tot.r2) }}</td><td class="kanan">{{ r(tot.r1 + tot.r2) }}</td><td v-if="opsi.persen" class="kanan">{{ tot.r1 + tot.r2 ? '100%' : '-' }}</td></template>
          <template v-if="adaP"><td class="kanan">{{ r(tot.p1) }}</td><td class="kanan">{{ r(tot.p2) }}</td><td class="kanan">{{ r(tot.p1 + tot.p2) }}</td><td v-if="opsi.persen" class="kanan">{{ tot.p1 + tot.p2 ? '100%' : '-' }}</td></template>
        </tr>
      </tbody>
    </table>
    <table class="ttd">
      <tr><td /><td>{{ opsi.kota || 'Makassar' }}, {{ opsi.tanggalTeks }}</td></tr>
      <tr><td>Kepala Sekolah,</td><td>Bendahara,</td></tr>
      <tr class="ruang"><td /><td /></tr>
      <tr class="tebal"><td>{{ nm(ks) }}</td><td>{{ nm(bendahara) }}</td></tr>
      <tr><td>{{ ks?.nip ? 'NIP. ' + formatNip(ks.nip) : '' }}</td><td>{{ bendahara?.nip ? 'NIP. ' + formatNip(bendahara.nip) : '' }}</td></tr>
    </table>
  </div>
</template>

<style scoped>
.rr { color: #000; }
.judul { text-align: center; font-weight: bold; }
.tabel { width: 100%; border-collapse: collapse; margin-top: 0.4cm; font-size: 0.9em; }
.tabel th, .tabel td { border: 1px solid #000; padding: 3px 5px; vertical-align: middle; }
.tabel th { text-align: center; font-weight: bold; background: #eef3fb; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.tengah { text-align: center; } .kanan { text-align: right; white-space: nowrap; } .tebal { font-weight: bold; }
.jml td { font-weight: bold; background: #f5f5f5; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.ttd { width: 100%; border-collapse: collapse; margin-top: 0.6cm; page-break-inside: avoid; }
.ttd td { width: 50%; padding-left: 1.2cm; vertical-align: top; }
.ttd .ruang td { height: 2cm; }
</style>
