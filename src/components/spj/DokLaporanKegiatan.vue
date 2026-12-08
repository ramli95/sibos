<script setup>
// Laporan Hasil Kegiatan / Laporan Perjalanan Dinas / Berita Acara Home Visit / Laporan Pengembangan Diri
import { computed } from 'vue'
import { tanggalPanjang, tanggalKata } from '@/utils/format'
import { hariTanggal } from '@/utils/suratDinas'
import { htmlAman } from '@/utils/teksKaya'
import KopSurat from '@/components/cetak/KopSurat.vue'
import TtdKolom from './TtdKolom.vue'
const props = defineProps({ b: Object, k: Object, profil: Object })
const s = computed(() => props.b.pendukung?.laporan_kegiatan || {})
const homeVisit = computed(() => /home visit/i.test(s.value.jenis || ''))
const tgl = computed(() => s.value.tanggal_selesai || s.value.tanggal_mulai || props.b.tgl_kegiatan)
const pelapor = computed(() => s.value.pelapor || {})
</script>

<template>
  <KopSurat :profil="profil" />
  <div class="judul">{{ s.jenis || 'Laporan Hasil Kegiatan' }}</div>
  <div class="nomor tebal">{{ b.nama_pekerjaan }}</div>
  <template v-if="homeVisit">
    <p style="text-align: justify">Pada hari ini {{ tanggalKata(s.tanggal_mulai || tgl) }}, telah dilaksanakan kunjungan rumah (home visit) dengan keterangan:</p>
    <table class="isian" style="margin-left: 0.6cm">
      <tr><td class="lb" style="width: 3.6cm">Nama siswa</td><td class="tt">:</td><td class="tebal">{{ s.siswa?.nama }}</td></tr>
      <tr><td class="lb">Kelas</td><td class="tt">:</td><td>{{ s.siswa?.kelas }}</td></tr>
      <tr><td class="lb">Orang tua/wali</td><td class="tt">:</td><td>{{ s.siswa?.ortu }}</td></tr>
      <tr><td class="lb">Alamat</td><td class="tt">:</td><td>{{ s.siswa?.alamat || s.tempat }}</td></tr>
    </table>
  </template>
  <template v-else>
    <p class="tebal" style="margin-top: 0.2cm">A. Dasar</p>
    <p style="margin-left: 0.6cm; text-align: justify">{{ s.dasar || `Surat Tugas Kepala ${k.sekolah.nama}` }}</p>
    <p class="tebal" style="margin-top: 0.15cm">B. Maksud dan Tujuan</p>
    <div class="teks-kaya" style="margin-left: 0.6cm; text-align: justify" v-html="htmlAman(s.tujuan) || '-'" />
    <p class="tebal" style="margin-top: 0.15cm">C. Waktu dan Tempat</p>
    <table class="isian" style="margin-left: 0.6cm"><tr><td class="lb" style="width: 3cm">Hari/Tanggal</td><td class="tt">:</td><td>{{ hariTanggal(s.tanggal_mulai, s.tanggal_selesai) }}</td></tr><tr><td class="lb">Tempat</td><td class="tt">:</td><td>{{ s.tempat || '-' }}</td></tr></table>
  </template>
  <p class="tebal" style="margin-top: 0.15cm">{{ homeVisit ? 'Permasalahan & hasil kunjungan' : 'D. Hasil Kegiatan' }}</p>
  <div class="teks-kaya" style="margin-left: 0.6cm; min-height: 4cm" v-html="htmlAman(s.hasil)" />
  <template v-if="s.saran">
    <p class="tebal" style="margin-top: 0.15cm">{{ homeVisit ? 'Tindak lanjut' : 'E. Kesimpulan dan Saran' }}</p>
    <div class="teks-kaya" style="margin-left: 0.6cm; text-align: justify" v-html="htmlAman(s.saran)" />
  </template>
  <p style="text-align: justify; margin-top: 0.2cm">Demikian {{ (s.jenis || 'laporan').toLowerCase() }} ini dibuat untuk dipergunakan sebagaimana mestinya.</p>
  <TtdKolom :gambar="k.pakaiGambar" :kolom="[{ atas: 'Mengetahui,', ...k.ks(tgl) }, { tanggal: `${k.sekolah.kota}, ${tanggalPanjang(tgl)}`, atas: homeVisit ? 'Guru yang berkunjung,' : 'Penyusun Laporan,', jabatan: pelapor.jabatan || '', nama: pelapor.nama || '', nip: pelapor.nip || '' }]" />
</template>
