<script setup>
// Rapor Pendidikan & PBD: impor Excel Rapor Pendidikan → ringkasan capaian, rekomendasi prioritas,
// RKJP (Rencana Kerja Jangka Pendek), dan Lembar Kerja ARKAS. Baris Lembar Kerja ARKAS yang lengkap
// (kegiatan, rekening, uraian, harga, bulan) muncul sebagai usulan di tab Perubahan untuk dimasukkan ke draf.
import { ref, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { useRkas } from '@/stores/rkas'
import { useAuth } from '@/stores/auth'
import { useNotifikasi } from '@/stores/notifikasi'
import { muatDaftarRapor, bacaRaporExcel, simpanImporRapor, simpanLembarPbd, eksporLembarPbd, tingkatCapaian, arahPerubahan } from '@/services/raporPendidikan'
import { muatProfilSekolah } from '@/services/cetak'
import { NAMA_REKENING } from '@/services/rkas'
import { rupiah, NAMA_BULAN } from '@/utils/format'
import Ikon from '@/components/Ikon.vue'
import Laci from '@/components/Laci.vue'
import InputAngka from '@/components/InputAngka.vue'
import CetakTabelRkas from './CetakTabelRkas.vue'
import { konfirmasi } from '@/utils/konfirmasi'

const rkas = useRkas()
const auth = useAuth()
const notif = useNotifikasi()
const router = useRouter()

const daftar = ref([])
const idAktif = ref('')
const memuat = ref(true)
const rapor = computed(() => daftar.value.find((r) => String(r.tahun) === idAktif.value) || null)
onMounted(async () => {
  try { daftar.value = await muatDaftarRapor(); idAktif.value = daftar.value[0] ? String(daftar.value[0].tahun) : '' }
  catch (e) { notif.kabari('Data Rapor Pendidikan belum bisa dibaca: ' + e.message, 'galat') } finally { memuat.value = false }
})

/* ---------- Impor ---------- */
const masukan = ref(null)
const mengimpor = ref(false)
async function impor(e) {
  const f = e.target.files?.[0]; e.target.value = ''
  if (!f) return
  mengimpor.value = true
  try {
    const hasil = await simpanImporRapor(await bacaRaporExcel(f))
    daftar.value = [hasil, ...daftar.value.filter((r) => r.tahun !== hasil.tahun)].sort((a, b) => b.tahun - a.tahun)
    idAktif.value = String(hasil.tahun)
    notif.kabari(`Rapor Pendidikan tahun data ${hasil.tahun} diimpor: ${hasil.indikator.length} indikator, ${hasil.prioritas.length} rekomendasi prioritas.`, 'sukses')
  } catch (err) {
    notif.kabari(/izin|permission|denied|ditolak|rls/i.test(err.message) ? 'Database belum mengizinkan data Rapor Pendidikan. Jalankan berkas SQL izin rapor_pendidikan di Supabase terlebih dahulu.' : err.message, 'galat')
  } finally { mengimpor.value = false }
}

/* ---------- Bagian ---------- */
const BAGIAN = [
  { k: 'ringkasan', j: 'Capaian', ikon: 'Gauge' }, { k: 'prioritas', j: 'Rekomendasi', ikon: 'Lightbulb' },
  { k: 'rkjp', j: 'RKJP', ikon: 'ClipboardList' }, { k: 'arkas', j: 'Lembar Kerja ARKAS', ikon: 'Wallet' },
]
const bagian = ref('ringkasan')
const WARNA = {
  baik: { lencana: 'bg-emerald-600 text-white', kartu: 'border-emerald-200 bg-emerald-50/70 dark:border-emerald-400/25 dark:bg-emerald-400/[0.07]' },
  sedang: { lencana: 'bg-amber-500 text-white', kartu: 'border-amber-200 bg-amber-50/70 dark:border-amber-400/25 dark:bg-amber-400/[0.07]' },
  kurang: { lencana: 'bg-rose-600 text-white', kartu: 'border-rose-200 bg-rose-50/70 dark:border-rose-400/25 dark:bg-rose-400/[0.07]' },
  lain: { lencana: 'bg-slate-500 text-white', kartu: 'border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-800/40' },
}
const UTAMA = ['A.1', 'A.2', 'A.3', 'D.1', 'D.4', 'D.8']
const utama = computed(() => (rapor.value?.indikator || []).filter((x) => UTAMA.includes(x.kode)).sort((a, b) => UTAMA.indexOf(a.kode) - UTAMA.indexOf(b.kode)))
// Indikator yang perlu perhatian: capaian sedang/kurang atau skor turun (indikator & sub-indikator bernilai)
const saring = ref('perhatian')
const cari = ref('')
const indikatorTampil = computed(() => {
  const q = cari.value.trim().toLowerCase()
  return (rapor.value?.indikator || []).filter((x) => !x.kode.endsWith('.skor')).filter((x) => {
    if (q && !`${x.kode} ${x.nama}`.toLowerCase().includes(q)) return false
    if (saring.value === 'utama') return x.kode.split('.').length === 2
    if (saring.value === 'perhatian') return ['sedang', 'kurang'].includes(tingkatCapaian(x.capaian)) || arahPerubahan(x.perubahan) === 'turun'
    return true
  })
})
const jumlahPerhatian = computed(() => (rapor.value?.indikator || []).filter((x) => !x.kode.endsWith('.skor') && (['sedang', 'kurang'].includes(tingkatCapaian(x.capaian)) || arahPerubahan(x.perubahan) === 'turun')).length)
const ringkas = (s = '', n = 220) => (s.length > n ? s.slice(0, n - 1) + '…' : s)
const kegiatanArkas = (t = '') => t.split('\n').map((x) => x.replace(/^[-•]\s*/, '').trim()).filter((x) => x && !/^Kegiatan BOSP? Reguler$/i.test(x))
const bukaRek = ref(new Set())
function alihRek(no) { const s = new Set(bukaRek.value); s.has(no) ? s.delete(no) : s.add(no); bukaRek.value = s }
const sumberRek = ref('prioritas')
// Filter capaian rekomendasi (Baik, Sedang, Kurang, … sesuai label di Rapor Pendidikan)
const labelCapaian = (c = '') => c.split(' (')[0].trim() || 'Lainnya'
const saringCapaian = ref('')
const pilihanCapaian = computed(() => {
  const m = new Map()
  ;(rapor.value?.[sumberRek.value] || []).forEach((r) => { const l = labelCapaian(r.capaian); m.set(l, (m.get(l) || 0) + 1) })
  const urut = ['Kurang', 'Sedang', 'Cukup', 'Baik']
  return [...m.entries()].sort((a, b) => (urut.indexOf(a[0]) + 1 || 9) - (urut.indexOf(b[0]) + 1 || 9))
})
const rekomendasi = computed(() => (rapor.value?.[sumberRek.value] || []).filter((r) => !saringCapaian.value || labelCapaian(r.capaian) === saringCapaian.value))

// Pilihan identifikasi (indikator) & akar masalah (sub-indikator) untuk formulir RKJP
const pilihanIdentifikasi = computed(() => {
  const ind = (rapor.value?.indikator || []).filter((x) => x.kode.split('.').length === 2 && !x.kode.endsWith('.skor'))
  const perlu = (x) => ['sedang', 'kurang'].includes(tingkatCapaian(x.capaian)) || arahPerubahan(x.perubahan) === 'turun'
  return [...ind.filter(perlu), ...ind.filter((x) => !perlu(x))].map((x) => ({ nilai: `${x.kode} ${x.nama}`, label: `${x.kode} ${x.nama} — ${labelCapaian(x.capaian)}${perlu(x) ? ' ⚠' : ''}`, kode: x.kode }))
})
const pilihanAkar = computed(() => {
  const kode = (formRkjp.value?.identifikasi || '').split(' ')[0]
  const sub = (rapor.value?.indikator || []).filter((x) => kode && x.kode.startsWith(kode + '.') && !x.kode.endsWith('.skor'))
  const dariRek = [...(rapor.value?.prioritas || []), ...(rapor.value?.keseluruhan || [])].filter((r) => r.identifikasi.startsWith(kode + ' ')).map((r) => r.akar2)
  const nilai = [...new Set([...sub.map((x) => `${x.kode} ${x.nama}`), ...dariRek].filter(Boolean))]
  return nilai.map((v) => { const x = sub.find((s) => v.startsWith(s.kode + ' ')); return { nilai: v, label: x?.capaian ? `${v} — ${labelCapaian(x.capaian)}` : v } })
})
const tambahKini = (daftar, v) => (v && !daftar.some((x) => x.nilai === v) ? [{ nilai: v, label: v }, ...daftar] : daftar)

/* ---------- RKJP & Lembar Kerja ARKAS ---------- */
const idBaru = () => Math.random().toString(36).slice(2, 10)
const menyimpan = ref(false)
async function simpanLembar(rkjp, arkas, ket) {
  menyimpan.value = true
  try { await simpanLembarPbd(rapor.value, { rkjp, arkas }, ket); return true }
  catch (e) { notif.kabari(/izin|permission|denied|ditolak/i.test(e.message) ? 'Database belum mengizinkan data Rapor Pendidikan. Jalankan berkas SQL izin terlebih dahulu.' : e.message, 'galat'); return false }
  finally { menyimpan.value = false }
}
const sudahDiRkjp = (r) => (rapor.value?.rkjp || []).some((x) => x.sumber === `${sumberRek.value}:${r.no}`)
async function keRkjp(r) {
  const baris = { id: idBaru(), sumber: `${sumberRek.value}:${r.no}`, identifikasi: r.identifikasi, akar: r.akar2 || r.akar1, benahi: r.benahi, implementasi: '', biaya: true, saran_arkas: kegiatanArkas(r.arkas) }
  if (await simpanLembar([...(rapor.value.rkjp || []), baris], rapor.value.arkas || [], `RKJP ${rapor.value.tahun}: menambah "${r.identifikasi} – ${baris.akar}"`)) {
    notif.kabari('Ditambahkan ke RKJP. Lengkapi penjelasan implementasinya.', 'sukses'); bagian.value = 'rkjp'; ubahRkjp(baris)
  }
}

const formRkjp = ref(null)
function ubahRkjp(b = null) { formRkjp.value = b ? { ...b } : { id: idBaru(), identifikasi: '', akar: '', benahi: '', implementasi: '', biaya: false } }
async function simpanRkjp() {
  const f = formRkjp.value
  if (!f.identifikasi.trim() || !f.benahi.trim()) return notif.kabari('Isi identifikasi dan kegiatan benahi.', 'galat')
  const daf = [...(rapor.value.rkjp || [])]
  const i = daf.findIndex((x) => x.id === f.id)
  i >= 0 ? daf.splice(i, 1, f) : daf.push(f)
  if (await simpanLembar(daf, rapor.value.arkas || [], `RKJP ${rapor.value.tahun}: ${i >= 0 ? 'mengubah' : 'menambah'} "${f.benahi.slice(0, 60)}"`)) formRkjp.value = null
}
async function hapusRkjp(b) {
  if (!(await konfirmasi(`Hapus baris RKJP "${b.benahi.slice(0, 60)}"?`))) return
  await simpanLembar(rapor.value.rkjp.filter((x) => x.id !== b.id), (rapor.value.arkas || []).filter((x) => x.id_rkjp !== b.id), `RKJP ${rapor.value.tahun}: menghapus "${b.benahi.slice(0, 60)}"`)
}

// Lembar ARKAS
const daftarKeg = computed(() => {
  const peta = new Map()
  rkas.refKegiatan.filter((k) => k.kode.split('.').length === 3).forEach((k) => peta.set(k.kode, k.nama))
  rkas.uraian.forEach((u) => { if (!peta.has(u.kode_kegiatan)) peta.set(u.kode_kegiatan, rkas.nama.kegiatan(u.kode_kegiatan)) })
  return [...peta.entries()].map(([kode, nama]) => ({ kode, nama })).sort((a, b) => a.kode.localeCompare(b.kode, 'id', { numeric: true }))
})
const daftarRek = computed(() => {
  const peta = new Map()
  rkas.refRekening.forEach((r) => peta.set(r.kode, r.nama))
  rkas.uraian.forEach((u) => { if (!peta.has(u.kode_rekening)) peta.set(u.kode_rekening, rkas.nama.rekening(u.kode_rekening) || NAMA_REKENING[u.kode_rekening] || '') })
  return [...peta.entries()].map(([kode, nama]) => ({ kode, nama })).sort((a, b) => a.kode.localeCompare(b.kode, 'id', { numeric: true }))
})
const formArkas = ref(null)
function ubahArkas(b = null, dariRkjp = null) {
  formArkas.value = b ? { ...b, bulan: Array.isArray(b.bulan) ? b.bulan : [] }
    : { id: idBaru(), id_rkjp: dariRkjp?.id || '', benahi: dariRkjp?.benahi || '', implementasi: dariRkjp?.implementasi || '', kode_kegiatan: '', kode_rekening: '', uraian: '', bulan: [], volume: 1, satuan: '', harga: 0 }
}
const saranFormArkas = computed(() => (rapor.value?.rkjp || []).find((x) => x.id === formArkas.value?.id_rkjp)?.saran_arkas || [])
const lengkap = (b) => /^\d{2}\.\d{2}\.\d{2}$/.test(b.kode_kegiatan || '') && /^5\.\d\.\d{2}\.\d{2}\.\d{2}\.\d{4}$/.test(b.kode_rekening || '') && b.uraian?.trim() && Number(b.harga) > 0 && Number(b.volume) > 0 && b.satuan?.trim() && b.bulan?.length
const totalBaris = (b) => (Number(b.volume) || 0) * (Number(b.harga) || 0) * Math.max(1, b.bulan?.length || 1)
async function simpanArkas() {
  const f = formArkas.value
  if (!f.benahi.trim() || !f.uraian.trim()) return notif.kabari('Isi kegiatan benahi dan uraian.', 'galat')
  f.nama_kegiatan = f.kode_kegiatan ? rkas.nama.kegiatan(f.kode_kegiatan) : ''
  f.nama_bulan = (f.bulan || []).slice().sort((a, b) => a - b).map((i) => NAMA_BULAN[i]).join(', ')
  const daf = [...(rapor.value.arkas || [])]
  const i = daf.findIndex((x) => x.id === f.id)
  i >= 0 ? daf.splice(i, 1, f) : daf.push(f)
  if (await simpanLembar(rapor.value.rkjp || [], daf, `Lembar Kerja ARKAS ${rapor.value.tahun}: ${i >= 0 ? 'mengubah' : 'menambah'} "${f.uraian.slice(0, 60)}"`)) formArkas.value = null
}
async function hapusArkas(b) {
  if (!(await konfirmasi(`Hapus baris Lembar Kerja ARKAS "${b.uraian.slice(0, 60)}"?`))) return
  await simpanLembar(rapor.value.rkjp || [], rapor.value.arkas.filter((x) => x.id !== b.id), `Lembar Kerja ARKAS ${rapor.value.tahun}: menghapus "${b.uraian.slice(0, 60)}"`)
}
const alihBulan = (i) => { const s = new Set(formArkas.value.bulan); s.has(i) ? s.delete(i) : s.add(i); formArkas.value.bulan = [...s].sort((a, b) => a - b) }
const totalArkas = computed(() => (rapor.value?.arkas || []).reduce((s, b) => s + totalBaris(b), 0))
// Sudah masuk RKAS versi yang sedang dilihat?
const diRkas = (b) => rkas.uraian.some((u) => u.kode_kegiatan === b.kode_kegiatan && u.kode_rekening === b.kode_rekening && u.uraian.trim().toLowerCase() === b.uraian.trim().toLowerCase())

/* ---------- Cetak & Excel ---------- */
const cetak = ref(null)
function bukaCetak(jenis) {
  if (jenis === 'rkjp') cetak.value = {
    judul: 'Lembar Rencana Kerja Jangka Pendek (RKJP)', sub: `Rapor Pendidikan tahun data ${rapor.value.tahun}`,
    kolom: [{ judul: 'No', tengah: true, lebar: '0.9cm' }, { judul: 'Identifikasi', lebar: '4.5cm' }, { judul: 'Akar Masalah', lebar: '4.5cm' }, { judul: 'Kegiatan Benahi' }, { judul: 'Penjelasan Implementasi Kegiatan' }, { judul: 'Butuh Biaya?', tengah: true, lebar: '1.7cm' }],
    baris: (rapor.value.rkjp || []).map((b, i) => ({ sel: [i + 1 + '.', b.identifikasi, b.akar, b.benahi, b.implementasi, b.biaya ? 'Ya' : 'Tidak'] })),
  }
  else cetak.value = {
    judul: 'Lembar Kerja Rancangan ARKAS', sub: `Rapor Pendidikan tahun data ${rapor.value.tahun}`,
    kolom: [{ judul: 'No', tengah: true, lebar: '0.8cm' }, { judul: 'Kegiatan Benahi' }, { judul: 'Kegiatan ARKAS', lebar: '4.4cm' }, { judul: 'Uraian', lebar: '4cm' }, { judul: 'Bulan', lebar: '2.6cm' },
      { judul: 'Jumlah', kanan: true, lebar: '1.3cm' }, { judul: 'Satuan', lebar: '1.7cm' }, { judul: 'Harga Satuan', kanan: true, lebar: '2.2cm' }, { judul: 'Total', kanan: true, lebar: '2.4cm' }],
    baris: (rapor.value.arkas || []).map((b, i) => ({ sel: [i + 1 + '.', b.benahi, [b.kode_kegiatan, b.nama_kegiatan].filter(Boolean).join(' '), b.uraian, b.nama_bulan, String(b.volume), b.satuan, Number(b.harga) || 0, totalBaris(b)] })),
    jumlah: ['', '', '', '', '', '', '', 'Jumlah', totalArkas.value],
  }
}
async function excel() {
  try { const p = await muatProfilSekolah(); await eksporLembarPbd(rapor.value, { npsn: p.npsn || '40307324', namaSekolah: p.nama_arkas || 'UPT SPF SMP NEGERI 19 MAKASSAR' }) }
  catch (e) { notif.kabari(e.message, 'galat') }
}
</script>

<template>
  <div class="space-y-4">
    <!-- Kepala -->
    <div class="kepala-halaman nada-ungu flex flex-wrap items-center gap-3 p-4 sm:p-5">
      <span class="grid h-12 w-12 shrink-0 place-items-center rounded-2xl sorot-chip"><Ikon nama="Gauge" :ukuran="22" /></span>
      <div class="min-w-0 flex-1">
        <p class="text-xs font-semibold uppercase tracking-wider sorot-teks">Rapor Pendidikan &amp; Perencanaan Berbasis Data</p>
        <h2 class="text-lg font-bold">{{ rapor ? `Rapor Pendidikan tahun data ${rapor.tahun}` : 'Rapor Pendidikan' }}</h2>
        <p class="text-xs text-slate-500">{{ rapor ? `${rapor.sekolah} · diperbarui ${rapor.diperbarui || '-'} · rilis untuk perencanaan RKAS ${rapor.tahun + 1}` : 'Impor berkas Excel dari raporpendidikan.kemendikdasmen.go.id → Unduh → Unduh Rapor Pendidikan.' }}</p>
      </div>
      <select v-if="daftar.length > 1" v-model="idAktif" class="masukan w-auto" aria-label="Tahun data rapor"><option v-for="r in daftar" :key="r.tahun" :value="String(r.tahun)">Tahun data {{ r.tahun }}</option></select>
      <template v-if="auth.isAdmin">
        <input ref="masukan" type="file" accept=".xlsx" class="hidden" @change="impor" />
        <button class="tombol-utama" :disabled="mengimpor" @click="masukan.click()"><Ikon :nama="mengimpor ? 'RefreshCw' : 'FileUp'" :ukuran="17" :class="mengimpor && 'animate-spin'" /> {{ rapor ? 'Impor ulang' : 'Impor Excel Rapor' }}</button>
      </template>
    </div>

    <div v-if="memuat" class="kartu p-10 text-center text-sm text-slate-500">Memuat…</div>
    <div v-else-if="!rapor" class="kartu flex flex-col items-center gap-3 p-10 text-center">
      <span class="grid h-14 w-14 place-items-center rounded-2xl ikon-chip"><Ikon nama="FileSpreadsheet" :ukuran="26" /></span>
      <p class="font-bold">Belum ada data Rapor Pendidikan</p>
      <ol class="max-w-lg list-decimal space-y-1 pl-5 text-left text-sm text-slate-600 dark:text-slate-300">
        <li>Buka raporpendidikan.kemendikdasmen.go.id dan masuk dengan akun belajar.id sekolah.</li>
        <li>Pilih menu <b>Unduh</b>, pilih tahun data, lalu klik <b>Unduh Rapor Pendidikan</b>.</li>
        <li>Klik <b>Impor Excel Rapor</b> di atas dan pilih berkas RAPOR-PBD-…xlsx.</li>
      </ol>
    </div>

    <template v-else>
      <!-- Bagian -->
      <div class="flex flex-wrap items-center gap-2">
        <div class="flex gap-1 overflow-x-auto rounded-2xl border border-slate-200/80 bg-slate-100/80 p-1 tanpa-penggulir dark:border-slate-700/50 dark:bg-slate-800/50" role="tablist" aria-label="Bagian Rapor Pendidikan">
          <button v-for="b in BAGIAN" :key="b.k" role="tab" :aria-selected="bagian === b.k" @click="bagian = b.k"
                  :class="['flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-semibold transition', bagian === b.k ? 'bg-white text-slate-900 shadow-kartu ring-1 ring-slate-200/70 dark:bg-slate-700 dark:text-white' : 'text-slate-600 hover:text-slate-900 dark:text-slate-400']">
            <Ikon :nama="b.ikon" :ukuran="16" :class="bagian === b.k ? 'text-violet-600 dark:text-violet-300' : 'text-slate-400'" /> {{ b.j }}
            <span v-if="b.k === 'rkjp' && rapor.rkjp?.length" class="lencana bg-violet-100 text-violet-700 dark:bg-violet-400/15 dark:text-violet-200">{{ rapor.rkjp.length }}</span>
            <span v-if="b.k === 'arkas' && rapor.arkas?.length" class="lencana bg-violet-100 text-violet-700 dark:bg-violet-400/15 dark:text-violet-200">{{ rapor.arkas.length }}</span>
          </button>
        </div>
        <p class="ml-auto hidden items-center gap-1.5 text-xs text-slate-500 lg:flex"><Ikon nama="Route" :ukuran="14" class="text-violet-500" /> Capaian → Rekomendasi → RKJP → Lembar Kerja ARKAS → draf Perubahan</p>
      </div>

      <!-- 1. Capaian -->
      <template v-if="bagian === 'ringkasan'">
        <div class="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          <div v-for="x in utama" :key="x.kode" :class="['rounded-2xl border p-4', WARNA[tingkatCapaian(x.capaian)].kartu]">
            <div class="flex items-start justify-between gap-2">
              <p class="font-bold"><span class="kode mr-1 text-xs text-slate-500">{{ x.kode }}</span>{{ x.nama }}</p>
              <span :class="['lencana shrink-0', WARNA[tingkatCapaian(x.capaian)].lencana]">{{ x.capaian.split(' (')[0] }}</span>
            </div>
            <p class="angka mt-2 text-2xl font-extrabold">{{ x.skor }}</p>
            <p :class="['mt-0.5 flex items-center gap-1 text-xs font-semibold', arahPerubahan(x.perubahan) === 'naik' ? 'text-emerald-600' : arahPerubahan(x.perubahan) === 'turun' ? 'text-rose-600' : 'text-slate-500']">
              <Ikon :nama="arahPerubahan(x.perubahan) === 'naik' ? 'TrendingUp' : arahPerubahan(x.perubahan) === 'turun' ? 'TrendingDown' : 'Minus'" :ukuran="14" />
              {{ arahPerubahan(x.perubahan) === 'tetap' ? 'Perbandingan tahun lalu tidak tersedia' : `${x.perubahan} dari ${rapor.tahun_lalu}` }}
            </p>
            <p class="mt-2 text-xs text-slate-600 dark:text-slate-300">{{ x.peringkat_kota }} di Kab./Kota · {{ x.peringkat_nasional }} secara Nasional</p>
          </div>
        </div>

        <section class="kartu overflow-hidden">
          <div class="flex flex-wrap items-center gap-2 border-b border-slate-100 p-3 dark:border-slate-800">
            <h3 class="judul-bagian mr-auto">Semua indikator</h3>
            <div class="flex gap-1 rounded-xl border border-slate-200/80 bg-slate-100/80 p-0.5 dark:border-slate-700/50 dark:bg-slate-800/60">
              <button v-for="[k, j] in [['perhatian', `Perlu perhatian (${jumlahPerhatian})`], ['utama', 'Indikator utama'], ['semua', 'Semua']]" :key="k" @click="saring = k"
                      :class="['rounded-lg px-3 py-1.5 text-xs font-semibold', saring === k ? 'bg-white text-violet-700 shadow-kartu dark:bg-slate-700 dark:text-violet-200' : 'text-slate-500']">{{ j }}</button>
            </div>
            <input v-model="cari" class="masukan w-full py-2 sm:w-60" placeholder="Cari indikator…" aria-label="Cari indikator" />
          </div>
          <div class="overflow-x-auto">
            <table class="w-full min-w-[760px] text-sm">
              <thead><tr class="bg-slate-50 text-left text-[11px] uppercase tracking-wide text-slate-500 dark:bg-slate-800/50"><th class="px-4 py-2">Indikator</th><th class="px-2 py-2">Capaian</th><th class="px-2 py-2 text-right">Skor</th><th class="px-2 py-2">Perubahan</th><th class="px-4 py-2">Peringkat Kab./Kota</th></tr></thead>
              <tbody>
                <tr v-for="x in indikatorTampil" :key="x.kode" :class="['border-t border-slate-100 dark:border-slate-800', x.kode.split('.').length === 2 && 'font-semibold']">
                  <td class="px-4 py-2"><span class="kode mr-1.5 text-xs text-slate-500">{{ x.kode }}</span>{{ x.nama }}</td>
                  <td class="px-2 py-2"><span v-if="x.capaian" :class="['lencana', WARNA[tingkatCapaian(x.capaian)].lencana]">{{ x.capaian.split(' (')[0] }}</span></td>
                  <td class="angka px-2 py-2 text-right">{{ x.skor }}</td>
                  <td :class="['px-2 py-2 text-xs', arahPerubahan(x.perubahan) === 'naik' ? 'text-emerald-600' : arahPerubahan(x.perubahan) === 'turun' ? 'text-rose-600' : 'text-slate-400']">{{ arahPerubahan(x.perubahan) === 'tetap' ? '–' : x.perubahan }}</td>
                  <td class="px-4 py-2 text-xs text-slate-600 dark:text-slate-300">{{ x.peringkat_kota }}</td>
                </tr>
                <tr v-if="!indikatorTampil.length"><td colspan="5" class="p-6 text-center text-slate-500">Tidak ada indikator.</td></tr>
              </tbody>
            </table>
          </div>
        </section>
      </template>

      <!-- 2. Rekomendasi -->
      <template v-else-if="bagian === 'prioritas'">
        <div class="flex flex-wrap items-center gap-2">
          <div class="flex gap-1 rounded-xl border border-slate-200/80 bg-slate-100/80 p-0.5 dark:border-slate-700/50 dark:bg-slate-800/60">
            <button v-for="[k, j] in [['prioritas', `Prioritas (${rapor.prioritas.length})`], ['keseluruhan', `Keseluruhan (${rapor.keseluruhan.length})`]]" :key="k" @click="sumberRek = k"
                    :class="['rounded-lg px-3 py-1.5 text-xs font-semibold', sumberRek === k ? 'bg-white text-violet-700 shadow-kartu dark:bg-slate-700 dark:text-violet-200' : 'text-slate-500']">{{ j }}</button>
          </div>
          <div class="flex flex-wrap gap-1" role="group" aria-label="Saring capaian">
            <button :class="['rounded-lg border px-2.5 py-1 text-xs font-semibold', !saringCapaian ? 'border-violet-300 bg-violet-50 text-violet-800 dark:bg-violet-400/15 dark:text-violet-100' : 'border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300']" @click="saringCapaian = ''">Semua</button>
            <button v-for="[l, n] in pilihanCapaian" :key="l" @click="saringCapaian = saringCapaian === l ? '' : l"
                    :class="['flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold', saringCapaian === l ? 'border-violet-300 bg-violet-50 text-violet-800 dark:bg-violet-400/15 dark:text-violet-100' : 'border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300']">
              <span :class="['h-2 w-2 rounded-full', WARNA[tingkatCapaian(l)].lencana.split(' ')[0]]" /> {{ l }} ({{ n }})</button>
          </div>
          <p class="w-full text-xs text-slate-500">Pilih akar masalah yang akan dibenahi, lalu tambahkan ke RKJP.</p>
        </div>
        <div class="space-y-3">
          <article v-for="r in rekomendasi" :key="r.no" class="kartu overflow-hidden">
            <div class="flex flex-wrap items-start gap-3 p-4">
              <span class="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-violet-100 text-sm font-bold text-violet-700 dark:bg-violet-400/15 dark:text-violet-200">{{ r.no }}</span>
              <div class="min-w-0 flex-1">
                <p class="font-bold">{{ r.identifikasi }} <span :class="['lencana ml-1', WARNA[tingkatCapaian(r.capaian)].lencana]">{{ r.capaian.split(' (')[0] }} · {{ r.skor }}</span></p>
                <p class="mt-1 flex flex-wrap items-center gap-1.5 text-sm text-slate-600 dark:text-slate-300"><Ikon nama="Search" :ukuran="14" class="text-violet-500" /> Akar masalah: <b>{{ r.akar2 }}</b> <span class="text-xs text-slate-500">({{ r.akar1 }})</span></p>
                <p class="mt-1 text-sm text-slate-600 dark:text-slate-300">{{ r.benahi }}</p>
              </div>
              <button v-if="auth.isAdmin" :class="sudahDiRkjp(r) ? 'tombol-garis' : 'tombol-lembut nada-ungu'" :disabled="sudahDiRkjp(r) || menyimpan" @click="keRkjp(r)">
                <Ikon :nama="sudahDiRkjp(r) ? 'Check' : 'Plus'" :ukuran="16" /> {{ sudahDiRkjp(r) ? 'Di RKJP' : 'Tambah ke RKJP' }}</button>
            </div>
            <button type="button" class="flex w-full items-center gap-2 border-t border-slate-100 bg-slate-50/60 px-4 py-2 text-left text-xs font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-800/30 dark:text-slate-300" @click="alihRek(r.no)">
              <Ikon nama="Lightbulb" :ukuran="14" class="text-amber-500" /> Inspirasi kegiatan benahi &amp; padanan kegiatan ARKAS
              <Ikon nama="ChevronDown" :ukuran="15" :class="['ml-auto transition', bukaRek.has(r.no) && 'rotate-180']" />
            </button>
            <div v-if="bukaRek.has(r.no)" class="grid gap-4 border-t border-slate-100 p-4 text-sm md:grid-cols-[1.4fr_1fr] dark:border-slate-800">
              <div class="space-y-2 whitespace-pre-line text-slate-600 dark:text-slate-300">{{ r.inspirasi }}<a v-if="r.tautan" :href="r.tautan" target="_blank" rel="noopener" class="mt-2 flex items-center gap-1 text-xs font-semibold text-biru hover:underline"><Ikon nama="ExternalLink" :ukuran="13" /> Materi referensi</a></div>
              <div class="sorot nada-ungu p-3">
                <p class="mb-1.5 text-xs font-bold sorot-teks">Padanan kegiatan ARKAS</p>
                <ul class="space-y-1 text-xs"><li v-for="k in kegiatanArkas(r.arkas)" :key="k" class="flex gap-1.5"><Ikon nama="ArrowRight" :ukuran="12" class="mt-0.5 shrink-0 text-violet-500" /> {{ k }}</li></ul>
              </div>
            </div>
          </article>
        </div>
      </template>

      <!-- 3. RKJP -->
      <template v-else-if="bagian === 'rkjp'">
        <div class="kartu flex flex-wrap items-center gap-2 p-3">
          <p class="mr-auto text-sm text-slate-600 dark:text-slate-300">Rencana Kerja Jangka Pendek: prioritas perbaikan layanan. Kegiatan yang butuh biaya dirinci di Lembar Kerja ARKAS.</p>
          <button v-if="auth.isAdmin" class="tombol-garis" @click="ubahRkjp()"><Ikon nama="Plus" :ukuran="16" /> Tambah</button>
          <button class="tombol-garis" :disabled="!rapor.rkjp?.length" @click="bukaCetak('rkjp')"><Ikon nama="ScanEye" :ukuran="16" class="text-biru" /> Preview</button>
          <button class="tombol-garis" @click="excel"><Ikon nama="FileSpreadsheet" :ukuran="16" class="text-emerald-600" /> Excel</button>
        </div>
        <div v-if="!rapor.rkjp?.length" class="kartu p-8 text-center text-sm text-slate-500">Belum ada RKJP. Tambahkan dari bagian <b>Rekomendasi</b> atau klik Tambah.</div>
        <div v-else class="space-y-3">
          <article v-for="(b, i) in rapor.rkjp" :key="b.id" class="kartu p-4">
            <div class="flex flex-wrap items-start gap-3">
              <span class="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-violet-100 text-sm font-bold text-violet-700 dark:bg-violet-400/15 dark:text-violet-200">{{ i + 1 }}</span>
              <div class="min-w-0 flex-1 space-y-1">
                <p class="font-bold">{{ b.identifikasi }} <span class="font-normal text-slate-500">· {{ b.akar }}</span></p>
                <p class="text-sm"><b class="text-violet-700 dark:text-violet-300">Benahi:</b> {{ ringkas(b.benahi) }}</p>
                <p v-if="b.implementasi" class="text-sm text-slate-600 dark:text-slate-300"><b>Implementasi:</b> {{ b.implementasi }}</p>
                <p v-else class="text-xs text-amber-700 dark:text-amber-300">Penjelasan implementasi belum diisi.</p>
              </div>
              <span :class="['lencana', b.biaya ? 'bg-amber-100 text-amber-800 dark:bg-amber-400/15 dark:text-amber-200' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300']">{{ b.biaya ? 'Butuh biaya' : 'Tanpa biaya' }}</span>
            </div>
            <div v-if="auth.isAdmin" class="mt-3 flex flex-wrap justify-end gap-2">
              <button v-if="b.biaya" class="tombol-lembut nada-ungu py-1.5 text-xs" @click="bagian = 'arkas'; ubahArkas(null, b)"><Ikon nama="Wallet" :ukuran="14" /> Rinci di Lembar Kerja ARKAS</button>
              <button class="tombol-garis py-1.5 text-xs" @click="ubahRkjp(b)"><Ikon nama="Pencil" :ukuran="14" /> Ubah</button>
              <button class="tombol-garis py-1.5 text-xs text-rose-600" @click="hapusRkjp(b)"><Ikon nama="Trash2" :ukuran="14" /></button>
            </div>
          </article>
        </div>
      </template>

      <!-- 4. Lembar Kerja ARKAS -->
      <template v-else>
        <div class="kartu flex flex-wrap items-center gap-2 p-3">
          <p class="mr-auto text-sm text-slate-600 dark:text-slate-300">Total rancangan <b class="angka">{{ rupiah(totalArkas) }}</b> · baris lengkap muncul sebagai usulan di tab <b>Perubahan</b>.</p>
          <button v-if="auth.isAdmin" class="tombol-garis" @click="ubahArkas()"><Ikon nama="Plus" :ukuran="16" /> Tambah</button>
          <button class="tombol-garis" :disabled="!rapor.arkas?.length" @click="bukaCetak('arkas')"><Ikon nama="ScanEye" :ukuran="16" class="text-biru" /> Preview</button>
          <button class="tombol-garis" @click="excel"><Ikon nama="FileSpreadsheet" :ukuran="16" class="text-emerald-600" /> Excel</button>
          <button class="tombol-utama" @click="router.push('/rkas/pergeseran')"><Ikon nama="ArrowRightLeft" :ukuran="16" /> Ke Perubahan</button>
        </div>
        <div v-if="!rapor.arkas?.length" class="kartu p-8 text-center text-sm text-slate-500">Belum ada rincian. Dari RKJP, pilih <b>Rinci di Lembar Kerja ARKAS</b> pada kegiatan yang butuh biaya.</div>
        <div v-else class="kartu overflow-x-auto">
          <table class="w-full min-w-[900px] text-sm">
            <thead><tr class="bg-slate-50 text-left text-[11px] uppercase tracking-wide text-slate-500 dark:bg-slate-800/50">
              <th class="px-4 py-2">Kegiatan benahi</th><th class="px-2 py-2">Kegiatan ARKAS · Rekening</th><th class="px-2 py-2">Uraian</th><th class="px-2 py-2">Bulan</th><th class="px-2 py-2 text-right">Total</th><th class="px-2 py-2">Status</th><th class="px-4 py-2" />
            </tr></thead>
            <tbody>
              <tr v-for="b in rapor.arkas" :key="b.id" class="border-t border-slate-100 align-top dark:border-slate-800">
                <td class="max-w-[16rem] px-4 py-2">{{ ringkas(b.benahi, 90) }}</td>
                <td class="px-2 py-2"><span class="kode text-xs text-slate-500">{{ b.kode_kegiatan || '—' }}</span> {{ b.nama_kegiatan }}<br /><span class="kode text-xs text-slate-500">{{ b.kode_rekening || 'rekening belum dipilih' }}</span></td>
                <td class="px-2 py-2">{{ b.uraian }}<br /><span class="text-xs text-slate-500">{{ b.volume }} {{ b.satuan }} × {{ rupiah(b.harga) }}<template v-if="(b.bulan || []).length > 1"> × {{ b.bulan.length }} bulan</template></span></td>
                <td class="px-2 py-2 text-xs">{{ b.nama_bulan || '—' }}</td>
                <td class="angka px-2 py-2 text-right font-semibold">{{ rupiah(totalBaris(b)) }}</td>
                <td class="px-2 py-2"><span :class="['lencana', diRkas(b) ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300' : lengkap(b) ? 'bg-sky-100 text-sky-700 dark:bg-sky-400/15 dark:text-sky-300' : 'bg-amber-100 text-amber-800 dark:bg-amber-400/15 dark:text-amber-200']">{{ diRkas(b) ? 'Sudah di RKAS' : lengkap(b) ? 'Siap masuk draf' : 'Belum lengkap' }}</span></td>
                <td class="whitespace-nowrap px-4 py-2 text-right">
                  <button v-if="auth.isAdmin" class="tombol-garis px-2.5 py-1.5" aria-label="Ubah" @click="ubahArkas(b)"><Ikon nama="Pencil" :ukuran="14" /></button>
                  <button v-if="auth.isAdmin" class="tombol-garis ml-1 px-2.5 py-1.5 text-rose-600" aria-label="Hapus" @click="hapusArkas(b)"><Ikon nama="Trash2" :ukuran="14" /></button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </template>
    </template>

    <!-- Form RKJP -->
    <Laci v-if="formRkjp" judul="Baris RKJP" subjudul="Rencana Kerja Jangka Pendek" ikon="ClipboardList" @tutup="formRkjp = null">
      <div class="space-y-3 p-5">
        <label class="block"><span class="label">Identifikasi (indikator prioritas)</span>
          <select v-model="formRkjp.identifikasi" class="masukan" @change="formRkjp.akar = ''"><option value="">— pilih indikator —</option><option v-for="x in tambahKini(pilihanIdentifikasi, formRkjp.identifikasi)" :key="x.nilai" :value="x.nilai">{{ x.label }}</option></select></label>
        <label class="block"><span class="label">Akar masalah</span>
          <select v-model="formRkjp.akar" class="masukan" :disabled="!formRkjp.identifikasi"><option value="">— pilih akar masalah —</option><option v-for="x in tambahKini(pilihanAkar, formRkjp.akar)" :key="x.nilai" :value="x.nilai">{{ x.label }}</option></select></label>
        <label class="block"><span class="label">Kegiatan benahi</span><textarea v-model="formRkjp.benahi" rows="4" class="masukan" /></label>
        <label class="block"><span class="label">Penjelasan implementasi kegiatan</span><textarea v-model="formRkjp.implementasi" rows="3" class="masukan" placeholder="Rincian kegiatan yang lebih spesifik, mis. diskusi mingguan guru…" /></label>
        <label class="flex items-center gap-2 text-sm font-semibold"><input v-model="formRkjp.biaya" type="checkbox" class="h-4 w-4" /> Kegiatan membutuhkan biaya</label>
        <div v-if="formRkjp.saran_arkas?.length" class="sorot nada-ungu p-3 text-xs"><p class="mb-1 font-bold sorot-teks">Padanan kegiatan ARKAS</p><p v-for="k in formRkjp.saran_arkas" :key="k">• {{ k }}</p></div>
      </div>
      <template #kaki>
        <button class="tombol-garis ml-auto" @click="formRkjp = null">Batal</button>
        <button class="tombol-utama" :disabled="menyimpan" @click="simpanRkjp"><Ikon nama="Save" :ukuran="16" /> Simpan</button>
      </template>
    </Laci>

    <!-- Form Lembar Kerja ARKAS -->
    <Laci v-if="formArkas" judul="Baris Lembar Kerja ARKAS" subjudul="Kegiatan benahi yang membutuhkan biaya" ikon="Wallet" @tutup="formArkas = null">
      <div class="space-y-3 p-5">
        <label class="block"><span class="label">Kegiatan benahi</span><textarea v-model="formArkas.benahi" rows="2" class="masukan" /></label>
        <label class="block"><span class="label">Penjelasan implementasi</span><input v-model="formArkas.implementasi" class="masukan" /></label>
        <div v-if="saranFormArkas.length" class="sorot nada-ungu p-3 text-xs"><p class="mb-1 font-bold sorot-teks">Padanan kegiatan ARKAS (dari rekomendasi)</p><p v-for="k in saranFormArkas" :key="k">• {{ k }}</p></div>
        <label class="block"><span class="label">Kegiatan ARKAS</span>
          <select v-model="formArkas.kode_kegiatan" class="masukan"><option value="">— pilih kegiatan —</option><option v-for="k in daftarKeg" :key="k.kode" :value="k.kode">{{ k.kode }} · {{ k.nama }}</option></select></label>
        <label class="block"><span class="label">Rekening belanja</span>
          <select v-model="formArkas.kode_rekening" class="masukan" :disabled="!formArkas.kode_kegiatan"><option value="">— pilih rekening —</option><option v-for="r in daftarRek" :key="r.kode" :value="r.kode">{{ r.kode }} · {{ r.nama }}</option></select></label>
        <label class="block"><span class="label">Uraian (barang/jasa)</span><input v-model="formArkas.uraian" class="masukan" :disabled="!formArkas.kode_rekening" placeholder="mis. Honorarium Narasumber" /></label>
        <div class="grid grid-cols-3 gap-2">
          <label class="block"><span class="label">Jumlah / bulan</span><InputAngka v-model="formArkas.volume" class="masukan angka" :disabled="!formArkas.uraian" /></label>
          <label class="block"><span class="label">Satuan</span><input v-model="formArkas.satuan" class="masukan" :disabled="!formArkas.uraian" placeholder="orang/hari" /></label>
          <label class="block"><span class="label">Harga satuan</span><InputAngka v-model="formArkas.harga" class="masukan angka" :disabled="!formArkas.uraian" /></label>
        </div>
        <div>
          <span class="label">Bulan dianggarkan</span>
          <div class="grid grid-cols-4 gap-1.5 sm:grid-cols-6">
            <button v-for="(nb, i) in NAMA_BULAN" :key="i" type="button" :disabled="!(Number(formArkas.harga) > 0)" @click="alihBulan(i)"
                    :class="['rounded-lg border px-2 py-1.5 text-xs font-semibold disabled:opacity-40', formArkas.bulan.includes(i) ? 'border-sky-400 bg-sky-100 text-sky-800 dark:bg-sky-400/20 dark:text-sky-100' : 'border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300']">{{ nb.slice(0, 3) }}</button>
          </div>
        </div>
        <p class="text-sm">Total: <b class="angka">{{ rupiah(totalBaris(formArkas)) }}</b></p>
      </div>
      <template #kaki>
        <button class="tombol-garis ml-auto" @click="formArkas = null">Batal</button>
        <button class="tombol-utama" :disabled="menyimpan" @click="simpanArkas"><Ikon nama="Save" :ukuran="16" /> Simpan</button>
      </template>
    </Laci>

    <CetakTabelRkas v-if="cetak" v-bind="cetak" :ttd="false" @tutup="cetak = null" />
  </div>
</template>
