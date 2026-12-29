<script setup>
// Proforma Invoice & Invoice — diterbitkan atas nama penyedia
import { computed, ref, onMounted, onBeforeUnmount } from 'vue'
import { tanggalPanjang } from '@/utils/format'
import KepalaPenyedia from './KepalaPenyedia.vue'
import TabelItem from './TabelItem.vue'
import TtdKolom from './TtdKolom.vue'
import { adaPpnCetak } from '@/utils/pajak'
const props = defineProps({ b: Object, k: Object, jenis: { type: String, default: 'invoice' } })
const proforma = computed(() => props.jenis === 'proforma')
const tgl = computed(() => (proforma.value ? props.b.tgl_proforma || props.b.tgl_terima : props.b.tgl_invoice || props.b.tgl_lunas))
const nomor = computed(() => props.b.nomor?.[props.jenis] || '……………')
const r = computed(() => props.b.rekanan || {})
// Cap LUNAS di setiap lembar invoice: tinggi isi dibagi tinggi area isi satu lembar F4 → satu cap per lembar
const akar = ref(null)
const lembar = ref(1)
const tinggiLembar = ref(0)
let pengamat = null
function ukur() {
  const el = akar.value
  if (!el) return
  const kertas = el.closest('.halaman, .lembar')
  const isi = el.closest('.isi-halaman') || el.parentElement
  const cs = kertas ? getComputedStyle(kertas) : null
  const H = (330 * 96) / 25.4 - (cs ? (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0) : (5 * 96) / 2.54)
  tinggiLembar.value = H
  lembar.value = Math.max(1, Math.ceil((isi.scrollHeight - 2) / H))
}
onMounted(() => { ukur(); const isi = akar.value?.closest('.isi-halaman') || akar.value?.parentElement; if (isi && window.ResizeObserver) { pengamat = new ResizeObserver(ukur); pengamat.observe(isi) } })
onBeforeUnmount(() => pengamat?.disconnect())
</script>

<template>
  <!-- Gelombang 3 (no. 35): cap LUNAS merah lembut di tengah invoice yang sudah dibayar -->
  <span ref="akar" style="display: block; height: 0" />
  <template v-if="!proforma && b.tgl_lunas">
    <div v-for="i in lembar" :key="i" class="cap-lunas" aria-hidden="true" :style="{ top: tinggiLembar ? `${(i - 1) * tinggiLembar + tinggiLembar * 0.42}px` : '42%' }">LUNAS</div>
  </template>
  <KepalaPenyedia :k="k" />
  <div class="judul polos" style="font-size: 1.4em">{{ proforma ? 'Proforma Invoice' : 'Invoice' }}</div>
  <table style="width: 100%; border-collapse: collapse; margin: 0.25cm 0">
    <tr>
      <td style="vertical-align: top; width: 55%">
        Kepada Yth.<br /><b>Kepala {{ k.sekolah.nama }}</b><br />{{ k.sekolah.alamat }}
      </td>
      <td style="vertical-align: top">
        <table class="isian" style="margin-left: auto">
          <tr><td class="lb">Nomor</td><td class="tt">:</td><td class="tebal">{{ nomor }}</td></tr>
          <tr><td class="lb">Tanggal</td><td class="tt">:</td><td>{{ tanggalPanjang(tgl) }}</td></tr>
          <tr v-if="b.nomor?.surat_pesanan"><td class="lb">No. Pesanan</td><td class="tt">:</td><td>{{ b.nomor.surat_pesanan }}</td></tr>
        </table>
      </td>
    </tr>
  </table>
  <p v-if="b.nama_pekerjaan" style="margin-bottom: 0.1cm">Perihal: <b>{{ b.nama_pekerjaan }}</b></p>
  <TabelItem :item="b.item" :diskon="b.diskon" :pkp="adaPpnCetak(b)" :transaksi="b" :spesifikasi="false" :ongkir="b.ongkir?.ada && b.ongkir.nilai ? { nilai: Math.round(Number(b.ongkir.nilai) || 0), sekolah: b.ongkir.ditanggung === 'sekolah' } : null" />
  <p class="paragraf" v-if="r.bank">Pembayaran mohon ditransfer ke rekening <b>{{ r.bank }} {{ r.no_rekening }}</b> a.n. {{ r.atas_nama_rekening || r.pemilik || r.nama_usaha }}.</p>
  <p class="paragraf" v-if="proforma">Proforma invoice ini merupakan tagihan sementara; invoice final diterbitkan setelah serah terima barang/jasa.</p>
  <p class="paragraf" v-else>Invoice ini sah sebagai tagihan atas pekerjaan yang telah diserahterimakan sesuai Berita Acara Serah Terima{{ b.nomor?.bast ? ` Nomor ${b.nomor.bast}` : '' }}.</p>
  <TtdKolom :kolom="[{}, { tanggal: `${k.sekolah.kota}, ${tanggalPanjang(tgl)}`, atas: 'Hormat kami,', jabatan: k.penyedia.jabatan, nama: k.penyedia.nama }]" />
</template>

<style scoped>
.cap-lunas {
  position: absolute; left: 50%; top: 42%; transform: translate(-50%, -50%) rotate(-24deg);
  font: bold 7.5em/1 Arial, Helvetica, sans-serif; letter-spacing: 0.12em; color: rgb(220 38 38 / 0.1);
  border: 0.12em solid rgb(220 38 38 / 0.1); border-radius: 0.12em; padding: 0.04em 0.22em; pointer-events: none; z-index: 1;
  -webkit-print-color-adjust: exact; print-color-adjust: exact;
}
</style>
