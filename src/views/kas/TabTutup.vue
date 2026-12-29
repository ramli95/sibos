<script setup>
// Tutup Buku: dua belas kartu bulan (seperti Penatausahaan ARKAS). Kartu diklik → rincian bulan (?bulan=1–12).
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useKas } from '@/stores/kas'
import { useBulanBuku, STATUS_BULAN } from '@/composables/bulanBuku'
import { rupiah } from '@/utils/format'
import Ikon from '@/components/Ikon.vue'
import RincianBulan from './RincianBulan.vue'

const route = useRoute()
const router = useRouter()
const kas = useKas()
const { semua } = useBulanBuku()
const NADA = ['biru', 'langit', 'tosca', 'hijau', 'kuning', 'jingga', 'mawar', 'ungu', 'biru', 'tosca', 'jingga', 'ungu']
const dipilih = computed(() => { const n = Number(route.query.bulan); return n >= 1 && n <= 12 ? semua.value[n - 1] : null })
const ke = (m, bagian = route.query.bagian) => router.push({ path: '/buku-kas/tutup', query: { bulan: m + 1, ...(bagian && { bagian }) } })
const jumlahOk = (b) => b.periksa.filter((p) => p.ok).length
const TAHAP = [{ judul: 'Tahap I', ket: 'Januari–Juni', dari: 0 }, { judul: 'Tahap II', ket: 'Juli–Desember', dari: 6 }]
</script>

<template>
  <RincianBulan v-if="dipilih && !kas.memuat" :b="dipilih" @pindah="ke" @semua="router.push('/buku-kas/tutup')" />
  <div v-else-if="kas.memuat" class="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" aria-label="Memuat"><div v-for="i in 6" :key="i" class="h-64 animate-pulse rounded-2xl bg-slate-200/70 dark:bg-slate-800" /></div>
  <div v-else class="space-y-6" data-tur="tutup-kartu">
    <section v-for="t in TAHAP" :key="t.judul" class="space-y-3">
      <h2 class="judul-bagian"><Ikon nama="CalendarDays" :ukuran="18" class="text-[#0F766E] dark:text-[#5EEAD4]" /> {{ t.judul }} <span class="font-normal text-slate-500">{{ t.ket }}</span></h2>
      <div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <button v-for="b in semua.slice(t.dari, t.dari + 6)" :key="b.id" type="button" :class="['kepala-halaman group relative overflow-hidden p-5 text-left transition hover:-translate-y-0.5 hover:shadow-angkat', `nada-${NADA[b.m]}`, b.status === 'nanti' && 'opacity-60']" :aria-label="`Buka ${b.nama} ${kas.tahun}`" @click="ke(b.m, '')">
          <span class="angka pointer-events-none absolute right-3 top-2 text-7xl font-black leading-none sorot-teks opacity-10" aria-hidden="true">{{ b.m + 1 }}</span>
          <span class="flex items-center gap-3">
            <span class="grid h-12 w-12 shrink-0 place-items-center rounded-2xl sorot-chip"><Ikon :nama="STATUS_BULAN[b.status].ikon" :ukuran="22" /></span>
            <span class="min-w-0 flex-1"><span class="block text-xl font-extrabold leading-tight">{{ b.nama }}</span><span :class="['lencana mt-1', STATUS_BULAN[b.status].kelas]">{{ STATUS_BULAN[b.status].judul }}</span></span>
          </span>
          <span class="mt-4 block text-xs text-slate-500">Dibelanjakan</span>
          <span class="angka block text-2xl font-extrabold">{{ rupiah(b.trx.nontunai + b.trx.tunai) }}</span>
          <span class="mt-3 grid grid-cols-2 gap-3 text-sm">
            <span><span class="block text-xs text-slate-500">Transaksi</span><b class="angka">{{ b.trx.transaksi }}</b></span>
            <span><span class="block text-xs text-slate-500">Saldo akhir</span><b class="angka">{{ rupiah(b.trx.sisa) }}</b></span>
          </span>
          <span class="mt-4 block">
            <span class="flex items-center justify-between text-xs"><span class="text-slate-500">Siap ditutup</span><b class="angka">{{ jumlahOk(b) }}/{{ b.periksa.length }}</b></span>
            <span class="mt-1 block h-2 overflow-hidden rounded-full bg-slate-200/80 dark:bg-slate-700"><span class="block h-full rounded-full" :style="{ width: `${(jumlahOk(b) / b.periksa.length) * 100}%`, background: 'var(--n)' }" /></span>
          </span>
          <span class="mt-3 flex items-center gap-1.5 text-xs font-semibold"><Ikon :nama="b.kurang.length ? 'Files' : 'CircleCheck'" :ukuran="14" :class="b.kurang.length ? 'text-slate-400' : 'text-emerald-600'" /> <span class="min-w-0 flex-1 truncate">{{ b.kurang.length ? `Bundel: ${b.kurang.map((x) => x.judul.replace(/ \(.*/, '')).join(', ')} belum lengkap` : 'Bundel lengkap' }}</span><Ikon nama="ChevronRight" :ukuran="17" class="sorot-teks transition group-hover:translate-x-0.5" /></span>
        </button>
      </div>
    </section>
  </div>
</template>
