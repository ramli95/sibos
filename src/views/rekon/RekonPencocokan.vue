<script setup>
// Rekonsiliasi → Pencocokan: saldo akhir per bulan & tabel berdampingan per pasangan dokumen.
import { ref, computed, watch } from 'vue'
import { useRekon } from '@/stores/rekon'
import { barisPasangan, namaBulan, tglPendek } from '@/utils/rekon/cocok'
import { STATUS, JUDUL_PASANG } from '@/utils/rekon/tampil'
import { rupiah } from '@/utils/format'
import Ikon from '@/components/Ikon.vue'

const r = useRekon()
const pilih = ref('saldo')
const PILIHAN = computed(() => [
  { kunci: 'saldo', judul: 'Saldo per bulan', ikon: 'Scale' },
  { kunci: 'koranArkas', judul: 'Koran ↔ ARKAS', ikon: 'Landmark', ada: !!r.hasil?.pasang.koranArkas },
  { kunci: 'arkasSimakda', judul: 'ARKAS ↔ SIMAKDA', ikon: 'Building2', ada: !!r.hasil?.pasang.arkasSimakda },
  { kunci: 'koranJurnal', judul: 'Koran ↔ Catatan', ikon: 'NotebookPen', ada: !!r.hasil?.pasang.koranJurnal },
].filter((t) => t.ada !== false))

/* Saldo */
const kolomSaldo = computed(() => [['koran', 'Rekening koran', 'Landmark'], ['arkas', 'BKU ARKAS', 'BookOpenText'], ['simakda_bank', 'SIMAKDA (tanpa pajak)', 'Building2'], ['jurnal', 'Catatan manual', 'NotebookPen']].filter(([k]) => r.hasil?.saldo.some((s) => s[k] != null)))
const acuan = (s) => s.koran ?? s.arkas

/* Pasangan */
const filterStatus = ref('')
const cari = ref('')
const batas = ref(150)
watch([pilih, filterStatus, cari], () => { batas.value = 150 })
const semuaBaris = computed(() => barisPasangan(r.hasil?.pasang?.[pilih.value]))
const baris = computed(() => {
  const q = cari.value.trim().toLowerCase()
  return semuaBaris.value.filter((x) => (!filterStatus.value || (filterStatus.value === 'masalah' ? x.status !== 'cocok' : filterStatus.value === 'tanpa' ? x.status.startsWith('hanya') : x.status === filterStatus.value))
    && (!q || `${x.teksA} ${x.teksB} ${x.nilaiA ?? ''} ${x.nilaiB ?? ''}`.toLowerCase().includes(q)))
})
const ringkas = computed(() => {
  const a = semuaBaris.value
  const n = (s) => a.filter((x) => x.status === s).length
  return { cocok: n('cocok'), tanggal: n('beda_tanggal'), gabungan: n('gabungan'), nominal: n('beda_nominal'), tanpa: n('hanya_a') + n('hanya_b'), persen: a.length ? Math.round((n('cocok') + n('gabungan')) / a.length * 100) : 0 }
})
const label = (x) => (x.status === 'hanya_a' ? `Hanya di ${JUDUL_PASANG[pilih.value][0].toLowerCase()}` : x.status === 'hanya_b' ? `Hanya di ${JUDUL_PASANG[pilih.value][1].replace('BKU ', '')}` : STATUS[x.status].label)
</script>

<template>
  <section class="space-y-3">
    <div class="flex gap-1.5 overflow-x-auto pb-1 tanpa-penggulir">
      <button v-for="t in PILIHAN" :key="t.kunci" type="button" :class="['flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-1.5 text-sm font-semibold transition', pilih === t.kunci ? 'bg-slate-800 text-white dark:bg-white dark:text-slate-900' : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-700']" @click="pilih = t.kunci">
        <Ikon :nama="t.ikon" :ukuran="15" /> {{ t.judul }}</button>
    </div>

    <!-- Saldo per bulan -->
    <div v-if="pilih === 'saldo'" class="kartu overflow-x-auto p-0">
      <table class="w-full min-w-[40rem] text-sm">
        <thead class="bg-slate-50 text-xs text-slate-500 dark:bg-slate-800/60"><tr>
          <th class="p-2.5 text-left">Akhir bulan</th>
          <th v-for="[k, l, ik] in kolomSaldo" :key="k" class="p-2.5 text-right"><span class="inline-flex items-center gap-1"><Ikon :nama="ik" :ukuran="13" /> {{ l }}</span></th>
        </tr></thead>
        <tbody>
          <tr v-for="s in r.hasil.saldo" :key="s.bulan" class="border-t border-slate-100 dark:border-slate-800">
            <td class="p-2.5 font-semibold">{{ namaBulan(s.bulan) }}</td>
            <td v-for="[k] in kolomSaldo" :key="k" class="p-2.5 text-right">
              <template v-if="s[k] != null">
                <span class="angka">{{ rupiah(s[k]) }}</span>
                <span v-if="k !== 'koran' && acuan(s) != null && s[k] !== acuan(s)" class="block text-[11px] font-semibold text-rose-600">selisih {{ rupiah(s[k] - acuan(s)) }}</span>
                <span v-else-if="k !== 'koran' && acuan(s) != null" class="block text-[11px] font-semibold text-emerald-600">✓ sama</span>
                <span v-if="k === 'simakda_bank' && s.pajak_simakda" class="block text-[11px] text-slate-400">+ saldo pajak {{ rupiah(s.pajak_simakda) }}</span>
              </template>
              <span v-else class="text-slate-300 dark:text-slate-600">—</span>
            </td>
          </tr>
        </tbody>
      </table>
      <p class="border-t border-slate-100 p-3 text-xs text-slate-500 dark:border-slate-800">Saldo SIMAKDA dikurangi pajak yang sudah dipungut tetapi belum disetor (SIMAKDA mencatatnya sebagai kas), agar sebanding dengan saldo bank.</p>
    </div>

    <!-- Pasangan -->
    <template v-else>
      <div class="grid grid-cols-3 gap-2 sm:grid-cols-6">
        <button v-for="[k, l, n, w] in [['', 'Tercocokkan', ringkas.persen + '%', 'text-indigo-700 dark:text-indigo-300'], ['cocok', 'Cocok', ringkas.cocok, 'text-emerald-700 dark:text-emerald-300'], ['beda_tanggal', 'Beda tanggal', ringkas.tanggal, 'text-amber-700 dark:text-amber-300'], ['gabungan', 'Gabungan', ringkas.gabungan, 'text-indigo-700 dark:text-indigo-300'], ['beda_nominal', 'Beda nilai', ringkas.nominal, 'text-rose-700 dark:text-rose-300'], ['tanpa', 'Tanpa pasangan', ringkas.tanpa, 'text-rose-700 dark:text-rose-300']]" :key="l" type="button"
                :class="['kartu p-2.5 text-center', k && filterStatus === k && 'ring-2 ring-indigo-400']" @click="filterStatus = filterStatus === k ? '' : k">
          <b :class="['angka block text-lg', w]">{{ n }}</b><span class="text-[11px] text-slate-500">{{ l }}</span>
        </button>
      </div>
      <div class="kartu flex flex-wrap items-center gap-2 p-3">
        <div class="relative min-w-[12rem] flex-1"><Ikon nama="Search" :ukuran="15" class="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input v-model="cari" class="masukan py-1.5 pl-9 text-sm" placeholder="Cari uraian, nama, nilai…" aria-label="Cari transaksi" /></div>
        <select v-model="filterStatus" class="masukan w-auto py-1.5 text-sm" aria-label="Status">
          <option value="">Semua status</option><option value="masalah">Semua yang bermasalah</option><option value="tanpa">Tanpa pasangan</option>
          <option v-for="(s, k) in STATUS" :key="k" :value="k">{{ label({ status: k }) }}</option>
        </select>
      </div>
      <div class="kartu overflow-x-auto p-0">
        <table class="w-full min-w-[52rem] text-sm">
          <thead class="bg-slate-50 text-xs text-slate-500 dark:bg-slate-800/60"><tr>
            <th class="w-28 p-2.5 text-left">Status</th>
            <th class="p-2.5 text-left" colspan="3">{{ JUDUL_PASANG[pilih][0] }}</th>
            <th class="p-2.5 text-left" colspan="3">{{ JUDUL_PASANG[pilih][1] }}</th>
          </tr></thead>
          <tbody>
            <tr v-for="(x, i) in baris.slice(0, batas)" :key="i" class="border-t border-slate-100 align-top dark:border-slate-800">
              <td class="p-2"><span :class="['lencana whitespace-nowrap', STATUS[x.status].kelas]"><Ikon :nama="STATUS[x.status].ikon" :ukuran="11" /> {{ label(x) }}</span>
                <span v-if="x.selisih && !x.status.startsWith('hanya')" class="mt-0.5 block text-[11px] font-semibold text-rose-600">{{ rupiah(x.selisih) }}</span></td>
              <td :class="['whitespace-nowrap p-2 text-xs', x.status === 'beda_tanggal' && 'font-semibold text-amber-700 dark:text-amber-300']">{{ tglPendek(x.tglA) }}</td>
              <td class="max-w-xs p-2 text-xs">{{ x.teksA }}<span v-if="x.nA > 1" class="ml-1 text-slate-400">({{ x.nA }})</span></td>
              <td class="angka whitespace-nowrap p-2 text-right text-xs">{{ x.nilaiA != null ? rupiah(x.nilaiA) : '' }}</td>
              <td :class="['whitespace-nowrap border-l border-slate-100 p-2 text-xs dark:border-slate-800', x.status === 'beda_tanggal' && 'font-semibold text-amber-700 dark:text-amber-300']">{{ tglPendek(x.tglB) }}</td>
              <td class="max-w-xs p-2 text-xs">{{ x.teksB }}<span v-if="x.nB > 1" class="ml-1 text-slate-400">({{ x.nB }})</span></td>
              <td class="angka whitespace-nowrap p-2 text-right text-xs">{{ x.nilaiB != null ? rupiah(x.nilaiB) : '' }}</td>
            </tr>
          </tbody>
        </table>
        <button v-if="baris.length > batas" type="button" class="tombol-garis m-3 justify-center" @click="batas += 150"><Ikon nama="ChevronDown" :ukuran="16" /> Tampilkan lagi</button>
      </div>
    </template>
  </section>
</template>
