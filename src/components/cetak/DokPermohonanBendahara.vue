<script setup>
// Surat permohonan (pengantar) usulan Bendahara Dana BOS dari Kepala Sekolah kepada Kepala Dinas Pendidikan, dengan
// lampiran Surat Pernyataan dan Lembar Usulan. Dasar: Permendagri 3/2023 Pasal 9 (bendahara ditetapkan kepala daerah
// atas usul kepala SKPD; dari tenaga kependidikan nonguru ASN, bila tidak tersedia dari guru ASN). F4 tegak, Times New Roman.
import { computed } from 'vue'
import KopSurat from './KopSurat.vue'
import { formatNip } from '@/utils/validasi'
import { tanggalPanjang } from '@/utils/format'
import { besarNama } from '@/utils/suratDinas'

const props = defineProps({
  profil: { type: Object, required: true },
  u: { type: Object, required: true }, // data usulan bendahara + p (isi permohonan)
})
const b = computed(() => props.u.bendahara || {})
const ks = computed(() => props.u.kepsek || {})
const p = computed(() => props.u.permohonan || {})
const titik = '……………………'
const tgl = computed(() => (props.u.tanggal ? tanggalPanjang(props.u.tanggal) : '………………'))
const identitas = computed(() => [
  ['Nama', besarNama(b.value.nama) || titik],
  ['NIP', b.value.nip ? formatNip(b.value.nip) : '-'],
  ['Pangkat/ Gol', b.value.pangkat || '-'],
  ['Jabatan', b.value.jabatan || titik],
  ['Unit Kerja', props.u.unit_kerja || titik],
  ['No HP (WA)', b.value.hp || titik],
])
const tembusan = computed(() => String(p.value.tembusan || '').split('\n').map((x) => x.trim()).filter(Boolean))
</script>

<template>
  <div class="mohon">
    <KopSurat :profil="props.profil" />
    <table class="kepala-surat">
      <tr><td class="l">Nomor</td><td class="t">:</td><td>{{ p.nomor || '……………………………' }}</td><td class="kanan">{{ props.u.kota || 'Makassar' }}, {{ tgl }}</td></tr>
      <tr><td class="l">Sifat</td><td class="t">:</td><td colspan="2">{{ p.sifat || 'Penting' }}</td></tr>
      <tr><td class="l">Lampiran</td><td class="t">:</td><td colspan="2">{{ p.lampiran || '2 (dua) berkas' }}</td></tr>
      <tr><td class="l">Hal</td><td class="t">:</td><td colspan="2"><b class="perihal">Usulan Bendahara Dana Bantuan Operasional Sekolah (BOS) Tahun Anggaran {{ props.u.ta }}</b></td></tr>
    </table>
    <div class="kepada">Yth.<br /><b>{{ p.tujuan || 'Kepala Dinas Pendidikan Kota Makassar' }}</b><br />di — {{ p.tempat_tujuan || 'Makassar' }}</div>

    <p style="margin-top: 0.45cm">Dengan hormat,</p>
    <p class="par">{{ p.pembuka }}</p>
    <table class="id">
      <tr v-for="[k, v] in identitas" :key="k"><td class="k">{{ k }}</td><td class="t">:</td><td>{{ v }}</td></tr>
    </table>
    <p v-if="p.alasan" class="par">{{ p.alasan }}</p>
    <p class="par">Sebagai kelengkapan usulan, bersama ini kami lampirkan:</p>
    <ol class="lamp"><li>Surat Pernyataan Bersedia Menjadi Bendahara Dana BOS yang bersangkutan;</li><li>Lembar Usulan Bendahara Dana BOS Tahun Anggaran {{ props.u.ta }} sesuai format Dinas Pendidikan.</li></ol>
    <p class="par">{{ p.penutup }}</p>

    <div class="ttd-kanan"><div>
      Kepala {{ props.u.unit_kerja }},
      <div class="ruang" />
      <b class="u nama-ttd">{{ besarNama(ks.nama) || '……………………………' }}</b>
      <div v-if="ks.pangkat">Pangkat: {{ ks.pangkat }}</div>
      <div>NIP. {{ ks.nip ? formatNip(ks.nip) : titik }}</div>
    </div></div>

    <div v-if="tembusan.length" class="tembusan">
      <u>Tembusan:</u>
      <ol><li v-for="(t, i) in tembusan" :key="i">{{ t }}</li></ol>
    </div>
  </div>
</template>

<style scoped>
.mohon { color: #000; text-align: justify; line-height: 1.35; }
.kepala-surat { width: 100%; border-collapse: collapse; margin-top: 0.3cm; }
.kepala-surat td { padding: 0 4px 0 0; vertical-align: top; } .kepala-surat .l { width: 2.1cm; } .kepala-surat .t { width: 0.4cm; }
.kepala-surat .kanan { text-align: right; white-space: nowrap; }
.perihal { display: inline-block; max-width: 9.5cm; text-align: left; }
.kepada { margin: 0.5cm 0 0.2cm; }
.par { text-indent: 1cm; margin: 0.15cm 0; }
.id { border-collapse: collapse; margin: 0.1cm 0 0.1cm 1cm; }
.id td { padding: 1px 4px 1px 0; vertical-align: top; } .id .k { width: 3.2cm; } .id .t { width: 0.4cm; }
ol.lamp { list-style: decimal; padding-left: 1.6cm; margin: 0.05cm 0 0.1cm; } ol.lamp > li { display: list-item; }
.ttd-kanan { margin-top: 0.6cm; text-align: right; page-break-inside: avoid; break-inside: avoid; }
.ttd-kanan > div { display: inline-block; text-align: left; }
.ruang { height: 2.2cm; } .u { text-decoration: underline; } .nama-ttd { white-space: nowrap; }
.tembusan { margin-top: 0.5cm; font-size: 0.95em; text-align: left; }
.tembusan ol { list-style: decimal; padding-left: 0.6cm; margin: 0; } .tembusan li { display: list-item; }
</style>
