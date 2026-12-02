<script setup>
// Tanda Terima Barang: penyerahan barang hasil belanja kepada pemakai, mis. foto siswa / map rapor
// diterima wali kelas. Kolektif: satu daftar dengan tanda tangan; individu: satu lembar per penerima.
import { computed } from 'vue'
import { tanggalPanjang } from '@/utils/format'
import KopSurat from '@/components/cetak/KopSurat.vue'
import TtdKolom from './TtdKolom.vue'
const props = defineProps({ b: Object, k: Object, profil: Object, orang: { type: Array, default: () => [] }, individu: Boolean })
const tgl = computed(() => props.b.lampiran?.tgl_terima_barang || props.b.tgl_terima || props.b.tgl_lunas || props.b.tgl_pesanan)
const penyerah = computed(() => (props.b.lampiran?.penyerah_barang === 'pengurus_barang' ? { ...props.k.pengurusBarang(tgl.value), atas: 'Yang menyerahkan,' } : { ...props.k.bendahara(tgl.value), atas: 'Yang menyerahkan,' }))
const x = computed(() => props.orang[0] || {})
const jml = (o) => [o.jumlah, o.satuan].filter((v) => v !== '' && v != null).join(' ')
</script>

<template>
  <KopSurat :profil="profil" />
  <template v-if="individu">
    <div class="judul">Tanda Terima Barang</div>
    <div class="nomor">&nbsp;</div>
    <p>Yang bertanda tangan di bawah ini:</p>
    <table class="isian" style="width: 100%">
      <tr><td class="lb" style="width: 4cm">Nama</td><td class="tt">:</td><td><b>{{ x.nama }}</b></td></tr>
      <tr><td class="lb">Jabatan</td><td class="tt">:</td><td>{{ x.jabatan || '-' }}</td></tr>
    </table>
    <p style="margin-top: 0.3cm">menyatakan telah menerima barang dari {{ penyerah.jabatan || 'Bendahara BOSP' }} {{ k.sekolah.nama }} dengan rincian:</p>
    <table class="isian" style="width: 100%">
      <tr><td class="lb" style="width: 4cm">Nama barang</td><td class="tt">:</td><td>{{ x.barang || b.nama_pekerjaan }}</td></tr>
      <tr><td class="lb">Jumlah</td><td class="tt">:</td><td>{{ jml(x) || '-' }}</td></tr>
      <tr v-if="x.ket"><td class="lb">Keterangan</td><td class="tt">:</td><td>{{ x.ket }}</td></tr>
      <tr><td class="lb">Kegiatan</td><td class="tt">:</td><td>{{ b.nama_pekerjaan }}</td></tr>
    </table>
    <p style="margin-top: 0.3cm">dalam keadaan baik dan lengkap untuk dipergunakan sebagaimana mestinya.</p>
    <TtdKolom style="margin-top: 0.8cm" :kolom="[
      penyerah,
      { tanggal: `${k.sekolah.kota}, ${tanggalPanjang(tgl)}`, atas: 'Yang menerima,', jabatan: x.jabatan || '', nama: x.nama, nip: x.nip || '' },
    ]" />
  </template>
  <template v-else>
    <div class="judul">Daftar Tanda Terima Barang</div>
    <div class="nomor">&nbsp;</div>
    <table class="isian">
      <tr><td class="lb">Kegiatan</td><td class="tt">:</td><td>{{ b.nama_pekerjaan }}</td></tr>
      <tr><td class="lb">Tanggal</td><td class="tt">:</td><td>{{ tanggalPanjang(tgl) }}</td></tr>
    </table>
    <table class="tabel zig" style="margin-top: 0.2cm">
      <thead><tr><th style="width: 0.8cm">No</th><th>Nama Penerima</th><th style="width: 3.2cm">Jabatan</th><th>Nama Barang</th><th style="width: 2.2cm">Jumlah</th><th style="width: 4.4cm" colspan="2">Tanda Tangan</th></tr></thead>
      <tbody>
        <tr v-for="(o, i) in orang" :key="i" style="height: 1.1cm">
          <td class="tengah">{{ i + 1 }}</td><td>{{ o.nama }}</td><td>{{ o.jabatan || '-' }}</td><td>{{ o.barang || '-' }}<template v-if="o.ket"> ({{ o.ket }})</template></td><td class="tengah">{{ jml(o) }}</td>
          <td style="width: 2.2cm; vertical-align: top">{{ i % 2 === 0 ? `${i + 1}.` : '' }}</td><td style="width: 2.2cm; vertical-align: top">{{ i % 2 === 1 ? `${i + 1}.` : '' }}</td>
        </tr>
      </tbody>
    </table>
    <p>Barang tersebut di atas diterima dalam keadaan baik dan lengkap.</p>
    <TtdKolom :kolom="[{ atas: 'Mengetahui,', ...k.ks(tgl) }, { tanggal: `${k.sekolah.kota}, ${tanggalPanjang(tgl)}`, ...penyerah }]" />
  </template>
</template>
