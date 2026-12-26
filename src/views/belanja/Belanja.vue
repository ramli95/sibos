<script setup>
import { computed, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { TAB_BELANJA } from '@/config/menu'
import { useBelanja } from '@/stores/belanja'
import { useAuth } from '@/stores/auth'
import { rupiah } from '@/utils/format'
import Ikon from '@/components/Ikon.vue'
import TabHalaman from '@/components/TabHalaman.vue'
import PilihTahun from '@/components/PilihTahun.vue'
import PitaArsip from '@/components/PitaArsip.vue'
import TabDaftar from './TabDaftar.vue'
import TabArsip from './TabArsip.vue'
import TabMassal from './TabMassal.vue'
import TabTautkan from './TabTautkan.vue'

const route = useRoute()
const router = useRouter()
const belanja = useBelanja()
const auth = useAuth()
const aktif = computed(() => route.params.tab || 'semua')
const tab = computed(() => TAB_BELANJA.filter((t) => !t.hak || auth.bisa(t.hak)))
onMounted(() => belanja.muat())
</script>

<template>
  <div class="space-y-5">
    <div class="kepala-halaman nada-hijau flex flex-wrap items-center gap-3 p-4 sm:p-5">
      <span class="grid h-12 w-12 shrink-0 place-items-center rounded-2xl sorot-chip"><Ikon nama="ShoppingCart" :ukuran="24" /></span>
      <div class="min-w-0 flex-1">
        <p class="text-xs font-semibold uppercase tracking-wider sorot-teks">Belanja &amp; Dokumen SPJ</p>
        <h1 class="truncate text-lg font-extrabold sm:text-xl">Tahun Anggaran {{ belanja.tahun }}</h1>
        <p class="flex flex-wrap items-center gap-x-3 text-xs text-slate-500">
          <span class="flex items-center gap-1"><Ikon nama="BadgeCheck" :ukuran="13" class="text-emerald-500" /> Realisasi <b class="angka text-slate-700 dark:text-slate-200">{{ rupiah(belanja.totalRealisasi) }}</b></span>
          <span class="flex items-center gap-1"><Ikon nama="ListChecks" :ukuran="13" class="text-biru" /> {{ belanja.daftar.length }} transaksi</span>
        </p>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <PilihTahun id="tahun-belanja" :model-value="belanja.tahun" @update:model-value="belanja.muat({ tahun: $event })" />
        <template v-if="auth.bisa('belanja')">
          <RouterLink to="/belanja/honor/baru" class="tombol-garis"><Ikon nama="Wallet" :ukuran="17" class="text-biru" /> <span class="hidden sm:inline">Honor/Transpor</span><span class="sm:hidden">Honor</span></RouterLink>
          <RouterLink to="/belanja/baru" class="tombol-utama"><Ikon nama="CirclePlus" :ukuran="17" /> Belanja Baru</RouterLink>
        </template>
      </div>
    </div>

    <TabHalaman :daftar="tab" :aktif="aktif" label="Bagian belanja" @pilih="(k) => router.replace(`/belanja/${k}`)" />

    <PitaArsip :tahun="belanja.tahun" />

    <div v-if="belanja.galat" class="kartu flex items-center gap-3 p-5 text-sm text-rose-600"><Ikon nama="CircleAlert" /> {{ belanja.galat }}</div>
    <TabArsip v-else-if="aktif === 'arsip'" />
    <TabMassal v-else-if="aktif === 'massal'" />
    <TabTautkan v-else-if="aktif === 'tautkan' && auth.bisa('belanja')" />
    <TabDaftar v-else :key="aktif" :jenis="aktif === 'honor' ? 'honor' : aktif === 'semua' ? 'semua' : 'pengadaan'" />
  </div>
</template>
