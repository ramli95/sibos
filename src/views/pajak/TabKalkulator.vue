<script setup>
// Pajak → Kalkulator Pajak, beserta tautan publiknya (bisa dibuka siapa pun tanpa login).
import { useKas } from '@/stores/kas'
import { salinTeks } from '@/utils/salin'
import { URL_KALKULATOR } from '@/services/kas'
import Ikon from '@/components/Ikon.vue'
import KalkulatorPajak from '@/components/pajak/KalkulatorPajak.vue'

const kas = useKas()
const url = URL_KALKULATOR()
const pesan = `Kalkulator Pajak Dana BOSP — hitung PPN, PPh 21, 22, 23, dan 4(2) tanpa login:\n${url}`
const wa = `https://wa.me/?text=${encodeURIComponent(pesan)}`
</script>

<template>
  <div class="space-y-4">
    <section class="kartu flex flex-wrap items-center gap-3 p-3" data-tur="pajak-kalkulator-bagikan">
      <span class="grid h-10 w-10 shrink-0 place-items-center rounded-xl ikon-chip-tosca"><Ikon nama="Globe" :ukuran="19" /></span>
      <div class="min-w-0 flex-1"><p class="text-sm font-bold">Bagikan kalkulator ini</p><p class="kode truncate text-xs text-slate-500">{{ url }}</p></div>
      <div class="flex w-full flex-wrap gap-2 sm:w-auto">
        <button class="tombol-garis flex-1 sm:flex-none" @click="salinTeks(url, 'Tautan kalkulator disalin.')"><Ikon nama="Copy" :ukuran="16" class="text-biru" /> Salin tautan</button>
        <a :href="wa" target="_blank" rel="noopener" class="tombol-garis flex-1 sm:flex-none"><Ikon nama="MessageCircle" :ukuran="16" class="text-emerald-600" /> WhatsApp</a>
        <a :href="url" target="_blank" rel="noopener" class="tombol-garis px-3" aria-label="Buka halaman publik" title="Buka halaman publik"><Ikon nama="ExternalLink" :ukuran="16" class="text-[#E3A414]" /></a>
      </div>
    </section>
    <KalkulatorPajak :aturan="kas.aturan" />
  </div>
</template>
