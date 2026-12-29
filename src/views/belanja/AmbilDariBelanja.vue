<script setup>
// Honor & Transpor: transaksi yang tercatat di Belanja padahal honor/transpor/upah → dibuka di formulir honor untuk dilengkapi.
import { ref, computed } from 'vue'
import { useBelanja } from '@/stores/belanja'
import { JENIS_HONOR } from '@/config/belanja'
import { condongHonor } from '@/utils/alihJenis'
import { tanggalRealisasi, bnuTransaksi, urutTglBnu } from '@/utils/belanja'
import { rupiah, tanggalPendek } from '@/utils/format'
import Ikon from '@/components/Ikon.vue'
import Laci from '@/components/Laci.vue'

const emit = defineEmits(['tutup'])
const belanja = useBelanja()
const cari = ref('')
const semua = computed(() => belanja.daftar.filter((b) => b.jenis !== 'honor' && b.cara !== 'siplah').map((b) => ({ b, c: condongHonor(b) })).sort((x, y) => urutTglBnu(x.b, y.b)))
const grup = computed(() => {
  const q = cari.value.trim().toLowerCase()
  if (q) {
    const isi = semua.value.filter(({ b }) => [b.nama_pekerjaan, b.rekanan?.nama_usaha, bnuTransaksi(b)].some((v) => String(v || '').toLowerCase().includes(q)))
    return [{ judul: `Hasil pencarian (${isi.length})`, ikon: 'Search', ket: 'Semua transaksi Belanja Non-SIPLah.', isi: isi.slice(0, 40) }]
  }
  return [
    { judul: 'Tampaknya honor, transpor, atau upah', ikon: 'HandCoins', ket: 'Tidak ada penyedia usahanya; tinggal dilengkapi penerimanya.', isi: semua.value.filter((x) => x.c?.yakin) },
    { judul: 'Periksa dulu', ikon: 'TriangleAlert', ket: 'Bila dibayar ke usaha atau sewa kendaraan, biasanya tetap di Belanja.', isi: semua.value.filter((x) => x.c && !x.c.yakin) },
  ].filter((g) => g.isi.length)
})
</script>

<template>
  <Laci judul="Ambil dari Belanja" subjudul="Pindahkan transaksi yang seharusnya honor atau transpor" ikon="ArrowLeftRight" @tutup="emit('tutup')">
    <div class="space-y-5 p-5">
      <div class="relative"><Ikon nama="Search" :ukuran="17" class="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input v-model="cari" class="masukan pl-9" placeholder="Cari transaksi lain di Belanja…" aria-label="Cari transaksi di Belanja" /></div>
      <section v-for="g in grup" :key="g.judul" class="space-y-2">
        <h3 class="flex items-center gap-2 text-sm font-bold"><Ikon :nama="g.ikon" :ukuran="17" class="text-violet-600 dark:text-violet-300" /> {{ g.judul }} <span class="lencana bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300">{{ g.isi.length }}</span></h3>
        <p class="text-xs text-slate-500">{{ g.ket }}</p>
        <RouterLink v-for="{ b, c } in g.isi" :key="b.id" :to="`/belanja/honor/ubah/${b.id}?alih=1`" class="flex items-center gap-3 rounded-xl border border-slate-200 p-2.5 transition hover:border-violet-400 hover:bg-violet-50 dark:border-slate-700 dark:hover:bg-violet-950/30">
          <span class="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-violet-100 text-violet-700 dark:bg-violet-950/60 dark:text-violet-200"><Ikon :nama="JENIS_HONOR[c?.jenis]?.ikon || 'ShoppingCart'" :ukuran="17" /></span>
          <span class="min-w-0 flex-1">
            <b class="block text-sm leading-snug">{{ b.nama_pekerjaan }}</b>
            <span class="text-xs text-slate-500">{{ [tanggalPendek(tanggalRealisasi(b)), bnuTransaksi(b), JENIS_HONOR[c?.jenis]?.label, c?.alasan].filter(Boolean).join(' · ') }}</span>
          </span>
          <span class="shrink-0 text-right"><b class="angka block text-sm">{{ rupiah(b.total || 0) }}</b><span class="inline-flex items-center gap-1 text-xs font-semibold text-violet-700 dark:text-violet-300">Pindahkan <Ikon nama="ArrowRight" :ukuran="13" /></span></span>
        </RouterLink>
      </section>
      <p v-if="!grup.length" class="rounded-xl bg-emerald-50 p-4 text-center text-sm text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200">Tidak ada transaksi Belanja yang tampak sebagai honor atau transpor.</p>
    </div>
  </Laci>
</template>
