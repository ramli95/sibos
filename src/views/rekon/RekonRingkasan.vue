<script setup>
// Rekonsiliasi → Ringkasan: kemajuan perbaikan, alur dokumen, papan status per bulan, dan temuan prioritas.
import { computed } from 'vue'
import { useRekon } from '@/stores/rekon'
import { JENIS_DOK } from '@/utils/rekon/muat'
import { barisPasangan, namaBulan, tglPendek } from '@/utils/rekon/cocok'
import { TINGKAT, PASANGAN, WARNA_DOK } from '@/utils/rekon/tampil'
import { rupiah, rupiahRingkas } from '@/utils/format'
import Ikon from '@/components/Ikon.vue'

const r = useRekon()
const emit = defineEmits(['ke'])
const H = computed(() => r.hasilSemua)

const persen = (k) => { const b = barisPasangan(H.value?.pasang?.[k]); return b.length ? Math.round(b.filter((x) => ['cocok', 'gabungan'].includes(x.status)).length / b.length * 100) : null }
const bulanTeks = (b) => (b.length ? `${namaBulan(b[0]).replace(/ \d{4}$/, '').slice(0, 3)}–${namaBulan(b.at(-1)).slice(0, 3)}` : 'belum ada')
const alur = computed(() => [
  { k: 'koran', judul: 'Rekening Koran', ikon: 'Landmark', warna: 'sky', ada: !!r.dok.koran, bulan: H.value?.cakup.koran || [], saldo: r.dok.koran?.saldo_akhir, ket: 'Acuan' },
  { k: 'arkas', judul: 'BKU ARKAS', ikon: 'BookOpenText', warna: 'amber', ada: !!r.dok.arkas, bulan: H.value?.cakup.arkas || [], saldo: r.dok.arkas?.saldo_akhir, ket: persen('koranArkas') != null ? `${persen('koranArkas')}% cocok persis dengan bank` : '' },
  { k: 'simakda', judul: 'BKU SIMAKDA', ikon: 'Building2', warna: 'emerald', ada: !!r.dok.simakda, bulan: H.value?.cakup.simakda || [], saldo: r.dok.simakda?.saldo_akhir, ket: persen('arkasSimakda') != null ? `${persen('arkasSimakda')}% cocok persis dengan ARKAS` : '' },
])
const lain = computed(() => [
  { k: 'rkas', judul: 'RKAS', ikon: 'ClipboardList', ada: !!r.dok.rkas, ket: H.value?.rkas ? `${H.value.rkas.baris.filter((b) => b.status !== 'aman').length} melebihi/tidak ada` : '' },
  { k: 'bmd', judul: 'Rekap BMD', ikon: 'Package', ada: !!r.dok.bmd, ket: H.value?.bmd ? `${H.value.bmd.barang.filter((b) => b.status !== 'cocok').length + H.value.bmd.sisaArkas.length} belum cocok` : '' },
  { k: 'bhm', judul: 'BHM & BHP ARKAS', ikon: 'Boxes', ada: !!(r.dok.bhm || r.dok.bhp), ket: H.value?.barang ? ((n) => (n ? `${n} perlu diperiksa` : 'Sesuai'))((H.value.barang.modal?.ringkas.periksa || 0) + (H.value.barang.bhp?.beda?.length || 0) + (H.value.barang.bhm?.beda?.length || 0)) : '' },
  { k: 'objek', judul: 'Rincian Objek', ikon: 'NotebookTabs', ada: !!r.dok.objek, ket: H.value?.objek ? (H.value.objek.perBulan.filter((b) => b.bku != null && b.bku !== b.objek).length ? `${H.value.objek.perBulan.filter((b) => b.bku != null && b.bku !== b.objek).length} bulan berbeda` : 'Sesuai BKU') : '' },
  { k: 'jurnal', judul: 'Catatan manual', ikon: 'NotebookPen', ada: !!r.dok.jurnal, ket: persen('koranJurnal') != null ? `${persen('koranJurnal')}% cocok persis dengan bank` : '' },
  { k: 'pajak', judul: 'Cek Pajak', ikon: 'Percent', ada: !!r.pajak, ke: 'pajak', ket: r.pajak ? (r.pajak.temuan.filter((t) => t.tingkat !== 'info').length ? `${r.pajak.temuan.filter((t) => t.tingkat !== 'info').length} perlu dicek` : 'Pungut & setor sesuai') : '' },
])

// Papan bulanan
const temuanBulan = computed(() => {
  const m = new Map()
  ;(H.value?.temuan || []).filter((t) => t.tanggal && !r.selesai.has(t.kunci) && !r.kecuali.has(t.kunci) && t.tingkat !== 'info').forEach((t) => { const k = t.tanggal.slice(0, 7); m.set(k, (m.get(k) || 0) + 1) })
  return m
})
const papan = computed(() => (H.value?.saldo || []).map((s) => {
  const acuan = s.koran ?? s.arkas
  const sel = (v) => (v == null || acuan == null ? null : v - acuan)
  return { ...s, sArkas: s.koran != null ? sel(s.arkas) : null, sSimakda: sel(s.simakda_bank), sJurnal: sel(s.jurnal), temuan: temuanBulan.value.get(s.bulan) || 0 }
}))
function bukaBulan(b) { r.pilihBulan = [b]; emit('ke', 'temuan') }

const prioritas = computed(() => (H.value?.temuan || []).filter((t) => t.tingkat === 'penting' && !r.selesai.has(t.kunci) && !r.kecuali.has(t.kunci)).slice(0, 6))
const total = computed(() => H.value?.temuan.length || 0)
const maksRiwayat = computed(() => Math.max(1, ...r.riwayat.map((x) => x.penting + x.periksa)))
const beres = computed(() => (H.value?.temuan || []).filter((t) => r.selesai.has(t.kunci) || r.kecuali.has(t.kunci)).length)
</script>

<template>
  <div class="space-y-4">
    <div v-if="!H" class="kartu flex flex-col items-center gap-3 p-8 text-center">
      <span class="grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br from-indigo-500 to-fuchsia-500 text-white"><Ikon nama="ScanSearch" :ukuran="28" /></span>
      <p class="text-sm text-slate-600 dark:text-slate-300">Unggah rekening koran, BKU ARKAS, dan BKU SIMAKDA untuk mulai mencocokkan.</p>
      <button class="tombol-utama" @click="emit('ke', 'dokumen')"><Ikon nama="Upload" :ukuran="17" /> Unggah dokumen</button>
    </div>

    <template v-else>
      <!-- Kemajuan -->
      <section class="kartu overflow-hidden">
        <div class="flex flex-wrap items-center gap-4 p-4">
          <div class="min-w-0 flex-1">
            <p class="text-xs font-semibold uppercase tracking-wider text-slate-500">Kemajuan perbaikan</p>
            <p class="text-lg font-extrabold"><span class="angka">{{ beres }}</span> <span class="text-sm font-normal text-slate-500">dari {{ total }} temuan sudah diperbaiki<template v-if="r.hitung.kecuali"> / dikecualikan ({{ r.hitung.kecuali }})</template></span></p>
            <div class="mt-2 h-2.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"><div class="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-400 transition-all" :style="{ width: (total ? beres / total * 100 : 0) + '%' }" /></div>
          </div>
          <div class="flex gap-2">
            <button v-for="k in ['penting', 'periksa', 'info']" :key="k" type="button" :class="['rounded-xl px-3 py-2 text-center', TINGKAT[k].kelas]" @click="emit('ke', 'temuan', k)">
              <b class="angka block text-xl">{{ r.hitung[k] }}</b><span class="text-[11px] font-semibold">{{ TINGKAT[k].label }}</span></button>
          </div>
        </div>
        <div v-if="r.perubahan || r.riwayat.length > 1" class="flex flex-wrap items-end gap-4 border-t border-slate-100 p-4 dark:border-slate-800">
          <div v-if="r.perubahan" class="min-w-[12rem] flex-1 text-sm">
            <p class="text-xs font-semibold uppercase tracking-wider text-slate-500">Perubahan terakhir</p>
            <p class="truncate text-xs text-slate-500">{{ r.perubahan.pemicu }} · {{ new Date(r.perubahan.waktu).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' }) }}</p>
            <p class="mt-1 flex flex-wrap gap-2"><span class="lencana bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300"><Ikon nama="CheckCheck" :ukuran="12" /> {{ r.perubahan.teratasi }} teratasi</span>
              <button type="button" class="lencana bg-fuchsia-100 text-fuchsia-700 dark:bg-fuchsia-950/50 dark:text-fuchsia-300" @click="emit('ke', 'temuan')"><Ikon nama="Sparkles" :ukuran="12" /> {{ r.perubahan.baru }} baru</button></p>
          </div>
          <div v-if="r.riwayat.length > 1" class="flex h-16 items-end gap-1" :title="'Temuan penting + periksa tiap unggahan'">
            <div v-for="(x, i) in r.riwayat" :key="i" class="flex w-4 flex-col justify-end" :title="`${new Date(x.waktu).toLocaleDateString('id-ID')}: ${x.penting} penting, ${x.periksa} periksa`">
              <div class="rounded-t bg-amber-400" :style="{ height: (x.periksa / maksRiwayat * 56) + 'px' }" /><div class="bg-rose-500" :style="{ height: (x.penting / maksRiwayat * 56) + 'px' }" />
            </div>
          </div>
        </div>
      </section>

      <!-- Alur dokumen -->
      <section class="grid gap-3 lg:grid-cols-[1fr_auto_1fr_auto_1fr]">
        <template v-for="(a, i) in alur" :key="a.k">
          <button type="button" class="kartu overflow-hidden text-left transition hover:-translate-y-0.5" @click="emit('ke', a.ada ? 'pencocokan' : 'dokumen')">
            <div :class="['flex items-center gap-2 bg-gradient-to-r px-3 py-2 text-white', WARNA_DOK[a.warna]]"><Ikon :nama="a.ikon" :ukuran="16" /><b class="text-sm">{{ a.judul }}</b><span class="ml-auto text-[11px] text-white/85">{{ a.ket }}</span></div>
            <div class="p-3 text-xs">
              <template v-if="a.ada">
                <p class="text-slate-500">Bulan: <b class="text-slate-700 dark:text-slate-200">{{ bulanTeks(a.bulan) }}</b></p>
                <p class="text-slate-500">Saldo akhir: <b class="angka text-slate-700 dark:text-slate-200">{{ rupiah(a.saldo || 0) }}</b></p>
              </template>
              <p v-else class="flex items-center gap-1 font-semibold text-rose-600"><Ikon nama="FileUp" :ukuran="13" /> Belum diunggah</p>
            </div>
          </button>
          <span v-if="i < 2" class="hidden items-center justify-center text-slate-300 lg:flex"><Ikon nama="ArrowRight" :ukuran="22" /></span>
        </template>
      </section>
      <section class="grid gap-2 sm:grid-cols-2 xl:grid-cols-5">
        <button v-for="a in lain" :key="a.k" type="button" class="kartu flex items-center gap-2.5 p-3 text-left" @click="emit('ke', a.ke || (a.k === 'jurnal' ? 'pencocokan' : a.ada ? 'anggaran' : 'dokumen'))">
          <span :class="['grid h-9 w-9 place-items-center rounded-xl', a.ada ? 'ikon-chip-sukses' : 'bg-slate-100 text-slate-400 dark:bg-slate-800']"><Ikon :nama="a.ikon" :ukuran="17" /></span>
          <span class="min-w-0 flex-1"><b class="block text-sm">{{ a.judul }}</b><span class="text-xs text-slate-500">{{ a.ada ? a.ket || 'Terunggah' : 'Belum diunggah' }}</span></span>
          <Ikon nama="ChevronRight" :ukuran="16" class="text-slate-400" />
        </button>
      </section>

      <!-- Papan per bulan -->
      <section class="kartu overflow-x-auto p-0">
        <div class="flex items-center gap-2 p-3"><Ikon nama="CalendarRange" :ukuran="17" class="text-indigo-600" /><b class="text-sm">Status per bulan</b><span class="text-xs text-slate-500">— ketuk baris untuk melihat temuannya</span></div>
        <table class="w-full min-w-[42rem] text-sm">
          <thead class="bg-slate-50 text-xs text-slate-500 dark:bg-slate-800/60"><tr>
            <th class="p-2.5 text-left">Bulan</th><th class="p-2.5 text-right">Saldo bank</th><th class="p-2.5 text-center">ARKAS</th><th class="p-2.5 text-center">SIMAKDA</th><th class="p-2.5 text-center">Catatan</th><th class="p-2.5 text-center">Perlu diperbaiki</th>
          </tr></thead>
          <tbody>
            <tr v-for="p in papan" :key="p.bulan" class="cursor-pointer border-t border-slate-100 hover:bg-indigo-50/50 dark:border-slate-800 dark:hover:bg-indigo-950/20" @click="bukaBulan(p.bulan)">
              <td class="p-2.5 font-semibold">{{ namaBulan(p.bulan) }}</td>
              <td class="angka p-2.5 text-right">{{ p.koran != null ? rupiah(p.koran) : '—' }}</td>
              <td v-for="(v, i) in [p.sArkas, p.sSimakda, p.sJurnal]" :key="i" class="p-2.5 text-center">
                <span v-if="v === null" class="text-slate-300 dark:text-slate-600">—</span>
                <span v-else-if="v === 0" class="lencana bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300"><Ikon nama="CircleCheck" :ukuran="11" /> sama</span>
                <span v-else class="lencana bg-rose-100 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300" :title="`Selisih ${rupiah(v)}`"><Ikon nama="CircleAlert" :ukuran="11" /> {{ rupiahRingkas(v) }}</span>
              </td>
              <td class="p-2.5 text-center"><b v-if="p.temuan" class="rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-800 dark:bg-amber-950/50 dark:text-amber-300">{{ p.temuan }}</b><Ikon v-else nama="CheckCheck" :ukuran="16" class="mx-auto text-emerald-500" /></td>
            </tr>
          </tbody>
        </table>
      </section>

      <!-- Prioritas -->
      <section v-if="prioritas.length" class="kartu p-3">
        <div class="mb-2 flex items-center gap-2"><Ikon nama="Flag" :ukuran="17" class="text-rose-600" /><b class="text-sm">Prioritas perbaikan</b>
          <button type="button" class="ml-auto text-xs font-semibold text-indigo-600 hover:underline" @click="emit('ke', 'temuan', 'penting')">Lihat semua ({{ r.hitung.penting }})</button></div>
        <ul class="space-y-2">
          <li v-for="t in prioritas" :key="t.kunci" class="flex items-start gap-2 rounded-xl bg-slate-50 p-2.5 text-sm dark:bg-slate-800/60">
            <button type="button" class="mt-0.5 shrink-0 text-slate-400 hover:text-emerald-600" aria-label="Tandai sudah diperbaiki" @click="r.alihSelesai(t)"><Ikon nama="Square" :ukuran="17" /></button>
            <span class="min-w-0 flex-1"><span :class="['mr-1 text-[11px] font-semibold', PASANGAN[t.pasangan]?.kelas]">{{ PASANGAN[t.pasangan]?.label }}<template v-if="t.tanggal"> · {{ tglPendek(t.tanggal) }}</template></span>{{ t.pesan }}
              <span v-if="t.saran" class="mt-0.5 flex gap-1 text-xs text-indigo-800 dark:text-indigo-200"><Ikon nama="Wrench" :ukuran="12" class="mt-0.5 shrink-0" /> {{ t.saran }}</span></span>
          </li>
        </ul>
      </section>
      <p class="text-[11px] text-slate-500">Dokumen: {{ Object.keys(JENIS_DOK).filter((k) => r.berkasJenis(k).length).map((k) => `${JENIS_DOK[k].judul} (${r.berkasJenis(k).length})`).join(' · ') || '—' }}</p>
    </template>
  </div>
</template>
