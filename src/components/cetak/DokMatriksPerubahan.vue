<script setup>
// Matriks Perubahan/Pergeseran RKAS BOSP (format Dinas Pendidikan Kota Makassar): sebelum vs setelah per uraian,
// Kode Rekening = kode rekening (5 segmen) + kode kegiatan. F4 mendatar; tanda tangan Komite, Bendahara, Kepala Sekolah.
import { computed } from 'vue'
import { formatNip } from '@/utils/validasi'
import { tanggalPanjang, rupiah } from '@/utils/format'

const props = defineProps({
  profil: { type: Object, required: true },
  baris: { type: Array, required: true }, // [{ kode, a: { uraian, volume, satuan, harga, jumlah } | null, b: {…} | null }]
  u: { type: Object, required: true },
  ttd: { type: Object, default: () => ({}) }, // { komite, bendahara, kepsek }
})
const r = (n) => (n ? rupiah(n, { tanpaRp: true }) : '-')
const tot = computed(() => ({ a: props.baris.reduce((s, x) => s + (x.a?.jumlah || 0), 0), b: props.baris.reduce((s, x) => s + (x.b?.jumlah || 0), 0) }))
const sel = (x) => (x.b?.jumlah || 0) - (x.a?.jumlah || 0)
const tandaSel = (n) => (n === 0 ? '-' : (n > 0 ? '' : '-') + rupiah(Math.abs(n), { tanpaRp: true }))
const nm = (p) => (p ? [p.gelar_depan, p.nama].filter(Boolean).join(' ') + (p.gelar ? ', ' + p.gelar : '') : '')
</script>

<template>
  <div class="matriks">
    <div class="judul">MATRIKS {{ u.jenis === 'perubahan' ? 'PERUBAHAN' : 'PERGESERAN' }} RKAS BOSP JENJANG SMP TAHUN {{ u.tahun }}</div>
    <table class="id">
      <tr><td>NAMA SEKOLAH</td><td>:</td><td>{{ (profil.nama_arkas || 'UPT SPF SMP NEGERI 19 MAKASSAR').toUpperCase() }}</td></tr>
      <tr><td>NPSN</td><td>:</td><td>{{ profil.npsn || '' }}</td></tr>
      <tr><td>KECAMATAN</td><td>:</td><td>{{ profil.kecamatan || '' }}</td></tr>
    </table>
    <table class="tabel">
      <colgroup><col style="width: 0.8cm" /><col style="width: 3.5cm" /><col /><col style="width: 1cm" /><col style="width: 1.9cm" /><col style="width: 1.9cm" /><col style="width: 2.2cm" />
        <col /><col style="width: 1cm" /><col style="width: 1.9cm" /><col style="width: 1.9cm" /><col style="width: 2.2cm" /><col style="width: 2.1cm" /></colgroup>
      <thead>
        <tr><th rowspan="2" style="width: 0.8cm">No.</th><th rowspan="2" style="width: 3.6cm">Kode Rekening</th>
          <th rowspan="2">URAIAN</th><th colspan="4">SEBELUM {{ u.jenis === 'perubahan' ? 'PERUBAHAN' : 'PERGESERAN' }}</th>
          <th rowspan="2">URAIAN</th><th colspan="4">SETELAH {{ u.jenis === 'perubahan' ? 'PERUBAHAN' : 'PERGESERAN' }}</th><th rowspan="2" style="width: 2.4cm">Bertambah / Berkurang</th></tr>
        <tr><th style="width: 1cm">VOL</th><th style="width: 1.6cm">SATUAN</th><th style="width: 2cm">HARGA SATUAN</th><th style="width: 2.3cm">JUMLAH</th>
          <th style="width: 1cm">VOL</th><th style="width: 1.6cm">SATUAN</th><th style="width: 2cm">HARGA SATUAN</th><th style="width: 2.3cm">JUMLAH</th></tr>
      </thead>
      <tbody>
        <tr class="tebal"><td /><td /><td>TOTAL ANGGARAN {{ u.jenis === 'perubahan' ? 'PERUBAHAN' : 'PERGESERAN' }}</td><td /><td /><td /><td class="kanan">{{ r(tot.a) }}</td><td /><td /><td /><td /><td class="kanan">{{ r(tot.b) }}</td><td class="kanan">{{ tandaSel(tot.b - tot.a) }}</td></tr>
        <tr class="tebal"><td /><td /><td>RINCIAN</td><td colspan="4" /><td>RINCIAN</td><td colspan="5" /></tr>
        <tr v-for="(x, i) in baris" :key="i">
          <td class="tengah">{{ i + 1 }}</td><td class="kode">{{ x.kode }}</td>
          <td>{{ x.a?.uraian || '' }}</td><td class="tengah">{{ x.a ? x.a.volume : 0 }}</td><td>{{ x.a?.satuan || '' }}</td><td class="kanan">{{ r(x.a?.harga) }}</td><td class="kanan">{{ r(x.a?.jumlah) }}</td>
          <td>{{ x.b?.uraian || '' }}</td><td class="tengah">{{ x.b ? x.b.volume : 0 }}</td><td>{{ x.b?.satuan || '' }}</td><td class="kanan">{{ r(x.b?.harga) }}</td><td class="kanan">{{ r(x.b?.jumlah) }}</td>
          <td class="kanan">{{ tandaSel(sel(x)) }}</td>
        </tr>
      </tbody>
    </table>
    <table class="ttd">
      <tr><td /><td /><td>{{ u.kota || 'Makassar' }}, {{ tanggalPanjang(u.tanggal) }}</td></tr>
      <tr><td>Komite Sekolah,</td><td>Bendahara BOSP,</td><td>Kepala Sekolah,</td></tr>
      <tr class="ruang"><td /><td /><td /></tr>
      <tr class="tebal"><td>{{ nm(ttd.komite) || '……………………' }}</td><td>{{ nm(ttd.bendahara) || '……………………' }}</td><td>{{ nm(ttd.kepsek) || '……………………' }}</td></tr>
      <tr><td>{{ ttd.komite?.nip ? 'NIP. ' + formatNip(ttd.komite.nip) : '' }}</td><td>{{ ttd.bendahara?.nip ? 'NIP. ' + formatNip(ttd.bendahara.nip) : '' }}</td><td>{{ ttd.kepsek?.nip ? 'NIP. ' + formatNip(ttd.kepsek.nip) : '' }}</td></tr>
    </table>
  </div>
</template>

<style scoped>
.matriks { color: #000; }
.judul { text-align: center; font-weight: bold; font-size: 1.1em; margin-bottom: 0.25cm; }
.id { border-collapse: collapse; font-weight: bold; margin-bottom: 0.2cm; } .id td { padding: 0 5px 0 0; } .id td:first-child { width: 3.8cm; white-space: nowrap; }
.tabel { width: 100%; border-collapse: collapse; font-size: 0.72em; table-layout: fixed; }
.tabel th, .tabel td { border: 1px solid #000; padding: 1px 3px; vertical-align: top; overflow-wrap: anywhere; }
.tabel th { text-align: center; font-weight: bold; background: #f1f1f1; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.tabel thead { display: table-header-group; }
.tabel tr { page-break-inside: avoid; break-inside: avoid; }
.tengah { text-align: center; } .kanan { text-align: right; white-space: nowrap; } .kode { font-family: inherit; font-size: 0.95em; white-space: nowrap; }
.tebal td { font-weight: bold; }
.ttd { width: 100%; border-collapse: collapse; margin-top: 0.5cm; page-break-inside: avoid; }
.ttd td { width: 33%; padding-left: 1.2cm; vertical-align: top; }
.ttd .ruang td { height: 2cm; }
</style>
