<script setup>
import { pesanRamah } from '@/utils/pesanGalat'
// Halaman publik Informasi Dana BOSP — dibuka tanpa login (tautan/QR di papan pengumuman).
// Isi = ringkasan yang diterbitkan Bendahara (publik/bos), bukan data langsung.
import { ref, computed, onMounted } from 'vue'
import { muatPublik } from '@/services/catatan'
import { rupiah, rupiahRingkas, persen, tanggalPanjang, NAMA_BULAN } from '@/utils/format'
import Ikon from '@/components/Ikon.vue'
import LogoSibos from '@/components/LogoSibos.vue'

const d = ref(null)
const memuat = ref(true)
const galat = ref('')
const mode = ref('komponen')
onMounted(async () => {
  try { d.value = await muatPublik(); if (d.value?.mode && d.value.snp) mode.value = d.value.mode } catch (e) { galat.value = pesanRamah(e.message) } finally { memuat.value = false }
})
const kartu = computed(() => (d.value ? [
  { l: 'Dana tersedia', n: d.value.dana_tersedia, ikon: 'PiggyBank', w: 'from-[#1A62E8] to-[#1E3A8A]' },
  { l: 'Dana digunakan', n: d.value.realisasi, ikon: 'ShoppingCart', w: 'from-[#22A08D] to-[#167A6B]' },
  { l: 'Sisa dana', n: d.value.sisa, ikon: 'Landmark', w: 'from-[#E3A414] to-[#B7820A]' },
] : []))
const capaian = computed(() => (d.value?.dana_tersedia ? (d.value.realisasi / d.value.dana_tersedia) * 100 : 0))
const pct = (g) => (g.anggaran ? (g.realisasi / g.anggaran) * 100 : 0)
const kelompok = computed(() => (mode.value === 'snp' ? d.value?.snp : d.value?.komponen) || [])
const mat = computed(() => (d.value?.tampil_matriks === false ? [] : d.value?.matriks?.[mode.value] || []))
const totMat = computed(() => ['r1', 'p1', 'r2', 'p2'].reduce((o, k) => ({ ...o, [k]: mat.value.reduce((s, g) => s + (g[k] || 0), 0) }), {}))
const pctMat = (r, p) => (r ? persen((p / r) * 100, 0) : '—')
const rpk = (n) => (n ? rupiah(n, { tanpaRp: true }) : '-')
const lebar = (p) => `${Math.max(0, Math.min(100, p))}%`
const JENIS = { operasional: ['Operasional', '#1A62E8', 'ShoppingBag'], alat_mesin: ['Alat & Mesin', '#F97316', 'Cpu'], aset_lain: ['Aset Tetap Lainnya', '#14B8A6', 'Library'] }
const jenisBelanja = computed(() => Object.entries(d.value?.jenis_belanja || {}).map(([k, v]) => ({ k, nama: JENIS[k]?.[0] || k, warna: JENIS[k]?.[1] || '#64748b', ikon: JENIS[k]?.[2] || 'Wallet', ...v })).filter((x) => x.setahun || x.realisasi))
const totalSetahun = computed(() => jenisBelanja.value.reduce((a, x) => a + x.setahun, 0) || 1)
const maksBulan = computed(() => Math.max(1, ...(d.value?.bulanan || []).map((b) => Math.max(b.rencana, b.realisasi))))
</script>

<template>
  <div class="min-h-dvh bg-latar text-slate-800">
    <header class="relative overflow-hidden bg-navy px-4 pb-16 pt-6 text-white">
      <div class="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgb(26_98_232/0.6),transparent_65%)]" aria-hidden="true" />
      <div class="absolute inset-x-0 bottom-0 flex h-1" aria-hidden="true"><span class="flex-1 bg-kuning" /><span class="flex-1 bg-tosca" /><span class="flex-1 bg-biru" /></div>
      <div class="relative mx-auto flex max-w-3xl items-center gap-3">
        <LogoSibos :ukuran="40" transparan />
        <div class="min-w-0">
          <p class="text-[11px] font-bold tracking-[0.25em] text-amber-300">PAPAN INFORMASI</p>
          <h1 class="text-lg font-extrabold leading-tight sm:text-2xl">Penggunaan Dana BOSP Reguler</h1>
          <p v-if="d" class="truncate text-sm text-blue-100">{{ d.sekolah?.nama }}</p>
        </div>
      </div>
    </header>

    <main class="mx-auto -mt-12 max-w-3xl space-y-4 px-4 pb-10">
      <div v-if="memuat" class="rounded-2xl bg-white p-8 text-center text-sm text-slate-500 shadow"><Ikon nama="RefreshCw" class="mx-auto mb-2 animate-spin text-biru" /> Memuat…</div>
      <div v-else-if="!d" class="rounded-2xl bg-white p-8 text-center shadow">
        <Ikon nama="EyeOff" :ukuran="32" class="mx-auto mb-2 text-slate-400" />
        <p class="font-bold">Informasi belum diterbitkan</p>
        <p class="text-sm text-slate-500">{{ galat || 'Silakan kembali lagi nanti.' }}</p>
      </div>
      <template v-else>
        <div class="flex flex-wrap items-center gap-2 rounded-2xl bg-white px-4 py-3 text-sm shadow">
          <Ikon nama="CalendarRange" :ukuran="17" class="text-biru" />
          <b>TA {{ d.tahun }}</b> · {{ d.judul_periode }}
          <span class="ml-auto text-xs text-slate-500">Diperbarui {{ tanggalPanjang(d.diterbitkan) }}</span>
        </div>

        <div class="grid gap-3 sm:grid-cols-3">
          <div v-for="k in kartu" :key="k.l" :class="['rounded-2xl bg-gradient-to-br p-4 text-white shadow', k.w]">
            <div class="flex items-center gap-2 text-sm text-white/85"><Ikon :nama="k.ikon" :ukuran="17" /> {{ k.l }}</div>
            <p class="angka mt-1 text-xl font-extrabold">{{ rupiah(k.n) }}</p>
          </div>
        </div>
        <div class="rounded-2xl bg-white p-4 shadow">
          <div class="flex items-center justify-between text-sm"><span class="font-semibold">Capaian penggunaan</span><b class="angka">{{ persen(capaian, 1) }}</b></div>
          <div class="mt-2 h-3 overflow-hidden rounded-full bg-slate-100"><div class="h-full rounded-full bg-gradient-to-r from-[#22A08D] to-[#1A62E8]" :style="{ width: lebar(capaian) }" /></div>
          <p class="mt-2 text-xs text-slate-500">
            <template v-if="d.saldo_awal">Sisa tahun lalu {{ rupiah(d.saldo_awal) }} · </template>
            <template v-if="d.sisa_sebelum">Sisa tahap sebelumnya {{ rupiah(d.sisa_sebelum) }} · </template>
            Diterima periode ini {{ rupiah(d.terima) }} · Pagu setahun {{ rupiah(d.pagu) }}
          </p>
        </div>

        <section class="rounded-2xl bg-white p-4 shadow">
          <div class="mb-3 flex flex-wrap items-center gap-2">
            <h2 class="judul-bagian flex-1"><Ikon :nama="mode === 'snp' ? 'Layers' : 'Grid3x3'" :ukuran="18" class="text-biru" /> Rencana & realisasi per {{ mode === 'snp' ? 'SNP' : 'komponen' }}</h2>
            <div v-if="d.snp" class="flex rounded-full bg-slate-100 p-1 text-xs font-semibold">
              <button :class="['flex items-center gap-1 rounded-full px-3 py-1', mode === 'komponen' ? 'bg-[#d5ffd5] text-[#167A6B] shadow' : 'text-slate-500']" @click="mode = 'komponen'"><Ikon nama="Grid3x3" :ukuran="13" /> Komponen</button>
              <button :class="['flex items-center gap-1 rounded-full px-3 py-1', mode === 'snp' ? 'bg-[#ffd7d7] text-rose-700 shadow' : 'text-slate-500']" @click="mode = 'snp'"><Ikon nama="Layers" :ukuran="13" /> SNP</button>
            </div>
          </div>
          <ul class="space-y-3">
            <li v-for="g in kelompok" :key="g.kode">
              <div class="flex items-center gap-2 text-sm">
                <span class="grid h-6 w-6 shrink-0 place-items-center rounded-full text-[11px] font-bold text-white" :style="{ background: g.warna }">{{ g.huruf }}</span>
                <span class="min-w-0 flex-1 truncate">{{ g.nama }}</span>
                <span class="angka text-xs text-slate-500">{{ g.anggaran ? persen(pct(g), 0) : '—' }}</span>
              </div>
              <div class="ml-8 mt-1 h-2 overflow-hidden rounded-full bg-slate-100"><div class="h-full rounded-full" :style="{ width: lebar(pct(g)), background: g.warna }" /></div>
              <p class="ml-8 mt-0.5 text-xs text-slate-500"><span class="angka">{{ rupiah(g.realisasi) }}</span> dari <span class="angka">{{ rupiah(g.anggaran) }}</span></p>
            </li>
          </ul>
        </section>

        <section v-if="jenisBelanja.length" class="rounded-2xl bg-white p-4 shadow">
          <h2 class="judul-bagian mb-3"><Ikon nama="ChartPie" :ukuran="18" class="text-biru" /> Jenis belanja TA {{ d.tahun }}</h2>
          <div class="mb-3 flex h-4 overflow-hidden rounded-full"><div v-for="x in jenisBelanja" :key="x.k" :style="{ width: `${(x.setahun / totalSetahun) * 100}%`, background: x.warna }" class="border-r-2 border-white last:border-r-0" /></div>
          <div class="grid gap-2 sm:grid-cols-3">
            <div v-for="x in jenisBelanja" :key="x.k" class="rounded-xl border border-slate-100 p-3">
              <p class="flex items-center gap-1.5 text-xs font-semibold" :style="{ color: x.warna }"><Ikon :nama="x.ikon" :ukuran="14" /> {{ x.nama }}</p>
              <p class="text-lg font-extrabold">{{ rupiah(x.setahun) }}</p>
              <p class="text-[11px] text-slate-500">{{ ((x.setahun / totalSetahun) * 100).toFixed(1) }}% anggaran setahun</p>
              <div class="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100"><div class="h-full rounded-full" :style="{ width: lebar(x.anggaran ? (x.realisasi / x.anggaran) * 100 : 0), background: x.warna }" /></div>
              <p class="mt-1 text-[11px] text-slate-500">Realisasi periode {{ rupiah(x.realisasi) }} dari {{ rupiah(x.anggaran) }}</p>
            </div>
          </div>
        </section>

        <section v-if="d.bulanan?.length" class="rounded-2xl bg-white p-4 shadow">
          <h2 class="judul-bagian mb-3"><Ikon nama="ChartColumn" :ukuran="18" class="text-[#22A08D]" /> Rencana & realisasi per bulan</h2>
          <div class="flex h-44 items-end gap-1">
            <div v-for="(b, i) in d.bulanan" :key="i" class="flex flex-1 flex-col items-center gap-0.5">
              <div class="flex h-36 w-full items-end justify-center gap-0.5">
                <div class="w-1/2 rounded-t bg-blue-200" :style="{ height: `${(b.rencana / maksBulan) * 100}%` }" :title="`Rencana ${rupiah(b.rencana)}`" />
                <div class="w-1/2 rounded-t bg-[#22A08D]" :style="{ height: `${(b.realisasi / maksBulan) * 100}%` }" :title="`Realisasi ${rupiah(b.realisasi)}`" />
              </div>
              <span class="text-[9px] text-slate-500">{{ NAMA_BULAN[i].slice(0, 3) }}</span>
            </div>
          </div>
          <p class="mt-2 flex gap-4 text-xs"><span class="flex items-center gap-1"><span class="h-2.5 w-2.5 rounded bg-blue-200" /> Rencana</span><span class="flex items-center gap-1"><span class="h-2.5 w-2.5 rounded bg-[#22A08D]" /> Realisasi</span></p>
        </section>

        <section v-if="mat.length" class="rounded-2xl bg-white p-4 shadow">
          <h2 class="judul-bagian mb-1"><Ikon nama="Table2" :ukuran="18" class="text-[#22A08D]" /> Matriks rencana & realisasi TA {{ d.tahun }}</h2>
          <p class="mb-3 text-xs text-slate-500">Per {{ mode === 'snp' ? 'Standar Nasional Pendidikan' : 'komponen penggunaan dana' }} · dalam rupiah · realisasi = belanja lunas</p>
          <div class="overflow-x-auto">
            <table class="w-full min-w-[640px] border-collapse text-xs">
              <thead>
                <tr class="bg-slate-100 text-slate-600">
                  <th rowspan="2" class="border border-slate-200 px-2 py-1 text-left">{{ mode === 'snp' ? 'SNP' : 'Komponen' }}</th>
                  <th v-for="t in ['Tahap I', 'Tahap II', 'Setahun']" :key="t" colspan="3" class="border border-slate-200 px-2 py-1">{{ t }}</th>
                </tr>
                <tr class="bg-slate-50 text-slate-500">
                  <template v-for="t in 3" :key="t"><th class="border border-slate-200 px-2 py-1">Rencana</th><th class="border border-slate-200 px-2 py-1">Realisasi</th><th class="border border-slate-200 px-1 py-1">%</th></template>
                </tr>
              </thead>
              <tbody>
                <tr v-for="g in mat" :key="g.kode" :style="{ background: mode === 'snp' ? '#fff1f1' : '#f1fff1' }">
                  <td class="sticky left-0 min-w-[170px] border border-slate-200 bg-inherit px-2 py-1"><span class="mr-1 inline-grid h-5 w-5 place-items-center rounded-full text-[10px] font-bold text-white" :style="{ background: g.warna }">{{ g.huruf }}</span>{{ g.nama }}</td>
                  <template v-for="([r, p], j) in [[g.r1, g.p1], [g.r2, g.p2], [g.r1 + g.r2, g.p1 + g.p2]]" :key="j">
                    <td class="angka border border-slate-200 px-2 py-1 text-right">{{ rpk(r) }}</td>
                    <td class="angka border border-slate-200 px-2 py-1 text-right">{{ rpk(p) }}</td>
                    <td class="angka border border-slate-200 px-1 py-1 text-right text-slate-500">{{ pctMat(r, p) }}</td>
                  </template>
                </tr>
              </tbody>
              <tfoot>
                <tr class="bg-amber-50 font-bold">
                  <td class="border border-slate-200 px-2 py-1">JUMLAH</td>
                  <template v-for="([r, p], j) in [[totMat.r1, totMat.p1], [totMat.r2, totMat.p2], [totMat.r1 + totMat.r2, totMat.p1 + totMat.p2]]" :key="j">
                    <td class="angka border border-slate-200 px-2 py-1 text-right">{{ rpk(r) }}</td>
                    <td class="angka border border-slate-200 px-2 py-1 text-right">{{ rpk(p) }}</td>
                    <td class="angka border border-slate-200 px-1 py-1 text-right">{{ pctMat(r, p) }}</td>
                  </template>
                </tr>
              </tfoot>
            </table>
          </div>
        </section>

        <section class="rounded-2xl border-2 border-dashed border-biru/40 bg-white p-4 text-sm shadow">
          <h2 class="judul-bagian mb-1"><Ikon nama="Megaphone" :ukuran="18" class="text-[#E3A414]" /> Informasi & pengaduan</h2>
          <p class="text-slate-600">{{ d.kontak || 'Sampaikan pertanyaan atau pengaduan kepada Kepala Sekolah atau Komite Sekolah.' }}</p>
          <p v-if="d.kepala_sekolah" class="mt-2 text-xs text-slate-500">Penanggung jawab: {{ d.kepala_sekolah }}, Kepala Sekolah</p>
        </section>
        <p class="text-center text-xs text-slate-400">{{ d.sekolah?.alamat }}<br />Realisasi = belanja yang telah dibayar lunas. Sumber: SIBOS.</p>
      </template>
    </main>
  </div>
</template>
