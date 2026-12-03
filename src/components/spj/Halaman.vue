<script setup>
// Satu lembar dalam paket cetak. mendatar = kertas F4 landscape.
// no/dari (Gelombang 3 no. 36): nomor urut halaman paket SPJ, dari sampul sampai lampiran terakhir
// tinggiMaks (cm): dokumen yang wajib satu lembar (sampul, kwitansi) diperkecil otomatis bila isinya lebih panjang
import { ref, onMounted, onUpdated } from 'vue'
const props = defineProps({ mendatar: Boolean, judul: String, no: Number, dari: Number, tinggiMaks: { type: Number, default: 0 } })
const isi = ref(null)
const skala = ref(1)
const PX_CM = 96 / 2.54
// Diukur tanpa mengembalikan zoom ke 1 (yang dulu memicu render ulang berulang tanpa henti → layar macet).
// Zoom hanya diubah bila berbeda, sehingga tidak ada render berulang.
let menunggu = false
function muatkan() {
  if (!props.tinggiMaks || !isi.value || menunggu) return
  menunggu = true
  requestAnimationFrame(() => {
    menunggu = false
    if (!isi.value) return
    const asli = isi.value.scrollHeight // tinggi asli (zoom CSS tidak mengubah scrollHeight elemen itu sendiri)
    const maks = props.tinggiMaks * PX_CM
    const baru = asli > maks ? Math.max(0.6, Math.floor((maks / asli) * 100) / 100) : 1
    if (Math.abs(baru - skala.value) >= 0.01) skala.value = baru
  })
}
onMounted(muatkan)
onUpdated(muatkan)
</script>

<template>
  <section :class="['halaman', mendatar && 'mendatar']" :data-arah="mendatar ? 'landscape' : 'portrait'" :data-judul="judul">
    <div class="isi-halaman spj" style="position: relative">
      <div v-if="no" class="no-halaman">{{ no }}/{{ dari }}</div>
      <div v-if="tinggiMaks" ref="isi" class="satu-lembar" :style="skala < 1 ? { zoom: skala } : null"><slot /></div>
      <slot v-else />
    </div>
  </section>
</template>

<style>
.spj .no-halaman { position: absolute; right: 0; top: 0; font-size: 9pt; line-height: 1; padding: 1px 4px; border: 0.5pt solid #555; border-radius: 2px; color: #333; z-index: 2; }
/* Cetak: sampul & kwitansi besar dijaga tetap satu lembar */
@media print { .spj .satu-lembar { break-inside: avoid; page-break-inside: avoid; } }
</style>
