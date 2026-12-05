<script setup>
// Surat Permohonan umum (pasang baru/tambah daya, peminjaman, izin, dsb.) dari Kepala Sekolah
import { computed } from 'vue'
import { htmlAman } from '@/utils/teksKaya'
import KopSurat from '@/components/cetak/KopSurat.vue'
import KepalaSuratDinas from './KepalaSuratDinas.vue'
import TtdKolom from './TtdKolom.vue'
const props = defineProps({ b: Object, k: Object, profil: Object })
const s = computed(() => props.b.pendukung?.surat_permohonan || {})
</script>

<template>
  <KopSurat :profil="profil" />
  <KepalaSuratDinas :s="s" :kota="k.sekolah.kota" />
  <p>Dengan hormat,</p>
  <div class="teks-kaya" style="margin: 0.2cm 0" v-html="htmlAman(s.isi) || `Sehubungan dengan kegiatan ${b.nama_pekerjaan}, dengan ini kami mengajukan permohonan …`" />
  <p style="text-align: justify; text-indent: 1cm">{{ s.penutup }}</p>
  <TtdKolom :gambar="k.pakaiGambar" :kolom="[{}, { atas: '', ...k.ks(s.tanggal) }]" />
</template>
