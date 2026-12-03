<script setup>
// Kwitansi kecil (bukti pembayaran ke penyedia) — dipakai bila toko tidak menyiapkan kuitansi sendiri
import { computed } from 'vue'
import { rupiah, terbilang, tanggalPanjang } from '@/utils/format'
import TtdKolom from './TtdKolom.vue'
import { biayaKirim } from '@/utils/belanja'
// bayar (Gelombang 3 no. 34): { ke, jenis, judul, tanggal, nilai } bila dibayar dua kali (panjar + pelunasan)
const props = defineProps({ b: { type: Object, required: true }, k: { type: Object, required: true }, bayar: { type: Object, default: null } })
const nilai = computed(() => (props.bayar ? props.bayar.nilai : (props.b.total || 0) + biayaKirim(props.b)))
const tgl = computed(() => (props.bayar?.jenis === 'panjar' ? props.bayar.tanggal : props.b.tgl_kwitansi || props.b.tgl_lunas))
const meterai = computed(() => nilai.value > 5_000_000)
const untuk = computed(() => {
  const dasar = (props.b.uraian_pembayaran || `Pembayaran ${props.b.nama_pekerjaan}`) + (props.k.perantara ? ` kepada ${props.k.perantara.rekanan} (dibayarkan melalui ${props.k.perantara.nama})` : '')
  if (!props.bayar) return dasar
  return `${props.bayar.jenis === 'panjar' ? 'Panjar (pembayaran I)' : 'Pelunasan (pembayaran II)'} ${dasar.replace(/^Pembayaran\s+/i, '')} — nilai kontrak Rp ${rupiah(props.b.total, { tanpaRp: true })}`
})
</script>

<template>
  <div class="kwitansi" style="padding: 0.35cm 0.5cm">
    <div class="judul polos" style="letter-spacing: 0.3em; margin: 0">KWITANSI</div>
    <div class="nomor">No. {{ b.nomor?.kwitansi_kecil || '……………' }}<template v-if="bayar">-{{ bayar.ke === 1 ? 'I' : 'II' }}</template></div>
    <table class="isian" style="width: 100%">
      <tr><td class="lb" style="width: 3.6cm">Sudah terima dari</td><td class="tt">:</td><td>Bendahara BOSP {{ k.sekolah.nama }}</td></tr>
      <tr><td class="lb">Uang sebanyak</td><td class="tt">:</td><td class="tebal miring">{{ terbilang(nilai) }}</td></tr>
      <tr><td class="lb">Untuk pembayaran</td><td class="tt">:</td><td>{{ untuk }}</td></tr>
    </table>
    <table style="width: 100%; border-collapse: collapse; margin-top: 0.2cm">
      <tr>
        <td style="vertical-align: bottom; width: 50%"><span class="kotak-ganda tebal" style="font-size: 1.15em; display: inline-block">Rp {{ rupiah(nilai, { tanpaRp: true }) }},-</span></td>
        <td>
          <TtdKolom :kolom="[{ tanggal: `${k.sekolah.kota}, ${tanggalPanjang(tgl)}`, atas: 'Yang menerima,', ...(k.perantara ? { jabatan: k.perantara.jabatan, nama: k.perantara.nama, nip: k.perantara.nip } : { jabatan: k.penyedia.usaha, nama: k.penyedia.nama }), meterai }]" />
        </td>
      </tr>
    </table>
  </div>
</template>
