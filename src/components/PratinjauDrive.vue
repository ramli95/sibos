<script setup>
// Pratinjau berkas Google Drive dalam pop-up (PDF/JPG yang diunggah lewat SIBOS): Cetak, Unduh, Buka di Drive.
// Berkas tampil di tengah seperti lembar kertas, latar belakang tetap tembus pandang (bayangan halaman di belakang terlihat).
// Cetak: isi berkas diambil lewat penghubung Apps Script (v12) lalu dicetak langsung dari SIBOS.
// berkas: { id_berkas_drive, tautan, nama }
import { ref, computed, onMounted, onBeforeUnmount } from 'vue'
import { ambilBerkas } from '@/services/penghubung'
import { useNotifikasi } from '@/stores/notifikasi'
import Ikon from './Ikon.vue'

const props = defineProps({ berkas: { type: Object, required: true }, judul: String })
const emit = defineEmits(['tutup'])
const notif = useNotifikasi()
const id = computed(() => props.berkas.id_berkas_drive || (String(props.berkas.tautan || '').match(/\/d\/([^/]+)/) || [])[1] || '')
const tautanPratinjau = computed(() => (id.value ? `https://drive.google.com/file/d/${id.value}/preview` : props.berkas.tautan))
const tautanUnduh = computed(() => (id.value ? `https://drive.google.com/uc?export=download&id=${id.value}` : props.berkas.tautan))
const esc = (e) => { if (e.key === 'Escape') emit('tutup') }
onMounted(() => { addEventListener('keydown', esc); document.body.style.overflow = 'hidden' })
onBeforeUnmount(() => { removeEventListener('keydown', esc); document.body.style.overflow = ''; if (urlCetak) URL.revokeObjectURL(urlCetak); bingkai?.remove() })

const mencetak = ref(false)
let urlCetak = ''
let bingkai = null
async function cetak() {
  if (!id.value) { window.open(props.berkas.tautan, '_blank', 'noopener'); return }
  mencetak.value = true
  try {
    const blob = await ambilBerkas(id.value)
    if (urlCetak) URL.revokeObjectURL(urlCetak)
    urlCetak = URL.createObjectURL(blob)
    bingkai?.remove()
    bingkai = document.createElement('iframe')
    bingkai.style.cssText = 'position:fixed;right:0;bottom:0;width:1px;height:1px;border:0;opacity:0'
    if (blob.type.startsWith('image/')) {
      bingkai.srcdoc = `<html><head><style>@page{size:215mm 330mm;margin:1cm}html,body{margin:0}img{display:block;max-width:100%;max-height:100vh;margin:0 auto;object-fit:contain}</style></head><body><img src="${urlCetak}"></body></html>`
    } else bingkai.src = urlCetak
    bingkai.onload = () => setTimeout(() => { try { bingkai.contentWindow.focus(); bingkai.contentWindow.print() } catch { window.open(urlCetak, '_blank') } mencetak.value = false }, 400)
    document.body.appendChild(bingkai)
  } catch (e) {
    mencetak.value = false
    const lama = /versi lama|Aksi tidak dikenal/i.test(e.message)
    notif.kabari(lama ? 'Untuk cetak langsung, perbarui Penghubung Apps Script ke versi 12. Sementara itu berkas dibuka di Drive — tekan Ctrl+P untuk mencetak.' : `${e.message} — berkas dibuka di Drive, tekan Ctrl+P untuk mencetak.`, 'peringatan')
    window.open(props.berkas.tautan, '_blank', 'noopener')
  }
}
</script>

<template>
  <Teleport to="body">
    <div class="fixed inset-0 z-[80] flex flex-col bg-slate-900/55 backdrop-blur-[1.5px]" role="dialog" aria-modal="true" :aria-label="`Pratinjau ${props.judul || props.berkas.nama || 'berkas'}`" @click.self="emit('tutup')">
      <header class="flex flex-wrap items-center gap-2 bg-[#2B2B2B] px-3 py-2.5 text-white shadow-lg sm:px-5">
        <span class="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white/10"><Ikon nama="FileText" :ukuran="18" /></span>
        <div class="min-w-0 flex-1">
          <h2 class="truncate text-sm font-bold sm:text-base">Pratinjau: {{ props.judul || 'Berkas' }}</h2>
          <p class="truncate text-xs text-white/70">{{ props.berkas.nama || 'Google Drive' }}</p>
        </div>
        <a :href="tautanUnduh" target="_blank" rel="noopener" class="tombol bg-white/10 px-3 text-white ring-1 ring-white/25 hover:bg-white/20"><Ikon nama="FileDown" :ukuran="17" /> <span class="hidden sm:inline">Unduh</span></a>
        <a :href="props.berkas.tautan" target="_blank" rel="noopener" class="tombol bg-white/10 px-3 text-white ring-1 ring-white/25 hover:bg-white/20"><Ikon nama="ExternalLink" :ukuran="17" /> <span class="hidden md:inline">Buka di Drive</span></a>
        <button class="tombol rounded-2xl bg-biru px-4 py-2.5 text-white shadow-lg shadow-biru/30 hover:bg-blue-700" :disabled="mencetak" @click="cetak">
          <Ikon :nama="mencetak ? 'RefreshCw' : 'Printer'" :ukuran="18" :class="mencetak && 'animate-spin'" /> {{ mencetak ? 'Menyiapkan…' : 'Cetak' }}
        </button>
        <button class="grid h-10 w-10 place-items-center rounded-xl text-white/80 hover:bg-white/10" aria-label="Tutup" @click="emit('tutup')"><Ikon nama="X" :ukuran="22" /></button>
      </header>
      <div class="flex flex-1 justify-center overflow-hidden p-2 sm:p-6" @click.self="emit('tutup')">
        <iframe :src="tautanPratinjau" class="h-full w-full max-w-[860px] rounded-md bg-white shadow-2xl shadow-black/50" allow="autoplay" :title="props.berkas.nama || 'Berkas'" />
      </div>
    </div>
  </Teleport>
</template>
