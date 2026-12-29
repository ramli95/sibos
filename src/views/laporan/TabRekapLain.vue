<script setup>
// Laporan lain (Fase 7): daftar transaksi Non-SIPLah, rekap per kategori belanja dipisah SIPLah/Non-SIPLah,
// matriks SNP × 12 komponen (anggaran atau realisasi), dan SK Tim BOS (Permendikdasmen 8/2026 Pasal 65).
import { ref, computed } from 'vue'
import { useKas } from '@/stores/kas'
import { useBelanja } from '@/stores/belanja'
import { useRkas } from '@/stores/rkas'
import { useNotifikasi } from '@/stores/notifikasi'
import { PERIODE_BUKU } from '@/config/laporan'
import { KOMPONEN_ARKAS, WARNA_SNP } from '@/config/kodeArkas'
import { rupiahRingkas } from '@/utils/format'
import { eksporExcel } from '@/utils/excel'
import Ikon from '@/components/Ikon.vue'
import { keCetak, periodeDariBuku } from '@/config/pusatCetak'
import { KOMP, laporanNonSiplah, laporanKategori, laporanMatriks } from '@/utils/laporanSekolah'

const kas = useKas()
const belanja = useBelanja()
const rkas = useRkas()
const notif = useNotifikasi()

const kunciP = ref('tahun')
const per = computed(() => PERIODE_BUKU.find((p) => p[0] === kunciP.value))
const sub = computed(() => `${per.value[1]} Tahun Anggaran ${kas.tahun}`)
const c = computed(() => ({ belanja: belanja.daftar, uraian: rkas.uraian, nama: rkas.nama, versi: rkas.versiBerlaku, tahun: kas.tahun, dari: per.value[2], sampai: per.value[3], label: sub.value }))
const periodeC = computed(() => periodeDariBuku(kunciP.value))
const nonSiplah = computed(() => laporanNonSiplah(c.value).baris)
const totKat = computed(() => laporanKategori(c.value).total)

/* ---------- 3. Matriks SNP × 12 komponen ---------- */
const isiMatriks = ref('anggaran')
const lapMatriks = computed(() => laporanMatriks(c.value, isiMatriks.value))
const matriks = computed(() => lapMatriks.value.baris)
const totKomp = computed(() => lapMatriks.value.total)
const totMatriks = computed(() => matriks.value.reduce((s, r) => s + r.total, 0))
const sel = (n, maks) => (n ? `rgba(26, 98, 232, ${0.08 + 0.5 * (n / (maks || 1))})` : 'transparent')
const maksSel = computed(() => Math.max(1, ...matriks.value.flatMap((r) => KOMP.map((k) => r[k]))))

/* ---------- 4. SK Tim BOS: dikelola di Administrasi → SK Tim (tautan di bawah) ---------- */

async function excel(jenis) {
  try {
    const l = jenis === 'matriks' ? lapMatriks.value : (jenis === 'kat' ? laporanKategori : laporanNonSiplah)(c.value)
    await eksporExcel({ ...l.excel, baris: l.baris })
  } catch (e) { notif.kabari(e.message, 'galat') }
}
</script>

<template>
  <div class="space-y-5">
    <div class="kartu flex flex-wrap items-center gap-3 p-3">
      <span class="grid h-10 w-10 place-items-center rounded-xl ikon-chip"><Ikon nama="CalendarRange" :ukuran="19" /></span>
      <select v-model="kunciP" class="masukan w-auto py-2" aria-label="Periode"><option v-for="p in PERIODE_BUKU" :key="p[0]" :value="p[0]">{{ p[1] }}</option></select>
      <span class="text-xs text-slate-500">Berlaku untuk daftar Non-SIPLah, rekap kategori, dan matriks realisasi.</span>
    </div>

    <!-- Kartu dokumen -->
    <div class="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" data-tur="rekaplain-dokumen">
      <div class="kartu flex flex-col p-4">
        <div class="flex items-start gap-3"><span class="grid h-11 w-11 shrink-0 place-items-center rounded-xl ikon-chip"><Ikon nama="ShoppingCart" :ukuran="21" /></span>
          <div><h3 class="font-bold leading-tight">Transaksi Non-SIPLah</h3><p class="mt-1 text-xs text-slate-500">{{ nonSiplah.length }} transaksi · {{ rupiahRingkas(nonSiplah.reduce((s, r) => s + r.nilai, 0)) }}</p></div></div>
        <div class="mt-auto flex gap-2 pt-3"><RouterLink class="tombol-garis flex-1" :to="keCetak('sekolah', 'non-siplah', periodeC)"><Ikon nama="Printer" :ukuran="16" class="text-biru" /> Cetak</RouterLink><button class="tombol-garis" aria-label="Excel Non-SIPLah" @click="excel('non')"><Ikon nama="FileSpreadsheet" :ukuran="16" class="text-emerald-600" /></button></div>
      </div>
      <div class="kartu flex flex-col p-4">
        <div class="flex items-start gap-3"><span class="grid h-11 w-11 shrink-0 place-items-center rounded-xl ikon-chip-tosca"><Ikon nama="Split" :ukuran="21" /></span>
          <div><h3 class="font-bold leading-tight">Rekap Kategori SIPLah / Non</h3><p class="mt-1 text-xs text-slate-500">SIPLah {{ rupiahRingkas(totKat.siplah) }} · Non {{ rupiahRingkas(totKat.non) }}</p></div></div>
        <div class="mt-auto flex gap-2 pt-3"><RouterLink class="tombol-garis flex-1" :to="keCetak('sekolah', 'kategori', periodeC)"><Ikon nama="Printer" :ukuran="16" class="text-biru" /> Cetak</RouterLink><button class="tombol-garis" aria-label="Excel rekap kategori" @click="excel('kat')"><Ikon nama="FileSpreadsheet" :ukuran="16" class="text-emerald-600" /></button></div>
      </div>
      <div class="kartu flex flex-col p-4">
        <div class="flex items-start gap-3"><span class="grid h-11 w-11 shrink-0 place-items-center rounded-xl ikon-chip-kuning"><Ikon nama="Grid3x3" :ukuran="21" /></span>
          <div><h3 class="font-bold leading-tight">Matriks SNP × Komponen</h3><p class="mt-1 text-xs text-slate-500">{{ matriks.length }} SNP × 12 komponen</p></div></div>
        <div class="mt-auto flex gap-2 pt-3"><RouterLink class="tombol-garis flex-1" :to="keCetak('sekolah', 'matriks', periodeC, { isi: isiMatriks })"><Ikon nama="Printer" :ukuran="16" class="text-biru" /> Cetak</RouterLink><button class="tombol-garis" aria-label="Excel matriks" @click="excel('matriks')"><Ikon nama="FileSpreadsheet" :ukuran="16" class="text-emerald-600" /></button></div>
      </div>
      <div class="kartu flex flex-col p-4">
        <div class="flex items-start gap-3"><span class="grid h-11 w-11 shrink-0 place-items-center rounded-xl ikon-chip-sukses"><Ikon nama="FileSignature" :ukuran="21" /></span>
          <div><h3 class="font-bold leading-tight">SK Tim BOS</h3><p class="mt-1 text-xs text-slate-500">Pasal 65: Kepsek, bendahara, guru, Komite, orang tua.</p></div></div>
        <div class="mt-auto flex gap-2 pt-3"><RouterLink to="/agenda-surat/sk-tim" class="tombol-garis flex-1"><Ikon nama="FolderKanban" :ukuran="16" class="text-biru" /> Buka di Administrasi</RouterLink></div>
      </div>
    </div>

    <!-- Matriks -->
    <section class="kartu overflow-hidden" data-tur="rekaplain-matriks">
      <div class="flex flex-wrap items-center gap-3 border-b border-slate-100 p-4 dark:border-slate-800">
        <span class="grid h-10 w-10 place-items-center rounded-xl ikon-chip-kuning"><Ikon nama="Grid3x3" :ukuran="19" /></span>
        <div class="flex-1"><h2 class="judul-bagian">Matriks SNP × 12 komponen</h2><p class="text-xs text-slate-500">{{ isiMatriks === 'anggaran' ? `Anggaran RKAS ${rkas.versiBerlaku?.nama || ''}` : `Realisasi lunas · ${sub}` }}</p></div>
        <div class="flex rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
          <button v-for="[v, l] in [['anggaran', 'Anggaran'], ['realisasi', 'Realisasi']]" :key="v" @click="isiMatriks = v" :class="['rounded-lg px-3 py-1.5 text-xs font-semibold', isiMatriks === v ? 'bg-white shadow dark:bg-slate-700' : 'text-slate-500']">{{ l }}</button>
        </div>
      </div>
      <div class="overflow-x-auto">
        <table class="w-full min-w-[980px] text-xs">
          <thead class="bg-slate-50 text-slate-500 dark:bg-slate-800/60"><tr>
            <th class="px-2 py-2 text-left">SNP</th>
            <th v-for="k in KOMP" :key="k" class="px-1 py-2 text-center" :title="KOMPONEN_ARKAS[k].nama"><span class="inline-grid h-5 w-5 place-items-center rounded-full font-bold text-white" :style="{ background: KOMPONEN_ARKAS[k].warna }">{{ KOMPONEN_ARKAS[k].huruf }}</span></th>
            <th class="px-2 py-2 text-right">Jumlah</th>
          </tr></thead>
          <tbody class="divide-y divide-slate-100 dark:divide-slate-800">
            <tr v-for="r in matriks" :key="r.snp">
              <td class="px-2 py-1.5"><span class="mr-1 inline-block h-2.5 w-2.5 rounded-full" :style="{ background: WARNA_SNP[r.snp] || '#64748b' }" /><b>{{ r.snp }}</b> <span class="text-slate-500">{{ r.nama }}</span></td>
              <td v-for="k in KOMP" :key="k" class="angka px-1 py-1.5 text-right" :style="{ background: sel(r[k], maksSel) }">{{ r[k] ? rupiahRingkas(r[k]) : '' }}</td>
              <td class="angka px-2 py-1.5 text-right font-bold">{{ rupiahRingkas(r.total) }}</td>
            </tr>
          </tbody>
          <tfoot class="bg-slate-50 font-bold dark:bg-slate-800/60"><tr>
            <td class="px-2 py-2">Jumlah</td><td v-for="k in KOMP" :key="k" class="angka px-1 py-2 text-right">{{ totKomp[k] ? rupiahRingkas(totKomp[k]) : '' }}</td><td class="angka px-2 py-2 text-right">{{ rupiahRingkas(totMatriks) }}</td>
          </tr></tfoot>
        </table>
      </div>
    </section>


  </div>
</template>
