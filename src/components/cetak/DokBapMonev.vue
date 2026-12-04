<script setup>
// Berita Acara Pemeriksaan (BAP) Lapangan Pengelolaan Dana BOSP — format SOP Pemeriksaan Lapangan Disdik Kota Makassar.
// Identitas, tim, hasil & temuan, rekomendasi dan batas tindak lanjut diambil dari isian Monev.
import { computed } from 'vue'
import { tanggalPanjang, tanggalKata } from '@/utils/format'
import { formatNip } from '@/utils/validasi'

const props = defineProps({ f: { type: Object, required: true }, profil: { type: Object, required: true }, pejabat: { type: Function, required: true } })
const ks = computed(() => props.pejabat('kepala_sekolah', props.f.tanggal) || {})
const bdh = computed(() => props.pejabat('bendahara_bosp', props.f.tanggal) || {})
const nm = (p) => (p?.nama ? p.nama + (p.gelar ? ', ' + p.gelar : '') : '')
const tim = computed(() => { const t = (props.f.tim || []).filter((x) => x.nama); return t.length ? t : [{ peran: 'Koordinator' }, { peran: 'Ketua Tim' }, { peran: 'Anggota' }, { peran: 'Anggota' }] })
const koordinator = computed(() => tim.value.find((t) => /koordinator/i.test(t.peran || '')) || tim.value[0] || {})
const anggota = computed(() => tim.value.filter((t) => t !== koordinator.value))
const B = computed(() => props.f.bap || {})
const baris = (t) => String(t || '').split(/\n+/).map((x) => x.trim()).filter(Boolean)
const TEMUAN = [['admin', 'Kesesuaian Administrasi & Keuangan'], ['fisik', 'Kesesuaian Fisik Barang & Pemeliharaan'], ['dokumen', 'Temuan / Kekurangan Dokumen (Jika Ada)']]
</script>

<template>
  <div class="bap">
    <div class="judul">BERITA ACARA PEMERIKSAAN LAPANGAN<br />PENGELOLAAN DANA BANTUAN OPERASIONAL SATUAN PENDIDIKAN (BOSP)<br />TAHUN ANGGARAN {{ f.tahun }}</div>
    <p>Pada hari ini {{ f.tanggal ? tanggalKata(f.tanggal) : '…………… tanggal …………… bulan …………… tahun ……………' }}, bertempat di {{ profil.nama_arkas || profil.nama_dokumen }}, kami yang bertanda tangan di bawah ini:</p>
    <p class="b">I. TIM PEMERIKSA DINAS PENDIDIKAN:</p>
    <ol class="dft">
      <li v-for="(t, i) in tim" :key="i">Nama / NIP : {{ t.nama || '……………………………………………………' }} ({{ t.peran || 'Anggota' }})</li>
    </ol>
    <p class="rata">Berdasarkan Surat Tugas Kepala Dinas Pendidikan Kota {{ profil.kota || 'Makassar' }} Nomor: {{ f.surat_tugas || '……………………………' }} tanggal {{ B.tgl_surat_tugas ? tanggalPanjang(B.tgl_surat_tugas) : '……………………' }}, telah melaksanakan pemeriksaan administrasi keuangan dan pengecekan fisik pengelolaan Dana BOSP Tahun Anggaran {{ f.tahun }} Tahap {{ f.tahap === 1 ? 'I' : 'II' }} pada:</p>
    <table class="id">
      <tr><td class="l">• Nama Sekolah</td><td class="t">:</td><td>{{ profil.nama_arkas || profil.nama_dokumen }}</td></tr>
      <tr><td class="l">• NPSN</td><td class="t">:</td><td>{{ profil.npsn }}</td></tr>
      <tr><td class="l">• Alamat Sekolah</td><td class="t">:</td><td>{{ profil.alamat }}</td></tr>
    </table>
    <p class="b">II. PIHAK SEKOLAH YANG DIPERIKSA:</p>
    <ol class="dft">
      <li>Nama / NIP : {{ nm(ks) || '……………………' }}{{ ks.nip ? ' / ' + formatNip(ks.nip) : '' }} (Kepala Sekolah)</li>
      <li>Nama / NIP : {{ nm(bdh) || '……………………' }}{{ bdh.nip ? ' / ' + formatNip(bdh.nip) : '' }} (Bendahara BOSP)</li>
    </ol>
    <p class="b">III. HASIL PEMERIKSAAN DAN TEMUAN LAPANGAN:</p>
    <p class="rata ind">Berdasarkan hasil verifikasi dokumen SPJ, pencocokan data aplikasi ARKAS, serta pemeriksaan fisik barang dan jasa di lokasi sekolah, ditemukan hal-hal sebagai berikut:</p>
    <ol class="dft">
      <li v-for="[k, j] in TEMUAN" :key="k">{{ j }}:
        <ul v-if="baris(B[k]).length" class="isi"><li v-for="(x, i) in baris(B[k])" :key="i">{{ x }}</li></ul>
        <div v-else class="titik" /></li>
    </ol>
    <p class="b">IV. REKOMENDASI DAN BATAS WAKTU TINDAK LANJUT:</p>
    <p class="rata ind">Terhadap temuan sebagaimana tersebut pada poin III, pihak sekolah diwajibkan untuk melakukan langkah perbaikan berupa:</p>
    <ol class="dft">
      <li v-for="(x, i) in (baris(B.rekomendasi).length ? baris(B.rekomendasi) : ['', '', ''])" :key="i">{{ x }}<span v-if="!x" class="titik-isi" /></li>
    </ol>
    <p class="rata ind">Perbaikan dan bukti tindak lanjut wajib disampaikan kepada Tim Manajemen BOSP Dinas Pendidikan paling lambat tanggal {{ B.batas ? tanggalPanjang(B.batas) : '……………………' }} (maksimal 7 hari kerja sejak tanggal pemeriksaan).</p>
    <p class="rata ind">Demikian Berita Acara Pemeriksaan ini dibuat dengan sebenar-benarnya dalam rangkap 2 (dua) untuk dipergunakan sebagaimana mestinya.</p>

    <table class="ttd">
      <tr>
        <td>PIHAK SEKOLAH,<br />Kepala Sekolah,<div class="ruang" />( <b>{{ nm(ks) || '……………………………' }}</b> )<br />NIP. {{ ks.nip ? formatNip(ks.nip) : '……………………' }}</td>
        <td>TIM PEMERIKSA DINAS PENDIDIKAN,<br />Koordinator,<div class="ruang" />( <b>{{ koordinator.nama || '……………………………' }}</b> )<br />NIP. ……………………</td>
      </tr>
      <tr>
        <td style="padding-top: 0.4cm">Bendahara BOSP,<div class="ruang" />( <b>{{ nm(bdh) || '……………………………' }}</b> )<br />NIP. {{ bdh.nip ? formatNip(bdh.nip) : '……………………' }}</td>
        <td style="padding-top: 0.4cm">Ketua dan Anggota Tim,
          <ol class="tim"><li v-for="(t, i) in anggota" :key="i">( {{ t.nama || '……………………………' }} ) <span class="garis">……………</span></li></ol></td>
      </tr>
    </table>
  </div>
</template>

<style scoped>
.bap { color: #000; font-size: 12pt; line-height: 1.4; }
.judul { text-align: center; font-weight: bold; margin-bottom: 0.4cm; }
p { margin: 0.12cm 0; }
.b { font-weight: bold; margin-top: 0.25cm; }
.rata { text-align: justify; } .ind { text-indent: 0.8cm; }
.dft { list-style: decimal; margin: 0.05cm 0 0.1cm 0.6cm; padding-left: 0.5cm; }
.dft > li { margin-bottom: 0.08cm; }
.isi { list-style: disc; padding-left: 0.6cm; margin: 0.05cm 0; }
.titik { border-bottom: 1px dotted #000; height: 0.6cm; margin-bottom: 0.1cm; }
.titik-isi { display: inline-block; width: 90%; border-bottom: 1px dotted #000; height: 0.5cm; }
.id { border-collapse: collapse; margin-left: 0.9cm; }
.id td { padding: 0 4px 0 0; vertical-align: top; } .id .l { width: 4cm; } .id .t { width: 0.3cm; }
.ttd { width: 100%; margin-top: 0.6cm; border-collapse: collapse; break-inside: avoid; }
.ttd td { width: 50%; text-align: center; vertical-align: top; }
.ruang { height: 1.8cm; }
.tim { list-style: decimal; text-align: left; margin: 0.3cm 0 0 1.2cm; }
.tim li { margin-bottom: 0.45cm; }
</style>
