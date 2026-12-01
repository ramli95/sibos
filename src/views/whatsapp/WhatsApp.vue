<script setup>
// WhatsApp (Fase 7): pesan siap kirim lewat wa.me (gratis) — kelengkapan SPJ, konfirmasi transfer,
// pesan ke rekanan, pengingat KGB; template bisa diubah; riwayat pesan.
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { TAB_WA } from '@/config/menu'
import Ikon from '@/components/Ikon.vue'
import TabHalaman from '@/components/TabHalaman.vue'
import TabKirim from './TabKirim.vue'
import TabTemplate from './TabTemplate.vue'
import TabRiwayat from './TabRiwayat.vue'

const route = useRoute()
const router = useRouter()
const aktif = computed(() => (TAB_WA.some((t) => t.kunci === route.params.tab) ? route.params.tab : 'kirim'))
</script>

<template>
  <div class="space-y-5">
    <div class="kartu flex flex-wrap items-center gap-3 p-4 sm:p-5">
      <span class="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300"><Ikon nama="MessageCircle" :ukuran="24" /></span>
      <div class="min-w-0 flex-1">
        <p class="text-xs font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">Pesan siap kirim</p>
        <h1 class="text-lg font-extrabold sm:text-xl">WhatsApp</h1>
        <p class="text-xs text-slate-500">Gratis lewat wa.me — SIBOS menyiapkan pesan, Bapak menekan Kirim di WhatsApp.</p>
      </div>
    </div>
    <TabHalaman :daftar="TAB_WA" :aktif="aktif" label="Bagian WhatsApp" @pilih="(k) => router.replace(`/whatsapp/${k}`)" />
    <TabTemplate v-if="aktif === 'template'" />
    <TabRiwayat v-else-if="aktif === 'riwayat'" />
    <TabKirim v-else />
  </div>
</template>
