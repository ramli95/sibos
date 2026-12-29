<script setup>
// Dokumen grafik F4: kop, judul, 1–2 gambar grafik, tabel angkanya, dan tanda tangan. Isinya dari utils/grafikCetak.js.
import DokBuku from './DokBuku.vue'
import GambarGrafik from './GambarGrafik.vue'

defineProps({
  profil: { type: Object, required: true }, judul: { type: String, required: true }, subjudul: String,
  gambar: { type: Array, required: true }, kolom: { type: Array, required: true }, baris: { type: Array, required: true }, ringkasan: { type: Array, default: () => [] },
  rapat: Boolean, ttd: Object, tanggal: [String, Date],
})
</script>

<template>
  <DokBuku class="dok-grafik" :profil="profil" :judul="judul" :subjudul="subjudul" :kolom="kolom" :baris="baris" :ringkasan="ringkasan" :ttd="ttd" :tanggal="tanggal" :nomor="false" :kecil="rapat">
    <template #atas><div v-for="(g, i) in gambar" :key="i" class="gambar jangan-potong"><GambarGrafik :g="g" /></div></template>
  </DokBuku>
</template>

<style scoped>
.gambar { margin: 0.25cm 0 0.3cm; page-break-inside: avoid; break-inside: avoid; }
.dok-grafik :deep(.angka-kolom) { display: none; }
.dok-grafik :deep(.tabel th) { vertical-align: middle; }
.dok-grafik :deep(.ttd) { margin-top: 0.4cm; }
.dok-grafik :deep(.ttd .ruang) { height: 1.8cm; }
</style>
