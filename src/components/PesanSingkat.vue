<script setup>
import { useNotifikasi } from '@/stores/notifikasi'
import Ikon from './Ikon.vue'

const notif = useNotifikasi()
const gaya = {
  sukses: { ikon: 'CircleCheck', kelas: 'border-l-emerald-500', ik: 'text-emerald-600 dark:text-emerald-300' },
  galat: { ikon: 'TriangleAlert', kelas: 'border-l-rose-500', ik: 'text-rose-600 dark:text-rose-300' },
  peringatan: { ikon: 'CircleAlert', kelas: 'border-l-amber-500', ik: 'text-amber-600 dark:text-amber-300' },
  info: { ikon: 'Info', kelas: 'border-l-biru', ik: 'text-biru dark:text-blue-300' },
}
</script>

<template>
  <div class="tanpa-cetak pointer-events-none fixed inset-x-0 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-[90] flex flex-col items-center gap-2 px-4 lg:bottom-4" aria-live="polite">
    <TransitionGroup enter-from-class="opacity-0 translate-y-2" leave-to-class="opacity-0" enter-active-class="transition" leave-active-class="transition">
      <div v-for="t in notif.toast" :key="t.id" :class="['pointer-events-auto flex w-full max-w-md items-start gap-2.5 rounded-xl border border-l-4 border-slate-200 bg-white px-4 py-3 text-sm font-medium text-slate-800 shadow-angkat dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100', gaya[t.jenis]?.kelas]">
        <Ikon :nama="gaya[t.jenis]?.ikon || 'Info'" :class="['mt-0.5 shrink-0', gaya[t.jenis]?.ik]" />
        <span class="min-w-0 flex-1">{{ t.pesan }}</span>
      </div>
    </TransitionGroup>
  </div>
</template>
