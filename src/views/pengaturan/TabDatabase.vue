<script setup>
import { konfirmasi } from '@/utils/konfirmasi'
// Pengaturan → Database: info Supabase, jumlah data per koleksi, akun login yang belum ada, dan pintu Pindah Data.
import { ref, computed, onMounted } from 'vue'
import { modePratinjau } from '@/services/supabase'
import { getDoc, doc, panggilFungsi, writeBatch } from '@/services/basisdata'
import { db } from '@/services/supabase'
import { buatAkunLogin, passwordSementara } from '@/services/pengguna'
import { useNotifikasi } from '@/stores/notifikasi'
import { tanggalPanjang } from '@/utils/format'
import Ikon from '@/components/Ikon.vue'

const notif = useNotifikasi()
const hitung = ref([])
const migrasi = ref(null)
const tanpaLogin = ref([])
const hasil = ref([])
const sibuk = ref('')
const urlProyek = import.meta.env.VITE_SUPABASE_URL || ''
const refProyek = computed(() => (urlProyek.match(/https:\/\/([a-z0-9]+)\./) || [])[1] || '')
const total = computed(() => hitung.value.reduce((s, x) => s + Number(x.jumlah), 0))

async function muat() {
  if (modePratinjau) return
  sibuk.value = 'muat'
  try {
    const [h, m, t] = await Promise.all([panggilFungsi('sibos_hitung'), getDoc(doc(db, 'sistem', 'migrasi')), panggilFungsi('sibos_akun_tanpa_login')])
    hitung.value = h || []
    migrasi.value = m.exists() ? m.data() : null
    tanpaLogin.value = t || []
  } catch (e) { notif.kabari(e.message, 'galat') } finally { sibuk.value = '' }
}
onMounted(muat)

async function segarkanTabel() {
  sibuk.value = 'tabel'
  try { const n = await panggilFungsi('sibos_segarkan_tabel'); notif.kabari(`Tabel per jenis di Supabase diperbarui (${n} jenis data + rincian).`) } catch (e) { notif.kabari(e.message, 'galat') } finally { sibuk.value = '' }
}

async function buatSemua() {
  if (!(await konfirmasi(`Buat akun login untuk ${tanpaLogin.value.length} pengguna dengan password sementara?`))) return
  sibuk.value = 'akun'
  hasil.value = []
  for (const p of tanpaLogin.value) {
    const sandi = passwordSementara()
    try {
      const idAuth = await buatAkunLogin(p.email_login, sandi)
      await panggilFungsi('sibos_petakan_akun', { id_auth: idAuth, uid_lama: p.uid })
      await writeBatch().update(doc(db, 'pengguna', p.uid), { wajib_ganti_password: true }).commit()
      hasil.value.push({ ...p, password: sandi })
    } catch (e) { hasil.value.push({ ...p, galat: e.message }) }
  }
  sibuk.value = ''
  tanpaLogin.value = (await panggilFungsi('sibos_akun_tanpa_login').catch(() => [])) || []
}
</script>

<template>
  <div class="space-y-5">
    <section class="relative overflow-hidden rounded-2xl bg-gradient-to-br from-emerald-600 to-teal-700 p-5 text-white shadow">
      <Ikon nama="DatabaseZap" :ukuran="90" class="absolute -bottom-4 -right-3 opacity-15" />
      <div class="relative flex flex-wrap items-center gap-4">
        <span class="grid h-12 w-12 place-items-center rounded-2xl bg-white/20"><Ikon nama="Database" :ukuran="24" /></span>
        <div class="min-w-0 flex-1">
          <h2 class="text-lg font-bold">Database Supabase</h2>
          <p class="text-sm text-white/85">Proyek <span class="font-mono">{{ refProyek || '—' }}</span> · {{ total }} dokumen · aturan akses dijaga di database (RLS).</p>
        </div>
        <a v-if="refProyek" :href="`https://supabase.com/dashboard/project/${refProyek}`" target="_blank" rel="noopener" class="tombol bg-white text-emerald-700 hover:bg-emerald-50">
          <Ikon nama="ExternalLink" :ukuran="16" /> Buka dasbor
        </a>
      </div>
    </section>

    <!-- Tabel per jenis -->
    <section class="kartu flex flex-wrap items-center gap-3 p-4">
      <span class="grid h-10 w-10 shrink-0 place-items-center rounded-xl ikon-chip"><Ikon nama="Sheet" :ukuran="18" /></span>
      <div class="min-w-0 flex-1">
        <h3 class="font-bold">Tabel per jenis di Supabase</h3>
        <p class="text-sm text-slate-500">Di Table Editor tampil tabel <b>rekanan, pegawai, belanja, belanja_item, belanja_penerima, agenda_surat, rkas_uraian, setoran_pajak, kas</b>, dan lainnya. Tabel ini hanya-baca, jadi ubah datanya tetap lewat SIBOS. Kolom baru otomatis ikut setiap hari.</p>
      </div>
      <button class="tombol-garis" :disabled="!!sibuk" @click="segarkanTabel"><Ikon nama="RefreshCw" :ukuran="16" :class="sibuk === 'tabel' && 'animate-spin'" /> Segarkan sekarang</button>
    </section>

    <!-- Status pemindahan -->
    <section class="kartu flex flex-wrap items-center gap-3 p-4">
      <span :class="['grid h-10 w-10 shrink-0 place-items-center rounded-xl', migrasi?.selesai ? 'ikon-chip-sukses' : 'ikon-chip-peringatan']">
        <Ikon :nama="migrasi?.selesai ? 'CircleCheck' : 'ArrowRightLeft'" :ukuran="18" />
      </span>
      <div class="min-w-0 flex-1">
        <h3 class="font-bold">Pindah dari Firebase</h3>
        <p class="text-sm text-slate-500">
          <template v-if="migrasi?.selesai">Selesai dan ditutup {{ tanggalPanjang(migrasi.waktu) }}. Data tidak bisa disalin ulang dari Firebase.</template>
          <template v-else>Belum ditutup. Bapak masih bisa menyalin ulang data dari Firebase.</template>
        </p>
      </div>
      <RouterLink v-if="!migrasi?.selesai" to="/pindah" class="tombol-utama"><Ikon nama="DatabaseZap" :ukuran="16" /> Buka Pindah Data</RouterLink>
    </section>

    <!-- Akun login yang belum ada -->
    <section class="kartu overflow-hidden">
      <header class="flex flex-wrap items-center gap-2 border-b border-slate-200 p-4 dark:border-slate-700">
        <h3 class="flex flex-1 items-center gap-2 font-bold"><Ikon nama="KeyRound" :ukuran="18" class="text-biru" /> Akun login yang belum ada</h3>
        <button class="tombol-utama" :disabled="!tanpaLogin.length || !!sibuk" @click="buatSemua">
          <Ikon :nama="sibuk === 'akun' ? 'RefreshCw' : 'UserPlus'" :ukuran="16" :class="sibuk === 'akun' && 'animate-spin'" /> Buat akun login ({{ tanpaLogin.length }})
        </button>
      </header>
      <p v-if="!tanpaLogin.length && !hasil.length" class="p-4 text-sm text-slate-500">Semua pengguna sudah punya akun login.</p>
      <ul v-else class="divide-y divide-slate-100 dark:divide-slate-800">
        <li v-for="p in tanpaLogin" :key="p.uid" class="flex items-center gap-3 p-3 text-sm"><Ikon nama="User" :ukuran="16" class="text-slate-400" /> {{ p.nama }} <span class="font-mono text-xs text-slate-500">@{{ p.username }}</span></li>
        <li v-for="p in hasil" :key="'h' + p.uid" class="flex flex-wrap items-center gap-3 bg-emerald-50/60 p-3 text-sm dark:bg-emerald-950/20">
          <Ikon :nama="p.password ? 'CircleCheck' : 'TriangleAlert'" :ukuran="16" :class="p.password ? 'text-emerald-600' : 'text-rose-600'" />
          {{ p.nama }} <span class="font-mono text-xs">@{{ p.username }}</span>
          <span v-if="p.password" class="ml-auto font-mono font-bold text-biru">{{ p.password }}</span>
          <span v-else class="ml-auto text-xs text-rose-600">{{ p.galat }}</span>
        </li>
      </ul>
    </section>

    <!-- Jumlah per koleksi -->
    <section class="kartu overflow-hidden">
      <header class="flex items-center gap-2 border-b border-slate-200 p-4 dark:border-slate-700">
        <h3 class="flex flex-1 items-center gap-2 font-bold"><Ikon nama="Layers" :ukuran="18" class="text-biru" /> Isi database</h3>
        <button class="tombol-garis px-3" :disabled="!!sibuk" @click="muat"><Ikon nama="RefreshCw" :ukuran="16" :class="sibuk === 'muat' && 'animate-spin'" /> Muat ulang</button>
      </header>
      <div class="grid grid-cols-2 gap-px bg-slate-100 sm:grid-cols-3 dark:bg-slate-800">
        <div v-for="x in hitung" :key="x.koleksi" class="flex items-center justify-between gap-2 bg-white px-3 py-2 text-sm dark:bg-slate-900">
          <span class="truncate font-mono text-xs text-slate-600 dark:text-slate-300">{{ x.koleksi }}</span><b class="tabular-nums">{{ x.jumlah }}</b>
        </div>
      </div>
    </section>
  </div>
</template>
