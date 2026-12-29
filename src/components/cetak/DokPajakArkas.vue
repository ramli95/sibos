<script setup>
import { kecamatanArkas } from '@/utils/identitasArkas'
// Buku Pembantu Pajak format ARKAS (BKU - PAJAK): kolom PPN, PPh 21, PPh 23, PPh 4, SSPD, Pengeluaran/Kredit, Saldo.
// Baris "Terima <jenis> <nama kegiatan>" dan "Setor <jenis> …"; transaksi SIPLah diberi keterangan (Transaksi SIPLah).
import { computed } from 'vue'
import { rupiah, tanggalPanjang } from '@/utils/format'

const props = defineProps({
  profil: { type: Object, required: true },
  data: { type: Object, required: true }, // { saldoAwal, kejadian }
  judulPeriode: { type: String, required: true }, // "BULAN : APRIL TAHUN : 2026" / "TAHUN : 2026"
  sampai: String,
  namaKegiatan: { type: Function, default: () => '' },
  sumberDana: { type: String, default: 'BOSP Reguler' },
  ks: Object, bendahara: Object,
})
const KOLOM = computed(() => {
  const dasar = ['PPN', 'PPh 21', 'PPh 23', 'PPh 4']
  const ada22 = props.data.kejadian.some((x) => x.jenis === 'PPh 22')
  return ada22 ? ['PPN', 'PPh 21', 'PPh 22', 'PPh 23', 'PPh 4'] : dasar
})
const kolomJenis = (j) => (j === 'PPh 4(2)' ? 'PPh 4' : j)
const baris = computed(() => {
  let saldo = props.data.saldoAwal
  return props.data.kejadian.map((x) => {
    const masuk = x.arah === 'terima'
    saldo += masuk ? x.nilai : -x.nilai
    const keg = props.namaKegiatan(x.p.kode_kegiatan) || x.p.uraian
    return { ...x, kode: x.p.kode_kegiatan ? `${x.p.kode_kegiatan}.` : '', uraian: `${masuk ? 'Terima' : 'Setor'} ${x.jenis}${x.jenis !== 'PPN' && x.p.tarif ? ` ${String(x.p.tarif).replace('.', ',')}%` : ''} ${keg}`, siplah: x.p.siplah || x.p.cara === 'mitra', saldo }
  })
})
const jumlah = (f) => baris.value.reduce((s, x) => s + f(x), 0)
const r = (n) => rupiah(n || 0, { tanpaRp: true })
const nm = (p) => (p ? [p.gelar_depan, p.nama].filter(Boolean).join(' ') + (p.gelar ? ', ' + p.gelar : '') : '')
</script>

<template>
  <div class="pajak">
    <table class="kepala"><tr>
      <td style="width: 25%" />
      <td class="tengah"><div class="tebal besar">BUKU PEMBANTU PAJAK</div><div class="tebal">{{ judulPeriode }}</div></td>
      <td style="width: 25%" class="kanan tebal">BKU - PAJAK</td>
    </tr></table>
    <table class="id">
      <tr><td>NPSN</td><td>: {{ profil.npsn }}</td></tr>
      <tr><td>Nama Sekolah</td><td>: {{ (profil.nama_arkas || 'UPT SPF SMP NEGERI 19 MAKASSAR').toUpperCase() }}</td></tr>
      <tr><td>Desa/Kecamatan</td><td>: {{ profil.alamat }}<template v-if="profil.kecamatan && !String(profil.alamat || '').includes('Kec. ' + profil.kecamatan)">, Kec. {{ profil.kecamatan }}</template></td></tr>
      <tr><td>Kabupaten / Kota</td><td>: {{ /^(kota|kab)/i.test(profil.kota || '') ? profil.kota : 'Kota ' + (profil.kota || 'Makassar') }}</td></tr>
      <tr><td>Provinsi</td><td>: {{ profil.provinsi ? (/^prov/i.test(profil.provinsi) ? profil.provinsi : 'Prov. ' + profil.provinsi) : 'Prov. Sulawesi Selatan' }}</td></tr>
      <tr><td>Sumber Dana</td><td>: {{ sumberDana }}</td></tr>
    </table>
    <table class="tabel">
      <thead>
        <tr><th rowspan="2" style="width: 2cm">TANGGAL</th><th rowspan="2" style="width: 1.9cm">NO. KODE</th><th rowspan="2">URAIAN</th>
          <th :colspan="KOLOM.length + 1">PENERIMAAN / DEBIT</th><th rowspan="2" style="width: 2.2cm">PENGELU-<br />ARAN/KREDIT</th><th rowspan="2" style="width: 2.2cm">SALDO</th></tr>
        <tr><th v-for="k in KOLOM" :key="k" style="width: 2cm">{{ k }}</th><th style="width: 1.6cm">SSPD</th></tr>
      </thead>
      <tbody>
        <tr v-if="data.saldoAwal"><td /><td /><td>Saldo periode sebelumnya</td><td v-for="k in KOLOM" :key="k" /><td /><td /><td class="kanan">{{ r(data.saldoAwal) }}</td></tr>
        <tr v-for="(x, i) in baris" :key="i">
          <td class="tengah">{{ x.tanggal.split('-').reverse().join('-') }}</td><td class="tengah">{{ x.kode }}</td>
          <td>{{ x.uraian }}<template v-if="x.siplah"><br />(Transaksi SIPLah)</template></td>
          <td v-for="k in KOLOM" :key="k" class="kanan">{{ x.arah === 'terima' && kolomJenis(x.jenis) === k ? r(x.nilai) : 0 }}</td>
          <td class="kanan">0</td>
          <td class="kanan">{{ x.arah === 'setor' ? r(x.nilai) : 0 }}</td>
          <td class="kanan">{{ r(x.saldo) }}</td>
        </tr>
        <tr v-if="!baris.length"><td :colspan="KOLOM.length + 6" class="tengah">Tidak ada transaksi pajak.</td></tr>
        <tr class="tebal">
          <td /><td /><td class="tengah">Jumlah</td>
          <td v-for="k in KOLOM" :key="k" class="kanan">{{ r(jumlah((x) => (x.arah === 'terima' && kolomJenis(x.jenis) === k ? x.nilai : 0))) }}</td>
          <td class="kanan">0</td>
          <td class="kanan">{{ r(jumlah((x) => (x.arah === 'setor' ? x.nilai : 0))) }}</td>
          <td class="kanan">{{ r(baris.length ? baris[baris.length - 1].saldo : data.saldoAwal) }}</td>
        </tr>
      </tbody>
    </table>
    <table class="ttd">
      <tr><td>Menyetujui,<br />Kepala Sekolah</td><td>{{ kecamatanArkas(profil) }}, {{ tanggalPanjang(sampai) }}<br />Bendahara</td></tr>
      <tr class="ruang"><td /><td /></tr>
      <tr><td>{{ nm(ks) || '……………………' }}</td><td>{{ nm(bendahara) || '……………………' }}</td></tr>
      <tr><td>{{ ks?.nip ? 'NIP. ' + ks.nip : '' }}</td><td>{{ bendahara?.nip ? 'NIP. ' + bendahara.nip : '' }}</td></tr>
    </table>
  </div>
</template>

<style scoped>
.pajak { color: #000; font-size: 0.92em; }
.kepala { width: 100%; border-collapse: collapse; } .besar { font-size: 1.15em; }
.tengah { text-align: center; } .kanan { text-align: right; white-space: nowrap; } .tebal { font-weight: bold; }
.id { border-collapse: collapse; margin: 0.3cm 0; } .id td { padding: 0 6px 0 0; } .id td:first-child { width: 3.5cm; }
.tabel { width: 100%; border-collapse: collapse; font-size: 0.88em; }
.tabel th, .tabel td { border: 1px solid #000; padding: 2px 4px; vertical-align: top; }
.tabel th { text-align: center; font-weight: bold; }
.tabel thead { display: table-header-group; }
.tabel tr { page-break-inside: avoid; break-inside: avoid; }
.tebal td { font-weight: bold; }
.ttd { width: 100%; border-collapse: collapse; margin-top: 0.6cm; page-break-inside: avoid; }
.ttd td { width: 50%; text-align: center; vertical-align: top; }
.ttd .ruang td { height: 1.8cm; }
</style>
