<script setup>
// Laporan → Reviu SPJ: deteksi otomatis potensi temuan dari seluruh data SIBOS (batas komponen Juknis & pagu uraian,
// syarat honor, urutan tanggal, pajak & penyedia, pemecahan & dominasi rekanan, kas tunai & tutup buku, kelengkapan bukti). Setiap temuan: Kondisi – Kriteria – Akibat – Rekomendasi,
// prioritas, transaksi terkait, dan status tindak lanjut + catatan (tersimpan di sekolah/pra_reviu_<tahun>).
// Hanya penanda — bukan pendapat audit dan tidak memblokir apa pun.
import { ref, reactive, computed, onMounted, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useKas } from '@/stores/kas'
import { useBelanja } from '@/stores/belanja'
import { useRkas } from '@/stores/rkas'
import { useAuth } from '@/stores/auth'
import { useNotifikasi } from '@/stores/notifikasi'
import { AMBANG_AWAL, KELOMPOK_TEMUAN, PRIORITAS, STATUS_TEMUAN, BATAS_REVIU } from '@/config/reviuSpj'
import { periksaSpj } from '@/utils/reviuSpj'
import { modePratinjau } from '@/services/supabase'
import { muatPegawai } from '@/services/master'
import { muatProfilSekolah } from '@/services/cetak'
import { muatSatu, simpanSatu } from '@/services/catatan'
import { tanggalPanjang, keIso, NAMA_BULAN } from '@/utils/format'
import Ikon from '@/components/Ikon.vue'
import { useBertahap } from '@/composables/bertahap'
import PemuatBertahap from '@/components/PemuatBertahap.vue'
import CetakSurat from '@/components/cetak/CetakSurat.vue'
import DokReviuSpj from '@/components/cetak/DokReviuSpj.vue'

const router = useRouter()
const kas = useKas()
const belanja = useBelanja()
const rkas = useRkas()
const auth = useAuth()
const notif = useNotifikasi()

const pegawai = ref([])
const profil = ref({})
const tindak = reactive({}) // { [id temuan]: { status, catatan, waktu } }
const ambangSimpan = ref({})
const riwayat = ref({}) // { 'YYYY-MM': { tanggal, tinggi, sedang, rendah, selesai, total } }
const memuatData = ref(true)
const kunci = () => `pra_reviu_${kas.tahun}`

async function muatTindak() {
  const s = await muatSatu('sekolah', kunci()).catch(() => null)
  Object.keys(tindak).forEach((k) => delete tindak[k])
  Object.assign(tindak, s?.status || {})
  ambangSimpan.value = s?.ambang || {}
  riwayat.value = s?.riwayat || {}
}
onMounted(async () => {
  try {
    const [pg, pr] = await Promise.all([
      modePratinjau ? import('@/services/contohBelanja').then((m) => m.PEGAWAI) : muatPegawai({ denganRahasia: false }).catch(() => []),
      muatProfilSekolah().catch(() => ({})),
    ])
    pegawai.value = pg; profil.value = pr || {}
    await muatTindak()
  } finally { memuatData.value = false }
})
watch(() => kas.tahun, muatTindak)

const ambangAwal = computed(() => ({ ...AMBANG_AWAL, honor_persen: Number(profil.value.batas_honor_persen) || (/swasta/i.test(profil.value.status || '') ? 40 : 20) }))
const ambang = computed(() => ({ ...ambangAwal.value, ...ambangSimpan.value }))
const pagu = computed(() => Number(rkas.versiBerlaku?.pagu) || 0)
const hasil = computed(() => periksaSpj({ tahun: kas.tahun, belanja: belanja.daftar, kewajiban: kas.kewajiban, uraian: rkas.uraian, pagu: pagu.value, pegawai: pegawai.value, baris: kas.baris, tutup: kas.tutup, ambang: ambang.value }))
const statusDari = (t) => tindak[t.id]?.status || 'perlu'
const temuan = computed(() => hasil.value.temuan.map((t) => ({ ...t, status: statusDari(t), catatan: tindak[t.id]?.catatan || '' })))

// Saringan
const kelompok = ref('')
const prioritas = ref('')
const status = ref('terbuka') // terbuka = perlu tindakan + sudah dijelaskan
const cari = ref('')
const tampil = computed(() => {
  const q = cari.value.trim().toLowerCase()
  return temuan.value
    .filter((t) => (!kelompok.value || t.kelompok === kelompok.value) && (!prioritas.value || t.prioritas === prioritas.value))
    .filter((t) => (status.value === 'semua' ? true : status.value === 'terbuka' ? ['perlu', 'dijelaskan'].includes(t.status) : t.status === status.value))
    .filter((t) => !q || `${t.judul} ${t.kondisi}`.toLowerCase().includes(q))
})
const { tampil: terlihat, sisa, lagi } = useBertahap(tampil, () => [cari.value, kelompok.value, prioritas.value, status.value], 25)
const hitung = computed(() => {
  const terbuka = temuan.value.filter((t) => t.status === 'perlu')
  return {
    tinggi: terbuka.filter((t) => t.prioritas === 'tinggi').length, sedang: terbuka.filter((t) => t.prioritas === 'sedang').length, rendah: terbuka.filter((t) => t.prioritas === 'rendah').length,
    perlu: terbuka.length, total: temuan.value.length,
    perKelompok: Object.fromEntries(Object.keys(KELOMPOK_TEMUAN).map((k) => [k, temuan.value.filter((t) => t.kelompok === k && t.status === 'perlu').length])),
  }
})
// Risiko dihitung dari temuan yang masih perlu tindakan
const risiko = computed(() => (hitung.value.tinggi ? 'tinggi' : hitung.value.sedang ? 'sedang' : hitung.value.rendah ? 'rendah' : 'aman'))
const RISIKO = {
  tinggi: { label: 'Tinggi', kelas: 'from-rose-500 to-red-600', ikon: 'ShieldAlert', teks: 'Ada potensi temuan prioritas tinggi. Tindak lanjuti sebelum SPJ diserahkan.' },
  sedang: { label: 'Sedang', kelas: 'from-amber-400 to-orange-500', ikon: 'TriangleAlert', teks: 'Ada beberapa hal yang perlu dilengkapi atau dijelaskan.' },
  rendah: { label: 'Rendah', kelas: 'from-sky-400 to-blue-500', ikon: 'Info', teks: 'Hanya catatan kecil. Periksa bila sempat.' },
  aman: { label: 'Aman', kelas: 'from-emerald-400 to-teal-600', ikon: 'ShieldCheck', teks: 'Tidak ada potensi temuan yang perlu tindakan dari data yang tercatat.' },
}

const buka = reactive({})
const ubah = reactive({}) // catatan yang sedang diketik
async function simpanTindak(t, st) {
  if (!auth.isAdmin) return
  const catatan = (ubah[t.id] ?? t.catatan ?? '').trim()
  if (['dijelaskan', 'diterima'].includes(st) && !catatan) { notif.kabari('Tulis catatan/penjelasan dulu, lalu pilih status.', 'galat'); buka[t.id] = true; return }
  const lama = tindak[t.id]
  tindak[t.id] = { status: st, catatan, waktu: new Date().toISOString(), judul: t.judul }
  try {
    await simpanSatu('sekolah', kunci(), { status: JSON.parse(JSON.stringify(tindak)), ambang: ambangSimpan.value, riwayat: riwayat.value }, `Reviu SPJ ${kas.tahun}: "${t.judul}" → ${STATUS_TEMUAN[st].label}`)
    delete ubah[t.id]
    notif.kabari(`Status: ${STATUS_TEMUAN[st].label}.`)
  } catch (e) { if (lama) tindak[t.id] = lama; else delete tindak[t.id]; notif.kabari(e.message, 'galat') }
}

// Ambang pemeriksaan
const bukaAmbang = ref(false)
const formAmbang = reactive({})
watch(bukaAmbang, (v) => { if (v) Object.assign(formAmbang, ambang.value) })
const LABEL_AMBANG = [
  ['honor_persen', 'Batas honor (% alokasi)', '%'], ['pemeliharaan_persen', 'Batas pemeliharaan sarpras (%)', '%'], ['perpustakaan_persen', 'Minimal perpustakaan/buku (%)', '%'],
  ['batas_pecah', 'Batas nota (pemungutan PPN)', 'Rp'], ['jendela_pecah_hari', 'Rentang nota dianggap satu rangkaian', 'hari'],
  ['batas_pengadaan', 'Batas wajib perbandingan harga', 'Rp'], ['jendela_pengadaan_hari', 'Rentang paket dianggap berdekatan', 'hari'],
  ['harga_ssh_tinggi_persen', 'Di atas SSH dianggap prioritas tinggi', '%'], ['harga_rkas_persen', 'Harga di atas rencana RKAS dicatat', '%'],
  ['dominasi_persen', 'Porsi satu penyedia dianggap dominan', '%'], ['batas_meterai', 'Kuitansi wajib bermeterai di atas', 'Rp'], ['saldo_tunai', 'Batas saldo kas tunai (kebijakan sekolah)', 'Rp'], ['saldo_tunai_hari', 'Lama saldo tunai di atas batas', 'hari'],
]
async function simpanAmbang() {
  const beda = Object.fromEntries(Object.entries(formAmbang).filter(([k, v]) => Number(v) !== Number(ambangAwal.value[k])).map(([k, v]) => [k, Number(v)]))
  try {
    await simpanSatu('sekolah', kunci(), { status: JSON.parse(JSON.stringify(tindak)), ambang: beda, riwayat: riwayat.value }, `Mengubah ambang Reviu SPJ ${kas.tahun}`)
    ambangSimpan.value = beda; bukaAmbang.value = false
    notif.kabari('Ambang pemeriksaan disimpan.')
  } catch (e) { notif.kabari(e.message, 'galat') }
}

const memuat = computed(() => memuatData.value || kas.memuat || belanja.memuat || rkas.memuat)
// Riwayat per bulan: potret jumlah temuan disimpan otomatis (bulan berjalan) saat halaman dibuka Bendahara
const bulanIni = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}` }
const potret = computed(() => ({ tanggal: keIso(), tinggi: hitung.value.tinggi, sedang: hitung.value.sedang, rendah: hitung.value.rendah, selesai: temuan.value.filter((t) => ['selesai', 'diterima', 'dijelaskan'].includes(t.status)).length, total: temuan.value.length }))
watch(() => (memuat.value ? null : JSON.stringify(potret.value)), async (v) => {
  if (!v || !auth.isAdmin || modePratinjau || Number(kas.tahun) !== new Date().getFullYear()) return
  const k = bulanIni(), lama = riwayat.value[k]
  const p = potret.value
  if (lama && ['tinggi', 'sedang', 'rendah', 'selesai', 'total'].every((x) => lama[x] === p[x])) return
  riwayat.value = { ...riwayat.value, [k]: p }
  try { await simpanSatu('sekolah', kunci(), { status: JSON.parse(JSON.stringify(tindak)), ambang: ambangSimpan.value, riwayat: riwayat.value }) } catch { /* dicoba lagi saat dibuka berikutnya */ }
})
const daftarRiwayat = computed(() => {
  const r = { ...riwayat.value }
  if (Number(kas.tahun) === new Date().getFullYear()) r[bulanIni()] = potret.value // pratinjau/peran lain: tampilkan bulan ini
  return Object.entries(r).filter(([k]) => k.startsWith(String(kas.tahun))).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => ({ k, bulan: NAMA_BULAN[Number(k.slice(5, 7)) - 1], ...v }))
})
const maksRiwayat = computed(() => Math.max(1, ...daftarRiwayat.value.map((r) => r.tinggi + r.sedang + r.rendah)))

const cetak = ref(false)
const hariIni = keIso()
</script>

<template>
  <div class="space-y-5">
    <div v-if="memuat" class="kartu p-8 text-center text-sm text-slate-500"><Ikon nama="RefreshCw" class="inline animate-spin" /> Memeriksa data…</div>
    <template v-else>
      <!-- Ringkasan -->
      <section class="kartu overflow-hidden" data-tur="reviu-ringkas">
        <div class="grid gap-0 md:grid-cols-[260px_1fr]">
          <div :class="['flex flex-col items-center justify-center gap-1 bg-gradient-to-br p-5 text-white', RISIKO[risiko].kelas]">
            <Ikon :nama="RISIKO[risiko].ikon" :ukuran="40" />
            <p class="text-xs uppercase tracking-wider opacity-90">Tingkat risiko indikatif</p>
            <p class="text-3xl font-extrabold">{{ RISIKO[risiko].label }}</p>
            <p class="text-center text-xs opacity-90">{{ hitung.perlu }} perlu tindakan · {{ hitung.total }} temuan</p>
          </div>
          <div class="space-y-3 p-4 sm:p-5">
            <div class="flex flex-wrap items-start gap-2">
              <div class="min-w-[12rem] flex-1">
                <h2 class="judul-bagian">Reviu SPJ {{ kas.tahun }}</h2>
                <p class="text-xs text-slate-500">{{ RISIKO[risiko].teks }} Diperiksa otomatis dari data SIBOS; bukan pendapat audit.</p>
              </div>
              <button v-if="auth.isAdmin" class="tombol-garis px-3 py-1.5 text-sm" @click="bukaAmbang = !bukaAmbang"><Ikon nama="SlidersHorizontal" :ukuran="15" class="text-violet-600" /> Ambang</button>
              <button class="tombol-garis px-3 py-1.5 text-sm" @click="cetak = true"><Ikon nama="Printer" :ukuran="15" class="text-biru" /> Cetak laporan</button>
            </div>
            <div class="grid grid-cols-3 gap-2">
              <button v-for="(v, k) in PRIORITAS" :key="k" :class="['rounded-xl border p-2.5 text-left transition', prioritas === k ? 'border-biru ring-2 ring-biru/30' : 'border-slate-200 hover:border-slate-300 dark:border-slate-700']" @click="prioritas = prioritas === k ? '' : k">
                <span :class="['lencana', v.chip]">{{ v.label }}</span>
                <p class="angka mt-1 text-2xl font-extrabold">{{ hitung[k] }}</p>
                <p class="text-[11px] text-slate-500">perlu tindakan</p>
              </button>
            </div>
            <div class="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">
              <button v-for="(v, k) in KELOMPOK_TEMUAN" :key="k" :class="['flex items-center gap-2 rounded-xl border p-2 text-left text-xs transition', kelompok === k ? 'border-biru ring-2 ring-biru/30' : 'border-slate-200 hover:border-slate-300 dark:border-slate-700']" @click="kelompok = kelompok === k ? '' : k">
                <span :class="['grid h-8 w-8 shrink-0 place-items-center rounded-lg', v.chip]"><Ikon :nama="v.ikon" :ukuran="16" /></span>
                <span class="min-w-0 flex-1 leading-tight">{{ v.judul }}<b class="angka block text-sm">{{ hitung.perKelompok[k] }}</b></span>
              </button>
            </div>
          </div>
        </div>
      </section>

      <!-- Ambang -->
      <section v-if="bukaAmbang" class="kartu space-y-3 p-4 sm:p-5">
        <h3 class="judul-bagian"><Ikon nama="SlidersHorizontal" :ukuran="17" class="text-violet-600" /> Ambang pemeriksaan TA {{ kas.tahun }}</h3>
        <p class="text-xs text-slate-500">Bawaan mengikuti Juknis BOS 2026 dan Permendikbud 18/2022. Ubah hanya bila ketentuan berubah.</p>
        <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div v-for="[k, label, sat] in LABEL_AMBANG" :key="k"><label class="label" :for="`amb-${k}`">{{ label }}</label>
            <div class="flex items-center gap-2"><input :id="`amb-${k}`" v-model.number="formAmbang[k]" type="number" min="0" class="masukan angka" /><span class="text-xs text-slate-500">{{ sat }}</span></div></div>
        </div>
        <div class="flex justify-end gap-2">
          <button class="tombol-garis" @click="Object.assign(formAmbang, ambangAwal)"><Ikon nama="Undo2" :ukuran="16" class="text-slate-500" /> Bawaan</button>
          <button class="tombol-simpan" @click="simpanAmbang"><Ikon nama="Save" :ukuran="16" /> Simpan ambang</button>
        </div>
      </section>

      <!-- Saring -->
      <div class="kartu flex flex-wrap items-center gap-2 p-3">
        <div class="relative min-w-[12rem] flex-1">
          <Ikon nama="Search" :ukuran="16" class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input v-model="cari" type="search" class="masukan py-2 pl-9" placeholder="Cari temuan, transaksi, penyedia" aria-label="Cari temuan" />
        </div>
        <select v-model="status" class="masukan w-auto py-2" aria-label="Status tindak lanjut">
          <option value="terbuka">Belum selesai</option><option value="semua">Semua status</option>
          <option v-for="(v, k) in STATUS_TEMUAN" :key="k" :value="k">{{ v.label }}</option>
        </select>
        <button v-if="kelompok || prioritas || cari" class="tombol-garis px-3 py-2 text-sm" @click="kelompok = ''; prioritas = ''; cari = ''"><Ikon nama="X" :ukuran="15" /> Hapus saringan</button>
      </div>

      <!-- Daftar temuan -->
      <div class="space-y-3" data-tur="reviu-daftar">
        <div v-if="!tampil.length" class="kartu flex items-center gap-3 p-6 text-sm text-slate-500">
          <Ikon nama="ShieldCheck" :ukuran="22" class="text-emerald-500" /> {{ temuan.length ? 'Tidak ada temuan untuk saringan ini.' : 'Tidak ada potensi temuan dari data yang tercatat. Tetap periksa dokumen asli sebelum SPJ diserahkan.' }}
        </div>
        <article v-for="(t, i) in terlihat" :key="t.id" :class="['kartu border-l-4 p-4', PRIORITAS[t.prioritas].garis, ['selesai', 'diterima'].includes(t.status) && 'opacity-70']">
          <button class="flex w-full items-start gap-3 text-left" :aria-expanded="!!buka[t.id]" @click="buka[t.id] = !buka[t.id]">
            <span :class="['grid h-9 w-9 shrink-0 place-items-center rounded-xl', KELOMPOK_TEMUAN[t.kelompok].chip]"><Ikon :nama="KELOMPOK_TEMUAN[t.kelompok].ikon" :ukuran="18" /></span>
            <span class="min-w-0 flex-1">
              <span class="flex flex-wrap items-center gap-1.5">
                <span :class="['lencana', PRIORITAS[t.prioritas].chip]">{{ PRIORITAS[t.prioritas].label }}</span>
                <span :class="['lencana', STATUS_TEMUAN[t.status].chip]"><Ikon :nama="STATUS_TEMUAN[t.status].ikon" :ukuran="12" /> {{ STATUS_TEMUAN[t.status].label }}</span>
                <span class="text-[11px] text-slate-500">{{ KELOMPOK_TEMUAN[t.kelompok].judul }}</span>
              </span>
              <span class="mt-1 block font-semibold">{{ i + 1 }}. {{ t.judul }}</span>
              <span v-if="!buka[t.id]" class="mt-0.5 line-clamp-2 block text-xs text-slate-500">{{ t.kondisi }}</span>
            </span>
            <Ikon :nama="buka[t.id] ? 'ChevronUp' : 'ChevronDown'" :ukuran="18" class="mt-2 shrink-0 text-slate-400" />
          </button>

          <div v-if="buka[t.id]" class="mt-3 space-y-3 pl-12 text-sm">
            <div><p class="text-xs font-bold uppercase tracking-wide text-slate-500">Kondisi</p><p>{{ t.kondisi }}</p></div>
            <div><p class="text-xs font-bold uppercase tracking-wide text-slate-500">Kriteria</p><p>{{ t.kriteria }}</p></div>
            <div><p class="text-xs font-bold uppercase tracking-wide text-slate-500">Akibat</p><p>{{ t.akibat }}</p></div>
            <div><p class="text-xs font-bold uppercase tracking-wide text-slate-500">Rekomendasi</p><ol class="list-decimal space-y-1 pl-5"><li v-for="(r, j) in t.rekomendasi" :key="j">{{ r }}</li></ol></div>
            <div v-if="t.tautan?.length">
              <p class="text-xs font-bold uppercase tracking-wide text-slate-500">Transaksi terkait</p>
              <div class="mt-1 flex flex-wrap gap-1.5">
                <button v-for="x in t.tautan.slice(0, 12)" :key="x.id" class="tombol-garis max-w-full px-2.5 py-1 text-xs" @click="router.push(`/belanja/lihat/${x.id}`)">
                  <Ikon nama="ExternalLink" :ukuran="13" class="shrink-0 text-biru" /> <span class="truncate">{{ x.label }}</span></button>
                <span v-if="t.tautan.length > 12" class="self-center text-xs text-slate-500">+{{ t.tautan.length - 12 }} lainnya</span>
              </div>
            </div>
            <div class="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60">
              <p class="mb-1.5 text-xs font-bold uppercase tracking-wide text-slate-500">Tindak lanjut</p>
              <textarea :value="ubah[t.id] ?? t.catatan" rows="2" class="masukan text-sm" :readonly="!auth.isAdmin" placeholder="Catatan/penjelasan: apa yang sudah dilakukan atau mengapa ini bukan masalah" :aria-label="`Catatan tindak lanjut ${t.judul}`" @input="ubah[t.id] = $event.target.value" />
              <div v-if="auth.isAdmin" class="mt-2 flex flex-wrap gap-1.5">
                <button v-for="(v, k) in STATUS_TEMUAN" :key="k" :class="['lencana cursor-pointer px-2.5 py-1', t.status === k ? v.chip + ' ring-2 ring-current' : 'bg-white text-slate-600 dark:bg-slate-900 dark:text-slate-300']" @click="simpanTindak(t, k)">
                  <Ikon :nama="v.ikon" :ukuran="13" /> {{ v.label }}</button>
              </div>
              <p v-if="tindak[t.id]?.waktu" class="mt-1.5 text-[11px] text-slate-500">Diperbarui {{ tanggalPanjang(tindak[t.id].waktu.slice(0, 10)) }}</p>
            </div>
          </div>
        </article>
        <PemuatBertahap :sisa="sisa" @lagi="lagi" />
      </div>

      <!-- Riwayat per bulan -->
      <section v-if="daftarRiwayat.length" class="kartu space-y-2 p-4 sm:p-5">
        <h3 class="judul-bagian"><Ikon nama="ChartColumn" :ukuran="17" class="text-biru" /> Riwayat per bulan <span class="text-xs font-normal text-slate-500">— temuan yang masih perlu tindakan</span></h3>
        <div v-for="r in daftarRiwayat" :key="r.k" class="flex items-center gap-3 text-sm">
          <span class="w-24 shrink-0 text-xs text-slate-500">{{ r.bulan }}</span>
          <div class="flex h-4 min-w-0 flex-1 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
            <div class="h-full bg-rose-500" :style="{ width: (r.tinggi / maksRiwayat) * 100 + '%' }" :title="`Tinggi ${r.tinggi}`" />
            <div class="h-full bg-amber-400" :style="{ width: (r.sedang / maksRiwayat) * 100 + '%' }" :title="`Sedang ${r.sedang}`" />
            <div class="h-full bg-slate-400" :style="{ width: (r.rendah / maksRiwayat) * 100 + '%' }" :title="`Rendah ${r.rendah}`" />
          </div>
          <span class="w-40 shrink-0 text-right text-xs"><b class="text-rose-600">{{ r.tinggi }}</b> · <b class="text-amber-600">{{ r.sedang }}</b> · <b class="text-slate-500">{{ r.rendah }}</b> <span class="text-slate-400">| {{ r.selesai }} ditindaklanjuti</span></span>
        </div>
        <p class="text-[11px] text-slate-500">Potret tersimpan otomatis setiap bulan saat halaman ini dibuka. Merah = tinggi, kuning = sedang, abu = rendah.</p>
      </section>

      <!-- Rincian pemeriksaan -->
      <section class="kartu space-y-2 p-4 sm:p-5">
        <h3 class="judul-bagian"><Ikon nama="ListChecks" :ukuran="17" class="text-emerald-600" /> Yang diperiksa</h3>
        <div v-for="d in hasil.diperiksa" :key="d.kelompok" class="flex items-center gap-3 text-sm">
          <span :class="['grid h-7 w-7 shrink-0 place-items-center rounded-lg', KELOMPOK_TEMUAN[d.kelompok].chip]"><Ikon :nama="KELOMPOK_TEMUAN[d.kelompok].ikon" :ukuran="14" /></span>
          <span class="flex-1">{{ d.judul }}</span>
          <span class="text-right text-xs text-slate-500">{{ d.jumlah }} {{ d.satuan || 'transaksi' }}</span>
          <Ikon :nama="hitung.perKelompok[d.kelompok] ? 'CircleAlert' : 'CircleCheck'" :ukuran="17" :class="hitung.perKelompok[d.kelompok] ? 'text-amber-500' : 'text-emerald-500'" />
        </div>
        <p class="flex gap-2 rounded-xl bg-slate-50 p-3 text-xs text-slate-500 dark:bg-slate-800/60"><Ikon nama="Info" :ukuran="15" class="shrink-0" /> {{ BATAS_REVIU }}</p>
      </section>
    </template>

    <CetakSurat v-if="cetak" :judul="`Laporan Reviu SPJ TA ${kas.tahun}`" @tutup="cetak = false">
      <template #default="{ profil: pr, pejabat }">
        <DokReviuSpj :profil="pr" :tahun="kas.tahun" :temuan="temuan" :risiko="risiko" :hitung="hitung" :diperiksa="hasil.diperiksa"
                     :riwayat="daftarRiwayat" :kepsek="pejabat('kepala_sekolah', hariIni)" :bendahara="pejabat('bendahara_bosp', hariIni)" />
      </template>
    </CetakSurat>
  </div>
</template>
