<script setup>
// Satu lembar dalam paket cetak. mendatar = kertas F4 landscape.
// no/dari (Gelombang 3 no. 36): nomor urut halaman paket SPJ, dari sampul sampai lampiran terakhir
// tinggiMaks (cm): dokumen yang wajib satu lembar (sampul, kwitansi) diperkecil otomatis bila isinya lebih panjang
import { ref, onMounted, onUpdated, nextTick } from 'vue'
const props = defineProps({ mendatar: Boolean, judul: String, no: Number, dari: Number, tinggiMaks: { type: Number, default: 0 } })
const isi = ref(null)
const skala = ref(1)
const PX_CM = 96 / 2.54
async function muatkan() {
  if (!props.tinggiMaks || !isi.value) return
  skala.value = 1
  await nextTick()
  const tinggi = isi.value.scrollHeight
  const maks = props.tinggiMaks * PX_CM
  skala.value = tinggi > maks ? Math.max(0.6, Math.floor((maks / tinggi) * 100) / 100) : 1
}
onMounted(() => requestAnimationFrame(muatkan))
onUpdated(() => requestAnimationFrame(muatkan))
</script>

<template>
  <section :class="['halaman', mendatar && 'mendatar']" :data-arah="mendatar ? 'landscape' : 'portrait'" :data-judul="judul">
    <div class="isi-halaman spj" style="position: relative">
      <div v-if="no" class="no-halaman">{{ no }}/{{ dari }}</div>
      <div v-if="tinggiMaks" ref="isi" :style="skala < 1 ? { zoom: skala } : null"><slot /></div>
      <slot v-else />
    </div>
  </section>
</template>

<style>
.spj .no-halaman { position: absolute; right: 0; top: 0; font-size: 9pt; line-height: 1; padding: 1px 4px; border: 0.5pt solid #555; border-radius: 2px; color: #333; z-index: 2; }
</style>
