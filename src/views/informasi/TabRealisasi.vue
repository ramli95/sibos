<script setup>
// Papan Informasi → Tabel Realisasi & Rencana: per SNP atau komponen BOSP; realisasi tahun berjalan/sebelumnya
// dan/atau rencana tahun berjalan/berikutnya, per tahap, dengan persentase dari total. Angka dihitung dari SIBOS
// (belanja lunas & RKAS versi berlaku); tahun tanpa data di SIBOS (mis. sebelum memakai SIBOS) dapat diisi manual.
import { ref, reactive, computed, watch, onMounted } from 'vue'
import { useAuth } from '@/stores/auth'
import { useNotifikasi } from '@/stores/notifikasi'
import { muatDaftarBelanja } from '@/services/belanja'
import { muatDaftarVersi, muatUraian } from '@/services/rkas'
import { muatSatu, simpanSatu } from '@/services/catatan'
import { tanggalRealisasi } from '@/utils/belanja'
import { NAMA_KODE_ARKAS, KOMPONEN_ARKAS } from '@/config/kodeArkas'
import { rupiah, keIso, tanggalPanjang } from '@/utils/format'
import { eksporExcel } from '@/utils/excel'
import Ikon from '@/components/Ikon.vue'
import InputAngka from '@/components/InputAngka.vue'
import CetakSurat from '@/components/cetak/CetakSurat.vue'
import DokRealisasiRencana from '@/components/cetak/DokRealisasiRencana.vue'

const props = defineProps({ tahun: { type: [Number, String], required: true } })
const auth = useAuth()
const notif = useNotifikasi()
const th = computed(() => Number(props.tahun))
const opsi = reactive({ mode: 'snp', isi: 'gabung', pasangan: 'lalu', persen: true, kop: true, kota: 'Makassar', tanggal: keIso() })
// pasangan: 'lalu' = realisasi tahun lalu + rencana tahun ini; 'kini' = realisasi tahun ini + rencana tahun depan; 'sama' = realisasi & rencana tahun ini
const thR = computed(() => (opsi.pasangan === 'kini' || opsi.pasangan === 'sama' ? th.value : th.value - 1))
const thP = computed(() => (opsi.pasangan === 'kini' ? th.value + 1 : th.value))

const SNP = Object.fromEntries(['01', '02', '03', '04', '05', '06', '07', '08'].map((k) => [k, NAMA_KODE_ARKAS[k]]))
const NAMA_SNP_PAPAN = { '01': 'Pengembangan Standar Kompetensi Lulusan', '02': 'Pengembangan Standar Isi', '03': 'Pengembangan Standar Proses', '04': 'Pengembangan Pendidik dan Tenaga Kependidikan', '05': 'Pengembangan Sarana dan Prasarana Sekolah', '06': 'Standar Pengelolaan', '07': 'Pengembangan Standar Pembiayaan', '08': 'Pengembangan dan Implementasi Sistem Penilaian' }
const kunciKelompok = (kode) => { const p = String(kode || '').split('.'); return opsi.mode === 'snp' ? (p[0] || '').padStart(2, '0') : (p[1] || '').padStart(2, '0') }
const namaKelompok = (k) => (opsi.mode === 'snp' ? NAMA_SNP_PAPAN[k] || SNP[k] || k : KOMPONEN_ARKAS[k]?.nama || k)
const daftarKunci = computed(() => (opsi.mode === 'snp' ? Object.keys(NAMA_SNP_PAPAN) : Object.keys(KOMPONEN_ARKAS)))

const sumber = reactive({}) // tahun → { realisasi: { kunci: [t1, t2] }, rencana: {...}, adaR, adaP }
const memuat = ref(false)
async function hitungTahun(t) {
  if (sumber[t]) return
  const [bel, versi] = await Promise.all([muatDaftarBelanja(t).catch(() => []), muatDaftarVersi(t).catch(() => [])])
  const berlaku = versi.find((v) => v.berlaku) || versi.filter((v) => !v.draf).slice(-1)[0]
  const uraian = berlaku ? await muatUraian(berlaku.id).catch(() => []) : []
  sumber[t] = { belanja: bel.filter((b) => b.status === 'lunas'), uraian, adaR: bel.some((b) => b.status === 'lunas'), adaP: uraian.length > 0 }
}
const manual = reactive({}) // `${tahun}` → { realisasi: { snp: {k:[t1,t2]}, komponen: {...} }, rencana: {...} }
async function muatManual(t) { if (manual[t] !== undefined) return; manual[t] = (await muatSatu('sekolah', `papan_manual_${t}`).catch(() => null)) || { realisasi: { snp: {}, komponen: {} }, rencana: { snp: {}, komponen: {} } } }
async function muatSemua() {
  memuat.value = true
  try { await Promise.all([hitungTahun(thR.value), hitungTahun(thP.value), muatManual(thR.value), muatManual(thP.value)]) } finally { memuat.value = false }
}
onMounted(muatSemua)
watch([thR, thP], muatSemua)

function realisasiDari(t) {
  const m = {}
  ;(sumber[t]?.belanja || []).forEach((b) => {
    const bl = Number(String(tanggalRealisasi(b)).slice(5, 7))
    const tahap = b.tahap ? Number(b.tahap) : bl && bl <= 6 ? 1 : 2
    ;(b.item || []).forEach((i) => { const k = kunciKelompok(i.kode_kegiatan); if (!k || k === '00') return; (m[k] ||= [0, 0])[tahap - 1] += i.jumlah || 0 })
  })
  return m
}
function rencanaDari(t) {
  const m = {}
  ;(sumber[t]?.uraian || []).forEach((u) => {
    const k = kunciKelompok(u.kode_kegiatan); if (!k || k === '00') return
    const t1 = Array.isArray(u.bulan) ? u.bulan.slice(0, 6).reduce((s, x) => s + x, 0) : u.tahap1 ?? 0
    const t2 = Array.isArray(u.bulan) ? u.bulan.slice(6).reduce((s, x) => s + x, 0) : u.tahap2 ?? (u.jumlah || 0) - t1
    ;(m[k] ||= [0, 0])[0] += t1; m[k][1] += t2
  })
  return m
}
const pakaiManualR = computed(() => !sumber[thR.value]?.adaR)
const pakaiManualP = computed(() => !sumber[thP.value]?.adaP)
const baris = computed(() => {
  const R = pakaiManualR.value ? manual[thR.value]?.realisasi?.[opsi.mode] || {} : realisasiDari(thR.value)
  const P = pakaiManualP.value ? manual[thP.value]?.rencana?.[opsi.mode] || {} : rencanaDari(thP.value)
  return daftarKunci.value.map((k) => ({ kunci: k, nama: namaKelompok(k), r1: Number(R[k]?.[0]) || 0, r2: Number(R[k]?.[1]) || 0, p1: Number(P[k]?.[0]) || 0, p2: Number(P[k]?.[1]) || 0 }))
    .filter((x) => opsi.mode === 'snp' || x.r1 + x.r2 + x.p1 + x.p2 > 0)
})
const j = (f) => baris.value.reduce((s, x) => s + f(x), 0)
const tot = computed(() => ({ r: j((x) => x.r1 + x.r2), p: j((x) => x.p1 + x.p2) }))
const pct = (n, t) => (t ? `${((n / t) * 100).toFixed(1).replace('.', ',')}%` : '-')

/* Isian manual (tahun tanpa data SIBOS) */
const isiManual = ref(null) // 'realisasi' | 'rencana'
function nilaiManual(jenis, k, i) { const t = jenis === 'realisasi' ? thR.value : thP.value; return manual[t]?.[jenis]?.[opsi.mode]?.[k]?.[i] || 0 }
function setManual(jenis, k, i, v) {
  const t = jenis === 'realisasi' ? thR.value : thP.value
  const m = manual[t] ||= { realisasi: { snp: {}, komponen: {} }, rencana: { snp: {}, komponen: {} } }
  const o = ((m[jenis] ||= {})[opsi.mode] ||= {})
  ;(o[k] ||= [0, 0])[i] = Number(v) || 0
}
async function simpanManual() {
  try {
    const t = isiManual.value === 'realisasi' ? thR.value : thP.value
    await simpanSatu('sekolah', `papan_manual_${t}`, JSON.parse(JSON.stringify(manual[t])), `Mengisi tabel ${isiManual.value} manual tahun ${t}`)
    notif.kabari('Angka manual disimpan.'); isiManual.value = null
  } catch (e) { notif.kabari(e.message, 'galat') }
}

const cetak = ref(false)
async function excel() {
  try {
    await eksporExcel({
      judul: `Realisasi dan Rencana Penggunaan Dana BOSP ${thR.value}/${thP.value}`, namaBerkas: `Realisasi dan Rencana BOSP ${thR.value}-${thP.value}`, baris: baris.value,
      kolom: [{ judul: opsi.mode === 'snp' ? 'Standar' : 'Komponen', lebar: 46, nilai: (x) => x.nama },
        ...(opsi.isi !== 'rencana' ? [{ judul: `Realisasi ${thR.value} Tahap 1`, lebar: 16, jenis: 'uang', nilai: (x) => x.r1 }, { judul: 'Tahap 2', lebar: 16, jenis: 'uang', nilai: (x) => x.r2 }, { judul: 'Jumlah', lebar: 16, jenis: 'uang', nilai: (x) => x.r1 + x.r2 }] : []),
        ...(opsi.isi !== 'realisasi' ? [{ judul: `Rencana ${thP.value} Tahap 1`, lebar: 16, jenis: 'uang', nilai: (x) => x.p1 }, { judul: 'Tahap 2', lebar: 16, jenis: 'uang', nilai: (x) => x.p2 }, { judul: 'Jumlah', lebar: 16, jenis: 'uang', nilai: (x) => x.p1 + x.p2 }] : [])],
    })
  } catch (e) { notif.kabari(e.message, 'galat') }
}
const BULAN_TEKS = (iso) => tanggalPanjang(iso)
</script>

<template>
  <div class="space-y-5">
    <section class="kartu space-y-3 p-4 sm:p-5">
      <h2 class="flex items-center gap-2 font-bold"><span class="grid h-8 w-8 place-items-center rounded-lg ikon-chip-tosca"><Ikon nama="Table2" :ukuran="17" /></span> Tabel realisasi &amp; rencana penggunaan dana</h2>
      <div class="flex flex-wrap gap-2">
        <div class="flex rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
          <button v-for="[k, l] in [['snp', 'Per SNP'], ['komponen', 'Per komponen BOS']]" :key="k" type="button" :class="['rounded-lg px-3 py-1.5 text-sm font-semibold', opsi.mode === k ? 'bg-white text-biru shadow dark:bg-slate-900 dark:text-blue-300' : 'text-slate-600 dark:text-slate-300']" @click="opsi.mode = k">{{ l }}</button>
        </div>
        <div class="flex rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
          <button v-for="[k, l] in [['gabung', 'Realisasi + rencana'], ['realisasi', 'Realisasi saja'], ['rencana', 'Rencana saja']]" :key="k" type="button" :class="['rounded-lg px-3 py-1.5 text-sm font-semibold', opsi.isi === k ? 'bg-white text-[#1c8a79] shadow dark:bg-slate-900 dark:text-teal-300' : 'text-slate-600 dark:text-slate-300']" @click="opsi.isi = k">{{ l }}</button>
        </div>
        <select v-model="opsi.pasangan" class="masukan w-auto py-2" aria-label="Pasangan tahun">
          <option value="lalu">Realisasi {{ th - 1 }} · rencana {{ th }}</option>
          <option value="sama">Realisasi {{ th }} · rencana {{ th }}</option>
          <option value="kini">Realisasi {{ th }} · rencana {{ th + 1 }}</option>
        </select>
        <label class="flex items-center gap-2 rounded-xl px-2 text-sm"><input v-model="opsi.persen" type="checkbox" class="h-4 w-4 accent-biru" /> Persentase</label>
        <label class="flex items-center gap-2 rounded-xl px-2 text-sm"><input v-model="opsi.kop" type="checkbox" class="h-4 w-4 accent-biru" /> Kop sekolah</label>
      </div>
      <div v-if="!memuat && ((opsi.isi !== 'rencana' && pakaiManualR) || (opsi.isi !== 'realisasi' && pakaiManualP))" class="flex flex-wrap items-center gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950/40 dark:text-amber-100">
        <Ikon nama="Info" :ukuran="16" />
        <span class="min-w-0 flex-1">
          <template v-if="opsi.isi !== 'rencana' && pakaiManualR">Realisasi {{ thR }} belum ada di SIBOS. </template>
          <template v-if="opsi.isi !== 'realisasi' && pakaiManualP">RKAS {{ thP }} belum ada di SIBOS. </template>Angkanya bisa diisi manual.</span>
        <button v-if="opsi.isi !== 'rencana' && pakaiManualR" class="tombol-garis bg-white py-1.5 text-xs dark:bg-slate-900" @click="isiManual = 'realisasi'"><Ikon nama="Pencil" :ukuran="14" /> Realisasi {{ thR }}</button>
        <button v-if="opsi.isi !== 'realisasi' && pakaiManualP" class="tombol-garis bg-white py-1.5 text-xs dark:bg-slate-900" @click="isiManual = 'rencana'"><Ikon nama="Pencil" :ukuran="14" /> Rencana {{ thP }}</button>
      </div>
    </section>

    <section class="kartu overflow-x-auto">
      <div v-if="memuat" class="p-8 text-center text-sm text-slate-500"><Ikon nama="RefreshCw" class="inline animate-spin" /> Menghitung…</div>
      <table v-else class="w-full min-w-[640px] text-sm">
        <thead class="bg-slate-50 text-xs uppercase text-slate-500 dark:bg-slate-800/60">
          <tr><th class="px-3 py-2 text-left" rowspan="2">{{ opsi.mode === 'snp' ? 'Standar' : 'Komponen' }}</th>
            <th v-if="opsi.isi !== 'rencana'" class="border-l border-slate-200 px-3 py-1.5 text-center dark:border-slate-700" :colspan="opsi.persen ? 4 : 3">Realisasi {{ thR }}</th>
            <th v-if="opsi.isi !== 'realisasi'" class="border-l border-slate-200 px-3 py-1.5 text-center dark:border-slate-700" :colspan="opsi.persen ? 4 : 3">Rencana {{ thP }}</th></tr>
          <tr>
            <template v-if="opsi.isi !== 'rencana'"><th class="border-l border-slate-200 px-3 py-1.5 text-right dark:border-slate-700">Tahap 1</th><th class="px-3 py-1.5 text-right">Tahap 2</th><th class="px-3 py-1.5 text-right">Jumlah</th><th v-if="opsi.persen" class="px-3 py-1.5 text-right">%</th></template>
            <template v-if="opsi.isi !== 'realisasi'"><th class="border-l border-slate-200 px-3 py-1.5 text-right dark:border-slate-700">Tahap 1</th><th class="px-3 py-1.5 text-right">Tahap 2</th><th class="px-3 py-1.5 text-right">Jumlah</th><th v-if="opsi.persen" class="px-3 py-1.5 text-right">%</th></template>
          </tr>
        </thead>
        <tbody class="divide-y divide-slate-100 dark:divide-slate-800">
          <tr v-for="x in baris" :key="x.kunci">
            <td class="px-3 py-2">{{ x.nama }}</td>
            <template v-if="opsi.isi !== 'rencana'"><td class="angka border-l border-slate-100 px-3 py-2 text-right dark:border-slate-800">{{ rupiah(x.r1, { tanpaRp: true }) }}</td><td class="angka px-3 py-2 text-right">{{ rupiah(x.r2, { tanpaRp: true }) }}</td><td class="angka px-3 py-2 text-right font-bold">{{ rupiah(x.r1 + x.r2, { tanpaRp: true }) }}</td><td v-if="opsi.persen" class="angka px-3 py-2 text-right text-biru">{{ pct(x.r1 + x.r2, tot.r) }}</td></template>
            <template v-if="opsi.isi !== 'realisasi'"><td class="angka border-l border-slate-100 px-3 py-2 text-right dark:border-slate-800">{{ rupiah(x.p1, { tanpaRp: true }) }}</td><td class="angka px-3 py-2 text-right">{{ rupiah(x.p2, { tanpaRp: true }) }}</td><td class="angka px-3 py-2 text-right font-bold">{{ rupiah(x.p1 + x.p2, { tanpaRp: true }) }}</td><td v-if="opsi.persen" class="angka px-3 py-2 text-right text-[#1c8a79]">{{ pct(x.p1 + x.p2, tot.p) }}</td></template>
          </tr>
          <tr class="bg-slate-50 font-bold dark:bg-slate-800/50"><td class="px-3 py-2">Jumlah</td>
            <template v-if="opsi.isi !== 'rencana'"><td class="angka border-l border-slate-100 px-3 py-2 text-right dark:border-slate-800">{{ rupiah(j((x) => x.r1), { tanpaRp: true }) }}</td><td class="angka px-3 py-2 text-right">{{ rupiah(j((x) => x.r2), { tanpaRp: true }) }}</td><td class="angka px-3 py-2 text-right">{{ rupiah(tot.r, { tanpaRp: true }) }}</td><td v-if="opsi.persen" class="px-3 py-2 text-right">100%</td></template>
            <template v-if="opsi.isi !== 'realisasi'"><td class="angka border-l border-slate-100 px-3 py-2 text-right dark:border-slate-800">{{ rupiah(j((x) => x.p1), { tanpaRp: true }) }}</td><td class="angka px-3 py-2 text-right">{{ rupiah(j((x) => x.p2), { tanpaRp: true }) }}</td><td class="angka px-3 py-2 text-right">{{ rupiah(tot.p, { tanpaRp: true }) }}</td><td v-if="opsi.persen" class="px-3 py-2 text-right">100%</td></template>
          </tr>
        </tbody>
      </table>
    </section>

    <div class="bilah-melayang sticky bottom-20 z-10 flex flex-wrap items-center justify-end gap-2 p-3 lg:bottom-4">
      <input v-model="opsi.tanggal" type="date" class="masukan w-auto py-2" aria-label="Tanggal tanda tangan" />
      <button class="tombol-garis bg-white dark:bg-slate-900" @click="excel"><Ikon nama="FileSpreadsheet" :ukuran="17" class="text-emerald-600" /> Excel</button>
      <button class="tombol-simpan" @click="cetak = true"><Ikon nama="ScanEye" :ukuran="17" /> Preview F4</button>
    </div>

    <!-- Isian manual -->
    <Teleport to="body">
      <div v-if="isiManual" class="fixed inset-0 z-[70] grid place-items-end bg-slate-900/45 sm:place-items-center sm:p-4" @click.self="isiManual = null">
        <div class="max-h-[92dvh] w-full max-w-2xl overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl dark:bg-slate-900">
          <h3 class="mb-3 font-bold">Isi manual {{ isiManual }} {{ isiManual === 'realisasi' ? thR : thP }} ({{ opsi.mode === 'snp' ? 'per SNP' : 'per komponen' }})</h3>
          <div v-for="k in daftarKunci" :key="k" class="grid items-center gap-2 border-b border-slate-100 py-2 sm:grid-cols-[1fr_9rem_9rem] dark:border-slate-800">
            <span class="text-sm">{{ namaKelompok(k) }}</span>
            <InputAngka :model-value="nilaiManual(isiManual, k, 0)" class="masukan angka py-1.5" placeholder="Tahap 1" :aria-label="`Tahap 1 ${namaKelompok(k)}`" @update:model-value="setManual(isiManual, k, 0, $event)" />
            <InputAngka :model-value="nilaiManual(isiManual, k, 1)" class="masukan angka py-1.5" placeholder="Tahap 2" :aria-label="`Tahap 2 ${namaKelompok(k)}`" @update:model-value="setManual(isiManual, k, 1, $event)" />
          </div>
          <div class="mt-4 flex justify-end gap-2"><button class="tombol-garis" @click="isiManual = null">Tutup</button><button v-if="auth.isAdmin" class="tombol-simpan" @click="simpanManual"><Ikon nama="Save" :ukuran="16" /> Simpan</button></div>
        </div>
      </div>
    </Teleport>

    <CetakSurat v-if="cetak" :judul="`Realisasi dan Rencana Dana BOSP ${thR}/${thP}`" :orientasi="opsi.isi === 'gabung' ? 'landscape' : 'portrait'" ganti-orientasi @tutup="cetak = false">
      <template #default="{ profil, pejabat }"><DokRealisasiRencana :profil="profil" :baris="baris"
        :opsi="{ ...opsi, thR, thP, tanggalTeks: BULAN_TEKS(opsi.tanggal) }" :ks="pejabat('kepala_sekolah', opsi.tanggal)" :bendahara="pejabat('bendahara_bosp', opsi.tanggal)" /></template>
    </CetakSurat>
  </div>
</template>
