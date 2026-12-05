<script setup>
// Satu lembar dalam paket cetak. mendatar = kertas F4 landscape.
// no/dari (Gelombang 3 no. 36): nomor urut halaman paket SPJ, dari sampul sampai lampiran terakhir
// tinggiMaks (cm): dokumen yang wajib satu lembar (sampul, kwitansi) diperkecil otomatis bila isinya lebih panjang
import { ref, onMounted, onUpdated } from 'vue'
const props = defineProps({ mendatar: Boolean, judul: String, no: Number, dari: Number, tinggiMaks: { type: Number, default: 0 } })
const isi = ref(null)
const skala = ref(1)
const tinggi = ref(0) // tinggi tata letak isi (px) pada skala saat ini
const PX_CM = 96 / 2.54
// Diperkecil dengan transform: scale (bukan CSS zoom). CSS zoom membuat posisi kata & ukuran huruf tidak cocok
// saat "Unduh PDF" (html2canvas) → kata-kata menempel tanpa spasi. Lebar isi diperlebar 1/skala agar
// tata letaknya sama seperti zoom. Nilai hanya diubah bila berbeda (tanpa render berulang tanpa henti).
let menunggu = false
let putaran = 0
function muatkan() {
  if (!props.tinggiMaks || !isi.value || menunggu) return
  menunggu = true
  requestAnimationFrame(() => {
    menunggu = false
    if (!isi.value) return
    const h = isi.value.offsetHeight
    if (Math.abs(h - tinggi.value) >= 1) tinggi.value = h
    const maks = props.tinggiMaks * PX_CM
    const baru = h * skala.value > maks || skala.value < 1 ? Math.min(1, Math.max(0.6, Math.floor((maks / h) * 100) / 100)) : 1
    if (Math.abs(baru - skala.value) >= 0.01 && putaran < 8) { putaran++; skala.value = baru } else putaran = 0
  })
}
onMounted(muatkan)
onUpdated(muatkan)
</script>

<template>
  <section :class="['halaman', mendatar && 'mendatar']" :data-arah="mendatar ? 'landscape' : 'portrait'" :data-judul="judul">
    <div class="isi-halaman spj" style="position: relative">
      <div v-if="no" class="no-halaman">{{ no }}/{{ dari }}</div>
      <div v-if="tinggiMaks" class="satu-lembar" :style="skala < 1 && tinggi ? { height: `${Math.ceil(tinggi * skala)}px`, overflow: 'hidden' } : null">
        <div ref="isi" :style="skala < 1 ? { transform: `scale(${skala})`, transformOrigin: '0 0', width: `${100 / skala}%` } : null"><slot /></div>
      </div>
      <slot v-else />
    </div>
  </section>
</template>

<style>
.spj .no-halaman { position: absolute; right: 0; top: 0; font-size: 9pt; line-height: 1; padding: 1px 4px; border: 0.5pt solid #555; border-radius: 2px; color: #333; z-index: 2; }
/* Cetak: sampul & kwitansi besar dijaga tetap satu lembar */
@media print { .spj .satu-lembar { break-inside: avoid; page-break-inside: avoid; } }
</style>
