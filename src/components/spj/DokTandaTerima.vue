<script setup>
// Gelombang 3 (no. 41): tanda terima perorangan, mis. sopir sewa mobil/transpor.
// Kolektif: satu daftar dengan tanda tangan; individu: satu lembar per orang.
import { computed } from 'vue'
import { rupiah, terbilang, tanggalPanjang } from '@/utils/format'
import KopSurat from '@/components/cetak/KopSurat.vue'
import TtdKolom from './TtdKolom.vue'
const props = defineProps({ b: Object, k: Object, profil: Object, orang: { type: Array, default: () => [] }, individu: Boolean })
const tgl = computed(() => props.b.tgl_lunas || props.b.tgl_terima || props.b.tgl_kegiatan || props.b.tgl_pesanan)
const total = computed(() => props.orang.reduce((s, x) => s + (Number(x.nilai) || 0), 0))
const r = (n) => rupiah(n, { tanpaRp: true })
const x = computed(() => props.orang[0] || {})
</script>

<template>
  <KopSurat :profil="profil" />
  <template v-if="individu">
    <div class="judul">Tanda Terima</div>
    <div class="nomor">&nbsp;</div>
    <table class="isian" style="width: 100%">
      <tr><td class="lb" style="width: 4cm">Sudah terima dari</td><td class="tt">:</td><td>Bendahara BOSP {{ k.sekolah.nama }}</td></tr>
      <tr><td class="lb">Uang sebesar</td><td class="tt">:</td><td><b>Rp {{ r(x.nilai) }},-</b></td></tr>
      <tr><td class="lb">Terbilang</td><td class="tt">:</td><td class="miring">{{ terbilang(Number(x.nilai) || 0) }}</td></tr>
      <tr><td class="lb">Untuk</td><td class="tt">:</td><td>{{ x.uraian || `${x.peran || 'Jasa'} — ${b.nama_pekerjaan}` }}</td></tr>
    </table>
    <TtdKolom style="margin-top: 0.8cm" :kolom="[
      { atas: 'Mengetahui,', ...k.bendahara(tgl) },
      { tanggal: `${k.sekolah.kota}, ${tanggalPanjang(tgl)}`, atas: 'Yang menerima,', jabatan: x.peran || '', nama: x.nama },
    ]" />
  </template>
  <template v-else>
    <div class="judul">Daftar Tanda Terima</div>
    <div class="nomor">&nbsp;</div>
    <table class="isian">
      <tr><td class="lb">Kegiatan</td><td class="tt">:</td><td>{{ b.nama_pekerjaan }}</td></tr>
      <tr><td class="lb">Tanggal</td><td class="tt">:</td><td>{{ tanggalPanjang(tgl) }}</td></tr>
    </table>
    <table class="tabel zig" style="margin-top: 0.2cm">
      <thead><tr><th style="width: 0.8cm">No</th><th>Nama</th><th style="width: 2.6cm">Sebagai</th><th>Uraian</th><th style="width: 2.8cm">Jumlah (Rp)</th><th style="width: 4.4cm" colspan="2">Tanda Tangan</th></tr></thead>
      <tbody>
        <tr v-for="(o, i) in orang" :key="i" style="height: 1.1cm">
          <td class="tengah">{{ i + 1 }}</td><td>{{ o.nama }}</td><td>{{ o.peran }}</td><td>{{ o.uraian || '-' }}</td><td class="kanan">{{ r(o.nilai) }}</td>
          <td style="width: 2.2cm; vertical-align: top">{{ i % 2 === 0 ? `${i + 1}.` : '' }}</td><td style="width: 2.2cm; vertical-align: top">{{ i % 2 === 1 ? `${i + 1}.` : '' }}</td>
        </tr>
        <tr class="tebal"><td colspan="4" class="kanan">JUMLAH</td><td class="kanan">{{ r(total) }}</td><td colspan="2" /></tr>
      </tbody>
    </table>
    <p class="miring">Terbilang: <b>{{ terbilang(total) }}</b></p>
    <TtdKolom :kolom="[{ atas: 'Mengetahui,', ...k.ks(tgl) }, { tanggal: `${k.sekolah.kota}, ${tanggalPanjang(tgl)}`, atas: 'Bendahara,', ...k.bendahara(tgl), jabatan: '' }]" />
  </template>
</template>
