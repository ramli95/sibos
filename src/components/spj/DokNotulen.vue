<script setup>
// Notulen / laporan singkat kegiatan. Isi berformat (EditorTeks); teks panjang berlanjut ke halaman berikutnya
// per baris saat dicetak (tidak dipindah utuh).
import { computed } from 'vue'
import { tanggalPanjang, NAMA_HARI, dariIso } from '@/utils/format'
import { htmlAman } from '@/utils/teksKaya'
import KopSurat from '@/components/cetak/KopSurat.vue'
import TtdKolom from './TtdKolom.vue'
const props = defineProps({ b: Object, k: Object, profil: Object })
const tgl = computed(() => props.b.tgl_kegiatan || props.b.tgl_terima || props.b.tgl_pesanan)
const hari = computed(() => { const d = dariIso(tgl.value); return d ? NAMA_HARI[d.getDay()] : '' })
const isi = computed(() => htmlAman(props.b.notulen))
const ba = computed(() => props.b.ba_rapat || {})
// Pimpinan rapat ikut tercetak; kosong = Kepala Sekolah. Penanda tangan tetap notulis.
const pimpinan = computed(() => {
  if (ba.value.pimpinan) return ba.value.pimpinan + (ba.value.pimpinan_jabatan ? ` (${ba.value.pimpinan_jabatan})` : '')
  const ks = props.k.ks(tgl.value)
  return ks.nama ? `${ks.nama} (Kepala Sekolah)` : ''
})
</script>

<template>
  <KopSurat :profil="profil" />
  <div class="judul">Notulen / Laporan Singkat</div>
  <div class="nomor">&nbsp;</div>
  <table class="isian">
    <tr><td class="lb">Kegiatan</td><td class="tt">:</td><td>{{ b.nama_pekerjaan }}</td></tr>
    <tr><td class="lb">Hari/Tanggal</td><td class="tt">:</td><td>{{ hari }}, {{ tanggalPanjang(tgl) }}</td></tr>
    <tr><td class="lb">Tempat</td><td class="tt">:</td><td>{{ b.tempat || k.sekolah.nama }}</td></tr>
    <tr v-if="pimpinan"><td class="lb">Pimpinan Rapat</td><td class="tt">:</td><td>{{ pimpinan }}</td></tr>
    <tr v-if="ba.notulis"><td class="lb">Notulis</td><td class="tt">:</td><td>{{ ba.notulis }}</td></tr>
  </table>
  <div class="kotak teks-kaya" style="min-height: 12cm; margin-top: 0.3cm" v-html="isi" />
  <TtdKolom :gambar="k.pakaiGambar" :kolom="[{ atas: 'Mengetahui,', ...k.ks(tgl) }, { tanggal: `${k.sekolah.kota}, ${tanggalPanjang(tgl)}`, atas: 'Notulis,', jabatan: '', nama: ba.notulis || '', nip: ba.notulis_nip || '' }]" />
</template>
