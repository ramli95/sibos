<script setup>
// Isian Berita Acara Rapat (dipakai Form Belanja & Form Honor). v-model = objek { nomor, waktu, agenda, pimpinan, notulis, hasil }
import { reactive, watch } from 'vue'
import Ikon from '@/components/Ikon.vue'
const props = defineProps({ modelValue: { type: Object, default: null } })
const emit = defineEmits(['update:modelValue'])
const f = reactive({ nomor: '', waktu: '', agenda: '', pimpinan: '', notulis: '', hasil: '', ...(props.modelValue || {}) })
watch(f, () => emit('update:modelValue', { ...f }), { deep: true, immediate: true })
</script>

<template>
  <div class="space-y-3 rounded-xl border border-teal-200 bg-teal-50/40 p-3 dark:border-teal-900 dark:bg-teal-950/10">
    <p class="flex items-center gap-2 text-sm font-semibold"><Ikon nama="FileCheck2" :ukuran="16" class="text-[#22A08D]" /> Berita Acara Rapat</p>
    <div class="grid gap-3 sm:grid-cols-3">
      <div><label class="label text-xs" for="ba-no">Nomor (opsional)</label><input id="ba-no" v-model="f.nomor" class="masukan kode" /></div>
      <div><label class="label text-xs" for="ba-w">Waktu</label><input id="ba-w" v-model="f.waktu" class="masukan" placeholder="09.00 – 12.00 WITA" /></div>
      <div><label class="label text-xs" for="ba-p">Pimpinan rapat</label><input id="ba-p" v-model="f.pimpinan" class="masukan" placeholder="Kosong = Kepala Sekolah" /></div>
    </div>
    <div><label class="label text-xs" for="ba-ag">Agenda</label><textarea id="ba-ag" v-model="f.agenda" rows="2" class="masukan" /></div>
    <div><label class="label text-xs" for="ba-h">Hasil rapat / kesepakatan</label><textarea id="ba-h" v-model="f.hasil" rows="4" class="masukan" placeholder="Kosong = memakai isi notulen" /></div>
    <div class="sm:w-1/2"><label class="label text-xs" for="ba-n">Notulis</label><input id="ba-n" v-model="f.notulis" class="masukan" /></div>
  </div>
</template>
