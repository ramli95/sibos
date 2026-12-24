<script setup>
// Surat Pernyataan Bendahara Dana BOS (format Dinas Pendidikan Kota Makassar): kop sekolah, identitas calon bendahara,
// butir pernyataan, tanda tangan Kepala Sekolah (kiri, "Mengetahui") dan yang membuat pernyataan (kanan, bermeterai).
// F4 tegak, Times New Roman. Tanda tangan disusun per baris agar nama, pangkat, dan NIP kedua pihak sejajar.
import { computed } from 'vue'
import KopSurat from './KopSurat.vue'
import { formatNip } from '@/utils/validasi'
import { tanggalPanjang } from '@/utils/format'
import { besarNama } from '@/utils/suratDinas'

const props = defineProps({
  profil: { type: Object, required: true },
  u: { type: Object, required: true }, // { nomor, tanggal, kota, unit_kerja, bendahara{}, kepsek{}, butir[], penutup, meterai }
})
const b = computed(() => props.u.bendahara || {})
const ks = computed(() => props.u.kepsek || {})
const titik = '……………………'
const identitas = computed(() => [
  ['Nama Lengkap', besarNama(b.value.nama) || titik],
  ['NIP', b.value.nip ? formatNip(b.value.nip) : '-'],
  ['Pangkat/ Gol', b.value.pangkat || '-'],
  ['Jabatan', b.value.jabatan || titik],
  ['Unit Kerja', props.u.unit_kerja || titik],
  ['No HP (WA)', b.value.hp || titik],
])
</script>

<template>
  <div class="pernyataan">
    <KopSurat :profil="props.profil" />
    <div class="tengah tebal u judul">SURAT PERNYATAAN</div>
    <div class="tengah">Nomor: {{ props.u.nomor || '……………………………' }}</div>

    <p class="par">Yang bertanda tangan di bawah ini:</p>
    <table class="id">
      <tr v-for="[k, v] in identitas" :key="k"><td class="tt">&bull;</td><td class="k">{{ k }}</td><td class="t">:</td><td>{{ v }}</td></tr>
    </table>

    <p class="par">Dengan ini menyatakan dengan sungguh-sungguh bahwa saya:</p>
    <ol class="butir"><li v-for="(x, i) in props.u.butir" :key="i">{{ x }}</li></ol>
    <p class="par">{{ props.u.penutup }}</p>

    <table class="ttd">
      <tr><td>Mengetahui,</td><td>{{ props.u.kota || 'Makassar' }}, {{ props.u.tanggal ? tanggalPanjang(props.u.tanggal) : '……………… ' }}</td></tr>
      <tr><td>Kepala Sekolah,</td><td>Yang membuat pernyataan,</td></tr>
      <tr><td><div class="ruang" /></td><td><div class="ruang"><span v-if="props.u.meterai !== false" class="meterai">Meterai<br />Rp10.000</span></div></td></tr>
      <tr class="tebal u"><td class="nama-ttd">{{ besarNama(ks.nama) || '……………………………' }}</td><td class="nama-ttd">{{ besarNama(b.nama) || '……………………………' }}</td></tr>
      <tr v-if="ks.pangkat || b.pangkat"><td>{{ ks.pangkat ? 'Pangkat: ' + ks.pangkat : '' }}</td><td>{{ b.pangkat ? 'Pangkat: ' + b.pangkat : '' }}</td></tr>
      <tr><td>NIP. {{ ks.nip ? formatNip(ks.nip) : titik }}</td><td>{{ b.nip ? 'NIP. ' + formatNip(b.nip) : '' }}</td></tr>
    </table>
  </div>
</template>

<style scoped>
.pernyataan { color: #000; text-align: justify; line-height: 1.35; }
.tengah { text-align: center; } .tebal { font-weight: bold; } .u { text-decoration: underline; }
.judul { margin-top: 0.4cm; font-size: 1.08em; }
.par { margin: 0.35cm 0 0.15cm; }
.id { border-collapse: collapse; margin-left: 0.5cm; }
.id td { padding: 1px 4px 1px 0; vertical-align: top; }
.id .tt { width: 0.6cm; } .id .k { width: 3.6cm; } .id .t { width: 0.4cm; }
ol.butir { list-style: decimal; padding-left: 1.1cm; margin: 0.1cm 0; }
ol.butir > li { display: list-item; margin-bottom: 0.08cm; }
.ttd { width: 100%; table-layout: fixed; margin-top: 0.6cm; border-collapse: collapse; page-break-inside: avoid; break-inside: avoid; text-align: left; }
.ttd td { width: 50%; vertical-align: top; padding: 0 0 0 0.6cm; white-space: nowrap; }
.ttd td:last-child { padding-left: 1.6cm; }
.ruang { height: 2.4cm; position: relative; }
.meterai { position: absolute; left: 0.1cm; top: 0.35cm; width: 2cm; height: 1.6cm; border: 1px dashed #888; color: #888;
  font-size: 8pt; line-height: 1.2; text-align: center; display: flex; align-items: center; justify-content: center; }
@media print { .meterai { border-color: #aaa; color: #aaa; } }
</style>
