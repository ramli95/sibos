<script setup>
// Laporan dengan susunan cetakan ARKAS 4 (F4, Times New Roman): BKU, Buku Kas Pembantu Bank/Tunai, Rincian Objek Belanja,
// Barang Habis Pakai/Modal, Rekapitulasi Penggunaan Dana (K7), Laporan Realisasi, dan SPTJM. Buku Pembantu Pajak: DokPajakArkas.
import { computed } from 'vue'
import { kotaTtd } from '@/services/cetak'
import { rupiah, tanggalPanjang, dariIso, NAMA_HARI } from '@/utils/format'
import { PROGRAM_K7 } from '@/utils/laporanArkas'

const props = defineProps({
  jenis: { type: String, required: true }, // bku | bank | tunai | objek | bhp | bhm | k7 | realisasi | sptjm
  d: { type: Object, required: true },
  profil: { type: Object, required: true },
  periode: { type: Object, required: true }, // { bulanan, besar, kecil, dari, sampai }
  tanggal: String, // tanggal tanda tangan
  sumberDana: { type: String, default: 'BOSP Reguler' },
  namaRekening: { type: String, default: '' }, // Rincian Objek per rekening
  ks: Object, bendahara: Object,
})
const r = (n) => rupiah(n || 0, { tanpaRp: true })
const tgl = (s) => String(s || '').split('-').reverse().join('-')
const nm = (p) => (p ? [p.gelar_depan, p.nama].filter(Boolean).join(' ') + (p.gelar ? ', ' + p.gelar : '') : '……………………')
const sekolah = computed(() => String(props.profil.nama_arkas || 'UPT SPF SMP NEGERI 19 MAKASSAR').toUpperCase())
const alamat = computed(() => String(props.profil.alamat || '').split(/,\s*Kec\./i)[0])
const kecamatan = computed(() => `Kec. ${props.profil.kecamatan || (String(props.profil.alamat || '').match(/Kec\.\s*([^,]+)/i) || [])[1] || 'Manggala'}`)
const kota = computed(() => (/^(kota|kab)/i.test(props.profil.kota || '') ? props.profil.kota : `Kota ${props.profil.kota || 'Makassar'}`))
const provinsi = computed(() => (/^prov/i.test(props.profil.provinsi || '') ? props.profil.provinsi : `Prov. ${props.profil.provinsi || 'Sulawesi Selatan'}`))
const PENDEK = ['bku', 'bank', 'tunai', 'bhp', 'bhm']
const identitas = computed(() => [
  ['NPSN', props.profil.npsn], ['Nama Sekolah', sekolah.value],
  ...(PENDEK.includes(props.jenis) ? [['Desa/Kecamatan', `${alamat.value}, ${kecamatan.value}`]] : [...(props.jenis === 'k7' ? [] : [['Desa/Kelurahan', alamat.value]]), ['Kecamatan', kecamatan.value]]),
  ['Kabupaten/Kota', kota.value], ['Provinsi', provinsi.value],
  ...(props.jenis === 'objek' ? [['Kode dan Nama Rekening', props.d.rekening ? `${props.d.rekening} ${props.namaRekening}` : 'Semua rekening belanja'], ['Anggaran Belanja', `Rp. ${r(props.d.anggaran)}`]] : []),
  ...(props.jenis === 'realisasi' || props.jenis === 'objek' ? [] : [['Sumber Dana', props.sumberDana]]),
])
const JUDUL = { bku: 'BUKU KAS UMUM', bank: 'BUKU KAS PEMBANTU BANK', tunai: 'BUKU KAS PEMBANTU TUNAI', objek: 'BUKU PEMBANTU RINCIAN OBJEK BELANJA', bhp: 'REKAPITULASI REALISASI BELANJA DANA BOSP ( BARANG HABIS PAKAI )',
  bhm: 'REKAPITULASI REALISASI BELANJA DANA BOSP ( BARANG MODAL / ASET )', k7: 'REKAPITULASI REALISASI PENGGUNAAN DANA BOSP', realisasi: 'LAPORAN REALISASI PENERIMAAN DAN BELANJA DANA BOSP REGULER' }
const TANDA = { bku: 'BKU', bank: 'BKU - BANK', tunai: 'BKU - TUNAI', bhp: 'BHP', bhm: 'BHM' }
const tutup = computed(() => { const t = dariIso(props.periode.sampai); return t ? `Pada hari ini ${NAMA_HARI[t.getDay()]} ${tanggalPanjang(props.periode.sampai)} Buku Kas Umum ditutup dengan keadaan/posisi buku sebagai berikut :` : '' })
const kini = computed(() => (props.periode.bulanan ? 'Bulan' : 'Periode'))
const tglSingkat = (s) => tanggalPanjang(s).replace(/^(\d) /, '0$1 ')
</script>

<template>
  <div :class="['ark', `ark-${jenis}`]">
    <template v-if="JUDUL[jenis]">
      <div v-if="TANDA[jenis]" class="tanda">{{ TANDA[jenis] }}</div>
      <div class="judul">{{ JUDUL[jenis] }}</div>
      <div class="sub">
        <template v-if="jenis === 'k7'">PERIODE TANGGAL : {{ tglSingkat(periode.dari) }} s/d {{ tglSingkat(periode.sampai) }}</template>
        <template v-else>{{ PENDEK.includes(jenis) ? periode.besar : jenis === 'objek' && periode.bulanan ? `Bulan ${periode.kecil}` : periode.kecil }}</template>
      </div>
      <table class="id"><tr v-for="[l, v] in identitas" :key="l"><td>{{ l }}</td><td>:</td><td>{{ v }}</td></tr></table>
    </template>

    <!-- Buku Kas Umum, Bank, Tunai -->
    <template v-if="['bku', 'bank', 'tunai'].includes(jenis)">
      <table class="tabel">
        <thead>
          <tr><th style="width: 2cm">TANGGAL</th><th style="width: 1.9cm">KODE<br />KEGIATAN</th><th style="width: 2.9cm">KODE<br />REKENING</th><th style="width: 1.7cm">NO. BUKTI</th><th>URAIAN</th><th style="width: 2.5cm">PENERIMAAN</th><th style="width: 2.5cm">PENGELUARAN</th><th style="width: 2.5cm">SALDO</th></tr>
          <tr class="nomor"><th v-for="n in 8" :key="n">{{ n }}</th></tr>
        </thead>
        <tbody>
          <tr v-for="x in d.baris" :key="x.id">
            <td class="tengah">{{ tgl(x.tanggal) }}</td><td class="tengah">{{ x.kegiatan }}</td><td class="tengah">{{ x.rekening }}</td><td class="tengah">{{ x.bukti }}</td>
            <td>{{ x.uraian }}<template v-if="x.siplah"><br />(Transaksi SIPLah)</template></td><td class="kanan">{{ r(x.masuk) }}</td><td class="kanan">{{ r(x.keluar) }}</td><td class="kanan">{{ r(x.saldo) }}</td>
          </tr>
          <tr class="tebal"><td colspan="5" class="tengah">Jumlah</td><td class="kanan">{{ r(d.masuk) }}</td><td class="kanan">{{ r(d.keluar) }}</td><td class="kanan">{{ r(d.saldo) }}</td></tr>
        </tbody>
      </table>
    </template>

    <!-- Rincian Objek Belanja -->
    <table v-else-if="jenis === 'objek'" class="tabel">
      <thead><tr><th style="width: 2cm">Tanggal</th><th style="width: 1.7cm">No BKU</th><th>Uraian</th><th style="width: 2.4cm">Realisasi</th><th style="width: 2.4cm">Jumlah</th><th style="width: 2.6cm">Sisa Anggaran</th></tr></thead>
      <tbody>
        <tr v-for="x in d.baris" :key="x.id"><td class="tengah">{{ tgl(x.tanggal) }}</td><td class="tengah">{{ x.bukti }}</td><td>{{ x.uraian }}</td><td class="kanan">{{ r(x.jumlah) }}</td><td class="kanan">{{ r(x.berjalan) }}</td><td class="kanan">{{ r(x.sisa) }}</td></tr>
        <tr v-if="!d.baris.length"><td colspan="6" class="tengah">Tidak ada transaksi.</td></tr>
        <tr class="tebal"><td colspan="3" class="tengah">Jumlah</td><td class="kanan">{{ r(d.total) }}</td><td /><td class="kanan">{{ r(d.anggaran - d.total) }}</td></tr>
      </tbody>
    </table>

    <!-- Barang Habis Pakai / Barang Modal -->
    <table v-else-if="jenis === 'bhp' || jenis === 'bhm'" class="tabel">
      <thead><tr><th style="width: 2cm">Tanggal</th><th style="width: 1.9cm">Kode<br />Kegiatan</th><th style="width: 2.9cm">Kode Rekening</th><th style="width: 1.7cm">No.<br />Bukti</th><th>Uraian</th><th style="width: 1.6cm">Jumlah<br />Barang</th><th style="width: 2.4cm">Harga<br />Satuan</th><th style="width: 2.7cm">Realisasi</th></tr></thead>
      <tbody>
        <tr v-for="x in d.baris" :key="x.id"><td class="tengah">{{ tgl(x.tanggal) }}</td><td class="tengah">{{ x.kegiatan }}</td><td class="tengah">{{ x.rekening }}</td><td class="tengah">{{ x.bukti }}</td><td>{{ x.uraian }}</td><td class="tengah">{{ r(x.unit) }}</td><td class="kanan">{{ r(x.harga) }}</td><td class="kanan">{{ r(x.jumlah) }}</td></tr>
        <tr v-if="!d.baris.length"><td colspan="8" class="tengah">Tidak ada transaksi.</td></tr>
        <tr class="tebal"><td colspan="7" class="tengah">Jumlah</td><td class="kanan">Rp. {{ r(d.total) }}</td></tr>
      </tbody>
    </table>

    <!-- K7 -->
    <template v-else-if="jenis === 'k7'">
      <table class="tabel k7">
        <thead>
          <tr><th rowspan="3" style="width: 0.9cm">No.<br />Urut</th><th rowspan="3" style="width: 3.7cm">Standar Nasional Pendidikan</th><th colspan="12">SUB PROGRAM</th><th rowspan="3" style="width: 2cm">Jumlah</th></tr>
          <tr><th v-for="(p, i) in PROGRAM_K7" :key="i">{{ p }}</th></tr>
          <tr><th v-for="n in 12" :key="n">{{ n }}</th></tr>
        </thead>
        <tbody>
          <tr v-for="(g, i) in d.baris" :key="g.kode"><td class="tengah">{{ i + 1 }}</td><td>{{ g.nama }}</td><td v-for="(n, k) in g.sel" :key="k" class="kanan">{{ r(n) }}</td><td class="kanan">{{ r(g.jumlah) }}</td></tr>
          <tr class="tebal"><td /><td class="tengah">JUMLAH</td><td v-for="(n, k) in d.kolom" :key="k" class="kanan">{{ r(n) }}</td><td class="kanan">{{ r(d.total) }}</td></tr>
        </tbody>
      </table>
      <table class="saldo jangan-potong">
        <tr><td>Saldo periode sebelumnya</td><td>: Rp.</td><td class="kanan">{{ r(d.awal) }}</td></tr>
        <tr><td>Total penerimaan dana BOSP periode ini</td><td>: Rp.</td><td class="kanan">{{ r(d.terima) }}</td></tr>
        <tr><td>Total penggunaan dana BOSP periode ini</td><td>: Rp.</td><td class="kanan">{{ r(d.total) }}</td></tr>
        <tr v-if="d.biaya"><td>Pajak bunga &amp; biaya bank periode ini</td><td>: Rp.</td><td class="kanan">{{ r(d.biaya) }}</td></tr>
        <tr><td>Akhir saldo BOSP periode ini</td><td>: Rp.</td><td class="kanan">{{ r(d.akhir) }}</td></tr>
      </table>
    </template>

    <!-- Laporan Realisasi -->
    <template v-else-if="jenis === 'realisasi'">
      <p class="isi">Bersama ini kami laporkan realisasi atas penggunaan Dana BOSP Reguler untuk {{ periode.kecil.replace('Tahun', 'tahun') }} sebagai berikut:</p>
      <table class="tabel">
        <thead><tr><th style="width: 0.8cm">No</th><th>Uraian</th><th style="width: 2.5cm">Jumlah Anggaran (Rp)</th><th style="width: 2.5cm">Realisasi s/d {{ kini }} Sebelumnya (Rp)</th><th style="width: 2.4cm">Realisasi {{ kini }} Ini (Rp)</th><th style="width: 2.5cm">Jumlah Realisasi s/d {{ kini }} Ini (Rp)</th><th style="width: 2.5cm">Selisih /Kurang (Rp)</th></tr></thead>
        <tbody>
          <tr class="tebal"><td /><td colspan="6">Penerimaan</td></tr>
          <tr><td /><td>:: BOSP Reguler</td><td v-for="k in ['anggaran', 'lalu', 'kini', 'sd', 'selisih']" :key="k" class="kanan">{{ r(d.terima[k]) }}</td></tr>
          <tr class="tebal"><td /><td class="kanan">Jumlah</td><td v-for="k in ['anggaran', 'lalu', 'kini', 'sd', 'selisih']" :key="k" class="kanan">{{ r(d.terima[k]) }}</td></tr>
          <tr class="tebal"><td /><td colspan="6">Pengeluaran</td></tr>
          <template v-for="(g, i) in d.baris" :key="g.kode">
            <tr v-if="i === 1"><td /><td colspan="6">b. Belanja Modal</td></tr>
            <tr><td /><td :class="i && 'masuk'">{{ i ? `${i})` : 'a.' }} {{ g.nama }}</td><td colspan="5" /></tr>
            <tr><td /><td :class="i ? 'masuk2' : 'masuk'">:: BOSP Reguler</td><td v-for="k in ['anggaran', 'lalu', 'kini', 'sd', 'selisih']" :key="k" class="kanan">{{ r(g[k]) }}</td></tr>
          </template>
          <tr class="tebal"><td /><td class="kanan">Jumlah</td><td v-for="k in ['anggaran', 'lalu', 'kini', 'sd', 'selisih']" :key="k" class="kanan">{{ r(d.total[k]) }}</td></tr>
        </tbody>
      </table>
    </template>

    <!-- SPTJM -->
    <template v-else-if="jenis === 'sptjm'">
      <div class="judul">SURAT PERNYATAAN TANGGUNG JAWAB MUTLAK</div>
      <p class="isi">Saya yang bertanda tangan di bawah ini menyatakan bahwa bertanggung jawab secara formal dan material atas kebenaran realisasi penerimaan dan pengeluaran Dana BOSP Reguler serta kebenaran perhitungan dan setoran pajak yang telah dipungut atas penggunaan Dana BOSP Reguler pada {{ periode.kecil.replace(/\s*Tahun\s+\d{4}.*$/, '') || 'periode ini' }} tahun anggaran {{ periode.tahun }} dengan rincian sebagai berikut:</p>
      <p class="tengah nomor-surat">Nomor : {{ periode.nomor || '............................................' }}</p>
      <table class="rinci">
        <tr><td>1. NPSN</td><td>:</td><td colspan="3">{{ profil.npsn }}</td></tr>
        <tr><td>2. Nama Sekolah</td><td>:</td><td colspan="3">{{ sekolah }}</td></tr>
        <tr><td>3. Kode Sekolah</td><td>:</td><td colspan="3">{{ profil.kode_sekolah_pemda || '...........................................' }}</td></tr>
        <tr><td>4. Nomor/Tanggal DPA SKPD</td><td>:</td><td colspan="3">{{ profil.no_dpa || '...........................................' }}</td></tr>
        <tr><td colspan="5">5. Kegiatan Dana BOSP Reguler</td></tr>
        <tr class="a"><td colspan="4">A. Saldo Awal Dana BOSP Reguler</td><td class="kanan">Rp. {{ r(d.awal) }}</td></tr>
        <tr class="a"><td colspan="5">B. Penerimaan Dana BOSP Reguler</td></tr>
        <tr class="b"><td colspan="2">1. Tahap I</td><td class="kanan">Rp. {{ r(d.tahapI) }}</td><td colspan="2" /></tr>
        <tr class="b"><td colspan="2">2. Tahap II</td><td class="kanan">Rp. {{ r(d.tahapII) }}</td><td colspan="2" /></tr>
        <tr v-if="d.lain" class="b"><td colspan="2">3. Bunga bank dan pengembalian</td><td class="kanan">Rp. {{ r(d.lain) }}</td><td colspan="2" /></tr>
        <tr class="c"><td colspan="4">Jumlah Penerimaan</td><td class="kanan">Rp. {{ r(d.terima) }}</td></tr>
        <tr class="a"><td colspan="5">C. Pengeluaran Dana BOSP Reguler</td></tr>
        <tr class="b"><td colspan="2">1. Jenis Belanja Operasi</td><td class="kanan">Rp. {{ r(d.operasi) }}</td><td colspan="2" /></tr>
        <tr class="b"><td colspan="2">2. Jenis Belanja Modal</td><td class="kanan">Rp. {{ r(d.modal) }}</td><td colspan="2" /></tr>
        <tr v-if="d.biaya" class="b"><td colspan="2">3. Pajak bunga dan biaya bank</td><td class="kanan">Rp. {{ r(d.biaya) }}</td><td colspan="2" /></tr>
        <tr class="c"><td colspan="4">Jumlah Pengeluaran</td><td class="kanan">Rp. {{ r(d.keluar) }}</td></tr>
        <tr class="a"><td colspan="4">D. Sisa Dana BOSP Reguler</td><td class="kanan">Rp. {{ r(d.sisa) }}</td></tr>
        <tr class="c"><td colspan="5">Terdiri atas :</td></tr>
        <tr class="b"><td colspan="2">1. Sisa Kas Tunai</td><td class="kanan">Rp. {{ r(d.tunai) }}</td><td colspan="2" /></tr>
        <tr class="b"><td colspan="2">2. Sisa di Bank</td><td class="kanan">Rp. {{ r(d.bank) }}</td><td colspan="2" /></tr>
      </table>
      <p class="isi">Bukti-bukti atas belanja tersebut pada huruf C disimpan pada Sekolah {{ sekolah }} untuk kelengkapan administrasi dan keperluan pemeriksaan sesuai peraturan perundang-undangan. Apabila bukti-bukti tersebut tidak benar yang mengakibatkan kerugian daerah, saya bertanggung jawab sepenuhnya atas kerugian daerah dimaksud sesuai kewenangan saya berdasarkan ketentuan peraturan perundang-undangan.</p>
      <p class="isi">Demikian surat pernyataan ini dibuat dengan sebenarnya.</p>
      <table class="ttd"><tr><td /><td>{{ kotaTtd }}, {{ tanggalPanjang(tanggal) }}<br />Kepala Sekolah,<div class="ruang" /><u>{{ nm(ks) }}</u><br />{{ ks?.nip ? `NIP. ${ks.nip}` : '' }}</td></tr></table>
    </template>

    <div v-if="jenis !== 'sptjm'" class="jangan-potong">
      <div v-if="['bku', 'bank', 'tunai'].includes(jenis)" class="tutup">
        <p>{{ tutup }}</p>
        <table class="saldo">
          <template v-if="jenis === 'bku'">
            <tr><td>Saldo Buku Kas Umum</td><td>: Rp.</td><td class="kanan">{{ r(d.saldo) }}</td></tr>
            <tr><td colspan="3">Terdiri dari :</td></tr>
            <tr><td>- Saldo Bank</td><td>: Rp.</td><td class="kanan">{{ r(d.akhir.bank) }}</td></tr>
            <tr><td>- Saldo Kas Tunai</td><td>: Rp.</td><td class="kanan">{{ r(d.akhir.tunai) }}</td></tr>
            <tr v-if="d.akhir.pajak"><td>- Pajak yang belum disetor</td><td>: Rp.</td><td class="kanan">{{ r(d.akhir.pajak) }}</td></tr>
            <tr><td>Jumlah</td><td>: Rp.</td><td class="kanan">{{ r(d.akhir.total) }}</td></tr>
          </template>
          <tr v-else><td>{{ jenis === 'bank' ? 'Saldo Bank' : 'Saldo Buku Kas Pembantu Tunai' }}</td><td>: Rp.</td><td class="kanan">{{ r(d.saldo) }}</td></tr>
        </table>
      </div>
      <table class="ttd">
        <tr>
          <td>Menyetujui,<br />Kepala Sekolah<div class="ruang" /><u>{{ nm(ks) }}</u><br />{{ ks?.nip ? `NIP. ${ks.nip}` : '' }}</td>
          <td>{{ kotaTtd }}, {{ tanggalPanjang(tanggal) }}<br />{{ jenis === 'k7' ? 'Bendahara / Penanggung Jawab Kegiatan' : 'Bendahara,' }}<div class="ruang" /><u>{{ nm(bendahara) }}</u><br />{{ bendahara?.nip ? `NIP. ${bendahara.nip}` : '' }}</td>
        </tr>
      </table>
    </div>
  </div>
</template>

<style scoped>
.ark { position: relative; color: #000; font-size: 0.88em; line-height: 1.25; }
.judul { text-align: center; font-weight: bold; font-size: 1.2em; }
.ark-bku .judul { letter-spacing: 0.35em; text-decoration: underline; }
.sub { text-align: center; }
.ark-k7 .sub { font-weight: bold; }
.tanda { position: absolute; right: 0; top: 1.4cm; border: 1.5px solid #000; padding: 3px 12px; font-weight: bold; font-size: 1.1em; }
.id { border-collapse: collapse; margin: 0.35cm 0 0.25cm; } .id td { padding: 1px 6px 1px 0; vertical-align: top; } .id td:first-child { width: 3.6cm; }
.ark-objek .id td:first-child { width: 4.6cm; }
.tabel { width: 100%; border-collapse: collapse; font-size: 0.86em; }
.tabel th, .tabel td { border: 1px solid #000; padding: 2px 4px; vertical-align: middle; }
.tabel th { text-align: center; font-weight: bold; }
.tabel thead { display: table-header-group; }
.tabel tr { page-break-inside: avoid; break-inside: avoid; }
.tabel .nomor th { background: #d9d9d9; font-weight: normal; font-style: italic; padding: 1px; }
.tabel.k7 { table-layout: fixed; font-size: 0.7em; }
.tabel.k7 th { overflow-wrap: break-word; line-height: 1.1; padding: 2px 1px; font-size: 0.93em; }
.ark-k7 .id { margin: 0.2cm 0; } .ark-k7 .id td { padding-top: 0; padding-bottom: 0; }
.ark-k7 .ttd { margin-top: 0.4cm; } .ark-k7 .ttd .ruang { height: 1.5cm; }
.tabel.k7 td.kanan { padding: 2px; letter-spacing: -0.01em; }
.tengah { text-align: center; } .kanan { text-align: right; white-space: nowrap; } .tebal td, .tebal { font-weight: bold; }
.jangan-potong { page-break-inside: avoid; break-inside: avoid; }
.masuk { padding-left: 14px !important; } .masuk2 { padding-left: 28px !important; }
.isi { text-align: justify; margin: 0.35cm 0; }
.tutup { margin-top: 0.4cm; } .tutup p { margin: 0 0 0.15cm; }
.saldo { border-collapse: collapse; } .saldo td { padding: 0 6px 0 0; } .ark-k7 .saldo { margin-top: 0.25cm; font-weight: normal; }
.rinci { width: 100%; border-collapse: collapse; } .rinci td { padding: 1.5px 4px 1.5px 0; vertical-align: top; } .rinci td:first-child { width: 5.6cm; }
.rinci .a td:first-child { padding-left: 0.6cm; } .rinci .b td:first-child { padding-left: 1.2cm; } .rinci .c td:first-child { padding-left: 1.6cm; }
.nomor-surat { margin: 0.4cm 0; }
.ttd { width: 100%; border-collapse: collapse; margin-top: 0.7cm; page-break-inside: avoid; break-inside: avoid; }
.ttd td { width: 50%; text-align: center; vertical-align: top; } .ttd .ruang { height: 1.8cm; }
.ark-sptjm { font-size: 0.95em; }
@media print { .tabel .nomor th { background: #d9d9d9 !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; } }
</style>
