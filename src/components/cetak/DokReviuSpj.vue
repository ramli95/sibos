<script setup>
// Laporan Reviu SPJ (F4 tegak, Times New Roman): ringkasan risiko, daftar temuan, rincian tiap temuan
// (Kondisi – Kriteria – Akibat – Rekomendasi – tindak lanjut), daftar yang perlu dilengkapi, batas reviu, tanda tangan.
import { computed } from 'vue'
import KopSurat from './KopSurat.vue'
import BlokTandaTangan from './BlokTandaTangan.vue'
import { KELOMPOK_TEMUAN, PRIORITAS, STATUS_TEMUAN, BATAS_REVIU } from '@/config/reviuSpj'
import { tanggalPanjang, keIso } from '@/utils/format'

const props = defineProps({
  profil: { type: Object, required: true },
  tahun: { type: Number, required: true },
  temuan: { type: Array, default: () => [] },
  risiko: { type: String, default: 'aman' },
  hitung: { type: Object, default: () => ({}) },
  diperiksa: { type: Array, default: () => [] },
  riwayat: { type: Array, default: () => [] },
  kepsek: Object,
  bendahara: Object,
})
const hariIni = keIso()
const RISIKO = { tinggi: 'Tinggi', sedang: 'Sedang', rendah: 'Rendah', aman: 'Aman (tidak ada temuan yang perlu tindakan)' }
const perlu = computed(() => props.temuan.filter((t) => t.status === 'perlu'))
// Huruf bagian setelah A (Ringkasan), B (Rincian bila ada), C (Perlu dilengkapi bila ada)
const huruf = (n) => 'ABCDEFG'[1 + (props.temuan.length ? 1 : 0) + (perlu.value.length ? 1 : 0) + n]
const unit = computed(() => props.profil.nama_dokumen || 'UPT SPF SMP Negeri 19 Makassar')
</script>

<template>
  <div class="pra">
    <KopSurat :profil="props.profil" />
    <div class="tengah tebal judul">LAPORAN REVIU SURAT PERTANGGUNGJAWABAN (SPJ)<br />DANA BOSP TAHUN ANGGARAN {{ props.tahun }}</div>
    <div class="tengah">Keadaan data SIBOS per {{ tanggalPanjang(hariIni) }}</div>

    <p class="sub">A. Ringkasan</p>
    <p class="par">Reviu dilakukan otomatis atas seluruh data transaksi Dana BOSP {{ unit }} yang tercatat di SIBOS.
      Tingkat risiko indikatif: <b>{{ RISIKO[props.risiko] }}</b>. Ditemukan <b>{{ props.temuan.length }}</b> potensi temuan; yang masih perlu tindakan
      <b>{{ props.hitung.perlu || 0 }}</b> (prioritas tinggi {{ props.hitung.tinggi || 0 }}, sedang {{ props.hitung.sedang || 0 }}, rendah {{ props.hitung.rendah || 0 }}).
      Hasil ini bukan pendapat audit.</p>
    <table v-if="props.temuan.length" class="tabel">
      <thead><tr><th style="width: 0.9cm">No</th><th>Potensi Temuan</th><th style="width: 3.4cm">Kelompok</th><th style="width: 1.7cm">Prioritas</th><th style="width: 3cm">Status</th></tr></thead>
      <tbody>
        <tr v-for="(t, i) in props.temuan" :key="t.id"><td class="tengah">{{ i + 1 }}</td><td>{{ t.judul }}</td><td>{{ KELOMPOK_TEMUAN[t.kelompok].judul }}</td><td class="tengah">{{ PRIORITAS[t.prioritas].label }}</td><td>{{ STATUS_TEMUAN[t.status].label }}</td></tr>
      </tbody>
    </table>

    <template v-if="props.temuan.length">
      <p class="sub">B. Rincian Temuan</p>
      <div v-for="(t, i) in props.temuan" :key="t.id" class="temuan">
        <p class="tebal judul-bab">Temuan {{ i + 1 }}: {{ t.judul }} <span class="normal">(prioritas {{ PRIORITAS[t.prioritas].label.toLowerCase() }})</span></p>
        <table class="kkar">
          <tr><td class="k">Kondisi</td><td class="t">:</td><td>{{ t.kondisi }}</td></tr>
          <tr><td class="k">Kriteria</td><td class="t">:</td><td>{{ t.kriteria }}</td></tr>
          <tr><td class="k">Akibat</td><td class="t">:</td><td>{{ t.akibat }}</td></tr>
          <tr><td class="k">Rekomendasi</td><td class="t">:</td><td><ol class="rek"><li v-for="(r, j) in t.rekomendasi" :key="j">{{ r }}</li></ol></td></tr>
          <tr v-if="t.tautan?.length"><td class="k">Transaksi</td><td class="t">:</td><td>{{ t.tautan.slice(0, 8).map((x) => x.label).join('; ') }}{{ t.tautan.length > 8 ? `; dan ${t.tautan.length - 8} lainnya` : '' }}</td></tr>
          <tr><td class="k">Tindak lanjut</td><td class="t">:</td><td>{{ STATUS_TEMUAN[t.status].label }}{{ t.catatan ? ' — ' + t.catatan : '' }}</td></tr>
        </table>
      </div>
    </template>

    <template v-if="perlu.length">
      <p class="sub">C. Yang Perlu Dilengkapi Sebelum SPJ Diserahkan</p>
      <table class="cek">
        <tr v-for="t in perlu" :key="t.id"><td class="kotak">☐</td><td>{{ t.rekomendasi[0] }} <i>(Temuan {{ props.temuan.indexOf(t) + 1 }})</i></td></tr>
      </table>
    </template>

    <template v-if="props.riwayat.length > 1">
      <p class="sub">{{ huruf(0) }}. Riwayat per Bulan</p>
      <table class="tabel" style="width: auto; min-width: 60%">
        <thead><tr><th>Bulan</th><th>Tinggi</th><th>Sedang</th><th>Rendah</th><th>Ditindaklanjuti</th></tr></thead>
        <tbody><tr v-for="r in props.riwayat" :key="r.k"><td>{{ r.bulan }} {{ props.tahun }}</td><td class="tengah">{{ r.tinggi }}</td><td class="tengah">{{ r.sedang }}</td><td class="tengah">{{ r.rendah }}</td><td class="tengah">{{ r.selesai }}</td></tr></tbody>
      </table>
    </template>
    <p class="sub">{{ huruf(props.riwayat.length > 1 ? 1 : 0) }}. Yang Diperiksa dan Batas Reviu</p>
    <ol class="rek"><li v-for="d in props.diperiksa" :key="d.kelompok">{{ KELOMPOK_TEMUAN[d.kelompok].judul }}: {{ d.judul }}.</li></ol>
    <p class="par">{{ BATAS_REVIU }}</p>

    <BlokTandaTangan :kiri="{ label: 'Mengetahui,\nKepala Sekolah,', pejabat: props.kepsek }" :kanan="{ label: 'Bendahara BOSP,', pejabat: props.bendahara }" :tanggal="hariIni" />
  </div>
</template>

<style scoped>
.pra { color: #000; text-align: justify; }
.tengah { text-align: center; } .tebal { font-weight: bold; } .normal { font-weight: normal; }
.judul { margin-top: 0.4cm; line-height: 1.35; }
.sub { font-weight: bold; margin: 0.4cm 0 0.15cm; }
.par { margin: 0.1cm 0; }
.tabel { width: 100%; border-collapse: collapse; margin: 0.15cm 0; font-size: 0.92em; text-align: left; }
.tabel th, .tabel td { border: 1px solid #000; padding: 2px 5px; vertical-align: top; }
.tabel th { text-align: center; background: #eef2f7; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.temuan { margin: 0.25cm 0 0.3cm; }
.kkar { width: 100%; border-collapse: collapse; }
.kkar td { padding: 1px 4px 1px 0; vertical-align: top; } .kkar .k { width: 2.6cm; } .kkar .t { width: 0.3cm; }
ol.rek { list-style: decimal; padding-left: 0.6cm; margin: 0; } ol.rek > li { display: list-item; }
.cek { width: 100%; border-collapse: collapse; } .cek td { vertical-align: top; padding: 1px 4px 1px 0; } .cek .kotak { width: 0.6cm; }
</style>
