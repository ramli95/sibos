<script setup>
// Lampiran foto: 2, 4 atau 6 foto per halaman, dengan keterangan
import { computed } from 'vue'
import { tanggalPanjang } from '@/utils/format'
const props = defineProps({ b: Object, k: Object, foto: { type: Array, default: () => [] }, perHalaman: { type: Number, default: 4 }, ke: { type: Number, default: 1 }, dari: { type: Number, default: 1 }, judul: { type: String, default: '' } })
// 2 foto: satu kolom (atas–bawah). 4 foto: 2 × 2 memenuhi halaman. 6 foto: 2 × 3.
const kolom = computed(() => (props.perHalaman === 2 ? 1 : 2))
const baris = computed(() => { const r = []; for (let i = 0; i < props.foto.length; i += kolom.value) r.push(props.foto.slice(i, i + kolom.value)); return r })
const tinggi = computed(() => ({ 2: '11.4cm', 4: '10.8cm', 6: '5.6cm' }[props.perHalaman] || '10.8cm'))
const honor = computed(() => props.b.jenis === 'honor' || (props.b.item || []).some((i) => i.jenis === 'konsumsi'))
</script>

<template>
  <div class="judul polos">{{ judul || (honor ? 'Dokumentasi Kegiatan' : 'Lampiran Foto Berita Acara Serah Terima') }}</div>
  <div class="sub tebal">{{ b.nama_pekerjaan }}</div>
  <div class="nomor kecil">
    <template v-if="judul && b.rekanan?.nama_usaha">{{ b.rekanan.nama_usaha }} · </template><template v-if="!judul && b.nomor?.bast">BAST Nomor {{ b.nomor.bast }} · </template>{{ tanggalPanjang(b.tgl_terima || b.tgl_kegiatan || b.tgl_lunas) }}<template v-if="dari > 1"> · Halaman {{ ke }} dari {{ dari }}</template>
  </div>
  <table class="foto-grid">
    <tr v-for="(r, i) in baris" :key="i">
      <td v-for="f in r" :key="f.id" :style="{ width: kolom === 1 ? '100%' : '50%' }"><img :src="f.data" :style="{ height: tinggi }" alt="" /><div class="ket">{{ f.keterangan }}</div></td>
      <td v-if="kolom === 2 && r.length === 1" style="border: none" />
    </tr>
  </table>
</template>
