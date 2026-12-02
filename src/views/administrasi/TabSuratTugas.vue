<script setup>
// Administrasi → Surat Tugas & SPPD. Satu surat tugas bisa untuk satu atau beberapa pegawai; SPPD dicetak per pegawai
// (halaman depan & belakang). Nomor diisi sesuai buku agenda (kode 400.3.5.08 / 400.3.5.13) dan otomatis tercatat di Buku Agenda.
import { ref, computed, onMounted, watch } from 'vue'
import { konfirmasi } from '@/utils/konfirmasi'
import { useAuth } from '@/stores/auth'
import { useNotifikasi } from '@/stores/notifikasi'
import { modePratinjau } from '@/services/supabase'
import { muatPegawai } from '@/services/master'
import { muatPejabat, pejabatPada } from '@/services/pejabat'
import { muatSemua, simpanSatu, hapusSatu } from '@/services/catatan'
import { tambahSuratManual, muatPolaNomor } from '@/services/belanja'
import { PEJABAT_CONTOH } from '@/config/sekolahAwal'
import { KODE_ST, KODE_SPPD, ANGKUTAN, susunNomor, suratTugasBaru } from '@/config/suratDinas'
import { hariTanggal, namaGelar } from '@/utils/suratDinas'
import { keIso } from '@/utils/format'
import { unggahBerkas } from '@/services/penghubung'
import PratinjauDrive from '@/components/PratinjauDrive.vue'
import Ikon from '@/components/Ikon.vue'
import Laci from '@/components/Laci.vue'
import PilihTampilan from '@/components/PilihTampilan.vue'
import CetakSurat from '@/components/cetak/CetakSurat.vue'
import DokSuratTugas from '@/components/cetak/DokSuratTugas.vue'
import DokSppd from '@/components/cetak/DokSppd.vue'

const props = defineProps({ tahun: { type: Number, required: true }, paket: { type: Object, default: null } })
const emit = defineEmits(['berubah'])
const auth = useAuth()
const notif = useNotifikasi()
const daftar = ref([])
const pegawai = ref([])
const pejabat = ref([])
const memuat = ref(true)
const cari = ref('')
const tampilan = ref('kartu')

async function muat() {
  memuat.value = true
  try {
    const [d, pg, pj] = await Promise.all([
      muatSemua('surat_dinas', ['tahun', props.tahun]).catch(() => []),
      modePratinjau ? import('@/services/contohBelanja').then((m) => m.PEGAWAI) : muatPegawai({ denganRahasia: false }).catch(() => []),
      modePratinjau ? PEJABAT_CONTOH : muatPejabat().catch(() => []),
    ])
    daftar.value = d.filter((x) => x.jenis === 'surat_tugas' && (!props.paket || x.id_paket === props.paket.id)).sort((a, b) => String(b.tanggal).localeCompare(String(a.tanggal)))
    pegawai.value = pg.filter((p) => p.aktif !== false)
    pejabat.value = pj
  } finally { memuat.value = false }
}
onMounted(muat)
watch(() => props.tahun, muat)

const tampil = computed(() => {
  const q = cari.value.trim().toLowerCase()
  return daftar.value.filter((s) => !q || [s.nomor_st, s.untuk, s.tempat, ...(s.peserta || []).map((p) => p.nama)].some((v) => String(v || '').toLowerCase().includes(q)))
})

/* ---------- Formulir ---------- */
const f = ref(null)
function baru() {
  const tg = String(props.tahun) === keIso().slice(0, 4) ? keIso() : `${props.tahun}-01-02`
  f.value = suratTugasBaru(tg)
  f.value.tanggal_mulai = tg
  const p = props.paket
  if (p) {
    Object.assign(f.value, { id_paket: p.id, untuk: p.nama, tanggal_mulai: p.tanggal_mulai || tg, tanggal_selesai: p.tanggal_selesai || '', tempat: p.tempat || '' })
    const m = (p.surat_masuk || [])[0]
    if (m) f.value.dasar = { jenis: 'surat', asal: m.asal || '', nomor: m.nomor || '', perihal: m.perihal || '', tanggal: m.tanggal || '', teks: '', berkas: m.berkas || null }
    else f.value.dasar = { ...f.value.dasar, jenis: 'teks', teks: INSTRUKSI }
    f.value.sppd.tujuan = p.tempat || ''
    if (!p.biaya_bos) f.value.sppd.anggaran = '-'
  }
}
const ubah = (s) => { f.value = JSON.parse(JSON.stringify({ ...suratTugasBaru(s.tanggal), ...s, sppd: { ...suratTugasBaru(s.tanggal).sppd, ...(s.sppd || {}) } })) }
function salinBaru(s) { ubah(s); Object.assign(f.value, { id: null, urut_st: '', nomor_st: '', id_agenda_st: null }); f.value.sppd = { ...f.value.sppd, urut: '', nomor: '', id_agenda: null } }

function tambahPegawai(id) {
  const p = pegawai.value.find((x) => x.id === id)
  if (!p || f.value.peserta.some((x) => x.nip && x.nip === p.nip)) return
  f.value.peserta.push({ nama: namaGelar(p), nip: p.nip || '', pangkat: p.pangkat || '', golongan: p.golongan || '', jabatan: p.jabatan || '' })
}
const geser = (i, d) => { const a = f.value.peserta, j = i + d; if (j < 0 || j >= a.length) return; [a[i], a[j]] = [a[j], a[i]] }
// Nomor tersusun dari nomor urut agenda (bisa diketik penuh juga)
watch(() => [f.value?.urut_st, f.value?.tanggal], () => { if (f.value?.urut_st) f.value.nomor_st = susunNomor(KODE_ST, f.value.urut_st, f.value.tanggal) })
watch(() => [f.value?.sppd?.urut, f.value?.tanggal], () => { if (f.value?.sppd?.urut) f.value.sppd.nomor = susunNomor(KODE_SPPD, f.value.sppd.urut, f.value.tanggal) })
watch(() => f.value?.tempat, (v, lama) => { if (f.value && (!f.value.sppd.tujuan || f.value.sppd.tujuan === lama)) f.value.sppd.tujuan = v })

const menyimpan = ref(false)
const INSTRUKSI = 'Instruksi Kepala UPTD SPF SMP Negeri 19 Makassar'
watch(() => f.value?.dasar?.jenis, (j) => { if (j === 'teks' && !f.value.dasar.teks) f.value.dasar.teks = INSTRUKSI })
// Unggah surat dasar (undangan dinas / surat dari luar) ke Drive: SIBOS/Surat Dinas/<tahun>
const sibukDasar = ref(false)
const lihatDasar = ref(null)
async function unggahDasar(e) {
  const file = e.target.files?.[0]
  e.target.value = ''
  if (!file) return
  if (modePratinjau) { f.value.dasar.berkas = { nama: file.name, tautan: '#', id: 'contoh' }; return }
  sibukDasar.value = true
  try {
    const h = await unggahBerkas(file, ['Surat Dinas', String(props.tahun), 'Surat Masuk'], `Dasar - ${f.value.dasar.perihal || file.name}`.slice(0, 90) + '.' + (file.name.split('.').pop() || 'pdf'))
    f.value.dasar.berkas = { nama: h.nama, tautan: h.tautan, id: h.id_berkas_drive }
  } catch (er) { notif.kabari(er.message, 'galat') } finally { sibukDasar.value = false }
}
async function simpan() {
  const s = f.value
  if (!s.peserta.length) { notif.kabari('Tambahkan minimal satu pegawai yang ditugaskan.', 'galat'); return }
  if (!s.untuk.trim()) { notif.kabari('Isi keperluan (Untuk).', 'galat'); return }
  menyimpan.value = true
  try {
    const nama = s.peserta.map((p) => p.nama).join(', ')
    const pola = await muatPolaNomor().catch(() => ({}))
    // Catat di Buku Agenda (nomor yang diketik dipakai apa adanya)
    if (s.nomor_st && !s.id_agenda_st) { await tambahSuratManual({ jenis: 'surat_tugas', tanggal: s.tanggal, perihal: `Surat Tugas: ${s.untuk}`, tujuan: nama, nomor: s.nomor_st }, pola); s.id_agenda_st = 'tercatat' }
    // SPPD tanpa nomor sendiri memakai nomor surat tugas (tidak dicatat dua kali di agenda)
    if (s.sppd.buat && (s.sppd.ikut_st || !s.sppd.nomor?.trim()) && s.nomor_st) { s.sppd.nomor = s.nomor_st; s.sppd.ikut_st = true }
    if (s.sppd.buat && s.sppd.nomor && !s.sppd.id_agenda && !s.sppd.ikut_st) { await tambahSuratManual({ jenis: 'sppd', tanggal: s.tanggal, perihal: `SPPD: ${s.untuk}`, tujuan: nama, nomor: s.sppd.nomor }, pola); s.sppd.id_agenda = 'tercatat' }
    const { id, ...isi } = s
    await simpanSatu('surat_dinas', id || null, { ...JSON.parse(JSON.stringify(isi)), tahun: Number(String(s.tanggal).slice(0, 4)) }, `${id ? 'Mengubah' : 'Membuat'} surat tugas ${s.nomor_st || ''} — ${s.untuk}`)
    notif.kabari('Surat tugas tersimpan.')
    f.value = null
    await muat()
    emit('berubah')
  } catch (e) { notif.kabari(e.message, 'galat') } finally { menyimpan.value = false }
}
async function hapus() {
  if (!(await konfirmasi('Hapus surat tugas ini? Nomor di Buku Agenda tetap tercatat (tidak dipakai ulang).'))) return
  try { await hapusSatu('surat_dinas', f.value.id, `Menghapus surat tugas ${f.value.nomor_st || ''}`); f.value = null; await muat(); emit('berubah') } catch (e) { notif.kabari(e.message, 'galat') }
}

/* ---------- Cetak ---------- */
const cetak = ref(null) // surat
const isiCetak = ref('st') // st | sppd | semua
function bukaCetak(s, jenis) { cetak.value = s; isiCetak.value = jenis }
const kepsekCetak = computed(() => pejabatPada(modePratinjau ? PEJABAT_CONTOH : pejabat.value, 'kepala_sekolah', cetak.value?.tanggal))
</script>

<template>
  <div :class="props.paket ? 'space-y-3' : 'space-y-5'">
    <div v-if="props.paket" class="flex flex-wrap items-center gap-2">
      <h3 class="flex flex-1 items-center gap-2 text-sm font-bold"><Ikon nama="Bus" :ukuran="16" class="text-[#22A08D]" /> Surat Tugas &amp; SPPD</h3>
      <PilihTampilan v-model="tampilan" kunci="suratTugas" />
      <button v-if="auth.bisa('surat')" class="tombol-utama px-3 py-1.5 text-sm" @click="baru"><Ikon nama="CirclePlus" :ukuran="16" /> Surat tugas</button>
    </div>
    <div v-else class="kartu flex flex-wrap items-center gap-3 p-3 sm:p-4">
      <span class="grid h-10 w-10 place-items-center rounded-xl ikon-chip-tosca"><Ikon nama="Bus" :ukuran="19" /></span>
      <div class="min-w-0 flex-1"><h2 class="judul-bagian">Surat Tugas {{ props.tahun }}</h2><p class="text-xs text-slate-500">Satu orang atau beberapa orang dalam satu surat · SPPD dicetak per orang · nomor tercatat di Buku Agenda</p></div>
      <div class="relative"><Ikon nama="Search" :ukuran="16" class="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input v-model="cari" class="masukan w-56 py-2 pl-9" placeholder="Cari nama, keperluan, nomor…" /></div>
      <PilihTampilan v-model="tampilan" kunci="suratTugas" />
      <button v-if="auth.bisa('surat')" class="tombol-utama" @click="baru"><Ikon nama="CirclePlus" :ukuran="17" /> Surat tugas baru</button>
    </div>

    <div v-if="memuat && props.paket" class="p-3 text-sm text-slate-500"><Ikon nama="RefreshCw" class="inline animate-spin" /> Memuat…</div>
    <p v-else-if="props.paket && !tampil.length" class="rounded-xl border-2 border-dashed border-slate-200 p-4 text-center text-xs text-slate-500 dark:border-slate-700">Belum ada surat tugas untuk kegiatan ini.</p>
    <div v-else-if="memuat" class="kartu p-8 text-center text-sm text-slate-500"><Ikon nama="RefreshCw" class="inline animate-spin" /> Memuat…</div>
    <div v-else-if="!tampil.length" class="kartu flex flex-col items-center gap-2 p-10 text-center text-sm text-slate-500">
      <Ikon nama="FileSignature" :ukuran="34" class="text-slate-300" /> Belum ada surat tugas tahun {{ props.tahun }}.
    </div>
    <div v-else-if="tampilan === 'baris'" class="kartu overflow-x-auto">
      <table class="w-full min-w-[820px] text-sm">
        <thead class="bg-slate-50 text-left text-xs uppercase text-slate-500 dark:bg-slate-800/60"><tr><th class="px-3 py-2">Nomor &amp; keperluan</th><th class="px-3 py-2">Tanggal</th><th class="px-3 py-2">Tempat</th><th class="px-3 py-2">Pegawai</th><th class="px-3 py-2 text-right">Aksi</th></tr></thead>
        <tbody>
          <tr v-for="s in tampil" :key="s.id" class="border-t border-slate-100 hover:bg-blue-50/40 dark:border-slate-800 dark:hover:bg-slate-800/50">
            <td class="px-3 py-2"><p class="kode text-[11px] text-slate-500">{{ s.nomor_st || 'Nomor belum diisi' }}</p><p class="line-clamp-2 font-semibold">{{ s.untuk }}</p><p v-if="s.dasar?.berkas" class="flex items-center gap-1 text-[11px] text-biru"><Ikon nama="Paperclip" :ukuran="11" /> surat dasar</p></td>
            <td class="px-3 py-2 text-xs">{{ hariTanggal(s.tanggal_mulai, s.tanggal_selesai) }}</td>
            <td class="px-3 py-2 text-xs">{{ s.tempat || '-' }}</td>
            <td class="px-3 py-2 text-xs">{{ (s.peserta || []).map((p) => p.nama.split(',')[0]).join(', ') }}</td>
            <td class="px-3 py-2"><div class="flex justify-end gap-1">
              <button class="tombol-garis px-2 py-1 text-xs" @click="bukaCetak(s, 'st')"><Ikon nama="FileSignature" :ukuran="14" class="text-biru" /> ST</button>
              <button v-if="s.sppd?.buat" class="tombol-garis px-2 py-1 text-xs" @click="bukaCetak(s, 'sppd')"><Ikon nama="Bus" :ukuran="14" class="text-[#22A08D]" /> SPPD</button>
              <button v-if="auth.bisa('surat')" class="tombol px-2 py-1 text-xs" :aria-label="`Ubah ${s.untuk}`" @click="ubah(s)"><Ikon nama="Pencil" :ukuran="14" class="text-[#E3A414]" /></button>
            </div></td>
          </tr>
        </tbody>
      </table>
    </div>
    <div v-else class="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
      <article v-for="s in tampil" :key="s.id" class="kartu flex flex-col gap-2 p-4">
        <div class="flex items-start gap-2">
          <span class="grid h-9 w-9 shrink-0 place-items-center rounded-xl ikon-chip"><Ikon :nama="(s.peserta || []).length > 1 ? 'Users' : 'UserRound'" :ukuran="17" /></span>
          <div class="min-w-0 flex-1">
            <p class="kode truncate text-xs text-slate-500">{{ s.nomor_st || 'Nomor belum diisi' }}</p>
            <p class="line-clamp-2 text-sm font-bold">{{ s.untuk }}</p>
          </div>
        </div>
        <p class="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300"><Ikon nama="CalendarDays" :ukuran="13" class="text-[#22A08D]" /> {{ hariTanggal(s.tanggal_mulai, s.tanggal_selesai) }}</p>
        <p class="flex items-center gap-1.5 truncate text-xs text-slate-600 dark:text-slate-300"><Ikon nama="MapPin" :ukuran="13" class="text-rose-500" /> {{ s.tempat || '-' }}</p>
        <button v-if="s.dasar?.berkas" type="button" class="flex items-center gap-1.5 truncate text-left text-xs font-semibold text-biru" @click="lihatDasar = s.dasar.berkas"><Ikon nama="Paperclip" :ukuran="13" /> Surat dasar: {{ s.dasar.perihal || s.dasar.berkas.nama }}</button>
        <p v-else-if="s.dasar?.jenis === 'teks'" class="flex items-center gap-1.5 truncate text-xs text-slate-500"><Ikon nama="Megaphone" :ukuran="13" class="text-violet-500" /> {{ s.dasar.teks || 'Instruksi Kepala Sekolah' }}</p>
        <div class="flex flex-wrap gap-1"><span v-for="p in s.peserta" :key="p.nip || p.nama" class="lencana bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300">{{ p.nama.split(',')[0] }}</span></div>
        <div class="mt-auto flex flex-wrap gap-1.5 border-t border-slate-100 pt-2 dark:border-slate-800">
          <button class="tombol-garis px-2.5 py-1 text-xs" @click="bukaCetak(s, 'st')"><Ikon nama="FileSignature" :ukuran="14" class="text-biru" /> Surat Tugas</button>
          <button v-if="s.sppd?.buat" class="tombol-garis px-2.5 py-1 text-xs" @click="bukaCetak(s, 'sppd')"><Ikon nama="Bus" :ukuran="14" class="text-[#22A08D]" /> SPPD ({{ (s.peserta || []).length }})</button>
          <button v-if="auth.bisa('surat')" class="tombol px-2 py-1 text-xs" aria-label="Salin jadi surat baru" title="Salin jadi surat baru" @click="salinBaru(s)"><Ikon nama="CopyPlus" :ukuran="14" class="text-slate-500" /></button>
          <button v-if="auth.bisa('surat')" class="tombol ml-auto px-2 py-1 text-xs" @click="ubah(s)"><Ikon nama="Pencil" :ukuran="14" class="text-[#E3A414]" /> Ubah</button>
        </div>
      </article>
    </div>

    <Laci v-if="f" :judul="f.id ? 'Ubah surat tugas' : 'Surat tugas baru'" :subjudul="`${f.peserta.length} orang${f.sppd.buat ? ' · dengan SPPD' : ''}`" ikon="FileSignature" lebar="max-w-3xl" @tutup="f = null">
      <div class="space-y-5 p-5">
        <section class="space-y-3">
          <h3 class="flex items-center gap-2 text-sm font-bold"><Ikon nama="Hash" :ukuran="16" class="text-biru" /> Nomor & tanggal</h3>
          <div class="grid gap-3 sm:grid-cols-[7rem_1fr_11rem]">
            <div><label class="label" for="st-urut">No. urut</label><input id="st-urut" v-model="f.urut_st" class="masukan kode" placeholder="306" /></div>
            <div><label class="label" for="st-no">Nomor surat tugas</label><input id="st-no" v-model="f.nomor_st" class="masukan kode" :placeholder="`${KODE_ST}/…/UPTD.SPF.SMPN.19/IX/${props.tahun}`" /></div>
            <div><label class="label" for="st-tg">Tanggal surat</label><input id="st-tg" v-model="f.tanggal" type="date" class="masukan" /></div>
          </div>
        </section>

        <section class="space-y-3">
          <h3 class="flex items-center gap-2 text-sm font-bold"><Ikon nama="Scale" :ukuran="16" class="text-[#22A08D]" /> Berdasarkan</h3>
          <div class="flex gap-2">
            <label v-for="[k, l] in [['surat', 'Surat masuk / undangan dinas'], ['teks', 'Instruksi Kepala Sekolah / lainnya']]" :key="k" :class="['flex-1 cursor-pointer rounded-xl border px-3 py-2 text-sm font-semibold', f.dasar.jenis === k ? 'border-biru bg-blue-50 text-biru dark:bg-blue-950/30' : 'border-slate-200 dark:border-slate-700']">
              <input v-model="f.dasar.jenis" type="radio" :value="k" class="sr-only" /> {{ l }}</label>
          </div>
          <div v-if="f.dasar.jenis === 'surat'" class="grid gap-3 sm:grid-cols-2">
            <div class="sm:col-span-2"><label class="label" for="d-asal">Surat dari</label><input id="d-asal" v-model="f.dasar.asal" class="masukan" placeholder="Kementerian Pendidikan Dasar dan Menengah" /></div>
            <div><label class="label" for="d-no">Nomor</label><input id="d-no" v-model="f.dasar.nomor" class="masukan kode" /></div>
            <div><label class="label" for="d-tg">Tanggal</label><input id="d-tg" v-model="f.dasar.tanggal" type="date" class="masukan" /></div>
            <div class="sm:col-span-2"><label class="label" for="d-per">Perihal</label><input id="d-per" v-model="f.dasar.perihal" class="masukan" placeholder="Undangan Rapat" /></div>
            <div class="flex flex-wrap items-center gap-2 sm:col-span-2">
              <label class="tombol-garis cursor-pointer px-3 py-1.5 text-sm"><Ikon :nama="sibukDasar ? 'RefreshCw' : 'FileUp'" :ukuran="15" :class="['text-biru', sibukDasar && 'animate-spin']" /> {{ f.dasar.berkas ? 'Ganti berkas surat' : 'Unggah surat undangan/dasar (PDF/JPG)' }}
                <input type="file" accept="application/pdf,image/*" class="sr-only" :disabled="sibukDasar" @change="unggahDasar" /></label>
              <button v-if="f.dasar.berkas" type="button" class="flex min-w-0 items-center gap-1 truncate text-xs font-semibold text-biru" @click="lihatDasar = f.dasar.berkas"><Ikon nama="Paperclip" :ukuran="13" /> {{ f.dasar.berkas.nama }}</button>
              <button v-if="f.dasar.berkas" type="button" class="text-rose-500" aria-label="Lepas berkas dasar" @click="f.dasar.berkas = null"><Ikon nama="X" :ukuran="14" /></button>
            </div>
          </div>
          <input v-else v-model="f.dasar.teks" class="masukan" placeholder="Instruksi Kepala UPTD SPF SMP Negeri 19 Makassar" aria-label="Dasar penugasan" />
        </section>

        <section class="space-y-3">
          <h3 class="flex items-center gap-2 text-sm font-bold"><Ikon nama="Users" :ukuran="16" class="text-violet-600" /> Yang ditugaskan</h3>
          <select class="masukan" aria-label="Tambah dari Data Pegawai" @change="tambahPegawai($event.target.value); $event.target.value = ''">
            <option value="">+ Tambah dari Data Pegawai…</option>
            <option v-for="p in pegawai" :key="p.id" :value="p.id">{{ namaGelar(p) }}{{ p.jabatan ? ' — ' + p.jabatan : '' }}</option>
          </select>
          <div v-for="(p, i) in f.peserta" :key="i" class="space-y-2 rounded-xl border border-slate-200 p-3 dark:border-slate-700">
            <div class="flex items-center gap-2">
              <span class="grid h-7 w-7 place-items-center rounded-lg bg-slate-100 text-xs font-bold dark:bg-slate-800">{{ i + 1 }}</span>
              <input v-model="p.nama" class="masukan flex-1 py-1.5 text-sm font-semibold" placeholder="Nama & gelar" :aria-label="`Nama ${i + 1}`" />
              <button class="tombol px-2 py-1" :aria-label="`Naikkan ${i + 1}`" @click="geser(i, -1)"><Ikon nama="ArrowUp" :ukuran="15" /></button>
              <button class="tombol px-2 py-1 text-rose-600" :aria-label="`Hapus ${i + 1}`" @click="f.peserta.splice(i, 1)"><Ikon nama="Trash2" :ukuran="15" /></button>
            </div>
            <div class="grid gap-2 sm:grid-cols-4">
              <input v-model="p.nip" class="masukan kode py-1.5 text-sm" placeholder="NIP" :aria-label="`NIP ${i + 1}`" />
              <input v-model="p.pangkat" class="masukan py-1.5 text-sm" placeholder="Pangkat" :aria-label="`Pangkat ${i + 1}`" />
              <input v-model="p.golongan" class="masukan py-1.5 text-sm" placeholder="Gol. (III/d)" :aria-label="`Golongan ${i + 1}`" />
              <input v-model="p.jabatan" class="masukan py-1.5 text-sm" placeholder="Jabatan" :aria-label="`Jabatan ${i + 1}`" />
            </div>
          </div>
          <button class="tombol-garis px-3 py-1.5 text-sm" @click="f.peserta.push({ nama: '', nip: '', pangkat: '', golongan: '', jabatan: '' })"><Ikon nama="UserPlus" :ukuran="15" class="text-biru" /> Orang lain (isi manual)</button>
          <p v-if="f.peserta.length > 1" class="text-xs text-slate-500">Beberapa orang: surat tugas memakai tabel NO–NAMA–NIP–JABATAN; SPPD tetap dicetak satu per orang.</p>
        </section>

        <section class="space-y-3">
          <h3 class="flex items-center gap-2 text-sm font-bold"><Ikon nama="ClipboardList" :ukuran="16" class="text-[#E3A414]" /> Kegiatan</h3>
          <div><label class="label" for="st-untuk">Untuk</label><textarea id="st-untuk" v-model="f.untuk" rows="2" class="masukan" placeholder="Mengikuti Workshop …" /></div>
          <div class="grid gap-3 sm:grid-cols-3">
            <div><label class="label" for="st-m">Tanggal mulai</label><input id="st-m" v-model="f.tanggal_mulai" type="date" class="masukan" /></div>
            <div><label class="label" for="st-s">Tanggal selesai</label><input id="st-s" v-model="f.tanggal_selesai" type="date" class="masukan" /></div>
            <div><label class="label" for="st-w">Waktu</label><input id="st-w" v-model="f.waktu" class="masukan" placeholder="08.30 WITA – Selesai" /></div>
          </div>
          <p v-if="f.tanggal_mulai" class="text-xs text-slate-500">Tercetak: {{ hariTanggal(f.tanggal_mulai, f.tanggal_selesai) }}</p>
          <div><label class="label" for="st-tp">Tempat</label><input id="st-tp" v-model="f.tempat" class="masukan" placeholder="SMPN 12 Makassar" /></div>
        </section>

        <section class="space-y-3 rounded-2xl border border-[#22A08D]/30 bg-teal-50/40 p-3 dark:bg-teal-950/10">
          <label class="flex items-center gap-2 text-sm font-bold"><input v-model="f.sppd.buat" type="checkbox" class="h-4 w-4 accent-[#22A08D]" /><Ikon nama="Bus" :ukuran="16" class="text-[#22A08D]" /> Buat SPPD (perjalanan dinas)</label>
          <template v-if="f.sppd.buat">
            <div class="grid gap-3 sm:grid-cols-[7rem_1fr]">
              <div><label class="label" for="sp-urut">No. urut</label><input id="sp-urut" v-model="f.sppd.urut" class="masukan kode" placeholder="272" /></div>
              <div><label class="label" for="sp-no">Nomor SPPD</label><input id="sp-no" v-model="f.sppd.nomor" class="masukan kode" :placeholder="f.nomor_st ? `Kosong = sama dengan nomor surat tugas` : `${KODE_SPPD}/…/UPTD.SPF.SMPN.19/VIII/${props.tahun}`" @input="f.sppd.ikut_st = false" /></div>
            </div>
            <div class="grid gap-3 sm:grid-cols-2">
              <div><label class="label" for="sp-ak">Alat angkutan</label><input id="sp-ak" v-model="f.sppd.angkutan" class="masukan" list="daftar-angkutan" /><datalist id="daftar-angkutan"><option v-for="a in ANGKUTAN" :key="a" :value="a" /></datalist></div>
              <div><label class="label" for="sp-pk">Pengikut</label><input id="sp-pk" v-model="f.sppd.pengikut" class="masukan" /></div>
              <div><label class="label" for="sp-br">Tempat berangkat</label><input id="sp-br" v-model="f.sppd.berangkat" class="masukan" /></div>
              <div><label class="label" for="sp-tj">Tempat tujuan</label><input id="sp-tj" v-model="f.sppd.tujuan" class="masukan" /></div>
              <div><label class="label" for="sp-tb">Tiba di (bila beda dengan tujuan)</label><input id="sp-tb" v-model="f.sppd.tiba_di" class="masukan" placeholder="mis. Hotel Karebosi Premier Makassar" /></div>
              <div><label class="label" for="sp-an">Pembebanan anggaran</label><input id="sp-an" v-model="f.sppd.anggaran" class="masukan" /></div>
              <div><label class="label" for="sp-in">Instansi</label><input id="sp-in" v-model="f.sppd.instansi_anggaran" class="masukan" /></div>
              <div><label class="label" for="sp-mak">Fungsi/Program/Kegiatan (opsional)</label><input id="sp-mak" v-model="f.sppd.mak" class="masukan" placeholder="Kode kegiatan RKAS" /></div>
            </div>
            <div><label class="label" for="sp-ket">Keterangan lain-lain</label><input id="sp-ket" v-model="f.sppd.keterangan" class="masukan" /></div>
          </template>
        </section>
      </div>
      <template #kaki>
        <button class="tombol-simpan" :disabled="menyimpan" @click="simpan"><Ikon :nama="menyimpan ? 'RefreshCw' : 'Save'" :ukuran="17" :class="menyimpan && 'animate-spin'" /> Simpan</button>
        <button class="tombol-garis" @click="bukaCetak(f, 'st')"><Ikon nama="ScanEye" :ukuran="17" class="text-biru" /> Preview</button>
        <button v-if="f.id" class="tombol ml-auto text-rose-600" @click="hapus"><Ikon nama="Trash2" :ukuran="16" /> Hapus</button>
      </template>
    </Laci>

    <PratinjauDrive v-if="lihatDasar" :berkas="{ id_berkas_drive: lihatDasar.id, tautan: lihatDasar.tautan, nama: lihatDasar.nama }" judul="Surat dasar" @tutup="lihatDasar = null" />
    <CetakSurat v-if="cetak" :judul="`${isiCetak === 'sppd' ? 'SPPD' : 'Surat Tugas'} ${cetak.untuk || ''}`.slice(0, 80)" @tutup="cetak = null">
      <template #alat>
        <div class="flex h-10 items-center gap-1 rounded-xl bg-white/10 p-1 ring-1 ring-white/25" role="group" aria-label="Isi cetakan">
          <button v-for="[k, l, ik] in [['st', 'Surat Tugas', 'FileText'], ['sppd', 'SPPD', 'Car'], ['semua', 'Surat Tugas & SPPD', 'Files']]" :key="k" :title="l" :aria-label="l" :aria-pressed="isiCetak === k" :disabled="k !== 'st' && !cetak.sppd?.buat"
                  :class="['grid h-8 w-8 place-items-center rounded-lg disabled:opacity-40', isiCetak === k ? 'bg-white text-arang' : 'text-white/75 hover:text-white']" @click="isiCetak = k"><Ikon :nama="ik" :ukuran="17" /></button>
        </div>
      </template>
      <template #default="{ profil }">
        <DokSuratTugas v-if="isiCetak !== 'sppd'" :profil="profil" :st="cetak" :kepsek="kepsekCetak" />
        <div v-if="isiCetak === 'semua'" style="break-before: page; page-break-before: always" />
        <DokSppd v-if="isiCetak !== 'st' && cetak.sppd?.buat" :profil="profil" :st="cetak" :kepsek="kepsekCetak" />
      </template>
    </CetakSurat>
  </div>
</template>
