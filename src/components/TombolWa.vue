<script setup>
// Tombol kirim WhatsApp dengan warna khas WhatsApp (hijau #25D366)
import Ikon from './Ikon.vue'
const props = defineProps({ label: { type: String, default: 'WhatsApp' }, kecil: Boolean, ikonSaja: Boolean })
</script>

<template>
  <button type="button" :class="['inline-flex items-center justify-center gap-1.5 font-semibold text-white shadow-sm transition hover:brightness-95 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50',
    props.ikonSaja ? (props.kecil ? 'h-8 w-8 rounded-lg' : 'h-9 w-9 rounded-xl') : props.kecil ? 'rounded-lg px-2.5 py-1.5 text-xs' : 'rounded-xl px-4 py-2.5 text-sm']"
          style="background-color: #25d366" :aria-label="props.ikonSaja ? props.label : undefined" :title="props.ikonSaja ? props.label : undefined">
    <span class="relative grid place-items-center">
      <Ikon nama="MessageCircle" :ukuran="props.kecil ? 16 : 18" />
      <Ikon nama="Phone" :ukuran="props.kecil ? 7 : 8" class="absolute" style="fill: currentColor" />
    </span>
    <span v-if="!props.ikonSaja">{{ props.label }}</span>
  </button>
</template>
