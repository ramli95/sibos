<script setup>
// Arsip & kelengkapan: daftar periksa per transaksi (dokumen, foto, BNU, arsip bertanda tangan)
import { ref, computed } from 'vue'
import { useBelanja } from '@/stores/belanja'
import { kelengkapan, persenLengkap, tanggalRealisasi, jumlahKeluar, urutTglBnu } from '@/utils/belanja'
import { rupiah, tanggalPendek, NAMA_BULAN } from '@/utils/format'
import Ikon from '@/components/Ikon.vue'
import GridStat from '@/components/GridStat.vue'
import PilihTampilan from '@/components/PilihTampilan.vue'
import { useBertahap } from '@/composables/bertahap'
import PemuatBertahap from '@/components/PemuatBertahap.vue'

const belanja = useBelanja()
const saring = ref('belum')
const tampilan = ref('baris')
// Saring bulan, pencarian, dan urutan (awal: transaksi terbaru di atas)
const bulan = ref(0)
const cari = ref('')
const URUTAN = [['baru', 'Terbaru', 'ArrowDownWideNarrow'], ['lama', 'Terlama', 'ArrowUpNarrowWide'], ['kurang', 'Paling kurang lengkap', 'ListChecks']]
const urutan = ref('baru')
const tgl = (b) => String(tanggalRealisasi(b) || b.tgl_pesanan || '')
const cocok = (b) => {
  const q = cari.value.trim().toLowerCase()
  if (bulan.value && Number(tgl(b).slice(5, 7)) !== bulan.value) return false
  if (!q) return true
  return [b.nama_pekerjaan, b.uraian_pembayaran, b.rekanan?.nama_usaha, ...Object.values(b.bnu || {}), b.no_pesanan, ...(b.item || []).map((i) => i.nama || i.uraian)].filter(Boolean).join(' ').toLowerCase().includes(q)
}
const baris = computed(() => belanja.daftar.filter(cocok).map((b) => { const c = kelengkapan(b); return { b, c, p: persenLengkap(c) } })
  .sort((a, x) => urutan.value === 'kurang' ? a.p - x.p || tgl(x.b).localeCompare(tgl(a.b)) : urutan.value === 'lama' ? urutTglBnu(a.b, x.b) : urutTglBnu(x.b, a.b)))
const kurang = (k) => baris.value.filter((x) => x.c.some((c) => c.kunci === k && !c.ok)).length
const hasil = computed(() => baris.value.filter((x) => saring.value === 'semua' || (saring.value === 'belum' ? x.p < 100 : saring.value === 'lengkap' ? x.p === 100 : x.c.some((c) => c.kunci === saring.value && !c.ok))))

const { tampil, sisa, lagi } = useBertahap(hasil, () => [cari.value, bulan.value, saring.value, urutan.value])

const statistik = computed(() => {
  const n = baris.value.length
  const ok = baris.value.filter((x) => x.p === 100).length
  return [
    { judul: 'Lengkap', nilai: ok, ikon: 'BadgeCheck', nada: 'sukses', s: 'lengkap', sub: `dari ${n} transaksi`, persen: n ? Math.round((ok / n) * 100) : 0 },
    { judul: 'Belum ada BNU', nilai: kurang('bnu'), ikon: 'BookOpenText', nada: kurang('bnu') ? 'peringatan' : 'primer', s: 'bnu', sub: 'Nomor Buku Kas ARKAS' },
    { judul: 'Belum ada foto', nilai: kurang('foto'), ikon: 'Image', nada: kurang('foto') ? 'peringatan' : 'primer', s: 'foto', sub: 'Dokumentasi BAST/kegiatan' },
    { judul: 'Arsip ttd belum', nilai: kurang('paket_ttd'), ikon: 'FileCheck', nada: kurang('paket_ttd') ? 'peringatan' : 'primer', s: 'paket_ttd', sub: 'Paket SPJ bertanda tangan' },
  ]
})
</script>

<template>
  <div class="space-y-5">
    <GridStat :daftar="statistik" :memuat="belanja.memuat" :aktif="(s) => saring === s.s" @klik="(s) => (saring = saring === s.s ? 'belum' : s.s)" />

    <!-- Satu kartu: pencarian, bulan, tampilan, urutan, lalu saringan status (seperti Semua Transaksi) -->
    <div class="kartu space-y-3 p-3">
      <div class="flex flex-wrap items-center gap-2">
        <div class="relative min-w-[13rem] flex-1">
          <Ikon nama="Search" :ukuran="17" class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input v-model="cari" type="search" class="masukan pl-9" placeholder="Cari transaksi, kegiatan, barang, rekanan, BNU…" aria-label="Cari transaksi" />
        </div>
        <select v-model.number="bulan" class="masukan w-auto py-2.5" aria-label="Bulan"><option :value="0">Semua bulan</option><option v-for="(n, i) in NAMA_BULAN" :key="i" :value="i + 1">{{ n }}</option></select>
        <RouterLink v-if="saring === 'bnu'" to="/belanja/tautkan?bagian=bnu" class="tombol-garis"><Ikon nama="Hash" :ukuran="17" class="text-fuchsia-600" /> Samakan BNU</RouterLink>
        <PilihTampilan v-model="tampilan" kunci="arsipBelanja" />
        <div class="flex shrink-0 gap-0.5 rounded-xl border border-slate-200/80 bg-slate-100/80 p-0.5 dark:border-slate-700/50 dark:bg-slate-800/60" role="group" aria-label="Urutan">
          <button v-for="[k, l, ik] in URUTAN" :key="k" type="button" :title="l" :aria-label="l" :aria-pressed="urutan === k" @click="urutan = k"
                  :class="['grid h-8 w-9 place-items-center rounded-lg transition', urutan === k ? 'bg-white text-emerald-700 shadow-kartu ring-1 ring-slate-200/70 dark:bg-slate-700 dark:text-emerald-300' : 'text-slate-500 hover:text-slate-800']"><Ikon :nama="ik" :ukuran="17" /></button>
        </div>
      </div>
      <div class="tanpa-penggulir flex gap-1.5 overflow-x-auto">
        <button v-for="[k, l, ik] in [['belum', 'Belum lengkap', 'ListChecks'], ['lengkap', 'Lengkap', 'BadgeCheck'], ['semua', 'Semua', 'Layers']]" :key="k" type="button" @click="saring = k"
                :class="['flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition',
                         saring === k ? 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-400/15 dark:text-emerald-200' : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900 dark:border-slate-700 dark:bg-transparent dark:text-slate-300']">
          <Ikon :nama="ik" :ukuran="13" /> {{ l }}
        </button>
      </div>
    </div>

    <div v-if="!hasil.length" class="kartu flex flex-col items-center gap-3 p-10 text-center">
      <span class="grid h-14 w-14 place-items-center rounded-2xl ikon-chip-sukses"><Ikon nama="BadgeCheck" :ukuran="26" /></span>
      <p class="font-semibold">{{ belanja.daftar.length ? 'Tidak ada transaksi pada saringan ini.' : 'Belum ada transaksi.' }}</p>
    </div>
    <div v-else :class="tampilan === 'kartu' ? 'grid gap-3 md:grid-cols-2 xl:grid-cols-3' : 'space-y-3'">
      <RouterLink v-for="{ b, c, p } in tampil" :key="b.id" :to="`/belanja/lihat/${b.id}`" class="kartu block p-4 transition hover:shadow-md">
        <div class="flex items-start gap-3">
          <span :class="['grid h-11 w-11 shrink-0 place-items-center rounded-xl text-sm font-extrabold', p === 100 ? 'ikon-chip-sukses' : p >= 60 ? 'ikon-chip' : 'ikon-chip-peringatan']">{{ p }}%</span>
          <div class="min-w-0 flex-1">
            <p class="truncate font-bold">{{ b.nama_pekerjaan }}</p>
            <p class="truncate text-xs text-slate-500">{{ tanggalPendek(tanggalRealisasi(b)) || '—' }} · {{ b.jenis === 'honor' ? `${(b.penerima || []).length} penerima` : b.rekanan?.nama_usaha || '—' }} · <span class="angka">{{ rupiah(jumlahKeluar(b)) }}</span></p>
          </div>
          <Ikon nama="ChevronRight" class="mt-2 text-slate-300" />
        </div>
        <div class="mt-3 flex flex-wrap gap-1.5">
          <!-- Yang lengkap cukup dihitung; hanya yang belum lengkap disebutkan -->
          <span class="lencana bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300" :title="c.filter((x) => x.ok).map((x) => x.judul).join(', ')">
            <Ikon nama="CircleCheck" :ukuran="12" /> {{ c.filter((x) => x.ok).length }} dari {{ c.length }} lengkap
          </span>
          <span v-for="x in c.filter((y) => !y.ok)" :key="x.kunci" class="lencana bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
            <Ikon nama="CircleAlert" :ukuran="12" /> {{ x.judul }}<template v-if="x.ket"> ({{ x.ket }})</template>
          </span>
        </div>
      </RouterLink>
    </div>
    <PemuatBertahap :sisa="sisa" @lagi="lagi" />
  </div>
</template>
