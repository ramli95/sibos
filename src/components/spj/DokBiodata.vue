<script setup>
// Formulir Biodata Narasumber/Pemateri — satu lembar per narasumber (penerima dari luar sekolah).
// Isian yang sudah ada di SIBOS terisi; sisanya diisi tangan oleh narasumber lalu ditandatangani.
import KopSurat from '@/components/cetak/KopSurat.vue'
import { tanggalPanjang } from '@/utils/format'
import { formatNip } from '@/utils/validasi'
const props = defineProps({ b: Object, k: Object, profil: Object, p: { type: Object, required: true } })
const isi = (v) => v || ''
const baris = (p) => [
  ['Nama lengkap & gelar', p.nama], ['NIP / NIK', p.nip ? formatNip(p.nip) : p.nik], ['Pangkat / golongan', [p.pangkat, p.golongan].filter(Boolean).join(' / ')],
  ['Jabatan', p.jabatan], ['Instansi / unit kerja', p.instansi], ['Alamat kantor', ''], ['Alamat rumah', p.alamat], ['Nomor HP / WhatsApp', p.no_wa],
  ['NPWP', p.npwp], ['Pendidikan terakhir', p.pendidikan], ['Bidang keahlian', ''], ['Bank / nomor rekening', [p.bank, p.no_rekening].filter(Boolean).join(' / ')],
]
</script>

<template>
  <KopSurat :profil="profil" />
  <div class="judul">Biodata Narasumber</div>
  <table class="isian" style="margin-top: 0.2cm">
    <tr><td class="lb">Kegiatan</td><td class="tt">:</td><td>{{ b.nama_pekerjaan }}</td></tr>
    <tr><td class="lb">Tanggal</td><td class="tt">:</td><td>{{ tanggalPanjang(b.tgl_kegiatan || b.tgl_terima || b.tgl_pesanan) }}</td></tr>
    <tr><td class="lb">Tempat</td><td class="tt">:</td><td>{{ b.tempat || k.sekolah.nama }}</td></tr>
  </table>
  <table class="tabel" style="margin-top: 0.35cm">
    <tbody><tr v-for="([l, v], i) in baris(p)" :key="i" style="height: 0.95cm"><td style="width: 0.9cm; text-align: center">{{ i + 1 }}</td><td style="width: 5.4cm">{{ l }}</td><td>{{ isi(v) }}</td></tr></tbody>
  </table>
  <p style="margin-top: 0.3cm">Riwayat pekerjaan / pengalaman sebagai narasumber:</p>
  <div class="kotak" style="min-height: 4.5cm" />
  <p style="margin-top: 0.3cm; text-align: justify">Demikian biodata ini saya buat dengan sebenarnya.</p>
  <table style="width: 100%; margin-top: 0.3cm"><tr><td style="width: 55%" /><td>{{ k.sekolah.kota }}, {{ tanggalPanjang(b.tgl_kegiatan || b.tgl_terima || b.tgl_pesanan) }}<br />Narasumber,<div style="height: 2cm" /><b><u>{{ p.nama }}</u></b></td></tr></table>
</template>
