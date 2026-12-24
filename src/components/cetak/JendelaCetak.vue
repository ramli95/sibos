<script setup>
// Jendela pratinjau cetak & unduh (gaya SIMKA): bilah gelap di atas, lembar F4 di tengah.
// Isi dokumen diberikan lewat slot; slot menerima { cetak } (pengaturan margin & huruf).
import { ref, computed, onMounted, onBeforeUnmount, watch } from 'vue'
import { muatCetak, pasangHalamanCetak, CETAK_AWAL, buatPdf, simpanPdfKeDrive, tandaiPindahHalaman } from '@/services/cetak'
import { useAuth } from '@/stores/auth'
import { NAMA_BULAN } from '@/utils/format'
import { useNotifikasi } from '@/stores/notifikasi'
import Ikon from '../Ikon.vue'
import SkalaPratinjau from './SkalaPratinjau.vue'
import { nextTick } from 'vue'

const props = defineProps({
  judul: { type: String, required: true },
  namaBerkas: String,
  orientasi: { type: String, default: '' }, // kosong = ikut pengaturan
  gantiOrientasi: { type: Boolean, default: true },
  excel: Boolean,
  // Fase 8: folder Drive untuk "Simpan ke Drive"; kosong = SIBOS/<tahun>/<bulan>/Laporan
  jalurDrive: { type: Array, default: null },
})
const emit = defineEmits(['tutup', 'excel', 'update:orientasi'])
const notif = useNotifikasi()
const auth = useAuth()

const cetak = ref(structuredClone(CETAK_AWAL))
const arah = ref(props.orientasi || 'portrait')
const isi = ref(null)
const sibuk = ref('')
const ukuranAsli = ref(false) // HP: lembar diperkecil agar muat layar; tombol 100% untuk ukuran asli
const skala = ref(null)
// PDF dibuat dari ukuran asli (tanpa perkecilan layar)
async function denganUkuranAsli(fn) { const lama = ukuranAsli.value; ukuranAsli.value = true; await nextTick(); skala.value?.rapikan(); try { return await fn() } finally { ukuranAsli.value = lama } }
let lepas = () => {}

onMounted(async () => {
  cetak.value = await muatCetak().catch(() => structuredClone(CETAK_AWAL))
  if (!props.orientasi) arah.value = cetak.value.orientasi_bawaan
  document.body.style.overflow = 'hidden'
  addEventListener('keydown', esc)
})
onBeforeUnmount(() => { lepas(); document.body.style.overflow = ''; document.body.classList.remove('sedang-cetak'); removeEventListener('keydown', esc) })
watch(() => props.orientasi, (v) => { if (v) arah.value = v })
watch(arah, (v) => emit('update:orientasi', v))
const esc = (e) => { if (e.key === 'Escape') emit('tutup') }

const m = computed(() => cetak.value[arah.value])
// Pratinjau sesuai kertas: isi lebih dari satu lembar → beberapa lembar bertumpuk + garis batas (hanya di layar)
const lembarEl = ref(null)
const batas = ref([])
const jumlahLembar = ref(1)
let pengamatLembar = null
function ukurLembar() {
  const el = lembarEl.value, isiEl = isi.value
  if (!el || !isiEl) return
  const cs = getComputedStyle(el)
  const pt = parseFloat(cs.paddingTop) || 0, pb = parseFloat(cs.paddingBottom) || 0
  const area = ((arah.value === 'landscape' ? 215 : 330) * 96) / 25.4 - pt - pb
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
  if (n !== jumlahLembar.value || posisi.join() !== batas.value.join()) { jumlahLembar.value = n; batas.value = posisi }
}
onMounted(() => { nextTick(ukurLembar); if (window.ResizeObserver) { pengamatLembar = new ResizeObserver(() => ukurLembar()); if (isi.value) pengamatLembar.observe(isi.value) } })
onBeforeUnmount(() => pengamatLembar?.disconnect())
watch(() => arah.value, () => nextTick(ukurLembar))
const gayaLembar = computed(() => ({
  position: 'relative',
  width: arah.value === 'landscape' ? '330mm' : '215mm',
  minHeight: `${jumlahLembar.value * (arah.value === 'landscape' ? 215 : 330)}mm`,
  padding: `${m.value.atas}cm ${m.value.kanan}cm ${m.value.bawah}cm ${m.value.kiri}cm`,
  fontSize: `${cetak.value.ukuran_huruf}pt`,
  lineHeight: cetak.value.spasi,
}))

function cetakSekarang() {
  skala.value?.rapikan()
  lepas = pasangHalamanCetak(cetak.value, arah.value)
  document.body.classList.add('sedang-cetak')
  const selesai = () => { document.body.classList.remove('sedang-cetak'); removeEventListener('afterprint', selesai) }
  addEventListener('afterprint', selesai)
  window.print()
}

async function simpanDrive() {
  sibuk.value = 'drive'
  try {
    const kini = new Date()
    const jalur = props.jalurDrive || [String(kini.getFullYear()), `${String(kini.getMonth() + 1).padStart(2, '0')} ${NAMA_BULAN[kini.getMonth()]}`, 'Laporan']
    const blob = await denganUkuranAsli(() => buatPdf(isi.value, { orientasi: arah.value, margin: m.value, namaBerkas: props.namaBerkas || props.judul, kembalikan: true }))
    const h = await simpanPdfKeDrive(blob, props.namaBerkas || props.judul, jalur)
    notif.kabari(`Tersimpan di Drive: ${jalur.join(' / ')} / ${h.nama}`)
  } catch (e) { notif.kabari('Gagal menyimpan ke Drive: ' + e.message, 'galat') } finally { sibuk.value = '' }
}

async function unduhPdf() {
  sibuk.value = 'pdf'
  try {
    await denganUkuranAsli(() => buatPdf(isi.value, { orientasi: arah.value, margin: m.value, namaBerkas: props.namaBerkas || props.judul }))
  } catch (e) { notif.kabari('PDF gagal dibuat: ' + e.message, 'galat') } finally { sibuk.value = '' }
}
</script>

<template>
  <Teleport to="body">
    <div class="jendela-cetak fixed inset-0 z-[75] flex flex-col bg-slate-900/55 backdrop-blur-[1.5px]" role="dialog" aria-modal="true" :aria-label="`Pratinjau ${props.judul}`">
      <!-- Bilah atas -->
      <header class="bilah flex flex-wrap items-center gap-3 bg-[#2B2B2B] px-4 py-3 text-white shadow-lg sm:px-6">
        <div class="min-w-0 flex-1">
          <h2 class="truncate text-base font-bold sm:text-lg">{{ props.judul }}</h2>
        </div>
        <slot name="alat" />
        <button class="tb-ikon lg:hidden" :title="ukuranAsli ? 'Muat selebar layar' : 'Ukuran asli 100%'" :aria-label="ukuranAsli ? 'Muat selebar layar' : 'Ukuran asli 100%'" @click="ukuranAsli = !ukuranAsli">
          <Ikon :nama="ukuranAsli ? 'Minimize2' : 'Maximize2'" :ukuran="17" />
        </button>
        <div v-if="props.gantiOrientasi" class="flex h-10 items-center gap-1 rounded-xl bg-white/10 p-1 ring-1 ring-white/25" role="group" aria-label="Arah kertas">
          <button v-for="[v, l] in [['portrait', 'Tegak'], ['landscape', 'Mendatar']]" :key="v" @click="arah = v" :title="l" :aria-label="l" :aria-pressed="arah === v"
                  :class="['grid h-8 w-8 place-items-center rounded-lg', arah === v ? 'bg-white text-arang' : 'text-white/75 hover:text-white']">
            <span :class="['rounded-[3px] border-2 border-current', v === 'portrait' ? 'h-4 w-3' : 'h-3 w-4']" />
          </button>
        </div>
        <button v-if="props.excel" class="tb-ikon bg-emerald-600 ring-emerald-500 hover:bg-emerald-700" title="Unduh Excel" aria-label="Unduh Excel" @click="emit('excel')"><Ikon nama="FileSpreadsheet" :ukuran="18" /></button>
        <button v-if="auth.bisa('belanja')" class="tb-ikon" :disabled="!!sibuk" title="Simpan PDF ke Google Drive sekolah" aria-label="Simpan PDF ke Google Drive sekolah" @click="simpanDrive">
          <Ikon :nama="sibuk === 'drive' ? 'RefreshCw' : 'CloudUpload'" :ukuran="18" :class="sibuk === 'drive' && 'animate-spin'" />
        </button>
        <button class="tb-ikon" :disabled="!!sibuk" title="Unduh PDF" aria-label="Unduh PDF" @click="unduhPdf">
          <Ikon :nama="sibuk === 'pdf' ? 'RefreshCw' : 'FileDown'" :ukuran="18" :class="sibuk === 'pdf' && 'animate-spin'" />
        </button>
        <button class="tb-ikon bg-biru ring-biru shadow-lg shadow-biru/30 hover:bg-blue-700" title="Cetak" aria-label="Cetak" @click="cetakSekarang"><Ikon nama="Printer" :ukuran="18" /></button>
        <button class="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-white/80 hover:bg-white/10 hover:text-white" title="Tutup" aria-label="Tutup" @click="emit('tutup')"><Ikon nama="X" :ukuran="22" /></button>
      </header>

      <!-- Lembar -->
      <div class="area gulir-halus flex-1 overflow-auto p-3 sm:p-8">
        <SkalaPratinjau ref="skala" :asli="ukuranAsli">
          <article ref="lembarEl" class="lembar bg-white text-black shadow-2xl" :style="gayaLembar">
            <div v-for="(y, i) in batas" :key="i" class="batas-lembar" data-html2canvas-ignore aria-hidden="true" :style="{ top: `${y}px` }"><span>Lembar {{ i + 2 }}</span></div>
            <div ref="isi" class="isi-dokumen"><slot :cetak="cetak" :orientasi="arah" /></div>
          </article>
        </SkalaPratinjau>
      </div>
    </div>
  </Teleport>
</template>

<style>
.jendela-cetak .lembar { font-family: 'Times New Roman', Times, serif; box-sizing: border-box; }
@media screen { .jendela-cetak .isi-dokumen .halaman-baru { margin-top: var(--sela-pratinjau, 0px); } }
/* Semua tombol di bilah atas sama tinggi (40 px), sudut & huruf seragam — termasuk tombol pilihan dari slot #alat */
.jendela-cetak .tb-bilah { display: inline-flex; height: 2.5rem; align-items: center; gap: 0.375rem; border-radius: 0.75rem; padding: 0 0.875rem; font-size: 0.875rem; font-weight: 600; white-space: nowrap; transition: background-color .15s; }
.jendela-cetak .tb-bilah:disabled { opacity: .6; }
@media print {
  body.sedang-cetak > *:not(.jendela-cetak) { display: none !important; }
  body.sedang-cetak { background: #fff !important; }
  .jendela-cetak { position: static !important; background: #fff !important; backdrop-filter: none !important; display: block !important; }
  .jendela-cetak .bilah { display: none !important; }
  .jendela-cetak .area { overflow: visible !important; padding: 0 !important; }
  .jendela-cetak .lembar { box-shadow: none !important; padding: 0 1.5pt 0 1pt !important; width: auto !important; min-height: 0 !important; margin: 0 !important; }
}
</style>
