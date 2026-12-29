<script setup>
// Berkas asli (PDF bank, scan ARKAS/SIMAKDA) di dalam popup pratinjau: setiap halamannya digambar sebagai lembar kertas.
import { ref, onMounted, onBeforeUnmount } from 'vue'
import { muatPdfjs } from '@/utils/bacaPdf'
import Ikon from '@/components/Ikon.vue'

const props = defineProps({ judul: { type: String, required: true }, ambil: { type: Function, required: true } })
const emit = defineEmits(['lembar'])
const gambar = ref([])
const galat = ref('')
let hidup = true
onMounted(async () => {
  try {
    const blob = await props.ambil()
    if (/^image\//.test(blob.type)) { gambar.value = [URL.createObjectURL(blob)]; emit('lembar', 1); return }
    const lib = await muatPdfjs(), dok = await lib.getDocument({ data: new Uint8Array(await blob.arrayBuffer()), isEvalSupported: false }).promise
    emit('lembar', dok.numPages)
    for (let p = 1; hidup && p <= dok.numPages; p++) {
      const hal = await dok.getPage(p), dasar = hal.getViewport({ scale: 1 }), v = hal.getViewport({ scale: 1500 / Math.max(dasar.width, dasar.height) }), k = document.createElement('canvas')
      k.width = v.width; k.height = v.height
      await hal.render({ canvasContext: k.getContext('2d'), viewport: v }).promise
      gambar.value.push(k.toDataURL('image/jpeg', 0.85))
    }
    dok.destroy?.()
  } catch (e) { galat.value = e.message }
})
onBeforeUnmount(() => { hidup = false; gambar.value.forEach((g) => g.startsWith('blob:') && URL.revokeObjectURL(g)) })
</script>

<template>
  <img v-for="(g, i) in gambar" :key="i" :src="g" :alt="`${judul} halaman ${i + 1}`" class="bg-white shadow-2xl" style="width: 215mm" />
  <p v-if="galat || !gambar.length" class="flex items-center gap-2 rounded-2xl bg-white px-5 py-4 text-sm text-slate-600 shadow-xl" style="width: 215mm"><Ikon :nama="galat ? 'TriangleAlert' : 'RefreshCw'" :ukuran="17" :class="galat ? 'text-amber-600' : 'animate-spin'" /> {{ galat ? `${judul} tidak bisa ditampilkan: ${galat}` : `Mengambil ${judul}…` }}</p>
</template>
