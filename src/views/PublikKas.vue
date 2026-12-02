<script setup>
import { pesanRamah } from '@/utils/pesanGalat'
// Halaman publik Kas Iuran Pegawai — dibuka tanpa login (tautan/QR). Isi = ringkasan yang diterbitkan pengelola.
import { ref, computed, onMounted } from 'vue'
import { muatSatu } from '@/services/catatan'
import { rupiah, tanggalPanjang, tanggalPendek, NAMA_BULAN } from '@/utils/format'
import Ikon from '@/components/Ikon.vue'

const d = ref(null)
const memuat = ref(true)
const galat = ref('')
onMounted(async () => { try { d.value = await muatSatu('publik', 'kas_lain') } catch (e) { galat.value = pesanRamah(e.message) } finally { memuat.value = false } })
const tot = (k) => (d.value?.pos || []).reduce((a, p) => a + (Number(p[k]) || 0), 0)
const maks = computed(() => Math.max(1, ...(d.value?.bulan || []).map((b) => Math.max(b.masuk, b.keluar))))
const cari = ref('')
const orang = computed(() => (d.value?.orang || []).filter((o) => !cari.value || o.nama.toLowerCase().includes(cari.value.toLowerCase())))
</script>

<template>
  <div class="min-h-dvh bg-latar text-slate-800">
    <header class="relative overflow-hidden bg-[#8F6300] px-4 pb-16 pt-6 text-white">
      <div class="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgb(245_178_27/0.65),transparent_65%)]" aria-hidden="true" />
      <div class="relative mx-auto flex max-w-3xl items-center gap-3">
        <span class="grid h-11 w-11 place-items-center rounded-2xl bg-white/20"><Ikon nama="Vault" :ukuran="22" /></span>
        <div class="min-w-0">
          <p class="text-[11px] font-bold tracking-[0.25em] text-amber-100">TRANSPARANSI</p>
          <h1 class="text-lg font-extrabold leading-tight sm:text-2xl">{{ d?.judul || 'Laporan Kas Iuran Pegawai' }}</h1>
          <p v-if="d" class="truncate text-sm text-amber-50">{{ d.sekolah }} · Tahun {{ d.tahun }}</p>
        </div>
      </div>
    </header>
    <main class="mx-auto -mt-12 max-w-3xl space-y-4 px-4 pb-10">
      <div v-if="memuat" class="rounded-2xl bg-white p-8 text-center text-sm text-slate-500 shadow"><Ikon nama="RefreshCw" class="mx-auto mb-2 animate-spin text-[#C98A0C]" /> Memuat…</div>
      <div v-else-if="!d" class="rounded-2xl bg-white p-8 text-center text-sm text-slate-500 shadow"><Ikon nama="GlobeLock" :ukuran="30" class="mx-auto mb-2 text-slate-300" /> Laporan kas belum diterbitkan.</div>
      <template v-else>
        <div class="grid grid-cols-3 gap-2">
          <div v-for="[l, k, w] in [['Pemasukan', 'masuk', 'text-emerald-600'], ['Pengeluaran', 'keluar', 'text-rose-600'], ['Saldo', 'saldo', 'text-[#9A6B00]']]" :key="k" class="rounded-2xl bg-white p-3 shadow">
            <p class="text-[11px] font-semibold uppercase text-slate-500">{{ l }}</p><p :class="['text-base font-extrabold sm:text-xl', w]">{{ rupiah(tot(k)) }}</p>
          </div>
        </div>
        <section class="rounded-2xl bg-white p-4 shadow">
          <h2 class="mb-3 font-bold">Pemasukan & pengeluaran per bulan</h2>
          <div class="flex h-36 items-end gap-1">
            <div v-for="b in d.bulan" :key="b.i" class="flex flex-1 flex-col items-center gap-0.5">
              <div class="flex h-28 w-full items-end justify-center gap-0.5">
                <div class="w-1/2 rounded-t bg-emerald-500" :style="{ height: `${(b.masuk / maks) * 100}%` }" :title="`Masuk ${rupiah(b.masuk)}`" />
                <div class="w-1/2 rounded-t bg-rose-400" :style="{ height: `${(b.keluar / maks) * 100}%` }" :title="`Keluar ${rupiah(b.keluar)}`" />
              </div>
              <span class="text-[9px] text-slate-500">{{ NAMA_BULAN[b.i].slice(0, 3) }}</span>
            </div>
          </div>
          <p class="mt-2 flex gap-4 text-xs"><span class="flex items-center gap-1"><span class="h-2.5 w-2.5 rounded bg-emerald-500" /> Masuk</span><span class="flex items-center gap-1"><span class="h-2.5 w-2.5 rounded bg-rose-400" /> Keluar</span></p>
        </section>
        <section v-for="p in d.pos" :key="p.nama" class="rounded-2xl bg-white p-4 shadow">
          <div class="flex items-center gap-3">
            <span class="grid h-10 w-10 place-items-center rounded-xl text-white" :style="{ background: p.warna }"><Ikon :nama="p.ikon" :ukuran="18" /></span>
            <div class="min-w-0 flex-1"><h3 class="judul-bagian">{{ p.nama }}</h3><p class="truncate text-xs text-slate-500">{{ p.ket }}<template v-if="p.pj"> · Penanggung jawab: {{ p.pj }}</template></p></div>
            <b class="text-lg" :style="{ color: p.warna }">{{ rupiah(p.saldo) }}</b>
          </div>
          <div class="mt-3 grid grid-cols-3 gap-2 text-center text-xs">
            <div class="rounded-xl bg-slate-50 p-2"><p class="text-slate-500">Saldo awal</p><b>{{ rupiah(p.saldo_awal) }}</b></div>
            <div class="rounded-xl bg-emerald-50 p-2"><p class="text-slate-500">Masuk</p><b class="text-emerald-700">{{ rupiah(p.masuk) }}</b></div>
            <div class="rounded-xl bg-rose-50 p-2"><p class="text-slate-500">Keluar</p><b class="text-rose-700">{{ rupiah(p.keluar) }}</b></div>
          </div>
          <div v-if="p.tagihan" class="mt-3">
            <p class="flex justify-between text-xs text-slate-600"><span>Iuran terkumpul {{ p.lunas }}/{{ p.jml_tagihan }} lunas · {{ p.orang }} orang</span><b>{{ Math.round((p.terkumpul / p.tagihan) * 100) }}%</b></p>
            <div class="mt-1 h-2 overflow-hidden rounded-full bg-slate-100"><div class="h-full rounded-full" :style="{ width: `${Math.min(100, (p.terkumpul / p.tagihan) * 100)}%`, background: p.warna }" /></div>
          </div>
          <details v-if="p.pengeluaran?.length" class="mt-3"><summary class="cursor-pointer text-xs font-semibold text-slate-600">Rincian pengeluaran ({{ p.pengeluaran.length }})</summary>
            <ul class="mt-2 divide-y divide-slate-100 text-xs"><li v-for="(x, i) in p.pengeluaran" :key="i" class="flex gap-2 py-1.5"><span class="w-16 shrink-0 text-slate-500">{{ tanggalPendek(x.tanggal) }}</span><span class="min-w-0 flex-1">{{ x.uraian }}</span><b class="shrink-0">{{ rupiah(x.nilai) }}</b></li></ul>
          </details>
        </section>
        <section v-if="d.tampil_nama && d.orang?.length" class="rounded-2xl bg-white p-4 shadow">
          <h2 class="mb-2 font-bold">Status setoran per orang</h2>
          <input v-model="cari" class="mb-2 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" placeholder="Cari nama" aria-label="Cari nama" />
          <ul class="divide-y divide-slate-100 text-sm">
            <li v-for="o in orang" :key="o.nama" class="flex items-center gap-2 py-2"><span class="min-w-0 flex-1 truncate">{{ o.nama }}</span><span class="text-xs text-slate-500">{{ rupiah(o.dibayar) }} / {{ rupiah(o.tagihan) }}</span>
              <span :class="['rounded-full px-2 py-0.5 text-[11px] font-bold', o.lunas ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-800']">{{ o.lunas ? 'Lunas' : 'Belum' }}</span></li>
          </ul>
        </section>
        <p class="text-center text-xs text-slate-500">Diterbitkan {{ tanggalPanjang(String(d.diterbitkan).slice(0, 10)) }}<template v-if="d.pengelola"> oleh {{ d.pengelola }}</template></p>
      </template>
    </main>
  </div>
</template>
