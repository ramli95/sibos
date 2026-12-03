<script setup>
// Pratinjau kertas F4 yang menyesuaikan lebar layar (HP/tablet): lembar diperkecil utuh agar terlihat satu halaman penuh,
// bukan tampilan desktop yang harus digeser. Saat cetak/PDF, ukuran kembali asli.
// Juga merapikan nama penanda tangan agar selalu satu baris (pasNamaTtd) setiap kali isi berubah.
import { ref, computed, onMounted, onBeforeUnmount, nextTick } from 'vue'
import { pasNamaTtd } from '@/utils/pasNama'

// muatHalaman: satu lembar utuh terlihat setinggi layar (fit to page)
const props = defineProps({ asli: Boolean, muatHalaman: Boolean })
const luar = ref(null)
const dalam = ref(null)
const lebar = ref(0)
const tinggi = ref(0)
const tersedia = ref(0)
const tinggiTersedia = ref(0)
const tinggiLembar = ref(0)
const s = computed(() => {
  if (props.asli || !lebar.value || !tersedia.value) return 1
  const sLebar = Math.min(1, tersedia.value / lebar.value)
  return props.muatHalaman && tinggiLembar.value && tinggiTersedia.value ? Math.min(sLebar, tinggiTersedia.value / tinggiLembar.value) : sLebar
})

let ro = null
let mo = null
let jeda = null
function ukur() {
  if (!dalam.value) return
  lebar.value = dalam.value.offsetWidth
  tinggi.value = dalam.value.offsetHeight
  const area = luar.value?.parentElement
  if (area) {
    const g = getComputedStyle(area)
    tersedia.value = area.clientWidth - parseFloat(g.paddingLeft) - parseFloat(g.paddingRight)
    tinggiTersedia.value = area.clientHeight - parseFloat(g.paddingTop) - parseFloat(g.paddingBottom) - 8
  }
  // Tinggi satu lembar tegak (termasuk jarak antarlembar) untuk mode muat satu halaman
  const lembar = dalam.value.querySelector('.halaman:not(.mendatar)') || dalam.value.querySelector('.halaman')
  if (lembar) tinggiLembar.value = lembar.offsetHeight
}
function rapikan() { clearTimeout(jeda); jeda = setTimeout(() => { pasNamaTtd(dalam.value); ukur() }, 120) }

onMounted(async () => {
  await nextTick()
  ukur()
  rapikan()
  ro = new ResizeObserver(ukur)
  ro.observe(dalam.value)
  if (luar.value?.parentElement) ro.observe(luar.value.parentElement)
  mo = new MutationObserver(rapikan)
  mo.observe(dalam.value, { childList: true, subtree: true, characterData: true })
  document.fonts?.ready?.then(rapikan)
})
onBeforeUnmount(() => { ro?.disconnect(); mo?.disconnect(); clearTimeout(jeda) })

defineExpose({ rapikan: () => pasNamaTtd(dalam.value), skala: s })
</script>

<template>
  <div ref="luar" class="skala-luar" :style="lebar ? { width: `${lebar * s}px`, height: `${tinggi * s}px`, margin: '0 auto' } : {}">
    <div ref="dalam" class="skala-dalam" :style="{ width: 'max-content', transform: s < 1 ? `scale(${s})` : 'none', transformOrigin: 'top left' }">
      <slot />
    </div>
  </div>
</template>

<style>
@media print {
  .skala-luar { width: auto !important; height: auto !important; margin: 0 !important; }
  .skala-dalam { transform: none !important; width: auto !important; }
}
</style>
