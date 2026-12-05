<script setup>
// Surat Permohonan umum (pasang baru/tambah daya, peminjaman, izin, dsb.) dari Kepala Sekolah.
// Pembuka · isi · penutup masing-masing bisa diformat; satu transaksi bisa punya beberapa surat (prop s).
import { computed } from 'vue'
import { htmlAman } from '@/utils/teksKaya'
import KopSurat from '@/components/cetak/KopSurat.vue'
import KepalaSuratDinas from './KepalaSuratDinas.vue'
import TtdKolom from './TtdKolom.vue'
const props = defineProps({ b: Object, k: Object, profil: Object, s: Object })
const s = computed(() => props.s || props.b.pendukung?.surat_permohonan || {})
</script>

<template>
  <KopSurat :profil="profil" />
  <KepalaSuratDinas :s="s" :kota="k.sekolah.kota" />
  <div class="teks-kaya" v-html="htmlAman(s.pembuka ?? 'Dengan hormat,')" />
  <div class="teks-kaya" style="margin: 0.2cm 0; text-align: justify" v-html="htmlAman(s.isi) || `Sehubungan dengan kegiatan ${b.nama_pekerjaan}, dengan ini kami mengajukan permohonan …`" />
  <div class="teks-kaya" style="text-align: justify" v-html="htmlAman(s.penutup)" />
  <TtdKolom :gambar="k.pakaiGambar" :kolom="[{}, { atas: '', ...k.ks(s.tanggal) }]" />
</template>
