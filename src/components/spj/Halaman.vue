<script setup>
// Satu lembar dalam paket cetak. mendatar = kertas F4 landscape.
// no/dari (Gelombang 3 no. 36): nomor urut halaman paket SPJ, dari sampul sampai lampiran terakhir
defineProps({ mendatar: Boolean, judul: String, no: Number, dari: Number })
</script>

<template>
  <section :class="['halaman', mendatar && 'mendatar']" :data-arah="mendatar ? 'landscape' : 'portrait'" :data-judul="judul">
    <div class="isi-halaman spj" style="position: relative">
      <div v-if="no" class="no-halaman">{{ no }}/{{ dari }}</div>
      <slot />
    </div>
  </section>
</template>

<style>
.spj .no-halaman { position: absolute; right: 0; top: 0; font-size: 9pt; line-height: 1; padding: 1px 4px; border: 0.5pt solid #555; border-radius: 2px; color: #333; z-index: 2; }
</style>
