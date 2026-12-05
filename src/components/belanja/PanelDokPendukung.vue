<script setup>
// Isian popup Dokumen Pendukung (surat dasar kegiatan, surat tugas/SPPD, TOR, RAB, SPK, berita acara, laporan).
// Data disimpan di f.pendukung[kunci]; nilai awal diambil dari transaksi (isiAwalPendukung) dan bisa diubah.
import { computed } from 'vue'
import Ikon from '@/components/Ikon.vue'
import PilihOrang from '@/components/PilihOrang.vue'
import PilihPenanggungJawab from '@/components/PilihPenanggungJawab.vue'
import EditorTeks from '@/components/EditorTeks.vue'
import { isiAwalPendukung, JENIS_LAPORAN, JENIS_BA_KEGIATAN } from '@/utils/dokPendukung'
import { ANGKUTAN, DOKUMEN_TANDA_TERIMA } from '@/config/suratDinas'
import { hariTanggal, namaGelar } from '@/utils/suratDinas'
import { namaOrang } from '@/utils/dokumenSpj'
import { NAMA_BULAN } from '@/utils/format'

const props = defineProps({ kunci: { type: String, required: true }, f: { type: Object, required: true }, bahan: { type: Object, default: null } })
const f = props.f
f.pendukung ||= {}
if (!f.pendukung[props.kunci]) f.pendukung[props.kunci] = isiAwalPendukung(props.kunci, f, { profil: props.bahan?.profil || {} })
const s = computed(() => f.pendukung[props.kunci])
const pegawai = computed(() => (props.bahan?.pegawai || []).filter((p) => p.aktif !== false))
const penerima = computed(() => (f.penerima || []).filter((p) => p.nama))
const dariPegawai = (p) => ({ nama: namaGelar(p) || namaOrang(p), nip: p.nip || '', pangkat: p.pangkat || '', golongan: p.golongan || '', jabatan: p.jabatan || '' })
function tambahPegawai(daftar, id) { const p = pegawai.value.find((x) => x.id === id); if (p && !daftar.some((x) => x.nama === namaGelar(p))) daftar.push(dariPegawai(p)) }
const tambahPenerima = (daftar) => penerima.value.forEach((p) => { if (!daftar.some((x) => x.nama === p.nama)) daftar.push({ nama: p.nama, nip: p.nip || '', pangkat: p.pangkat || '', golongan: p.golongan || '', jabatan: p.jabatan || '' }) })
// Siswa ditempel dari Excel/Dapodik: Nama [tab] NISN [tab] Kelas per baris
function tempelSiswa(teks, daftar) { String(teks || '').split(/\r?\n/).map((l) => l.split(/\t|;|\s{2,}/).map((x) => x.trim())).filter((x) => x[0]).forEach(([nama, nisn = '', kelas = '']) => daftar.push({ nama, nisn, kelas })) }
const geser = (d, i, a) => { const j = i + a; if (j < 0 || j >= d.length) return; [d[i], d[j]] = [d[j], d[i]] }
const isiRekap = () => { s.value.data = penerima.value.map((p) => ({ nama: p.nama, jabatan: p.jabatan || '', h: '', s: 0, i: 0, a: 0 })) }
const LETTER = ['undangan', 'surat_permohonan', 'permohonan_narasumber', 'rekomendasi', 'izin_siswa', 'perjanjian_kerja', 'ba_pemeriksaan', 'ba_kegiatan']
</script>

<template>
  <div class="space-y-4">
    <!-- Nomor & tanggal surat -->
    <section v-if="LETTER.includes(kunci) || kunci === 'surat_tugas'" class="grid gap-3 sm:grid-cols-[1fr_11rem]">
      <div v-if="kunci === 'surat_tugas'"><label class="label text-xs" for="dp-no">Nomor surat tugas</label><input id="dp-no" v-model="s.nomor_st" class="masukan kode py-2" placeholder="400.3.5.08/…/UPTD.SPF.SMPN.19/…" /></div>
      <div v-else><label class="label text-xs" for="dp-no">Nomor</label><input id="dp-no" v-model="s.nomor" class="masukan kode py-2" placeholder="421/…/UPTD.SPF.SMPN.19/…" /></div>
      <div><label class="label text-xs" for="dp-tg">Tanggal surat</label><input id="dp-tg" v-model="s.tanggal" type="date" class="masukan py-2" /></div>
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
    <template v-if="kunci === 'undangan'">
      <label class="flex items-center gap-2 text-sm"><input v-model="s.salam" type="checkbox" class="h-4 w-4 accent-biru" /> Pakai salam pembuka &amp; penutup Islami</label>
      <div><label class="label text-xs" for="dp-rk">Dalam rangka (opsional)</label><input id="dp-rk" v-model="s.rangka" class="masukan py-2" /></div>
      <div><label class="label text-xs" for="dp-ac">Acara (dicetak tebal)</label><input id="dp-ac" v-model="s.acara" class="masukan py-2" /></div>
    </template>
    <template v-if="kunci === 'surat_permohonan'">
      <label class="label -mb-2 text-xs" for="dp-isi">Isi permohonan</label>
      <EditorTeks id="dp-isi" v-model="s.isi" label="Isi permohonan" placeholder="Sehubungan dengan …, dengan ini kami mengajukan permohonan …" />
      <div><label class="label text-xs" for="dp-pt">Kalimat penutup</label><textarea id="dp-pt" v-model="s.penutup" rows="2" class="masukan" /></div>
    </template>

    <!-- Permohonan narasumber -->
    <template v-if="kunci === 'permohonan_narasumber'">
      <div class="grid gap-3 sm:grid-cols-2">
        <div><label class="label text-xs" for="dp-nr">Nama narasumber/fasilitator</label><PilihOrang id="dp-nr" v-model="s.narasumber" :pegawai="pegawai" placeholder="Ketik nama" /></div>
        <div><label class="label text-xs" for="dp-ins">Instansi</label><input id="dp-ins" v-model="s.instansi" class="masukan py-2" placeholder="mis. Dinas Pendidikan Kota Makassar" /></div>
        <div><label class="label text-xs" for="dp-pr">Sebagai</label><input id="dp-pr" v-model="s.peran" class="masukan py-2" list="dl-peran-nr" /><datalist id="dl-peran-nr"><option>Narasumber</option><option>Fasilitator</option><option>Pemateri</option><option>Instruktur</option><option>Juri</option></datalist></div>
        <div><label class="label text-xs" for="dp-mt">Materi</label><input id="dp-mt" v-model="s.materi" class="masukan py-2" /></div>
        <div class="sm:col-span-2"><label class="label text-xs" for="dp-kg">Kegiatan</label><input id="dp-kg" v-model="s.kegiatan" class="masukan py-2" /></div>
      </div>
    </template>

    <!-- TOR / proposal -->
    <template v-if="kunci === 'tor'">
      <div><label class="label text-xs" for="dp-lb">Latar belakang</label><textarea id="dp-lb" v-model="s.latar" rows="4" class="masukan text-sm" /></div>
      <div class="grid gap-3 sm:grid-cols-2">
        <div><label class="label text-xs" for="dp-tj">Tujuan</label><textarea id="dp-tj" v-model="s.tujuan" rows="3" class="masukan text-sm" /></div>
        <div><label class="label text-xs" for="dp-sa">Sasaran / peserta</label><textarea id="dp-sa" v-model="s.sasaran" rows="3" class="masukan text-sm" /></div>
      </div>
      <div class="space-y-1.5"><p class="label text-xs">Jadwal kegiatan / jadwal ujian</p>
        <div v-for="(j, i) in s.jadwal" :key="i" class="grid grid-cols-[8rem_1fr_9rem_2rem] gap-1.5">
          <input v-model="j.waktu" class="masukan py-1.5 text-sm" placeholder="08.00–09.30" :aria-label="`Waktu ${i + 1}`" />
          <input v-model="j.kegiatan" class="masukan py-1.5 text-sm" placeholder="Kegiatan / materi / mapel" :aria-label="`Kegiatan ${i + 1}`" />
          <input v-model="j.pj" class="masukan py-1.5 text-sm" placeholder="Penanggung jawab" :aria-label="`PJ ${i + 1}`" />
          <button type="button" class="grid place-items-center rounded-lg text-rose-600 hover:bg-rose-50" :aria-label="`Hapus jadwal ${i + 1}`" @click="s.jadwal.splice(i, 1)"><Ikon nama="X" :ukuran="15" /></button>
        </div>
        <button type="button" class="tombol-garis px-3 py-1 text-xs" @click="s.jadwal.push({ waktu: '', kegiatan: '', pj: '' })"><Ikon nama="ListPlus" :ukuran="14" /> Jadwal</button></div>
      <div><label class="label text-xs" for="dp-pj">Penanggung jawab kegiatan</label><PilihOrang id="dp-pj" v-model="s.pj" :pegawai="pegawai" placeholder="Pilih pegawai" /></div>
      <p class="rounded-lg bg-sky-50 p-2 text-xs text-sky-900 dark:bg-sky-950/30 dark:text-sky-200">Rencana anggaran biaya diambil otomatis dari rincian transaksi ini.</p>
    </template>

    <!-- Rekomendasi -->
    <template v-if="kunci === 'rekomendasi'">
      <div class="grid grid-cols-2 gap-1.5">
        <label v-for="[k, l] in [['pegawai', 'Guru/Pegawai'], ['siswa', 'Siswa']]" :key="k" :class="['cursor-pointer rounded-lg border px-3 py-2 text-center text-sm font-semibold', s.subjek === k ? 'border-biru bg-biru text-white' : 'border-slate-300 dark:border-slate-600']"><input v-model="s.subjek" type="radio" :value="k" class="sr-only" />{{ l }}</label>
      </div>
      <div class="flex flex-wrap gap-2">
        <select v-if="s.subjek === 'pegawai'" class="masukan flex-1 py-2" aria-label="Tambah dari data pegawai" @change="tambahPegawai(s.peserta, $event.target.value); $event.target.value = ''"><option value="">+ Tambah dari data pegawai…</option><option v-for="p in pegawai" :key="p.id" :value="p.id">{{ namaGelar(p) }}{{ p.jabatan ? ' — ' + p.jabatan : '' }}</option></select>
        <button v-if="penerima.length && s.subjek === 'pegawai'" type="button" class="tombol-garis py-1.5 text-xs" @click="tambahPenerima(s.peserta)"><Ikon nama="UserPlus" :ukuran="14" /> Dari penerima</button>
      </div>
      <div v-for="(p, i) in s.peserta" :key="i" class="grid gap-2 rounded-lg bg-slate-50 p-2 sm:grid-cols-[1fr_9rem_9rem_2rem] dark:bg-slate-800/50">
        <input v-model="p.nama" class="masukan py-1.5 text-sm" placeholder="Nama" :aria-label="`Nama ${i + 1}`" />
        <input v-if="s.subjek === 'siswa'" v-model="p.nisn" class="masukan kode py-1.5 text-sm" placeholder="NISN" :aria-label="`NISN ${i + 1}`" /><input v-else v-model="p.nip" class="masukan kode py-1.5 text-sm" placeholder="NIP" :aria-label="`NIP ${i + 1}`" />
        <input v-if="s.subjek === 'siswa'" v-model="p.kelas" class="masukan py-1.5 text-sm" placeholder="Kelas" :aria-label="`Kelas ${i + 1}`" /><input v-else v-model="p.jabatan" class="masukan py-1.5 text-sm" placeholder="Jabatan" :aria-label="`Jabatan ${i + 1}`" />
        <button type="button" class="grid place-items-center rounded-lg text-rose-600 hover:bg-rose-50" :aria-label="`Hapus ${i + 1}`" @click="s.peserta.splice(i, 1)"><Ikon nama="Trash2" :ukuran="15" /></button>
      </div>
      <button type="button" class="tombol-garis px-3 py-1.5 text-xs" @click="s.peserta.push({ nama: '', nip: '', nisn: '', kelas: '', jabatan: '' })"><Ikon nama="UserPlus" :ukuran="14" /> Isi manual</button>
      <div v-if="s.subjek === 'siswa'"><label class="label text-xs" for="dp-tmp">Tempel dari Excel/Dapodik (Nama · NISN · Kelas per baris)</label><textarea id="dp-tmp" rows="2" class="masukan text-sm" @change="tempelSiswa($event.target.value, s.peserta); $event.target.value = ''" /></div>
      <div><label class="label text-xs" for="dp-pny">Penyelenggara</label><input id="dp-pny" v-model="s.penyelenggara" class="masukan py-2" /></div>
    </template>

    <!-- Surat tugas & SPPD -->
    <template v-if="kunci === 'surat_tugas'">
      <section class="space-y-2">
        <p class="label text-xs">Berdasarkan</p>
        <div class="grid grid-cols-2 gap-1.5">
          <label v-for="[k, l] in [['surat', 'Surat masuk / undangan'], ['teks', 'Instruksi Kepala Sekolah']]" :key="k" :class="['cursor-pointer rounded-lg border px-3 py-2 text-center text-sm font-semibold', s.dasar.jenis === k ? 'border-biru bg-biru text-white' : 'border-slate-300 dark:border-slate-600']"><input v-model="s.dasar.jenis" type="radio" :value="k" class="sr-only" />{{ l }}</label>
        </div>
        <div v-if="s.dasar.jenis === 'surat'" class="grid gap-2 sm:grid-cols-2">
          <input v-model="s.dasar.asal" class="masukan py-2 sm:col-span-2" placeholder="Surat dari, mis. Dinas Pendidikan Kota Makassar" aria-label="Surat dari" />
          <input v-model="s.dasar.nomor" class="masukan kode py-2" placeholder="Nomor surat" aria-label="Nomor surat dasar" />
          <input v-model="s.dasar.tanggal" type="date" class="masukan py-2" aria-label="Tanggal surat dasar" />
          <input v-model="s.dasar.perihal" class="masukan py-2 sm:col-span-2" placeholder="Perihal" aria-label="Perihal surat dasar" />
        </div>
        <input v-else v-model="s.dasar.teks" class="masukan py-2" placeholder="Instruksi Kepala UPT SPF SMP Negeri 19 Makassar" aria-label="Dasar penugasan" />
      </section>
      <section class="space-y-2">
        <div class="flex flex-wrap gap-2">
          <select class="masukan flex-1 py-2" aria-label="Tambah dari data pegawai" @change="tambahPegawai(s.peserta, $event.target.value); $event.target.value = ''"><option value="">+ Tambah yang ditugaskan dari data pegawai…</option><option v-for="p in pegawai" :key="p.id" :value="p.id">{{ namaGelar(p) }}{{ p.jabatan ? ' — ' + p.jabatan : '' }}</option></select>
          <button v-if="penerima.length" type="button" class="tombol-garis py-1.5 text-xs" @click="tambahPenerima(s.peserta)"><Ikon nama="UserPlus" :ukuran="14" /> Dari penerima</button>
        </div>
        <div v-for="(p, i) in s.peserta" :key="i" class="space-y-1.5 rounded-lg bg-slate-50 p-2 dark:bg-slate-800/50">
          <div class="flex gap-1.5"><span class="grid h-8 w-7 place-items-center rounded-lg bg-biru/10 text-xs font-bold text-biru">{{ i + 1 }}</span><input v-model="p.nama" class="masukan flex-1 py-1.5 text-sm font-semibold" placeholder="Nama & gelar" :aria-label="`Nama ${i + 1}`" />
            <button type="button" class="grid w-8 place-items-center rounded-lg hover:bg-white" :aria-label="`Naikkan ${i + 1}`" @click="geser(s.peserta, i, -1)"><Ikon nama="ArrowUp" :ukuran="14" /></button>
            <button type="button" class="grid w-8 place-items-center rounded-lg text-rose-600 hover:bg-rose-50" :aria-label="`Hapus ${i + 1}`" @click="s.peserta.splice(i, 1)"><Ikon nama="Trash2" :ukuran="14" /></button></div>
          <div class="grid gap-1.5 sm:grid-cols-4"><input v-model="p.nip" class="masukan kode py-1.5 text-sm" placeholder="NIP" :aria-label="`NIP ${i + 1}`" /><input v-model="p.pangkat" class="masukan py-1.5 text-sm" placeholder="Pangkat" :aria-label="`Pangkat ${i + 1}`" /><input v-model="p.golongan" class="masukan py-1.5 text-sm" placeholder="Gol." :aria-label="`Golongan ${i + 1}`" /><input v-model="p.jabatan" class="masukan py-1.5 text-sm" placeholder="Jabatan" :aria-label="`Jabatan ${i + 1}`" /></div>
        </div>
        <button type="button" class="tombol-garis px-3 py-1.5 text-xs" @click="s.peserta.push({ nama: '', nip: '', pangkat: '', golongan: '', jabatan: '' })"><Ikon nama="UserPlus" :ukuran="14" /> Orang lain (manual)</button>
      </section>
    </template>

    <!-- Izin siswa -->
    <template v-if="kunci === 'izin_siswa'">
      <div class="grid gap-3 sm:grid-cols-2">
        <div><label class="label text-xs" for="dp-jd">Judul surat</label><input id="dp-jd" v-model="s.judul" class="masukan py-2" /></div>
        <div><label class="label text-xs" for="dp-kp">Kepada Yth.</label><input id="dp-kp" v-model="s.kepada" class="masukan py-2" /></div>
      </div>
      <div v-for="(x, i) in s.siswa" :key="i" class="grid gap-2 rounded-lg bg-slate-50 p-2 sm:grid-cols-[1fr_9rem_6rem_2rem] dark:bg-slate-800/50">
        <input v-model="x.nama" class="masukan py-1.5 text-sm" placeholder="Nama siswa" :aria-label="`Nama siswa ${i + 1}`" /><input v-model="x.nisn" class="masukan kode py-1.5 text-sm" placeholder="NISN" :aria-label="`NISN ${i + 1}`" /><input v-model="x.kelas" class="masukan py-1.5 text-sm" placeholder="Kelas" :aria-label="`Kelas ${i + 1}`" />
        <button type="button" class="grid place-items-center rounded-lg text-rose-600 hover:bg-rose-50" :aria-label="`Hapus siswa ${i + 1}`" @click="s.siswa.splice(i, 1)"><Ikon nama="Trash2" :ukuran="15" /></button>
      </div>
      <button type="button" class="tombol-garis px-3 py-1.5 text-xs" @click="s.siswa.push({ nama: '', nisn: '', kelas: '' })"><Ikon nama="UserPlus" :ukuran="14" /> Tambah siswa</button>
      <div><label class="label text-xs" for="dp-tmp2">Tempel dari Excel/Dapodik (Nama · NISN · Kelas per baris)</label><textarea id="dp-tmp2" rows="2" class="masukan text-sm" @change="tempelSiswa($event.target.value, s.siswa); $event.target.value = ''" /></div>
      <div><label class="label text-xs" for="dp-pd">Guru pendamping</label><PilihOrang id="dp-pd" v-model="s.pendamping" :pegawai="pegawai" placeholder="Pilih pegawai" /></div>
    </template>

    <!-- Untuk / tanggal / waktu / tempat (surat kegiatan) -->
    <template v-if="['undangan', 'permohonan_narasumber', 'rekomendasi', 'surat_tugas', 'izin_siswa', 'ba_kegiatan', 'laporan_kegiatan', 'tor'].includes(kunci)">
      <div v-if="['rekomendasi', 'surat_tugas', 'izin_siswa'].includes(kunci)"><label class="label text-xs" for="dp-untuk">Untuk (keperluan)</label><textarea id="dp-untuk" v-model="s.untuk" rows="2" class="masukan" /></div>
      <div class="grid gap-3 sm:grid-cols-3">
        <div><label class="label text-xs" for="dp-m">Tanggal mulai</label><input id="dp-m" v-model="s.tanggal_mulai" type="date" class="masukan py-2" /></div>
        <div><label class="label text-xs" for="dp-s">Tanggal selesai</label><input id="dp-s" v-model="s.tanggal_selesai" type="date" class="masukan py-2" /></div>
        <div v-if="['undangan', 'permohonan_narasumber', 'surat_tugas', 'izin_siswa'].includes(kunci)"><label class="label text-xs" for="dp-w">Waktu</label><input id="dp-w" v-model="s.waktu" class="masukan py-2" placeholder="08.00 WITA – Selesai" /></div>
      </div>
      <p v-if="s.tanggal_mulai" class="-mt-2 text-xs text-slate-500">Tercetak: {{ hariTanggal(s.tanggal_mulai, s.tanggal_selesai) }}</p>
      <div><label class="label text-xs" for="dp-tp">Tempat</label><input id="dp-tp" v-model="s.tempat" class="masukan py-2" /></div>
    </template>
    <template v-if="kunci === 'undangan'">
      <div class="space-y-1.5"><p class="label text-xs">Agenda (opsional)</p>
        <div v-for="(a, i) in s.agenda" :key="i" class="flex gap-2"><input v-model="s.agenda[i]" class="masukan py-1.5" :aria-label="`Agenda ${i + 1}`" /><button type="button" class="grid w-9 place-items-center rounded-lg text-rose-600 hover:bg-rose-50" :aria-label="`Hapus agenda ${i + 1}`" @click="s.agenda.splice(i, 1)"><Ikon nama="X" :ukuran="15" /></button></div>
        <button type="button" class="tombol-garis px-3 py-1 text-xs" @click="s.agenda.push('')"><Ikon nama="ListPlus" :ukuran="14" /> Agenda</button></div>
    </template>
    <template v-if="kunci === 'permohonan_narasumber'">
      <label class="label -mb-2 text-xs" for="dp-isi2">Keterangan tambahan (opsional)</label>
      <EditorTeks id="dp-isi2" v-model="s.isi" label="Keterangan tambahan" placeholder="mis. Bahan tayang mohon dikirim paling lambat …" />
    </template>
    <div v-if="['rekomendasi', 'izin_siswa'].includes(kunci)"><label class="label text-xs" for="dp-pnt">Kalimat penutup</label><textarea id="dp-pnt" v-model="s.penutup" rows="2" class="masukan" /></div>

    <!-- SPPD -->
    <section v-if="kunci === 'surat_tugas'" class="space-y-2 rounded-xl border border-teal-200 bg-teal-50/50 p-3 dark:border-teal-900 dark:bg-teal-950/20">
      <label class="flex items-center gap-2 text-sm font-bold"><input v-model="s.sppd.buat" type="checkbox" class="h-4 w-4 accent-[#22A08D]" /><Ikon nama="Bus" :ukuran="16" class="text-[#22A08D]" /> Buat SPPD (satu lembar depan-belakang per orang)</label>
      <div v-if="s.sppd.buat" class="grid gap-2 sm:grid-cols-2">
        <div class="sm:col-span-2"><label class="label text-xs" for="sp-no">Nomor SPPD (kosong = sama dengan surat tugas)</label><input id="sp-no" v-model="s.sppd.nomor" class="masukan kode py-2" /></div>
        <div><label class="label text-xs" for="sp-ak">Alat angkutan</label><input id="sp-ak" v-model="s.sppd.angkutan" class="masukan py-2" list="dl-angkutan" /><datalist id="dl-angkutan"><option v-for="a in ANGKUTAN" :key="a" :value="a" /></datalist></div>
        <div><label class="label text-xs" for="sp-pk">Pengikut</label><input id="sp-pk" v-model="s.sppd.pengikut" class="masukan py-2" /></div>
        <div><label class="label text-xs" for="sp-br">Tempat berangkat</label><input id="sp-br" v-model="s.sppd.berangkat" class="masukan py-2" /></div>
        <div><label class="label text-xs" for="sp-tj">Tempat tujuan</label><input id="sp-tj" v-model="s.sppd.tujuan" class="masukan py-2" /></div>
        <div><label class="label text-xs" for="sp-an">Pembebanan anggaran</label><input id="sp-an" v-model="s.sppd.anggaran" class="masukan py-2" /></div>
        <div><label class="label text-xs" for="sp-mak">Kode kegiatan (opsional)</label><input id="sp-mak" v-model="s.sppd.mak" class="masukan py-2" /></div>
      </div>
    </section>

    <!-- RAB -->
    <template v-if="kunci === 'rab'">
      <div class="grid gap-3 sm:grid-cols-[1fr_11rem]">
        <div><label class="label text-xs" for="dp-lok">Lokasi pekerjaan</label><input id="dp-lok" v-model="s.lokasi" class="masukan py-2" /></div>
        <div><label class="label text-xs" for="dp-trab">Tanggal RAB</label><input id="dp-trab" v-model="s.tanggal" type="date" class="masukan py-2" /></div>
      </div>
      <div><label class="label text-xs" for="dp-cat">Catatan (opsional)</label><textarea id="dp-cat" v-model="s.catatan" rows="2" class="masukan" placeholder="mis. harga sudah termasuk ongkos angkut" /></div>
      <p class="rounded-lg bg-sky-50 p-2 text-xs text-sky-900 dark:bg-sky-950/30 dark:text-sky-200">Rincian RAB diambil dari item belanja ({{ (f.item || []).length }} item). Dibuat oleh rekanan, disetujui Kepala Sekolah. Gunakan RAB yang sama untuk map bahan bangunan dan map upah tukang.</p>
    </template>

    <!-- Surat perjanjian kerja -->
    <template v-if="kunci === 'perjanjian_kerja'">
      <div><label class="label text-xs" for="dp-lk">Lingkup pekerjaan</label><textarea id="dp-lk" v-model="s.lingkup" rows="2" class="masukan" /></div>
      <div class="grid gap-3 sm:grid-cols-2">
        <div><label class="label text-xs" for="dp-pm">Mulai</label><input id="dp-pm" v-model="s.mulai" type="date" class="masukan py-2" /></div>
        <div><label class="label text-xs" for="dp-ps">Selesai</label><input id="dp-ps" v-model="s.selesai" type="date" class="masukan py-2" /></div>
      </div>
      <div><label class="label text-xs" for="dp-cb">Cara pembayaran</label><textarea id="dp-cb" v-model="s.cara_bayar" rows="2" class="masukan" /></div>
      <div><label class="label text-xs" for="dp-tb">Ketentuan tambahan (opsional)</label><textarea id="dp-tb" v-model="s.tambahan" rows="2" class="masukan" placeholder="mis. bahan disediakan sekolah; sewa termasuk BBM & sopir" /></div>
      <p class="text-xs text-slate-500">Pihak Pertama: Kepala Sekolah · Pihak Kedua: {{ f.rekanan?.nama_usaha || 'rekanan/tukang' }} (bermeterai).</p>
    </template>

    <!-- BA pemeriksaan pekerjaan -->
    <template v-if="kunci === 'ba_pemeriksaan'">
      <div class="space-y-1.5"><p class="label text-xs">Tim/petugas pemeriksa <span class="font-normal text-slate-400">(kosong = Pengurus Barang)</span></p>
        <div v-for="(p, i) in s.pemeriksa" :key="i" class="grid gap-1.5 sm:grid-cols-[1fr_9rem_9rem_2rem]">
          <PilihOrang :model-value="p.nama" :pegawai="pegawai" :placeholder="`Pemeriksa ${i + 1}`" @update:model-value="p.nama = $event" @pilih="(x) => { p.nip = x.nip || ''; p.jabatan = x.jabatan || '' }" />
          <input v-model="p.nip" class="masukan kode py-1.5 text-sm" placeholder="NIP" :aria-label="`NIP pemeriksa ${i + 1}`" /><input v-model="p.jabatan" class="masukan py-1.5 text-sm" placeholder="Jabatan" :aria-label="`Jabatan pemeriksa ${i + 1}`" />
          <button type="button" class="grid place-items-center rounded-lg text-rose-600 hover:bg-rose-50" :aria-label="`Hapus pemeriksa ${i + 1}`" @click="s.pemeriksa.splice(i, 1)"><Ikon nama="X" :ukuran="15" /></button>
        </div>
        <button type="button" class="tombol-garis px-3 py-1 text-xs" @click="s.pemeriksa.push({ nama: '', nip: '', jabatan: '' })"><Ikon nama="UserPlus" :ukuran="14" /> Pemeriksa</button></div>
      <div><label class="label text-xs" for="dp-hs">Hasil pemeriksaan</label><textarea id="dp-hs" v-model="s.hasil" rows="2" class="masukan" /></div>
    </template>

    <!-- Rekap absensi bulanan -->
    <template v-if="kunci === 'rekap_absensi'">
      <div class="grid gap-3 sm:grid-cols-3">
        <div><label class="label text-xs" for="ra-b">Bulan</label><select id="ra-b" v-model.number="s.bulan" class="masukan py-2"><option v-for="(b, i) in NAMA_BULAN" :key="i" :value="i">{{ b }}</option></select></div>
        <div><label class="label text-xs" for="ra-t">Tahun</label><input id="ra-t" v-model.number="s.tahun" type="number" class="masukan angka py-2" /></div>
        <div><label class="label text-xs" for="ra-h">Hari kerja sepekan</label><select id="ra-h" v-model.number="s.hari_kerja" class="masukan py-2"><option :value="6">6 hari</option><option :value="5">5 hari</option></select></div>
      </div>
      <div class="flex items-center gap-2"><p class="flex-1 text-xs text-slate-500">Isi sakit/izin/alpa; hadir dihitung otomatis dari hari kerja (isi bila ingin diubah).</p>
        <button v-if="penerima.length" type="button" class="tombol-garis py-1.5 text-xs" @click="isiRekap"><Ikon nama="RefreshCw" :ukuran="14" /> Ambil dari penerima</button></div>
      <div class="hidden grid-cols-[1fr_4rem_4rem_4rem_4rem_2rem] gap-1.5 px-1 text-[11px] font-semibold text-slate-500 sm:grid"><span>Nama</span><span>Hadir</span><span>Sakit</span><span>Izin</span><span>Alpa</span><span /></div>
      <div v-for="(x, i) in s.data" :key="i" class="grid grid-cols-[1fr_4rem_4rem_4rem_4rem_2rem] gap-1.5">
        <input v-model="x.nama" class="masukan py-1.5 text-sm" :aria-label="`Nama ${i + 1}`" />
        <input v-model="x.h" type="number" min="0" class="masukan angka py-1.5 text-sm" placeholder="auto" :aria-label="`Hadir ${i + 1}`" />
        <input v-model.number="x.s" type="number" min="0" class="masukan angka py-1.5 text-sm" :aria-label="`Sakit ${i + 1}`" />
        <input v-model.number="x.i" type="number" min="0" class="masukan angka py-1.5 text-sm" :aria-label="`Izin ${i + 1}`" />
        <input v-model.number="x.a" type="number" min="0" class="masukan angka py-1.5 text-sm" :aria-label="`Alpa ${i + 1}`" />
        <button type="button" class="grid place-items-center rounded-lg text-rose-600 hover:bg-rose-50" :aria-label="`Hapus ${i + 1}`" @click="s.data.splice(i, 1)"><Ikon nama="X" :ukuran="15" /></button>
      </div>
      <button type="button" class="tombol-garis px-3 py-1 text-xs" @click="s.data.push({ nama: '', jabatan: '', h: '', s: 0, i: 0, a: 0 })"><Ikon nama="UserPlus" :ukuran="14" /> Nama</button>
    </template>

    <!-- BA pelatihan / kegiatan / lomba -->
    <template v-if="kunci === 'ba_kegiatan'">
      <div class="grid gap-3 sm:grid-cols-3">
        <div><label class="label text-xs" for="bk-j">Jenis</label><select id="bk-j" v-model="s.jenis" class="masukan py-2"><option v-for="j in JENIS_BA_KEGIATAN" :key="j">{{ j }}</option></select></div>
        <div><label class="label text-xs" for="bk-p">Penyelenggara</label><input id="bk-p" v-model="s.penyelenggara" class="masukan py-2" /></div>
        <div><label class="label text-xs" for="bk-n">Jumlah peserta</label><input id="bk-n" v-model="s.jumlah_peserta" type="number" min="0" class="masukan angka py-2" /></div>
      </div>
    </template>
    <template v-if="kunci === 'ba_kegiatan'">
      <label class="label -mb-2 text-xs" for="bk-h">Hasil pelaksanaan (mis. juara, materi, catatan)</label>
      <EditorTeks id="bk-h" v-model="s.hasil" label="Hasil pelaksanaan" />
      <PilihPenanggungJawab v-model="s.pj" id="pj-bk" :pegawai="pegawai" label="Penanggung jawab" bawaan="tanpa" />
    </template>

    <!-- Laporan hasil kegiatan / perjalanan dinas / home visit -->
    <template v-if="kunci === 'laporan_kegiatan'">
      <div><label class="label text-xs" for="lk-j">Jenis laporan</label><select id="lk-j" v-model="s.jenis" class="masukan py-2"><option v-for="j in JENIS_LAPORAN" :key="j">{{ j }}</option></select></div>
      <div v-if="/home visit/i.test(s.jenis)" class="grid gap-2 sm:grid-cols-2">
        <input v-model="s.siswa.nama" class="masukan py-2" placeholder="Nama siswa" aria-label="Nama siswa" /><input v-model="s.siswa.kelas" class="masukan py-2" placeholder="Kelas" aria-label="Kelas" />
        <input v-model="s.siswa.ortu" class="masukan py-2" placeholder="Orang tua/wali" aria-label="Orang tua/wali" /><input v-model="s.siswa.alamat" class="masukan py-2" placeholder="Alamat" aria-label="Alamat" />
      </div>
      <template v-else>
        <div><label class="label text-xs" for="lk-d">Dasar</label><input id="lk-d" v-model="s.dasar" class="masukan py-2" placeholder="Surat Tugas Kepala Sekolah Nomor …" /></div>
        <div><label class="label text-xs" for="lk-t">Maksud dan tujuan</label><textarea id="lk-t" v-model="s.tujuan" rows="2" class="masukan" /></div>
      </template>
      <label class="label -mb-2 text-xs" for="lk-h">{{ /home visit/i.test(s.jenis) ? 'Permasalahan & hasil kunjungan' : 'Hasil kegiatan' }}</label>
      <EditorTeks id="lk-h" v-model="s.hasil" label="Hasil" />
      <div><label class="label text-xs" for="lk-s">{{ /home visit/i.test(s.jenis) ? 'Tindak lanjut' : 'Kesimpulan & saran' }}</label><textarea id="lk-s" v-model="s.saran" rows="2" class="masukan" /></div>
      <div class="grid gap-2 sm:grid-cols-3">
        <div class="sm:col-span-3"><label class="label text-xs" for="lk-p">{{ /home visit/i.test(s.jenis) ? 'Guru yang berkunjung' : 'Pelapor' }}</label><PilihOrang id="lk-p" v-model="s.pelapor.nama" :pegawai="pegawai" placeholder="Pilih pegawai" @pilih="(x) => { s.pelapor.nip = x.nip || ''; s.pelapor.jabatan = x.jabatan || '' }" /></div>
        <input v-model="s.pelapor.nip" class="masukan kode py-2" placeholder="NIP" aria-label="NIP pelapor" /><input v-model="s.pelapor.jabatan" class="masukan py-2 sm:col-span-2" placeholder="Jabatan" aria-label="Jabatan pelapor" />
      </div>
    </template>

    <!-- Tanda terima berkas -->
    <template v-if="kunci === 'tanda_terima_berkas'">
      <div><label class="label text-xs" for="tb-d">Berkas yang diserahkan</label><input id="tb-d" v-model="s.dokumen" class="masukan py-2" list="dl-berkas" /><datalist id="dl-berkas"><option v-for="d in DOKUMEN_TANDA_TERIMA" :key="d" :value="d" /></datalist></div>
      <div class="grid gap-3 sm:grid-cols-2">
        <div><label class="label text-xs" for="tb-n">Nomor surat pengantar</label><input id="tb-n" v-model="s.nomor_surat" class="masukan kode py-2" /></div>
        <div><label class="label text-xs" for="tb-t">Tanggal surat</label><input id="tb-t" v-model="s.tanggal_surat" type="date" class="masukan py-2" /></div>
        <div><label class="label text-xs" for="tb-s">Satuan pendidikan</label><input id="tb-s" v-model="s.satdik" class="masukan py-2" /></div>
        <div><label class="label text-xs" for="tb-tt">Tanggal diterima</label><input id="tb-tt" v-model="s.tanggal_terima" type="date" class="masukan py-2" /></div>
      </div>
      <div class="grid gap-2 rounded-xl bg-slate-50 p-3 sm:grid-cols-2 dark:bg-slate-800/50">
        <p class="text-sm font-semibold sm:col-span-2">Penerima di instansi tujuan</p>
        <input v-model="s.penerima.nama" class="masukan py-2" placeholder="Nama" aria-label="Nama penerima" /><input v-model="s.penerima.nip" class="masukan kode py-2" placeholder="NIP" aria-label="NIP penerima" />
        <input v-model="s.penerima.jabatan" class="masukan py-2" placeholder="Jabatan" aria-label="Jabatan penerima" /><input v-model="s.penerima.unit" class="masukan py-2" placeholder="Unit/instansi" aria-label="Unit penerima" />
        <input v-model="s.penerima.telepon" class="masukan py-2 sm:col-span-2" placeholder="Telepon" aria-label="Telepon penerima" />
      </div>
    </template>
  </div>
</template>
