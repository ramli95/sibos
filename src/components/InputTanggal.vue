<script setup>
// Isian tanggal dengan kalender sendiri. Beda dengan <input type="date"> bawaan browser: bila masih kosong, kalender
// terbuka di bulan `acuan` (tanggal lain pada transaksi yang sama), bukan bulan sekarang. v-model berformat 'YYYY-MM-DD'.
import { ref, computed, watch, nextTick, onBeforeUnmount } from 'vue'
import { bacaTanggal, teksTanggal, kotakBulan, geserHari } from '@/utils/tanggalInput'
import { NAMA_BULAN, keIso, tanggalPanjang } from '@/utils/format'
import Ikon from '@/components/Ikon.vue'

defineOptions({ inheritAttrs: false })
const props = defineProps({
  modelValue: { type: String, default: '' }, id: { type: String, default: undefined }, label: { type: String, default: '' }, kelas: { type: String, default: '' },
  acuan: { type: String, default: '' }, min: { type: String, default: '' }, // min hanya meredupkan tanggal yang lebih awal
  cepat: { type: Array, default: () => [] }, // [{ iso, label }] tanggal yang bisa dipakai langsung
  disabled: Boolean,
})
const emit = defineEmits(['update:modelValue', 'change'])
const hariIni = keIso()
const teks = ref('')
const salah = ref(false)
watch(() => props.modelValue, (v) => { teks.value = teksTanggal(v); salah.value = false }, { immediate: true })
const pusat = computed(() => props.modelValue || props.acuan || hariIni)

function pakai(v) { teks.value = teksTanggal(v); salah.value = false; if (v !== (props.modelValue || '')) { emit('update:modelValue', v); emit('change', v) } }
/** Garis miring ditambahkan sendiri saat mengetik angka */
function ketik(e) {
  let v = e.target.value.replace(/[^\d/.-]/g, '').replace(/[.-]/g, '/')
  if (e.inputType !== 'deleteContentBackward' && /^\d{2}$|^\d{1,2}\/\d{2}$/.test(v)) v += '/'
  teks.value = v.slice(0, 10); e.target.value = teks.value; salah.value = false
}
function selesai() {
  if (teks.value === teksTanggal(props.modelValue)) return
  const v = bacaTanggal(teks.value.replace(/\/$/, ''), Number(pusat.value.slice(0, 4)))
  if (v == null) { salah.value = true; return }
  pakai(v)
}

/* ---------- Kalender ---------- */
const buka = ref(false)
const kotak = ref(null)
const panel = ref(null)
const letak = ref({})
const tahun = ref(0)
const bulan = ref(0)
const fokus = ref('')
const hari = computed(() => kotakBulan(tahun.value, bulan.value))
const daftarTahun = computed(() => { const t = new Date().getFullYear(); return [...new Set([t - 3, t - 2, t - 1, t, t + 1, tahun.value])].sort((a, b) => a - b) })
const tanda = computed(() => new Map(props.cepat.map((x) => [x.iso, x.label])))
function keBulan(v) { tahun.value = Number(v.slice(0, 4)); bulan.value = Number(v.slice(5, 7)) - 1 }
function geser(n) { const d = new Date(tahun.value, bulan.value + n, 1); tahun.value = d.getFullYear(); bulan.value = d.getMonth() }
function posisi() {
  const r = kotak.value?.getBoundingClientRect(); if (!r) return
  const L = Math.min(304, window.innerWidth - 16), T = panel.value?.offsetHeight || 370
  const bawah = r.bottom + 6 + T <= window.innerHeight || r.top - 6 - T < 0
  letak.value = { width: `${L}px`, left: `${Math.max(8, Math.min(r.left, window.innerWidth - L - 8))}px`, top: `${bawah ? Math.min(r.bottom + 6, Math.max(8, window.innerHeight - T - 8)) : r.top - 6 - T}px` }
}
const luar = (e) => { if (!panel.value?.contains(e.target) && !kotak.value?.contains(e.target)) tutup() }
async function alih() {
  if (props.disabled) return
  if (buka.value) return tutup()
  keBulan(pusat.value); fokus.value = pusat.value; buka.value = true
  posisi(); await nextTick(); posisi()
  panel.value?.querySelector(`[data-iso="${fokus.value}"]`)?.focus({ preventScroll: true })
  document.addEventListener('pointerdown', luar, true); window.addEventListener('resize', posisi); window.addEventListener('scroll', posisi, true)
}
function tutup() { buka.value = false; document.removeEventListener('pointerdown', luar, true); window.removeEventListener('resize', posisi); window.removeEventListener('scroll', posisi, true) }
onBeforeUnmount(tutup)
function pilih(v) { pakai(v); tutup(); kotak.value?.querySelector('button[data-kalender]')?.focus({ preventScroll: true }) }
const LANGKAH = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }
async function papanKetik(e) {
  if (e.key === 'Escape') { e.stopPropagation(); tutup(); return }
  if (!LANGKAH[e.key] || !e.target.dataset?.iso) return
  e.preventDefault(); fokus.value = geserHari(e.target.dataset.iso, LANGKAH[e.key]); keBulan(fokus.value)
  await nextTick(); panel.value?.querySelector(`[data-iso="${fokus.value}"]`)?.focus()
}
</script>

<template>
  <div ref="kotak" class="relative">
    <input :id="id" type="text" inputmode="numeric" autocomplete="off" placeholder="hh/bb/tttt" :value="teks" :disabled="disabled" :aria-label="label || undefined" :aria-invalid="salah || undefined" v-bind="$attrs"
           :class="['masukan angka pr-10', kelas, salah && 'border-rose-400 focus:border-rose-500']" @input="ketik" @blur="selesai" @keydown.enter.prevent="selesai" />
    <button type="button" data-kalender :disabled="disabled" class="absolute inset-y-0 right-0 grid w-10 place-items-center rounded-r-xl text-slate-500 hover:text-biru disabled:opacity-50 dark:text-slate-400" :aria-label="`Buka kalender${label ? ` ${label.toLowerCase()}` : ''}`" :aria-expanded="buka" @click="alih"><Ikon nama="CalendarDays" :ukuran="17" /></button>
    <Teleport to="body">
      <div v-if="buka" ref="panel" role="dialog" aria-label="Kalender" class="fixed z-[90] rounded-2xl border border-slate-200 bg-white p-3 text-sm shadow-xl dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100" :style="letak" @keydown="papanKetik">
        <div class="mb-2 flex items-center gap-1">
          <button type="button" class="grid h-9 w-8 shrink-0 place-items-center rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800" aria-label="Bulan sebelumnya" @click="geser(-1)"><Ikon nama="ChevronLeft" :ukuran="18" /></button>
          <select v-model.number="bulan" class="min-w-0 flex-1 rounded-lg bg-slate-100 px-1.5 py-1.5 font-semibold outline-none focus:ring-2 focus:ring-biru/30 dark:bg-slate-800" aria-label="Bulan"><option v-for="(n, i) in NAMA_BULAN" :key="n" :value="i">{{ n }}</option></select>
          <select v-model.number="tahun" class="w-[4.75rem] rounded-lg bg-slate-100 px-1.5 py-1.5 font-semibold outline-none focus:ring-2 focus:ring-biru/30 dark:bg-slate-800" aria-label="Tahun"><option v-for="t in daftarTahun" :key="t" :value="t">{{ t }}</option></select>
          <button type="button" class="grid h-9 w-8 shrink-0 place-items-center rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800" aria-label="Bulan berikutnya" @click="geser(1)"><Ikon nama="ChevronRight" :ukuran="18" /></button>
        </div>
        <div class="grid grid-cols-7 text-center text-[11px] font-semibold text-slate-500"><span v-for="h in ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min']" :key="h" :class="['py-1', h === 'Min' && 'text-rose-500']">{{ h }}</span></div>
        <div class="grid grid-cols-7 gap-y-0.5">
          <button v-for="(d, i) in hari" :key="d.iso" type="button" :data-iso="d.iso" :title="tanda.get(d.iso)" :aria-label="tanggalPanjang(d.iso) + (tanda.has(d.iso) ? `, ${tanda.get(d.iso)}` : '')" :aria-pressed="d.iso === modelValue" @click="pilih(d.iso)"
                  :class="['angka relative mx-auto grid h-9 w-9 place-items-center rounded-lg transition',
                           d.iso === modelValue ? 'bg-biru font-bold text-white' : tanda.has(d.iso) ? 'bg-biru/10 font-bold text-biru hover:bg-biru/20 dark:bg-blue-400/15 dark:text-blue-300' : 'hover:bg-slate-100 dark:hover:bg-slate-800',
                           d.iso !== modelValue && !tanda.has(d.iso) && (d.luar || (min && d.iso < min) ? 'text-slate-300 dark:text-slate-600' : i % 7 === 6 ? 'text-rose-600 dark:text-rose-400' : ''),
                           d.iso === hariIni && d.iso !== modelValue && 'ring-1 ring-inset ring-slate-300 dark:ring-slate-600']">{{ d.tgl }}</button>
        </div>
        <div class="mt-2 flex flex-wrap gap-1.5 border-t border-slate-100 pt-2 dark:border-slate-800">
          <button v-for="x in cepat" :key="x.label" type="button" class="flex items-center gap-1 rounded-lg bg-biru/10 px-2 py-1 text-xs font-semibold text-biru hover:bg-biru/20 dark:bg-blue-400/15 dark:text-blue-300" @click="pilih(x.iso)"><Ikon nama="Copy" :ukuran="12" /> {{ x.label }} {{ teksTanggal(x.iso).slice(0, 5) }}</button>
          <button type="button" class="rounded-lg bg-slate-100 px-2 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300" @click="pilih(hariIni)">Hari ini</button>
          <button v-if="modelValue" type="button" class="ml-auto rounded-lg px-2 py-1 text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40" @click="pilih('')">Kosongkan</button>
        </div>
      </div>
    </Teleport>
  </div>
</template>
