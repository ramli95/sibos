<script setup>
// RAB Pekerjaan (estimasi dari rekanan/tukang) — rincian dari item transaksi, dibuat penyedia & disetujui Kepala Sekolah
import { computed } from 'vue'
import { rupiah, tanggalPanjang, terbilang } from '@/utils/format'
import { itemPesanan, itemKotor, diskonItem, labelDiskon } from '@/utils/belanja'
import KepalaPenyedia from './KepalaPenyedia.vue'
import TtdKolom from './TtdKolom.vue'
const props = defineProps({ b: Object, k: Object, profil: Object })
const s = computed(() => props.b.pendukung?.rab || {})
const item = computed(() => itemKotor(itemPesanan(props.b.item || [])))
const kotor = computed(() => item.value.reduce((t, i) => t + (Number(i.jumlah) || 0), 0))
const potongan = computed(() => diskonItem(props.b.item || []))
const total = computed(() => kotor.value - potongan.value)
const tgl = computed(() => s.value.tanggal || props.b.tgl_pesanan)
</script>

<template>
  <KepalaPenyedia v-if="k.penyedia.usaha" :k="k" />
  <div class="judul polos">Rencana Anggaran Biaya (RAB)</div>
  <table class="isian" style="margin: 0.2cm 0 0.1cm">
    <tr><td class="lb" style="width: 3cm">Pekerjaan</td><td class="tt">:</td><td>{{ b.nama_pekerjaan }}</td></tr>
    <tr><td class="lb">Lokasi</td><td class="tt">:</td><td>{{ s.lokasi || k.sekolah.nama }}</td></tr>
    <tr><td class="lb">Sumber dana</td><td class="tt">:</td><td>BOSP Tahun {{ String(tgl || '').slice(0, 4) }}</td></tr>
  </table>
  <table class="tabel">
    <thead><tr><th style="width: 0.9cm">No</th><th>Uraian Pekerjaan / Bahan</th><th style="width: 1.6cm">Vol</th><th style="width: 1.8cm">Satuan</th><th style="width: 3cm">Harga Satuan (Rp)</th><th style="width: 3.2cm">Jumlah (Rp)</th></tr></thead>
    <tbody>
      <tr v-for="(i, n) in item" :key="i.id || n"><td class="tengah">{{ n + 1 }}</td><td>{{ i.nama }}<div v-if="i.spesifikasi" class="kecil miring">{{ i.spesifikasi }}</div></td><td class="tengah">{{ i.volume }}</td><td class="tengah">{{ i.satuan }}</td><td class="kanan">{{ rupiah(i.harga, { tanpaRp: true }) }}</td><td class="kanan">{{ rupiah(i.jumlah, { tanpaRp: true }) }}</td></tr>
      <template v-if="potongan"><tr><td colspan="5" class="kanan">Jumlah</td><td class="kanan">{{ rupiah(kotor, { tanpaRp: true }) }}</td></tr>
        <tr><td colspan="5" class="kanan">{{ labelDiskon(b.diskon) }}</td><td class="kanan">({{ rupiah(potongan, { tanpaRp: true }) }})</td></tr></template>
      <tr class="tebal"><td colspan="5" class="tengah">JUMLAH{{ potongan ? ' SETELAH DISKON' : '' }}</td><td class="kanan">{{ rupiah(total, { tanpaRp: true }) }}</td></tr>
    </tbody>
  </table>
  <p class="miring">Terbilang: {{ terbilang(total) }}</p>
  <p v-if="s.catatan" style="margin-top: 0.15cm">Catatan: {{ s.catatan }}</p>
  <TtdKolom :gambar="k.pakaiGambar" :kolom="[{ atas: 'Disetujui,', ...k.ks(tgl) }, { tanggal: `${k.sekolah.kota}, ${tanggalPanjang(tgl)}`, atas: 'Dibuat oleh,', jabatan: k.penyedia.jabatan, nama: k.penyedia.nama }]" />
</template>
