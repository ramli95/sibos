<script setup>
// Papan Informasi → Publikasi Kas Iuran (pindahan dari menu Kas Lain & Iuran).
import { onMounted } from 'vue'
import { pakaiKasLain } from '@/views/kaslain/pakaiKasLain'
import Ikon from '@/components/Ikon.vue'
import TabPublikKas from '@/views/kaslain/TabPublikKas.vue'
const kl = pakaiKasLain()
onMounted(() => kl.muat())
</script>

<template>
  <div v-if="kl.memuat.value" class="kartu p-8 text-center text-sm text-slate-500"><Ikon nama="RefreshCw" class="inline animate-spin" /> Memuat kas…</div>
  <TabPublikKas v-else />
</template>
