<script setup>
// Berita Acara Pemeriksaan & Serah Terima Pekerjaan / Barang (non-SIPLah) — pemeriksa, penyedia, mengetahui KS
import { computed } from 'vue'
import { tanggalKata, tanggalPanjang, rupiah } from '@/utils/format'
import { itemPesanan } from '@/utils/belanja'
import KopSurat from '@/components/cetak/KopSurat.vue'
import TtdKolom from './TtdKolom.vue'
const props = defineProps({ b: Object, k: Object, profil: Object })
const s = computed(() => props.b.pendukung?.ba_pemeriksaan || {})
const tgl = computed(() => s.value.tanggal || props.b.tgl_terima)
const pemeriksa = computed(() => {
  const p = (s.value.pemeriksa || []).filter((x) => x.nama)
  return p.length ? p : [{ ...props.k.pengurusBarang(tgl.value), jabatan: 'Pengurus Barang' }]
})
const item = computed(() => props.b.item || [])
</script>

<template>
  <KopSurat :profil="profil" />
  <div class="judul">Berita Acara Pemeriksaan dan Serah Terima Pekerjaan</div>
  <div class="nomor">Nomor: {{ s.nomor || '……………………' }}</div>
  <p style="text-align: justify">Pada hari ini {{ tanggalKata(tgl) }}, kami yang bertanda tangan di bawah ini telah melakukan pemeriksaan atas pekerjaan/barang <b>{{ b.nama_pekerjaan }}</b> yang dilaksanakan oleh <b>{{ k.penyedia.usaha || k.penyedia.nama }}</b> dengan rincian sebagai berikut:</p>
  <table class="tabel">
    <thead><tr><th style="width: 0.9cm">No</th><th>Uraian Pekerjaan / Barang</th><th style="width: 2.4cm">Volume</th><th style="width: 3.2cm">Jumlah (Rp)</th><th style="width: 2.8cm">Keterangan</th></tr></thead>
    <tbody>
      <tr v-for="(i, n) in item" :key="i.id || n"><td class="tengah">{{ n + 1 }}</td><td>{{ i.nama }}</td><td class="tengah">{{ i.volume }} {{ i.satuan }}</td><td class="kanan">{{ rupiah(i.jumlah, { tanpaRp: true }) }}</td><td class="tengah">Baik / Sesuai</td></tr>
    </tbody>
  </table>
  <p style="text-align: justify; margin-top: 0.2cm">Hasil pemeriksaan: {{ s.hasil }} Selanjutnya Pihak Penyedia menyerahkan hasil pekerjaan/barang tersebut kepada {{ k.sekolah.nama }} dan diterima dengan baik.</p>
  <p style="text-align: justify">Demikian berita acara ini dibuat untuk dipergunakan sebagaimana mestinya.</p>
  <TtdKolom :gambar="k.pakaiGambar" :kolom="[{ atas: 'Yang menyerahkan,', jabatan: k.penyedia.jabatan, nama: k.penyedia.nama }, { tanggal: `${k.sekolah.kota}, ${tanggalPanjang(tgl)}`, atas: 'Tim/Petugas Pemeriksa,', ...pemeriksa[0] }]" />
  <TtdKolom v-if="pemeriksa.length > 1" :gambar="k.pakaiGambar" :kolom="pemeriksa.slice(1).map((p) => ({ atas: '', ...p }))" />
  <TtdKolom :gambar="k.pakaiGambar" :kolom="[{ atas: 'Mengetahui,', ...k.ks(tgl) }]" />
</template>
