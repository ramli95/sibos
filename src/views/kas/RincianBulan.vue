<script setup>
// Rincian satu bulan: pindah bulan, ringkasan ala BKU ARKAS, lalu Transaksi · Periksa & Tutup · Bundel Laporan.
import { ref, computed, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useKas } from '@/stores/kas'
import { useRkas } from '@/stores/rkas'
import { STATUS_BULAN } from '@/composables/bulanBuku'
import { JENIS_KAS } from '@/config/pajak'
import { keCetak } from '@/config/pusatCetak'
import { rupiah, tanggalPendek, tanggalPanjang, NAMA_BULAN } from '@/utils/format'
import Ikon from '@/components/Ikon.vue'
import TabHalaman from '@/components/TabHalaman.vue'
import PeriksaBulan from './PeriksaBulan.vue'
import BundelBulan from './BundelBulan.vue'

const props = defineProps({ b: { type: Object, required: true } })
const emit = defineEmits(['pindah', 'semua'])
const route = useRoute()
const router = useRouter()
const kas = useKas()
const rkas = useRkas()
rkas.muat().catch(() => {})

const BAGIAN = [{ kunci: 'transaksi', judul: 'Transaksi', ikon: 'ListTree' }, { kunci: 'periksa', judul: 'Periksa & Tutup', ikon: 'ListChecks' }, { kunci: 'bundel', judul: 'Bundel Laporan', ikon: 'Files' }]
const bagian = computed(() => (BAGIAN.some((x) => x.kunci === route.query.bagian) ? route.query.bagian : 'transaksi'))
const pilihBagian = (k) => router.replace({ query: { ...route.query, bagian: k } })
const belumOk = computed(() => props.b.periksa.filter((p) => !p.ok).length)

const kotak = computed(() => [
  { judul: 'Belanja nontunai', nilai: props.b.trx.nontunai, ikon: 'Landmark', nada: 'nada-biru' },
  { judul: 'Belanja tunai', nilai: props.b.trx.tunai, ikon: 'Banknote', nada: 'nada-tosca' },
  { judul: 'Pajak dipungut', nilai: props.b.trx.pajak, ikon: 'ReceiptText', nada: 'nada-mawar', ket: props.b.trx.belumSetor ? `${rupiah(props.b.trx.belumSetor)} belum disetor` : '' },
  { judul: 'Sisa dana', nilai: props.b.trx.sisa, ikon: 'PiggyBank', nada: 'nada-kuning' },
])

/* ---------- Transaksi ---------- */
const cari = ref('')
const saring = ref('semua')
watch(() => props.b.id, () => { cari.value = ''; saring.value = 'semua' })
const SARING = computed(() => [
  { kunci: 'semua', judul: 'Semua', ikon: 'Layers', n: props.b.trx.baris.length },
  { kunci: 'belanja', judul: 'Belanja', ikon: 'ShoppingCart', n: props.b.trx.baris.filter((x) => x.jenis === 'belanja').length },
  { kunci: 'kas', judul: 'Penerimaan & bank', ikon: 'ArrowDownUp', n: props.b.trx.baris.filter((x) => x.jenis === 'kas').length },
  { kunci: 'pajak', judul: 'Pajak belum disetor', ikon: 'ReceiptText', n: props.b.trx.baris.filter((x) => x.belumSetor).length },
])
const kegiatan = (r) => (r.kas ? JENIS_KAS[r.kas]?.label : rkas.nama.kegiatan(r.kegiatan)) || r.kegiatan || ''
const rekening = (r) => rkas.nama.rekening(r.rekening) || r.rekening || ''
const baris = computed(() => {
  const q = cari.value.trim().toLowerCase()
  return props.b.trx.baris.filter((r) => (saring.value === 'semua' || (saring.value === 'pajak' ? r.belumSetor : r.jenis === saring.value)) && (!q || [r.uraian, r.bnu, r.pihak, r.rekening, r.kegiatan, kegiatan(r), rekening(r)].some((v) => String(v || '').toLowerCase().includes(q))))
})
const buka = (r) => { if (r.id_belanja) router.push(`/belanja/lihat/${r.id_belanja}`); else router.push('/buku-kas/bku') }
</script>

<template>
  <div class="space-y-4">
    <section class="kartu p-4 sm:p-5" data-tur="tutup-bulan">
      <div class="flex flex-wrap items-center gap-2">
        <button type="button" class="tombol-garis" @click="emit('semua')"><Ikon nama="LayoutGrid" :ukuran="17" class="text-biru" /> Semua bulan</button>
        <div class="ml-auto flex gap-2">
          <button type="button" class="tombol-garis" :disabled="b.m === 0" :aria-label="b.m ? `Sebelumnya: ${NAMA_BULAN[b.m - 1]}` : 'Sebelumnya'" @click="emit('pindah', b.m - 1)"><Ikon nama="ChevronLeft" :ukuran="17" class="text-biru" /> {{ b.m ? NAMA_BULAN[b.m - 1] : 'Sebelumnya' }}</button>
          <button type="button" class="tombol-garis" :disabled="b.m === 11" :aria-label="b.m < 11 ? `Selanjutnya: ${NAMA_BULAN[b.m + 1]}` : 'Selanjutnya'" @click="emit('pindah', b.m + 1)">{{ b.m < 11 ? NAMA_BULAN[b.m + 1] : 'Selanjutnya' }} <Ikon nama="ChevronRight" :ukuran="17" class="text-biru" /></button>
        </div>
      </div>
      <div class="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1">
        <h2 class="text-2xl font-extrabold">{{ b.nama }} {{ kas.tahun }}</h2>
        <span :class="['lencana', STATUS_BULAN[b.status].kelas]"><Ikon :nama="STATUS_BULAN[b.status].ikon" :ukuran="13" /> {{ b.status === 'ditutup' ? `Ditutup ${tanggalPanjang(b.tb.ditutup_pada)}` : STATUS_BULAN[b.status].judul }}</span>
      </div>
      <div class="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div v-for="k in kotak" :key="k.judul" :class="['sorot p-3.5', k.nada]">
          <p class="flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300"><span class="grid h-7 w-7 shrink-0 place-items-center rounded-lg sorot-chip"><Ikon :nama="k.ikon" :ukuran="15" /></span> {{ k.judul }}</p>
          <p class="angka mt-2 text-base font-extrabold sm:text-xl">{{ rupiah(k.nilai) }}</p>
          <p v-if="k.ket" class="mt-0.5 text-xs font-semibold text-rose-600 dark:text-rose-400">{{ k.ket }}</p>
        </div>
      </div>
    </section>

    <TabHalaman :daftar="BAGIAN" :aktif="bagian" :label="`Bagian ${b.nama}`" tur-awalan="tutup-tab-" @pilih="pilihBagian">
      <template #akhir="{ t }">
        <span v-if="t.kunci === 'periksa' && belumOk" class="lencana bg-amber-100 px-2 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200">{{ belumOk }}</span>
        <span v-if="t.kunci === 'bundel' && b.kurang.length" class="lencana bg-amber-100 px-2 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200">{{ b.kurang.length }}</span>
      </template>
    </TabHalaman>

    <PeriksaBulan v-if="bagian === 'periksa'" :key="b.id" :b="b" />
    <BundelBulan v-else-if="bagian === 'bundel'" :key="b.id" :b="b" />
    <template v-else>
      <div class="kartu flex flex-wrap items-center gap-2 p-3">
        <div class="relative min-w-[12rem] flex-1"><Ikon nama="Search" :ukuran="17" class="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input v-model="cari" class="masukan pl-9" placeholder="Cari uraian, BNU, kegiatan…" aria-label="Cari transaksi" /></div>
        <RouterLink class="tombol-garis" :to="keCetak('arkas', 'bku', b.m)"><Ikon nama="Printer" :ukuran="17" class="text-biru" /> BKU</RouterLink>
        <div class="flex w-full flex-wrap gap-2">
          <button v-for="s in SARING" :key="s.kunci" type="button" :aria-pressed="saring === s.kunci" :class="['inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold', saring === s.kunci ? 'border-teal-300 bg-teal-50 text-teal-900 dark:border-teal-400/40 dark:bg-teal-400/15 dark:text-teal-100' : 'border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300']" @click="saring = s.kunci"><Ikon :nama="s.ikon" :ukuran="14" /> {{ s.judul }} <span class="angka opacity-70">{{ s.n }}</span></button>
        </div>
      </div>

      <div class="kartu overflow-hidden">
        <table class="hidden w-full table-fixed text-sm lg:table">
          <colgroup><col class="w-[6.5rem]" /><col class="w-[6.5rem]" /><col /><col class="w-[24%]" /><col class="w-[6rem]" /><col class="w-[8.5rem]" /><col class="w-[7.5rem]" /></colgroup>
          <thead class="bg-slate-50 text-xs text-slate-500 dark:bg-slate-800/60"><tr><th class="px-3 py-2.5 text-left">BNU</th><th class="px-3 py-2.5 text-left">Tanggal</th><th class="px-3 py-2.5 text-left">Kegiatan</th><th class="px-3 py-2.5 text-left">Rekening belanja</th><th class="px-3 py-2.5 text-left">Jenis</th><th class="px-3 py-2.5 text-right">Dibelanjakan</th><th class="px-3 py-2.5 text-right">Pajak</th></tr></thead>
          <tbody class="divide-y divide-slate-100 dark:divide-slate-800">
            <tr v-for="r in baris" :key="r.id" class="cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/40" @click="buka(r)">
              <td class="kode px-3 py-2.5 font-semibold">{{ r.bnu || '—' }}</td><td class="px-3 py-2.5 text-slate-600 dark:text-slate-300">{{ tanggalPendek(r.tanggal) }}</td>
              <td class="px-3 py-2.5"><p class="truncate font-semibold">{{ r.uraian }}</p><p class="truncate text-xs text-slate-500">{{ kegiatan(r) }}</p></td><td class="px-3 py-2.5"><p class="line-clamp-2 text-xs">{{ rekening(r) }}</p></td>
              <td class="px-3 py-2.5 text-xs">{{ r.tunai ? 'Tunai' : 'Nontunai' }}</td>
              <td :class="['angka px-3 py-2.5 text-right font-semibold', r.nilai > 0 && 'text-[#167A6C] dark:text-[#5FD3C0]']">{{ r.nilai > 0 ? '+' : '' }}{{ rupiah(Math.abs(r.nilai)) }}</td>
              <td :class="['angka px-3 py-2.5 text-right', r.belumSetor ? 'font-semibold text-rose-600 dark:text-rose-400' : r.pajak ? 'text-emerald-700 dark:text-emerald-300' : 'text-slate-400']" :title="r.belumSetor ? 'Belum disetor' : r.pajak ? 'Sudah disetor' : ''">{{ r.pajak ? rupiah(r.pajak) : '—' }}</td>
            </tr>
          </tbody>
        </table>
        <div class="divide-y divide-slate-100 dark:divide-slate-800 lg:hidden">
          <button v-for="r in baris" :key="r.id" type="button" class="block w-full p-3.5 text-left" @click="buka(r)">
            <span class="flex items-start justify-between gap-3"><span class="line-clamp-2 min-w-0 text-sm font-semibold">{{ r.uraian }}</span><b :class="['angka shrink-0 text-sm', r.nilai > 0 && 'text-[#167A6C] dark:text-[#5FD3C0]']">{{ r.nilai > 0 ? '+' : '' }}{{ rupiah(Math.abs(r.nilai)) }}</b></span>
            <span class="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-slate-500"><span class="kode font-semibold">{{ r.bnu || 'Tanpa BNU' }}</span><span>{{ tanggalPendek(r.tanggal) }}</span><span>{{ r.tunai ? 'Tunai' : 'Nontunai' }}</span><span v-if="r.pajak" :class="r.belumSetor ? 'font-semibold text-rose-600 dark:text-rose-400' : 'text-emerald-700 dark:text-emerald-300'">Pajak {{ rupiah(r.pajak) }}{{ r.belumSetor ? ' belum disetor' : '' }}</span></span>
          </button>
        </div>
        <p v-if="!baris.length" class="p-10 text-center text-sm text-slate-500">{{ b.trx.baris.length ? 'Tidak ada yang cocok dengan pencarian ini.' : `Belum ada transaksi di ${b.nama}.` }}</p>
      </div>
    </template>
  </div>
</template>
