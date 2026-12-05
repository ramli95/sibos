<script setup>
// Nomor/Lampiran/Perihal + Kepada Yth. untuk surat keluar sekolah (permohonan, permohonan narasumber)
defineProps({ s: { type: Object, required: true }, kota: { type: String, default: 'Makassar' }, tanggal: String })
import { tanggalPanjang } from '@/utils/format'
</script>

<template>
  <table class="isian" style="width: 100%; margin-top: 0.4cm">
    <tr><td class="lb" style="width: 2cm">Nomor</td><td class="tt">:</td><td>{{ s.nomor || '……/……/……' }}</td><td class="kanan">{{ kota }}, {{ tanggalPanjang(tanggal || s.tanggal) }}</td></tr>
    <tr><td class="lb">Lampiran</td><td class="tt">:</td><td colspan="2">{{ s.lampiran || '-' }}</td></tr>
    <tr><td class="lb">Perihal</td><td class="tt">:</td><td colspan="2" class="tebal">{{ s.perihal }}</td></tr>
  </table>
  <div style="margin: 0.45cm 0 0.35cm">
    <div>Kepada Yth.</div>
    <div v-for="(x, i) in (s.kepada || []).filter(Boolean)" :key="i" :class="/^(di-?|tempat)$/i.test(x) ? '' : 'tebal'" :style="/^tempat$/i.test(x) ? 'margin-left: 1cm; text-decoration: underline' : ''">{{ x }}</div>
  </div>
</template>
