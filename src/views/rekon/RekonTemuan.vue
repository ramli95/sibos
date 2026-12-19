<script setup>
// Rekonsiliasi → Daftar perbaikan: temuan berprioritas + saran, tanda selesai, filter, ekspor Excel.
import { ref, computed, watch } from 'vue'
import { useRekon } from '@/stores/rekon'
import { useNotifikasi } from '@/stores/notifikasi'
import { useAuth } from '@/stores/auth'
import { tglPendek } from '@/utils/rekon/cocok'
import { TINGKAT, PASANGAN } from '@/utils/rekon/tampil'
import { rupiah } from '@/utils/format'
import Ikon from '@/components/Ikon.vue'

const r = useRekon()
const notif = useNotifikasi()
const auth = useAuth()
const props = defineProps({ tingkatAwal: { type: String, default: '' } })
const filterTingkat = ref(props.tingkatAwal)
watch(() => props.tingkatAwal, (v) => { filterTingkat.value = v })
const filterPasangan = ref('')
const sembunyikan = ref(true)
const cari = ref('')
const hanyaBaru = ref(false)
const hanyaKecuali = ref(false)
const isiAlasan = ref({}) // { kunci: alasan yang sedang diketik }
const batas = ref(60)
const buka = ref(new Set())
const temuan = computed(() => {
  const q = cari.value.trim().toLowerCase()
  return (r.hasil?.temuan || []).filter((t) => (!filterTingkat.value || t.tingkat === filterTingkat.value) && (!filterPasangan.value || t.pasangan === filterPasangan.value)
    && (hanyaKecuali.value ? r.kecuali.has(t.kunci) : (!sembunyikan.value || (!r.selesai.has(t.kunci) && !r.kecuali.has(t.kunci)))) && (!hanyaBaru.value || r.kunciBaru.has(t.kunci)) && (!q || `${t.pesan} ${t.saran || ''}`.toLowerCase().includes(q)))
})
const pasanganAda = computed(() => [...new Set((r.hasil?.temuan || []).map((t) => t.pasangan))])
watch([filterTingkat, filterPasangan, cari, () => r.pilihBulan], () => { batas.value = 60 })
function mulaiKecuali(t) { isiAlasan.value = { ...isiAlasan.value, [t.kunci]: '' } }
function batalIsi(k) { const s = { ...isiAlasan.value }; delete s[k]; isiAlasan.value = s }
async function simpanKecuali(t) {
  const alasan = String(isiAlasan.value[t.kunci] || '').trim()
  if (!alasan) { notif.kabari('Tulis alasan pengecualian lebih dulu.', 'galat'); return }
  await r.kecualikan(t, alasan)
  batalIsi(t.kunci)
}
function alihBuka(k) { const s = new Set(buka.value); if (s.has(k)) s.delete(k); else s.add(k); buka.value = s }

async function unduhExcel() {
  try {
    const { eksporExcel } = await import('@/utils/excel')
    await eksporExcel({
      judul: `Temuan Rekonsiliasi ${r.tahun}`, namaBerkas: `Temuan Rekonsiliasi ${r.tahun}.xlsx`,
      kolom: [{ kunci: 'tingkat', judul: 'Tingkat', lebar: 10 }, { kunci: 'pasangan', judul: 'Bagian', lebar: 18 }, { kunci: 'tanggal', judul: 'Tanggal', lebar: 12 }, { kunci: 'nilai', judul: 'Nilai', lebar: 15, jenis: 'uang' }, { kunci: 'pesan', judul: 'Temuan', lebar: 70 }, { kunci: 'saran', judul: 'Perbaikan', lebar: 55 }, { kunci: 'status', judul: 'Status', lebar: 30 }],
      baris: temuan.value.map((t) => ({ tingkat: TINGKAT[t.tingkat].label, pasangan: PASANGAN[t.pasangan]?.label || t.pasangan, tanggal: t.tanggal ? tglPendek(t.tanggal) : '', nilai: Math.abs(t.nilai || 0), pesan: t.pesan, saran: t.saran || '', status: r.selesai.has(t.kunci) ? 'Selesai' : r.kecuali.has(t.kunci) ? `Dikecualikan: ${r.kecuali.get(t.kunci).alasan}` : '' })),
    })
  } catch (e) { notif.kabari(e.message, 'galat') }
}
</script>

<template>
  <section class="space-y-3">
    <div class="kartu space-y-2 p-3">
      <div class="flex flex-wrap items-center gap-2">
        <div class="relative min-w-[12rem] flex-1"><Ikon nama="Search" :ukuran="15" class="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input v-model="cari" class="masukan py-1.5 pl-9 text-sm" placeholder="Cari temuan (BNU, nama, nilai)…" aria-label="Cari temuan" /></div>
        <select v-model="filterPasangan" class="masukan w-auto py-1.5 text-sm" aria-label="Bagian">
          <option value="">Semua bagian</option>
          <option v-for="p in pasanganAda" :key="p" :value="p">{{ PASANGAN[p]?.label || p }}</option>
        </select>
        <button type="button" class="tombol-garis py-1.5 text-xs" @click="unduhExcel"><Ikon nama="FileSpreadsheet" :ukuran="14" /> Excel</button>
      </div>
      <div class="flex flex-wrap items-center gap-1.5">
        <button v-for="k in ['', 'penting', 'periksa', 'info']" :key="k" type="button" :class="['flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold', filterTingkat === k ? 'bg-indigo-600 text-white' : k ? TINGKAT[k].kelas : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300']" @click="filterTingkat = k">
          <Ikon v-if="k" :nama="TINGKAT[k].ikon" :ukuran="12" /> {{ k ? TINGKAT[k].label : 'Semua' }} <b v-if="k">{{ r.hitung[k] }}</b></button>
        <button v-if="r.kunciBaru.size" type="button" :class="['flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold', hanyaBaru ? 'bg-fuchsia-600 text-white' : 'bg-fuchsia-100 text-fuchsia-700 dark:bg-fuchsia-950/50 dark:text-fuchsia-300']" @click="hanyaBaru = !hanyaBaru"><Ikon nama="Sparkles" :ukuran="12" /> Baru {{ r.kunciBaru.size }}</button>
        <button v-if="r.hitung.kecuali" type="button" :class="['flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold', hanyaKecuali ? 'bg-slate-700 text-white' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300']" @click="hanyaKecuali = !hanyaKecuali"><Ikon nama="Ban" :ukuran="12" /> Dikecualikan {{ r.hitung.kecuali }}</button>
        <label class="ml-auto flex items-center gap-1.5 text-xs"><input v-model="sembunyikan" type="checkbox" class="h-4 w-4 accent-indigo-600" /> Sembunyikan yang selesai/dikecualikan ({{ r.hitung.selesai + r.hitung.kecuali }})</label>
      </div>
    </div>
    <p v-if="!temuan.length" class="kartu flex items-center gap-2 p-5 text-sm text-emerald-700 dark:text-emerald-300"><Ikon nama="CircleCheck" :ukuran="18" /> Tidak ada temuan untuk pilihan ini.</p>
    <article v-for="t in temuan.slice(0, batas)" :key="t.kunci" :class="['kartu border-l-4 p-3', TINGKAT[t.tingkat].garis, (r.selesai.has(t.kunci) || r.kecuali.has(t.kunci)) && 'opacity-70']">
      <div class="flex items-start gap-2.5">
        <button type="button" class="mt-0.5 shrink-0 text-slate-400 hover:text-emerald-600" :aria-label="r.selesai.has(t.kunci) ? 'Tandai belum diperbaiki' : 'Tandai sudah diperbaiki'" :title="r.selesai.has(t.kunci) ? 'Sudah diperbaiki' : 'Tandai sudah diperbaiki'" @click="r.alihSelesai(t)">
          <Ikon :nama="r.selesai.has(t.kunci) ? 'SquareCheckBig' : 'Square'" :ukuran="19" :class="r.selesai.has(t.kunci) && 'text-emerald-600'" /></button>
        <div class="min-w-0 flex-1 space-y-1">
          <div class="flex flex-wrap items-center gap-1.5 text-[11px]">
            <span :class="['lencana', TINGKAT[t.tingkat].kelas]"><Ikon :nama="TINGKAT[t.tingkat].ikon" :ukuran="11" /> {{ TINGKAT[t.tingkat].label }}</span>
            <span :class="['flex items-center gap-1 font-semibold', PASANGAN[t.pasangan]?.kelas]"><Ikon :nama="PASANGAN[t.pasangan]?.ikon || 'Info'" :ukuran="12" /> {{ PASANGAN[t.pasangan]?.label || t.pasangan }}</span>
            <span v-if="r.kunciBaru.has(t.kunci)" class="lencana bg-fuchsia-100 text-fuchsia-700 dark:bg-fuchsia-950/50 dark:text-fuchsia-300"><Ikon nama="Sparkles" :ukuran="11" /> Baru</span>
            <span v-if="t.tanggal" class="text-slate-500">{{ tglPendek(t.tanggal) }}</span>
            <b v-if="t.nilai" class="angka ml-auto text-slate-700 dark:text-slate-200">{{ rupiah(Math.abs(t.nilai)) }}</b>
          </div>
          <p :class="['text-sm', r.selesai.has(t.kunci) && 'line-through']">{{ t.pesan }}</p>
          <p v-if="t.saran" class="flex gap-1.5 text-xs text-indigo-800 dark:text-indigo-200"><Ikon nama="Wrench" :ukuran="13" class="mt-0.5 shrink-0" /> {{ t.saran }}</p>
          <div v-if="r.tautan(t).length" class="flex flex-wrap items-center gap-1.5 text-[11px]">
            <span class="flex items-center gap-1 font-semibold text-slate-500"><Ikon nama="Link2" :ukuran="12" /> Di SIBOS:</span>
            <RouterLink v-for="x in r.tautan(t)" :key="x.id" :to="`/belanja/lihat/${x.id}`" class="flex max-w-[18rem] items-center gap-1 rounded-lg bg-indigo-50 px-2 py-0.5 font-semibold text-indigo-700 hover:bg-indigo-100 dark:bg-indigo-950/40 dark:text-indigo-300" :title="x.lewat === 'nilai' ? 'Ditemukan dari nilai & tanggal' : 'Ditemukan dari nomor BNU'">
              <Ikon nama="ShoppingCart" :ukuran="11" class="shrink-0" /><span class="truncate">{{ x.nama }}</span><span v-if="x.bukti.length" class="shrink-0 text-indigo-500">· {{ x.bukti.join(', ') }}</span><span class="angka shrink-0 text-indigo-500">· {{ rupiah(x.bruto) }}</span>
              <Ikon v-if="x.status !== 'lunas'" nama="Hourglass" :ukuran="11" class="shrink-0 text-amber-500" :title="'Status: ' + x.status" /></RouterLink>
          </div>
          <p v-if="r.kecuali.has(t.kunci)" class="flex flex-wrap items-center gap-1.5 rounded-lg bg-slate-100 px-2 py-1 text-xs dark:bg-slate-800">
            <Ikon nama="Ban" :ukuran="13" class="text-slate-500" /><b>Dikecualikan:</b> {{ r.kecuali.get(t.kunci).alasan }}
            <button v-if="auth.isAdmin" type="button" class="ml-auto font-semibold text-indigo-600 hover:underline" @click="r.batalKecuali(t.kunci)">Batalkan</button></p>
          <div v-else-if="isiAlasan[t.kunci] !== undefined" class="flex flex-wrap items-center gap-1.5">
            <input v-model="isiAlasan[t.kunci]" class="masukan min-w-[12rem] flex-1 py-1 text-xs" placeholder="Alasan, mis. sesuai arahan pengawas / memang begitu di aplikasi" aria-label="Alasan pengecualian" @keyup.enter="simpanKecuali(t)" />
            <button type="button" class="tombol-utama py-1 text-xs" @click="simpanKecuali(t)"><Ikon nama="Save" :ukuran="13" /> Simpan</button>
            <button type="button" class="tombol-garis py-1 text-xs" @click="batalIsi(t.kunci)">Batal</button>
          </div>
          <button v-else-if="auth.isAdmin && !r.selesai.has(t.kunci)" type="button" class="flex items-center gap-1 text-[11px] font-semibold text-slate-400 hover:text-slate-700 dark:hover:text-slate-200" @click="mulaiKecuali(t)"><Ikon nama="Ban" :ukuran="12" /> Kecualikan (bukan kesalahan)</button>
          <template v-if="t.rincian?.length && t.rincian[0].teks">
            <button type="button" class="flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-indigo-600" @click="alihBuka(t.kunci)"><Ikon :nama="buka.has(t.kunci) ? 'ChevronUp' : 'ChevronDown'" :ukuran="13" /> {{ buka.has(t.kunci) ? 'Tutup' : `Lihat ${t.rincian.length} rincian` }}</button>
            <ul v-if="buka.has(t.kunci)" class="max-h-64 space-y-0.5 overflow-y-auto rounded-lg bg-slate-50 p-2 text-xs dark:bg-slate-800/60">
              <li v-for="(x, i) in t.rincian" :key="i" class="flex gap-2"><span class="w-6 shrink-0 text-right text-slate-400">{{ i + 1 }}.</span><span class="min-w-0 flex-1">{{ x.teks }}</span></li>
            </ul>
          </template>
        </div>
      </div>
    </article>
    <button v-if="temuan.length > batas" type="button" class="tombol-garis w-full justify-center" @click="batas += 60"><Ikon nama="ChevronDown" :ukuran="16" /> Tampilkan lagi ({{ temuan.length - batas }} tersisa)</button>
  </section>
</template>
