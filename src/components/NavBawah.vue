<script setup>
// Navigasi bawah untuk HP: menu yang paling sering dipakai + "Lainnya" membuka menu lengkap.
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { useAuth } from '@/stores/auth'
import Ikon from './Ikon.vue'

const emit = defineEmits(['lainnya'])
const route = useRoute()
const auth = useAuth()
const daftar = computed(() => auth.hanyaKas ? [
  { judul: 'Ringkasan', ikon: 'LayoutDashboard', ke: '/kas-lain/ringkasan', awal: '/kas-lain/ringkasan' },
  { judul: 'Tagihan', ikon: 'ListTodo', ke: '/kas-lain/tagihan', awal: '/kas-lain/tagihan' },
  { judul: 'Buku Kas', ikon: 'WalletCards', ke: '/kas-lain/pos', awal: '/kas-lain/pos' },
  { judul: 'Laporan', ikon: 'FileBarChart', ke: '/kas-lain/laporan', awal: '/kas-lain/laporan' },
] : auth.hanyaTu ? [
  { judul: 'Kegiatan', ikon: 'FolderKanban', ke: '/agenda-surat/paket', awal: '/agenda-surat/paket' },
  { judul: 'Surat Tugas', ikon: 'Bus', ke: '/agenda-surat/surat-tugas', awal: '/agenda-surat/surat-tugas' },
  { judul: 'Agenda', ikon: 'Mailbox', ke: '/agenda-surat/daftar', awal: '/agenda-surat/daftar' },
  { judul: 'Barang', ikon: 'Warehouse', ke: '/barang/persediaan', awal: '/barang' },
  { judul: 'Pegawai', ikon: 'Users', ke: '/pegawai', awal: '/pegawai' },
] : [
  { judul: 'Dasbor', ikon: 'LayoutDashboard', ke: '/dasbor', awal: '/dasbor' },
  { judul: 'RKAS', ikon: 'ClipboardList', ke: '/rkas/ringkasan', awal: '/rkas' },
  { judul: 'Belanja', ikon: 'ShoppingCart', ke: '/belanja/semua', awal: '/belanja' },
  auth.punyaPeran('bendahara', 'tim_bos', 'kepala_sekolah', 'bendahara_pembantu')
    ? { judul: 'Pegawai', ikon: 'Users', ke: '/pegawai', awal: '/pegawai' }
    : { judul: 'Rekanan', ikon: 'Store', ke: '/rekanan', awal: '/rekanan' },
])
const aktif = (m) => route.path.startsWith(m.awal)
</script>

<template>
  <nav class="tanpa-cetak fixed inset-x-0 bottom-0 z-30 border-t border-slate-200/80 bg-white/95 shadow-[0_-4px_16px_-8px_rgb(15_23_42/0.12)] pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden dark:border-slate-800 dark:bg-[#161D2B]/95" aria-label="Navigasi utama">
    <div class="mx-auto grid max-w-lg grid-cols-5">
      <RouterLink v-for="m in daftar" :key="m.ke" :to="m.ke" :aria-current="aktif(m) ? 'page' : null"
                  :class="['flex flex-col items-center gap-0.5 py-2 text-[11px] font-semibold transition', aktif(m) ? 'text-blue-700 dark:text-blue-300' : 'text-slate-500 dark:text-slate-400']">
        <span :class="['grid h-8 w-14 place-items-center rounded-full transition', aktif(m) ? 'bg-blue-100 dark:bg-blue-400/15' : '']"><Ikon :nama="m.ikon" :ukuran="21" /></span>
        {{ m.judul }}
      </RouterLink>
      <button type="button" class="flex flex-col items-center gap-0.5 py-2 text-[11px] font-semibold text-slate-500 dark:text-slate-400" @click="emit('lainnya')">
        <span class="grid h-8 w-14 place-items-center rounded-full"><Ikon nama="Ellipsis" :ukuran="21" /></span>
        Lainnya
      </button>
    </div>
  </nav>
</template>
