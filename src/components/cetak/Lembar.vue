<script setup>
// Satu dokumen di atas kertas F4: isi lebih dari satu lembar ditampilkan bertumpuk dengan garis batas (hanya di layar).
// Dipakai JendelaCetak (pop-up) dan Pusat Cetak (menyatu di halaman). Memberi akses `isi` (elemen dokumen untuk PDF).
import { ref, computed, onMounted, onBeforeUnmount, watch, nextTick } from 'vue'
import { tandaiPindahHalaman } from '@/services/cetak'

const props = defineProps({ cetak: { type: Object, required: true }, arah: { type: String, default: 'portrait' } })
const emit = defineEmits(['lembar'])
const m = computed(() => props.cetak[props.arah])
const lembarEl = ref(null)
const isi = ref(null)
const batas = ref([])
const jumlahLembar = ref(1)
let pengamat = null
let terukur = false
function ukur() {
  const el = lembarEl.value, isiEl = isi.value
  if (!el || !isiEl) return
  const cs = getComputedStyle(el)
  const pt = parseFloat(cs.paddingTop) || 0, pb = parseFloat(cs.paddingBottom) || 0
  const area = ((props.arah === 'landscape' ? 215 : 330) * 96) / 25.4 - pt - pb
  if (area <= 0) return
  // Pindah halaman paksa (.halaman-baru / break-before: page) ikut disimulasikan di pratinjau: dorong ke awal lembar berikutnya
  const skala = el.getBoundingClientRect().width / (el.offsetWidth || 1) || 1
  tandaiPindahHalaman(isiEl).forEach((h) => {
    const lama = parseFloat(h.style.getPropertyValue('--sela-pratinjau')) || 0
    const atas = (h.getBoundingClientRect().top - isiEl.getBoundingClientRect().top) / skala - lama
    const sisa = atas % area
    const sela = atas > 1 && sisa > 1 && area - sisa > 1 ? Math.round(area - sisa) : 0
    if (Math.abs(sela - lama) > 1) h.style.setProperty('--sela-pratinjau', `${sela}px`)
  })
  const n = Math.max(1, Math.ceil((isiEl.offsetHeight - 2) / area))
  const posisi = Array.from({ length: n - 1 }, (_, i) => Math.round(pt + (i + 1) * area))
  if (!terukur || n !== jumlahLembar.value || posisi.join() !== batas.value.join()) {
    terukur = true; jumlahLembar.value = n; batas.value = posisi; emit('lembar', n) }
}
onMounted(() => { nextTick(ukur); if (window.ResizeObserver) { pengamat = new ResizeObserver(() => ukur()); if (isi.value) pengamat.observe(isi.value) } })
onBeforeUnmount(() => pengamat?.disconnect())
watch(() => [props.arah, props.cetak], () => nextTick(ukur))
const gaya = computed(() => ({
  position: 'relative',
  width: props.arah === 'landscape' ? '330mm' : '215mm',
  minHeight: `${jumlahLembar.value * (props.arah === 'landscape' ? 215 : 330)}mm`,
  padding: `${m.value.atas}cm ${m.value.kanan}cm ${m.value.bawah}cm ${m.value.kiri}cm`,
  fontSize: `${props.cetak.ukuran_huruf}pt`,
  lineHeight: props.cetak.spasi,
}))
defineExpose({ isi })
</script>

<template>
  <article ref="lembarEl" class="lembar bg-white text-black shadow-2xl" :style="gaya">
    <div v-for="(y, i) in batas" :key="i" class="batas-lembar" data-html2canvas-ignore aria-hidden="true" :style="{ top: `${y}px` }"><span>Lembar {{ i + 2 }}</span></div>
    <div ref="isi" class="isi-dokumen"><slot :cetak="props.cetak" :orientasi="props.arah" /></div>
  </article>
</template>

<style>
.jendela-cetak .lembar { font-family: 'Times New Roman', Times, serif; box-sizing: border-box; }
@media screen { .jendela-cetak .isi-dokumen .halaman-baru { margin-top: var(--sela-pratinjau, 0px); } }
@media print {
  body.sedang-cetak > *:not(.jendela-cetak) { display: none !important; }
  body.sedang-cetak { background: #fff !important; }
  .jendela-cetak { position: static !important; background: #fff !important; backdrop-filter: none !important; display: block !important; }
  .jendela-cetak .bilah { display: none !important; }
  .jendela-cetak .area { overflow: visible !important; padding: 0 !important; }
  .jendela-cetak .lembar { box-shadow: none !important; padding: 0 1.5pt 0 1pt !important; width: auto !important; min-height: 0 !important; margin: 0 !important; }
}
</style>
