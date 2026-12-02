<script setup>
import { kotaTtd } from '@/services/cetak'
// Surat Tanda Terima — bukti penyerahan dokumen (mis. berkas perubahan RKAS ke Dinas). Isian penerima boleh
// dikosongkan agar ditulis tangan oleh penerima saat menerima.
import { computed } from 'vue'
import KopSurat from './KopSurat.vue'
import { tanggalPanjang } from '@/utils/format'

const props = defineProps({ profil: { type: Object, required: true }, tt: { type: Object, required: true } })
const p = computed(() => props.tt.penerima || {})
const isi = (v) => v || ''
</script>

<template>
  <div class="tt">
    <KopSurat :profil="props.profil" />
    <div class="judul">SURAT TANDA TERIMA</div>
    <p style="margin-top: 1.1cm">Sudah diterima dokumen <b>{{ props.tt.dokumen }}</b> dengan data :</p>
    <table class="isi">
      <tr><td class="k">Nomor Surat</td><td>: {{ props.tt.nomor_surat || '……………………………………' }}</td></tr>
      <tr><td class="k">Tanggal Surat</td><td>: {{ props.tt.tanggal_surat ? tanggalPanjang(props.tt.tanggal_surat) : '……………………' }}</td></tr>
      <tr><td class="k">Satuan Pendidikan</td><td>: {{ props.tt.satdik }}</td></tr>
    </table>
    <p class="tebal" style="margin-top: 0.9cm">Penerima :</p>
    <table class="isi penerima">
      <tr v-for="[l, v] in [['Nama', p.nama], ['NIP', p.nip], ['Jabatan', p.jabatan], ['Unit Kerja', p.unit], ['No. Telepon', p.telepon]]" :key="l">
        <td class="k">{{ l }}</td><td>: <span :class="!isi(v) && 'kosong'">{{ isi(v) }}</span></td></tr>
    </table>
    <table class="ttd"><tr><td />
      <td>{{ kotaTtd }}, {{ props.tt.tanggal_terima ? tanggalPanjang(props.tt.tanggal_terima) : '……………………………' }}<br />Yang menerima,
        <div class="ruang" />
        <div :class="p.nama ? 'tebal u' : 'titik'">{{ p.nama || '' }}</div>
      </td></tr></table>
  </div>
</template>

<style scoped>
.tt { color: #000; }
.tebal { font-weight: bold; } .u { text-decoration: underline; }
.judul { margin-top: 0.5cm; text-align: center; font-size: 15pt; font-weight: bold; text-decoration: underline; }
.isi { border-collapse: collapse; margin-top: 0.15cm; } .isi td { padding: 4px 4px 4px 0; vertical-align: top; } .isi .k { width: 4.2cm; }
.penerima td { padding: 7px 4px 7px 0; }
.kosong { display: inline-block; width: 7cm; border-bottom: 1px dotted #000; }
.ttd { width: 100%; margin-top: 0.8cm; border-collapse: collapse; } .ttd td { vertical-align: top; } .ttd td:first-child { width: 60%; }
.ruang { height: 2.2cm; }
.titik { width: 5.5cm; border-bottom: 1px dotted #000; height: 1em; }
</style>
