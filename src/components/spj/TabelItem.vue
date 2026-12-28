<script setup>
import { bersihSpesifikasi, itemKotor, diskonItem, labelDiskon } from '@/utils/belanja'
// Tabel rincian barang/jasa + jumlah + terbilang (surat pesanan, proforma, invoice)
import { computed } from 'vue'
import { rupiah, terbilang } from '@/utils/format'
import { ppnCetak } from '@/utils/pajak'
// ongkir: { nilai, sekolah } — biaya pengiriman; ditanggung sekolah menambah total, ditanggung toko hanya dicantumkan
const props = defineProps({ item: { type: Array, required: true }, pkp: Boolean, transaksi: { type: Object, default: null }, spesifikasi: { type: Boolean, default: true }, judulUraian: { type: String, default: 'Uraian Barang/Jasa' }, ongkir: { type: Object, default: null }, diskon: { type: Object, default: null } })
// Baris item memakai harga sebelum diskon; diskon rekanan tampil sebagai baris tersendiri
const baris = computed(() => itemKotor(props.item))
const kotor = computed(() => baris.value.reduce((s, i) => s + i.jumlah, 0))
const potongan = computed(() => diskonItem(props.item))
const subtotal = computed(() => kotor.value - potongan.value)
const ppn = computed(() => (props.pkp ? ppnCetak(props.transaksi, subtotal.value) : 0))
const total = computed(() => subtotal.value + (props.ongkir?.sekolah ? props.ongkir.nilai : 0))
const r = (n) => rupiah(n, { tanpaRp: true })
</script>

<template>
  <table class="tabel">
    <thead>
      <tr><th style="width: 0.8cm">No</th><th>{{ judulUraian }}</th><th v-if="spesifikasi" style="width: 4.2cm">Spesifikasi</th><th style="width: 1.4cm">Jumlah</th><th style="width: 1.6cm">Satuan</th><th style="width: 2.5cm">Harga Satuan (Rp)</th><th style="width: 2.7cm">Total (Rp)</th></tr>
    </thead>
    <tbody>
      <tr v-for="(it, i) in baris" :key="it.id || i">
        <td class="tengah">{{ i + 1 }}</td><td>{{ it.nama }}</td><td v-if="spesifikasi">{{ bersihSpesifikasi(it.spesifikasi) || '-' }}</td>
        <td class="tengah">{{ it.volume }}</td><td class="tengah">{{ it.satuan }}</td><td class="kanan">{{ r(it.harga) }}</td><td class="kanan">{{ r(it.jumlah) }}</td>
      </tr>
      <template v-if="potongan">
        <tr><td :colspan="spesifikasi ? 6 : 5" class="kanan">Jumlah</td><td class="kanan">{{ r(kotor) }}</td></tr>
        <tr><td :colspan="spesifikasi ? 6 : 5" class="kanan">{{ labelDiskon(diskon) }}</td><td class="kanan">({{ r(potongan) }})</td></tr>
      </template>
      <tr v-if="pkp"><td :colspan="spesifikasi ? 6 : 5" class="kanan">Dasar Pengenaan Pajak</td><td class="kanan">{{ r(subtotal - ppn) }}</td></tr>
      <tr v-if="pkp"><td :colspan="spesifikasi ? 6 : 5" class="kanan">PPN (termasuk dalam harga)</td><td class="kanan">{{ r(ppn) }}</td></tr>
      <template v-if="ongkir?.nilai">
        <tr><td :colspan="spesifikasi ? 6 : 5" class="kanan">Subtotal{{ potongan ? ' setelah diskon' : '' }}</td><td class="kanan">{{ r(subtotal) }}</td></tr>
        <tr><td :colspan="spesifikasi ? 6 : 5" class="kanan">Biaya pengiriman{{ ongkir.sekolah ? '' : ' (ditanggung toko)' }}</td><td class="kanan">{{ ongkir.sekolah ? r(ongkir.nilai) : `(${r(ongkir.nilai)})` }}</td></tr>
      </template>
      <tr class="tebal"><td :colspan="spesifikasi ? 6 : 5" class="kanan">TOTAL</td><td class="kanan">{{ r(total) }}</td></tr>
    </tbody>
  </table>
  <p class="miring">Terbilang: <b>{{ terbilang(total) }}</b></p>
</template>
