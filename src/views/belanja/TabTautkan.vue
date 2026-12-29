<script setup>
// Belanja → Tautan: yang menghubungkan transaksi SIBOS dengan dokumen lain, di satu tempat.
//   Uraian RKAS = item belanja ↔ uraian di RKAS berlaku · BNU ARKAS = transaksi ↔ nomor bukti di BKU/Rincian Objek ARKAS
//   Tanggal Bank = transaksi ↔ rekening koran (rujukan pertama), dibandingkan juga dengan ARKAS dan jurnal
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useBelanja } from '@/stores/belanja'
import { angkaBnu } from '@/utils/bnu'
import { bnuTransaksi } from '@/utils/belanja'
import Ikon from '@/components/Ikon.vue'
import TautkanRkas from './TautkanRkas.vue'
import SamakanBnu from './SamakanBnu.vue'
import SamakanTanggal from './SamakanTanggal.vue'

const route = useRoute()
const router = useRouter()
const belanja = useBelanja()
const bagian = computed(() => (['bnu', 'bank'].includes(route.query.bagian) ? route.query.bagian : 'rkas'))
const lunas = computed(() => belanja.daftar.filter((b) => b.status === 'lunas'))
const tanpaRkas = computed(() => lunas.value.filter((b) => (b.item || []).some((i) => Number(i.jumlah) > 0 && !/^\d{2}\.\d{2}/.test(i.kode_kegiatan || ''))).length)
const tanpaBnu = computed(() => lunas.value.filter((b) => !angkaBnu(bnuTransaksi(b))).length)
const BAGIAN = computed(() => [['rkas', 'Uraian RKAS', 'ClipboardList', tanpaRkas.value, 'belum tertaut'], ['bnu', 'BNU ARKAS', 'Hash', tanpaBnu.value, 'belum ber-BNU'], ['bank', 'Tanggal Bank', 'Landmark', 0, '']])
</script>

<template>
  <div class="space-y-4">
    <div class="flex w-fit max-w-full gap-1 overflow-x-auto rounded-xl border border-slate-200/80 bg-slate-100/80 p-0.5 dark:border-slate-700/50 dark:bg-slate-800/60" role="tablist" aria-label="Yang ditautkan" data-tur="tautkan-bagian">
      <button v-for="[k, l, ik, n, ket] in BAGIAN" :key="k" type="button" role="tab" :aria-selected="bagian === k" @click="router.replace({ path: '/belanja/tautkan', query: k === 'rkas' ? {} : { bagian: k } })"
              :class="['flex shrink-0 items-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-semibold transition', bagian === k ? 'bg-white text-biru shadow-kartu ring-1 ring-slate-200/70 dark:bg-slate-700 dark:text-blue-300 dark:ring-slate-600/60' : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200']"><Ikon :nama="ik" :ukuran="16" /> {{ l }}
        <span v-if="n" class="rounded-full bg-amber-100 px-1.5 text-[11px] font-bold text-amber-800 dark:bg-amber-950/50 dark:text-amber-200" :title="`${n} transaksi ${ket}`">{{ n }}</span></button>
    </div>
    <SamakanBnu v-if="bagian === 'bnu'" />
    <SamakanTanggal v-else-if="bagian === 'bank'" />
    <TautkanRkas v-else />
  </div>
</template>
