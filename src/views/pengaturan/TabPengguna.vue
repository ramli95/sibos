<script setup>
import { konfirmasi } from '@/utils/konfirmasi'
import { ref, reactive, computed, onMounted } from 'vue'
import { PERAN, SEMUA_PERAN } from '@/config/peran'
import { modePratinjau } from '@/services/supabase'
import { daftarPengguna, buatPengguna, ubahPeran } from '@/services/pengguna'
import { panggilFungsi } from '@/services/basisdata'
import { simpanSatu } from '@/services/catatan'
import { useNotifikasi } from '@/stores/notifikasi'
import { useAuth } from '@/stores/auth'
import Ikon from '@/components/Ikon.vue'
import TombolWa from '@/components/TombolWa.vue'
import KirimWaKas from '@/views/kaslain/KirimWaKas.vue'
import { muatPegawai } from '@/services/master'
import { formatNip } from '@/utils/validasi'

const notif = useNotifikasi()
const auth = useAuth()
const daftar = ref([])
const memuat = ref(true)
const formTerbuka = ref(false)
const hasilAkun = ref(null)
const f = reactive({ nama: '', username: '', email: '', nip: '', peran: ['tim_bos'], id_pegawai: '' })

/* ---------- Sinkron dengan Data Pegawai (no. 16–17) ---------- */
const pegawai = ref([])
const namaGelar = (p) => [p.gelar_depan, p.nama].filter(Boolean).join(' ') + (p.gelar ? `, ${p.gelar}` : '')
const pegawaiDari = (u) => pegawai.value.find((p) => p.id === u.id_pegawai) || (u.nip ? pegawai.value.find((p) => p.nip && p.nip === u.nip) : null)
const belumPunyaAkun = computed(() => pegawai.value.filter((p) => p.aktif !== false && !daftar.value.some((u) => pegawaiDari(u)?.id === p.id)))
function pilihPegawai(id) {
  const p = pegawai.value.find((x) => x.id === id)
  if (!p) return
  const usr = String(p.nama || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z\s]/g, '').trim().split(/\s+/)
  Object.assign(f, { nama: namaGelar(p), nip: p.nip || '', email: f.email || p.email || '', username: f.username || (usr.length > 1 ? `${usr[0]}.${usr[usr.length - 1]}` : usr[0] || ''), id_pegawai: p.id })
}

const CONTOH = [
  { uid: 'pratinjau', nama: 'Ramli, S.Pd., M.Pd., Gr.', username: 'ramli', email: 'ramli51@guru.sma.belajar.id', peran: ['bendahara'], aktif: true },
  { uid: 'c2', nama: 'Muhammad Warham, S.Ag., M.Pd.I.', username: 'warham', email: '', peran: ['kepala_sekolah'], aktif: true, wajib_ganti_password: true },
]

async function muat() {
  memuat.value = true
  try {
    ;[daftar.value, pegawai.value] = await Promise.all([modePratinjau ? CONTOH : daftarPengguna(), modePratinjau ? [] : muatPegawai({ denganRahasia: false }).catch(() => [])])
  } finally { memuat.value = false }
}
onMounted(muat)

async function simpan() {
  if (!f.peran.length) return notif.kabari('Pilih minimal satu peran.', 'galat')
  if (modePratinjau) return notif.kabari('Mode Pratinjau: akun tidak disimpan.', 'info')
  try {
    const pg = pegawai.value.find((x) => x.id === f.id_pegawai)
    const info = { nama: f.nama, no: pg?.no_wa || '', peran: f.peran.map((k) => PERAN[k]?.label || k).join(', ') }
    hasilAkun.value = { ...(await buatPengguna({ ...f })), ...info }
    Object.assign(f, { nama: '', username: '', email: '', nip: '', peran: ['tim_bos'], id_pegawai: '' })
    formTerbuka.value = false
    await muat()
  } catch (e) { notif.kabari(e.message, 'galat') }
}

// Sinkron dengan Data Pegawai: nama, NIP, dan tautan pegawai diperbarui untuk akun yang cocok (tautan atau NIP sama)
const sinkron = ref(false)
const perluSinkron = computed(() => daftar.value.map((u) => ({ u, pg: pegawaiDari(u) })).filter(({ u, pg }) => pg && (u.id_pegawai !== pg.id || (pg.nip && u.nip !== pg.nip) || u.nama !== namaGelar(pg))))
async function sinkronkan() {
  if (!perluSinkron.value.length) return notif.kabari('Semua akun sudah sesuai Data Pegawai.')
  if (!(await konfirmasi(`Perbarui ${perluSinkron.value.length} akun mengikuti Data Pegawai (nama, NIP)?`))) return
  sinkron.value = true
  try {
    for (const { u, pg } of perluSinkron.value) await simpanSatu('pengguna', u.uid, { nama: namaGelar(pg), nip: pg.nip || '', id_pegawai: pg.id }, `Menyinkronkan akun ${u.username || u.nama} dengan Data Pegawai`)
    notif.kabari('Akun disinkronkan.'); await muat()
  } catch (e) { notif.kabari(e.message, 'galat') } finally { sinkron.value = false }
}

async function alihPeran(p, kunci) {
  if (kunci === 'bendahara') return notif.kabari('Peran Bendahara dialihkan lewat Serah Terima Bendahara.', 'info')
  const baru = p.peran.includes(kunci) ? p.peran.filter((x) => x !== kunci) : [...p.peran, kunci]
  if (modePratinjau) { p.peran = baru; return }
  try { await ubahPeran(p, baru, p.aktif !== false); p.peran = baru; notif.kabari('Peran diperbarui.') } catch (e) { notif.kabari(e.message, 'galat') }
}

async function alihAktif(p) {
  if (p.uid === auth.pengguna?.uid) return notif.kabari('Anda tidak dapat menonaktifkan akun sendiri.', 'galat')
  const aktif = p.aktif === false
  if (modePratinjau) { p.aktif = aktif; return }
  try { await ubahPeran(p, p.peran, aktif); p.aktif = aktif } catch (e) { notif.kabari(e.message, 'galat') }
}

async function hapusAkun(p) {
  if (p.uid === auth.pengguna?.uid) return notif.kabari('Akun sendiri tidak bisa dihapus.', 'galat')
  if (!(await konfirmasi(`Hapus akun ${p.nama} (${p.username}) secara permanen? Ia tidak bisa login lagi. Data transaksi yang pernah ia catat tetap tersimpan.`, { judul: 'Hapus akun pengguna', ya: 'Hapus permanen', nada: 'bahaya' }))) return
  if (modePratinjau) { daftar.value = daftar.value.filter((x) => x.uid !== p.uid); return notif.kabari('Mode Pratinjau: akun dihapus dari daftar contoh.', 'info') }
  try {
    await panggilFungsi('sibos_hapus_pengguna', { uid_target: p.uid })
    daftar.value = daftar.value.filter((x) => x.uid !== p.uid)
    notif.kabari(`Akun ${p.nama} dihapus.`)
  } catch (e) { notif.kabari(e.message, 'galat') }
}

const ubahPeranDi = ref(null) // pengguna yang perannya sedang diubah
const mereset = ref('')
async function resetPassword(p) {
  if (!(await konfirmasi(`Buat password sementara untuk ${p.nama}? Password lamanya tidak berlaku lagi.`))) return
  mereset.value = p.uid
  try {
    const r = await panggilFungsi('sibos_reset_password', { uid_target: p.uid })
    hasilAkun.value = { username: r.username, password: r.password, reset: true, nama: p.nama, no: pegawaiDari(p)?.no_wa || '' }
    p.wajib_ganti_password = true
  } catch (e) { notif.kabari(e.message, 'galat') } finally { mereset.value = '' }
}

const tautanLogin = () => `${location.origin}${location.pathname}`
const teksAkun = (h) => `Alamat: ${tautanLogin()}\nUsername: ${h.username}\nPassword sementara: ${h.password}`
const waAkun = ref(false)
const dataWaAkun = (j) => ({ nama: hasilAkun.value.nama || '', tautan: tautanLogin(), username: hasilAkun.value.username, password: hasilAkun.value.password, peran: hasilAkun.value.peran || '-', admin: auth.pengguna?.nama || 'Admin' })
const salin = (t) => navigator.clipboard?.writeText(t).then(() => notif.kabari('Disalin.'))
</script>

<template>
  <div class="space-y-5">
    <!-- Kartu peralihan bendahara -->
    <section class="relative overflow-hidden rounded-2xl bg-gradient-to-r from-navy to-biru p-5 text-white shadow">
      <div class="flex flex-wrap items-center gap-4">
        <span class="grid h-12 w-12 place-items-center rounded-2xl bg-white/20"><Ikon nama="Repeat" :ukuran="24" /></span>
        <div class="min-w-0 flex-1">
          <h3 class="text-lg font-bold">Serah Terima Bendahara</h3>
          <p class="text-sm text-white/85">Alihkan peran Admin ke bendahara baru: akun, periode pejabat, dan pemilik sistem berpindah sekaligus, tercatat di log.</p>
        </div>
        <RouterLink to="/serah-terima/akun" class="tombol bg-white text-navy hover:bg-blue-50"><Ikon nama="ArrowRightLeft" :ukuran="17" /> Mulai serah terima</RouterLink>
      </div>
    </section>

    <!-- Akun baru dibuat / password direset: pop-up -->
    <Teleport to="body">
      <div v-if="hasilAkun && !waAkun" class="fixed inset-0 z-[70] grid place-items-end bg-slate-900/45 sm:place-items-center sm:p-4">
        <div class="w-full max-w-md rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl dark:bg-slate-900" role="dialog" aria-modal="true">
          <div class="flex items-start gap-3">
            <span :class="['grid h-11 w-11 shrink-0 place-items-center rounded-2xl text-white', hasilAkun.reset ? 'bg-amber-500' : 'bg-emerald-600']"><Ikon :nama="hasilAkun.reset ? 'KeyRound' : 'UserPlus'" :ukuran="22" /></span>
            <div class="min-w-0 flex-1">
              <h3 class="judul-bagian">{{ hasilAkun.reset ? 'Password sementara dibuat' : 'Akun berhasil dibuat' }}</h3>
              <p class="truncate text-sm text-slate-500">{{ hasilAkun.nama || '—' }}</p>
            </div>
          </div>
          <dl class="mt-4 space-y-2 rounded-2xl bg-slate-50 p-3 text-sm dark:bg-slate-800">
            <div class="flex justify-between gap-3"><dt class="text-slate-500">Alamat login</dt><dd class="truncate font-medium">{{ tautanLogin() }}</dd></div>
            <div class="flex justify-between gap-3"><dt class="text-slate-500">Username</dt><dd class="kode font-semibold">{{ hasilAkun.username }}</dd></div>
            <div class="flex justify-between gap-3"><dt class="text-slate-500">Password sementara</dt><dd class="kode text-base font-bold text-biru dark:text-blue-300">{{ hasilAkun.password }}</dd></div>
            <div v-if="hasilAkun.peran" class="flex justify-between gap-3"><dt class="text-slate-500">Peran</dt><dd class="text-right font-medium">{{ hasilAkun.peran }}</dd></div>
          </dl>
          <p class="mt-3 flex gap-2 rounded-xl bg-amber-50 p-2.5 text-xs text-amber-800 dark:bg-amber-950/40 dark:text-amber-200"><Ikon nama="Info" :ukuran="15" class="mt-px shrink-0" /> Password sementara hanya tampil sekali. Saat login pertama, pengguna wajib membuat password sendiri.</p>
          <div class="mt-4 grid gap-2 sm:grid-cols-2">
            <TombolWa :label="hasilAkun.reset ? 'Kabari reset lewat WA' : 'Kirim info akun lewat WA'" class="sm:col-span-2" @click="waAkun = true" />
            <button class="tombol-garis" @click="salin(teksAkun(hasilAkun))"><Ikon nama="Copy" :ukuran="16" /> Salin</button>
            <button class="tombol bg-rose-600 text-white hover:bg-rose-700" @click="hasilAkun = null"><Ikon nama="X" :ukuran="16" /> Tutup</button>
          </div>
        </div>
      </div>
    </Teleport>
    <Teleport to="body">
      <div v-if="ubahPeranDi" class="fixed inset-0 z-[70] grid place-items-end bg-slate-900/45 sm:place-items-center sm:p-4" @click.self="ubahPeranDi = null">
        <div class="w-full max-w-md rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl dark:bg-slate-900" role="dialog" aria-modal="true" aria-label="Ubah peran">
          <div class="mb-3 flex items-center gap-3">
            <span class="grid h-10 w-10 place-items-center rounded-xl ikon-chip"><Ikon nama="UserCog" :ukuran="20" /></span>
            <div class="min-w-0 flex-1"><h3 class="judul-bagian">Ubah peran</h3><p class="truncate text-sm text-slate-500">{{ ubahPeranDi.nama }}</p></div>
            <button class="grid h-9 w-9 place-items-center rounded-xl text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800" aria-label="Tutup" @click="ubahPeranDi = null"><Ikon nama="X" :ukuran="20" /></button>
          </div>
          <div class="space-y-1.5">
            <button v-for="k in SEMUA_PERAN" :key="k" type="button" :disabled="k === 'bendahara'" @click="alihPeran(ubahPeranDi, k)"
                    :class="['flex w-full items-center gap-3 rounded-xl border p-2.5 text-left text-sm', ubahPeranDi.peran?.includes(k) ? 'border-biru bg-biru/5 dark:bg-blue-950/30' : 'border-slate-200 dark:border-slate-700', k === 'bendahara' && 'opacity-60']">
              <span :class="['grid h-6 w-6 shrink-0 place-items-center rounded-md border', ubahPeranDi.peran?.includes(k) ? 'border-biru bg-biru text-white' : 'border-slate-300 dark:border-slate-600']"><Ikon v-if="ubahPeranDi.peran?.includes(k)" nama="Check" :ukuran="14" /></span>
              <span :class="['lencana shrink-0', PERAN[k].warna]"><Ikon :nama="PERAN[k].ikon" :ukuran="12" /> {{ PERAN[k].singkat }}</span>
              <span class="min-w-0 flex-1 text-xs text-slate-500">{{ k === 'bendahara' ? 'Dialihkan lewat Serah Terima' : PERAN[k].ket || PERAN[k].label }}</span>
            </button>
          </div>
          <button class="tombol-utama mt-4 w-full justify-center" @click="ubahPeranDi = null"><Ikon nama="Check" :ukuran="17" /> Selesai</button>
        </div>
      </div>
    </Teleport>
    <KirimWaKas v-if="hasilAkun && waAkun" :nama="hasilAkun.nama" :no="hasilAkun.no" :jenis="[hasilAkun.reset ? 'akun_reset' : 'akun_baru']" :data="dataWaAkun" :acuan="`akun:${hasilAkun.username}`" @tutup="waAkun = false" />

    <!-- Daftar pengguna -->
    <section class="kartu overflow-hidden">
      <div class="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-5 dark:border-slate-700">
        <h3 class="flex items-center gap-2.5 font-bold" :title="'Peran: ' + SEMUA_PERAN.map((k) => PERAN[k].label).join(', ')">
          <span class="grid h-8 w-8 place-items-center rounded-lg bg-biru/10 text-biru dark:bg-blue-400/15 dark:text-blue-300"><Ikon nama="UsersRound" :ukuran="17" /></span>
          Pengguna
        </h3>
        <button class="tombol-garis" :disabled="sinkron" title="Samakan nama & NIP akun dengan Data Pegawai" @click="sinkronkan"><Ikon nama="RefreshCw" :ukuran="17" :class="['text-[#22A08D]', sinkron && 'animate-spin']" /> Sinkron pegawai<span v-if="perluSinkron.length" class="lencana bg-amber-100 text-amber-700">{{ perluSinkron.length }}</span></button>
        <button class="tombol-utama" @click="formTerbuka = !formTerbuka"><Ikon nama="UserPlus" :ukuran="17" /> Tambah pengguna</button>
      </div>

      <form v-if="formTerbuka" class="grid gap-3 border-b border-slate-200 bg-slate-50 p-5 sm:grid-cols-2 dark:border-slate-700 dark:bg-slate-900/40" @submit.prevent="simpan">
        <div class="sm:col-span-2">
          <label class="label" for="ppg">Ambil dari Data Pegawai</label>
          <select id="ppg" class="masukan" :value="f.id_pegawai" @change="pilihPegawai($event.target.value)">
            <option value="">— Bukan pegawai / isi manual (mis. Komite) —</option>
            <option v-for="p in belumPunyaAkun" :key="p.id" :value="p.id">{{ namaGelar(p) }}{{ p.jabatan ? ` · ${p.jabatan}` : '' }}</option>
          </select>
          <p class="mt-1 text-xs text-slate-500">Nama, NIP, dan email terisi dari Data Pegawai dan akun tertaut ke pegawai tersebut. {{ belumPunyaAkun.length }} pegawai aktif belum punya akun.</p>
        </div>
        <div><label class="label" for="pn">Nama lengkap & gelar</label><input id="pn" v-model="f.nama" class="masukan" required /></div>
        <div><label class="label" for="pu">Username</label><input id="pu" v-model="f.username" class="masukan" autocapitalize="none" required placeholder="huruf kecil, mis. warham" /></div>
        <div><label class="label" for="pe">Email (opsional, untuk lupa password)</label><input id="pe" v-model="f.email" type="email" class="masukan" /></div>
        <div><label class="label" for="pnip">NIP (opsional)</label><input id="pnip" v-model="f.nip" class="masukan kode" maxlength="18" inputmode="numeric" /></div>
        <fieldset class="sm:col-span-2">
          <legend class="label">Peran</legend>
          <div class="flex flex-wrap gap-2">
            <label v-for="k in SEMUA_PERAN.filter((x) => x !== 'bendahara')" :key="k"
                   :class="['flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-sm font-semibold transition',
                            f.peran.includes(k) ? 'border-biru bg-biru/10 text-biru dark:text-blue-300' : 'border-slate-300 dark:border-slate-600']">
              <input v-model="f.peran" type="checkbox" :value="k" class="sr-only" /><Ikon :nama="PERAN[k].ikon" :ukuran="15" /> {{ PERAN[k].label }}
            </label>
          </div>
        </fieldset>
        <ul v-if="f.peran.some((k) => PERAN[k].ket)" class="space-y-1 text-xs text-slate-600 sm:col-span-2 dark:text-slate-300">
          <li v-for="k in f.peran.filter((x) => PERAN[x].ket)" :key="k" class="flex gap-1.5"><Ikon :nama="PERAN[k].ikon" :ukuran="13" class="mt-0.5 shrink-0 text-biru" /><span><b>{{ PERAN[k].label }}:</b> {{ PERAN[k].ket }}</span></li>
        </ul>
        <div class="flex gap-2 sm:col-span-2">
          <button class="tombol-utama"><Ikon nama="UserPlus" :ukuran="17" /> Buat akun</button>
          <button type="button" class="tombol-garis" @click="formTerbuka = false">Batal</button>
        </div>
      </form>

      <div v-if="memuat" class="p-8 text-center text-sm text-slate-500"><Ikon nama="RefreshCw" class="inline animate-spin" /> Memuat…</div>
      <ul v-else class="divide-y divide-slate-200 dark:divide-slate-700">
        <li v-for="p in daftar" :key="p.uid" :class="['flex flex-wrap items-center gap-3 p-4', p.aktif === false && 'opacity-55']">
          <span class="grid h-10 w-10 place-items-center rounded-xl bg-biru text-sm font-bold text-white">{{ p.nama?.[0] }}</span>
          <div class="min-w-[12rem] flex-1">
            <p class="font-semibold">{{ p.nama }}</p>
            <p class="text-xs text-slate-500">@{{ p.username }}<template v-if="p.email"> · {{ p.email }}</template>
              <span v-if="p.wajib_ganti_password" class="ml-1 text-amber-600">· belum login pertama</span></p>
            <p class="mt-0.5 flex items-center gap-1 text-xs" :class="pegawaiDari(p) ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400'">
              <Ikon :nama="pegawaiDari(p) ? 'Link' : 'Unlink'" :ukuran="12" /> {{ pegawaiDari(p) ? `Data Pegawai: ${pegawaiDari(p).jabatan || pegawaiDari(p).status_kepegawaian}` : 'Tidak tertaut ke Data Pegawai' }}</p>
          </div>
          <div class="flex flex-wrap items-center gap-1.5 sm:max-w-[16rem] sm:justify-end">
            <span v-for="k in SEMUA_PERAN.filter((x) => p.peran?.includes(x))" :key="k" :class="['lencana', PERAN[k].warna]"><Ikon :nama="PERAN[k].ikon" :ukuran="12" /> {{ PERAN[k].singkat }}</span>
            <span v-if="!p.peran?.length" class="text-xs text-slate-400">Belum ada peran</span>
          </div>
          <div class="ml-auto flex shrink-0 items-center gap-0.5">
            <button type="button" title="Ubah peran" :aria-label="`Ubah peran ${p.nama}`" class="grid h-9 w-9 place-items-center rounded-lg text-biru hover:bg-blue-50 dark:hover:bg-blue-950/40" @click="ubahPeranDi = p"><Ikon nama="UserCog" :ukuran="17" /></button>
            <button type="button" :class="['grid h-9 w-9 place-items-center rounded-lg', p.uid === auth.pengguna?.uid ? 'invisible' : 'text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-950/40']" :disabled="p.uid === auth.pengguna?.uid || mereset === p.uid" title="Reset password (password sementara)" @click="resetPassword(p)">
              <Ikon nama="KeyRound" :ukuran="17" :class="mereset === p.uid && 'animate-pulse'" />
            </button>
            <button type="button" @click="alihAktif(p)" :title="p.aktif === false ? 'Aktifkan' : 'Nonaktifkan'"
                    :class="['grid h-9 w-9 place-items-center rounded-lg', p.aktif === false ? 'text-emerald-600 hover:bg-emerald-50' : 'text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40']">
              <Ikon nama="Power" :ukuran="17" />
            </button>
            <button type="button" title="Hapus akun" :aria-label="`Hapus akun ${p.nama}`" :disabled="p.uid === auth.pengguna?.uid" :class="['grid h-9 w-9 place-items-center rounded-lg', p.uid === auth.pengguna?.uid ? 'invisible' : 'text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40']" @click="hapusAkun(p)">
              <Ikon nama="Trash2" :ukuran="17" />
            </button>
          </div>
        </li>
      </ul>
      <p class="flex gap-2 border-t border-slate-200 p-4 text-xs text-slate-500 dark:border-slate-700">
        <Ikon nama="Info" :ukuran="14" class="mt-0.5" /> Tombol kunci kuning membuat password sementara, tombol daya menonaktifkan sementara, dan tombol tempat sampah menghapus akun secara permanen. Pengguna yang punya email juga bisa memakai "Lupa password" sendiri.
      </p>
    </section>
  </div>
</template>
