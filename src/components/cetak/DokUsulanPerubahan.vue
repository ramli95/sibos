<script setup>
// Surat permohonan persetujuan pergeseran/perubahan anggaran BOS + lampiran Telaah (format Dinas Pendidikan Kota Makassar).
// F4 tegak, Times New Roman. Angka per SNP sebelum/sesudah dihitung dari dua versi RKAS.
import { computed } from 'vue'
import KopSurat from './KopSurat.vue'
import { formatNip } from '@/utils/validasi'
import { tanggalPanjang, rupiah } from '@/utils/format'

const props = defineProps({
  profil: { type: Object, required: true },
  u: { type: Object, required: true }, // isian surat (nomor, tanggal, sifat, perihal, tujuan, sapaan, paragraf…, alasan[])
  snp: { type: Array, required: true }, // [{ nama, sebelum, sesudah }]
  kepsek: Object,
})
const HURUF = 'abcdefghijklmnopqrstuvwxyz'
const rp = (n) => `${rupiah(n)},00`
const tot = computed(() => ({ sebelum: props.snp.reduce((s, x) => s + x.sebelum, 0), sesudah: props.snp.reduce((s, x) => s + x.sesudah, 0) }))
const selisih = computed(() => tot.value.sesudah - tot.value.sebelum)
const nmKepsek = computed(() => (props.kepsek ? [props.kepsek.gelar_depan, props.kepsek.nama].filter(Boolean).join(' ') + (props.kepsek.gelar ? ', ' + props.kepsek.gelar : '') : '……………………'))
const kata = computed(() => (props.u.jenis === 'perubahan' ? 'perubahan' : 'pergeseran'))
</script>

<template>
  <div class="usul">
    <KopSurat :profil="props.profil" />
    <p class="kanan">{{ u.kota || 'Makassar' }}, {{ tanggalPanjang(u.tanggal) }}</p>
    <table class="id">
      <tr><td>Nomor</td><td>:</td><td>{{ u.nomor || '……………………' }}</td></tr>
      <tr><td>Sifat</td><td>:</td><td>{{ u.sifat || 'Biasa' }}</td></tr>
      <tr><td>Lampiran</td><td>:</td><td>{{ u.lampiran || '1 (satu) berkas' }}</td></tr>
      <tr><td>Perihal</td><td>:</td><td><b>{{ u.perihal }}</b></td></tr>
    </table>
    <div class="kepada">Yth.<br />{{ u.tujuan }}<br />Di –<br /><span style="padding-left: 1cm">{{ u.tempat_tujuan || 'Makassar' }}</span></div>
    <p>Dengan hormat,</p>
    <p class="par">{{ u.pembuka }}</p>
    <p class="par">{{ u.alasan_singkat }}</p>
    <p class="par">Sebagai bahan pertimbangan, bersama ini kami lampirkan telaah yang memuat alasan serta rincian {{ kata }} anggaran tersebut.</p>
    <p class="par">Demikian permohonan ini kami sampaikan. Atas perhatian dan persetujuan {{ u.sapaan || 'Bapak/Ibu' }}, kami ucapkan terima kasih.</p>
    <table class="ttd"><tr><td /><td>Kepala Sekolah<div class="ruang" /><b>{{ nmKepsek }}</b><div v-if="kepsek?.nip">NIP. {{ formatNip(kepsek.nip) }}</div></td></tr></table>

    <!-- Lampiran: Telaah -->
    <div class="halaman-baru">
      <table class="id">
        <tr><td>Nomor</td><td>:</td><td>{{ u.nomor || '……………………' }}</td></tr>
        <tr><td>Tanggal</td><td>:</td><td>{{ tanggalPanjang(u.tanggal) }}</td></tr>
        <tr><td>Lampiran</td><td>:</td><td>Telaah {{ kata === 'perubahan' ? 'Perubahan' : 'Pergeseran' }} Anggaran BOS</td></tr>
      </table>
      <ol type="A" class="bab">
        <li><b>Latar Belakang</b><p class="par">{{ u.latar }}</p></li>
        <li><b>Maksud dan Tujuan</b><p class="par">{{ u.maksud }}</p><p class="par">{{ u.tujuan_telaah }}</p></li>
        <li><b>Uraian {{ kata === 'perubahan' ? 'Perubahan' : 'Pergeseran' }} Anggaran</b>
          <ol class="sub">
            <li>Sebelum {{ kata === 'perubahan' ? 'Perubahan' : 'Pergeseran' }}
              <table class="snp"><tr v-for="(x, i) in snp" :key="`a${i}`"><td class="h">{{ HURUF[i] }}.</td><td>{{ x.nama }}</td><td class="t">:</td><td class="n">{{ rp(x.sebelum) }}</td></tr>
                <tr class="tebal"><td /><td>Total Anggaran</td><td class="t">:</td><td class="n">{{ rp(tot.sebelum) }}</td></tr></table></li>
            <li>Sesudah {{ kata === 'perubahan' ? 'Perubahan' : 'Pergeseran' }}
              <table class="snp"><tr v-for="(x, i) in snp" :key="`b${i}`"><td class="h">{{ HURUF[i] }}.</td><td>{{ x.nama }}</td><td class="t">:</td><td class="n">{{ rp(x.sesudah) }}</td></tr>
                <tr class="tebal"><td /><td>Total Anggaran</td><td class="t">:</td><td class="n">{{ rp(tot.sesudah) }}</td></tr></table></li>
            <li>Rincian {{ kata === 'perubahan' ? 'Perubahan' : 'Pergeseran' }}
              <table class="snp"><tr v-for="(x, i) in snp" :key="`c${i}`"><td class="h">{{ HURUF[i] }}.</td><td>{{ x.nama }}</td><td class="t">:</td>
                <td class="n">{{ x.sesudah === x.sebelum ? 'tetap' : x.sesudah > x.sebelum ? 'bertambah' : 'berkurang' }} {{ x.sesudah === x.sebelum ? '' : rp(Math.abs(x.sesudah - x.sebelum)) }}</td></tr>
                <tr class="tebal"><td /><td>Total Selisih</td><td class="t">:</td><td class="n">{{ rp(Math.abs(selisih)) }}{{ selisih === 0 ? ' (seimbang / tidak mengubah total pagu)' : selisih > 0 ? ' (pagu bertambah)' : ' (pagu berkurang)' }}</td></tr></table></li>
          </ol></li>
        <li><b>Alasan {{ kata === 'perubahan' ? 'Perubahan' : 'Pergeseran' }}</b><ol class="sub"><li v-for="(a, i) in u.alasan" :key="i">{{ a }}</li></ol></li>
        <li><b>Dampak {{ kata === 'perubahan' ? 'Perubahan' : 'Pergeseran' }}</b><p class="par">{{ u.dampak }}</p></li>
        <li><b>Penutup</b><p class="par">{{ u.penutup }}</p><p class="par">Atas perhatian dan persetujuan yang diberikan, kami ucapkan terima kasih.</p></li>
      </ol>
      <table class="ttd"><tr><td /><td>{{ u.kota || 'Makassar' }}, {{ tanggalPanjang(u.tanggal) }}<br />Kepala Sekolah<div class="ruang" /><b>{{ nmKepsek }}</b><div v-if="kepsek?.nip">NIP. {{ formatNip(kepsek.nip) }}</div></td></tr></table>
    </div>
  </div>
</template>

<style scoped>
/* Penanda daftar (preflight Tailwind menghapusnya) */
ol { list-style: decimal; } ol[type='a'] { list-style: lower-alpha; } ol[type='A'] { list-style: upper-alpha; }
ol > li { display: list-item; }
.usul { color: #000; text-align: justify; }
.kanan { text-align: right; margin: 0.3cm 0 0.1cm; }
.id { border-collapse: collapse; } .id td { padding: 0 5px 0 0; vertical-align: top; } .id td:first-child { width: 2.4cm; }
.kepada { margin: 0.45cm 0 0.35cm; }
.par { text-indent: 1cm; margin: 0.15cm 0; }
li .par { text-indent: 0.8cm; }
.ttd { width: 100%; margin-top: 0.5cm; border-collapse: collapse; page-break-inside: avoid; }
.ttd td { vertical-align: top; } .ttd td:first-child { width: 55%; }
.ruang { height: 2.2cm; }
.halaman-baru { break-before: page; page-break-before: always; }
.bab { padding-left: 0.6cm; margin-top: 0.35cm; } .bab > li { margin-bottom: 0.25cm; }
.sub { padding-left: 0.6cm; margin: 0.1cm 0; }
.snp { border-collapse: collapse; margin: 0.05cm 0 0.15cm; }
.snp td { padding: 0 4px; vertical-align: top; } .snp .h { width: 0.6cm; } .snp .t { width: 0.3cm; } .snp .n { white-space: nowrap; }
.tebal td { font-weight: bold; }
</style>
