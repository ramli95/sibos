<script setup>
// Administrasi → Paket Kegiatan. Tata Usaha mengunggah surat undangan/kegiatan (dasar), membuat Surat Tugas & SPPD,
// Undangan, Rekomendasi, Izin Siswa dalam satu paket, lalu mengunggah versi bertanda tangan.
// Bendahara menautkan transaksi belanja ke paket → dokumen paket ikut di rincian transaksi & Paket SPJ (LPJ).
import { ref, computed, onMounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { konfirmasi } from '@/utils/konfirmasi'
import { useAuth } from '@/stores/auth'
import { useNotifikasi } from '@/stores/notifikasi'
import { useBelanja } from '@/stores/belanja'
import { paketBaru } from '@/config/suratDinas'
import { muatPaket, muatSuratPaket, simpanPaket, hapusPaket, unggahKePaket, dokumenPaket, ringkasTtd, simpanTtd, lepasTtd, tautkanBelanja } from '@/services/paketKegiatan'
import { muatSemua } from '@/services/catatan'
import { hariTanggal } from '@/utils/suratDinas'
import { keIso, rupiah, tanggalPanjang } from '@/utils/format'
import Ikon from '@/components/Ikon.vue'
import Laci from '@/components/Laci.vue'
import PilihTampilan from '@/components/PilihTampilan.vue'
import PratinjauDrive from '@/components/PratinjauDrive.vue'
import TabSuratTugas from './TabSuratTugas.vue'
import SuratPaket from './SuratPaket.vue'

const props = defineProps({ tahun: { type: Number, required: true } })
const auth = useAuth()
const notif = useNotifikasi()
const route = useRoute()
const router = useRouter()
const belanja = useBelanja()
const daftar = ref([])
const suratSemua = ref([])
const memuat = ref(true)
const cari = ref('')
const tampilan = ref('kartu')
const saring = ref('semua') // semua | bos | belum_ttd | belum_tautan

async function muat() {
  memuat.value = true
  try {
    const [p, s] = await Promise.all([muatPaket(props.tahun).catch(() => []), muatSemua('surat_dinas', ['tahun', props.tahun]).catch(() => [])])
    daftar.value = p.sort((a, b) => String(b.tanggal_mulai).localeCompare(String(a.tanggal_mulai)))
    suratSemua.value = s.filter((x) => x.id_paket)
  } finally { memuat.value = false }
}
onMounted(() => { muat(); if (auth.bisa('belanja')) belanja.muat({ tahun: props.tahun, latar: true }).catch(() => {}) })
watch(() => props.tahun, muat)

const suratDari = (p) => suratSemua.value.filter((s) => s.id_paket === p.id)
const tampil = computed(() => {
  const q = cari.value.trim().toLowerCase()
  return daftar.value.filter((p) => {
    if (q && ![p.nama, p.tempat, p.penyelenggara].some((v) => String(v || '').toLowerCase().includes(q))) return false
    if (saring.value === 'bos') return p.biaya_bos
    if (saring.value === 'belum_ttd') { const r = ringkasTtd(p, suratDari(p)); return r.ada < r.semua }
    if (saring.value === 'belum_tautan') return p.biaya_bos && !(p.belanja || []).length
    return true
  })
})
const hitung = computed(() => ({
  bos: daftar.value.filter((p) => p.biaya_bos).length,
  belumTautan: daftar.value.filter((p) => p.biaya_bos && !(p.belanja || []).length).length,
}))

/* ---------- Detail ---------- */
const aktifId = computed(() => route.query.paket || null)
const aktif = computed(() => daftar.value.find((p) => p.id === aktifId.value) || null)
const buka = (p) => router.push({ query: { ...route.query, paket: p.id } })
const tutup = () => { const q = { ...route.query }; delete q.paket; router.push({ query: q }) }
const suratAktif = ref([])
async function segarSurat() { if (aktif.value) { suratAktif.value = await muatSuratPaket(aktif.value.id).catch(() => []); await muat() } }
watch(aktifId, async (id) => { suratAktif.value = id ? await muatSuratPaket(id).catch(() => []) : [] }, { immediate: true })
const dokAktif = computed(() => (aktif.value ? dokumenPaket(aktif.value, suratAktif.value) : []))

/* ---------- Formulir info kegiatan ---------- */
const f = ref(null)
function baru() {
  const tg = String(props.tahun) === keIso().slice(0, 4) ? keIso() : `${props.tahun}-01-02`
  f.value = paketBaru(tg)
}
const ubah = (p) => { f.value = JSON.parse(JSON.stringify({ ...paketBaru(p.tanggal_mulai), ...p })) }
const menyimpan = ref(false)
async function simpan() {
  if (!f.value.nama.trim()) { notif.kabari('Isi nama kegiatan.', 'galat'); return }
  menyimpan.value = true
  try {
    const id = await simpanPaket(f.value, `${f.value.id ? 'Mengubah' : 'Membuat'} paket kegiatan "${f.value.nama}"`)
    const lama = f.value.id
    f.value = null
    await muat()
    if (!lama) buka({ id })
    notif.kabari('Paket kegiatan tersimpan.')
  } catch (e) { notif.kabari(e.message, 'galat') } finally { menyimpan.value = false }
}
async function hapus() {
  if (suratAktif.value.length) { notif.kabari('Hapus dulu surat-surat di dalam paket ini.', 'galat'); return }
  if (!(await konfirmasi(`Hapus paket "${f.value.nama}"? Berkas di Drive tidak ikut terhapus.`))) return
  try { await hapusPaket(f.value); f.value = null; tutup(); await muat() } catch (e) { notif.kabari(e.message, 'galat') }
}

/* ---------- Surat masuk (undangan / dasar kegiatan) ---------- */
const masuk = ref(null)
const masukBaru = () => { masuk.value = { kode: Math.random().toString(36).slice(2, 8), asal: '', nomor: '', tanggal: '', perihal: '', berkas: null, _file: null } }
const sibuk = ref('')
async function simpanMasuk() {
  const p = aktif.value, m = masuk.value
  if (!m._file && !m.berkas) { notif.kabari('Pilih berkas PDF/JPG surat masuk.', 'galat'); return }
  sibuk.value = 'masuk'
  try {
    const berkas = m._file ? await unggahKePaket(p, m._file, `Surat masuk - ${m.perihal || m._file.name}`.slice(0, 90) + '.' + (m._file.name.split('.').pop() || 'pdf')) : m.berkas
    const { _file, ...isi } = m
    const surat_masuk = [...(p.surat_masuk || []).filter((x) => x.kode !== m.kode), { ...isi, berkas, oleh: auth.pengguna?.nama || '' }]
    await simpanPaket({ ...p, surat_masuk }, `Mengunggah surat masuk "${m.perihal}" ke paket "${p.nama}"`)
    masuk.value = null; await muat()
  } catch (e) { notif.kabari(e.message, 'galat') } finally { sibuk.value = '' }
}
async function hapusMasuk(m) {
  if (!(await konfirmasi('Lepas surat masuk ini dari paket? Berkas di Drive tetap ada.'))) return
  const p = aktif.value
  await simpanPaket({ ...p, surat_masuk: (p.surat_masuk || []).filter((x) => x.kode !== m.kode) }, `Melepas surat masuk dari paket "${p.nama}"`).catch((e) => notif.kabari(e.message, 'galat'))
  await muat()
}

/* ---------- Dokumen lain (nama bebas) ---------- */
const namaLain = ref('')
async function tambahLain() {
  const p = aktif.value, n = namaLain.value.trim()
  if (!n) return
  await simpanPaket({ ...p, dokumen_lain: [...(p.dokumen_lain || []), { kode: Math.random().toString(36).slice(2, 8), nama: n }] }, `Menambah dokumen "${n}" pada paket "${p.nama}"`).catch((e) => notif.kabari(e.message, 'galat'))
  namaLain.value = ''; await muat()
}
async function hapusLain(d) {
  if (!(await konfirmasi(`Hapus jenis dokumen "${d.judul}" dari paket?`))) return
  const p = aktif.value, kode = d.kunci.slice(5)
  await simpanPaket({ ...p, dokumen_lain: (p.dokumen_lain || []).filter((x) => x.kode !== kode), ttd: (p.ttd || []).filter((t) => t.kunci !== d.kunci) }, `Menghapus dokumen "${d.judul}" dari paket "${p.nama}"`).catch((e) => notif.kabari(e.message, 'galat'))
  await muat()
}

/* ---------- Unggah bertanda tangan ---------- */
const inputTtd = ref(null)
const targetTtd = ref(null)
const pilihTtd = (d) => { targetTtd.value = d; inputTtd.value.value = ''; inputTtd.value.click() }
async function unggahTtd(e) {
  const file = e.target.files?.[0], d = targetTtd.value
  if (!file || !d) return
  sibuk.value = d.kunci
  try { await simpanTtd(aktif.value, d.kunci, `${d.judul} - ${aktif.value.nama}`, file, auth.pengguna?.nama || ''); await muat(); notif.kabari(`"${d.judul}" bertanda tangan tersimpan.`) } catch (er) { notif.kabari(er.message, 'galat') } finally { sibuk.value = '' }
}
async function lepas(d) {
  if (!(await konfirmasi(`Lepas berkas bertanda tangan "${d.judul}"?`))) return
  try { await lepasTtd(aktif.value, d.kunci); await muat() } catch (e) { notif.kabari(e.message, 'galat') }
}
const pratinjau = ref(null)
const lihat = (x, judul) => { pratinjau.value = { berkas: { id_berkas_drive: x.id, tautan: x.tautan, nama: x.nama }, judul } }

/* ---------- Tautan transaksi (bendahara) ---------- */
const pilihBelanja = ref('')
const calonBelanja = computed(() => (belanja.daftar || []).filter((b) => !b.id_paket || b.id_paket === aktif.value?.id).filter((b) => !(aktif.value?.belanja || []).some((x) => x.id === b.id)))
async function tautkan() {
  const b = belanja.daftar.find((x) => x.id === pilihBelanja.value)
  if (!b) return
  sibuk.value = 'tautan'
  try { await tautkanBelanja(b, aktif.value, null); b.id_paket = aktif.value.id; pilihBelanja.value = ''; await muat(); notif.kabari('Transaksi ditautkan ke paket kegiatan.') } catch (e) { notif.kabari(e.message, 'galat') } finally { sibuk.value = '' }
}
async function lepasBelanja(x) {
  if (!(await konfirmasi(`Lepas tautan transaksi "${x.nama}" dari paket ini?`))) return
  try { await tautkanBelanja({ id: x.id, nama_pekerjaan: x.nama }, null, aktif.value); const b = belanja.daftar.find((y) => y.id === x.id); if (b) b.id_paket = null; await muat() } catch (e) { notif.kabari(e.message, 'galat') }
}
const bolehUbah = computed(() => auth.bisa('surat'))
</script>

<template>
  <div class="space-y-5">
    <!-- ===== Daftar paket ===== -->
    <template v-if="!aktifId">
      <div class="kartu flex flex-wrap items-center gap-3 p-3 sm:p-4">
        <span class="grid h-10 w-10 place-items-center rounded-xl bg-violet-100 text-violet-600 dark:bg-violet-950/40"><Ikon nama="FolderKanban" :ukuran="19" /></span>
        <div class="min-w-0 flex-1"><h2 class="judul-bagian">Paket Kegiatan {{ props.tahun }}</h2><p class="text-xs text-slate-500">Surat masuk · Surat Tugas &amp; SPPD · Undangan · Rekomendasi · Izin Siswa · berkas bertanda tangan · tautan ke transaksi BOSP</p></div>
        <div class="relative"><Ikon nama="Search" :ukuran="16" class="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input v-model="cari" class="masukan w-52 py-2 pl-9" placeholder="Cari kegiatan…" /></div>
        <PilihTampilan v-model="tampilan" kunci="paketKegiatan" />
        <button v-if="bolehUbah" class="tombol-utama" @click="baru"><Ikon nama="FolderPlus" :ukuran="17" /> Paket baru</button>
      </div>

      <div class="flex flex-wrap gap-2">
        <button v-for="[k, l, i, n] in [['semua', 'Semua', 'LayoutGrid', daftar.length], ['bos', 'Dibiayai BOSP', 'Wallet', hitung.bos], ['belum_tautan', 'Belum ada transaksi', 'Link2Off', hitung.belumTautan], ['belum_ttd', 'TTD belum lengkap', 'PenLine', null]]" :key="k"
          :class="['flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold', saring === k ? 'border-violet-500 bg-violet-50 text-violet-700 dark:bg-violet-950/30 dark:text-violet-300' : 'border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300']" @click="saring = k">
          <Ikon :nama="i" :ukuran="14" /> {{ l }}<span v-if="n != null" class="rounded-full bg-white/70 px-1.5 dark:bg-slate-800">{{ n }}</span></button>
      </div>

      <div v-if="auth.bisa('belanja') && hitung.belumTautan" class="flex items-start gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-800 dark:border-amber-700 dark:bg-amber-950/30 dark:text-amber-200">
        <Ikon nama="BellRing" :ukuran="18" class="mt-0.5 shrink-0" />
        <p><b>{{ hitung.belumTautan }} kegiatan</b> membutuhkan pembiayaan BOSP dan belum punya transaksi. Buka paketnya, lalu tautkan transaksi belanja/honor agar surat tugas, SPPD, dan surat lain otomatis masuk ke LPJ.</p>
      </div>

      <div v-if="memuat" class="kartu p-8 text-center text-sm text-slate-500"><Ikon nama="RefreshCw" class="inline animate-spin" /> Memuat…</div>
      <div v-else-if="!tampil.length" class="kartu flex flex-col items-center gap-2 p-10 text-center text-sm text-slate-500">
        <Ikon nama="FolderOpen" :ukuran="34" class="text-slate-300" /> Belum ada paket kegiatan{{ saring !== 'semua' ? ' sesuai saringan' : '' }}.
      </div>
      <div v-else-if="tampilan === 'baris'" class="kartu overflow-x-auto">
        <table class="w-full min-w-[820px] text-sm">
          <thead class="bg-slate-50 text-left text-xs uppercase text-slate-500 dark:bg-slate-800/60"><tr><th class="px-3 py-2">Kegiatan</th><th class="px-3 py-2">Tanggal</th><th class="px-3 py-2">Tempat</th><th class="px-3 py-2 text-center">Surat</th><th class="px-3 py-2 text-center">TTD</th><th class="px-3 py-2">Transaksi</th></tr></thead>
          <tbody>
            <tr v-for="p in tampil" :key="p.id" class="cursor-pointer border-t border-slate-100 hover:bg-blue-50/40 dark:border-slate-800 dark:hover:bg-slate-800/50" tabindex="0" @click="buka(p)" @keyup.enter="buka(p)">
              <td class="px-3 py-2 font-semibold"><Ikon nama="FolderKanban" :ukuran="15" class="mr-1.5 inline text-violet-600" />{{ p.nama }}<span v-if="p.biaya_bos" class="lencana ml-1.5 bg-blue-50 text-biru dark:bg-blue-950/40">BOSP</span></td>
              <td class="px-3 py-2 text-xs">{{ hariTanggal(p.tanggal_mulai, p.tanggal_selesai) }}</td>
              <td class="px-3 py-2 text-xs">{{ p.tempat || '-' }}</td>
              <td class="px-3 py-2 text-center text-xs">{{ suratDari(p).length }}</td>
              <td :class="['px-3 py-2 text-center text-xs font-semibold', ringkasTtd(p, suratDari(p)).ada >= ringkasTtd(p, suratDari(p)).semua && ringkasTtd(p, suratDari(p)).semua ? 'text-emerald-600' : 'text-amber-600']">{{ ringkasTtd(p, suratDari(p)).ada }}/{{ ringkasTtd(p, suratDari(p)).semua }}</td>
              <td :class="['px-3 py-2 text-xs', (p.belanja || []).length ? 'text-emerald-600' : p.biaya_bos ? 'text-rose-600' : 'text-slate-400']">{{ (p.belanja || []).length ? `${p.belanja.length} transaksi` : p.biaya_bos ? 'Belum ditautkan' : '-' }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <div v-else class="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        <button v-for="p in tampil" :key="p.id" class="kartu flex flex-col gap-2 p-4 text-left transition hover:-translate-y-0.5 hover:shadow-lg" @click="buka(p)">
          <div class="flex items-start gap-2">
            <span class="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-violet-100 text-violet-600 dark:bg-violet-950/40"><Ikon nama="FolderKanban" :ukuran="17" /></span>
            <p class="line-clamp-2 flex-1 text-sm font-bold">{{ p.nama }}</p>
          </div>
          <p class="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300"><Ikon nama="CalendarDays" :ukuran="13" class="text-[#22A08D]" /> {{ hariTanggal(p.tanggal_mulai, p.tanggal_selesai) }}</p>
          <p class="flex items-center gap-1.5 truncate text-xs text-slate-600 dark:text-slate-300"><Ikon nama="MapPin" :ukuran="13" class="text-rose-500" /> {{ p.tempat || '-' }}</p>
          <div class="mt-auto flex flex-wrap gap-1.5 border-t border-slate-100 pt-2 text-[11px] font-semibold dark:border-slate-800">
            <span v-if="p.biaya_bos" class="lencana bg-blue-50 text-biru dark:bg-blue-950/40"><Ikon nama="Wallet" :ukuran="12" /> BOSP</span>
            <span class="lencana bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"><Ikon nama="Files" :ukuran="12" /> {{ suratDari(p).length }} surat</span>
            <span :class="['lencana', ringkasTtd(p, suratDari(p)).ada >= ringkasTtd(p, suratDari(p)).semua && ringkasTtd(p, suratDari(p)).semua ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40' : 'bg-amber-50 text-amber-700 dark:bg-amber-950/40']"><Ikon nama="PenLine" :ukuran="12" /> TTD {{ ringkasTtd(p, suratDari(p)).ada }}/{{ ringkasTtd(p, suratDari(p)).semua }}</span>
            <span v-if="p.biaya_bos" :class="['lencana', (p.belanja || []).length ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40' : 'bg-rose-50 text-rose-600 dark:bg-rose-950/40']"><Ikon :nama="(p.belanja || []).length ? 'Link' : 'Link2Off'" :ukuran="12" /> {{ (p.belanja || []).length ? `${p.belanja.length} transaksi` : 'Belum ditautkan' }}</span>
          </div>
        </button>
      </div>
    </template>

    <!-- ===== Detail paket ===== -->
    <template v-else>
      <div v-if="!aktif" class="kartu p-8 text-center text-sm text-slate-500">
        <template v-if="memuat"><Ikon nama="RefreshCw" class="inline animate-spin" /> Memuat…</template>
        <template v-else>Paket tidak ditemukan. <button class="text-biru underline" @click="tutup">Kembali</button></template>
      </div>
      <template v-else>
        <div class="kartu flex flex-wrap items-center gap-3 p-3 sm:p-4">
          <button class="tombol px-2 py-2" aria-label="Kembali ke daftar paket" @click="tutup"><Ikon nama="ArrowLeft" :ukuran="18" /></button>
          <span class="grid h-10 w-10 place-items-center rounded-xl bg-violet-100 text-violet-600 dark:bg-violet-950/40"><Ikon nama="FolderKanban" :ukuran="19" /></span>
          <div class="min-w-0 flex-1">
            <h2 class="judul-bagian">{{ aktif.nama }}</h2>
            <p class="text-xs text-slate-500">{{ hariTanggal(aktif.tanggal_mulai, aktif.tanggal_selesai) }} · {{ aktif.tempat || '-' }}<template v-if="aktif.penyelenggara"> · {{ aktif.penyelenggara }}</template></p>
          </div>
          <span v-if="aktif.biaya_bos" class="lencana bg-blue-50 text-biru dark:bg-blue-950/40"><Ikon nama="Wallet" :ukuran="13" /> Dibiayai BOSP<template v-if="aktif.perkiraan_biaya"> ± {{ rupiah(aktif.perkiraan_biaya) }}</template></span>
          <button v-if="bolehUbah" class="tombol-garis px-3 py-1.5 text-sm" @click="ubah(aktif)"><Ikon nama="Pencil" :ukuran="15" class="text-[#E3A414]" /> Ubah info</button>
        </div>
        <p v-if="aktif.catatan" class="rounded-xl bg-slate-50 p-3 text-sm text-slate-600 dark:bg-slate-800/50 dark:text-slate-300"><Ikon nama="StickyNote" :ukuran="14" class="mr-1 inline text-[#E3A414]" />{{ aktif.catatan }}</p>

        <div class="grid gap-5 xl:grid-cols-[1fr_24rem]">
          <div class="space-y-5">
            <!-- Surat masuk -->
            <section class="kartu space-y-3 p-4">
              <div class="flex items-center gap-2">
                <h3 class="flex flex-1 items-center gap-2 text-sm font-bold"><Ikon nama="Inbox" :ukuran="16" class="text-rose-500" /> Surat masuk / undangan (dasar kegiatan)</h3>
                <button v-if="bolehUbah && !masuk" class="tombol-garis px-3 py-1.5 text-xs" @click="masukBaru"><Ikon nama="Upload" :ukuran="14" class="text-biru" /> Unggah surat masuk</button>
              </div>
              <div v-if="masuk" class="grid gap-2 rounded-xl border border-blue-200 bg-blue-50/40 p-3 dark:border-blue-900 dark:bg-blue-950/10 sm:grid-cols-2">
                <div class="sm:col-span-2"><label class="label" for="m-asal">Surat dari</label><input id="m-asal" v-model="masuk.asal" class="masukan" placeholder="Dinas Pendidikan Kota Makassar" /></div>
                <div><label class="label" for="m-no">Nomor</label><input id="m-no" v-model="masuk.nomor" class="masukan kode" /></div>
                <div><label class="label" for="m-tg">Tanggal</label><input id="m-tg" v-model="masuk.tanggal" type="date" class="masukan" /></div>
                <div class="sm:col-span-2"><label class="label" for="m-per">Perihal</label><input id="m-per" v-model="masuk.perihal" class="masukan" placeholder="Undangan Workshop …" /></div>
                <label class="tombol-garis cursor-pointer justify-center py-2 text-sm sm:col-span-2"><Ikon nama="FileUp" :ukuran="16" class="text-biru" /> {{ masuk._file?.name || masuk.berkas?.nama || 'Pilih PDF/JPG surat' }}
                  <input type="file" accept="application/pdf,image/*" class="sr-only" @change="masuk._file = $event.target.files?.[0] || null" /></label>
                <div class="flex gap-2 sm:col-span-2">
                  <button class="tombol-simpan px-3 py-1.5 text-sm" :disabled="sibuk === 'masuk'" @click="simpanMasuk"><Ikon :nama="sibuk === 'masuk' ? 'RefreshCw' : 'Save'" :ukuran="15" :class="sibuk === 'masuk' && 'animate-spin'" /> Simpan</button>
                  <button class="tombol px-3 py-1.5 text-sm" @click="masuk = null">Batal</button>
                </div>
              </div>
              <p v-if="!(aktif.surat_masuk || []).length && !masuk" class="text-xs text-slate-500">Belum ada surat masuk. Surat masuk pertama otomatis menjadi "Berdasarkan" pada Surat Tugas.</p>
              <div v-for="m in aktif.surat_masuk || []" :key="m.kode" class="flex items-center gap-3 rounded-xl border border-slate-200 p-2.5 dark:border-slate-700">
                <Ikon nama="FileText" :ukuran="18" class="shrink-0 text-rose-500" />
                <div class="min-w-0 flex-1"><p class="truncate text-sm font-semibold">{{ m.perihal || m.berkas?.nama }}</p><p class="truncate text-xs text-slate-500">{{ m.asal }}<template v-if="m.nomor"> · {{ m.nomor }}</template><template v-if="m.tanggal"> · {{ tanggalPanjang(m.tanggal) }}</template></p></div>
                <button v-if="m.berkas" class="tombol-garis px-2 py-1 text-xs" @click="lihat(m.berkas, m.perihal)"><Ikon nama="Eye" :ukuran="14" class="text-biru" /> Lihat</button>
                <button v-if="bolehUbah" class="tombol px-2 py-1 text-rose-500" :aria-label="`Lepas ${m.perihal}`" @click="hapusMasuk(m)"><Ikon nama="X" :ukuran="15" /></button>
              </div>
            </section>

            <section class="kartu p-4"><TabSuratTugas :tahun="props.tahun" :paket="aktif" @berubah="segarSurat" /></section>
            <section class="kartu p-4"><SuratPaket :tahun="props.tahun" :paket="aktif" @berubah="segarSurat" /></section>
          </div>

          <div class="space-y-5">
            <!-- Kelengkapan tanda tangan -->
            <section class="kartu space-y-2 p-4">
              <h3 class="flex items-center gap-2 text-sm font-bold"><Ikon nama="PenLine" :ukuran="16" class="text-[#22A08D]" /> Berkas bertanda tangan
                <span class="ml-auto text-xs font-semibold text-slate-500">{{ ringkasTtd(aktif, suratAktif).ada }}/{{ ringkasTtd(aktif, suratAktif).semua }}</span></h3>
              <p class="text-xs text-slate-500">Surat dicetak dari SIBOS tanpa tanda tangan. Setelah ditandatangani &amp; dicap, pindai lalu unggah di sini (TU atau Bendahara).</p>
              <input ref="inputTtd" type="file" accept="application/pdf,image/*" class="sr-only" @change="unggahTtd" />
              <template v-for="d in dokAktif" :key="d.kunci">
                <div v-if="!d.masuk" class="flex items-center gap-2 rounded-xl border border-slate-200 p-2 dark:border-slate-700">
                  <Ikon :nama="d.ttd ? 'CircleCheck' : d.ikon" :ukuran="16" :class="['shrink-0', d.ttd ? 'text-emerald-500' : 'text-slate-400']" />
                  <div class="min-w-0 flex-1"><p class="truncate text-xs font-semibold">{{ d.judul }}</p><p v-if="d.ttd" class="truncate text-[11px] text-slate-500">{{ d.ttd.oleh || '' }} · {{ tanggalPanjang(String(d.ttd.waktu).slice(0, 10)) }}</p></div>
                  <button v-if="d.ttd" class="tombol px-1.5 py-1 text-biru" :aria-label="`Lihat ${d.judul}`" @click="lihat(d.ttd, d.judul)"><Ikon nama="Eye" :ukuran="15" /></button>
                  <button v-if="auth.bisa('surat') || auth.bisa('belanja')" class="tombol-garis px-2 py-1 text-[11px]" :disabled="sibuk === d.kunci" @click="pilihTtd(d)"><Ikon :nama="sibuk === d.kunci ? 'RefreshCw' : 'Upload'" :ukuran="13" :class="sibuk === d.kunci && 'animate-spin'" /> {{ d.ttd ? 'Ganti' : 'Unggah' }}</button>
                  <button v-if="d.ttd && (auth.bisa('surat') || auth.bisa('belanja'))" class="tombol px-1 py-1 text-rose-500" :aria-label="`Lepas ${d.judul}`" @click="lepas(d)"><Ikon nama="X" :ukuran="14" /></button>
                  <button v-else-if="d.lain && bolehUbah" class="tombol px-1 py-1 text-rose-500" :aria-label="`Hapus jenis ${d.judul}`" @click="hapusLain(d)"><Ikon nama="Trash2" :ukuran="14" /></button>
                </div>
              </template>
              <p v-if="!dokAktif.filter((d) => !d.masuk).length" class="text-xs text-slate-500">Belum ada surat. Buat Surat Tugas/SPPD atau surat lain terlebih dahulu.</p>
              <div v-if="auth.bisa('surat') || auth.bisa('belanja')" class="flex gap-2 pt-1">
                <input v-model="namaLain" class="masukan flex-1 py-1.5 text-sm" placeholder="Dokumen lain, mis. Sertifikat, Daftar Hadir Panitia" aria-label="Nama dokumen lain" @keyup.enter="tambahLain" />
                <button class="tombol-garis px-2.5 text-xs" :disabled="!namaLain.trim()" @click="tambahLain"><Ikon nama="FilePlus2" :ukuran="14" class="text-biru" /> Tambah</button>
              </div>
            </section>

            <!-- Transaksi tertaut -->
            <section class="kartu space-y-2 p-4">
              <h3 class="flex items-center gap-2 text-sm font-bold"><Ikon nama="Link" :ukuran="16" class="text-biru" /> Transaksi BOSP tertaut</h3>
              <p v-if="!aktif.biaya_bos" class="text-xs text-slate-500">Kegiatan ini ditandai tidak dibiayai BOSP.</p>
              <p v-if="!(aktif.belanja || []).length" class="text-xs text-slate-500">Belum ada transaksi. Bendahara menautkan transaksi di sini atau dari halaman rincian transaksi.</p>
              <RouterLink v-for="x in aktif.belanja || []" :key="x.id" :to="auth.bisa('belanja') ? `/belanja/lihat/${x.id}` : ''" class="flex items-center gap-2 rounded-xl border border-slate-200 p-2 text-sm dark:border-slate-700">
                <Ikon nama="ShoppingCart" :ukuran="15" class="shrink-0 text-[#22A08D]" />
                <span class="min-w-0 flex-1 truncate font-semibold">{{ x.nama }}</span>
                <span class="kode text-xs text-slate-500">{{ rupiah(x.total) }}</span>
                <button v-if="auth.bisa('belanja')" class="tombol px-1 py-0.5 text-rose-500" :aria-label="`Lepas ${x.nama}`" @click.prevent="lepasBelanja(x)"><Ikon nama="X" :ukuran="14" /></button>
              </RouterLink>
              <div v-if="auth.bisa('belanja')" class="flex gap-2 pt-1">
                <select v-model="pilihBelanja" class="masukan flex-1 py-1.5 text-sm" aria-label="Pilih transaksi untuk ditautkan">
                  <option value="">Pilih transaksi…</option>
                  <option v-for="b in calonBelanja" :key="b.id" :value="b.id">{{ b.nama_pekerjaan }} — {{ rupiah(b.total) }}</option>
                </select>
                <button class="tombol-utama px-3 py-1.5 text-xs" :disabled="!pilihBelanja || sibuk === 'tautan'" @click="tautkan"><Ikon nama="Link" :ukuran="14" /> Tautkan</button>
              </div>
            </section>
          </div>
        </div>
      </template>
    </template>

    <Laci v-if="f" :judul="f.id ? 'Ubah paket kegiatan' : 'Paket kegiatan baru'" ikon="FolderKanban" @tutup="f = null">
      <div class="space-y-4 p-5">
        <div><label class="label" for="pk-nama">Nama kegiatan</label><input id="pk-nama" v-model="f.nama" class="masukan" placeholder="Workshop Implementasi Kurikulum Merdeka" /></div>
        <div class="grid gap-3 sm:grid-cols-2">
          <div><label class="label" for="pk-m">Tanggal mulai</label><input id="pk-m" v-model="f.tanggal_mulai" type="date" class="masukan" /></div>
          <div><label class="label" for="pk-s">Tanggal selesai</label><input id="pk-s" v-model="f.tanggal_selesai" type="date" class="masukan" /></div>
          <div><label class="label" for="pk-tp">Tempat</label><input id="pk-tp" v-model="f.tempat" class="masukan" /></div>
          <div><label class="label" for="pk-pny">Penyelenggara</label><input id="pk-pny" v-model="f.penyelenggara" class="masukan" placeholder="Dinas Pendidikan Kota Makassar" /></div>
        </div>
        <label :class="['flex cursor-pointer items-start gap-3 rounded-xl border p-3', f.biaya_bos ? 'border-biru bg-blue-50 dark:bg-blue-950/30' : 'border-slate-200 dark:border-slate-700']">
          <input v-model="f.biaya_bos" type="checkbox" class="mt-0.5 h-4 w-4 accent-[#2F6FED]" />
          <span><span class="flex items-center gap-1.5 text-sm font-bold"><Ikon nama="Wallet" :ukuran="15" class="text-biru" /> Membutuhkan pembiayaan Dana BOSP</span><span class="text-xs text-slate-500">Bendahara mendapat pengingat sampai ada transaksi yang ditautkan.</span></span>
        </label>
        <div v-if="f.biaya_bos"><label class="label" for="pk-biaya">Perkiraan biaya (opsional)</label><input id="pk-biaya" v-model.number="f.perkiraan_biaya" type="number" min="0" class="masukan kode" /></div>
        <div><label class="label" for="pk-cat">Catatan untuk bendahara</label><textarea id="pk-cat" v-model="f.catatan" rows="2" class="masukan" placeholder="mis. transpor 3 orang, uang harian 2 hari" /></div>
      </div>
      <template #kaki>
        <button class="tombol-simpan" :disabled="menyimpan" @click="simpan"><Ikon :nama="menyimpan ? 'RefreshCw' : 'Save'" :ukuran="17" :class="menyimpan && 'animate-spin'" /> Simpan</button>
        <button v-if="f.id" class="tombol ml-auto text-rose-600" @click="hapus"><Ikon nama="Trash2" :ukuran="16" /> Hapus</button>
      </template>
    </Laci>

    <PratinjauDrive v-if="pratinjau" :berkas="pratinjau.berkas" :judul="pratinjau.judul" @tutup="pratinjau = null" />
  </div>
</template>
