<script setup>
// Surat Perjanjian Kerja (SPK) sederhana — borongan tukang / sewa kendaraan / jasa: Kepala Sekolah (Pihak Pertama)
// dengan penyedia (Pihak Kedua). Nilai, jangka waktu & cara bayar dari transaksi.
import { computed } from 'vue'
import { rupiah, terbilang, tanggalPanjang, tanggalKata } from '@/utils/format'
import { formatNip } from '@/utils/validasi'
import { lamaHari } from '@/utils/suratDinas'
import KopSurat from '@/components/cetak/KopSurat.vue'
import TtdKolom from './TtdKolom.vue'
const props = defineProps({ b: Object, k: Object, profil: Object })
const s = computed(() => props.b.pendukung?.perjanjian_kerja || {})
const tgl = computed(() => s.value.tanggal || props.b.tgl_pesanan)
const ks = computed(() => props.k.ks(tgl.value))
const nilai = computed(() => props.b.total || 0)
const pasal = computed(() => [
  ['Lingkup Pekerjaan', `Pihak Pertama memberikan pekerjaan kepada Pihak Kedua dan Pihak Kedua menerima pekerjaan tersebut, yaitu: ${s.value.lingkup || props.b.nama_pekerjaan}, sesuai rincian/RAB terlampir.`],
  ['Nilai Pekerjaan', `Nilai pekerjaan sebesar Rp ${rupiah(nilai.value, { tanpaRp: true })},- (${terbilang(nilai.value)}), sudah termasuk pajak sesuai ketentuan yang berlaku dan dibebankan pada Dana BOSP Tahun ${String(tgl.value || '').slice(0, 4)}.`],
  ['Jangka Waktu', `Pekerjaan dilaksanakan selama ${lamaHari(s.value.mulai, s.value.selesai)} (${terbilang(lamaHari(s.value.mulai, s.value.selesai)).replace(/\s*rupiah/i, '').toLowerCase()}) hari kalender, terhitung mulai ${tanggalPanjang(s.value.mulai)}${s.value.selesai ? ' sampai dengan ' + tanggalPanjang(s.value.selesai) : ''}.`],
  ['Cara Pembayaran', s.value.cara_bayar],
  ['Hak dan Kewajiban', 'Pihak Kedua wajib melaksanakan pekerjaan dengan baik sesuai volume, spesifikasi dan waktu yang disepakati. Pihak Pertama berhak memeriksa hasil pekerjaan dan wajib membayar sesuai nilai pekerjaan setelah pekerjaan diterima dengan baik.'],
  ['Sanksi', 'Apabila Pihak Kedua tidak menyelesaikan pekerjaan sesuai perjanjian, Pihak Pertama berhak menunda pembayaran sampai pekerjaan diselesaikan atau membatalkan perjanjian ini.'],
  ...(s.value.tambahan ? [['Ketentuan Lain', s.value.tambahan]] : []),
  ['Penutup', 'Perjanjian ini dibuat rangkap 2 (dua) bermeterai cukup, masing-masing mempunyai kekuatan hukum yang sama.'],
])
</script>

<template>
  <KopSurat :profil="profil" />
  <div class="judul">Surat Perjanjian Kerja</div>
  <div class="nomor">Nomor: {{ s.nomor || '……………………' }}</div>
  <p style="text-align: justify">Pada hari ini {{ tanggalKata(tgl) }}, kami yang bertanda tangan di bawah ini:</p>
  <table class="isian" style="margin-left: 0.4cm">
    <tr><td class="lb">1.</td><td class="lb" style="width: 2.6cm">Nama</td><td class="tt">:</td><td class="tebal">{{ ks.nama }}</td></tr>
    <tr v-if="ks.nip"><td /><td class="lb">NIP</td><td class="tt">:</td><td>{{ formatNip(ks.nip) }}</td></tr>
    <tr><td /><td class="lb">Jabatan</td><td class="tt">:</td><td>{{ ks.jabatan }}</td></tr>
    <tr><td /><td colspan="3">selanjutnya disebut <b>PIHAK PERTAMA</b>.</td></tr>
    <tr><td class="lb">2.</td><td class="lb">Nama</td><td class="tt">:</td><td class="tebal">{{ k.penyedia.nama }}</td></tr>
    <tr><td /><td class="lb">Jabatan/Usaha</td><td class="tt">:</td><td>{{ k.penyedia.jabatan }}</td></tr>
    <tr v-if="k.penyedia.alamat"><td /><td class="lb">Alamat</td><td class="tt">:</td><td>{{ k.penyedia.alamat }}</td></tr>
    <tr><td /><td colspan="3">selanjutnya disebut <b>PIHAK KEDUA</b>.</td></tr>
  </table>
  <p style="text-align: justify">Kedua belah pihak sepakat mengadakan perjanjian kerja dengan ketentuan sebagai berikut:</p>
  <div v-for="(p, i) in pasal" :key="i" style="break-inside: avoid">
    <p class="tengah tebal" style="margin-top: 0.15cm">Pasal {{ i + 1 }}<br />{{ p[0] }}</p>
    <p style="text-align: justify">{{ p[1] }}</p>
  </div>
  <TtdKolom :gambar="k.pakaiGambar" :kolom="[{ atas: 'PIHAK KEDUA,', jabatan: k.penyedia.jabatan, nama: k.penyedia.nama, meterai: true }, { atas: 'PIHAK PERTAMA,', ...ks }]" />
</template>
