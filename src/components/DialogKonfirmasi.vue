<script setup>
// Dialog persetujuan di tengah layar (lihat utils/konfirmasi.js)
import { watch, nextTick, ref } from 'vue'
import { dialog } from '@/utils/konfirmasi'
import Ikon from './Ikon.vue'

const tombolYa = ref(null)
const GAYA = {
  bahaya: { ikon: 'Trash2', chip: 'bg-rose-100 text-rose-600 dark:bg-rose-950/60 dark:text-rose-300', tombol: 'bg-rose-600 hover:bg-rose-700' },
  peringatan: { ikon: 'CircleAlert', chip: 'bg-amber-100 text-amber-600 dark:bg-amber-950/60 dark:text-amber-300', tombol: 'bg-biru hover:bg-[#1553CC]' },
  info: { ikon: 'Info', chip: 'bg-blue-100 text-biru dark:bg-blue-950/60 dark:text-blue-300', tombol: 'bg-biru hover:bg-[#1553CC]' },
}
watch(() => dialog.buka, async (b) => { if (b) { await nextTick(); tombolYa.value?.focus() } })
function tombol(e) {
  if (!dialog.buka) return
  if (e.key === 'Escape') { e.stopPropagation(); dialog.selesai?.(false) }
}
</script>

<template>
  <Teleport to="body">
    <Transition enter-from-class="opacity-0" leave-to-class="opacity-0" enter-active-class="transition duration-150" leave-active-class="transition duration-100">
      <div v-if="dialog.buka" class="fixed inset-0 z-[120] grid place-items-center bg-slate-900/40 p-4 backdrop-blur-[2px]" role="presentation" @click.self="dialog.selesai?.(false)" @keydown.capture="tombol">
        <div class="w-full max-w-sm rounded-3xl border border-slate-200/60 bg-white p-6 text-center shadow-2xl dark:border-slate-700/60 dark:bg-[#161D2B]" role="alertdialog" aria-modal="true" :aria-label="dialog.judul">
          <span :class="['mx-auto grid h-14 w-14 place-items-center rounded-2xl', GAYA[dialog.nada]?.chip]"><Ikon :nama="GAYA[dialog.nada]?.ikon" :ukuran="26" /></span>
          <h2 class="mt-4 text-lg font-bold">{{ dialog.judul }}</h2>
          <p class="mt-1.5 whitespace-pre-line text-sm text-slate-600 dark:text-slate-300">{{ dialog.pesan }}</p>
          <div class="mt-6 grid grid-cols-2 gap-2">
            <button type="button" class="tombol-garis justify-center" @click="dialog.selesai?.(false)">{{ dialog.tidak }}</button>
            <button ref="tombolYa" type="button" :class="['tombol justify-center text-white shadow-tombol', GAYA[dialog.nada]?.tombol]" @click="dialog.selesai?.(true)">{{ dialog.ya }}</button>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>
