<script setup>
// Surat-surat lain dalam Paket Kegiatan: Undangan, Rekomendasi, Izin Siswa (koleksi surat_dinas, id_paket).
// Nomor ditulis manual sesuai Buku Agenda dan otomatis tercatat di Buku Agenda saat disimpan.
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
import { KODE_UND, susunNomor, JENIS_SURAT_PAKET, undanganBaru, rekomendasiBaru, izinSiswaBaru } from '@/config/suratDinas'
import { hariTanggal, namaGelar } from '@/utils/suratDinas'
import { keIso } from '@/utils/format'
import Ikon from '@/components/Ikon.vue'
import Laci from '@/components/Laci.vue'
import CetakSurat from '@/components/cetak/CetakSurat.vue'
import DokUndangan from '@/components/cetak/DokUndangan.vue'
import DokRekomendasi from '@/components/cetak/DokRekomendasi.vue'
import DokIzinSiswa from '@/components/cetak/DokIzinSiswa.vue'

const props = defineProps({ tahun: { type: Number, required: true }, paket: { type: Object, required: true } })
const emit = defineEmits(['berubah'])
const auth = useAuth()
const notif = useNotifikasi()
const daftar = ref([])
const pegawai = ref([])
const pejabat = ref([])
const memuat = ref(true)
const JENIS = ['undangan', 'rekomendasi', 'izin_siswa']
const BARU = { undangan: undanganBaru, rekomendasi: rekomendasiBaru, izin_siswa: izinSiswaBaru }
const DOK = { undangan: DokUndangan, rekomendasi: DokRekomendasi, izin_siswa: DokIzinSiswa }

async function muat() {
  memuat.value = true
  try {
    const [d, pg, pj] = await Promise.all([
      muatSemua('surat_dinas', ['id_paket', props.paket.id]).catch(() => []),
      modePratinjau ? import('@/services/contohBelanja').then((m) => m.PEGAWAI) : muatPegawai({ denganRahasia: false }).catch(() => []),
      modePratinjau ? PEJABAT_CONTOH : muatPejabat().catch(() => []),
    ])
    daftar.value = d.filter((x) => JENIS.includes(x.jenis)).sort((a, b) => String(a.tanggal).localeCompare(String(b.tanggal)))
    pegawai.value = pg.filter((p) => p.aktif !== false)
    pejabat.value = pj
  } finally { memuat.value = false }
}
onMounted(muat)
watch(() => props.paket.id, muat)

const f = ref(null)
function baru(jenis) {
  const p = props.paket
  const tg = String(props.tahun) === keIso().slice(0, 4) ? keIso() : `${props.tahun}-01-02`
  f.value = BARU[jenis](tg)
  Object.assign(f.value, { id_paket: p.id, tanggal_mulai: p.tanggal_mulai || tg, tanggal_selesai: p.tanggal_selesai || '', tempat: p.tempat || '' })
  if (jenis === 'undangan') Object.assign(f.value, { acara: p.nama, perihal: 'Undangan Kegiatan' })
  else { f.value.untuk = `mengikuti ${p.nama}`; if (jenis === 'rekomendasi') f.value.penyelenggara = p.penyelenggara || '' }
}
const ubah = (s) => { f.value = JSON.parse(JSON.stringify({ ...BARU[s.jenis](s.tanggal), ...s })) }
watch(() => [f.value?.urut, f.value?.tanggal], () => { if (f.value?.urut) f.value.nomor = susunNomor(KODE_UND, f.value.urut, f.value.tanggal) })

function tambahPegawai(id) {
  const p = pegawai.value.find((x) => x.id === id)
  if (!p || f.value.peserta.some((x) => x.nip && x.nip === p.nip)) return
  f.value.peserta.push({ nama: namaGelar(p), nip: p.nip || '', pangkat: p.pangkat || '', golongan: p.golongan || '', jabatan: p.jabatan || '' })
}
// Siswa ditempel dari Excel/Dapodik: satu baris = Nama [tab] NISN [tab] Kelas
const tempel = ref('')
function tempelSiswa(sasaran) {
  const baris = tempel.value.split(/\r?\n/).map((l) => l.split(/\t|;|\s{2,}/).map((x) => x.trim())).filter((x) => x[0])
  baris.forEach(([nama, nisn = '', kelas = '']) => sasaran.push({ nama, nisn, kelas }))
  tempel.value = ''
}

const menyimpan = ref(false)
async function simpan() {
  const s = f.value
  const judul = JENIS_SURAT_PAKET[s.jenis].judul
  if (s.jenis === 'izin_siswa' && !s.siswa.length) { notif.kabari('Tambahkan minimal satu siswa.', 'galat'); return }
  if (s.jenis === 'rekomendasi' && !s.peserta.length) { notif.kabari('Tambahkan minimal satu nama yang direkomendasikan.', 'galat'); return }
  menyimpan.value = true
  try {
    if (s.nomor && !s.id_agenda) {
      const tujuan = s.jenis === 'undangan' ? s.kepada.join(', ') : s.jenis === 'rekomendasi' ? s.peserta.map((x) => x.nama).join(', ') : s.kepada
      await tambahSuratManual({ jenis: s.jenis === 'undangan' ? 'undangan' : 'lainnya', tanggal: s.tanggal, perihal: `${judul}: ${props.paket.nama}`, tujuan, nomor: s.nomor }, await muatPolaNomor().catch(() => ({})))
      s.id_agenda = 'tercatat'
    }
    const { id, ...isi } = s
    await simpanSatu('surat_dinas', id || null, { ...JSON.parse(JSON.stringify(isi)), tahun: Number(String(s.tanggal).slice(0, 4)) }, `${id ? 'Mengubah' : 'Membuat'} ${judul} ${s.nomor || ''} — ${props.paket.nama}`)
    notif.kabari(`${judul} tersimpan.`)
    f.value = null
    await muat(); emit('berubah')
  } catch (e) { notif.kabari(e.message, 'galat') } finally { menyimpan.value = false }
}
async function hapus() {
  if (!(await konfirmasi('Hapus surat ini? Nomor di Buku Agenda tetap tercatat.'))) return
  try { await hapusSatu('surat_dinas', f.value.id, `Menghapus ${JENIS_SURAT_PAKET[f.value.jenis].judul} ${f.value.nomor || ''}`); f.value = null; await muat(); emit('berubah') } catch (e) { notif.kabari(e.message, 'galat') }
}

const cetak = ref(null)
const kepsek = computed(() => pejabatPada(modePratinjau ? PEJABAT_CONTOH : pejabat.value, 'kepala_sekolah', cetak.value?.tanggal))
const ringkas = (s) => s.jenis === 'undangan' ? s.kepada.join(', ') : s.jenis === 'rekomendasi' ? `${s.peserta.length} orang` : `${s.siswa.length} siswa`
defineExpose({ muat })
</script>

<template>
  <div class="space-y-3">
    <div class="flex flex-wrap items-center gap-2">
      <h3 class="flex flex-1 items-center gap-2 text-sm font-bold"><Ikon nama="Mails" :ukuran="16" class="text-violet-600" /> Undangan, Rekomendasi &amp; Izin Siswa</h3>
      <template v-if="auth.bisa('surat')">
        <button v-for="j in JENIS" :key="j" class="tombol-garis px-2.5 py-1.5 text-xs" @click="baru(j)"><Ikon :nama="JENIS_SURAT_PAKET[j].ikon" :ukuran="14" :class="JENIS_SURAT_PAKET[j].warna" /> {{ JENIS_SURAT_PAKET[j].judul.replace('Surat ', '') }}</button>
      </template>
    </div>
    <div v-if="memuat" class="p-3 text-sm text-slate-500"><Ikon nama="RefreshCw" class="inline animate-spin" /> Memuat…</div>
    <p v-else-if="!daftar.length" class="rounded-xl border-2 border-dashed border-slate-200 p-4 text-center text-xs text-slate-500 dark:border-slate-700">Belum ada surat undangan, rekomendasi, atau izin siswa.</p>
    <div v-else class="grid gap-2 md:grid-cols-2">
      <article v-for="s in daftar" :key="s.id" class="flex items-center gap-3 rounded-xl border border-slate-200 p-3 dark:border-slate-700">
        <span class="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-slate-100 dark:bg-slate-800"><Ikon :nama="JENIS_SURAT_PAKET[s.jenis].ikon" :ukuran="17" :class="JENIS_SURAT_PAKET[s.jenis].warna" /></span>
        <div class="min-w-0 flex-1">
          <p class="text-sm font-bold">{{ JENIS_SURAT_PAKET[s.jenis].judul }}</p>
          <p class="kode truncate text-xs text-slate-500">{{ s.nomor || 'Nomor belum diisi' }} · {{ ringkas(s) }}</p>
        </div>
        <button class="tombol-garis px-2 py-1 text-xs" @click="cetak = s"><Ikon nama="Printer" :ukuran="14" class="text-biru" /> Cetak</button>
        <button v-if="auth.bisa('surat')" class="tombol px-2 py-1 text-xs" :aria-label="`Ubah ${JENIS_SURAT_PAKET[s.jenis].judul}`" @click="ubah(s)"><Ikon nama="Pencil" :ukuran="14" class="text-[#E3A414]" /></button>
      </article>
    </div>

    <Laci v-if="f" :judul="`${f.id ? 'Ubah' : 'Buat'} ${JENIS_SURAT_PAKET[f.jenis].judul}`" :subjudul="props.paket.nama" :ikon="JENIS_SURAT_PAKET[f.jenis].ikon" lebar="max-w-3xl" @tutup="f = null">
      <div class="space-y-5 p-5">
        <section class="grid gap-3 sm:grid-cols-[7rem_1fr_11rem]">
          <div><label class="label" for="sp-urut">No. urut</label><input id="sp-urut" v-model="f.urut" class="masukan kode" placeholder="120" /></div>
          <div><label class="label" for="sp-no">Nomor surat</label><input id="sp-no" v-model="f.nomor" class="masukan kode" :placeholder="`${KODE_UND}/…/UPTD.SPF.SMPN.19/…/${props.tahun}`" /></div>
          <div><label class="label" for="sp-tg">Tanggal surat</label><input id="sp-tg" v-model="f.tanggal" type="date" class="masukan" /></div>
        </section>

        <!-- Undangan -->
        <template v-if="f.jenis === 'undangan'">
          <section class="grid gap-3 sm:grid-cols-[8rem_1fr]">
            <div><label class="label" for="u-lamp">Lampiran</label><input id="u-lamp" v-model="f.lampiran" class="masukan" /></div>
            <div><label class="label" for="u-per">Perihal</label><input id="u-per" v-model="f.perihal" class="masukan" /></div>
          </section>
          <section class="space-y-2">
            <label class="label">Kepada Yth. (satu baris per baris surat)</label>
            <div v-for="(k, i) in f.kepada" :key="i" class="flex gap-2"><input v-model="f.kepada[i]" class="masukan py-1.5" :aria-label="`Kepada baris ${i + 1}`" /><button class="tombol px-2 text-rose-600" :aria-label="`Hapus baris ${i + 1}`" @click="f.kepada.splice(i, 1)"><Ikon nama="X" :ukuran="15" /></button></div>
            <button class="tombol-garis px-3 py-1 text-xs" @click="f.kepada.push('')"><Ikon nama="Plus" :ukuran="14" class="text-biru" /> Baris</button>
          </section>
          <label class="flex items-center gap-2 text-sm"><input v-model="f.salam" type="checkbox" class="h-4 w-4 accent-[#22A08D]" /> Pakai salam pembuka &amp; penutup Islami</label>
          <section class="grid gap-3 sm:grid-cols-2">
            <div class="sm:col-span-2"><label class="label" for="u-rangka">Dalam rangka (opsional)</label><input id="u-rangka" v-model="f.rangka" class="masukan" placeholder="persiapan Asesmen Sumatif Akhir Semester" /></div>
            <div class="sm:col-span-2"><label class="label" for="u-acara">Acara (dicetak tebal)</label><input id="u-acara" v-model="f.acara" class="masukan" placeholder="Rapat Dewan Guru" /></div>
          </section>
        </template>

        <!-- Rekomendasi -->
        <template v-if="f.jenis === 'rekomendasi'">
          <div class="flex gap-2">
            <label v-for="[k, l] in [['pegawai', 'Pegawai/Guru'], ['siswa', 'Siswa']]" :key="k" :class="['flex-1 cursor-pointer rounded-xl border px-3 py-2 text-sm font-semibold', f.subjek === k ? 'border-biru bg-blue-50 text-biru dark:bg-blue-950/30' : 'border-slate-200 dark:border-slate-700']">
              <input v-model="f.subjek" type="radio" :value="k" class="sr-only" /> {{ l }}</label>
          </div>
          <select v-if="f.subjek === 'pegawai'" class="masukan" aria-label="Tambah dari Data Pegawai" @change="tambahPegawai($event.target.value); $event.target.value = ''">
            <option value="">+ Tambah dari Data Pegawai…</option>
            <option v-for="p in pegawai" :key="p.id" :value="p.id">{{ namaGelar(p) }}{{ p.jabatan ? ' — ' + p.jabatan : '' }}</option>
          </select>
          <div v-for="(p, i) in f.peserta" :key="i" class="grid gap-2 rounded-xl border border-slate-200 p-2 dark:border-slate-700 sm:grid-cols-[1fr_10rem_9rem_auto]">
            <input v-model="p.nama" class="masukan py-1.5 text-sm" placeholder="Nama" :aria-label="`Nama ${i + 1}`" />
            <input v-if="f.subjek === 'siswa'" v-model="p.nisn" class="masukan kode py-1.5 text-sm" placeholder="NISN" :aria-label="`NISN ${i + 1}`" />
            <input v-else v-model="p.nip" class="masukan kode py-1.5 text-sm" placeholder="NIP" :aria-label="`NIP ${i + 1}`" />
            <input v-if="f.subjek === 'siswa'" v-model="p.kelas" class="masukan py-1.5 text-sm" placeholder="Kelas" :aria-label="`Kelas ${i + 1}`" />
            <input v-else v-model="p.jabatan" class="masukan py-1.5 text-sm" placeholder="Jabatan" :aria-label="`Jabatan ${i + 1}`" />
            <button class="tombol px-2 text-rose-600" :aria-label="`Hapus ${i + 1}`" @click="f.peserta.splice(i, 1)"><Ikon nama="Trash2" :ukuran="15" /></button>
          </div>
          <button class="tombol-garis px-3 py-1.5 text-xs" @click="f.peserta.push({ nama: '', nip: '', nisn: '', kelas: '', jabatan: '' })"><Ikon nama="UserPlus" :ukuran="14" class="text-biru" /> Isi manual</button>
          <div v-if="f.subjek === 'siswa'"><label class="label" for="r-tempel">Tempel dari Excel (Nama · NISN · Kelas per baris)</label><textarea id="r-tempel" v-model="tempel" rows="2" class="masukan text-sm" /><button class="tombol-garis mt-1 px-3 py-1 text-xs" :disabled="!tempel.trim()" @click="tempelSiswa(f.peserta)"><Ikon nama="ClipboardPaste" :ukuran="14" class="text-biru" /> Tambahkan</button></div>
          <div><label class="label" for="r-pny">Penyelenggara</label><input id="r-pny" v-model="f.penyelenggara" class="masukan" /></div>
        </template>

        <!-- Izin siswa -->
        <template v-if="f.jenis === 'izin_siswa'">
          <section class="grid gap-3 sm:grid-cols-2">
            <div><label class="label" for="i-jd">Judul surat</label><input id="i-jd" v-model="f.judul" class="masukan" /></div>
            <div><label class="label" for="i-kp">Kepada Yth.</label><input id="i-kp" v-model="f.kepada" class="masukan" /></div>
          </section>
          <div v-for="(x, i) in f.siswa" :key="i" class="grid gap-2 rounded-xl border border-slate-200 p-2 dark:border-slate-700 sm:grid-cols-[1fr_9rem_7rem_auto]">
            <input v-model="x.nama" class="masukan py-1.5 text-sm" placeholder="Nama siswa" :aria-label="`Nama siswa ${i + 1}`" />
            <input v-model="x.nisn" class="masukan kode py-1.5 text-sm" placeholder="NISN" :aria-label="`NISN ${i + 1}`" />
            <input v-model="x.kelas" class="masukan py-1.5 text-sm" placeholder="Kelas" :aria-label="`Kelas ${i + 1}`" />
            <button class="tombol px-2 text-rose-600" :aria-label="`Hapus siswa ${i + 1}`" @click="f.siswa.splice(i, 1)"><Ikon nama="Trash2" :ukuran="15" /></button>
          </div>
          <button class="tombol-garis px-3 py-1.5 text-xs" @click="f.siswa.push({ nama: '', nisn: '', kelas: '' })"><Ikon nama="UserPlus" :ukuran="14" class="text-biru" /> Tambah siswa</button>
          <div><label class="label" for="i-tempel">Tempel dari Excel/Dapodik (Nama · NISN · Kelas per baris)</label><textarea id="i-tempel" v-model="tempel" rows="2" class="masukan text-sm" /><button class="tombol-garis mt-1 px-3 py-1 text-xs" :disabled="!tempel.trim()" @click="tempelSiswa(f.siswa)"><Ikon nama="ClipboardPaste" :ukuran="14" class="text-biru" /> Tambahkan</button></div>
          <div><label class="label" for="i-pd">Guru pendamping</label><input id="i-pd" v-model="f.pendamping" class="masukan" /></div>
        </template>

        <section v-if="f.jenis !== 'undangan'"><label class="label" for="sp-untuk">Untuk (keperluan)</label><textarea id="sp-untuk" v-model="f.untuk" rows="2" class="masukan" /></section>
        <section class="grid gap-3 sm:grid-cols-3">
          <div><label class="label" for="sp-m">Tanggal mulai</label><input id="sp-m" v-model="f.tanggal_mulai" type="date" class="masukan" /></div>
          <div><label class="label" for="sp-s">Tanggal selesai</label><input id="sp-s" v-model="f.tanggal_selesai" type="date" class="masukan" /></div>
          <div v-if="f.jenis !== 'rekomendasi'"><label class="label" for="sp-w">Waktu</label><input id="sp-w" v-model="f.waktu" class="masukan" placeholder="08.00 WITA – Selesai" /></div>
        </section>
        <p v-if="f.tanggal_mulai" class="text-xs text-slate-500">Tercetak: {{ hariTanggal(f.tanggal_mulai, f.tanggal_selesai) }}</p>
        <div><label class="label" for="sp-tp">Tempat</label><input id="sp-tp" v-model="f.tempat" class="masukan" /></div>
        <section v-if="f.jenis === 'undangan'" class="space-y-2">
          <label class="label">Agenda (opsional)</label>
          <div v-for="(a, i) in f.agenda" :key="i" class="flex gap-2"><input v-model="f.agenda[i]" class="masukan py-1.5" :aria-label="`Agenda ${i + 1}`" /><button class="tombol px-2 text-rose-600" :aria-label="`Hapus agenda ${i + 1}`" @click="f.agenda.splice(i, 1)"><Ikon nama="X" :ukuran="15" /></button></div>
          <button class="tombol-garis px-3 py-1 text-xs" @click="f.agenda.push('')"><Ikon nama="ListPlus" :ukuran="14" class="text-biru" /> Agenda</button>
        </section>
        <div v-if="f.jenis !== 'undangan'"><label class="label" for="sp-pt">Kalimat penutup</label><textarea id="sp-pt" v-model="f.penutup" rows="2" class="masukan" /></div>
      </div>
      <template #kaki>
        <button class="tombol-simpan" :disabled="menyimpan" @click="simpan"><Ikon :nama="menyimpan ? 'RefreshCw' : 'Save'" :ukuran="17" :class="menyimpan && 'animate-spin'" /> Simpan</button>
        <button class="tombol-garis" @click="cetak = f"><Ikon nama="ScanEye" :ukuran="17" class="text-biru" /> Preview</button>
        <button v-if="f.id" class="tombol ml-auto text-rose-600" @click="hapus"><Ikon nama="Trash2" :ukuran="16" /> Hapus</button>
      </template>
    </Laci>

    <CetakSurat v-if="cetak" :judul="`${JENIS_SURAT_PAKET[cetak.jenis].judul} ${props.paket.nama}`.slice(0, 80)" @tutup="cetak = null">
      <template #default="{ profil }">
        <component :is="DOK[cetak.jenis]" :profil="profil" :s="cetak" :kepsek="kepsek" />
      </template>
    </CetakSurat>
  </div>
</template>
