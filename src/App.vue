<script setup>
import { useTema } from '@/stores/tema'
import PesanSingkat from '@/components/PesanSingkat.vue'
import DialogKonfirmasi from '@/components/DialogKonfirmasi.vue'
import PembaruanAplikasi from '@/components/PembaruanAplikasi.vue'
import StatusLuring from '@/components/StatusLuring.vue'

useTema()
</script>

<template>
  <RouterView />
  <PesanSingkat />
  <DialogKonfirmasi />
  <PembaruanAplikasi />
  <StatusLuring />
</template>
