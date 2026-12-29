<script setup>
// Sampul bundel laporan bulanan (satu halaman F4 berbingkai). Dengan `bagian` menjadi lembar pembatas antarbagian.
import { computed } from 'vue'
import { formatNip } from '@/utils/validasi'
import { rupiah } from '@/utils/format'

const props = defineProps({
  profil: { type: Object, required: true }, bulan: { type: String, required: true }, tahun: { type: Number, required: true }, tinggi: { type: String, default: '28cm' },
  ringkasan: { type: Array, default: () => [] }, // [[label, angka]]
  ks: Object, bendahara: Object,
  bagian: { type: Object, default: null }, // { huruf, judul, isi: [judul dokumen] }
})
const nama = (p) => (p ? `${p.nama}${p.gelar ? `, ${p.gelar}` : ''}` : '……………………………')
const instansi = computed(() => `PEMERINTAH KOTA ${String(props.profil.kota || 'Makassar').replace(/^Kota\s+/i, '')}`.toUpperCase())
</script>

<template>
  <div class="luar" :style="{ height: tinggi }">
    <div class="dalam">
      <template v-if="bagian">
        <p class="kecil-atas">{{ profil.nama_arkas }}<br />Laporan BOSP {{ bulan }} {{ tahun }}</p>
        <div class="tengah-lembar">
          <p v-if="bagian.huruf" class="huruf">{{ bagian.huruf }}</p>
          <p class="judul-bagian-cetak">{{ bagian.judul }}</p>
          <ol class="isi-bagian"><li v-for="x in bagian.isi" :key="x">{{ x }}</li></ol>
        </div>
      </template>
      <template v-else>
        <img v-if="profil.logo_pemkot" :src="profil.logo_pemkot" alt="" class="logo" crossorigin="anonymous" />
        <p class="instansi">{{ instansi }}<br />DINAS PENDIDIKAN</p>
        <p class="sekolah">{{ profil.nama_arkas }}</p>
        <p class="npsn">NPSN {{ profil.npsn }}</p>
        <div class="tengah-lembar">
          <p class="judul-1">LAPORAN PERTANGGUNGJAWABAN</p>
          <p class="judul-2">DANA BANTUAN OPERASIONAL SATUAN PENDIDIKAN<br />(BOSP) REGULER</p>
          <p class="bulan">BULAN {{ bulan.toUpperCase() }}</p>
          <p class="tahun">TAHUN ANGGARAN {{ tahun }}</p>
          <table class="ringkas"><tr v-for="[l, v] in ringkasan" :key="l"><td>{{ l }}</td><td class="rp">Rp</td><td class="n">{{ rupiah(v, { tanpaRp: true }) }}</td></tr></table>
        </div>
        <table class="pj">
          <tr><td>Kepala Sekolah</td><td>Bendahara BOSP</td></tr>
          <tr><td class="nama">{{ nama(ks) }}</td><td class="nama">{{ nama(bendahara) }}</td></tr>
          <tr><td>{{ ks?.nip ? `NIP ${formatNip(ks.nip)}` : '' }}</td><td>{{ bendahara?.nip ? `NIP ${formatNip(bendahara.nip)}` : '' }}</td></tr>
        </table>
        <p class="alamat">{{ profil.alamat }}</p>
      </template>
    </div>
  </div>
</template>

<style scoped>
.luar { box-sizing: border-box; border: 2.5pt solid #000; padding: 3pt; color: #000; page-break-inside: avoid; break-inside: avoid; }
.dalam { box-sizing: border-box; height: 100%; border: 0.75pt solid #000; padding: 1cm 0.9cm 0.7cm; display: flex; flex-direction: column; align-items: center; text-align: center; line-height: 1.35; }
.logo { height: 3.2cm; width: auto; object-fit: contain; margin-bottom: 0.4cm; }
.instansi { font-size: 13pt; } .sekolah { font-size: 17pt; font-weight: bold; } .npsn { font-size: 11pt; }
.tengah-lembar { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; width: 100%; }
.judul-1 { font-size: 22pt; font-weight: bold; } .judul-2 { font-size: 14pt; margin-top: 0.1cm; }
.bulan { margin-top: 1cm; font-size: 30pt; font-weight: bold; letter-spacing: 0.04em; } .tahun { font-size: 16pt; }
.ringkas { margin-top: 1.1cm; border-collapse: collapse; font-size: 12pt; min-width: 10.5cm; }
.ringkas td { padding: 3pt 6pt; border-bottom: 0.5pt solid #777; text-align: left; } .ringkas .rp { width: 0.8cm; } .ringkas .n { text-align: right; }
.pj { width: 100%; table-layout: fixed; font-size: 11.5pt; } .pj .nama { font-weight: bold; }
.alamat { margin-top: 0.7cm; border-top: 0.75pt solid #000; padding-top: 0.2cm; font-size: 10pt; width: 100%; }
.kecil-atas { font-size: 11pt; }
.huruf { font-size: 60pt; font-weight: bold; line-height: 1; } .judul-bagian-cetak { margin-top: 0.4cm; font-size: 24pt; font-weight: bold; text-transform: uppercase; }
.isi-bagian { margin-top: 0.9cm; padding-left: 0.6cm; font-size: 12.5pt; text-align: left; list-style: decimal; line-height: 1.55; }
</style>
