<script setup>
// Blok tanda tangan Kepala Sekolah di kanan (dipakai surat-surat paket kegiatan)
import { computed } from 'vue'
import { formatNip } from '@/utils/validasi'
import { tanggalPanjang } from '@/utils/format'
import { namaGelar, besarNama } from '@/utils/suratDinas'

const props = defineProps({ profil: { type: Object, required: true }, kepsek: Object, tanggal: String, kota: { type: String, default: 'Makassar' }, jabatan: { type: String, default: '' } })
const jabKs = computed(() => `Kepala ${(props.profil.nama_dokumen || 'UPT SPF SMP Negeri 19 Makassar').replace(/^UPT /, 'UPTD ')}`)
</script>

<template>
  <table class="ttd-ks"><tr><td />
    <td>{{ props.kota }}, {{ props.tanggal ? tanggalPanjang(props.tanggal) : '……………………' }}<br /><b>{{ props.jabatan || jabKs }},</b>
      <div class="ruang" />
      <div class="tebal u">{{ besarNama(namaGelar(props.kepsek)) || '……………………………' }}</div>
      <div v-if="props.kepsek?.pangkat">Pangkat : {{ props.kepsek.pangkat }}</div>
      <div>NIP. {{ props.kepsek?.nip ? formatNip(props.kepsek.nip) : '……………………' }}</div>
    </td></tr></table>
</template>

<style scoped>
.ttd-ks { width: 100%; margin-top: 0.6cm; border-collapse: collapse; page-break-inside: avoid; color: #000; }
.ttd-ks td { vertical-align: top; } .ttd-ks td:first-child { width: 50%; }
.ruang { height: 2.3cm; } .tebal { font-weight: bold; } .u { text-decoration: underline; }
</style>
