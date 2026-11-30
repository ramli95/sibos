<script setup>
// Keputusan Kepala Sekolah tentang Pembentukan Tim BOSP — mengikuti format SK sekolah (TA 2026):
// kop, judul KEPUTUSAN, Menimbang, Mengingat (daftar dapat diubah), Memperhatikan, MEMUTUSKAN (Kesatu–Kelima,
// tugas tim huruf a–i), penetapan; lampiran: susunan tim (No, Nama, Pangkat/Golongan, Jabatan dalam Tim, Keterangan).
// F4 tegak, Times New Roman.
import { computed } from 'vue'
import KopSurat from './KopSurat.vue'
import { formatNip } from '@/utils/validasi'
import { tanggalPanjang } from '@/utils/format'

const props = defineProps({
  profil: { type: Object, required: true },
  sk: { type: Object, required: true }, // { nomor, tanggal, tahun, mengingat[], memperhatikan, tugas[], anggota:[{ peran, nama, nip, pangkat, unsur }] }
  kepsek: Object,
})
const unit = computed(() => (props.profil.nama_arkas || 'UPT SPF SMP NEGERI 19 MAKASSAR').toUpperCase())
const unitBiasa = computed(() => props.profil.nama_dokumen || 'UPT SPF SMP Negeri 19 Makassar')
const wilayah = computed(() => `KECAMATAN ${(props.profil.kecamatan || 'Manggala').toUpperCase()} ${(props.profil.kota || 'Kota Makassar').toUpperCase().replace(/^(?!KOTA|KABUPATEN)/, 'KOTA ')}`)
const nmKepsek = computed(() => (props.kepsek ? [props.kepsek.gelar_depan, props.kepsek.nama].filter(Boolean).join(' ') + (props.kepsek.gelar ? ', ' + props.kepsek.gelar : '') : '……………………………'))
const jabKs = computed(() => `Kepala ${unitBiasa.value.replace(/SMP Negeri/i, 'SMPN').replace(/ Makassar$/i, ' MAKASSAR')}`)
// "Muhammad Kasim, S.Pd., M.Pd." → "MUHAMMAD KASIM, S.Pd., M.Pd."
const besar = (n) => { const i = String(n).indexOf(','); return i > 0 ? n.slice(0, i).toUpperCase() + n.slice(i) : String(n).toUpperCase() }
</script>

<template>
  <div class="sk">
    <KopSurat :profil="props.profil" />
    <div class="tengah tebal" style="margin-top: 0.35cm">KEPUTUSAN</div>
    <div class="tengah tebal">KEPALA SEKOLAH {{ unit }}</div>
    <div class="tengah">Nomor : {{ props.sk.nomor || '……………………………' }}</div>
    <div class="tengah tebal" style="margin-top: 0.3cm">TENTANG</div>
    <div class="tengah tebal">PEMBENTUKAN TIM BOSP {{ unit }}<br />{{ wilayah }}<br />TAHUN {{ props.sk.tahun }}</div>

    <table class="pasal" style="margin-top: 0.35cm">
      <tr><td class="k">Menimbang</td><td class="t">:</td><td>
        <ol type="a">
          <li>bahwa guna mendukung tertib administrasi dan kelancaran tugas pengelolaan program BOSP di {{ unitBiasa }} perlu membentuk tim pelaksana BOSP yang efektif dan efisien sesuai ketentuan Petunjuk Teknis Pengelolaan Dana Bantuan Operasional Satuan Pendidikan yang ditetapkan oleh Menteri Pendidikan Dasar dan Menengah Republik Indonesia;</li>
          <li>bahwa berdasarkan pertimbangan sebagaimana dimaksud dalam huruf a, perlu menetapkan Keputusan Kepala Sekolah tentang Tim BOSP {{ unitBiasa }} Tahun {{ props.sk.tahun }};</li>
        </ol></td></tr>
      <tr class="jarak"><td class="k">Mengingat</td><td class="t">:</td><td>
        <ol><li v-for="(m, i) in props.sk.mengingat" :key="i">{{ m }}</li></ol></td></tr>
      <tr class="jarak"><td class="k">Memperhatikan</td><td class="t">:</td><td>{{ props.sk.memperhatikan }}</td></tr>
    </table>

    <div class="tengah tebal" style="margin: 0.4cm 0 0.2cm">MEMUTUSKAN :</div>
    <table class="pasal">
      <tr><td class="k">Menetapkan</td><td class="t">:</td><td /></tr>
      <tr><td class="k">Kesatu</td><td class="t">:</td><td>Membentuk Tim BOSP {{ unitBiasa }} Tahun {{ props.sk.tahun }}.</td></tr>
      <tr><td class="k">Kedua</td><td class="t">:</td><td>Menunjuk Anggota Tim BOSP {{ unitBiasa }} dengan susunan keanggotaan sebagaimana tersebut dalam lampiran keputusan ini.</td></tr>
      <tr><td class="k">Ketiga</td><td class="t">:</td><td>Tim BOSP {{ unitBiasa }} sebagaimana dimaksud pada DIKTUM KESATU mempunyai tugas dan tanggung jawab sebagai berikut.
        <ol type="a" class="tugas"><li v-for="(t, i) in props.sk.tugas" :key="i">{{ t }}</li></ol></td></tr>
      <tr><td class="k">Keempat</td><td class="t">:</td><td>Segala biaya yang dikeluarkan dari pelaksanaan keputusan ini dibebankan pada anggaran yang sesuai.</td></tr>
      <tr><td class="k">Kelima</td><td class="t">:</td><td>Keputusan ini berlaku sejak tanggal ditetapkan dengan ketentuan bahwa apabila terdapat kekeliruan dalam penetapan ini akan diadakan perbaikan sebagaimana mestinya.</td></tr>
    </table>

    <table class="ttd"><tr><td />
      <td>
        <table class="tetap"><tr><td>Ditetapkan di</td><td>: {{ props.sk.kota || 'Makassar' }}</td></tr><tr><td>Pada tanggal</td><td>: {{ tanggalPanjang(props.sk.tanggal) }}</td></tr></table>
        <div>{{ jabKs }}</div>
        <div class="ruang" />
        <b class="u nama-ttd">{{ besar(nmKepsek) }}</b>
        <div v-if="props.kepsek?.pangkat">Pangkat : {{ props.kepsek.pangkat }}</div>
        <div v-if="props.kepsek?.nip">NIP. {{ formatNip(props.kepsek.nip) }}</div>
      </td>
    </tr></table>

    <!-- Lampiran -->
    <div class="lampiran">
      <div class="tebal">LAMPIRAN</div>
      <div class="tebal">KEPUTUSAN KEPALA {{ unit }}</div>
      <table class="lamp-id">
        <tr><td>NOMOR</td><td>: {{ props.sk.nomor }}</td></tr>
        <tr><td>TANGGAL</td><td>: {{ tanggalPanjang(props.sk.tanggal) }}</td></tr>
        <tr><td>TENTANG</td><td>: TIM BOS {{ unitBiasa }}</td></tr>
      </table>
      <div class="tengah tebal" style="margin: 0.5cm 0 0.35cm">SUSUNAN TIM BOSP {{ unit }}<br />{{ wilayah }}<br />TAHUN {{ props.sk.tahun }}</div>
      <table class="tabel">
        <thead><tr><th style="width: 1cm">NO</th><th>NAMA</th><th style="width: 3cm">PANGKAT/ GOLONGAN</th><th style="width: 2.8cm">JABATAN DALAM TIM</th><th style="width: 3.2cm">KETERANGAN</th></tr></thead>
        <tbody>
          <tr v-for="(a, i) in props.sk.anggota" :key="i">
            <td class="tengah">{{ i + 1 }}.</td>
            <td>{{ a.nama || '……………………' }}</td>
            <td class="tengah">{{ a.pangkat || '-' }}</td>
            <td class="tengah">{{ a.peran }}</td>
            <td class="tengah">{{ a.unsur }}</td>
          </tr>
        </tbody>
      </table>
      <table class="ttd"><tr><td />
        <td>{{ props.sk.kota || 'Makassar' }}, {{ tanggalPanjang(props.sk.tanggal) }}<br />{{ jabKs }}<div class="ruang" />
          <b class="u nama-ttd">{{ besar(nmKepsek) }}</b>
          <div v-if="props.kepsek?.pangkat">Pangkat : {{ props.kepsek.pangkat }}</div>
          <div v-if="props.kepsek?.nip">NIP. {{ formatNip(props.kepsek.nip) }}</div></td>
      </tr></table>
    </div>
  </div>
</template>

<style scoped>
/* Penanda daftar (preflight Tailwind menghapusnya) */
ol { list-style: decimal; } ol[type='a'] { list-style: lower-alpha; } ol[type='A'] { list-style: upper-alpha; }
ol > li { display: list-item; }
.sk { color: #000; text-align: justify; }
.tengah { text-align: center; } .tebal { font-weight: bold; }
.pasal { width: 100%; border-collapse: collapse; }
.pasal td { vertical-align: top; padding: 1px 2px; }
.pasal .k { width: 3.2cm; } .pasal .t { width: 0.5cm; }
.pasal .jarak td { padding-top: 0.25cm; }
ol { margin: 0; padding-left: 0.7cm; }
ol.tugas { margin-top: 0.1cm; }
.ttd { width: 100%; margin-top: 0.5cm; border-collapse: collapse; page-break-inside: avoid; }
.ttd > tbody > tr > td, .ttd > tr > td { vertical-align: top; }
.ttd td:first-child { width: 48%; }
.tetap { border-collapse: collapse; } .tetap td { padding: 0 4px 0 0; }
.ruang { height: 2.2cm; } .u { text-decoration: underline; }
.lampiran { break-before: page; page-break-before: always; padding-top: 0.2cm; }
.lamp-id { border-collapse: collapse; margin-top: 0.3cm; }
.lamp-id td { padding: 0 6px 0 0; }
.tabel { width: 100%; border-collapse: collapse; }
.tabel th, .tabel td { border: 1px solid #000; padding: 4px 6px; vertical-align: middle; }
.tabel th { font-weight: bold; text-align: center; }
</style>
