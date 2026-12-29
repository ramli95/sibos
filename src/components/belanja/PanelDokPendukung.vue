<script setup>
// Isian popup Dokumen Pendukung (surat dasar kegiatan, surat tugas/SPPD, TOR, RAB, SPK, sewa, berita acara, laporan).
// Data disimpan di f.pendukung[kunci]; nilai awal diambil dari transaksi (isiAwalPendukung) dan bisa diubah.
// Undangan, surat permohonan & permohonan narasumber bisa lebih dari satu surat (tab Surat 1, Surat 2, …).
import InputTanggal from '@/components/InputTanggal.vue'
import { computed, ref } from 'vue'
import Ikon from '@/components/Ikon.vue'
import PilihOrang from '@/components/PilihOrang.vue'
import PilihPenanggungJawab from '@/components/PilihPenanggungJawab.vue'
import EditorTeks from '@/components/EditorTeks.vue'
import { izinDariPenerima, isiAwalPendukung, JENIS_LAPORAN, JENIS_BA_KEGIATAN, SURAT_GANDA, daftarSurat, salinSurat, SALAM_UNDANGAN } from '@/utils/dokPendukung'
import { ANGKUTAN, DOKUMEN_TANDA_TERIMA } from '@/config/suratDinas'
import { hariTanggal, namaGelar } from '@/utils/suratDinas'
import { namaOrang } from '@/utils/dokumenSpj'
import { NAMA_BULAN, rupiah } from '@/utils/format'

const props = defineProps({ kunci: { type: String, required: true }, f: { type: Object, required: true }, bahan: { type: Object, default: null } })
const f = props.f
const acuanTgl = computed(() => f.tgl_kegiatan || f.tgl_terima || f.tgl_lunas || f.tgl_pesanan || '')
const profil = computed(() => props.bahan?.profil || {})
f.pendukung ||= {}
if (!f.pendukung[props.kunci]) f.pendukung[props.kunci] = isiAwalPendukung(props.kunci, f, { profil: profil.value })
const base = computed(() => f.pendukung[props.kunci])

// ---- Beberapa surat satu jenis ----
const ganda = SURAT_GANDA.includes(props.kunci)
const semua = computed(() => daftarSurat(base.value))
const aktif = ref(0)
const s = computed(() => semua.value[aktif.value] || base.value)
function tambahSurat() { base.value.lain ||= []; base.value.lain.push(salinSurat(s.value, props.kunci)); aktif.value = semua.value.length - 1 }
function hapusSurat() { if (aktif.value < 1) return; base.value.lain.splice(aktif.value - 1, 1); aktif.value = Math.max(0, aktif.value - 1) }
const labelSurat = (x) => (props.kunci === 'permohonan_narasumber' ? x.narasumber : (x.kepada || []).find((y) => y && !/^(di-?|tempat)$/i.test(y))) || 'tujuan belum diisi'

// ---- Lengkapi data lama agar isian baru langsung terlihat ----
semua.value.forEach((x) => {
  if (props.kunci === 'undangan') Object.entries(SALAM_UNDANGAN).forEach(([k, v]) => { if (x[k] === undefined) x[k] = v })
  if (props.kunci === 'surat_permohonan' && x.pembuka === undefined) x.pembuka = 'Dengan hormat,'
})
const S = base.value
if (props.kunci === 'tor') {
  if (!Array.isArray(S.tujuan_poin)) { S.tujuan_poin = String(S.tujuan || '').split(/\r?\n/).map((x) => x.replace(/^\s*(\d+[.)]|[-•])\s*/, '').trim()).filter(Boolean); if (!S.tujuan_poin.length) S.tujuan_poin = [''] }
  S.jadwal ||= []
}
if (props.kunci === 'rekomendasi') { (S.peserta ||= []).forEach((x) => { x.jenis ||= S.subjek || 'pegawai' }); S.dasar ||= { ada: false, asal: '', nomor: '', tanggal: '', perihal: '' } }
const izinDariPenerimaSemua = () => (f.penerima || []).filter((p) => p.nama && !S.siswa.some((x) => x.nama === p.nama)).forEach((p) => S.siswa.push(izinDariPenerima(p)))
if (props.kunci === 'izin_siswa') {
  (S.siswa ||= []).forEach((x) => { x.jenis ||= 'siswa' })
  // Daftar nama otomatis dari penerima (tetap bisa dihapus/ditambah)
  if (!S.siswa.length) izinDariPenerimaSemua()
}
if (props.kunci === 'surat_tugas') { S.sppd.mode ||= 'per_orang'; S.sppd.penyelenggara ||= {}; S.sppd.penyelenggara2 ||= {} }

const pegawai = computed(() => (props.bahan?.pegawai || []).filter((p) => p.aktif !== false))
const penerima = computed(() => (f.penerima || []).filter((p) => p.nama))
const dariPegawai = (p) => ({ nama: namaGelar(p) || namaOrang(p), nip: p.nip || '', pangkat: p.pangkat || '', golongan: p.golongan || '', jabatan: p.jabatan || '' })
function tambahPegawai(daftar, id, extra = {}) { const p = pegawai.value.find((x) => x.id === id); if (p && !daftar.some((x) => x.nama === namaGelar(p))) daftar.push({ ...dariPegawai(p), ...extra }) }
const tambahPenerima = (daftar, extra = {}) => penerima.value.forEach((p) => { if (!daftar.some((x) => x.nama === p.nama)) daftar.push({ nama: p.nama, nip: p.nip || '', pangkat: p.pangkat || '', golongan: p.golongan || '', jabatan: p.jabatan || '', ...extra }) })
// Siswa ditempel dari Excel/Dapodik: Nama [tab] NISN [tab] Kelas per baris
function tempelSiswa(teks, daftar) { String(teks || '').split(/\r?\n/).map((l) => l.split(/\t|;|\s{2,}/).map((x) => x.trim())).filter((x) => x[0]).forEach(([nama, nisn = '', kelas = '']) => daftar.push({ jenis: 'siswa', nama, nisn, kelas })) }
const geser = (d, i, a) => { const j = i + a; if (j < 0 || j >= d.length) return; [d[i], d[j]] = [d[j], d[i]] }
function tambahRekap(id) {
  const p = pegawai.value.find((x) => x.id === id)
  if (p && !S.data.some((x) => x.nama === namaGelar(p))) S.data.push({ nama: namaGelar(p), jabatan: p.jabatan || '', h: '', s: 0, i: 0, a: 0 })
}
function hadirDariTandaTerima() {
  S.orang ||= []
  ;(f.lampiran?.sopir || []).filter((x) => x.nama && !S.orang.some((y) => y.nama === x.nama)).forEach((x) => S.orang.push({ nama: x.nama, jabatan: x.peran || x.sebagai || '' }))
}
const isiRekap = () => { S.data = penerima.value.map((p) => ({ nama: p.nama, jabatan: p.jabatan || '', h: '', s: 0, i: 0, a: 0 })) }
// Surat tugas: kartu buka-tutup per orang yang ditugaskan
const bukaSt = ref(S.peserta?.length === 1 ? 0 : -1)
function tambahSt(id) { const n = S.peserta.length; if (id === 'manual') S.peserta.push({ nama: '', nip: '', pangkat: '', golongan: '', jabatan: '' }); else tambahPegawai(S.peserta, id); if (S.peserta.length > n) bukaSt.value = S.peserta.length - 1 }
const LETTER = ['undangan', 'surat_permohonan', 'permohonan_narasumber', 'rekomendasi', 'izin_siswa', 'perjanjian_kerja', 'perjanjian_sewa', 'ba_pemeriksaan', 'ba_kegiatan']
const itemRab = computed(() => (f.item || []).filter((x) => x.nama))
const jumlahItem = (x) => x.jumlah ?? (Number(x.volume) || 0) * (Number(x.harga) || 0)
</script>

<template>
  <div class="space-y-4">
    <!-- Beberapa surat (tujuan/pihak berbeda) -->
    <div v-if="ganda" class="space-y-1.5 rounded-xl border border-indigo-200 bg-indigo-50/60 p-2.5 dark:border-indigo-900 dark:bg-indigo-950/20">
      <div class="flex flex-wrap items-center gap-1.5">
        <button v-for="(x, i) in semua" :key="i" type="button" :class="['flex max-w-full items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition', aktif === i ? 'bg-indigo-600 text-white shadow' : 'bg-white text-indigo-800 ring-1 ring-indigo-200 hover:bg-indigo-100 dark:bg-slate-900 dark:text-indigo-200 dark:ring-indigo-800']" :aria-pressed="aktif === i" @click="aktif = i">
          <Ikon nama="Mail" :ukuran="14" class="shrink-0" /> Surat {{ i + 1 }}<span class="max-w-[9rem] truncate font-normal opacity-80">· {{ labelSurat(x) }}</span></button>
        <button type="button" class="flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 dark:text-indigo-300" @click="tambahSurat"><Ikon nama="CopyPlus" :ukuran="14" /> {{ kunci === 'permohonan_narasumber' ? 'Narasumber lain' : 'Surat untuk pihak lain' }}</button>
        <button v-if="aktif > 0" type="button" class="ml-auto flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50" @click="hapusSurat"><Ikon nama="Trash2" :ukuran="14" /> Hapus surat ini</button>
      </div>
      <p class="text-[11px] text-indigo-900/70 dark:text-indigo-200/70">{{ kunci === 'permohonan_narasumber' ? 'Satu surat per narasumber. Surat baru menyalin isian surat aktif; tinggal ganti nama, instansi & materi.' : 'Mis. guru & tendik di surat 1, komite & organisasi profesi di surat 2. Surat baru menyalin isian surat aktif.' }}</p>
    </div>

    <!-- Nomor & tanggal surat -->
    <section v-if="LETTER.includes(kunci) || kunci === 'surat_tugas'" class="grid gap-3 sm:grid-cols-[1fr_11rem]">
      <div v-if="kunci === 'surat_tugas'"><label class="label text-xs" for="dp-no">Nomor surat tugas</label><input id="dp-no" v-model="s.nomor_st" class="masukan kode py-2" placeholder="400.3.5.08/…/UPTD.SPF.SMPN.19/…" /></div>
      <div v-else><label class="label text-xs" for="dp-no">Nomor</label><input id="dp-no" v-model="s.nomor" class="masukan kode py-2" placeholder="421/…/UPTD.SPF.SMPN.19/…" /></div>
      <div><label class="label text-xs" for="dp-tg">Tanggal surat</label><InputTanggal id="dp-tg" v-model="s.tanggal" :acuan="acuanTgl" kelas="py-2" /></div>
    </section>

    <!-- Kepada & perihal (undangan, permohonan) -->
    <template v-if="kunci === 'undangan' || kunci === 'surat_permohonan'">
      <div class="grid gap-3 sm:grid-cols-[8rem_1fr]">
        <div><label class="label text-xs" for="dp-lamp">Lampiran</label><input id="dp-lamp" v-model="s.lampiran" class="masukan py-2" /></div>
        <div><label class="label text-xs" for="dp-per">Perihal</label><input id="dp-per" v-model="s.perihal" class="masukan py-2" /></div>
      </div>
      <div class="space-y-1.5"><p class="label text-xs">Kepada Yth. (satu baris per baris surat)</p>
        <div v-for="(k, i) in s.kepada" :key="i" class="flex gap-2"><input v-model="s.kepada[i]" class="masukan py-1.5" :aria-label="`Kepada baris ${i + 1}`" /><button type="button" class="grid w-9 place-items-center rounded-lg text-rose-600 hover:bg-rose-50" :aria-label="`Hapus baris ${i + 1}`" @click="s.kepada.splice(i, 1)"><Ikon nama="X" :ukuran="15" /></button></div>
        <button type="button" class="tombol-garis px-3 py-1 text-xs" @click="s.kepada.push('')"><Ikon nama="Plus" :ukuran="14" /> Baris</button></div>
    </template>

    <!-- Undangan: salam & kalimat pembuka/penutup bisa diedit -->
    <template v-if="kunci === 'undangan'">
      <section class="space-y-2 rounded-xl border border-emerald-200 bg-emerald-50/50 p-3 dark:border-emerald-900 dark:bg-emerald-950/20">
        <div class="bagian text-emerald-800 dark:text-emerald-200"><Ikon nama="MessageSquareText" :ukuran="16" /> Salam & kalimat pembuka</div>
        <label class="flex items-center gap-2 text-sm"><input v-model="s.salam" type="checkbox" class="h-4 w-4 accent-emerald-600" /> Pakai salam pembuka &amp; penutup</label>
        <template v-if="s.salam">
          <div><label class="label text-xs" for="un-sp">Salam pembuka</label><input id="un-sp" v-model="s.salam_pembuka" class="masukan py-2" /></div>
          <div><label class="label text-xs" for="un-kp">Kalimat pembuka</label><textarea id="un-kp" v-model="s.kalimat_pembuka" rows="2" class="masukan text-sm" /></div>
        </template>
      </section>
      <div><label class="label text-xs" for="dp-rk">Dalam rangka (opsional)</label><input id="dp-rk" v-model="s.rangka" class="masukan py-2" /></div>
      <div><label class="label text-xs" for="dp-ac">Acara (dicetak tebal)</label><input id="dp-ac" v-model="s.acara" class="masukan py-2" /></div>
    </template>

    <!-- Surat permohonan: pembuka · isi · penutup -->
    <template v-if="kunci === 'surat_permohonan'">
      <section class="kotak-isi border-sky-200 bg-sky-50/40 dark:border-sky-900 dark:bg-sky-950/20">
        <div class="bagian text-sky-800 dark:text-sky-200"><span class="nomor-bagian bg-sky-600">1</span> Pembuka surat</div>
        <EditorTeks id="dp-pb" v-model="s.pembuka" label="Pembuka surat" placeholder="Dengan hormat," />
      </section>
      <section class="kotak-isi border-indigo-200 bg-indigo-50/40 dark:border-indigo-900 dark:bg-indigo-950/20">
        <div class="bagian text-indigo-800 dark:text-indigo-200"><span class="nomor-bagian bg-indigo-600">2</span> Isi permohonan</div>
        <EditorTeks id="dp-isi" v-model="s.isi" label="Isi permohonan" placeholder="Sehubungan dengan …, dengan ini kami mengajukan permohonan …" />
      </section>
      <section class="kotak-isi border-violet-200 bg-violet-50/40 dark:border-violet-900 dark:bg-violet-950/20">
        <div class="bagian text-violet-800 dark:text-violet-200"><span class="nomor-bagian bg-violet-600">3</span> Penutup surat</div>
        <EditorTeks id="dp-pt" v-model="s.penutup" label="Penutup surat" placeholder="Demikian permohonan ini kami sampaikan …" />
      </section>
    </template>

    <!-- Permohonan narasumber -->
    <template v-if="kunci === 'permohonan_narasumber'">
      <div class="grid gap-3 sm:grid-cols-2">
        <div><label class="label text-xs" for="dp-nr">Nama narasumber</label><PilihOrang id="dp-nr" v-model="s.narasumber" :pegawai="pegawai" placeholder="Ketik nama" /></div>
        <div><label class="label text-xs" for="dp-ins">Instansi</label><input id="dp-ins" v-model="s.instansi" class="masukan py-2" placeholder="mis. Dinas Pendidikan Kota Makassar" /></div>
        <div><label class="label text-xs" for="dp-pr">Sebagai</label><input id="dp-pr" v-model="s.peran" class="masukan py-2" list="dl-peran-nr" /><datalist id="dl-peran-nr"><option>Narasumber</option><option>Fasilitator</option><option>Pemateri</option><option>Instruktur</option><option>Juri</option></datalist></div>
        <div><label class="label text-xs" for="dp-mt">Materi</label><input id="dp-mt" v-model="s.materi" class="masukan py-2" /></div>
        <div class="sm:col-span-2"><label class="label text-xs" for="dp-kg">Kegiatan</label><input id="dp-kg" v-model="s.kegiatan" class="masukan py-2" /></div>
      </div>
    </template>

    <!-- TOR / jadwal kegiatan -->
    <template v-if="kunci === 'tor'">
      <section class="kotak-isi border-sky-200 bg-sky-50/40 dark:border-sky-900 dark:bg-sky-950/20">
        <div class="bagian text-sky-800 dark:text-sky-200"><Ikon nama="BookOpenText" :ukuran="16" /> Latar belakang</div>
        <EditorTeks id="dp-lb" v-model="S.latar" label="Latar belakang" placeholder="Uraikan latar belakang kegiatan…" />
      </section>
      <section class="kotak-isi border-emerald-200 bg-emerald-50/40 dark:border-emerald-900 dark:bg-emerald-950/20">
        <div class="bagian text-emerald-800 dark:text-emerald-200"><Ikon nama="Target" :ukuran="16" /> Tujuan <span class="text-xs font-normal text-slate-500">(dicetak bernomor)</span></div>
        <div v-for="(t, i) in S.tujuan_poin" :key="i" class="flex items-start gap-2">
          <span class="mt-2 w-5 shrink-0 text-right text-sm font-bold text-emerald-700">{{ i + 1 }}.</span>
          <textarea v-model="S.tujuan_poin[i]" rows="1" class="masukan min-h-[2.4rem] flex-1 py-1.5 text-sm" :aria-label="`Tujuan ${i + 1}`" @keydown.enter.exact.prevent="S.tujuan_poin.splice(i + 1, 0, '')" />
          <button type="button" class="mt-1 grid h-8 w-8 place-items-center rounded-lg text-rose-600 hover:bg-rose-50" :aria-label="`Hapus tujuan ${i + 1}`" @click="S.tujuan_poin.splice(i, 1)"><Ikon nama="X" :ukuran="15" /></button>
        </div>
        <button type="button" class="tombol-garis bg-white px-3 py-1 text-xs dark:bg-slate-900" @click="S.tujuan_poin.push('')"><Ikon nama="ListOrdered" :ukuran="14" /> Poin tujuan</button>
      </section>
      <div><label class="label text-xs" for="dp-sa">Sasaran / peserta</label><textarea id="dp-sa" v-model="S.sasaran" rows="2" class="masukan text-sm" /></div>
      <section class="kotak-isi border-amber-200 bg-amber-50/40 dark:border-amber-900 dark:bg-amber-950/20">
        <div class="bagian text-amber-800 dark:text-amber-200"><Ikon nama="CalendarClock" :ukuran="16" /> Jadwal kegiatan / jadwal ujian</div>
        <div v-for="(j, i) in S.jadwal" :key="i" class="grid gap-1.5 rounded-lg bg-white p-1.5 sm:grid-cols-[7.5rem_1fr_12rem_2rem] dark:bg-slate-900">
          <input v-model="j.waktu" class="masukan py-1.5 text-sm" placeholder="08.00–09.30" :aria-label="`Waktu ${i + 1}`" />
          <input v-model="j.kegiatan" class="masukan py-1.5 text-sm" placeholder="Kegiatan / materi / mapel" :aria-label="`Kegiatan ${i + 1}`" />
          <PilihOrang v-model="j.pj" :pegawai="pegawai" placeholder="Penanggung jawab" />
          <button type="button" class="grid place-items-center rounded-lg text-rose-600 hover:bg-rose-50" :aria-label="`Hapus jadwal ${i + 1}`" @click="S.jadwal.splice(i, 1)"><Ikon nama="X" :ukuran="15" /></button>
        </div>
        <button type="button" class="tombol-garis bg-white px-3 py-1 text-xs dark:bg-slate-900" @click="S.jadwal.push({ waktu: '', kegiatan: '', pj: '' })"><Ikon nama="ListPlus" :ukuran="14" /> Jadwal</button>
        <p class="text-[11px] text-slate-500">Penanggung jawab: pilih pegawai atau ketik nama orang luar.</p>
      </section>
      <div class="grid gap-2 sm:grid-cols-3">
        <div class="sm:col-span-3"><label class="label text-xs" for="dp-pj">Penanggung jawab kegiatan (tanda tangan)</label><PilihOrang id="dp-pj" v-model="S.pj" :pegawai="pegawai" placeholder="Pilih pegawai atau ketik nama" @pilih="(x) => { S.pj_nip = x?.nip || ''; S.pj_jabatan = x?.jabatan || '' }" /></div>
        <input v-model="S.pj_nip" class="masukan kode py-2" placeholder="NIP (bila ada)" aria-label="NIP penanggung jawab" /><input v-model="S.pj_jabatan" class="masukan py-2 sm:col-span-2" placeholder="Jabatan" aria-label="Jabatan penanggung jawab" />
      </div>
      <p class="rounded-lg bg-sky-50 p-2 text-xs text-sky-900 dark:bg-sky-950/30 dark:text-sky-200">Rencana anggaran biaya diambil otomatis dari rincian transaksi ini.</p>
    </template>

    <!-- Rekomendasi: dasar surat + peserta campuran guru/pegawai & siswa -->
    <template v-if="kunci === 'rekomendasi'">
      <section class="space-y-2 rounded-xl border border-violet-200 bg-violet-50/50 p-3 dark:border-violet-900 dark:bg-violet-950/20">
        <label class="flex items-center gap-2 text-sm font-bold text-violet-800 dark:text-violet-200"><input v-model="S.dasar.ada" type="checkbox" class="h-4 w-4 accent-violet-600" /><Ikon nama="FileSearch" :ukuran="16" /> Diterbitkan berdasarkan surat dari luar</label>
        <div v-if="S.dasar.ada" class="grid gap-2 sm:grid-cols-2">
          <input v-model="S.dasar.asal" class="masukan py-2 sm:col-span-2" placeholder="Surat dari, mis. Dinas Pendidikan Kota Makassar" aria-label="Surat dari" />
          <input v-model="S.dasar.nomor" class="masukan kode py-2" placeholder="Nomor surat" aria-label="Nomor surat dasar" />
          <InputTanggal v-model="S.dasar.tanggal" label="Tanggal surat dasar" :acuan="acuanTgl" kelas="py-2" />
          <input v-model="S.dasar.perihal" class="masukan py-2 sm:col-span-2" placeholder="Perihal" aria-label="Perihal surat dasar" />
        </div>
        <p v-else class="text-xs text-slate-500">Tidak dicentang = surat rekomendasi tanpa dasar surat.</p>
      </section>
      <div class="bagian"><Ikon nama="Users" :ukuran="16" class="text-violet-600" /> Yang direkomendasikan <span class="text-xs font-normal text-slate-500">(boleh campur guru & siswa)</span></div>
      <div class="flex flex-wrap gap-2">
        <select class="masukan min-w-[12rem] flex-1 py-2" aria-label="Tambah dari data pegawai" @change="tambahPegawai(S.peserta, $event.target.value, { jenis: 'pegawai' }); $event.target.value = ''"><option value="">+ Guru/pegawai dari data pegawai…</option><option v-for="p in pegawai" :key="p.id" :value="p.id">{{ namaGelar(p) }}{{ p.jabatan ? ' — ' + p.jabatan : '' }}</option></select>
        <button type="button" class="tombol-garis py-1.5 text-xs" @click="S.peserta.push({ jenis: 'siswa', nama: '', nisn: '', kelas: '' })"><Ikon nama="GraduationCap" :ukuran="14" /> Siswa</button>
        <button type="button" class="tombol-garis py-1.5 text-xs" @click="S.peserta.push({ jenis: 'pegawai', nama: '', nip: '', jabatan: '' })"><Ikon nama="UserPlus" :ukuran="14" /> Guru manual</button>
        <button v-if="penerima.length" type="button" class="tombol-garis py-1.5 text-xs" @click="tambahPenerima(S.peserta, { jenis: 'pegawai' })"><Ikon nama="UsersRound" :ukuran="14" /> Dari penerima</button>
      </div>
      <div v-for="(p, i) in S.peserta" :key="i" class="grid gap-2 rounded-lg bg-slate-50 p-2 sm:grid-cols-[6.5rem_1fr_9.5rem_8rem_2rem] dark:bg-slate-800/50">
        <select v-model="p.jenis" class="masukan py-1.5 text-sm" :aria-label="`Jenis ${i + 1}`"><option value="pegawai">Guru/Pegawai</option><option value="siswa">Siswa</option></select>
        <input v-model="p.nama" class="masukan py-1.5 text-sm" placeholder="Nama" :aria-label="`Nama ${i + 1}`" />
        <input v-if="p.jenis === 'siswa'" v-model="p.nisn" class="masukan kode py-1.5 text-sm" placeholder="NISN" :aria-label="`NISN ${i + 1}`" /><input v-else v-model="p.nip" class="masukan kode py-1.5 text-sm" placeholder="NIP" :aria-label="`NIP ${i + 1}`" />
        <input v-if="p.jenis === 'siswa'" v-model="p.kelas" class="masukan py-1.5 text-sm" placeholder="Kelas" :aria-label="`Kelas ${i + 1}`" /><input v-else v-model="p.jabatan" class="masukan py-1.5 text-sm" placeholder="Jabatan" :aria-label="`Jabatan ${i + 1}`" />
        <button type="button" class="grid place-items-center rounded-lg text-rose-600 hover:bg-rose-50" :aria-label="`Hapus ${i + 1}`" @click="S.peserta.splice(i, 1)"><Ikon nama="Trash2" :ukuran="15" /></button>
      </div>
      <details class="rounded-lg bg-slate-50 p-2 text-sm dark:bg-slate-800/50"><summary class="cursor-pointer text-xs font-semibold text-slate-600">Tempel banyak siswa dari Excel/Dapodik</summary>
        <textarea id="dp-tmp" rows="2" class="masukan mt-1.5 text-sm" placeholder="Nama · NISN · Kelas per baris" aria-label="Tempel siswa" @change="tempelSiswa($event.target.value, S.peserta); $event.target.value = ''" /></details>
      <div><label class="label text-xs" for="dp-pny">Penyelenggara</label><input id="dp-pny" v-model="S.penyelenggara" class="masukan py-2" /></div>
    </template>

    <!-- Surat tugas & SPPD -->
    <template v-if="kunci === 'surat_tugas'">
      <section class="space-y-2">
        <p class="label text-xs">Berdasarkan</p>
        <div class="grid grid-cols-2 gap-1.5">
          <label v-for="[k, l] in [['surat', 'Surat masuk / undangan'], ['teks', 'Instruksi Kepala Sekolah']]" :key="k" :class="['cursor-pointer rounded-lg border px-3 py-2 text-center text-sm font-semibold', S.dasar.jenis === k ? 'border-biru bg-biru text-white' : 'border-slate-300 dark:border-slate-600']"><input v-model="S.dasar.jenis" type="radio" :value="k" class="sr-only" />{{ l }}</label>
        </div>
        <div v-if="S.dasar.jenis === 'surat'" class="grid gap-2 sm:grid-cols-[6rem_1fr]">
          <label class="label mb-0 self-center text-xs" for="st-da">Surat dari</label><input id="st-da" v-model="S.dasar.asal" class="masukan py-2" placeholder="mis. Dinas Pendidikan Kota Makassar" />
          <label class="label mb-0 self-center text-xs" for="st-dn">Nomor</label><input id="st-dn" v-model="S.dasar.nomor" class="masukan kode py-2" placeholder="Nomor surat" />
          <label class="label mb-0 self-center text-xs" for="st-dp">Perihal</label><input id="st-dp" v-model="S.dasar.perihal" class="masukan py-2" placeholder="Perihal" />
          <label class="label mb-0 self-center text-xs" for="st-dt">Tanggal</label><InputTanggal id="st-dt" v-model="S.dasar.tanggal" :acuan="acuanTgl" kelas="py-2" />
        </div>
        <input v-else v-model="S.dasar.teks" class="masukan py-2" placeholder="Instruksi Kepala UPT SPF SMP Negeri 19 Makassar" aria-label="Dasar penugasan" />
      </section>
      <section class="space-y-2">
        <div class="bagian"><Ikon nama="UsersRound" :ukuran="16" class="text-biru" /> Yang ditugaskan <span class="text-xs font-normal text-slate-500">({{ S.peserta.length }} orang)</span></div>
        <div class="flex flex-wrap gap-2">
          <select class="masukan min-w-[12rem] flex-1 py-2" aria-label="Tambah dari data pegawai" @change="tambahSt($event.target.value); $event.target.value = ''"><option value="">+ Tambah yang ditugaskan dari data pegawai…</option><option v-for="p in pegawai" :key="p.id" :value="p.id">{{ namaGelar(p) }}{{ p.jabatan ? ' — ' + p.jabatan : '' }}</option></select>
          <button v-if="penerima.length" type="button" class="tombol-garis py-1.5 text-xs" @click="tambahPenerima(S.peserta)"><Ikon nama="UserPlus" :ukuran="14" /> Dari penerima</button>
          <button type="button" class="tombol-garis py-1.5 text-xs" @click="tambahSt('manual')"><Ikon nama="UserPen" :ukuran="14" /> Orang lain</button>
        </div>
        <div v-for="(p, i) in S.peserta" :key="i" :class="['overflow-hidden rounded-lg ring-1', bukaSt === i ? 'bg-white ring-biru/40 dark:bg-slate-900' : 'bg-slate-50 ring-slate-200 dark:bg-slate-800/50 dark:ring-slate-700']">
          <div class="flex items-center gap-1.5 p-1.5">
            <button type="button" class="flex min-w-0 flex-1 items-center gap-2 text-left" :aria-expanded="bukaSt === i" :aria-label="`${bukaSt === i ? 'Tutup' : 'Buka'} ${p.nama || 'orang ' + (i + 1)}`" @click="bukaSt = bukaSt === i ? -1 : i">
              <span class="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-biru/10 text-xs font-bold text-biru">{{ i + 1 }}</span>
              <span class="min-w-0 flex-1"><b class="block truncate text-sm">{{ p.nama || 'Nama belum diisi' }}</b><span class="block truncate text-xs text-slate-500">{{ [p.jabatan, S.sppd.buat && S.sppd.mode === 'pengikut' ? (i ? 'Pengikut' : 'Atas nama SPPD') : ''].filter(Boolean).join(' · ') || 'Ketuk untuk mengisi' }}</span></span>
              <Ikon :nama="bukaSt === i ? 'ChevronUp' : 'ChevronDown'" :ukuran="16" class="shrink-0 text-slate-400" />
            </button>
            <button type="button" class="grid h-8 w-8 place-items-center rounded-lg hover:bg-white" :aria-label="`Naikkan ${i + 1}`" @click="geser(S.peserta, i, -1)"><Ikon nama="ArrowUp" :ukuran="14" /></button>
            <button type="button" class="grid h-8 w-8 place-items-center rounded-lg text-rose-600 hover:bg-rose-50" :aria-label="`Hapus ${i + 1}`" @click="S.peserta.splice(i, 1); bukaSt = -1"><Ikon nama="Trash2" :ukuran="14" /></button>
          </div>
          <div v-if="bukaSt === i" class="space-y-1.5 border-t border-slate-100 p-2 dark:border-slate-800">
            <input v-model="p.nama" class="masukan py-1.5 text-sm font-semibold" placeholder="Nama & gelar" :aria-label="`Nama ${i + 1}`" />
            <div class="grid gap-1.5 sm:grid-cols-4"><input v-model="p.nip" class="masukan kode py-1.5 text-sm" placeholder="NIP" :aria-label="`NIP ${i + 1}`" /><input v-model="p.pangkat" class="masukan py-1.5 text-sm" placeholder="Pangkat" :aria-label="`Pangkat ${i + 1}`" /><input v-model="p.golongan" class="masukan py-1.5 text-sm" placeholder="Gol." :aria-label="`Golongan ${i + 1}`" /><input v-model="p.jabatan" class="masukan py-1.5 text-sm" placeholder="Jabatan" :aria-label="`Jabatan ${i + 1}`" /></div>
          </div>
        </div>
      </section>
    </template>

    <!-- Izin mengikuti kegiatan: pegawai, siswa, atau campuran -->
    <template v-if="kunci === 'izin_siswa'">
      <div class="grid gap-3 sm:grid-cols-2">
        <div><label class="label text-xs" for="dp-jd">Judul surat</label><input id="dp-jd" v-model="S.judul" class="masukan py-2" /></div>
        <div><label class="label text-xs" for="dp-kp">Kepada Yth.</label><input id="dp-kp" v-model="S.kepada" class="masukan py-2" /></div>
      </div>
      <div class="bagian"><Ikon nama="Users" :ukuran="16" class="text-amber-600" /> Yang diberi izin <span class="text-xs font-normal text-slate-500">(pegawai, siswa, atau campuran)</span></div>
      <div class="flex flex-wrap gap-2">
        <select class="masukan min-w-[12rem] flex-1 py-2" aria-label="Tambah pegawai" @change="tambahPegawai(S.siswa, $event.target.value, { jenis: 'pegawai' }); $event.target.value = ''"><option value="">+ Pegawai dari data pegawai…</option><option v-for="p in pegawai" :key="p.id" :value="p.id">{{ namaGelar(p) }}{{ p.jabatan ? ' — ' + p.jabatan : '' }}</option></select>
        <button type="button" class="tombol-garis py-1.5 text-xs" @click="S.siswa.push({ jenis: 'siswa', nama: '', nisn: '', kelas: '' })"><Ikon nama="GraduationCap" :ukuran="14" /> Siswa</button>
        <button type="button" class="tombol-garis py-1.5 text-xs" @click="S.siswa.push({ jenis: 'lain', nama: '', nip: '', jabatan: '', instansi: '' })"><Ikon nama="UserPen" :ukuran="14" /> Orang lain</button>
        <button v-if="penerima.length" type="button" class="tombol-garis py-1.5 text-xs" @click="izinDariPenerimaSemua"><Ikon nama="UsersRound" :ukuran="14" /> Dari penerima</button>
      </div>
      <div v-for="(x, i) in S.siswa" :key="i" class="grid gap-2 rounded-lg bg-slate-50 p-2 sm:grid-cols-[7.5rem_1fr_9.5rem_7rem_2rem] dark:bg-slate-800/50">
        <select v-model="x.jenis" class="masukan py-1.5 text-sm" :aria-label="`Jenis ${i + 1}`"><option value="siswa">Siswa</option><option value="pegawai">Pegawai</option><option value="lain">Orang lain</option></select>
        <input v-model="x.nama" class="masukan py-1.5 text-sm" placeholder="Nama" :aria-label="`Nama ${i + 1}`" />
        <input v-if="x.jenis !== 'siswa'" v-model="x.nip" class="masukan kode py-1.5 text-sm" :placeholder="x.jenis === 'lain' ? 'NIP/NIK (bila ada)' : 'NIP'" :aria-label="`NIP ${i + 1}`" /><input v-else v-model="x.nisn" class="masukan kode py-1.5 text-sm" placeholder="NISN" :aria-label="`NISN ${i + 1}`" />
        <input v-if="x.jenis !== 'siswa'" v-model="x.jabatan" class="masukan py-1.5 text-sm" :placeholder="x.jenis === 'lain' ? 'Jabatan/instansi' : 'Jabatan'" :aria-label="`Jabatan ${i + 1}`" /><input v-else v-model="x.kelas" class="masukan py-1.5 text-sm" placeholder="Kelas" :aria-label="`Kelas ${i + 1}`" />
        <button type="button" class="grid place-items-center rounded-lg text-rose-600 hover:bg-rose-50" :aria-label="`Hapus ${i + 1}`" @click="S.siswa.splice(i, 1)"><Ikon nama="Trash2" :ukuran="15" /></button>
      </div>
      <details class="rounded-lg bg-slate-50 p-2 text-sm dark:bg-slate-800/50"><summary class="cursor-pointer text-xs font-semibold text-slate-600">Tempel banyak siswa dari Excel/Dapodik</summary>
        <textarea id="dp-tmp2" rows="2" class="masukan mt-1.5 text-sm" placeholder="Nama · NISN · Kelas per baris" aria-label="Tempel siswa" @change="tempelSiswa($event.target.value, S.siswa); $event.target.value = ''" /></details>
      <div><label class="label text-xs" for="dp-pd">Guru pendamping</label><PilihOrang id="dp-pd" v-model="S.pendamping" :pegawai="pegawai" placeholder="Pilih pegawai" /></div>
    </template>

    <!-- Untuk / tanggal / waktu / tempat (surat kegiatan) -->
    <template v-if="['undangan', 'permohonan_narasumber', 'rekomendasi', 'surat_tugas', 'izin_siswa', 'ba_kegiatan', 'laporan_kegiatan', 'tor'].includes(kunci)">
      <div v-if="['rekomendasi', 'surat_tugas', 'izin_siswa'].includes(kunci)"><label class="label text-xs" for="dp-untuk">Untuk (keperluan){{ kunci !== 'surat_tugas' ? ' — dicetak tebal' : '' }}</label><textarea id="dp-untuk" v-model="s.untuk" rows="2" class="masukan" /></div>
      <div class="grid gap-3 sm:grid-cols-3">
        <div><label class="label text-xs" for="dp-m">Tanggal mulai</label><InputTanggal id="dp-m" v-model="s.tanggal_mulai" :acuan="acuanTgl" kelas="py-2" /></div>
        <div><label class="label text-xs" for="dp-s">Tanggal selesai</label><InputTanggal id="dp-s" v-model="s.tanggal_selesai" :acuan="s.tanggal_mulai || acuanTgl" kelas="py-2" /></div>
        <div v-if="['undangan', 'permohonan_narasumber', 'surat_tugas', 'izin_siswa'].includes(kunci)"><label class="label text-xs" for="dp-w">Waktu</label><input id="dp-w" v-model="s.waktu" class="masukan py-2" placeholder="08.00 WITA – Selesai" /></div>
      </div>
      <p v-if="s.tanggal_mulai" class="-mt-2 text-xs text-slate-500">Tercetak: {{ hariTanggal(s.tanggal_mulai, s.tanggal_selesai) }}</p>
      <div><label class="label text-xs" for="dp-tp">Tempat</label><input id="dp-tp" v-model="s.tempat" class="masukan py-2" /></div>
    </template>
    <template v-if="kunci === 'undangan'">
      <div class="space-y-1.5"><p class="label text-xs">Agenda (opsional)</p>
        <div v-for="(a, i) in s.agenda" :key="i" class="flex gap-2"><input v-model="s.agenda[i]" class="masukan py-1.5" :aria-label="`Agenda ${i + 1}`" /><button type="button" class="grid w-9 place-items-center rounded-lg text-rose-600 hover:bg-rose-50" :aria-label="`Hapus agenda ${i + 1}`" @click="s.agenda.splice(i, 1)"><Ikon nama="X" :ukuran="15" /></button></div>
        <button type="button" class="tombol-garis px-3 py-1 text-xs" @click="s.agenda.push('')"><Ikon nama="ListPlus" :ukuran="14" /> Agenda</button></div>
      <section class="kotak-isi border-amber-200 bg-amber-50/40 dark:border-amber-900 dark:bg-amber-950/20">
        <div class="bagian text-amber-800 dark:text-amber-200"><Ikon nama="StickyNote" :ukuran="16" /> Catatan <span class="text-xs font-normal text-slate-500">(opsional: dress code, perubahan waktu, dll.)</span></div>
        <EditorTeks id="un-cat" v-model="s.catatan" label="Catatan undangan" placeholder="mis. Peserta memakai baju batik; mohon hadir 15 menit sebelum acara." />
      </section>
      <section class="space-y-2 rounded-xl border border-emerald-200 bg-emerald-50/50 p-3 dark:border-emerald-900 dark:bg-emerald-950/20">
        <div class="bagian text-emerald-800 dark:text-emerald-200"><Ikon nama="MessageSquareText" :ukuran="16" /> Kalimat & salam penutup</div>
        <div><label class="label text-xs" for="un-kt">Kalimat penutup</label><textarea id="un-kt" v-model="s.kalimat_penutup" rows="2" class="masukan text-sm" /></div>
        <div v-if="s.salam"><label class="label text-xs" for="un-st">Salam penutup</label><input id="un-st" v-model="s.salam_penutup" class="masukan py-2" /></div>
      </section>
    </template>
    <template v-if="kunci === 'permohonan_narasumber'">
      <div><label class="label text-xs" for="nr-pt">Kalimat penutup</label><textarea id="nr-pt" v-model="s.penutup" rows="2" class="masukan text-sm" /></div>
      <details class="rounded-xl bg-slate-50 p-2.5 dark:bg-slate-800/50" :open="!!s.isi">
        <summary class="cursor-pointer text-sm font-semibold text-slate-600 dark:text-slate-300"><Ikon nama="NotebookPen" :ukuran="15" class="inline text-slate-400" /> Keterangan tambahan (opsional)</summary>
        <EditorTeks id="dp-isi2" v-model="s.isi" class="mt-2" label="Keterangan tambahan" placeholder="mis. Bahan tayang mohon dikirim paling lambat …" />
      </details>
    </template>
    <div v-if="['rekomendasi', 'izin_siswa'].includes(kunci)"><label class="label text-xs" for="dp-pnt">Kalimat penutup</label><textarea id="dp-pnt" v-model="S.penutup" rows="2" class="masukan" /></div>

    <!-- SPPD -->
    <section v-if="kunci === 'surat_tugas'" class="space-y-2 rounded-xl border border-teal-200 bg-teal-50/50 p-3 dark:border-teal-900 dark:bg-teal-950/20">
      <label class="flex items-center gap-2 text-sm font-bold"><input v-model="S.sppd.buat" type="checkbox" class="h-4 w-4 accent-[#22A08D]" /><Ikon nama="Bus" :ukuran="16" class="text-[#22A08D]" /> Buat Surat Perjalanan Dinas (SPPD)</label>
      <template v-if="S.sppd.buat">
        <div class="grid gap-1.5 sm:grid-cols-2">
          <label v-for="[m, l, d, ik] in [['per_orang', 'Masing-masing', 'Setiap orang punya SPPD sendiri', 'Files'], ['pengikut', 'Mode pengikut', 'Satu SPPD; orang pertama atas nama, lainnya pengikut', 'Users']]" :key="m" :class="['flex cursor-pointer items-start gap-2 rounded-lg border p-2', S.sppd.mode === m ? 'border-[#22A08D] bg-white ring-1 ring-[#22A08D]/40 dark:bg-slate-900' : 'border-slate-300 dark:border-slate-600']">
            <input v-model="S.sppd.mode" type="radio" :value="m" class="mt-1 accent-[#22A08D]" /><span><b class="flex items-center gap-1 text-sm"><Ikon :nama="ik" :ukuran="14" class="text-[#22A08D]" /> {{ l }}</b><span class="text-xs text-slate-500">{{ d }}</span></span></label>
        </div>
        <div class="grid gap-2 sm:grid-cols-2">
          <div class="sm:col-span-2"><label class="label text-xs" for="sp-no">Nomor Surat Perjalanan Dinas</label><input id="sp-no" v-model="S.sppd.nomor" class="masukan kode py-2 placeholder:text-slate-700 dark:placeholder:text-slate-300" :placeholder="S.nomor_st || 'Sama dengan nomor surat tugas'" />
            <p v-if="!S.sppd.nomor && S.nomor_st" class="mt-0.5 text-[11px] text-emerald-600">Terisi otomatis dari nomor surat tugas · ketik untuk mengganti</p></div>
          <div><label class="label text-xs" for="sp-ak">Alat angkutan</label><input id="sp-ak" v-model="S.sppd.angkutan" class="masukan py-2" list="dl-angkutan" /><datalist id="dl-angkutan"><option v-for="a in ANGKUTAN" :key="a" :value="a" /></datalist></div>
          <div v-if="S.sppd.mode !== 'pengikut'"><label class="label text-xs" for="sp-pk">Pengikut</label><input id="sp-pk" v-model="S.sppd.pengikut" class="masukan py-2" /></div>
          <div v-else class="rounded-lg bg-white p-2 text-xs dark:bg-slate-900"><b>Pengikut otomatis:</b> {{ S.peserta.slice(1).map((x) => x.nama).filter(Boolean).join(', ') || '— tambahkan orang ke-2 dst.' }}</div>
          <div><label class="label text-xs" for="sp-br">Tempat berangkat</label><input id="sp-br" v-model="S.sppd.berangkat" class="masukan py-2" /></div>
          <div><label class="label text-xs" for="sp-tj">Tempat tujuan</label><input id="sp-tj" v-model="S.sppd.tujuan" class="masukan py-2" /></div>
          <div><label class="label text-xs" for="sp-an">Pembebanan anggaran</label><input id="sp-an" v-model="S.sppd.anggaran" class="masukan py-2" /></div>
          <div><label class="label text-xs" for="sp-mak">Kode kegiatan (opsional)</label><input id="sp-mak" v-model="S.sppd.mak" class="masukan py-2" /></div>
        </div>
        <div class="space-y-2 rounded-lg bg-white p-2.5 dark:bg-slate-900">
          <p class="flex items-center gap-1.5 text-sm font-bold text-teal-800 dark:text-teal-200"><Ikon nama="Stamp" :ukuran="15" /> Pihak penyelenggara <span class="text-xs font-normal text-slate-500">(lampiran SPPD · kosong = garis untuk ttd di tempat)</span></p>
          <p class="text-xs font-semibold text-slate-600">Tiba di tempat tujuan</p>
          <div class="grid gap-1.5 sm:grid-cols-3">
            <input v-model="S.sppd.penyelenggara.nama" class="masukan py-1.5 text-sm" placeholder="Nama" aria-label="Nama penyelenggara (tiba)" />
            <input v-model="S.sppd.penyelenggara.nip" class="masukan kode py-1.5 text-sm" placeholder="NIP (bila ada)" aria-label="NIP penyelenggara (tiba)" />
            <input v-model="S.sppd.penyelenggara.jabatan" class="masukan py-1.5 text-sm" placeholder="Jabatan (opsional)" aria-label="Jabatan penyelenggara (tiba)" />
          </div>
          <p class="text-xs font-semibold text-slate-600">Berangkat kembali <span class="font-normal text-slate-500">(kosong = sama dengan di atas)</span></p>
          <div class="grid gap-1.5 sm:grid-cols-3">
            <input v-model="S.sppd.penyelenggara2.nama" class="masukan py-1.5 text-sm" placeholder="Nama" aria-label="Nama penyelenggara (berangkat)" />
            <input v-model="S.sppd.penyelenggara2.nip" class="masukan kode py-1.5 text-sm" placeholder="NIP (bila ada)" aria-label="NIP penyelenggara (berangkat)" />
            <input v-model="S.sppd.penyelenggara2.jabatan" class="masukan py-1.5 text-sm" placeholder="Jabatan (opsional)" aria-label="Jabatan penyelenggara (berangkat)" />
          </div>
        </div>
      </template>
    </section>

    <!-- RAB -->
    <template v-if="kunci === 'rab'">
      <div class="grid gap-3 sm:grid-cols-[1fr_11rem]">
        <div><label class="label text-xs" for="dp-lok">Lokasi pekerjaan</label><input id="dp-lok" v-model="S.lokasi" class="masukan py-2 placeholder:text-slate-700 dark:placeholder:text-slate-300" :placeholder="profil.nama_dokumen || 'Nama sekolah'" /></div>
        <div><label class="label text-xs" for="dp-trab">Tanggal RAB</label><InputTanggal id="dp-trab" v-model="S.tanggal" :acuan="acuanTgl" kelas="py-2" /></div>
      </div>
      <section class="kotak-isi border-sky-200 bg-sky-50/40 dark:border-sky-900 dark:bg-sky-950/20">
        <div class="bagian text-sky-800 dark:text-sky-200"><Ikon nama="ListChecks" :ukuran="16" /> Rincian dari item belanja <span class="text-xs font-normal text-slate-500">({{ itemRab.length }} item)</span></div>
        <div v-if="itemRab.length" class="overflow-x-auto rounded-lg bg-white dark:bg-slate-900">
          <table class="w-full text-xs">
            <thead class="bg-sky-100/70 text-left text-sky-900 dark:bg-sky-900/40 dark:text-sky-100"><tr><th class="p-1.5">No</th><th class="p-1.5">Uraian pekerjaan/bahan</th><th class="p-1.5 text-center">Vol</th><th class="p-1.5 text-right">Harga</th><th class="p-1.5 text-right">Jumlah</th></tr></thead>
            <tbody><tr v-for="(x, i) in itemRab" :key="i" class="border-t border-slate-100 dark:border-slate-800"><td class="p-1.5">{{ i + 1 }}</td><td class="p-1.5">{{ x.nama }}</td><td class="p-1.5 text-center">{{ x.volume }} {{ x.satuan }}</td><td class="angka p-1.5 text-right">{{ rupiah(x.harga, { tanpaRp: true }) }}</td><td class="angka p-1.5 text-right">{{ rupiah(jumlahItem(x), { tanpaRp: true }) }}</td></tr></tbody>
            <tfoot><tr class="border-t border-slate-200 font-bold dark:border-slate-700"><td colspan="4" class="p-1.5 text-right">Jumlah</td><td class="angka p-1.5 text-right">{{ rupiah(itemRab.reduce((t, x) => t + (Number(jumlahItem(x)) || 0), 0), { tanpaRp: true }) }}</td></tr></tfoot>
          </table>
        </div>
        <p v-else class="text-xs text-slate-500">Belum ada item. Isi rincian barang/jasa di langkah Uraian.</p>
      </section>
      <div><label class="label text-xs" for="dp-cat">Catatan (opsional)</label><textarea id="dp-cat" v-model="S.catatan" rows="2" class="masukan" placeholder="mis. harga sudah termasuk ongkos angkut" /></div>
      <p class="text-xs text-slate-500">Dibuat oleh rekanan, disetujui Kepala Sekolah. Gunakan RAB yang sama untuk map bahan bangunan dan map upah tukang.</p>
    </template>

    <!-- Surat perjanjian kerja -->
    <template v-if="kunci === 'perjanjian_kerja'">
      <div><label class="label text-xs" for="dp-lk">Lingkup pekerjaan</label><textarea id="dp-lk" v-model="S.lingkup" rows="2" class="masukan" /></div>
      <div class="grid gap-3 sm:grid-cols-2">
        <div><label class="label text-xs" for="dp-pm">Mulai</label><InputTanggal id="dp-pm" v-model="S.mulai" :acuan="acuanTgl" kelas="py-2" /></div>
        <div><label class="label text-xs" for="dp-ps">Selesai</label><InputTanggal id="dp-ps" v-model="S.selesai" :acuan="S.mulai || acuanTgl" kelas="py-2" /></div>
      </div>
      <div><label class="label text-xs" for="dp-cb">Cara pembayaran</label><textarea id="dp-cb" v-model="S.cara_bayar" rows="2" class="masukan" /></div>
      <div><label class="label text-xs" for="dp-tb">Ketentuan tambahan (opsional)</label><textarea id="dp-tb" v-model="S.tambahan" rows="2" class="masukan" placeholder="mis. bahan disediakan sekolah" /></div>
      <p class="text-xs text-slate-500">Pihak Pertama: Kepala Sekolah · Pihak Kedua: {{ f.rekanan?.nama_usaha || 'rekanan/tukang' }} (bermeterai).</p>
    </template>

    <!-- Surat perjanjian sewa -->
    <template v-if="kunci === 'perjanjian_sewa'">
      <div><label class="label text-xs" for="sw-o">Barang/kendaraan yang disewa</label><input id="sw-o" v-model="S.objek" class="masukan py-2" placeholder="mis. Sewa mobil Toyota Avanza / sewa baju adat 20 pasang" /></div>
      <div><label class="label text-xs" for="sw-g">Untuk keperluan</label><input id="sw-g" v-model="S.penggunaan" class="masukan py-2" placeholder="mis. transportasi peserta O2SN tingkat kota" /></div>
      <div class="grid gap-3 sm:grid-cols-3">
        <div><label class="label text-xs" for="sw-m">Mulai sewa</label><InputTanggal id="sw-m" v-model="S.mulai" :acuan="acuanTgl" kelas="py-2" /></div>
        <div><label class="label text-xs" for="sw-s">Selesai sewa</label><InputTanggal id="sw-s" v-model="S.selesai" :acuan="S.mulai || acuanTgl" kelas="py-2" /></div>
        <div><label class="label text-xs" for="sw-sl">Satuan lama</label><select id="sw-sl" v-model="S.satuan_lama" class="masukan py-2"><option>hari</option><option>jam</option><option>minggu</option><option>bulan</option></select></div>
      </div>
      <div><label class="label text-xs" for="sw-l">Lama sewa (opsional, kosong = dihitung dari tanggal)</label><input id="sw-l" v-model="S.lama" class="masukan py-2" placeholder="mis. 8 (delapan) jam" /></div>
      <div><label class="label text-xs" for="sw-k">Kondisi barang</label><textarea id="sw-k" v-model="S.kondisi" rows="2" class="masukan" /></div>
      <div><label class="label text-xs" for="sw-c">Cara pembayaran</label><textarea id="sw-c" v-model="S.cara_bayar" rows="2" class="masukan" /></div>
      <div><label class="label text-xs" for="sw-t">Ketentuan tambahan (opsional)</label><textarea id="sw-t" v-model="S.tambahan" rows="2" class="masukan" placeholder="mis. harga sewa termasuk BBM & sopir" /></div>
      <p class="text-xs text-slate-500">Pihak Pertama (penyewa): Kepala Sekolah · Pihak Kedua (yang menyewakan): {{ f.rekanan?.nama_usaha || 'rekanan/pemilik' }} (bermeterai). Rincian sewa diambil dari item belanja.</p>
    </template>

    <!-- BA pemeriksaan -->
    <template v-if="kunci === 'ba_pemeriksaan'">
      <div class="space-y-1.5"><div class="bagian"><Ikon nama="UserCheck" :ukuran="16" class="text-emerald-600" /> Petugas Pemeriksa</div>
        <p v-if="!S.pemeriksa.length" class="rounded-lg bg-slate-50 p-2 text-xs text-slate-500 dark:bg-slate-800/50">Belum diisi — otomatis Pengurus Barang.</p>
        <div v-for="(p, i) in S.pemeriksa" :key="i" class="grid gap-1.5 sm:grid-cols-[1fr_9rem_9rem_2rem]">
          <PilihOrang :model-value="p.nama" :pegawai="pegawai" :placeholder="`Petugas pemeriksa ${i + 1}`" @update:model-value="p.nama = $event" @pilih="(x) => { p.nip = x?.nip || ''; p.jabatan = x?.jabatan || '' }" />
          <input v-model="p.nip" class="masukan kode py-1.5 text-sm" placeholder="NIP" :aria-label="`NIP pemeriksa ${i + 1}`" /><input v-model="p.jabatan" class="masukan py-1.5 text-sm" placeholder="Jabatan" :aria-label="`Jabatan pemeriksa ${i + 1}`" />
          <button type="button" class="grid place-items-center rounded-lg text-rose-600 hover:bg-rose-50" :aria-label="`Hapus pemeriksa ${i + 1}`" @click="S.pemeriksa.splice(i, 1)"><Ikon nama="X" :ukuran="15" /></button>
        </div>
        <button type="button" class="tombol-garis px-3 py-1 text-xs" @click="S.pemeriksa.push({ nama: '', nip: '', jabatan: '' })"><Ikon nama="UserPlus" :ukuran="14" /> Petugas pemeriksa</button></div>
      <div><label class="label text-xs" for="dp-hs">Hasil pemeriksaan</label><textarea id="dp-hs" v-model="S.hasil" rows="2" class="masukan" /></div>
    </template>

    <!-- Rekap absensi bulanan -->
    <template v-if="kunci === 'rekap_absensi'">
      <div class="grid gap-3 sm:grid-cols-3">
        <div><label class="label text-xs" for="ra-b">Bulan</label><select id="ra-b" v-model.number="S.bulan" class="masukan py-2"><option v-for="(b, i) in NAMA_BULAN" :key="i" :value="i">{{ b }}</option></select></div>
        <div><label class="label text-xs" for="ra-t">Tahun</label><input id="ra-t" v-model.number="S.tahun" type="number" class="masukan angka py-2" /></div>
        <div><label class="label text-xs" for="ra-h">Hari kerja sepekan</label><select id="ra-h" v-model.number="S.hari_kerja" class="masukan py-2"><option :value="6">6 hari</option><option :value="5">5 hari</option></select></div>
      </div>
      <div class="flex items-center gap-2"><p class="flex-1 text-xs text-slate-500">Isi sakit/izin/alpa; hadir dihitung otomatis dari hari kerja (isi bila ingin diubah).</p>
        <button v-if="penerima.length" type="button" class="tombol-garis py-1.5 text-xs" @click="isiRekap"><Ikon nama="RefreshCw" :ukuran="14" /> Ambil dari penerima</button></div>
      <select class="masukan py-2" aria-label="Tambah nama rekap dari data pegawai" @change="tambahRekap($event.target.value); $event.target.value = ''"><option value="">+ Tambah nama dari data pegawai…</option><option v-for="p in pegawai" :key="p.id" :value="p.id">{{ namaGelar(p) }}{{ p.jabatan ? ' — ' + p.jabatan : '' }}</option></select>
      <div class="hidden grid-cols-[1fr_4rem_4rem_4rem_4rem_2rem] gap-1.5 px-1 text-[11px] font-semibold text-slate-500 sm:grid"><span>Nama</span><span>Hadir</span><span>Sakit</span><span>Izin</span><span>Alpa</span><span /></div>
      <div v-for="(x, i) in S.data" :key="i" class="grid grid-cols-[1fr_4rem_4rem_4rem_4rem_2rem] gap-1.5">
        <input v-model="x.nama" class="masukan py-1.5 text-sm" :aria-label="`Nama ${i + 1}`" />
        <input v-model="x.h" type="number" min="0" class="masukan angka py-1.5 text-sm" placeholder="auto" :aria-label="`Hadir ${i + 1}`" />
        <input v-model.number="x.s" type="number" min="0" class="masukan angka py-1.5 text-sm" :aria-label="`Sakit ${i + 1}`" />
        <input v-model.number="x.i" type="number" min="0" class="masukan angka py-1.5 text-sm" :aria-label="`Izin ${i + 1}`" />
        <input v-model.number="x.a" type="number" min="0" class="masukan angka py-1.5 text-sm" :aria-label="`Alpa ${i + 1}`" />
        <button type="button" class="grid place-items-center rounded-lg text-rose-600 hover:bg-rose-50" :aria-label="`Hapus ${i + 1}`" @click="S.data.splice(i, 1)"><Ikon nama="X" :ukuran="15" /></button>
      </div>
      <button type="button" class="tombol-garis px-3 py-1 text-xs" @click="S.data.push({ nama: '', jabatan: '', h: '', s: 0, i: 0, a: 0 })"><Ikon nama="UserPlus" :ukuran="14" /> Nama</button>
    </template>

    <!-- Daftar hadir penerima honor (per pekan) -->
    <template v-if="kunci === 'hadir_honor'">
      <div class="grid gap-3 sm:grid-cols-2">
        <div><label class="label text-xs" for="hh-m">Mulai tanggal (pekan pertama)</label><InputTanggal id="hh-m" v-model="S.mulai" :acuan="acuanTgl" kelas="py-2" /></div>
        <div><label class="label text-xs" for="hh-n">Dicetak berapa pekan</label><input id="hh-n" v-model.number="S.jumlah_pekan" type="number" min="1" max="6" class="masukan angka py-2" /></div>
        <div><label class="label text-xs" for="hh-h">Hari kerja</label><select id="hh-h" v-model.number="S.hari_kerja" class="masukan py-2"><option :value="5">5 hari (Senin–Jumat)</option><option :value="6">6 hari (tanpa Minggu)</option><option :value="7">7 hari</option></select></div>
        <div><label class="label text-xs" for="hh-k">Judul kolom keterangan</label><input id="hh-k" v-model="S.kolom" class="masukan py-2" list="dl-hh-k" /><datalist id="dl-hh-k"><option>Jabatan</option><option>Tugas</option><option>Mata Pelajaran</option><option>Keterangan</option></datalist></div>
      </div>
      <div><label class="label text-xs" for="hh-j">Judul daftar hadir</label><input id="hh-j" v-model="S.judul" class="masukan py-2" placeholder="Daftar Hadir Penerima Honor" /></div>
      <section class="kotak-isi border-sky-200 bg-sky-50/40 dark:border-sky-900 dark:bg-sky-950/20">
        <div class="bagian text-sky-800 dark:text-sky-200"><Ikon nama="Users" :ukuran="16" /> Nama yang dicetak <span class="text-xs font-normal text-slate-500">({{ (S.orang || []).length ? S.orang.length + ' nama' : penerima.length ? 'otomatis ' + penerima.length + ' penerima' : 'belum ada' }})</span></div>
        <div class="flex flex-wrap gap-2">
          <select class="masukan min-w-[12rem] flex-1 py-2" aria-label="Tambah nama dari data pegawai" @change="tambahPegawai(S.orang ||= [], $event.target.value); $event.target.value = ''"><option value="">+ Dari data pegawai…</option><option v-for="p in pegawai" :key="p.id" :value="p.id">{{ namaGelar(p) }}{{ p.jabatan ? ' — ' + p.jabatan : '' }}</option></select>
          <button type="button" class="tombol-garis bg-white py-1.5 text-xs dark:bg-slate-900" @click="(S.orang ||= []).push({ nama: '', jabatan: '' })"><Ikon nama="UserPen" :ukuran="14" /> Nama lain</button>
          <button v-if="(f.lampiran?.sopir || []).some((x) => x.nama)" type="button" class="tombol-garis bg-white py-1.5 text-xs dark:bg-slate-900" @click="hadirDariTandaTerima"><Ikon nama="ReceiptText" :ukuran="14" /> Dari tanda terima</button>
        </div>
        <div v-for="(x, i) in S.orang || []" :key="i" class="grid grid-cols-[1fr_10rem_2rem] gap-1.5">
          <input v-model="x.nama" class="masukan py-1.5 text-sm" placeholder="Nama" :aria-label="`Nama hadir ${i + 1}`" /><input v-model="x.jabatan" class="masukan py-1.5 text-sm" :placeholder="S.kolom || 'Jabatan'" :aria-label="`Keterangan hadir ${i + 1}`" />
          <button type="button" class="grid place-items-center rounded-lg text-rose-600 hover:bg-rose-50" :aria-label="`Hapus nama ${i + 1}`" @click="S.orang.splice(i, 1)"><Ikon nama="X" :ukuran="15" /></button>
        </div>
        <p class="text-[11px] text-slate-500">{{ penerima.length ? 'Kosongkan daftar ini agar nama diambil otomatis dari penerima honor.' : 'Tambahkan nama yang hadir.' }} Satu lembar F4 mendatar per pekan, kolom tanda tangan tiap hari.</p>
      </section>
      <PilihPenanggungJawab v-model="S.pj" id="pj-hh" :pegawai="pegawai" label="Penanggung jawab (selain Kepala Sekolah)" bawaan="tanpa" />
    </template>

    <!-- Berita acara kegiatan -->
    <template v-if="kunci === 'ba_kegiatan'">
      <div class="grid gap-3 sm:grid-cols-3">
        <div><label class="label text-xs" for="bk-j">Jenis</label><select id="bk-j" v-model="S.jenis" class="masukan py-2"><option v-for="j in JENIS_BA_KEGIATAN" :key="j">{{ j }}</option></select></div>
        <div><label class="label text-xs" for="bk-p">Penyelenggara</label><input id="bk-p" v-model="S.penyelenggara" class="masukan py-2" /></div>
        <div><label class="label text-xs" for="bk-n">Jumlah peserta</label><input id="bk-n" v-model="S.jumlah_peserta" type="number" min="0" class="masukan angka py-2" /></div>
      </div>
    </template>
    <template v-if="kunci === 'ba_kegiatan'">
      <section class="kotak-isi border-amber-200 bg-amber-50/40 dark:border-amber-900 dark:bg-amber-950/20">
        <div class="bagian text-amber-800 dark:text-amber-200"><Ikon nama="Award" :ukuran="16" /> Hasil pelaksanaan <span class="text-xs font-normal text-slate-500">(mis. juara, materi, catatan)</span></div>
        <EditorTeks id="bk-h" v-model="S.hasil" label="Hasil pelaksanaan" />
      </section>
      <PilihPenanggungJawab v-model="S.pj" id="pj-bk" :pegawai="pegawai" label="Penanggung jawab" bawaan="tanpa" />
    </template>

    <!-- Laporan hasil kegiatan / perjalanan dinas / home visit -->
    <template v-if="kunci === 'laporan_kegiatan'">
      <div><label class="label text-xs" for="lk-j">Jenis laporan</label><select id="lk-j" v-model="S.jenis" class="masukan py-2"><option v-for="j in JENIS_LAPORAN" :key="j">{{ j }}</option></select></div>
      <div v-if="/home visit/i.test(S.jenis)" class="grid gap-2 sm:grid-cols-2">
        <input v-model="S.siswa.nama" class="masukan py-2" placeholder="Nama siswa" aria-label="Nama siswa" /><input v-model="S.siswa.kelas" class="masukan py-2" placeholder="Kelas" aria-label="Kelas" />
        <input v-model="S.siswa.ortu" class="masukan py-2" placeholder="Orang tua/wali" aria-label="Orang tua/wali" /><input v-model="S.siswa.alamat" class="masukan py-2" placeholder="Alamat" aria-label="Alamat" />
      </div>
      <template v-else>
        <div><label class="label text-xs" for="lk-d">Dasar</label><input id="lk-d" v-model="S.dasar" class="masukan py-2" placeholder="Surat Tugas Kepala Sekolah Nomor …" /></div>
        <section class="kotak-isi border-sky-200 bg-sky-50/40 dark:border-sky-900 dark:bg-sky-950/20">
          <div class="bagian text-sky-800 dark:text-sky-200"><Ikon nama="Target" :ukuran="16" /> Maksud dan tujuan</div>
          <EditorTeks id="lk-t" v-model="S.tujuan" label="Maksud dan tujuan" />
        </section>
      </template>
      <section class="kotak-isi border-emerald-200 bg-emerald-50/40 dark:border-emerald-900 dark:bg-emerald-950/20">
        <div class="bagian text-emerald-800 dark:text-emerald-200"><Ikon nama="NotebookPen" :ukuran="16" /> {{ /home visit/i.test(S.jenis) ? 'Permasalahan & hasil kunjungan' : 'Hasil kegiatan' }}</div>
        <EditorTeks id="lk-h" v-model="S.hasil" label="Hasil" />
      </section>
      <section class="kotak-isi border-violet-200 bg-violet-50/40 dark:border-violet-900 dark:bg-violet-950/20">
        <div class="bagian text-violet-800 dark:text-violet-200"><Ikon nama="Route" :ukuran="16" /> {{ /home visit/i.test(S.jenis) ? 'Tindak lanjut' : 'Kesimpulan & saran' }}</div>
        <EditorTeks id="lk-s" v-model="S.saran" label="Tindak lanjut" />
      </section>
      <div class="grid gap-2 sm:grid-cols-3">
        <div class="sm:col-span-3"><label class="label text-xs" for="lk-p">{{ /home visit/i.test(S.jenis) ? 'Guru yang berkunjung' : 'Penyusun laporan' }}</label><PilihOrang id="lk-p" v-model="S.pelapor.nama" :pegawai="pegawai" placeholder="Pilih pegawai" @pilih="(x) => { S.pelapor.nip = x?.nip || ''; S.pelapor.jabatan = x?.jabatan || '' }" /></div>
        <input v-model="S.pelapor.nip" class="masukan kode py-2" placeholder="NIP" aria-label="NIP penyusun laporan" /><input v-model="S.pelapor.jabatan" class="masukan py-2 sm:col-span-2" placeholder="Jabatan" aria-label="Jabatan penyusun laporan" />
      </div>
    </template>

    <!-- Tanda terima berkas -->
    <template v-if="kunci === 'tanda_terima_berkas'">
      <div><label class="label text-xs" for="tb-d">Berkas yang diserahkan</label><input id="tb-d" v-model="S.dokumen" class="masukan py-2" list="dl-berkas" /><datalist id="dl-berkas"><option v-for="d in DOKUMEN_TANDA_TERIMA" :key="d" :value="d" /></datalist></div>
      <div class="grid gap-3 sm:grid-cols-2">
        <div><label class="label text-xs" for="tb-n">Nomor surat pengantar</label><input id="tb-n" v-model="S.nomor_surat" class="masukan kode py-2" /></div>
        <div><label class="label text-xs" for="tb-t">Tanggal surat</label><InputTanggal id="tb-t" v-model="S.tanggal_surat" :acuan="acuanTgl" kelas="py-2" /></div>
        <div><label class="label text-xs" for="tb-s">Satuan pendidikan</label><input id="tb-s" v-model="S.satdik" class="masukan py-2" /></div>
        <div><label class="label text-xs" for="tb-tt">Tanggal diterima</label><InputTanggal id="tb-tt" v-model="S.tanggal_terima" :acuan="acuanTgl" kelas="py-2" /></div>
      </div>
      <div class="grid gap-2 rounded-xl bg-slate-50 p-3 sm:grid-cols-2 dark:bg-slate-800/50">
        <p class="text-sm font-semibold sm:col-span-2">Penerima di instansi tujuan</p>
        <input v-model="S.penerima.nama" class="masukan py-2" placeholder="Nama" aria-label="Nama penerima" /><input v-model="S.penerima.nip" class="masukan kode py-2" placeholder="NIP" aria-label="NIP penerima" />
        <input v-model="S.penerima.jabatan" class="masukan py-2" placeholder="Jabatan" aria-label="Jabatan penerima" /><input v-model="S.penerima.unit" class="masukan py-2" placeholder="Unit/instansi" aria-label="Unit penerima" />
        <input v-model="S.penerima.telepon" class="masukan py-2 sm:col-span-2" placeholder="Telepon" aria-label="Telepon penerima" />
      </div>
    </template>
  </div>
</template>

<style scoped>
.bagian { display: flex; align-items: center; gap: 0.4rem; font-size: 0.875rem; font-weight: 700; }
.kotak-isi { display: flex; flex-direction: column; gap: 0.5rem; border-width: 1px; border-radius: 0.75rem; padding: 0.75rem; }
.nomor-bagian { display: grid; place-items: center; width: 1.35rem; height: 1.35rem; border-radius: 0.4rem; color: #fff; font-size: 0.72rem; }
</style>
