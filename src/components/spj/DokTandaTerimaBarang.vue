<script setup>
// Tanda Terima Barang: penyerahan barang hasil belanja kepada pemakai, mis. foto siswa / map rapor
// diterima wali kelas. Kolektif: satu daftar dengan tanda tangan; individu: satu lembar per penerima.
import { computed } from 'vue'
import { tanggalPanjang } from '@/utils/format'
import KopSurat from '@/components/cetak/KopSurat.vue'
import TtdKolom from './TtdKolom.vue'
const props = defineProps({ b: Object, k: Object, profil: Object, orang: { type: Array, default: () => [] }, individu: Boolean })
const tgl = computed(() => props.b.lampiran?.tgl_terima_barang || props.b.tgl_terima || props.b.tgl_lunas || props.b.tgl_pesanan)
// Yang menyerahkan: Bendahara (bawaan), Pengurus Barang, atau pegawai yang ditunjuk di popup
const penyerah = computed(() => {
  const L = props.b.lampiran || {}
  const x = L.pj_terima_barang || (L.penyerah_barang === 'pengurus_barang' ? { peran: 'pengurus_barang' } : null)
  return { ...props.k.penanggungJawab(x, tgl.value, 'bendahara_bosp'), atas: 'Yang menyerahkan,' }
})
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
    <p style="margin-top: 0.3cm">menyatakan telah menerima barang dari {{ penyerah.nama ? `${penyerah.nama} (${penyerah.jabatan || 'Bendahara BOSP'})` : penyerah.jabatan || 'Bendahara BOSP' }} {{ k.sekolah.nama }} dengan rincian:</p>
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
    <table class="tabel zig" style="margin-top: 0.2cm; table-layout: fixed">
      <colgroup><col style="width: 5%" /><col style="width: 23%" /><col style="width: 16%" /><col style="width: 27%" /><col style="width: 12%" /><col style="width: 17%" /></colgroup>
      <thead><tr><th>No</th><th>Nama Penerima</th><th>Jabatan</th><th>Nama Barang / Keterangan</th><th>Jumlah</th><th>Tanda Tangan</th></tr></thead>
      <tbody>
        <!-- Tanda tangan zig-zag kiri-kanan seperti daftar hadir -->
        <tr v-for="(o, i) in orang" :key="i">
          <td class="tengah">{{ i + 1 }}</td><td>{{ o.nama }}</td><td>{{ o.jabatan || '-' }}</td><td>{{ o.barang || '-' }}<div v-if="o.ket" class="kecil miring">{{ o.ket }}</div></td><td class="tengah">{{ jml(o) }}</td>
          <td class="ttd-sel"><span :class="i % 2 ? 'ttd-kanan' : 'ttd-kiri'">{{ i + 1 }}.</span></td>
        </tr>
      </tbody>
    </table>
    <p>Barang tersebut di atas diterima dalam keadaan baik dan lengkap.</p>
    <TtdKolom :kolom="[{ atas: 'Mengetahui,', ...k.ks(tgl) }, { tanggal: `${k.sekolah.kota}, ${tanggalPanjang(tgl)}`, ...penyerah }]" />
  </template>
</template>
