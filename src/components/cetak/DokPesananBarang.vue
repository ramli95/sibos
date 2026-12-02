<script setup>
import { kotaTtd } from '@/services/cetak'
// Surat Pesanan Barang (Pengurus Barang / Tata Usaha) — F4 tegak, Times New Roman.
import { computed } from 'vue'
import KopSurat from './KopSurat.vue'
import { rupiah, tanggalPanjang } from '@/utils/format'
import { formatNip } from '@/utils/validasi'

const props = defineProps({ profil: { type: Object, required: true }, p: { type: Object, required: true }, kepsek: Object, pengurus: Object })
const adaHarga = computed(() => (props.p.butir || []).some((u) => Number(u.harga) > 0))
const total = computed(() => (props.p.butir || []).reduce((a, u) => a + (Number(u.jumlah) || 0) * (Number(u.harga) || 0), 0))
const nm = (x) => (x ? x.nama + (x.gelar ? ', ' + x.gelar : '') : '……………………………')
</script>

<template>
  <div class="sp">
    <KopSurat :profil="props.profil" />
    <div class="judul">SURAT PESANAN BARANG</div>
    <div class="tengah">Nomor : {{ props.p.nomor || '……………………' }}</div>
    <p style="margin-top: 0.5cm">Kepada Yth.<br /><b>{{ props.p.kepada || '……………………' }}</b><br /><template v-if="props.p.alamat">{{ props.p.alamat }}<br /></template>di-<br /><span style="margin-left: 1cm">Tempat</span></p>
    <p class="rata">Dengan hormat, bersama ini kami memesan barang sebagai berikut<template v-if="props.p.keperluan"> untuk keperluan {{ props.p.keperluan }}</template>:</p>
    <table class="tbl">
      <thead><tr><th style="width: 1cm">No</th><th>Nama Barang</th><th style="width: 2cm">Jumlah</th><th style="width: 2.4cm">Satuan</th><th v-if="adaHarga" style="width: 3cm">Harga (Rp)</th><th v-if="adaHarga" style="width: 3.2cm">Jumlah (Rp)</th></tr></thead>
      <tbody>
        <tr v-for="(u, i) in props.p.butir" :key="i"><td class="c">{{ i + 1 }}</td><td>{{ u.nama }}</td><td class="c">{{ u.jumlah }}</td><td class="c">{{ u.satuan }}</td>
          <td v-if="adaHarga" class="r">{{ u.harga ? rupiah(u.harga, { tanpaRp: true }) : '' }}</td><td v-if="adaHarga" class="r">{{ u.harga ? rupiah(u.harga * u.jumlah, { tanpaRp: true }) : '' }}</td></tr>
        <tr v-if="adaHarga"><td colspan="5" class="c"><b>JUMLAH</b></td><td class="r"><b>{{ rupiah(total, { tanpaRp: true }) }}</b></td></tr>
      </tbody>
    </table>
    <p class="rata">Mohon barang tersebut dapat dikirim/diserahkan kepada kami. Atas kerja samanya diucapkan terima kasih.</p>
    <table class="ttd"><tr>
      <td>Mengetahui,<br />Kepala Sekolah,<div class="ruang" /><b class="u">{{ nm(props.kepsek) }}</b><br />NIP. {{ props.kepsek?.nip ? formatNip(props.kepsek.nip) : '……………………' }}</td>
      <td>{{ kotaTtd }}, {{ tanggalPanjang(props.p.tanggal) }}<br />Pengurus Barang,<div class="ruang" /><b class="u">{{ nm(props.pengurus) }}</b><br />NIP. {{ props.pengurus?.nip ? formatNip(props.pengurus.nip) : '……………………' }}</td>
    </tr></table>
  </div>
</template>

<style scoped>
.sp { color: #000; font-size: 12pt; line-height: 1.4; }
.judul { margin-top: 0.4cm; text-align: center; font-weight: bold; font-size: 14pt; text-decoration: underline; } .tengah { text-align: center; }
.rata { text-align: justify; margin: 0.25cm 0; }
.tbl { width: 100%; border-collapse: collapse; font-size: 11pt; } .tbl th, .tbl td { border: 1px solid #000; padding: 3px 5px; } .tbl th { text-align: center; }
.c { text-align: center; } .r { text-align: right; white-space: nowrap; }
.ttd { width: 100%; margin-top: 0.6cm; border-collapse: collapse; page-break-inside: avoid; } .ttd td { width: 50%; vertical-align: top; padding-left: 0.8cm; }
.ruang { height: 2.2cm; } .u { text-decoration: underline; }
</style>
