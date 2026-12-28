<script setup>
// Rekonsiliasi → Cek Pajak: pungutan & setoran per bulan dan jenis pajak (ARKAS, SIMAKDA, SIBOS) + setoran MPN di rekening koran.
import { ref, computed } from 'vue'
import { useRekon } from '@/stores/rekon'
import { namaBulan, tglPendek } from '@/utils/rekon/cocok'
import { SUMBER_PAJAK, bedaPajak } from '@/utils/rekon/pajak'
import { TINGKAT } from '@/utils/rekon/tampil'
import { rupiah } from '@/utils/format'
import Ikon from '@/components/Ikon.vue'

const r = useRekon()
const P = computed(() => r.pajak)
const SUMBER = computed(() => ['arkas', 'simakda', 'sibos'].filter((s) => P.value?.cakup[s]?.length))
const pilihJenis = ref('')
const hanyaBeda = ref(false)
const buka = ref('')

const total = (s, arah) => (P.value?.rincian || []).filter((x) => x.sumber === s && x.arah === arah && P.value.bulan.includes(x.bulan)).reduce((t, x) => t + x.nilai, 0)
const kartu = computed(() => SUMBER.value.map((s) => {
  const akhir = [...P.value.bulan].reverse().find((b) => P.value.saldo[s][b] != null)
  return { s, p: total(s, 'p'), st: total(s, 's'), belum: akhir ? P.value.saldo[s][akhir] : 0, akhir }
}))
const mpn = computed(() => P.value?.mpn || [])

const ada = (s, b) => P.value.cakup[s].includes(b)
const baris = computed(() => {
  if (!P.value) return []
  const out = []
  P.value.bulan.forEach((b) => P.value.jenis.filter((j) => !pilihJenis.value || j === pilihJenis.value).forEach((j) => {
    const v = Object.fromEntries(SUMBER.value.map((s) => [s, ada(s, b) ? P.value.ambil(b, j, s) : null]))
    const isi = Object.values(v).some((x) => x && (x.p || x.s))
    if (!isi) return
    const A = v.arkas
    const beda = Object.fromEntries(SUMBER.value.map((s) => [s, !!(A && v[s] && s !== 'arkas' && ['p', 's'].some((a) => bedaPajak(v[s], A, a)))]))
    const adaBeda = Object.values(beda).some(Boolean)
    if (hanyaBeda.value && !adaBeda) return
    out.push({ kunci: `${b}|${j}`, bulan: b, jenis: j, v, beda, adaBeda })
  }))
  return out
})
const rincian = computed(() => {
  if (!buka.value) return []
  const [b, j] = buka.value.split('|')
  return P.value.rincian.filter((x) => x.bulan === b && x.jenis === j)
})
const alih = (k) => { buka.value = buka.value === k ? '' : k }
const WARNA = { arkas: 'bg-amber-50 dark:bg-amber-950/20', simakda: 'bg-emerald-50 dark:bg-emerald-950/20', sibos: 'bg-indigo-50 dark:bg-indigo-950/20' }
</script>

<template>
  <section class="space-y-3">
    <div v-if="!P" class="kartu flex flex-col items-center gap-2 p-8 text-center text-sm text-slate-500">
      <Ikon nama="Percent" :ukuran="32" class="text-indigo-400" /> Unggah BKU ARKAS atau SIMAKDA (atau catat pajak di SIBOS) untuk mencocokkan pajak.
    </div>
    <template v-else>
      <!-- Ringkasan per sumber -->
      <div class="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
        <div v-for="k in kartu" :key="k.s" class="kartu p-3">
          <p :class="['flex items-center gap-1.5 text-xs font-bold', SUMBER_PAJAK[k.s].warna]"><Ikon :nama="SUMBER_PAJAK[k.s].ikon" :ukuran="14" /> {{ SUMBER_PAJAK[k.s].label }}</p>
          <dl class="mt-1.5 grid grid-cols-2 gap-x-2 text-xs">
            <dt class="text-slate-500">Dipungut</dt><dd class="angka text-right font-semibold">{{ rupiah(k.p) }}</dd>
            <dt class="text-slate-500">Disetor</dt><dd class="angka text-right font-semibold">{{ rupiah(k.st) }}</dd>
            <dt class="text-slate-500">Belum disetor</dt><dd :class="['angka text-right font-bold', k.belum > 0 ? 'text-amber-600' : k.belum < 0 ? 'text-rose-600' : 'text-emerald-600']">{{ rupiah(k.belum) }}</dd>
          </dl>
        </div>
        <div v-if="mpn.length" class="kartu p-3">
          <p :class="['flex items-center gap-1.5 text-xs font-bold', SUMBER_PAJAK.koran.warna]"><Ikon nama="Landmark" :ukuran="14" /> Setor lewat bank (MPN)</p>
          <dl class="mt-1.5 grid grid-cols-2 gap-x-2 text-xs">
            <dt class="text-slate-500">Pembayaran</dt><dd class="angka text-right font-semibold">{{ mpn.length }}× · {{ rupiah(mpn.reduce((t, m) => t + m.nilai, 0)) }}</dd>
            <template v-for="s in ['arkas', 'simakda']" :key="s"><dt class="text-slate-500">Ada di {{ s === 'arkas' ? 'ARKAS' : 'SIMAKDA' }}</dt>
              <dd class="text-right font-semibold">{{ mpn.filter((m) => m.cocok[s]).length }} / {{ mpn.filter((m) => m.cocok[s] !== undefined).length }}</dd></template>
          </dl>
        </div>
      </div>

      <!-- Perlu dicek -->
      <div v-if="P.temuan.length" class="kartu p-3">
        <p class="mb-2 flex items-center gap-2 text-sm font-bold"><Ikon nama="BadgeAlert" :ukuran="17" class="text-rose-600" /> Perlu dicek ({{ P.temuan.length }})</p>
        <ul class="space-y-1.5">
          <li v-for="(t, i) in P.temuan" :key="i" :class="['rounded-lg border-l-4 bg-slate-50 p-2 text-sm dark:bg-slate-800/50', TINGKAT[t.tingkat].garis]">
            <span :class="['lencana mr-1.5', TINGKAT[t.tingkat].kelas]"><Ikon :nama="TINGKAT[t.tingkat].ikon" :ukuran="11" /> {{ t.jenis }}</span>{{ t.pesan }}
            <span class="mt-0.5 flex gap-1 text-xs text-indigo-800 dark:text-indigo-200"><Ikon nama="Wrench" :ukuran="12" class="mt-0.5 shrink-0" /> {{ t.saran }}</span>
          </li>
        </ul>
      </div>
      <p v-else class="kartu flex items-center gap-2 p-4 text-sm text-emerald-700 dark:text-emerald-300"><Ikon nama="CircleCheck" :ukuran="18" /> Pungutan & setoran pajak sudah sama di semua dokumen.</p>

      <!-- Tabel per bulan & jenis -->
      <div class="kartu flex flex-wrap items-center gap-1.5 p-2.5">
        <span class="mr-1 flex items-center gap-1.5 text-xs font-semibold"><Ikon nama="Filter" :ukuran="14" class="text-indigo-600" /> Jenis</span>
        <button v-for="j in ['', ...P.jenis]" :key="j" type="button" :class="['rounded-lg px-2.5 py-1 text-xs font-semibold', pilihJenis === j ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300']" @click="pilihJenis = j">{{ j || 'Semua' }}</button>
        <label class="ml-auto flex items-center gap-1.5 text-xs"><input v-model="hanyaBeda" type="checkbox" class="h-4 w-4 accent-indigo-600" /> Hanya yang berbeda</label>
      </div>
      <div class="kartu overflow-x-auto p-0">
        <table class="w-full min-w-[44rem] text-sm">
          <thead class="text-xs text-slate-500">
            <tr class="bg-slate-50 dark:bg-slate-800/60"><th class="p-2 text-left" rowspan="2">Bulan</th><th class="p-2 text-left" rowspan="2">Jenis</th>
              <th v-for="s in SUMBER" :key="s" colspan="2" :class="['p-2 text-center', WARNA[s]]"><span :class="['inline-flex items-center gap-1', SUMBER_PAJAK[s].warna]"><Ikon :nama="SUMBER_PAJAK[s].ikon" :ukuran="13" /> {{ SUMBER_PAJAK[s].label }}</span></th><th rowspan="2" /></tr>
            <tr class="bg-slate-50 dark:bg-slate-800/60"><template v-for="s in SUMBER" :key="s"><th :class="['px-2 pb-1.5 text-right font-medium', WARNA[s]]">Pungut</th><th :class="['px-2 pb-1.5 text-right font-medium', WARNA[s]]">Setor</th></template></tr>
          </thead>
          <tbody>
            <template v-for="x in baris" :key="x.kunci">
              <tr :class="['cursor-pointer border-t border-slate-100 hover:bg-indigo-50/40 dark:border-slate-800 dark:hover:bg-indigo-950/20', buka === x.kunci && 'bg-indigo-50/60 dark:bg-indigo-950/30']" @click="alih(x.kunci)">
                <td class="whitespace-nowrap p-2 font-semibold">{{ namaBulan(x.bulan) }}</td>
                <td class="p-2"><span class="lencana bg-violet-100 text-violet-700 dark:bg-violet-950/50 dark:text-violet-300">{{ x.jenis }}</span></td>
                <template v-for="s in SUMBER" :key="s">
                  <td v-for="a in ['p', 's']" :key="a" :class="['angka whitespace-nowrap p-2 text-right text-xs', x.beda[s] && bedaPajak(x.v[s], x.v.arkas, a) && 'font-bold text-rose-600']">
                    <template v-if="x.v[s]">{{ x.v[s][a] ? rupiah(x.v[s][a]) : '–' }}</template><span v-else class="text-slate-300 dark:text-slate-600">·</span></td>
                </template>
                <td class="p-2 text-center"><Ikon v-if="x.adaBeda" nama="CircleAlert" :ukuran="15" class="text-rose-500" /><Ikon v-else nama="CircleCheck" :ukuran="15" class="text-emerald-500" /></td>
              </tr>
              <tr v-if="buka === x.kunci" class="bg-slate-50 dark:bg-slate-800/40">
                <td :colspan="3 + SUMBER.length * 2" class="p-2">
                  <table class="w-full text-xs"><tbody>
                    <tr v-for="(d, i) in rincian" :key="i" class="border-b border-slate-200/70 last:border-0 dark:border-slate-700">
                      <td :class="['w-24 py-1 font-semibold', SUMBER_PAJAK[d.sumber].warna]">{{ SUMBER_PAJAK[d.sumber].label.replace('BKU ', '') }}</td>
                      <td class="w-20 py-1">{{ tglPendek(d.tanggal) }}</td>
                      <td class="w-14 py-1"><span :class="['lencana', d.arah === 'p' ? 'bg-sky-100 text-sky-700 dark:bg-sky-950/50 dark:text-sky-300' : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300']">{{ d.arah === 'p' ? 'Pungut' : 'Setor' }}</span></td>
                      <td class="py-1">{{ d.uraian }}<span v-if="d.ket" class="ml-1 text-slate-400">({{ d.ket }})</span></td>
                      <td class="angka w-28 py-1 text-right">{{ rupiah(d.nilai) }}</td>
                    </tr>
                  </tbody></table>
                </td>
              </tr>
            </template>
            <tr v-if="!baris.length"><td :colspan="3 + SUMBER.length * 2" class="p-4 text-center text-xs text-slate-500">Tidak ada baris untuk pilihan ini.</td></tr>
          </tbody>
        </table>
      </div>

      <!-- Setoran MPN -->
      <div v-if="mpn.length" class="kartu overflow-x-auto p-0">
        <p class="flex items-center gap-2 p-3 text-sm font-bold"><Ikon nama="Landmark" :ukuran="16" class="text-sky-600" /> Pembayaran pajak di rekening koran (MPN/billing)</p>
        <table class="w-full min-w-[36rem] text-sm">
          <thead class="bg-slate-50 text-xs text-slate-500 dark:bg-slate-800/60"><tr><th class="p-2 text-left">Tanggal</th><th class="p-2 text-right">Nilai</th><th v-for="s in ['arkas', 'simakda', 'sibos']" :key="s" class="p-2 text-left">{{ SUMBER_PAJAK[s].label }}</th></tr></thead>
          <tbody>
            <tr v-for="(m, i) in mpn" :key="i" class="border-t border-slate-100 align-top dark:border-slate-800">
              <td class="whitespace-nowrap p-2">{{ tglPendek(m.tanggal) }}</td>
              <td class="angka whitespace-nowrap p-2 text-right font-semibold">{{ rupiah(m.nilai) }}</td>
              <td v-for="s in ['arkas', 'simakda', 'sibos']" :key="s" class="p-2 text-xs">
                <span v-if="m.cocok[s] === undefined" class="text-slate-300 dark:text-slate-600">—</span>
                <span v-else-if="m.cocok[s]" class="flex items-start gap-1 text-emerald-700 dark:text-emerald-300"><Ikon nama="CircleCheck" :ukuran="13" class="mt-0.5 shrink-0" /> {{ m.cocok[s].map((x) => `${x.jenis} ${tglPendek(x.tanggal)}`).join(' + ') }}</span>
                <span v-else class="flex items-center gap-1 font-semibold text-rose-600"><Ikon nama="CircleX" :ukuran="13" /> Belum dicatat</span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <p class="text-[11px] text-slate-500">Jenis pajak dibaca dari uraian (ARKAS) dan nama akun (SIMAKDA). Sel merah = berbeda dengan BKU ARKAS pada bulan & jenis yang sama. Ketuk baris untuk melihat rinciannya.</p>
    </template>
  </section>
</template>
