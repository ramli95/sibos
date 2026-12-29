<script setup>
// Penanda di ujung daftar bertahap: saat mendekati layar, baris berikutnya digambar otomatis. Tombolnya untuk peramban lama/papan ketik.
import { ref, watch, onMounted, onBeforeUnmount } from 'vue'
import Ikon from './Ikon.vue'

const props = defineProps({ sisa: { type: Number, required: true } })
const emit = defineEmits(['lagi'])
const el = ref(null)
let mata = null
const amati = () => { if (!mata || !el.value) return; mata.disconnect(); mata.observe(el.value) }
onMounted(() => {
  if (typeof IntersectionObserver === 'undefined') return
  mata = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting) && props.sisa) emit('lagi') }, { rootMargin: '700px 0px' })
  amati()
})
// Diamati ulang tiap kali bertambah: bila ujungnya masih terlihat, langsung dilanjutkan
watch(() => props.sisa, amati, { flush: 'post' })
onBeforeUnmount(() => mata?.disconnect())
</script>

<template>
  <div v-show="props.sisa" ref="el" class="flex justify-center py-2">
    <button type="button" class="tombol-garis px-4 py-2 text-sm" @click="emit('lagi')"><Ikon nama="ChevronsDown" :ukuran="16" class="text-biru" /> Tampilkan {{ props.sisa }} lagi</button>
  </div>
</template>
