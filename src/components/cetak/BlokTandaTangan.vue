<script setup>
import { kotaTtd } from '@/services/cetak'
import { computed } from 'vue'
// Blok tanda tangan: kiri (Kepala Sekolah), tengah opsional (mis. Komite), kanan (tempat, tanggal, Bendahara).
import { formatNip } from '@/utils/validasi'
import { tanggalPanjang } from '@/utils/format'
const props = defineProps({
  kiri: Object, kanan: Object, tengah: Object, // { label, pejabat }
  tanggal: { type: [String, Date], default: () => new Date() },
  tempat: { type: String, default: '' }, // kosong = Kabupaten/Kota sekolah
  gambar: Boolean,
})
const kolom = computed(() => (props.tengah ? [props.kiri, props.tengah, props.kanan] : [props.kiri, props.kanan]))
const lebar = computed(() => (props.tengah ? '33.3%' : '50%'))
const nama = (p) => (p ? p.nama + (p.gelar ? ', ' + p.gelar : '') : '……………………………')
</script>

<template>
  <!-- Disusun per baris (bukan per kolom) agar ruang tanda tangan, nama, pangkat, dan NIP selalu sejajar
       walaupun jabatan di satu kolom lebih panjang (mis. dua baris). Nama selalu satu baris (lihat pasNamaTtd). -->
  <table class="ttd">
    <tr>
      <td v-for="(s, i) in kolom" :key="i" :style="{ width: lebar }"><span v-if="s" :class="s !== kanan && 'tak-terlihat'">{{ tempat || kotaTtd }}, {{ tanggalPanjang(tanggal) }}</span></td>
    </tr>
    <tr>
      <td v-for="(s, i) in kolom" :key="i" class="jabatan-ttd"><template v-if="s">{{ s.label }}</template></td>
    </tr>
    <tr>
      <td v-for="(s, i) in kolom" :key="i"><div v-if="s" class="ruang"><img v-if="gambar && s.pejabat?.tanda_tangan" :src="s.pejabat.tanda_tangan" alt="" /></div></td>
    </tr>
    <tr>
      <td v-for="(s, i) in kolom" :key="i"><span v-if="s" class="nama nama-ttd">{{ nama(s.pejabat) }}</span></td>
    </tr>
    <tr v-if="kolom.some((s) => s?.pejabat?.pangkat)">
      <td v-for="(s, i) in kolom" :key="i">{{ s?.pejabat?.pangkat || '' }}</td>
    </tr>
    <tr v-if="kolom.some((s) => s?.pejabat?.nip)">
      <td v-for="(s, i) in kolom" :key="i">{{ s?.pejabat?.nip ? 'NIP ' + formatNip(s.pejabat.nip) : '' }}</td>
    </tr>
  </table>
</template>

<style scoped>
.ttd { width: 100%; table-layout: fixed; margin-top: 0.8cm; border-collapse: collapse; page-break-inside: avoid; break-inside: avoid; }
.ttd td { vertical-align: top; padding-left: 1.6cm; } /* ruang stempel di kiri tanda tangan */
.ttd td.jabatan-ttd { white-space: pre-line; } /* jangan pakai kelas "label" (kelas formulir global: display block) */
.nama { white-space: nowrap; }
.tak-terlihat { visibility: hidden; }
.ruang { height: 2.1cm; position: relative; }
.ruang img { position: absolute; left: 0; top: 0.1cm; height: 1.9cm; object-fit: contain; }
.nama { font-weight: bold; text-decoration: underline; }
</style>
