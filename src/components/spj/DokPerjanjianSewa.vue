<script setup>
// Surat Perjanjian Sewa — sewa baju/kostum, mobil, sound system, tenda, dll.: Kepala Sekolah (Pihak Pertama, penyewa)
// dengan pemilik/rekanan (Pihak Kedua, yang menyewakan). Rincian & nilai sewa dari item transaksi.
import { computed } from 'vue'
import { rupiah, terbilang, tanggalPanjang, tanggalKata } from '@/utils/format'
import { formatNip } from '@/utils/validasi'
import { lamaHari } from '@/utils/suratDinas'
import { diskonItem, labelDiskon } from '@/utils/belanja'
import KopSurat from '@/components/cetak/KopSurat.vue'
import TtdKolom from './TtdKolom.vue'
const props = defineProps({ b: Object, k: Object, profil: Object })
const s = computed(() => props.b.pendukung?.perjanjian_sewa || {})
const tgl = computed(() => s.value.tanggal || props.b.tgl_pesanan)
const ks = computed(() => props.k.ks(tgl.value))
const nilai = computed(() => props.b.total || 0)
const item = computed(() => (props.b.item || []).filter((x) => x.nama))
const potongan = computed(() => diskonItem(props.b.item || []))
const lama = computed(() => s.value.lama || `${lamaHari(s.value.mulai, s.value.selesai)} (${terbilang(lamaHari(s.value.mulai, s.value.selesai)).replace(/\s*rupiah/i, '').toLowerCase()}) ${s.value.satuan_lama || 'hari'}`)
const pasal = computed(() => [
  ['Objek Sewa', `Pihak Kedua menyewakan kepada Pihak Pertama dan Pihak Pertama menyewa dari Pihak Kedua: ${s.value.objek || props.b.nama_pekerjaan}${item.value.length ? ', dengan rincian sebagaimana tabel di bawah' : ''}${s.value.penggunaan ? `, untuk keperluan ${s.value.penggunaan}` : ''}.`],
  ['Jangka Waktu Sewa', `Jangka waktu sewa selama ${lama.value}, terhitung mulai ${tanggalPanjang(s.value.mulai)}${s.value.selesai && s.value.selesai !== s.value.mulai ? ' sampai dengan ' + tanggalPanjang(s.value.selesai) : ''}.`],
  ['Harga Sewa', `Harga sewa seluruhnya sebesar Rp ${rupiah(nilai.value, { tanpaRp: true })},- (${terbilang(nilai.value)}), sudah termasuk pajak sesuai ketentuan yang berlaku dan dibebankan pada Dana BOSP Tahun ${String(tgl.value || '').slice(0, 4)}.`],
  ['Cara Pembayaran', s.value.cara_bayar],
  ['Kondisi & Pengembalian', `${s.value.kondisi || ''} Pihak Pertama wajib menjaga dan mengembalikan barang/kendaraan yang disewa dalam keadaan seperti semula pada akhir masa sewa.`.trim()],
  ['Kerusakan & Kehilangan', 'Kerusakan atau kehilangan yang terjadi karena kelalaian Pihak Pertama selama masa sewa menjadi tanggung jawab Pihak Pertama, kecuali kerusakan karena pemakaian wajar atau keadaan kahar (force majeure).'],
  ...(s.value.tambahan ? [['Ketentuan Lain', s.value.tambahan]] : []),
  ['Penutup', 'Perjanjian ini dibuat rangkap 2 (dua) bermeterai cukup, masing-masing mempunyai kekuatan hukum yang sama.'],
])
</script>

<template>
  <KopSurat :profil="profil" />
  <div class="judul">Surat Perjanjian Sewa</div>
  <div class="nomor">Nomor: {{ s.nomor || '……………………' }}</div>
  <p style="text-align: justify">Pada hari ini {{ tanggalKata(tgl) }}, kami yang bertanda tangan di bawah ini:</p>
  <table class="isian" style="margin-left: 0.4cm">
    <tr><td class="lb">1.</td><td class="lb" style="width: 2.6cm">Nama</td><td class="tt">:</td><td class="tebal">{{ ks.nama }}</td></tr>
    <tr v-if="ks.nip"><td /><td class="lb">NIP</td><td class="tt">:</td><td>{{ formatNip(ks.nip) }}</td></tr>
    <tr><td /><td class="lb">Jabatan</td><td class="tt">:</td><td>{{ ks.jabatan }}</td></tr>
    <tr><td /><td colspan="3">selanjutnya disebut <b>PIHAK PERTAMA</b> (penyewa).</td></tr>
    <tr><td class="lb">2.</td><td class="lb">Nama</td><td class="tt">:</td><td class="tebal">{{ k.penyedia.nama }}</td></tr>
    <tr><td /><td class="lb">Jabatan/Usaha</td><td class="tt">:</td><td>{{ k.penyedia.jabatan }}</td></tr>
    <tr v-if="k.penyedia.alamat"><td /><td class="lb">Alamat</td><td class="tt">:</td><td>{{ k.penyedia.alamat }}</td></tr>
    <tr><td /><td colspan="3">selanjutnya disebut <b>PIHAK KEDUA</b> (yang menyewakan).</td></tr>
  </table>
  <p style="text-align: justify">Kedua belah pihak sepakat mengadakan perjanjian sewa dengan ketentuan sebagai berikut:</p>
  <div v-for="(p, i) in pasal" :key="i" style="break-inside: avoid">
    <p class="tengah tebal" style="margin-top: 0.15cm">Pasal {{ i + 1 }}<br />{{ p[0] }}</p>
    <p style="text-align: justify">{{ p[1] }}</p>
    <table v-if="i === 0 && item.length" class="tabel" style="margin: 0.15cm 0">
      <thead><tr><th style="width: 0.9cm">No</th><th>Barang/Kendaraan yang Disewa</th><th style="width: 2.6cm">Volume</th><th style="width: 3cm">Harga (Rp)</th><th style="width: 3.2cm">Jumlah (Rp)</th></tr></thead>
      <tbody>
        <tr v-for="(x, j) in item" :key="j"><td class="tengah">{{ j + 1 }}</td><td>{{ x.nama }}</td><td class="tengah">{{ x.volume }} {{ x.satuan }}</td><td class="kanan">{{ rupiah(x.harga, { tanpaRp: true }) }}</td><td class="kanan">{{ rupiah(x.jumlah_kotor ?? x.jumlah ?? (Number(x.volume) || 0) * (Number(x.harga) || 0), { tanpaRp: true }) }}</td></tr>
        <tr v-if="potongan"><td colspan="4" class="kanan">{{ labelDiskon(b.diskon) }}</td><td class="kanan">({{ rupiah(potongan, { tanpaRp: true }) }})</td></tr>
        <tr class="tebal"><td colspan="4" class="kanan">Jumlah</td><td class="kanan">{{ rupiah(nilai, { tanpaRp: true }) }}</td></tr>
      </tbody>
    </table>
  </div>
  <TtdKolom :gambar="k.pakaiGambar" :kolom="[{ atas: 'PIHAK KEDUA,', jabatan: k.penyedia.jabatan, nama: k.penyedia.nama, meterai: true }, { atas: 'PIHAK PERTAMA,', ...ks }]" />
</template>
