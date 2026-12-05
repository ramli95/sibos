<script setup>
// Ceklis "Dokumen Pendukung" berkelompok + pilihan panduan kelompok transaksi (Panduan Urutan Dokumen SPJ BOS).
// Dipakai Belanja Baru/Ubah Belanja dan Honor & Transpor. Dokumen dengan isian membuka popup atur.
import { ref } from 'vue'
import Ikon from '@/components/Ikon.vue'
import { DOKUMEN, ARSIP } from '@/config/belanja'
import { PANDUAN_SPJ, KUNCI_PENDUKUNG, isiAwalPendukung } from '@/utils/dokPendukung'

const props = defineProps({
  f: { type: Object, required: true },
  grup: { type: Array, required: true }, // [{ judul, ikon, butir: [{ kunci, ket }] }]
  adaAtur: { type: Set, required: true },
  ringkas: { type: Function, required: true },
  awalan: { type: String, default: 'dok' },
  profil: { type: Object, default: () => ({}) },
})
const emit = defineEmits(['centang', 'atur'])
const panduan = ref('')
const saranArsip = ref([])
// Centang otomatis dokumen sesuai kelompok transaksi (tidak menghapus centang yang sudah ada)
function terapkan() {
  const p = PANDUAN_SPJ.find((x) => x.kunci === panduan.value)
  if (!p) return
  const ada = new Set(props.grup.flatMap((g) => g.butir.map((b) => b.kunci)))
  if (!props.f.pendukung) props.f.pendukung = {}
  p.dokumen.filter((k) => ada.has(k)).forEach((k) => {
    props.f.dokumen[k] = true
    // Dokumen pendukung langsung diisi nilai awal agar ikut tercetak; detail tetap bisa diatur lewat ikon atur
    if (KUNCI_PENDUKUNG.includes(k) && !props.f.pendukung[k]) props.f.pendukung[k] = isiAwalPendukung(k, props.f, { profil: props.profil || {} })
  })
  saranArsip.value = p.arsip.map((k) => ARSIP.find((a) => a.kunci === k)?.judul).filter(Boolean)
  props.f.panduan_spj = p.kunci
}
if (props.f.panduan_spj) panduan.value = props.f.panduan_spj
</script>

<template>
  <div class="space-y-3">
    <div class="rounded-xl border border-violet-200 bg-violet-50/60 p-3 dark:border-violet-900 dark:bg-violet-950/20">
      <label class="mb-1.5 flex items-center gap-1.5 text-sm font-semibold" :for="`${awalan}-panduan`"><Ikon nama="WandSparkles" :ukuran="15" class="text-violet-600" /> Centang otomatis sesuai Panduan Urutan Dokumen SPJ BOS</label>
      <div class="flex flex-wrap gap-2">
        <select :id="`${awalan}-panduan`" v-model="panduan" class="masukan min-w-0 flex-1 py-2"><option value="">Pilih kelompok transaksi…</option><option v-for="p in PANDUAN_SPJ" :key="p.kunci" :value="p.kunci">{{ p.judul }}</option></select>
        <button type="button" class="tombol-garis" :disabled="!panduan" @click="terapkan"><Ikon nama="ListChecks" :ukuran="16" class="text-violet-600" /> Terapkan</button>
      </div>
      <p v-if="saranArsip.length" class="mt-2 text-xs text-violet-900 dark:text-violet-200"><b>Unggah juga di Arsip ke Drive:</b> {{ saranArsip.join(' · ') }}.</p>
    </div>
    <section v-for="g in grup.filter((x) => x.butir.length)" :key="g.judul" class="space-y-2">
      <p class="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-500"><Ikon :nama="g.ikon" :ukuran="14" /> {{ g.judul }}</p>
      <div class="grid gap-2 sm:grid-cols-2">
        <div v-for="d in g.butir" :key="d.kunci" :class="['flex items-start gap-3 rounded-xl border p-3 transition', f.dokumen[d.kunci] ? 'border-biru/50 bg-blue-50/50 dark:bg-blue-950/20' : 'border-slate-200 dark:border-slate-700']">
          <input :id="`${awalan}-${d.kunci}`" :checked="!!f.dokumen[d.kunci]" type="checkbox" class="mt-0.5 h-5 w-5 cursor-pointer accent-biru" @change="emit('centang', d.kunci, $event.target.checked)" />
          <label :for="`${awalan}-${d.kunci}`" class="min-w-0 flex-1 cursor-pointer"><b class="flex items-center gap-1.5 text-sm"><Ikon :nama="DOKUMEN[d.kunci].ikon" :ukuran="15" class="shrink-0 text-biru" /> {{ DOKUMEN[d.kunci].judul }}</b><span class="text-xs text-slate-500">{{ ringkas(d.kunci) || d.ket }}</span></label>
          <button v-if="f.dokumen[d.kunci] && adaAtur.has(d.kunci)" type="button" class="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-biru hover:bg-biru/10" :title="`Atur ${DOKUMEN[d.kunci].judul}`" :aria-label="`Atur ${DOKUMEN[d.kunci].judul}`" @click="emit('atur', d.kunci)"><Ikon nama="SlidersHorizontal" :ukuran="16" /></button>
        </div>
      </div>
    </section>
  </div>
</template>
