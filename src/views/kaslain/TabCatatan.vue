<script setup>
// Catatan Kas (pindahan dari menu Keuangan Bendahara): buku catatan uang sekolah lain yang bukan iuran per orang,
// mis. dana titipan, sumbangan, kas kegiatan. Terpisah dari buku kas sekolah.
import { useAuth } from '@/stores/auth'
import Ikon from '@/components/Ikon.vue'
import BukuCatatan from '@/views/keuangan/BukuCatatan.vue'

const auth = useAuth()
const JENIS = {
  masuk: { label: 'Pemasukan', efek: 1, ikon: 'ArrowDownLeft', warna: 'ikon-chip-sukses' },
  keluar: { label: 'Pengeluaran', efek: -1, ikon: 'ArrowUpRight', warna: 'bg-rose-100 text-rose-600 dark:bg-rose-900/40 dark:text-rose-300' },
}
</script>

<template>
  <div class="space-y-4">
    <p class="flex items-start gap-2 rounded-2xl bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-950/40 dark:text-amber-200"><Ikon nama="Info" :ukuran="17" class="mt-0.5 shrink-0" />
      <span>Catatan uang lain di luar iuran per orang — mis. dana titipan, sumbangan, kas kegiatan. Terpisah dari buku kas sekolah.</span></p>
    <BukuCatatan koleksi="catatan_kas_sekolah" judul="Catatan Kas" :jenis="JENIS" label-saldo="Saldo catatan kas" :bisa-ubah="auth.bisa('kas_lain')" />
  </div>
</template>
