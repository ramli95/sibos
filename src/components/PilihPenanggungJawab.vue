<script setup>
// Menunjuk penanda tangan dokumen: pejabat tetap (Bendahara, Pengurus Barang, …) atau pegawai mana pun di sekolah.
// Memilih pegawai → nama, jabatan, pangkat & NIP terisi otomatis (masih bisa diubah).
// modelValue: { peran, nama, jabatan, nip, pangkat } — peran '' = bawaan dokumen
import { computed } from 'vue'
import { namaOrang } from '@/utils/dokumenSpj'
import Ikon from './Ikon.vue'
import PilihOrang from './PilihOrang.vue'

const props = defineProps({
  modelValue: { type: Object, default: null },
  pegawai: { type: Array, default: () => [] },
  label: { type: String, default: 'Penanggung jawab' },
  // [[nilai, label]]; 'tanpa' = tidak ada penanggung jawab
  pilihan: { type: Array, default: () => [['tanpa', 'Tanpa penanggung jawab'], ['bendahara_bosp', 'Bendahara BOSP'], ['pengurus_barang', 'Pengurus Barang']] },
  // peran yang dipakai dokumen bila belum pernah dipilih (data lama)
  bawaan: { type: String, default: 'bendahara_bosp' },
  id: { type: String, default: 'pj' },
})
const emit = defineEmits(['update:modelValue'])
const x = computed(() => props.modelValue || { peran: '' })
const aktif = computed(() => x.value.peran || props.bawaan)
const ubah = (o) => emit('update:modelValue', { ...x.value, ...o })
const pangkatDari = (p) => {
  const pk = p.pangkat || ''
  return p.golongan && !pk.includes(p.golongan) ? [pk, p.golongan].filter(Boolean).join(', ') : pk
}
function pilihPegawai(p) { ubah({ nama: namaOrang(p), jabatan: p.jabatan || '', nip: p.nip || '', pangkat: pangkatDari(p) }) }
</script>

<template>
  <div class="space-y-2 rounded-xl border border-violet-200 bg-violet-50/50 p-3 dark:border-violet-900 dark:bg-violet-950/20">
    <label class="flex items-center gap-1.5 text-sm font-semibold" :for="`${id}-peran`"><Ikon nama="UserCheck" :ukuran="15" class="text-violet-600" /> {{ label }}</label>
    <div class="flex flex-wrap gap-1.5">
      <label v-for="p in [...pilihan, ['pegawai', 'Pegawai lain']]" :key="p[0]" :class="['flex cursor-pointer items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold', aktif === p[0] ? 'border-violet-600 bg-violet-600 text-white' : 'border-slate-300 bg-white dark:border-slate-600 dark:bg-slate-900']">
        <input :id="p[0] === pilihan[0]?.[0] ? `${id}-peran` : undefined" type="radio" class="sr-only" :checked="aktif === p[0]" @change="ubah({ peran: p[0] })" />
        <Ikon :nama="p[0] === 'pegawai' ? 'UserSearch' : 'BadgeCheck'" :ukuran="13" /> {{ p[1] }}</label>
    </div>
    <div v-if="aktif === 'pegawai'" class="grid gap-2 sm:grid-cols-2">
      <PilihOrang :id="`${id}-nama`" :model-value="x.nama || ''" :pegawai="pegawai" placeholder="Cari nama pegawai" class="sm:col-span-2" @update:model-value="ubah({ nama: $event })" @pilih="pilihPegawai" />
      <input :value="x.jabatan" class="masukan py-2" placeholder="Jabatan" aria-label="Jabatan penanggung jawab" @input="ubah({ jabatan: $event.target.value })" />
      <input :value="x.pangkat" class="masukan py-2" placeholder="Pangkat/golongan" aria-label="Pangkat penanggung jawab" @input="ubah({ pangkat: $event.target.value })" />
      <input :value="x.nip" class="masukan kode py-2 sm:col-span-2" placeholder="NIP (kosongkan bila bukan ASN)" aria-label="NIP penanggung jawab" @input="ubah({ nip: $event.target.value })" />
    </div>
  </div>
</template>
