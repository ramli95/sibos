<script setup>
// Buku Pembantu Pajak format SIMAKDA: Tanggal, No. Bukti, Uraian, Penerimaan, Pengeluaran, Saldo.
// Per transaksi: baris judul "Terima Pajak <nama pekerjaan>" lalu rincian "Terima pajak - <kode akun> - <jenis>" /
// "Setor pajak - …" dengan No.Terima SIMAKDA. Diawali "Saldo Pemotongan Bulan Lalu", diakhiri TOTAL.
import { computed } from 'vue'
import { rupiah, tanggalPanjang } from '@/utils/format'

const props = defineProps({
  profil: { type: Object, required: true },
  data: { type: Object, required: true },
  judulPeriode: { type: String, required: true }, // "PERIODE : JANUARI" / "PERIODE : 01 JANUARI 2026 S.D. 30 JUNI 2026"
  tahun: [Number, String],
  sampai: String,
  kode: { type: Object, default: () => ({}) }, // { 'PPN': '2110402', ... }
  ks: Object, bendahara: Object,
})
const LABEL = { PPN: 'PPn (11 %)', 'PPh 21': 'PPh Pasal 21', 'PPh 22': 'PPh Pasal 22 (1,5%)', 'PPh 23': 'PPh Pasal 23 (2%)', 'PPh 4(2)': 'PPh Pasal 4 ayat 2' }
const akun = (j) => [props.kode[j], LABEL[j] || j].filter(Boolean).join(' - ')
// Kelompok: transaksi yang sama, tanggal & arah sama
const grup = computed(() => {
  let saldo = props.data.saldoAwal
  const g = []
  props.data.kejadian.forEach((x) => {
    const kunci = `${x.tanggal}|${x.arah}|${x.p.id_belanja}`
    let k = g[g.length - 1]
    if (!k || k.kunci !== kunci) {
      const no = x.arah === 'setor' && x.p.no_terima_simakda ? `, No.Terima:${x.p.no_terima_simakda}` : ''
      k = { kunci, tanggal: x.tanggal, judul: `Terima Pajak ${x.p.uraian_pembayaran || x.p.uraian}${no}`, rinci: [] }
      g.push(k)
    }
    saldo += x.arah === 'terima' ? x.nilai : -x.nilai
    k.rinci.push({ teks: `${x.arah === 'terima' ? 'Terima' : 'Setor'} pajak - ${akun(x.jenis)}`, terima: x.arah === 'terima' ? x.nilai : 0, setor: x.arah === 'setor' ? x.nilai : 0, saldo })
  })
  return g
})
const total = computed(() => props.data.kejadian.reduce((s, x) => { if (x.arah === 'terima') s.t += x.nilai; else s.s += x.nilai; return s }, { t: 0, s: 0 }))
const r = (n) => rupiah(n || 0, { tanpaRp: true })
const tgl = (iso) => String(iso).split('-').reverse().join('-')
const besar = (p) => { if (!p) return ''; const n = [p.gelar_depan, p.nama].filter(Boolean).join(' '); return n.toUpperCase() + (p.gelar ? ', ' + p.gelar : '') }
</script>

<template>
  <div class="pajak">
    <div class="tengah tebal">BUKU PEMBANTU PAJAK</div>
    <div class="tengah tebal">{{ judulPeriode }}</div>
    <div class="tengah tebal">TAHUN ANGGARAN {{ tahun }}</div>
    <table class="id">
      <tr><td>Nama Sekolah</td><td>:</td><td>{{ (profil.nama_pemda || profil.nama_arkas || '').toUpperCase() }}</td></tr>
      <tr><td>Kelurahan</td><td>:</td><td>{{ (profil.kelurahan || '').toUpperCase() }}</td></tr>
      <tr><td>Kecamatan</td><td>:</td><td>{{ (profil.kecamatan || '').toUpperCase() }}</td></tr>
      <tr><td>Kota</td><td>:</td><td>{{ (profil.kota || '').toUpperCase().replace(/^KOTA\s+/, '') }}</td></tr>
      <tr><td>Provinsi</td><td>:</td><td>{{ (profil.provinsi || '').toUpperCase() }}</td></tr>
    </table>
    <table class="tabel">
      <colgroup><col style="width: 2.1cm" /><col style="width: 1.3cm" /><col /><col style="width: 2.3cm" /><col style="width: 2.3cm" /><col style="width: 2.3cm" /></colgroup>
      <thead><tr><th>Tanggal</th><th>No. Bukti</th><th>Uraian</th><th>Penerimaan<br />(Rp)</th><th>Pengeluaran<br />(Rp)</th><th>Saldo</th></tr></thead>
      <tbody>
        <tr><td /><td /><td>Saldo Pemotongan Bulan Lalu</td><td /><td /><td class="kanan">{{ r(data.saldoAwal) }}</td></tr>
        <template v-for="(g, i) in grup" :key="i">
          <tr class="kepala-grup"><td>{{ tgl(g.tanggal) }}</td><td /><td>{{ g.judul }}</td><td /><td /><td /></tr>
          <tr v-for="(x, j) in g.rinci" :key="`${i}-${j}`" class="rinci"><td /><td /><td>{{ x.teks }}</td><td class="kanan">{{ x.terima ? r(x.terima) : '' }}</td><td class="kanan">{{ x.setor ? r(x.setor) : '' }}</td><td class="kanan">{{ r(x.saldo) }}</td></tr>
        </template>
        <tr class="tebal"><td /><td /><td class="tengah">TOTAL</td><td class="kanan">{{ r(total.t) }}</td><td class="kanan">{{ r(total.s) }}</td><td class="kanan">{{ r(data.saldoAwal + total.t - total.s) }}</td></tr>
      </tbody>
    </table>
    <table class="ttd">
      <tr><td>Mengetahui ,<br />KEPALA SEKOLAH</td><td>{{ (profil.kota || 'Makassar').replace(/^Kota\s+/i, '') }} , {{ tanggalPanjang(sampai) }}<br />BENDAHARA DANA BOS</td></tr>
      <tr class="ruang"><td /><td /></tr>
      <tr class="tebal"><td>{{ besar(ks) || '……………………' }}</td><td>{{ besar(bendahara) || '……………………' }}</td></tr>
      <tr><td>{{ ks?.nip ? 'NIP: ' + ks.nip : '' }}</td><td>{{ bendahara?.nip ? 'NIP: ' + bendahara.nip : '' }}</td></tr>
    </table>
  </div>
</template>

<style scoped>
.pajak { color: #000; font-size: 0.92em; }
.tengah { text-align: center; } .kanan { text-align: right; white-space: nowrap; } .tebal { font-weight: bold; }
.id { border-collapse: collapse; margin: 0.35cm 0 0.3cm; } .id td { padding: 0 6px 0 0; } .id td:first-child { width: 3cm; }
.tabel { width: 100%; border-collapse: collapse; table-layout: fixed; }
.kepala-grup td:first-child { white-space: nowrap; }
.tabel th { border-top: 1px solid #000; border-bottom: 1px solid #000; padding: 3px 4px; text-align: center; font-weight: normal; }
.tabel td { padding: 1px 4px; vertical-align: top; }
.tabel thead { display: table-header-group; }
.tabel .rinci td:nth-child(3) { padding-left: 0.1cm; }
.tabel tr { page-break-inside: avoid; break-inside: avoid; }
.tebal td { font-weight: bold; border-top: 1px solid #000; border-bottom: 1px solid #000; }
.ttd { width: 100%; border-collapse: collapse; margin-top: 0.6cm; page-break-inside: avoid; }
.ttd td { width: 50%; text-align: center; vertical-align: top; }
.ttd .ruang td { height: 1.8cm; }
</style>
