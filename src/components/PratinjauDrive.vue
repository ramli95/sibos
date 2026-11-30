<script setup>
// Pratinjau berkas Google Drive dalam pop-up (PDF/JPG yang diunggah lewat SIBOS), dengan tombol buka & unduh.
// berkas: { id_berkas_drive, tautan, nama }
import { computed, onMounted, onBeforeUnmount } from 'vue'
import Ikon from './Ikon.vue'

const props = defineProps({ berkas: { type: Object, required: true }, judul: String })
const emit = defineEmits(['tutup'])
const id = computed(() => props.berkas.id_berkas_drive || (String(props.berkas.tautan || '').match(/\/d\/([^/]+)/) || [])[1] || '')
const tautanPratinjau = computed(() => (id.value ? `https://drive.google.com/file/d/${id.value}/preview` : props.berkas.tautan))
const tautanUnduh = computed(() => (id.value ? `https://drive.google.com/uc?export=download&id=${id.value}` : props.berkas.tautan))
const esc = (e) => { if (e.key === 'Escape') emit('tutup') }
onMounted(() => { addEventListener('keydown', esc); document.body.style.overflow = 'hidden' })
onBeforeUnmount(() => { removeEventListener('keydown', esc); document.body.style.overflow = '' })
</script>

<template>
  <Teleport to="body">
    <div class="fixed inset-0 z-[80] flex flex-col bg-slate-900/55 backdrop-blur-[1.5px]" role="dialog" aria-modal="true" :aria-label="`Pratinjau ${props.judul || props.berkas.nama || 'berkas'}`">
      <header class="flex items-center gap-2 bg-[#2B2B2B] px-3 py-2.5 text-white sm:px-5">
        <span class="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white/10"><Ikon nama="FileText" :ukuran="18" /></span>
        <div class="min-w-0 flex-1">
          <h2 class="truncate text-sm font-bold sm:text-base">{{ props.judul || 'Pratinjau berkas' }}</h2>
          <p class="truncate text-xs text-white/70">{{ props.berkas.nama || 'Google Drive' }}</p>
        </div>
        <a :href="tautanUnduh" target="_blank" rel="noopener" class="tombol bg-white/10 px-3 text-white ring-1 ring-white/25 hover:bg-white/20"><Ikon nama="FileDown" :ukuran="17" /> <span class="hidden sm:inline">Unduh</span></a>
        <a :href="props.berkas.tautan" target="_blank" rel="noopener" class="tombol bg-white/10 px-3 text-white ring-1 ring-white/25 hover:bg-white/20"><Ikon nama="ExternalLink" :ukuran="17" /> <span class="hidden sm:inline">Buka di Drive</span></a>
        <button class="grid h-10 w-10 place-items-center rounded-xl text-white/80 hover:bg-white/10" aria-label="Tutup" @click="emit('tutup')"><Ikon nama="X" :ukuran="22" /></button>
      </header>
      <iframe :src="tautanPratinjau" class="w-full flex-1 bg-white" allow="autoplay" :title="props.berkas.nama || 'Berkas'" />
      <p class="bg-[#2B2B2B] px-4 py-1.5 text-center text-[11px] text-white/60">Bila berkas tidak tampil, pastikan Anda masuk ke akun Google yang punya akses ke folder Drive SIBOS, atau klik "Buka di Drive". Untuk mencetak, gunakan tombol cetak di dalam pratinjau.</p>
    </div>
  </Teleport>
</template>
