<script setup>
import { konfirmasi } from '@/utils/konfirmasi'
import { ref, computed, onMounted } from 'vue'
import { useAuth } from '@/stores/auth'
import { useNotifikasi } from '@/stores/notifikasi'
import { modePratinjau } from '@/services/supabase'
import { muatPegawai, simpanPegawai, hapusPegawai, sinkronDariPegawai } from '@/services/master'
import { eksporExcel } from '@/utils/excel'
import { formatNip, formatNpwp, formatWa, hanyaAngka, STATUS_KEPEGAWAIAN } from '@/utils/validasi'
import Ikon from '@/components/Ikon.vue'
import PilihTampilan from '@/components/PilihTampilan.vue'
import GridStat from '@/components/GridStat.vue'
import TombolSalin from '@/components/TombolSalin.vue'
import FormPegawai from './FormPegawai.vue'
import CetakDaftar from '@/components/cetak/CetakDaftar.vue'
import KirimWaKas from '@/views/kaslain/KirimWaKas.vue'
import { useGaji } from '@/stores/gaji'
import { pakaiKasLain } from '@/views/kaslain/pakaiKasLain'
import { rincianWa, jumlah as jumlahKas } from '@/utils/kasLain'
import { simpanDasar } from '@/services/gaji'
import { STATUS_AKTIF, INSTANSI, dataKurang, gajiDiSekolah } from '@/utils/pegawai'
import { KOMPONEN_PENGHASILAN, KOMPONEN_POTONGAN } from '@/config/gaji'
import { rupiah, tanggalPanjang, NAMA_BULAN } from '@/utils/format'

const tampilan = ref('baris')
const auth = useAuth()
const notif = useNotifikasi()
const daftar = ref([])
const memuat = ref(true)
const cari = ref('')
const saring = ref('Semua')
const kelompok = ref('aktif') // aktif | nonaktif (no. 6)
const gaji = useGaji()
const waPegawai = ref(null)
const terpilih = ref(null) // objek pegawai atau {} untuk baru
const menyimpan = ref(false)

const CONTOH = [
  { id: 'c1', nama: 'Ramli', gelar: 'S.Pd., M.Pd., Gr.', nip: '199511152020121007', npwp: '00.000.000.0-805.000', jenis_kelamin: 'L', status_kepegawaian: 'PNS', golongan: 'III/b', pangkat: 'Penata Muda Tingkat I', jabatan: 'Guru BK', terima_tpg: true, no_wa: '6281234567890', aktif: true },
  { id: 'c2', nama: 'Contoh Guru PPPK', gelar: 'S.Pd.', nip: '198803122023212011', nik: '7371000000000002', jenis_kelamin: 'P', status_kepegawaian: 'PPPK', golongan: 'IX', jabatan: 'Guru Matematika', terima_tpg: false, aktif: true },
  { id: 'c3', nama: 'Contoh Tenaga Honorer', gelar: 'S.Kom.', nip: '', jenis_kelamin: 'L', status_kepegawaian: 'Honorer', jabatan: 'Operator Sekolah', aktif: true },
  { id: 'c4', nama: 'Contoh Penjaga Sekolah', nip: '', jenis_kelamin: 'L', status_kepegawaian: 'Honorer', jabatan: 'Penjaga Sekolah', aktif: true },
]

async function muat() {
  memuat.value = true
  try { daftar.value = modePratinjau ? CONTOH : await muatPegawai({ denganRahasia: auth.isAdmin }) }
  catch (e) { notif.kabari(e.message, 'galat') }
  finally { memuat.value = false }
}
onMounted(() => { muat(); if (auth.isAdmin && !modePratinjau) gaji.muat().catch(() => {}) })

const namaLengkap = (p) => [p.gelar_depan, p.nama].filter(Boolean).join(' ') + (p.gelar ? `, ${p.gelar}` : '')
// Salin untuk ARKAS: nama dengan/tanpa gelar (diingat di perangkat ini), NIP & NPWP angka saja.
// Pegawai tanpa NPWP memakai NIK 16 digit (NIK = NPWP orang pribadi).
const pakaiGelar = ref((() => { try { return localStorage.getItem('sibos.salinNama') !== 'tanpa' } catch { return true } })())
function alihGelar(v) { pakaiGelar.value = v; try { localStorage.setItem('sibos.salinNama', v ? 'dengan' : 'tanpa') } catch { /* abaikan */ } }
const namaSalin = (p) => (pakaiGelar.value ? namaLengkap(p) : p.nama)
const npwpDari = (p) => {
  const n = hanyaAngka(p.npwp), k = hanyaAngka(p.nik)
  if (n) return { label: 'NPWP', teks: n, tampil: formatNpwp(n) }
  return k.length === 16 ? { label: 'NIK', teks: k, tampil: k } : null
}
const nonaktifList = computed(() => daftar.value.filter((p) => p.aktif === false))
const aktifSaja = computed(() => daftar.value.filter((p) => (kelompok.value === 'nonaktif' ? p.aktif === false : p.aktif !== false)))
const hasil = computed(() => {
  const q = cari.value.trim().toLowerCase()
  return aktifSaja.value.filter((p) =>
    (saring.value === 'Semua' || p.status_kepegawaian === saring.value) &&
    (!q || [p.nama, p.nip, p.jabatan, p.nuptk, p.npwp, hanyaAngka(p.npwp)].some((v) => String(v || '').toLowerCase().includes(q))))
})

const warnaStatus = {
  PNS: 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300',
  PPPK: 'bg-biru/10 text-biru dark:bg-blue-400/15 dark:text-blue-300',
  Honorer: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300',
}
const statistik = computed(() => {
  const d = daftar.value.filter((p) => p.aktif !== false)
  const n = (s) => d.filter((p) => p.status_kepegawaian === s).length
  const pr = (x) => (d.length ? Math.round((x / d.length) * 100) : 0)
  const tpg = d.filter((p) => p.terima_tpg).length
  const l = d.filter((p) => p.jenis_kelamin === 'L').length
  return [
    { judul: 'Pegawai aktif', nilai: d.length, ikon: 'Users', nada: 'gelap', saring: 'Semua', sub: `${l} laki-laki · ${d.length - l} perempuan` },
    { judul: 'PNS', nilai: n('PNS'), ikon: 'BadgeCheck', nada: 'primer', saring: 'PNS', sub: `${pr(n('PNS'))}% dari pegawai`, persen: pr(n('PNS')) },
    { judul: 'PPPK', nilai: n('PPPK'), ikon: 'Briefcase', nada: 'primer', saring: 'PPPK', sub: `${pr(n('PPPK'))}% dari pegawai`, persen: pr(n('PPPK')) },
    { judul: 'Honorer', nilai: n('Honorer'), ikon: 'UserRound', nada: 'primer', saring: 'Honorer', sub: `${pr(n('Honorer'))}% dari pegawai`, persen: pr(n('Honorer')) },
    { judul: 'Nonaktif', nilai: nonaktifList.value.length, ikon: 'UserMinus', nada: 'gelap', saring: null, sub: 'Pensiun, pindah, meninggal' },
    { judul: 'Penerima TPG', nilai: tpg, ikon: 'Sparkles', nada: 'peringatan', saring: null, sub: 'Tidak boleh menerima honor BOS', persen: pr(tpg) },
  ]
})

async function simpan(data, dasar) {
  if (modePratinjau) { notif.kabari('Mode Pratinjau: data tidak disimpan.', 'info'); terpilih.value = null; return }
  menyimpan.value = true
  try {
    const id = await simpanPegawai(terpilih.value?.id || null, data, terpilih.value)
    // Dasar gaji ikut tersimpan bila tab Dasar Gaji/masa kerja diisi (Bendahara, ASN yang gajinya diurus sekolah)
    if (dasar && auth.isAdmin && ['PNS', 'PPPK'].includes(data.status_kepegawaian) && gajiDiSekolah(data)) {
      const lama = gaji.dasar[id] || {}
      const berubah = Object.keys(dasar).some((k) => JSON.stringify(dasar[k] ?? null) !== JSON.stringify(lama[k] ?? null))
      if (berubah) await simpanDasar(id, { ...lama, ...dasar }, data.nama)
    }
    if (terpilih.value?.id && auth.isAdmin) await sinkronDariPegawai(id, data).catch(() => 0)
    notif.kabari(`Data ${data.nama} tersimpan.`)
    terpilih.value = null
    await muat()
  } catch (e) { notif.kabari(e.message, 'galat') } finally { menyimpan.value = false }
}

async function hapus() {
  const p = terpilih.value
  if (!(await konfirmasi(`Hapus data ${p.nama}? Bila pegawai hanya pindah/pensiun, sebaiknya matikan "Masih aktif bertugas" saja.`))) return
  try { await hapusPegawai(p); notif.kabari('Data pegawai dihapus.'); terpilih.value = null; await muat() } catch (e) { notif.kabari(e.message, 'galat') }
}

/* ---------- WhatsApp ke pegawai (no. 10) ---------- */
const periodeGaji = computed(() => gaji.periode)
const kas = pakaiKasLain()
// Tagihan iuran (Kas Lain) yang belum lunas milik pegawai ini
const tagihanIuran = (p) => kas.tagihan.value.filter((t) => t.status !== 'lunas' && t.sisa > 0 && (t.orang?.id === p.id || samaNama(t.orang?.nama, p)))
const bersih = (x) => String(x || '').toLowerCase().replace(/[^a-z]/g, '')
const samaNama = (n, p) => !!n && [namaLengkap(p), p.nama].some((x) => bersih(x) === bersih(n))
async function bukaWa(p) {
  if (auth.bisa('kas_lain')) await kas.muat().catch(() => {})
  const iuran = auth.bisa('kas_lain') ? tagihanIuran(p) : []
  const kurang = dataKurang(p, { rahasia: auth.isAdmin })
  const kgb = gaji.daftarKgb.find((x) => x.p.id === p.id)
  const barisGaji = gaji.baris.find((b) => b.id === p.id)
  const jenis = ['pegawai_data', ...(kgb?.jatuh_tempo ? ['kgb'] : []), ...(auth.isAdmin && barisGaji?.lengkap ? ['pegawai_gaji'] : []), ...(iuran.length ? ['tagih'] : [])]
  waPegawai.value = {
    p, jenis, awal: kurang.length ? 'pegawai_data' : kgb?.sisa != null && kgb.sisa <= 60 ? 'kgb' : jenis[jenis.length - 1],
    data: (j) => {
      const nama = namaLengkap(p)
      if (j === 'pegawai_data') return { nama, kekurangan: kurang.length ? kurang.map((x, i) => `${i + 1}. ${x}`).join('\n') : '(semua data utama sudah lengkap — mohon periksa kembali bila ada perubahan)' }
      if (j === 'tagih') return { nama, rincian: rincianWa(iuran, kas.namaPos), sisa: rupiah(jumlahKas(iuran, 'sisa')) }
      if (j === 'kgb') return { nama, tmt: kgb ? tanggalPanjang(kgb.jatuh_tempo) : '-', gaji_baru: kgb?.gaji_pokok_baru ? rupiah(kgb.gaji_pokok_baru) : '-' }
      const [th, bl] = String(periodeGaji.value).split('-')
      const komponen = [...KOMPONEN_PENGHASILAN, ...KOMPONEN_POTONGAN].filter((k) => barisGaji?.[k.kunci])
      const rincian = [
        '*Penghasilan*', ...KOMPONEN_PENGHASILAN.filter((k) => barisGaji?.[k.kunci]).map((k) => `- ${k.judul}: ${rupiah(barisGaji[k.kunci])}`), `Jumlah kotor: ${rupiah(barisGaji?.kotor)}`,
        '', '*Potongan*', ...KOMPONEN_POTONGAN.filter((k) => barisGaji?.[k.kunci]).map((k) => `- ${k.judul}: ${rupiah(barisGaji[k.kunci])}`), `Jumlah potongan: ${rupiah(barisGaji?.potongan)}`,
      ]
      return { nama, bulan: `${NAMA_BULAN[Number(bl) - 1] || ''} ${th}`, rincian: komponen.length ? rincian.join('\n') : '-', bersih: rupiah(barisGaji?.bersih) }
    },
  }
}

const cetakTerbuka = ref(false)
const kolomCetak = [
  { judul: 'Nama', nilai: namaLengkap, lebar: '5.5cm' },
  { judul: 'NIP', nilai: (p) => formatNip(p.nip), lebar: '4cm' },
  { judul: 'L/P', nilai: (p) => p.jenis_kelamin, lebar: '1cm', rata: 'tengah' },
  { judul: 'Status', nilai: (p) => p.status_kepegawaian, lebar: '1.8cm', rata: 'tengah' },
  { judul: 'Gol.', nilai: (p) => p.golongan, lebar: '1.3cm', rata: 'tengah' },
  { judul: 'Pangkat', nilai: (p) => p.pangkat, lebar: '4cm' },
  { judul: 'Jabatan', nilai: (p) => p.jabatan },
  { judul: 'TPG', nilai: (p) => (p.terima_tpg ? 'Ya' : '-'), lebar: '1.2cm', rata: 'tengah' },
]

async function ekspor() {
  const kolom = [
    { judul: 'Nama', lebar: 30, nilai: namaLengkap },
    { kunci: 'nip', judul: 'NIP', lebar: 22, nilai: (p) => formatNip(p.nip) },
    { kunci: 'nuptk', judul: 'NUPTK', lebar: 18 },
    { kunci: 'jenis_kelamin', judul: 'L/P', lebar: 5 },
    { kunci: 'tempat_lahir', judul: 'Tempat Lahir', lebar: 14 },
    { kunci: 'tanggal_lahir', judul: 'Tanggal Lahir', lebar: 12, jenis: 'tanggal' },
    { kunci: 'status_kepegawaian', judul: 'Status', lebar: 10 },
    { kunci: 'golongan', judul: 'Gol.', lebar: 7 },
    { kunci: 'pangkat', judul: 'Pangkat', lebar: 20 },
    { kunci: 'jabatan', judul: 'Jabatan', lebar: 24 },
    { kunci: 'tmt_kgb_terakhir', judul: 'TMT KGB', lebar: 12, jenis: 'tanggal' },
    { kunci: 'terima_tpg', judul: 'TPG', lebar: 6 },
    { kunci: 'no_wa', judul: 'No. WA', lebar: 16 },
    ...(auth.isAdmin ? [
      { kunci: 'nik', judul: 'NIK', lebar: 19 }, { kunci: 'npwp', judul: 'NPWP', lebar: 22 },
      { kunci: 'status_kawin', judul: 'Status Kawin', lebar: 12 }, { kunci: 'anak', judul: 'Anak', lebar: 6, jenis: 'angka' }, { kunci: 'jiwa', judul: 'Jiwa', lebar: 6, jenis: 'angka' },
      { kunci: 'bank', judul: 'Bank', lebar: 16 }, { kunci: 'no_rekening', judul: 'No. Rekening', lebar: 18 }, { kunci: 'atas_nama_rekening', judul: 'Atas Nama', lebar: 22 },
    ] : []),
  ]
  try { await eksporExcel({ judul: 'Daftar Pegawai', kolom, baris: hasil.value, namaBerkas: 'Daftar Pegawai SIBOS' }) } catch (e) { notif.kabari(e.message, 'galat') }
}
</script>

<template>
  <div class="space-y-5">
    <!-- Statistik -->
    <GridStat :daftar="statistik.map((s) => ({ ...s, bisaKlik: !!s.saring }))" :memuat="memuat" kolom="sm:grid-cols-3 xl:grid-cols-6"
              :aktif="(s) => !!s.saring && saring === s.saring && s.saring !== 'Semua'" @klik="(s) => (saring = s.saring)" />

    <!-- Alat -->
    <div class="kartu flex flex-wrap items-center gap-2 p-3">
      <div class="relative min-w-[14rem] flex-1">
        <Ikon nama="Search" :ukuran="17" class="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
        <input v-model="cari" class="masukan pl-9" placeholder="Cari nama, NIP, NPWP, jabatan…" />
      </div>
      <div class="flex flex-wrap gap-1">
        <button v-for="s in ['Semua', ...STATUS_KEPEGAWAIAN]" :key="s" @click="saring = s"
                :class="['lencana px-3 py-1.5 text-[13px] transition', saring === s ? 'bg-rose-50 text-rose-800 ring-1 ring-rose-200 dark:bg-rose-400/15 dark:text-rose-200 dark:ring-rose-400/30' : (warnaStatus[s] || 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300')]">{{ s }}</button>
      </div>
      <div class="flex gap-0.5 rounded-xl bg-slate-100 p-1 dark:bg-slate-800" role="group" aria-label="Kelompok pegawai">
        <button v-for="[k, l, ik] in [['aktif', 'Aktif', 'UserCheck'], ['nonaktif', `Nonaktif (${nonaktifList.length})`, 'UserMinus']]" :key="k" type="button" @click="kelompok = k"
                :class="['flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold', kelompok === k ? 'bg-white text-biru shadow dark:bg-slate-700 dark:text-blue-300' : 'text-slate-500']"><Ikon :nama="ik" :ukuran="14" /> {{ l }}</button>
      </div>
      <div class="flex items-center gap-0.5 rounded-xl bg-slate-100 p-1 dark:bg-slate-800" role="group" aria-label="Cara menyalin nama">
        <span class="flex items-center gap-1 pl-2 pr-1 text-xs text-slate-500"><Ikon nama="Copy" :ukuran="13" class="text-biru" /> <span class="hidden sm:inline">Salin nama</span></span>
        <button v-for="[v, l] in [[true, 'Dengan gelar'], [false, 'Tanpa gelar']]" :key="l" type="button" :aria-pressed="pakaiGelar === v" @click="alihGelar(v)"
                :class="['rounded-lg px-2.5 py-1.5 text-xs font-semibold', pakaiGelar === v ? 'bg-white text-biru shadow dark:bg-slate-700 dark:text-blue-300' : 'text-slate-500']">{{ l }}</button>
      </div>
      <PilihTampilan v-model="tampilan" kunci="pegawai" />
      <div class="ml-auto flex flex-wrap gap-2">
        <button class="tombol-garis" @click="cetakTerbuka = true"><Ikon nama="ScanEye" :ukuran="17" class="text-biru" /> Preview</button>
        <template v-if="auth.isAdmin">
          <RouterLink to="/data/format-lain?jenis=pegawai" class="tombol-garis"><Ikon nama="FileUp" :ukuran="17" class="text-biru" /> Impor</RouterLink>
          <button class="tombol-utama" @click="terpilih = {}"><Ikon nama="UserPlus" :ukuran="17" /> Tambah</button>
        </template>
      </div>
    </div>

    <!-- Daftar -->
    <div class="kartu overflow-hidden">
      <div v-if="memuat" class="p-10 text-center text-sm text-slate-500"><Ikon nama="RefreshCw" class="inline animate-spin" /> Memuat data pegawai…</div>
      <div v-else-if="!hasil.length" class="flex flex-col items-center gap-3 p-10 text-center">
        <span class="grid h-14 w-14 place-items-center rounded-2xl ikon-chip"><Ikon nama="Users" :ukuran="26" /></span>
        <p class="font-semibold">{{ daftar.length ? 'Tidak ada yang cocok dengan pencarian.' : 'Belum ada data pegawai.' }}</p>
        <RouterLink v-if="!daftar.length && auth.isAdmin" to="/data/format-lain?jenis=pegawai" class="tombol-utama"><Ikon nama="FileUp" :ukuran="17" /> Impor dari Excel</RouterLink>
      </div>
      <div v-else-if="tampilan === 'kartu'" class="grid gap-3 bg-slate-50 p-3 sm:grid-cols-2 xl:grid-cols-3 dark:bg-slate-900/40">
        <div v-for="p in hasil" :key="p.id" role="button" tabindex="0" :class="['kartu flex cursor-pointer flex-col gap-2 p-4 text-left transition hover:-translate-y-0.5 hover:shadow-md', p.aktif === false && 'opacity-55']" @click="terpilih = p" @keydown.enter.self="terpilih = p">
          <div class="flex items-start gap-3">
            <span class="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-base font-bold ikon-chip">{{ p.nama?.[0] }}</span>
            <div class="min-w-0 flex-1"><p class="flex items-center gap-1"><span class="truncate font-bold">{{ namaLengkap(p) }}</span><TombolSalin ikon-saja :teks="namaSalin(p)" :nama="`Nama ${p.nama}`" /></p><p class="truncate text-xs text-slate-500">{{ p.jabatan || '—' }}</p></div>
            <span :class="['lencana', warnaStatus[p.status_kepegawaian]]">{{ p.status_kepegawaian || '—' }}</span>
          </div>
          <div class="grid grid-cols-2 gap-2 text-xs text-slate-600 dark:text-slate-300">
            <span class="col-span-2"><TombolSalin v-if="p.nip" label="NIP" :teks="hanyaAngka(p.nip)" :tampil="formatNip(p.nip)" :nama="`NIP ${p.nama}`" /><span v-else class="text-slate-400">NIP —</span></span>
            <span v-if="npwpDari(p)" class="col-span-2"><TombolSalin v-bind="npwpDari(p)" :nama="`${npwpDari(p).label} ${p.nama}`" /></span>
            <span class="flex items-center gap-1.5 truncate"><Ikon nama="Award" :ukuran="13" class="text-[#E3A414]" />{{ p.golongan || 'Gol. —' }}</span>
            <span class="flex items-center gap-1.5 truncate"><Ikon nama="Phone" :ukuran="13" class="text-emerald-500" /><span class="kode">{{ formatWa(p.no_wa) || '—' }}</span></span>
          </div>
        </div>
      </div>
      <template v-else>
        <!-- Tabel (layar lebar) -->
        <table class="hidden w-full text-sm md:table">
          <thead class="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500 dark:bg-slate-900/50">
            <tr><th class="px-4 py-3">Nama</th><th class="px-3 py-3">{{ auth.isAdmin ? 'NIP & NPWP' : 'NIP' }}</th><th class="px-3 py-3">Status</th><th class="px-3 py-3">Jabatan</th><th class="hidden px-3 py-3 xl:table-cell">WhatsApp</th><th class="w-24"></th></tr>
          </thead>
          <tbody class="divide-y divide-slate-100 dark:divide-slate-800">
            <tr v-for="p in hasil" :key="p.id" class="cursor-pointer transition hover:bg-blue-50/50 dark:hover:bg-slate-800/50" :class="p.aktif === false && 'opacity-50'" @click="terpilih = p">
              <td class="px-4 py-3">
                <div class="flex items-center gap-3">
                  <span :class="['grid h-9 w-9 shrink-0 place-items-center rounded-xl text-sm font-bold ikon-chip']">{{ p.nama?.[0] }}</span>
                  <div class="min-w-0"><p class="flex items-center gap-1 font-semibold">{{ namaLengkap(p) }}<TombolSalin ikon-saja :teks="namaSalin(p)" :nama="`Nama ${p.nama}`" /></p>
                    <p v-if="p.aktif === false" class="text-xs text-rose-600">{{ STATUS_AKTIF[p.status_aktif]?.label || 'Nonaktif' }}{{ p.tanggal_nonaktif ? ` sejak ${tanggalPanjang(p.tanggal_nonaktif)}` : '' }}</p>
                    <p v-else-if="!gajiDiSekolah(p)" class="text-xs text-biru">{{ INSTANSI[p.instansi_induk] }}</p>
                    <p v-else-if="p.terima_tpg" class="text-xs text-amber-700 dark:text-amber-300">Penerima TPG</p></div>
                </div>
              </td>
              <td class="px-3 py-2">
                <div class="flex flex-col items-start whitespace-nowrap">
                  <TombolSalin v-if="p.nip" utuh label="NIP" :teks="hanyaAngka(p.nip)" :tampil="formatNip(p.nip)" :nama="`NIP ${p.nama}`" />
                  <TombolSalin v-if="npwpDari(p)" utuh v-bind="npwpDari(p)" :nama="`${npwpDari(p).label} ${p.nama}`" />
                  <span v-if="!p.nip && !npwpDari(p)" class="text-slate-400">—</span>
                </div>
              </td>
              <td class="px-3 py-3"><span :class="['lencana', warnaStatus[p.status_kepegawaian]]">{{ p.status_kepegawaian || '—' }}</span><span v-if="p.golongan" class="mt-0.5 block text-xs text-slate-500">Gol. {{ p.golongan }}</span></td>
              <td class="px-3 py-3">{{ p.jabatan || '—' }}</td>
              <td class="kode hidden whitespace-nowrap px-3 py-3 text-xs xl:table-cell">{{ formatWa(p.no_wa) || '—' }}</td>
              <td class="px-3"><div class="flex items-center justify-end gap-1">
                <button v-if="auth.isAdmin" type="button" class="grid h-8 w-8 place-items-center rounded-lg bg-emerald-50 text-emerald-600 hover:bg-emerald-100 dark:bg-emerald-950/40" :aria-label="`WhatsApp ${p.nama}`" @click.stop="bukaWa(p)"><Ikon nama="MessageCircle" :ukuran="16" /></button>
                <Ikon :nama="auth.isAdmin ? 'Pencil' : 'Eye'" :ukuran="16" class="text-slate-400" /></div></td>
            </tr>
          </tbody>
        </table>
        <!-- Kartu (HP) -->
        <ul class="divide-y divide-slate-100 md:hidden dark:divide-slate-800">
          <li v-for="p in hasil" :key="p.id" class="flex items-center gap-3 p-4" :class="p.aktif === false && 'opacity-50'" @click="terpilih = p">
            <span :class="['grid h-10 w-10 shrink-0 place-items-center rounded-xl font-bold ikon-chip']">{{ p.nama?.[0] }}</span>
            <div class="min-w-0 flex-1">
              <p class="truncate font-semibold">{{ namaLengkap(p) }}</p>
              <p class="kode truncate text-xs text-slate-500">{{ formatNip(p.nip) || p.jabatan }}</p>
              <div class="mt-1.5 flex flex-wrap gap-1">
                <TombolSalin chip label="Nama" :teks="namaSalin(p)" :nama="`Nama ${p.nama}`" />
                <TombolSalin v-if="p.nip" chip label="NIP" :teks="hanyaAngka(p.nip)" :nama="`NIP ${p.nama}`" />
                <TombolSalin v-if="npwpDari(p)" chip :label="npwpDari(p).label" :teks="npwpDari(p).teks" :nama="`${npwpDari(p).label} ${p.nama}`" />
              </div>
            </div>
            <span :class="['lencana', warnaStatus[p.status_kepegawaian]]">{{ p.status_kepegawaian }}</span>
            <button v-if="auth.isAdmin" type="button" class="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40" :aria-label="`WhatsApp ${p.nama}`" @click.stop="bukaWa(p)"><Ikon nama="MessageCircle" :ukuran="17" /></button>
          </li>
        </ul>
        <p class="border-t border-slate-100 px-4 py-2.5 text-xs text-slate-500 dark:border-slate-800">{{ hasil.length }} dari {{ aktifSaja.length }} pegawai</p>
      </template>
    </div>

    <CetakDaftar v-if="cetakTerbuka" judul="Daftar Pegawai" :subjudul="saring === 'Semua' ? null : `Status ${saring}`" :kolom="kolomCetak" :baris="hasil" excel
                 @tutup="cetakTerbuka = false" @excel="ekspor" />
    <KirimWaKas v-if="waPegawai" :nama="namaLengkap(waPegawai.p)" :no="waPegawai.p.no_wa || ''" :jenis="waPegawai.jenis" :awal="waPegawai.awal" :data="waPegawai.data" :acuan="`pegawai:${waPegawai.p.id}`" @tutup="waPegawai = null" />
    <FormPegawai v-if="terpilih" :pegawai="terpilih.id ? terpilih : null" :boleh-ubah="auth.isAdmin" :lihat-rahasia="auth.isAdmin" :menyimpan="menyimpan"
                 :dasar="auth.isAdmin ? { ...(gaji.dasar[terpilih.id] || {}) } : null"
                 @tutup="terpilih = null" @simpan="simpan" @hapus="hapus" />
  </div>
</template>
