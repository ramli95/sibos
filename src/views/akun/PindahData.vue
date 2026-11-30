<script setup>
import { konfirmasi } from '@/utils/konfirmasi'
// Pindah Data: Firebase (SIBOS lama) → Supabase. Dijalankan sekali oleh Bendahara pemilik.
import { ref, reactive, computed } from 'vue'
import { useRouter } from 'vue-router'
import { modePratinjau } from '@/services/supabase'
import {
  EMAIL_PEMILIK, firebaseTersedia, masukFirebase, siapkanAkunSupabase, bacaSemua, tulisSemua, hitungPerKoleksi,
  hitungSupabase, buatAkunPenggunaLain, tutupPemindahan, keluarFirebase,
} from '@/services/pindahFirebase'
import { useAuth } from '@/stores/auth'
import LogoSibos from '@/components/LogoSibos.vue'
import Ikon from '@/components/Ikon.vue'

const router = useRouter()
const auth = useAuth()
const langkah = ref(1)
const sibuk = ref(false)
const galat = ref('')
const kabar = ref('')
const f = reactive({ email: EMAIL_PEMILIK, password: '', lihat: false })
const lama = ref(null) // { uid, nama }
const hasilBaca = ref(null) // { dokumen, lewati }
const hitungFb = ref({})
const hitungSb = ref({})
const akunLain = ref([])

const daftarLangkah = [
  { no: 1, judul: 'Masuk', ikon: 'KeyRound' },
  { no: 2, judul: 'Salin data', ikon: 'DatabaseZap' },
  { no: 3, judul: 'Cocokkan', ikon: 'ListChecks' },
  { no: 4, judul: 'Akun pengguna', ikon: 'UsersRound' },
  { no: 5, judul: 'Selesai', ikon: 'CircleCheck' },
]

const baris = computed(() => {
  const kunci = [...new Set([...Object.keys(hitungFb.value), ...Object.keys(hitungSb.value)])].sort()
  return kunci.map((k) => ({ k, fb: hitungFb.value[k] || 0, sb: hitungSb.value[k] || 0 }))
})
const semuaCocok = computed(() => baris.value.length > 0 && baris.value.every((b) => b.sb >= b.fb))
const totalFb = computed(() => baris.value.reduce((s, b) => s + b.fb, 0))
const totalSb = computed(() => baris.value.reduce((s, b) => s + b.sb, 0))

async function jalankan(fn) {
  galat.value = ''
  sibuk.value = true
  try { await fn() } catch (e) { galat.value = e.message || String(e) } finally { sibuk.value = false; kabar.value = '' }
}

const mulaiMasuk = () => jalankan(async () => {
  kabar.value = 'Masuk ke SIBOS lama (Firebase)…'
  lama.value = await masukFirebase(f.email, f.password)
  kabar.value = 'Menyiapkan akun Supabase…'
  await siapkanAkunSupabase(f.email, f.password, lama.value.uid)
  langkah.value = 2
})

const salinData = () => jalankan(async () => {
  hasilBaca.value = await bacaSemua(lama.value.uid, (t) => { kabar.value = t })
  hitungFb.value = hitungPerKoleksi(hasilBaca.value.dokumen)
  await tulisSemua(hasilBaca.value.dokumen, (t) => { kabar.value = t })
  kabar.value = 'Menghitung data di Supabase…'
  hitungSb.value = await hitungSupabase()
  langkah.value = 3
})

const hitungUlang = () => jalankan(async () => { hitungSb.value = await hitungSupabase() })

const buatAkun = () => jalankan(async () => {
  kabar.value = 'Membuat akun login pengguna lain…'
  akunLain.value = await buatAkunPenggunaLain(hasilBaca.value.dokumen, lama.value.uid)
  langkah.value = 4
})

const tutup = () => jalankan(async () => {
  if (!(await konfirmasi('Tutup pemindahan? Setelah ditutup, data tidak bisa disalin ulang dari Firebase.'))) return
  await tutupPemindahan({ dokumen: totalSb.value, koleksi: baris.value.length })
  await keluarFirebase()
  langkah.value = 5
})

async function keSibos() {
  await auth.muatUlangProfil().catch(() => {})
  router.replace(auth.pengguna ? '/dasbor' : '/masuk')
}

const cetakAkun = () => window.print()
</script>

<template>
  <div class="min-h-dvh bg-slate-50 px-3 py-6 dark:bg-slate-950 sm:px-6">
    <div class="mx-auto max-w-3xl space-y-5">
      <header class="flex items-center gap-3 print:hidden">
        <LogoSibos class="h-11 w-11" />
        <div class="min-w-0 flex-1">
          <h1 class="text-xl font-extrabold">Pindah Data ke Supabase</h1>
          <p class="text-sm text-slate-500">Menyalin seluruh data SIBOS dari Firebase. Dijalankan sekali oleh Bendahara pemilik.</p>
        </div>
        <RouterLink to="/masuk" class="tombol-garis px-3"><Ikon nama="X" :ukuran="16" /> <span class="hidden sm:inline">Tutup</span></RouterLink>
      </header>

      <!-- Penanda langkah -->
      <ol class="kartu flex items-center gap-1 p-2.5 print:hidden">
        <li v-for="(l, i) in daftarLangkah" :key="l.no" class="flex flex-1 items-center gap-1.5">
          <span :class="['grid h-9 w-9 shrink-0 place-items-center rounded-xl text-sm font-bold transition',
                         langkah > l.no ? 'bg-emerald-500 text-white' : langkah === l.no ? 'bg-biru text-white shadow' : 'bg-slate-100 text-slate-400 dark:bg-slate-800']">
            <Ikon :nama="langkah > l.no ? 'Check' : l.ikon" :ukuran="17" />
          </span>
          <span :class="['hidden text-xs font-semibold md:block', langkah === l.no ? '' : 'text-slate-400']">{{ l.judul }}</span>
          <span v-if="i < daftarLangkah.length - 1" class="mx-0.5 h-px flex-1 bg-slate-200 dark:bg-slate-700" />
        </li>
      </ol>

      <p v-if="modePratinjau || !firebaseTersedia()" class="flex items-start gap-2 rounded-2xl bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
        <Ikon nama="TriangleAlert" :ukuran="17" class="mt-0.5 shrink-0" /> Konfigurasi Supabase atau Firebase belum terpasang di versi ini, jadi pemindahan tidak dapat dijalankan.
      </p>

      <!-- 1. Masuk -->
      <section v-if="langkah === 1" class="kartu space-y-4 p-5">
        <div class="flex items-start gap-3">
          <span class="grid h-11 w-11 shrink-0 place-items-center rounded-2xl ikon-chip"><Ikon nama="KeyRound" :ukuran="21" /></span>
          <div>
            <h2 class="font-bold">Masuk dengan akun SIBOS lama</h2>
            <p class="text-sm text-slate-500">Pakai email dan password yang selama ini dipakai di SIBOS. Akun Supabase dibuat dengan password yang sama, jadi Bapak tetap masuk seperti biasa.</p>
          </div>
        </div>
        <ul class="space-y-1.5 rounded-2xl bg-blue-50 p-3 text-sm text-slate-700 dark:bg-blue-950/30 dark:text-slate-200">
          <li class="flex gap-2"><Ikon nama="Info" :ukuran="16" class="mt-0.5 shrink-0 text-biru" /><span>Pastikan di Supabase → Authentication → Sign In / Providers → Email, pilihan <b>Confirm email</b> sudah dimatikan.</span></li>
          <li class="flex gap-2"><Ikon nama="Info" :ukuran="16" class="mt-0.5 shrink-0 text-biru" /><span>Data di Firebase tidak diubah atau dihapus. Pemindahan boleh diulang sampai Bapak menutupnya di langkah terakhir.</span></li>
        </ul>
        <form class="space-y-3" @submit.prevent="mulaiMasuk">
          <div><label class="label" for="em">Email</label><input id="em" v-model="f.email" type="email" class="masukan" autocomplete="username" required /></div>
          <div>
            <label class="label" for="pw">Password SIBOS lama</label>
            <div class="relative">
              <input id="pw" v-model="f.password" :type="f.lihat ? 'text' : 'password'" class="masukan pr-11" autocomplete="current-password" required />
              <button type="button" class="absolute right-1 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-xl text-slate-400 hover:bg-slate-100" @click="f.lihat = !f.lihat"><Ikon :nama="f.lihat ? 'EyeOff' : 'Eye'" :ukuran="17" /></button>
            </div>
          </div>
          <button class="tombol-utama w-full justify-center" :disabled="sibuk || modePratinjau || !firebaseTersedia()">
            <Ikon :nama="sibuk ? 'RefreshCw' : 'LogIn'" :ukuran="17" :class="sibuk && 'animate-spin'" /> {{ sibuk ? kabar || 'Memeriksa…' : 'Masuk & siapkan akun' }}
          </button>
        </form>
      </section>

      <!-- 2. Salin data -->
      <section v-if="langkah === 2" class="kartu space-y-4 p-5">
        <div class="flex items-start gap-3">
          <span class="grid h-11 w-11 shrink-0 place-items-center rounded-2xl ikon-chip-sukses"><Ikon nama="DatabaseZap" :ukuran="21" /></span>
          <div>
            <h2 class="font-bold">Salin semua data</h2>
            <p class="text-sm text-slate-500">Halo, {{ lama?.nama }}. SIBOS akan membaca semua koleksi Firebase, termasuk RKAS per SNP, SSH, foto belanja, data rahasia pegawai, catatan pribadi, dan notifikasi Bapak, lalu menuliskannya ke Supabase.</p>
          </div>
        </div>
        <p class="flex items-center gap-2 rounded-2xl bg-slate-100 p-3 text-sm dark:bg-slate-800"><Ikon nama="Timer" :ukuran="16" class="text-slate-500" /> Biasanya 1–5 menit. Jangan tutup halaman ini selama proses berjalan.</p>
        <button class="tombol-utama w-full justify-center" :disabled="sibuk" @click="salinData">
          <Ikon :nama="sibuk ? 'RefreshCw' : 'Play'" :ukuran="17" :class="sibuk && 'animate-spin'" /> {{ sibuk ? kabar || 'Memproses…' : 'Mulai salin data' }}
        </button>
      </section>

      <!-- 3. Cocokkan -->
      <section v-if="langkah === 3" class="kartu overflow-hidden">
        <header class="flex flex-wrap items-center gap-3 border-b border-slate-200 p-4 dark:border-slate-700">
          <span :class="['grid h-11 w-11 shrink-0 place-items-center rounded-2xl', semuaCocok ? 'ikon-chip-sukses' : 'ikon-chip-peringatan']"><Ikon :nama="semuaCocok ? 'CircleCheck' : 'TriangleAlert'" :ukuran="21" /></span>
          <div class="min-w-0 flex-1">
            <h2 class="font-bold">{{ semuaCocok ? 'Semua data tersalin' : 'Ada jumlah yang belum cocok' }}</h2>
            <p class="text-sm text-slate-500">Firebase {{ totalFb }} dokumen · Supabase {{ totalSb }} dokumen</p>
          </div>
          <button class="tombol-garis px-3" :disabled="sibuk" @click="hitungUlang"><Ikon nama="RefreshCw" :ukuran="16" :class="sibuk && 'animate-spin'" /> Hitung ulang</button>
        </header>
        <div class="max-h-96 overflow-auto">
          <table class="w-full text-sm">
            <thead class="sticky top-0 bg-slate-50 text-left text-xs uppercase text-slate-500 dark:bg-slate-800"><tr><th class="p-2.5">Koleksi</th><th class="p-2.5 text-right">Firebase</th><th class="p-2.5 text-right">Supabase</th><th class="w-10" /></tr></thead>
            <tbody class="divide-y divide-slate-100 dark:divide-slate-800">
              <tr v-for="b in baris" :key="b.k">
                <td class="p-2.5 font-mono text-xs">{{ b.k }}</td>
                <td class="p-2.5 text-right tabular-nums">{{ b.fb }}</td>
                <td class="p-2.5 text-right tabular-nums">{{ b.sb }}</td>
                <td class="p-2.5"><Ikon :nama="b.sb >= b.fb ? 'Check' : 'X'" :ukuran="16" :class="b.sb >= b.fb ? 'text-emerald-500' : 'text-rose-500'" /></td>
              </tr>
            </tbody>
          </table>
        </div>
        <div v-if="hasilBaca?.lewati?.length" class="border-t border-slate-200 p-4 text-xs text-slate-500 dark:border-slate-700">
          <p class="font-semibold text-slate-600 dark:text-slate-300">Tidak terbaca dari Firebase (biasanya memang tidak berisi data):</p>
          <p class="mt-1 break-words">{{ hasilBaca.lewati.join(' · ') }}</p>
        </div>
        <footer class="flex flex-wrap gap-2 border-t border-slate-200 p-4 dark:border-slate-700">
          <button class="tombol-garis" :disabled="sibuk" @click="salinData"><Ikon nama="RotateCcw" :ukuran="16" /> Salin ulang</button>
          <button class="tombol-utama ml-auto" :disabled="sibuk || !semuaCocok" @click="buatAkun">
            <Ikon :nama="sibuk ? 'RefreshCw' : 'UsersRound'" :ukuran="17" :class="sibuk && 'animate-spin'" /> {{ sibuk ? kabar || 'Memproses…' : 'Lanjut: akun pengguna lain' }}
          </button>
        </footer>
      </section>

      <!-- 4. Akun pengguna lain -->
      <section v-if="langkah === 4" class="kartu overflow-hidden">
        <header class="flex items-start gap-3 border-b border-slate-200 p-4 dark:border-slate-700">
          <span class="grid h-11 w-11 shrink-0 place-items-center rounded-2xl ikon-chip"><Ikon nama="UsersRound" :ukuran="21" /></span>
          <div class="min-w-0 flex-1">
            <h2 class="font-bold">Password sementara pengguna lain</h2>
            <p class="text-sm text-slate-500">Password lama tidak bisa dibawa dari Firebase. Berikan password sementara ini ke masing-masing pengguna. Mereka wajib membuat password baru saat pertama masuk. Simpan atau cetak sekarang, karena daftar ini tidak ditampilkan lagi.</p>
          </div>
        </header>
        <table class="w-full text-sm">
          <thead class="bg-slate-50 text-left text-xs uppercase text-slate-500 dark:bg-slate-800"><tr><th class="p-2.5">Nama</th><th class="p-2.5">Username</th><th class="p-2.5">Password sementara</th></tr></thead>
          <tbody class="divide-y divide-slate-100 dark:divide-slate-800">
            <tr v-for="a in akunLain" :key="a.username">
              <td class="p-2.5">{{ a.nama }} <span v-if="!a.aktif" class="text-xs text-slate-400">(nonaktif)</span></td>
              <td class="p-2.5 font-mono">{{ a.username }}</td>
              <td class="p-2.5"><span v-if="a.password" class="font-mono font-bold text-biru">{{ a.password }}</span><span v-else class="text-xs text-rose-600">{{ a.galat }}</span></td>
            </tr>
            <tr v-if="!akunLain.length"><td colspan="3" class="p-6 text-center text-slate-500">Tidak ada pengguna lain.</td></tr>
          </tbody>
        </table>
        <p v-if="akunLain.some((a) => a.galat)" class="border-t border-slate-200 p-4 text-xs text-slate-500 dark:border-slate-700">Akun yang gagal dibuat bisa dibuat ulang nanti lewat Pengaturan → Database → Buat akun login yang belum ada.</p>
        <footer class="flex flex-wrap gap-2 border-t border-slate-200 p-4 print:hidden dark:border-slate-700">
          <button class="tombol-garis" @click="cetakAkun"><Ikon nama="Printer" :ukuran="16" /> Cetak daftar</button>
          <button class="tombol-utama ml-auto" :disabled="sibuk" @click="tutup"><Ikon :nama="sibuk ? 'RefreshCw' : 'Lock'" :ukuran="17" :class="sibuk && 'animate-spin'" /> Tutup pemindahan</button>
        </footer>
      </section>

      <!-- 5. Selesai -->
      <section v-if="langkah === 5" class="kartu p-6 text-center">
        <span class="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br from-emerald-400 to-teal-600 text-white shadow"><Ikon nama="CircleCheck" :ukuran="28" /></span>
        <h2 class="mt-4 text-xl font-bold">SIBOS kini memakai Supabase</h2>
        <p class="mx-auto mt-1 max-w-md text-sm text-slate-500">{{ totalSb }} dokumen tersimpan. Firebase tidak dipakai lagi. Datanya bisa dibiarkan sebagai arsip.</p>
        <button class="tombol-utama mx-auto mt-5" @click="keSibos"><Ikon nama="LayoutDashboard" :ukuran="17" /> Buka SIBOS</button>
      </section>

      <p v-if="galat" class="flex items-start gap-2 rounded-2xl bg-rose-50 px-3.5 py-3 text-sm text-rose-700 dark:bg-rose-950/40 dark:text-rose-300 print:hidden">
        <Ikon nama="TriangleAlert" :ukuran="16" class="mt-0.5 shrink-0" /> {{ galat }}
      </p>
    </div>
  </div>
</template>
