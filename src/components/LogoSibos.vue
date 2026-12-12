<script setup>
// Logo Opsi A "Batang Tumbuh". `transparan` dipakai di atas latar navy (sidebar).
// `animasi`: batang tumbuh bergantian saat logo tampil & berdenyut lembut saat disorot
defineProps({ ukuran: { type: Number, default: 40 }, transparan: Boolean, animasi: Boolean })
</script>

<template>
  <svg :width="ukuran" :height="ukuran" viewBox="0 0 64 64" aria-label="Logo SIBOS" role="img" :class="animasi && 'logo-hidup'">
    <rect width="64" height="64" rx="15" :fill="transparan ? '#FFFFFF' : '#1E3A8A'" :fill-opacity="transparan ? 0.12 : 1" />
    <rect class="bt" x="11" y="37" width="8" height="15" rx="4" fill="#F5B21B" />
    <rect class="bt" x="22.5" y="30" width="8" height="22" rx="4" fill="#E8455A" />
    <rect class="bt" x="34" y="22" width="8" height="30" rx="4" fill="#2BB5A0" />
    <rect class="bt" x="45.5" y="13" width="8" height="39" rx="4" fill="#4F8BFF" />
    <circle class="titik" cx="15" cy="28" r="4" fill="#FFFFFF" />
  </svg>
</template>

<style scoped>
.logo-hidup .bt { transform-box: fill-box; transform-origin: 50% 100%; animation: tumbuh .9s cubic-bezier(.3, 1.5, .5, 1) both; }
.logo-hidup .bt:nth-of-type(3) { animation-delay: .1s } .logo-hidup .bt:nth-of-type(4) { animation-delay: .2s } .logo-hidup .bt:nth-of-type(5) { animation-delay: .3s }
.logo-hidup .titik { transform-box: fill-box; transform-origin: 50% 50%; animation: pantul .9s ease .45s both; }
.logo-hidup:hover .bt { animation: tumbuh .8s cubic-bezier(.3, 1.5, .5, 1) both; }
.logo-hidup:hover .bt:nth-of-type(3) { animation-delay: .08s } .logo-hidup:hover .bt:nth-of-type(4) { animation-delay: .16s } .logo-hidup:hover .bt:nth-of-type(5) { animation-delay: .24s }
@keyframes tumbuh { 0% { transform: scaleY(.15) } 60% { transform: scaleY(1.08) } 100% { transform: scaleY(1) } }
@keyframes pantul { 0% { transform: scale(0) } 50% { transform: translateY(-5px) scale(1.2) } 100% { transform: none } }
@media (prefers-reduced-motion: reduce) { .logo-hidup .bt, .logo-hidup .titik { animation: none !important } }
</style>
