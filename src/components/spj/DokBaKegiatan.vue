<script setup>
// Berita Acara Pelaksanaan Pelatihan / Kegiatan / Lomba / Ujian
import { computed } from 'vue'
import { tanggalKata, tanggalPanjang } from '@/utils/format'
import { hariTanggal } from '@/utils/suratDinas'
import { htmlAman } from '@/utils/teksKaya'
import KopSurat from '@/components/cetak/KopSurat.vue'
import TtdKolom from './TtdKolom.vue'
const props = defineProps({ b: Object, k: Object, profil: Object })
const s = computed(() => props.b.pendukung?.ba_kegiatan || {})
const tgl = computed(() => s.value.tanggal_selesai || s.value.tanggal_mulai || props.b.tgl_kegiatan)
const pj = computed(() => props.k.penanggungJawab(s.value.pj, tgl.value))
</script>

<template>
  <KopSurat :profil="profil" />
  <div class="judul">Berita Acara Pelaksanaan {{ s.jenis || 'Kegiatan' }}</div>
  <div class="nomor">Nomor: {{ s.nomor || '……………………' }}</div>
  <p style="text-align: justify">Pada hari ini {{ tanggalKata(s.tanggal_mulai || tgl) }}, telah dilaksanakan {{ (s.jenis || 'kegiatan').toLowerCase() }} dengan keterangan sebagai berikut:</p>
  <table class="isian" style="margin-left: 0.6cm">
    <tr><td class="lb" style="width: 3.6cm">Nama {{ (s.jenis || 'kegiatan').toLowerCase() }}</td><td class="tt">:</td><td class="tebal">{{ b.nama_pekerjaan }}</td></tr>
    <tr v-if="s.penyelenggara"><td class="lb">Penyelenggara</td><td class="tt">:</td><td>{{ s.penyelenggara }}</td></tr>
    <tr><td class="lb">Hari/Tanggal</td><td class="tt">:</td><td>{{ hariTanggal(s.tanggal_mulai, s.tanggal_selesai) }}</td></tr>
    <tr><td class="lb">Tempat</td><td class="tt">:</td><td>{{ s.tempat || k.sekolah.nama }}</td></tr>
    <tr v-if="s.jumlah_peserta"><td class="lb">Jumlah peserta</td><td class="tt">:</td><td>{{ s.jumlah_peserta }} orang</td></tr>
  </table>
  <p class="tebal" style="margin-top: 0.2cm">Hasil pelaksanaan:</p>
  <div class="kotak teks-kaya" style="min-height: 5cm" v-html="htmlAman(s.hasil)" />
  <p style="text-align: justify; margin-top: 0.2cm">Demikian berita acara ini dibuat dengan sebenarnya untuk dipergunakan sebagaimana mestinya.</p>
  <TtdKolom :gambar="k.pakaiGambar" :kolom="k.kolomPj(tgl, pj, 'Penanggung Jawab,')" />
</template>
