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
  const o = props.k.penanggungJawab(x, tgl.value, 'bendahara_bosp')
  return o ? { ...o, atas: 'Yang menyerahkan,' } : null
})
// Satu penerima bisa menerima beberapa barang: barang_daftar [{ barang, jumlah, satuan }] (data lama: barang/jumlah/satuan)
const daftarBarang = (o) => (o.barang_daftar?.length ? o.barang_daftar : [{ barang: o.barang, jumlah: o.jumlah, satuan: o.satuan }]).filter((y) => y.barang || y.jumlah)
const baris = computed(() => props.orang.flatMap((o, i) => { const d = daftarBarang(o); const n = Math.max(1, d.length); return (d.length ? d : [{}]).map((y, j) => ({ o, i, y, awal: j === 0, n })) }))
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
    <p style="margin-top: 0.3cm">menyatakan telah menerima barang dari {{ penyerah?.nama ? `${penyerah.nama} (${penyerah.jabatan || 'Bendahara BOSP'})` : 'Bendahara BOSP' }} {{ k.sekolah.nama }} untuk kegiatan {{ b.nama_pekerjaan }} dengan rincian:</p>
    <table class="tabel" style="margin-top: 0.2cm">
      <thead><tr><th style="width: 0.9cm">No</th><th>Nama Barang</th><th style="width: 3cm">Jumlah</th></tr></thead>
      <tbody><tr v-for="(y, j) in daftarBarang(x)" :key="j"><td class="tengah">{{ j + 1 }}</td><td>{{ y.barang }}</td><td class="tengah">{{ jml(y) || '-' }}</td></tr></tbody>
    </table>
    <p v-if="x.ket" style="margin-top: 0.2cm">Keterangan: {{ x.ket }}</p>
    <p style="margin-top: 0.3cm">dalam keadaan baik dan lengkap untuk dipergunakan sebagaimana mestinya.</p>
    <TtdKolom style="margin-top: 0.8cm" :kolom="[
      { atas: 'Mengetahui,', ...k.ks(tgl) },
      ...(penyerah ? [penyerah] : []),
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
        <tr v-for="(r, j) in baris" :key="j">
          <template v-if="r.awal"><td class="tengah" :rowspan="r.n">{{ r.i + 1 }}</td><td :rowspan="r.n">{{ r.o.nama }}</td><td :rowspan="r.n">{{ r.o.jabatan || '-' }}</td></template>
          <td>{{ r.y.barang || '-' }}<div v-if="r.o.ket && j === baris.findLastIndex((z) => z.o === r.o)" class="kecil miring">{{ r.o.ket }}</div></td><td class="tengah">{{ jml(r.y) }}</td>
          <td v-if="r.awal" class="ttd-sel" :rowspan="r.n"><span :class="r.i % 2 ? 'ttd-kanan' : 'ttd-kiri'">{{ r.i + 1 }}.</span></td>
        </tr>
      </tbody>
    </table>
    <p>Barang tersebut di atas diterima dalam keadaan baik dan lengkap.</p>
    <TtdKolom :kolom="k.kolomPj(tgl, penyerah, 'Yang menyerahkan,')" />
  </template>
</template>
