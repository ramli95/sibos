<script setup>
// Kepala surat penyedia (untuk proforma & invoice yang diterbitkan toko)
defineProps({ k: { type: Object, required: true } })
</script>

<template>
  <!-- Logo rekanan (bila diunggah) di kiri; tanpa logo tetap memakai susunan SIBOS -->
  <div style="border-bottom: 2px solid #000; padding-bottom: 0.15cm; margin-bottom: 0.2cm; display: flex; align-items: center; gap: 0.35cm">
    <img v-if="k.penyedia.logo" :src="k.penyedia.logo" alt="" style="height: 1.7cm; max-width: 3.2cm; object-fit: contain; flex-shrink: 0" />
    <div style="flex: 1; min-width: 0">
      <div class="tebal" style="font-size: 1.35em; text-transform: uppercase">{{ k.penyedia.usaha }}</div>
      <div class="kecil">{{ k.penyedia.alamat }}</div>
      <div class="kecil"><template v-if="k.penyedia.telepon">Telp. {{ k.penyedia.telepon }}</template><template v-if="k.penyedia.npwp"> · NPWP {{ k.penyedia.npwp }}</template></div>
    </div>
  </div>
</template>
