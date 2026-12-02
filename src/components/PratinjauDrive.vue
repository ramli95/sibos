<script setup>
// Pratinjau berkas Google Drive dalam pop-up (PDF/JPG yang diunggah lewat SIBOS): Cetak, Unduh, Buka di Drive.
// Berkas tampil di tengah seperti lembar kertas, latar belakang tetap tembus pandang (bayangan halaman di belakang terlihat).
// Cetak: isi berkas diambil lewat penghubung Apps Script (v12) lalu dicetak langsung dari SIBOS.
// berkas: { id_berkas_drive, tautan, nama }
import { ref, computed, onMounted, onBeforeUnmount } from 'vue'
import { tautanPratinjau as pratinjauDari, tautanUnduh as unduhDari, cetakBerkasDrive, bersihkanCetak } from '@/utils/berkasDrive'
import { useNotifikasi } from '@/stores/notifikasi'
import Ikon from './Ikon.vue'

// daftar (opsional): [{ berkas, judul }] → tombol Sebelumnya/Berikutnya untuk menggeser antarberkas (mis. SK Honor semua penerima)
const props = defineProps({ berkas: { type: Object, required: true }, judul: String, daftar: { type: Array, default: () => [] } })
const posisi = ref(Math.max(0, props.daftar.findIndex((x) => x.berkas === props.berkas || x.berkas?.tautan === props.berkas?.tautan)))
const kini = computed(() => (props.daftar.length ? props.daftar[posisi.value] : { berkas: props.berkas, judul: props.judul }))
const geser = (arah) => { posisi.value = Math.min(props.daftar.length - 1, Math.max(0, posisi.value + arah)) }
const emit = defineEmits(['tutup'])
const notif = useNotifikasi()
const tautanPratinjau = computed(() => pratinjauDari(kini.value.berkas))
const tautanUnduh = computed(() => unduhDari(kini.value.berkas))
const esc = (e) => { if (e.key === 'Escape') emit('tutup'); else if (props.daftar.length > 1 && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) geser(e.key === 'ArrowRight' ? 1 : -1) }
onMounted(() => { addEventListener('keydown', esc); document.body.style.overflow = 'hidden' })
onBeforeUnmount(() => { removeEventListener('keydown', esc); document.body.style.overflow = ''; bersihkanCetak() })

const mencetak = ref(false)
async function cetak() {
  mencetak.value = true
  try { const pesan = await cetakBerkasDrive(kini.value.berkas); if (pesan) notif.kabari(pesan, 'peringatan') } finally { mencetak.value = false }
}
</script>

<template>
  <Teleport to="body">
    <div class="fixed inset-0 z-[80] flex flex-col bg-slate-900/55 backdrop-blur-[1.5px]" role="dialog" aria-modal="true" :aria-label="`Pratinjau ${kini.judul || kini.berkas.nama || 'berkas'}`" @click.self="emit('tutup')">
      <header class="flex flex-wrap items-center gap-2 bg-[#2B2B2B] px-3 py-2.5 text-white shadow-lg sm:px-5">
        <span class="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white/10"><Ikon nama="FileText" :ukuran="18" /></span>
        <div class="min-w-0 flex-1">
          <h2 class="truncate text-sm font-bold sm:text-base">Pratinjau: {{ kini.judul || 'Berkas' }}</h2>
          <p class="truncate text-xs text-white/70">{{ kini.berkas.nama || 'Google Drive' }}</p>
        </div>
        <div v-if="daftar.length > 1" class="flex items-center gap-1 rounded-xl bg-white/10 p-1">
          <button class="tb-ikon h-8 w-8" :disabled="posisi <= 0" title="Sebelumnya (←)" aria-label="Berkas sebelumnya" @click="geser(-1)"><Ikon nama="ChevronLeft" :ukuran="17" /></button>
          <span class="angka px-1 text-xs">{{ posisi + 1 }}/{{ daftar.length }}</span>
          <button class="tb-ikon h-8 w-8" :disabled="posisi >= daftar.length - 1" title="Berikutnya (→)" aria-label="Berkas berikutnya" @click="geser(1)"><Ikon nama="ChevronRight" :ukuran="17" /></button>
        </div>
        <a :href="tautanUnduh" target="_blank" rel="noopener" class="tb-ikon" title="Unduh" aria-label="Unduh"><Ikon nama="FileDown" :ukuran="18" /></a>
        <a :href="kini.berkas.tautan" target="_blank" rel="noopener" class="tb-ikon" title="Buka di Drive" aria-label="Buka di Drive"><Ikon nama="ExternalLink" :ukuran="18" /></a>
        <button class="tb-ikon bg-biru ring-biru shadow-lg shadow-biru/30 hover:bg-blue-700" :disabled="mencetak" :title="mencetak ? 'Menyiapkan…' : 'Cetak'" aria-label="Cetak" @click="cetak">
          <Ikon :nama="mencetak ? 'RefreshCw' : 'Printer'" :ukuran="18" :class="mencetak && 'animate-spin'" />
        </button>
        <button class="grid h-10 w-10 place-items-center rounded-xl text-white/80 hover:bg-white/10" aria-label="Tutup" @click="emit('tutup')"><Ikon nama="X" :ukuran="22" /></button>
      </header>
      <div class="flex flex-1 justify-center overflow-hidden p-2 sm:p-6" @click.self="emit('tutup')">
        <iframe :key="tautanPratinjau" :src="tautanPratinjau" class="h-full w-full max-w-[860px] rounded-md bg-white shadow-2xl shadow-black/50" allow="autoplay" :title="kini.berkas.nama || 'Berkas'" />
      </div>
    </div>
  </Teleport>
</template>
