<script setup>
// Matriks Perubahan/Pergeseran RKAS BOSP (format final SMPN 19): dikelompokkan per SNP, per komponen, atau keduanya,
// lalu per kegiatan. Warna mengikuti Kertas Kerja ARKAS: SNP merah muda, komponen hijau muda, kegiatan kuning muda.
// Baris TOTAL kuning. F4 mendatar; tanda tangan Komite, Bendahara, Kepala Sekolah.
import { computed } from 'vue'
import { tanggalPanjang, rupiah } from '@/utils/format'
import { NAMA_SNP, NAMA_KOMPONEN } from '@/utils/belanja'

const props = defineProps({
  profil: { type: Object, required: true },
  baris: { type: Array, required: true }, // [{ kode, keg, a, b }]
  u: { type: Object, required: true },
  kelompok: { type: String, default: 'snp' }, // snp | komponen | keduanya
  namaKegiatan: { type: Function, default: () => '' },
  ttd: { type: Object, default: () => ({}) },
})
const Kata = computed(() => (props.u.jenis === 'perubahan' ? 'PERUBAHAN' : 'PERGESERAN'))
const r = (n) => (n ? rupiah(n, { tanpaRp: true }) : '-')
const tot = computed(() => ({ a: props.baris.reduce((s, x) => s + (x.a?.jumlah || 0), 0), b: props.baris.reduce((s, x) => s + (x.b?.jumlah || 0), 0) }))
const sel = (n) => (n === 0 ? '-' : n < 0 ? `(${rupiah(-n, { tanpaRp: true })})` : rupiah(n, { tanpaRp: true }))
const nm = (p) => (p ? [p.gelar_depan, p.nama].filter(Boolean).join(' ') + (p.gelar ? ', ' + p.gelar : '') : '')
// Susun baris tampil: kepala kelompok + item
const tampil = computed(() => {
  const hasil = []
  let snp = null, komp = null, keg = null
  const urut = [...props.baris].sort((p, q) => {
    const [a1, a2] = String(p.keg).split('.'), [b1, b2] = String(q.keg).split('.')
    const kp = props.kelompok === 'komponen' ? (a2 || '').localeCompare(b2 || '') || (a1 || '').localeCompare(b1 || '') : 0
    return kp || String(p.keg).localeCompare(String(q.keg), 'id', { numeric: true }) || String(p.kode).localeCompare(String(q.kode))
  })
  urut.forEach((x) => {
    const [s, k] = String(x.keg).split('.')
    if (props.kelompok !== 'komponen' && s !== snp) { snp = s; komp = null; keg = null; hasil.push({ jenis: 'snp', teks: `STANDAR ${s} — ${(NAMA_SNP[s] || '').toUpperCase()}` }) }
    if (props.kelompok !== 'snp' && (props.kelompok === 'komponen' ? k !== komp : `${s}.${k}` !== komp)) { komp = props.kelompok === 'komponen' ? k : `${s}.${k}`; keg = null; hasil.push({ jenis: 'komp', teks: `KOMPONEN ${k} — ${(NAMA_KOMPONEN[k] || '').toUpperCase()}` }) }
    if (x.keg !== keg) { keg = x.keg; hasil.push({ jenis: 'keg', teks: `${x.keg} ${props.namaKegiatan(x.keg) || ''}`.trim() }) }
    hasil.push({ jenis: 'item', x })
  })
  return hasil
})
</script>

<template>
  <div class="matriks">
    <div class="judul">MATRIKS {{ Kata }} RKAS BOSP JENJANG SMP TAHUN {{ u.tahun }}</div>
    <table class="id">
      <tr><td>NAMA SEKOLAH</td><td>:</td><td>{{ (profil.nama_arkas || 'UPT SPF SMP NEGERI 19 MAKASSAR').toUpperCase() }}</td></tr>
      <tr><td>NPSN</td><td>:</td><td>{{ profil.npsn || '' }}</td></tr>
      <tr><td>KECAMATAN</td><td>:</td><td>{{ profil.kecamatan || '' }}</td></tr>
      <tr><td>TAHUN ANGGARAN</td><td>:</td><td>{{ u.tahun }}</td></tr>
    </table>
    <table class="tabel">
      <colgroup><col style="width: 3.6cm" /><col /><col style="width: 0.9cm" /><col style="width: 1.4cm" /><col style="width: 0.8cm" /><col style="width: 1.2cm" /><col style="width: 1.8cm" /><col style="width: 2.1cm" />
        <col /><col style="width: 0.9cm" /><col style="width: 1.4cm" /><col style="width: 0.8cm" /><col style="width: 1.2cm" /><col style="width: 1.8cm" /><col style="width: 2.1cm" /><col style="width: 2.1cm" /></colgroup>
      <thead>
        <tr><th rowspan="2">Kode Rekening</th><th rowspan="2">URAIAN</th><th colspan="6">SEBELUM {{ Kata }}</th><th rowspan="2">URAIAN</th><th colspan="6">SETELAH {{ Kata }}</th><th rowspan="2">Bertambah / Berkurang</th></tr>
        <tr><th>VOL</th><th>SATUAN</th><th>VOL</th><th>SATUAN</th><th>HARGA SATUAN</th><th>JUMLAH</th><th>VOL</th><th>SATUAN</th><th>VOL</th><th>SATUAN</th><th>HARGA SATUAN</th><th>JUMLAH</th></tr>
      </thead>
      <tbody>
        <tr class="total"><td /><td>TOTAL ANGGARAN {{ Kata }}</td><td colspan="5" /><td class="kanan">{{ r(tot.a) }}</td><td /><td colspan="5" /><td class="kanan">{{ r(tot.b) }}</td><td class="kanan">{{ sel(tot.b - tot.a) }}</td></tr>
        <tr class="rincian"><td /><td>RINCIAN</td><td colspan="6" /><td>RINCIAN</td><td colspan="7" /></tr>
        <template v-for="(t, i) in tampil" :key="i">
          <tr v-if="t.jenis !== 'item'" :class="t.jenis"><td colspan="16">{{ t.teks }}</td></tr>
          <tr v-else>
            <td class="kd">{{ t.x.kode }}</td>
            <td>{{ t.x.a?.uraian || '' }}</td><td class="tengah">{{ t.x.a ? t.x.a.volume : '' }}</td><td class="tengah">{{ t.x.a?.satuan || '' }}</td><td class="tengah">{{ t.x.a ? 1 : '' }}</td><td class="tengah">{{ t.x.a ? '-' : '' }}</td><td class="kanan">{{ t.x.a ? r(t.x.a.harga) : '' }}</td><td class="kanan">{{ t.x.a ? r(t.x.a.jumlah) : '' }}</td>
            <td>{{ t.x.b?.uraian || '' }}</td><td class="tengah">{{ t.x.b ? t.x.b.volume : '' }}</td><td class="tengah">{{ t.x.b?.satuan || '' }}</td><td class="tengah">{{ t.x.b ? 1 : '' }}</td><td class="tengah">{{ t.x.b ? '-' : '' }}</td><td class="kanan">{{ t.x.b ? r(t.x.b.harga) : '' }}</td><td class="kanan">{{ t.x.b ? r(t.x.b.jumlah) : '' }}</td>
            <td class="kanan">{{ sel((t.x.b?.jumlah || 0) - (t.x.a?.jumlah || 0)) }}</td>
          </tr>
        </template>
      </tbody>
    </table>
    <table class="ttd">
      <tr><td /><td /><td>{{ u.kota || 'Makassar' }}, {{ tanggalPanjang(u.tanggal) }}</td></tr>
      <tr><td>Komite Sekolah,</td><td>Bendahara BOSP,</td><td>Kepala Sekolah,</td></tr>
      <tr class="ruang"><td /><td /><td /></tr>
      <tr class="tebal"><td>{{ nm(ttd.komite) || '……………………' }}</td><td>{{ nm(ttd.bendahara) || '……………………' }}</td><td>{{ nm(ttd.kepsek) || '……………………' }}</td></tr>
      <tr><td>{{ ttd.komite?.nip ? 'NIP. ' + ttd.komite.nip : '' }}</td><td>{{ ttd.bendahara?.nip ? 'NIP. ' + ttd.bendahara.nip : '' }}</td><td>{{ ttd.kepsek?.nip ? 'NIP. ' + ttd.kepsek.nip : '' }}</td></tr>
    </table>
  </div>
</template>

<style scoped>
.matriks { color: #000; }
.judul { text-align: center; font-weight: bold; font-size: 1.05em; margin-bottom: 0.3cm; }
.id { border-collapse: collapse; font-weight: bold; margin: 0 0 0.3cm 1.8cm; font-size: 0.82em; } .id td { padding: 0 8px 0 0; } .id td:first-child { width: 4cm; }
.tabel { width: 100%; border-collapse: collapse; font-size: 0.62em; table-layout: fixed; }
.tabel th, .tabel td { border: 0.6px solid #000; padding: 1px 2px; vertical-align: top; overflow-wrap: anywhere; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.tabel th { text-align: center; vertical-align: middle; font-weight: bold; background: #f2f2f2; }
.tabel thead { display: table-header-group; }
.tabel tr { page-break-inside: avoid; break-inside: avoid; }
.tengah { text-align: center; } .kanan { text-align: right; white-space: nowrap; } .kd { font-family: "Times New Roman", Times, serif; font-size: 0.92em; word-break: break-all; }
.total td { font-weight: bold; background: #ffff00; }
.rincian td { font-weight: bold; text-align: center; }
.snp td { font-weight: bold; background: #ffd7d7; }
.komp td { font-weight: bold; background: #d5ffd5; }
.keg td { font-weight: bold; font-style: italic; background: #ffffe1; }
.ttd { width: 100%; border-collapse: collapse; margin-top: 0.5cm; page-break-inside: avoid; font-size: 0.9em; }
.ttd td { width: 33%; padding-left: 1.4cm; vertical-align: top; }
.ttd .ruang td { height: 1.9cm; }
.tebal td { font-weight: bold; }
</style>
