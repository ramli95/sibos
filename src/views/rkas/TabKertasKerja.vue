<script setup>
import { ref, computed, watch } from 'vue'
import { useRkas } from '@/stores/rkas'
import { useNotifikasi } from '@/stores/notifikasi'
import { KATEGORI } from '@/utils/arkas'
import { bangunPohon } from '@/utils/rkasPohon'
import { WARNA_SNP, KOMPONEN_ARKAS } from '@/config/kodeArkas'
import { rupiah, NAMA_BULAN } from '@/utils/format'
import { barisDatar } from '@/utils/rkasPohon'
import DetailAnggaran from './DetailAnggaran.vue'
import { pakaiDetail } from './pakaiDetail'
import Ikon from '@/components/Ikon.vue'
import { eksporRkas } from '@/utils/excelRkas'
import { keCetak } from '@/config/pusatCetak'

const rkas = useRkas()
const notif = useNotifikasi()
const cari = ref('')
const kategori = ref('semua')
const buka = ref(new Set())

// Tampilan: rincian kertas kerja (pohon ARKAS, format tahapan/triwulan) atau kolom bulan (3/6 bulan)
const tampilan = ref('pohon')
const FORMAT = [{ k: 'tahapan', j: 'Tahapan' }, { k: 'triwulan', j: 'Triwulan' }]
const format = ref('tahapan')
const TW = ['I', 'II', 'III', 'IV']
const tw = (x, q) => (x.bulan ? x.bulan.slice(q * 3, q * 3 + 3).reduce((a, c) => a + (c || 0), 0) : 0)
// Kolom periode di tabel rincian: Tahap I/II atau Triwulan I–IV
const kolomPeriode = computed(() => format.value === 'triwulan'
  ? TW.map((r, q) => ({ j: `TW ${r}`, nilai: (x) => tw(x, q) }))
  : [{ j: 'Tahap I', nilai: (x) => x.tahap1 }, { j: 'Tahap II', nilai: (x) => x.tahap2 }])
const PERIODE = [
  { k: 't1', j: 'Tahap 1', dari: 1, n: 6 }, { k: 't2', j: 'Tahap 2', dari: 7, n: 6 },
  { k: 'tw1', j: 'Triwulan I', dari: 1, n: 3 }, { k: 'tw2', j: 'Triwulan II', dari: 4, n: 3 }, { k: 'tw3', j: 'Triwulan III', dari: 7, n: 3 }, { k: 'tw4', j: 'Triwulan IV', dari: 10, n: 3 },
]
const periode = ref('t1')
const per = computed(() => PERIODE.find((p) => p.k === periode.value))
const bulanKolom = computed(() => Array.from({ length: per.value.n }, (_, i) => per.value.dari - 1 + i))

const cocok = (u) => {
  if (kategori.value !== 'semua' && u.kategori !== kategori.value) return false
  const q = cari.value.trim().toLowerCase()
  return !q || [u.uraian, u.kode_kegiatan, u.kode_rekening, u.satuan, rkas.nama.kegiatan(u.kode_kegiatan)].some((x) => String(x || '').toLowerCase().includes(q))
}
// Tampilan kolom bulan: baris uraian yang tidak punya nilai di bulan/tahap/triwulan terpilih disembunyikan (no. 58)
const adaDiPeriode = (u) => tampilan.value !== 'kolom' || bulanKolom.value.some((i) => (u.bulan?.[i] || 0) > 0)
const pohon = computed(() => bangunPohon(rkas.uraian, rkas.nama, { saring: (u) => cocok(u) && adaDiPeriode(u) }))
// Buka/tutup selalu mengikuti tombol (juga saat filter kategori/pencarian aktif).
// Saat filter atau pencarian berubah, semua otomatis dibuka agar hasilnya langsung terlihat.
const terbuka = (k) => buka.value.has(k)
function alih(k) { const s = new Set(buka.value); s.has(k) ? s.delete(k) : s.add(k); buka.value = s }
// Satu tombol: "Buka semua" ⇄ "Tutup semua" (awal: Buka semua)
const semuaDibuka = ref(false)
function alihSemua() { semuaDibuka.value = !semuaDibuka.value; bukaSemua(semuaDibuka.value) }
function bukaSemua(ya) {
  if (!ya) { buka.value = new Set(pohon.value.map((n) => n.kode + '@1')); return }
  const s = new Set()
  const jalan = (n) => { s.add(n.kode + '@' + n.tingkat); n.anak.forEach(jalan) }
  pohon.value.forEach(jalan)
  buka.value = s
}
watch(() => rkas.idVersi, () => { semuaDibuka.value = false; buka.value = new Set(pohon.value.map((n) => n.kode + '@1')) }, { immediate: true })
watch([kategori, () => cari.value.trim() !== ''], ([kat, adaCari]) => { if (kat !== 'semua' || adaCari) { semuaDibuka.value = true; bukaSemua(true) } })
watch(cari, () => { if (cari.value.trim()) bukaSemua(true) })
const k = (n) => n.kode + '@' + n.tingkat

const { detail, menyimpan, bolehUbah, buka: bukaDetail, simpan: simpanDetail, hapus: hapusDetail } = pakaiDetail()

const datar = computed(() => barisDatar(pohon.value))
// Uraian bulanan: baris di bawah SNP/komponen/kegiatan yang ditutup disembunyikan
const datarTampil = computed(() => {
  const out = []
  let tutupDi = null
  for (const b of datar.value) {
    const t = b.induk ? b.tingkat : 4
    if (tutupDi != null && t > tutupDi) continue
    tutupDi = null
    out.push(b)
    if (b.induk && !terbuka(k(b))) tutupDi = b.tingkat
  }
  return out
})
const volBln = (u, i) => { const x = (u.bulan?.[i] || 0) / (u.harga || 1); return x ? Math.round(x * 100) / 100 : '' }
// Cetak di Pusat Cetak mengikuti tampilan: rincian (tahapan/triwulan) atau kolom bulan, versi & kategori yang sedang dibuka
const keCetakRkas = computed(() => {
  const lain = { versi: rkas.idVersi, ...(kategori.value !== 'semua' && { kategori: kategori.value }) }
  if (tampilan.value === 'kolom') return keCetak('rkas', 'kolom', { t1: 'tahap1', t2: 'tahap2' }[periode.value] || periode.value, lain)
  return keCetak('rkas', format.value === 'triwulan' ? 'triwulan' : 'tahap', 'tahun', lain)
})
// Excel mengikuti tampilan: kolom bulan → bulan terpilih; rincian → tahapan atau triwulan
async function ekspor() {
  try {
    await eksporRkas(rkas, tampilan.value === 'kolom' ? { kategori: kategori.value, kolomBulan: bulanKolom.value } : { kategori: kategori.value, format: format.value })
  } catch (e) { notif.kabari(e.message, 'galat') }
}
const saringKat = [
  { k: 'semua', j: 'Semua', ikon: 'Layers', w: 'bg-blue-50 text-blue-800 ring-1 ring-blue-200 dark:bg-blue-400/15 dark:text-blue-200 dark:ring-blue-400/30' },
  ...Object.entries(KATEGORI).map(([kk, v]) => ({ k: kk, j: v.nama, ikon: v.ikon, w: 'bg-blue-50 text-blue-800 ring-1 ring-blue-200 dark:bg-blue-400/15 dark:text-blue-200 dark:ring-blue-400/30' })),
]
</script>

<template>
  <div class="space-y-4">
    <div class="kartu flex flex-wrap items-center gap-2 p-3">
      <div class="relative min-w-[14rem] flex-1">
        <Ikon nama="Search" :ukuran="17" class="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
        <input v-model="cari" class="masukan pl-9" placeholder="Cari uraian, kode kegiatan, kode rekening…" />
      </div>
      <div class="flex flex-wrap gap-1.5">
        <button v-for="s in saringKat" :key="s.k" @click="kategori = s.k"
                :class="['flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition', kategori === s.k ? s.w + ' shadow' : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300']">
          <Ikon :nama="s.ikon" :ukuran="14" /> {{ s.j }}
        </button>
      </div>
      <div class="ml-auto flex flex-wrap gap-2">
        <button class="tombol-garis px-3" :title="semuaDibuka ? 'Tutup semua' : 'Buka semua'" :aria-label="semuaDibuka ? 'Tutup semua' : 'Buka semua'" @click="alihSemua"><Ikon :nama="semuaDibuka ? 'ChevronsDownUp' : 'ChevronsUpDown'" :ukuran="18" class="text-biru" /></button>
        <RouterLink class="tombol-garis" :to="keCetakRkas"><Ikon nama="Printer" :ukuran="17" class="text-biru" /> Cetak</RouterLink>
        <button class="tombol-garis" @click="ekspor"><Ikon nama="FileSpreadsheet" :ukuran="17" class="text-emerald-600" /> Excel</button>
      </div>
    </div>

    <div class="kartu flex flex-wrap items-center gap-2 p-2">
      <div class="flex gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
        <button v-for="[k, j, ik] in [['pohon', 'Rincian Kertas Kerja', 'ListTree'], ['kolom', 'Uraian bulanan', 'Columns3']]" :key="k" :class="['flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-semibold', tampilan === k ? 'bg-white text-biru shadow dark:bg-slate-700 dark:text-blue-300' : 'text-slate-500']" @click="tampilan = k"><Ikon :nama="ik" :ukuran="15" /> {{ j }}</button>
      </div>
      <div v-if="tampilan === 'pohon'" class="flex gap-1 overflow-x-auto tanpa-penggulir">
        <button v-for="f in FORMAT" :key="f.k" :class="['shrink-0 rounded-lg px-3 py-1.5 text-xs font-semibold', format === f.k ? 'bg-[#22A08D] text-white' : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800']" @click="format = f.k">{{ f.j }}</button>
      </div>
      <div v-if="tampilan === 'kolom'" class="flex gap-1 overflow-x-auto tanpa-penggulir">
        <button v-for="p in PERIODE" :key="p.k" :class="['shrink-0 rounded-lg px-3 py-1.5 text-xs font-semibold', periode === p.k ? 'bg-[#22A08D] text-white' : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800']" @click="periode = p.k">{{ p.j }}</button>
      </div>
      <p class="ml-auto text-xs text-slate-500"><Ikon nama="MousePointerClick" :ukuran="13" class="inline text-biru" /> Klik untuk {{ bolehUbah ? 'mengubah (draf)' : 'melihat rincian' }}</p>
    </div>

    <!-- Tampilan kolom bulan -->
    <div v-if="tampilan === 'kolom' && pohon.length" class="kartu overflow-x-auto">
      <table class="w-full min-w-[900px] text-xs">
        <thead class="bg-slate-50 text-slate-600 dark:bg-slate-800/60 dark:text-slate-300">
          <tr><th rowspan="2" class="sticky left-0 z-10 bg-slate-50 p-2 text-left dark:bg-slate-800">Uraian</th><th rowspan="2" class="p-2 text-right">Vol</th><th rowspan="2" class="p-2">Satuan</th><th rowspan="2" class="p-2 text-right">Harga</th><th rowspan="2" class="p-2 text-right">Jumlah</th>
            <th v-for="i in bulanKolom" :key="i" colspan="2" class="border-l border-slate-200 p-2 text-center dark:border-slate-700">{{ NAMA_BULAN[i] }}</th></tr>
          <tr><template v-for="i in bulanKolom" :key="i"><th class="border-l border-slate-200 px-2 pb-2 text-right dark:border-slate-700">Vol</th><th class="px-2 pb-2 text-right">Jumlah</th></template></tr>
        </thead>
        <tbody>
          <tr v-for="(b, n) in datarTampil" :key="n" :class="['cursor-pointer border-t border-slate-100 dark:border-slate-800', b.induk ? 'font-semibold hover:brightness-[0.97]' : 'hover:bg-blue-50/60 dark:hover:bg-slate-800/50']"
              :style="b.induk ? { background: `var(--arkas-${b.tingkat === 1 ? 'snp' : b.tingkat === 2 ? 'komponen' : 'kegiatan'})` } : null" @click="b.induk ? alih(k(b)) : bukaDetail(rkas.uraian.find((u) => u.id === b.id))">
            <td class="sticky left-0 max-w-[22rem] bg-inherit p-2" :style="b.induk ? null : { background: 'var(--latar-kartu, transparent)' }">
              <Ikon v-if="b.induk" nama="ChevronRight" :ukuran="13" :class="['-mt-0.5 mr-0.5 inline text-slate-500 transition', terbuka(k(b)) && 'rotate-90']" :style="{ marginLeft: (b.tingkat - 1) * 10 + 'px' }" /><span v-if="b.induk" class="kode mr-1 text-slate-500">{{ b.kode }}</span>{{ b.induk ? b.nama : b.uraian }}
            </td>
            <td class="angka p-2 text-right">{{ b.induk ? '' : b.volume.toLocaleString('id-ID') }}</td>
            <td class="p-2">{{ b.induk ? '' : b.satuan }}</td>
            <td class="angka p-2 text-right">{{ b.induk ? '' : rupiah(b.harga, { tanpaRp: true }) }}</td>
            <td class="angka p-2 text-right">{{ rupiah(b.jumlah, { tanpaRp: true }) }}</td>
            <template v-for="i in bulanKolom" :key="i">
              <td class="angka border-l border-slate-100 p-2 text-right dark:border-slate-800">{{ b.induk ? '' : volBln(b, i) }}</td>
              <td :class="['angka p-2 text-right', (b.bulan?.[i] || 0) ? '' : 'text-slate-300 dark:text-slate-600']">{{ b.bulan?.[i] ? rupiah(b.bulan[i], { tanpaRp: true }) : '-' }}</td>
            </template>
          </tr>
        </tbody>
        <tfoot class="bg-slate-50 font-bold dark:bg-slate-800/60">
          <tr><td class="sticky left-0 bg-slate-50 p-2 dark:bg-slate-800" colspan="4">Jumlah</td><td class="angka p-2 text-right">{{ rupiah(pohon.reduce((s, x) => s + x.jumlah, 0), { tanpaRp: true }) }}</td>
            <template v-for="i in bulanKolom" :key="i"><td /><td class="angka p-2 text-right">{{ rupiah(pohon.reduce((s, x) => s + x.bulan[i], 0), { tanpaRp: true }) }}</td></template></tr>
        </tfoot>
      </table>
    </div>

    <div v-if="!pohon.length" class="kartu flex flex-col items-center gap-2 p-10 text-center text-sm text-slate-500"><Ikon nama="SearchX" :ukuran="28" /> Tidak ada uraian yang cocok.</div>

    <!-- Tingkat 1: SNP -->
    <section v-for="s in (tampilan === 'pohon' ? pohon : [])" :key="s.kode" class="kartu overflow-hidden">
      <button type="button" class="flex w-full items-center gap-3 p-4 text-left transition hover:brightness-[0.98]" style="background: var(--arkas-snp)" :aria-expanded="terbuka(k(s))" @click="alih(k(s))">
        <span class="grid h-11 w-11 shrink-0 place-items-center rounded-2xl text-sm font-extrabold text-white shadow" :style="{ background: WARNA_SNP[s.kode] }"><span class="kode">{{ s.kode }}</span></span>
        <div class="min-w-0 flex-1">
          <p class="truncate font-bold">{{ s.nama || 'SNP ' + s.kode }}</p>
          <p class="text-xs text-slate-500">{{ s.jumlahUraian }} uraian<template v-for="kp in kolomPeriode" :key="kp.j"> · {{ kp.j }} <span class="angka">{{ rupiah(kp.nilai(s)) }}</span></template></p>
        </div>
        <p class="angka hidden text-right text-lg font-extrabold sm:block">{{ rupiah(s.jumlah) }}</p>
        <Ikon nama="ChevronDown" :ukuran="18" :class="['transition', terbuka(k(s)) && 'rotate-180']" />
      </button>
      <p class="angka -mt-2 px-4 pb-3 text-right font-extrabold sm:hidden" style="background: var(--arkas-snp)">{{ rupiah(s.jumlah) }}</p>

      <div v-if="terbuka(k(s))" class="border-t border-slate-100 dark:border-slate-800">
        <!-- Tingkat 2: komponen -->
        <div v-for="c in s.anak" :key="c.kode" class="border-b border-slate-100 last:border-b-0 dark:border-slate-800">
          <button type="button" class="flex w-full items-center gap-3 py-3 pl-6 pr-4 text-left hover:brightness-[0.98]" style="background: var(--arkas-komponen)" @click="alih(k(c))">
            <span class="h-8 w-1.5 shrink-0 rounded-full" :style="{ background: KOMPONEN_ARKAS[c.kode.split('.')[1]]?.warna || '#94a3b8' }" />
            <span class="kode shrink-0 text-xs text-slate-500">{{ c.kode }}</span>
            <span class="min-w-0 flex-1 truncate text-sm font-semibold">{{ c.nama }}</span>
            <span class="angka text-sm font-bold">{{ rupiah(c.jumlah) }}</span>
            <Ikon nama="ChevronDown" :ukuran="16" :class="['transition', terbuka(k(c)) && 'rotate-180']" />
          </button>
          <div v-if="terbuka(k(c))" class="pb-2 pt-2">
            <!-- Tingkat 3: kegiatan -->
            <div v-for="g in c.anak" :key="g.kode" class="ml-6 mr-3 mb-2 rounded-xl border border-slate-200 dark:border-slate-700">
              <button type="button" class="flex w-full items-start gap-3 rounded-xl p-3 text-left hover:brightness-[0.98]" style="background: var(--arkas-kegiatan)" @click="alih(k(g))">
                <Ikon nama="FolderTree" :ukuran="16" class="mt-0.5 text-amber-500" />
                <div class="min-w-0 flex-1">
                  <p class="text-sm font-semibold leading-snug"><span class="kode mr-1.5 text-xs text-slate-500">{{ g.kode }}</span>{{ g.nama }}</p>
                  <p class="text-xs text-slate-500">{{ g.jumlahUraian }} uraian<template v-for="kp in kolomPeriode" :key="kp.j"> · {{ kp.j.replace('Tahap ', 'T') }} <span class="angka">{{ rupiah(kp.nilai(g)) }}</span></template></p>
                </div>
                <span class="angka text-sm font-bold">{{ rupiah(g.jumlah) }}</span>
              </button>
              <div v-if="terbuka(k(g))" class="overflow-x-auto border-t border-slate-100 dark:border-slate-800">
                <table class="w-full min-w-[760px] text-sm">
                  <thead>
                    <tr class="bg-slate-50 text-left text-[11px] uppercase tracking-wide text-slate-500 dark:bg-slate-800/50">
                      <th class="px-3 py-2">Uraian</th><th class="px-2 py-2 text-right">Volume</th><th class="px-2 py-2">Satuan</th>
                      <th class="px-2 py-2 text-right">Harga</th><th class="px-2 py-2 text-right">Jumlah</th><th v-for="kp in kolomPeriode" :key="kp.j" class="px-2 py-2 text-right last:pr-3">{{ kp.j }}</th>
                    </tr>
                  </thead>
                  <tbody>
                    <!-- Tingkat 4: rekening, tingkat 5: uraian -->
                    <template v-for="r in g.anak" :key="r.kode">
                      <tr class="bg-blue-50/60 dark:bg-blue-950/20">
                        <td colspan="4" class="px-3 py-1.5 text-xs font-semibold text-blue-800 dark:text-blue-300">
                          <Ikon nama="BookOpenText" :ukuran="13" class="mr-1 inline" /><span class="kode">{{ r.kode }}</span><template v-if="r.nama"> · {{ r.nama }}</template>
                        </td>
                        <td class="angka px-2 py-1.5 text-right text-xs font-bold text-blue-800 dark:text-blue-300">{{ rupiah(r.jumlah, { tanpaRp: true }) }}</td><td :colspan="kolomPeriode.length" />
                      </tr>
                      <tr v-for="u in r.uraian" :key="u.id" class="cursor-pointer border-t border-slate-100 hover:bg-blue-50/60 dark:border-slate-800 dark:hover:bg-slate-800/50" @click="bukaDetail(u)">
                        <td class="px-3 py-2">
                          <span class="mr-1.5 inline-block h-2 w-2 rounded-full align-middle" :style="{ background: `var(--viz-${u.kategori === 'operasional' ? 'operasional' : u.kategori === 'alat_mesin' ? 'alat' : 'aset'})` }" :title="KATEGORI[u.kategori]?.nama" />
                          {{ u.uraian }}
                        </td>
                        <td class="angka px-2 py-2 text-right">{{ u.volume.toLocaleString('id-ID') }}</td>
                        <td class="px-2 py-2 text-slate-600 dark:text-slate-300">{{ u.satuan }}</td>
                        <td class="angka px-2 py-2 text-right">{{ rupiah(u.harga, { tanpaRp: true }) }}</td>
                        <td class="angka px-2 py-2 text-right font-semibold">{{ rupiah(u.jumlah, { tanpaRp: true }) }}</td>
                        <td v-for="kp in kolomPeriode" :key="kp.j" class="angka px-2 py-2 text-right text-slate-600 last:pr-3 dark:text-slate-300">{{ kp.nilai(u) ? rupiah(kp.nilai(u), { tanpaRp: true }) : '-' }}</td>
                      </tr>
                    </template>
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>

    <DetailAnggaran v-if="detail" :uraian="detail.uraian" :dibelanjakan="detail.dibelanjakan" :boleh-ubah="bolehUbah" :menyimpan="menyimpan" @tutup="detail = null" @simpan="simpanDetail" @hapus="hapusDetail" />
  </div>
</template>
