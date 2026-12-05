<script setup>
// Gelombang 3 (no. 41): tanda terima perorangan, mis. sopir sewa mobil/transpor.
// Kolektif: satu daftar dengan tanda tangan; individu: satu lembar per orang.
import { computed } from 'vue'
import { rupiah, terbilang, tanggalPanjang } from '@/utils/format'
import KopSurat from '@/components/cetak/KopSurat.vue'
import TtdKolom from './TtdKolom.vue'
const props = defineProps({ b: Object, k: Object, profil: Object, orang: { type: Array, default: () => [] }, individu: Boolean })
const tgl = computed(() => props.b.tgl_lunas || props.b.tgl_terima || props.b.tgl_kegiatan || props.b.tgl_pesanan)
// Jumlah = Qty × harga satuan bila keduanya terisi; selain itu jumlah yang diketik
const angka = (v) => Number(String(v ?? '').replace(',', '.')) || 0
const nilai = (o) => (angka(o.qty) && angka(o.harga) ? Math.round(angka(o.qty) * angka(o.harga)) : angka(o.nilai))
const adaHarga = computed(() => props.orang.some((o) => angka(o.harga)))
const total = computed(() => props.orang.reduce((s, x) => s + nilai(x), 0))
const r = (n) => rupiah(n, { tanpaRp: true })
const x = computed(() => props.orang[0] || {})
// Judul tambahan (mis. "SEWA MOBIL" → DAFTAR TANDA TERIMA SEWA MOBIL) & penanggung jawab yang ditunjuk di popup
const L = computed(() => props.b.lampiran || {})
const judul = computed(() => String(L.value.judul_terima || '').trim())
const pj = computed(() => props.k.penanggungJawab(L.value.pj_terima_orang, tgl.value, 'bendahara_bosp'))
</script>

<template>
  <KopSurat :profil="profil" />
  <template v-if="individu">
    <div class="judul">Tanda Terima{{ judul ? ' ' + judul : '' }}</div>
    <div class="nomor">&nbsp;</div>
    <table class="isian" style="width: 100%">
      <tr><td class="lb" style="width: 4cm">Sudah terima dari</td><td class="tt">:</td><td>Bendahara BOSP {{ k.sekolah.nama }}</td></tr>
      <tr><td class="lb">Uang sebesar</td><td class="tt">:</td><td><b>Rp {{ r(nilai(x)) }},-</b></td></tr>
      <tr><td class="lb">Terbilang</td><td class="tt">:</td><td class="miring">{{ terbilang(nilai(x)) }}</td></tr>
      <tr><td class="lb">Untuk</td><td class="tt">:</td><td>{{ x.uraian || `${x.peran || 'Jasa'} — ${b.nama_pekerjaan}` }}<template v-if="x.qty"> ({{ x.qty }} {{ x.satuan || '' }}<template v-if="angka(x.harga)"> × Rp {{ r(x.harga) }}</template>)</template></td></tr>
    </table>
    <TtdKolom style="margin-top: 0.8cm" :kolom="[
      { atas: 'Mengetahui,', ...k.ks(tgl) },
      ...(pj ? [{ atas: 'Penanggung Jawab,', ...pj }] : []),
      { tanggal: `${k.sekolah.kota}, ${tanggalPanjang(tgl)}`, atas: 'Yang menerima,', jabatan: x.peran || '', nama: x.nama },
    ]" />
  </template>
  <template v-else>
    <div class="judul">Daftar Tanda Terima{{ judul ? ' ' + judul : '' }}</div>
    <div class="nomor">&nbsp;</div>
    <table class="isian">
      <tr><td class="lb">Kegiatan</td><td class="tt">:</td><td>{{ b.nama_pekerjaan }}</td></tr>
      <tr><td class="lb">Tanggal</td><td class="tt">:</td><td>{{ tanggalPanjang(tgl) }}</td></tr>
    </table>
    <table class="tabel zig" style="margin-top: 0.2cm; table-layout: fixed">
      <colgroup v-if="adaHarga"><col style="width: 5%" /><col style="width: 18%" /><col style="width: 11%" /><col style="width: 19%" /><col style="width: 9%" /><col style="width: 11%" /><col style="width: 12%" /><col style="width: 15%" /></colgroup>
      <colgroup v-else><col style="width: 5%" /><col style="width: 20%" /><col style="width: 12%" /><col style="width: 26%" /><col style="width: 9%" /><col style="width: 13%" /><col style="width: 15%" /></colgroup>
      <thead><tr><th>No</th><th>Nama</th><th>Sebagai</th><th>Uraian</th><th>Qty</th><th v-if="adaHarga">Harga Satuan (Rp)</th><th>Jumlah (Rp)</th><th>Tanda Tangan</th></tr></thead>
      <tbody>
        <!-- Tanda tangan zig-zag kiri-kanan seperti daftar hadir -->
        <tr v-for="(o, i) in orang" :key="i">
          <td class="tengah">{{ i + 1 }}</td><td>{{ o.nama }}</td><td>{{ o.peran }}</td><td>{{ o.uraian || '-' }}</td><td class="tengah">{{ [o.qty, o.satuan].filter(Boolean).join(' ') || '-' }}</td><td v-if="adaHarga" class="kanan">{{ angka(o.harga) ? r(o.harga) : '-' }}</td><td class="kanan">{{ r(nilai(o)) }}</td>
          <td class="ttd-sel"><span :class="i % 2 ? 'ttd-kanan' : 'ttd-kiri'">{{ i + 1 }}.</span></td>
        </tr>
        <tr class="tebal"><td :colspan="adaHarga ? 6 : 5" class="kanan">JUMLAH</td><td class="kanan">{{ r(total) }}</td><td /></tr>
      </tbody>
    </table>
    <p class="miring">Terbilang: <b>{{ terbilang(total) }}</b></p>
    <TtdKolom :kolom="pj ? k.kolomPj(tgl, { ...pj, jabatan: L.pj_terima_orang?.peran && L.pj_terima_orang.peran !== 'bendahara_bosp' ? pj.jabatan : '' }, L.pj_terima_orang?.peran && L.pj_terima_orang.peran !== 'bendahara_bosp' ? 'Penanggung Jawab,' : 'Bendahara,') : k.kolomPj(tgl, null)" />
  </template>
</template>
