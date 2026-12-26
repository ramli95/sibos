<script setup>
// Kalkulator Pajak publik — dibuka tanpa login lewat tautan yang dibagikan Bendahara.
// Tidak memuat data sekolah; hanya tarif (publik/aturan_pajak bila Bendahara pernah mengubah Aturan Tarif, selain itu tarif bawaan).
import { ref, onMounted } from 'vue'
import { muatAturanPublik } from '@/services/kas'
import { salinTeks } from '@/utils/salin'
import { URL_KALKULATOR } from '@/services/kas'
import Ikon from '@/components/Ikon.vue'
import LogoSibos from '@/components/LogoSibos.vue'
import KalkulatorPajak from '@/components/pajak/KalkulatorPajak.vue'

const aturan = ref(null)
onMounted(async () => { aturan.value = await muatAturanPublik() })
</script>

<template>
  <div class="min-h-dvh">
    <header class="relative overflow-hidden bg-navy px-4 pb-14 pt-5 text-white">
      <div class="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgb(26_98_232/0.6),transparent_65%)]" aria-hidden="true" />
      <div class="absolute inset-x-0 bottom-0 flex h-1" aria-hidden="true"><span class="flex-1 bg-kuning" /><span class="flex-1 bg-tosca" /><span class="flex-1 bg-biru" /></div>
      <div class="relative mx-auto flex max-w-5xl items-center gap-3">
        <LogoSibos :ukuran="40" transparan />
        <div class="min-w-0 flex-1">
          <p class="text-[11px] font-bold tracking-[0.25em] text-amber-300">SIBOS</p>
          <h1 class="text-lg font-extrabold leading-tight sm:text-2xl">Kalkulator Pajak Dana BOSP</h1>
        </div>
        <button type="button" class="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white/10 transition hover:bg-white/20" title="Salin tautan" aria-label="Salin tautan kalkulator" @click="salinTeks(URL_KALKULATOR(), 'Tautan kalkulator disalin.')"><Ikon nama="Link2" :ukuran="19" /></button>
      </div>
    </header>
    <main class="relative mx-auto -mt-9 max-w-5xl space-y-4 px-3 pb-10 sm:px-4">
      <div class="kartu p-2.5 sm:p-3.5"><KalkulatorPajak :aturan="aturan" /></div>
      <p class="flex items-start gap-2 px-1 text-xs text-slate-500"><Ikon nama="Scale" :ukuran="14" class="mt-px shrink-0" /> Hasilnya perkiraan untuk bendahara Dana BOSP, bukan nasihat pajak. Bila ragu, konfirmasikan ke KPP setempat.</p>
    </main>
  </div>
</template>
