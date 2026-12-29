<script setup>
// Isi popup "Atur dokumen" — dipakai Belanja Baru/Ubah Belanja ("Dokumen Pendukung") dan Honor & Transpor
// ("Dokumen pendukung"). Satu komponen agar kedua formulir selalu sama.
// kunci: dokumen yang sedang diatur · f: formulir (reaktif) · items: item belanja yang sudah dirapikan
import InputTanggal from '@/components/InputTanggal.vue'
import { computed, watch } from 'vue'
import InputAngka from '@/components/InputAngka.vue'
import Ikon from '@/components/Ikon.vue'
import PilihBanyakOrang from '@/components/PilihBanyakOrang.vue'
import PilihPenanggungJawab from '@/components/PilihPenanggungJawab.vue'
import PilihOrang from '@/components/PilihOrang.vue'
import EditorTeks from '@/components/EditorTeks.vue'
import PanelLampiranTambahan from './PanelLampiranTambahan.vue'
import PanelTerimaBarang from './PanelTerimaBarang.vue'
import DaftarPenerima from './DaftarPenerima.vue'
import PanelDokPendukung from './PanelDokPendukung.vue'
import PanelPenerimaHonor from './PanelPenerimaHonor.vue'
import { KUNCI_PENDUKUNG } from '@/utils/dokPendukung'
import { pejabatPada } from '@/services/pejabat'
import { namaOrang } from '@/utils/dokumenSpj'
import { rupiah, keIso } from '@/utils/format'

const props = defineProps({
  kunci: { type: String, required: true },
  f: { type: Object, required: true },
  bahan: { type: Object, default: null },
  items: { type: Array, default: () => [] },
  penerima: { type: Array, default: () => [] }, // penerima honor (untuk "Ambil dari penerima")
})
const f = props.f
const acuanTgl = computed(() => f.tgl_kegiatan || f.tgl_terima || f.tgl_lunas || f.tgl_pesanan || '')
f.lampiran ||= {}
const L = f.lampiran
const pegawai = computed(() => (props.bahan?.pegawai || []).filter((p) => p.aktif !== false))
const tgl = computed(() => f.tgl_kegiatan || f.tgl_terima || f.tgl_pesanan || keIso())
// Kepala Sekolah dimasukkan otomatis di urutan teratas saat memilih nama — tetap boleh dihapus bila tidak hadir
const ks = computed(() => {
  const p = pejabatPada(props.bahan?.pejabat || [], 'kepala_sekolah', tgl.value)
  if (!p) return null
  const nama = namaOrang(p)
  const pg = (props.bahan?.pegawai || []).find((x) => namaOrang(x) === nama || (p.nip && x.nip === p.nip))
  return { id: pg?.id || p.id_pegawai || null, nama, jabatan: 'Kepala Sekolah' }
})

/* ---------- Daftar hadir / penerima konsumsi ---------- */
const HADIR = { daftar_hadir: ['hadir_mode', 'hadir_nama', 'baris_hadir', 'pj_hadir', 30], penerima_konsumsi: ['konsumsi_mode', 'konsumsi_nama', 'baris_konsumsi', 'pj_konsumsi', 50] }
const h = computed(() => HADIR[props.kunci])
if (h.value) {
  if (!L[h.value[0]]) L[h.value[0]] = f.jenis === 'honor' && props.kunci === 'daftar_hadir' ? 'nama' : 'kosong'
  if (!Array.isArray(L[h.value[1]])) L[h.value[1]] = []
  
}
function isiKs() {
  if (!h.value || L[h.value[0]] !== 'nama' || L[h.value[1]].length) return
  const awal = ks.value ? [{ ...ks.value }] : []
  // Honor: daftar hadir langsung berisi penerima honor di bawah Kepala Sekolah
  const pen = f.jenis === 'honor' && props.kunci === 'daftar_hadir' ? props.penerima.filter((p) => p.nama !== ks.value?.nama).map((p) => ({ id: p.id_pegawai || p.id || null, nama: p.nama, jabatan: p.jabatan || '' })) : []
  if (awal.length || pen.length) L[h.value[1]] = [...awal, ...pen]
}
isiKs()
watch(() => h.value && L[h.value[0]], isiKs)
// Kegiatan beberapa hari: daftar hadir & penerima konsumsi dicetak per tanggal (dipakai bersama kedua dokumen)
if (h.value && !Array.isArray(L.hari_kegiatan)) L.hari_kegiatan = []
const jumlahHari = computed({
  get: () => Math.max(1, L.hari_kegiatan?.length || 1),
  set: (n) => {
    n = Math.min(14, Math.max(1, Number(n) || 1))
    const awal = L.hari_kegiatan[0] || tgl.value
    const d = [...L.hari_kegiatan]
    while (d.length < n) { const t = new Date(`${d[d.length - 1] || awal}T00:00:00`); if (d.length) t.setDate(t.getDate() + 1); d.push(keIso(t)) }
    L.hari_kegiatan = n === 1 ? [] : d.slice(0, n)
  },
})
const dariPenerima = () => { const ada = new Set(L[h.value[1]].map((x) => x.nama)); L[h.value[1]] = [...L[h.value[1]], ...props.penerima.filter((p) => !ada.has(p.nama)).map((p) => ({ id: p.id_pegawai || p.id || null, nama: p.nama, jabatan: p.jabatan || '' }))] }

/* ---------- Notulen & berita acara rapat ---------- */
if (props.kunci === 'notulen' || props.kunci === 'berita_acara_rapat') {
  f.ba_rapat ||= { nomor: '', waktu: '', agenda: '', pimpinan: '', notulis: '', hasil: '' }
  // Agenda bisa lebih dari satu (dicetak bernomor); data lama berupa teks dipecah per baris
  if (!Array.isArray(f.ba_rapat.agenda_daftar)) f.ba_rapat.agenda_daftar = String(f.ba_rapat.agenda || '').split(/\r?\n/).map((x) => x.trim()).filter(Boolean)
  if (!f.ba_rapat.agenda_daftar.length) f.ba_rapat.agenda_daftar.push('')
}
const notulisDipilih = (p) => { f.ba_rapat.notulis_nip = p.nip || ''; f.ba_rapat.notulis_jabatan = p.jabatan || '' }
// Pimpinan rapat: pegawai → jabatan & NIP otomatis; nama diketik (non pegawai) → jabatan diisi sendiri
const pimpinanDipilih = (p) => { f.ba_rapat.pimpinan_jabatan = p.jabatan || ''; f.ba_rapat.pimpinan_nip = p.nip || '' }

/* ---------- Surat kuasa: pemberi = Bendahara (otomatis), penerima = perantara (otomatis); keduanya bisa diubah ---------- */
if (props.kunci === 'surat_kuasa') {
  const b = pejabatPada(props.bahan?.pejabat || [], 'bendahara_bosp', tgl.value)
  const pt = f.perantara || {}
  f.surat_kuasa ||= { nomor: '', pemberi: {}, penerima: {} }
  const P = f.surat_kuasa
  P.pemberi ||= {}; P.penerima ||= {}
  if (!P.pemberi.nama && b) Object.assign(P.pemberi, { nama: namaOrang(b), nip: b.nip || '', jabatan: 'Bendahara BOSP' })
  if (!P.penerima.nama && pt.nama) Object.assign(P.penerima, { nama: pt.nama, nip: pt.nip || '', jabatan: pt.jabatan || '', peran: pt.peran || '', bank: pt.bank || '', no_rekening: pt.no_rekening || '' })
}
const ambilPerantara = () => { const pt = f.perantara || {}; Object.assign(f.surat_kuasa.penerima, { nama: pt.nama || '', nip: pt.nip || '', jabatan: pt.jabatan || '', peran: pt.peran || '', bank: pt.bank || '', no_rekening: pt.no_rekening || '' }) }
const pilihPenerimaKuasa = (p) => Object.assign(f.surat_kuasa.penerima, { nip: p.nip || '', jabatan: p.jabatan || '', bank: p.bank || f.surat_kuasa.penerima.bank, no_rekening: p.no_rekening || f.surat_kuasa.penerima.no_rekening })

/* ---------- Negosiasi ---------- */
const vol = (i) => Number(props.items[i]?.volume_pesan ?? props.items[i]?.volume) || 0
const totalTawar = computed(() => f.item.reduce((s, it, i) => s + Math.round(vol(i) * (Number(it.harga_penawaran) || props.items[i]?.harga || 0)), 0))
const totalNego = computed(() => props.items.reduce((s, it, i) => s + Math.round(vol(i) * (it.harga || 0)), 0))

/* ---------- Pembandingan ---------- */
if (props.kunci === 'pembandingan' && !Array.isArray(f.pembanding)) f.pembanding = []
function isiPembanding(p) { const r = (props.bahan?.rekanan || []).find((x) => x.nama_usaha === p.nama); if (r) { p.alamat = r.alamat || p.alamat; p.npwp = r.npwp || p.npwp } }
const tambahPembanding = () => f.pembanding.push({ nama: '', alamat: '', npwp: '', harga: 0, kirim: '', keterangan: '' })

/* ---------- Lampiran foto: contoh tata letak kertas ---------- */
const TATA_FOTO = { 2: [1, 2], 4: [2, 2], 6: [2, 3] }
</script>

<template>
  <div class="flex flex-1 flex-col gap-3 p-5">
    <!-- Surat dasar kegiatan, TOR, RAB, SPK, berita acara & laporan -->
    <PanelDokPendukung v-if="KUNCI_PENDUKUNG.includes(kunci)" :kunci="kunci" :f="f" :bahan="bahan" />

    <!-- Daftar hadir & penerima konsumsi -->
    <template v-else-if="h">
      <div class="grid grid-cols-2 gap-1.5">
        <label v-for="m in [['nama', 'Pilih nama', 'Users'], ['kosong', 'Tanpa nama / kosong', 'PenLine']]" :key="m[0]" :class="['flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border px-2 py-2 text-sm font-semibold', L[h[0]] === m[0] ? 'border-biru bg-biru text-white' : 'border-slate-300 dark:border-slate-600']">
          <input v-model="L[h[0]]" type="radio" :value="m[0]" class="sr-only" /><Ikon :nama="m[2]" :ukuran="15" /> {{ m[1] }}</label>
      </div>
      <template v-if="L[h[0]] === 'nama'">
        <button v-if="penerima.length" type="button" class="tombol-garis self-start py-1.5 text-xs" @click="dariPenerima"><Ikon nama="UserPlus" :ukuran="14" /> Ambil dari penerima honor ({{ penerima.length }})</button>
        <PilihBanyakOrang v-model="L[h[1]]" :pegawai="bahan?.pegawai || []" penuh />
      </template>
      <div v-else class="flex flex-wrap items-center gap-2"><label class="text-sm" :for="`baris-${kunci}`">Jumlah baris</label><input :id="`baris-${kunci}`" v-model.number="L[h[2]]" type="number" min="1" max="200" class="masukan angka w-24 py-1.5" :placeholder="String(h[4])" />
        <span class="text-xs text-slate-500">baris kosong yang dicetak (diisi tangan)</span></div>
      <div class="rounded-xl border border-amber-200 bg-amber-50/60 p-2.5 dark:border-amber-900 dark:bg-amber-950/20">
        <div class="flex flex-wrap items-center gap-2"><Ikon nama="CalendarDays" :ukuran="15" class="text-amber-600" /><label class="text-sm font-semibold" :for="`hari-${kunci}`">Lama kegiatan</label>
          <input :id="`hari-${kunci}`" v-model.number="jumlahHari" type="number" min="1" max="14" class="masukan angka w-20 py-1" /><span class="text-sm">hari</span>
          <span class="text-xs text-slate-500">— satu lembar per hari (daftar hadir &amp; penerima konsumsi)</span></div>
        <div v-if="L.hari_kegiatan.length > 1" class="mt-2 flex flex-wrap gap-2">
          <label v-for="(t, i) in L.hari_kegiatan" :key="i" class="flex items-center gap-1 text-xs"><span class="font-semibold">Hari {{ i + 1 }}</span><InputTanggal v-model="L.hari_kegiatan[i]" :label="`Tanggal hari ${i + 1}`" :acuan="L.hari_kegiatan[i - 1] || L.hari_kegiatan.find(Boolean) || acuanTgl" kelas="py-1 text-xs" /></label>
        </div>
      </div>
      <PilihPenanggungJawab v-model="L[h[3]]" :id="`pj-${kunci}`" :pegawai="pegawai" label="Penanggung jawab" :bawaan="kunci === 'daftar_hadir' ? 'tanpa' : 'bendahara_bosp'" />
    </template>

    <!-- Lampiran foto + contoh tata letak satu lembar -->
    <template v-else-if="kunci === 'foto'">
      <div class="grid grid-cols-3 gap-2">
        <label v-for="n in [2, 4, 6]" :key="n" :class="['flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border px-2 py-2.5 text-sm font-semibold', (L.foto_per_halaman || 4) === n ? 'border-biru bg-biru text-white' : 'border-slate-300 dark:border-slate-600']">
          <input v-model.number="L.foto_per_halaman" type="radio" :value="n" class="sr-only" /><Ikon nama="Images" :ukuran="15" /> {{ n }} foto</label>
      </div>
      <p class="text-xs text-slate-500">Contoh satu lembar F4 dengan {{ L.foto_per_halaman || 4 }} foto per halaman:</p>
      <div class="flex flex-1 items-start justify-center rounded-xl bg-slate-100 p-4 dark:bg-slate-800/60">
        <div class="kertas-contoh flex aspect-[215/330] w-full max-w-[22rem] flex-col bg-white p-[7%] shadow-xl ring-1 ring-slate-200">
          <div class="mx-auto h-1.5 w-2/3 rounded bg-slate-700" /><div class="mx-auto mt-1 h-1 w-1/2 rounded bg-slate-400" /><div class="mx-auto mt-1 h-1 w-1/3 rounded bg-slate-300" />
          <div class="mt-3 grid flex-1 gap-2" :style="{ gridTemplateColumns: `repeat(${TATA_FOTO[L.foto_per_halaman || 4][0]}, 1fr)`, gridTemplateRows: `repeat(${TATA_FOTO[L.foto_per_halaman || 4][1]}, 1fr)` }">
            <div v-for="i in (L.foto_per_halaman || 4)" :key="i" class="flex flex-col border border-slate-400 p-1">
              <div class="grid flex-1 place-items-center bg-gradient-to-br from-sky-200 via-emerald-100 to-amber-100 text-sky-700"><Ikon nama="Image" :ukuran="20" /></div>
              <div class="mx-auto mt-1 h-1 w-3/4 rounded bg-slate-300" />
            </div>
          </div>
        </div>
      </div>
    </template>

    <PanelLampiranTambahan v-else-if="kunci === 'tanda_terima_orang'" :f="f" :pegawai="bahan?.pegawai || []" />
    <PanelTerimaBarang v-else-if="kunci === 'tanda_terima_barang'" :f="f" :pegawai="bahan?.pegawai || []" :item="items" />

    <!-- Notulen -->
    <template v-else-if="kunci === 'notulen'">
      <div class="grid gap-2 sm:grid-cols-2">
        <div><label class="label text-xs" for="nt-tempat">Tempat</label><input id="nt-tempat" v-model="f.tempat" class="masukan py-2" placeholder="Kosong = nama sekolah" /></div>
        <div><label class="label text-xs" for="nt-notulis">Notulis</label><PilihOrang id="nt-notulis" v-model="f.ba_rapat.notulis" :pegawai="pegawai" placeholder="Pilih pegawai atau ketik nama" @pilih="notulisDipilih" /></div>
        <div><label class="label text-xs" for="nt-pimpinan">Pimpinan rapat</label><PilihOrang id="nt-pimpinan" v-model="f.ba_rapat.pimpinan" :pegawai="pegawai" placeholder="Kosong = Kepala Sekolah" @pilih="pimpinanDipilih" /></div>
        <div><label class="label text-xs" for="nt-pimpinan-jab">Jabatan pimpinan rapat</label><input id="nt-pimpinan-jab" v-model="f.ba_rapat.pimpinan_jabatan" class="masukan py-2" placeholder="Terisi otomatis bila pegawai" /></div>
      </div>
      <label class="label -mb-1 text-xs" for="nt-isi">Isi notulen / laporan singkat</label>
      <EditorTeks id="nt-isi" v-model="f.notulen" label="Isi notulen" placeholder="Tuliskan jalannya kegiatan, pembahasan dan hasilnya…" />
      <p class="text-xs text-slate-500">Teks panjang otomatis berlanjut ke halaman berikutnya saat dicetak.</p>
    </template>

    <!-- Berita acara rapat -->
    <template v-else-if="kunci === 'berita_acara_rapat'">
      <div class="grid gap-2 sm:grid-cols-2">
        <div><label class="label text-xs" for="ba-tempat">Tempat rapat</label><input id="ba-tempat" v-model="f.tempat" class="masukan py-2" placeholder="Kosong = nama sekolah" /></div>
        <div><label class="label text-xs" for="ba-notulis">Notulis</label><PilihOrang id="ba-notulis" v-model="f.ba_rapat.notulis" :pegawai="pegawai" placeholder="Pilih pegawai atau ketik nama" @pilih="notulisDipilih" /></div>
        <div><label class="label text-xs" for="ba-no">Nomor (opsional)</label><input id="ba-no" v-model="f.ba_rapat.nomor" class="masukan kode py-2" /></div>
        <div><label class="label text-xs" for="ba-w">Waktu</label><input id="ba-w" v-model="f.ba_rapat.waktu" class="masukan py-2" placeholder="09.00 – 12.00 WITA" /></div>
        <div><label class="label text-xs" for="ba-p">Pimpinan rapat</label><PilihOrang id="ba-p" v-model="f.ba_rapat.pimpinan" :pegawai="pegawai" placeholder="Kosong = Kepala Sekolah" @pilih="pimpinanDipilih" /></div>
        <div><label class="label text-xs" for="ba-pj">Jabatan pimpinan rapat</label><input id="ba-pj" v-model="f.ba_rapat.pimpinan_jabatan" class="masukan py-2" placeholder="Terisi otomatis bila pegawai" /></div>
      </div>
      <div class="space-y-1.5 rounded-xl border border-indigo-200 bg-indigo-50/50 p-3 dark:border-indigo-900 dark:bg-indigo-950/20">
        <p class="flex items-center gap-1.5 text-sm font-bold text-indigo-800 dark:text-indigo-200"><Ikon nama="ListOrdered" :ukuran="16" /> Agenda rapat <span class="text-xs font-normal text-slate-500">(lebih dari satu = otomatis bernomor)</span></p>
        <div v-for="(a, i) in f.ba_rapat.agenda_daftar" :key="i" class="flex items-center gap-2">
          <span class="w-5 text-right text-sm font-bold text-indigo-700">{{ f.ba_rapat.agenda_daftar.length > 1 ? `${i + 1}.` : '' }}</span>
          <input v-model="f.ba_rapat.agenda_daftar[i]" class="masukan flex-1 py-1.5" :aria-label="`Agenda ${i + 1}`" placeholder="mis. Pembahasan RKAS perubahan" @keydown.enter.prevent="f.ba_rapat.agenda_daftar.splice(i + 1, 0, '')" />
          <button v-if="f.ba_rapat.agenda_daftar.length > 1" type="button" class="grid h-8 w-8 place-items-center rounded-lg text-rose-600 hover:bg-rose-50" :aria-label="`Hapus agenda ${i + 1}`" @click="f.ba_rapat.agenda_daftar.splice(i, 1)"><Ikon nama="X" :ukuran="15" /></button>
        </div>
        <button type="button" class="tombol-garis bg-white px-3 py-1 text-xs dark:bg-slate-900" @click="f.ba_rapat.agenda_daftar.push('')"><Ikon nama="ListPlus" :ukuran="14" /> Agenda</button>
      </div>
      <p class="text-xs text-slate-500">Tanda tangan: Mengetahui Kepala Sekolah · Pimpinan Rapat · Notulis (bila pimpinan kosong, Kepala Sekolah sebagai pimpinan).</p>
      <label class="label -mb-1 text-xs" for="ba-isi">Hasil rapat / kesepakatan <span class="font-normal text-slate-400">(kosong = memakai isi notulen)</span></label>
      <EditorTeks id="ba-isi" v-model="f.ba_rapat.hasil" label="Hasil rapat" placeholder="Tuliskan hasil rapat / kesepakatan…" />
    </template>

    <!-- Negosiasi -->
    <!-- Surat kuasa perantara -->
    <template v-else-if="kunci === 'surat_kuasa'">
      <p v-if="!f.perantara?.ada" class="flex items-start gap-2 rounded-lg bg-amber-50 p-2.5 text-xs text-amber-900 dark:bg-amber-950/30 dark:text-amber-200"><Ikon nama="TriangleAlert" :ukuran="14" class="mt-0.5 shrink-0" /> Surat kuasa hanya dicetak bila transaksi "Dibayar melalui perantara" (bagian Pembayaran).</p>
      <div><label class="label text-xs" for="sk-no">Nomor surat</label><input id="sk-no" v-model="f.surat_kuasa.nomor" class="masukan kode py-2" placeholder="mis. 900/045/SMPN19/XII/2026" /></div>
      <div class="rounded-xl border border-sky-200 bg-sky-50/60 p-3 dark:border-sky-900 dark:bg-sky-950/20">
        <p class="mb-2 flex items-center gap-1.5 text-sm font-semibold"><Ikon nama="UserCheck" :ukuran="15" class="text-sky-600" /> Yang memberi kuasa <span class="text-xs font-normal text-slate-500">(otomatis Bendahara BOSP)</span></p>
        <div class="grid gap-2 sm:grid-cols-2">
          <input v-model="f.surat_kuasa.pemberi.nama" class="masukan py-2 sm:col-span-2" placeholder="Nama" aria-label="Nama pemberi kuasa" />
          <input v-model="f.surat_kuasa.pemberi.nip" class="masukan kode py-2" placeholder="NIP" aria-label="NIP pemberi kuasa" />
          <input v-model="f.surat_kuasa.pemberi.jabatan" class="masukan py-2" placeholder="Jabatan" aria-label="Jabatan pemberi kuasa" />
        </div>
      </div>
      <div class="rounded-xl border border-violet-200 bg-violet-50/60 p-3 dark:border-violet-900 dark:bg-violet-950/20">
        <p class="mb-2 flex items-center gap-1.5 text-sm font-semibold"><Ikon nama="UserRound" :ukuran="15" class="text-violet-600" /> Yang diberi kuasa <span class="text-xs font-normal text-slate-500">(otomatis data perantara)</span>
          <button v-if="f.perantara?.nama" type="button" class="ml-auto text-xs font-semibold text-violet-700 hover:underline dark:text-violet-300" @click="ambilPerantara">Ambil ulang dari perantara</button></p>
        <div class="grid gap-2 sm:grid-cols-2">
          <PilihOrang id="sk-pn" v-model="f.surat_kuasa.penerima.nama" :pegawai="pegawai" placeholder="Nama" class="sm:col-span-2" @pilih="pilihPenerimaKuasa" />
          <input v-model="f.surat_kuasa.penerima.nip" class="masukan kode py-2" placeholder="NIP (bila ada)" aria-label="NIP penerima kuasa" />
          <input v-model="f.surat_kuasa.penerima.jabatan" class="masukan py-2" placeholder="Jabatan" aria-label="Jabatan penerima kuasa" />
          <input v-model="f.surat_kuasa.penerima.peran" class="masukan py-2 sm:col-span-2" placeholder="Selaku, mis. Penanggung jawab kegiatan" aria-label="Penerima kuasa selaku" />
          <input v-model="f.surat_kuasa.penerima.bank" class="masukan py-2" placeholder="Bank" aria-label="Bank penerima kuasa" />
          <input v-model="f.surat_kuasa.penerima.no_rekening" class="masukan kode py-2" placeholder="Nomor rekening" aria-label="Nomor rekening penerima kuasa" />
        </div>
      </div>
      <p class="text-xs text-slate-500">Surat kuasa diketahui Kepala Sekolah dan bermeterai pada tanda tangan pemberi kuasa.</p>
    </template>

    <template v-else-if="kunci === 'negosiasi'">
      <p class="flex items-center gap-2 text-sm font-semibold"><Ikon nama="Handshake" :ukuran="16" class="text-biru" /> Harga penawaran (sebelum negosiasi)</p>
      <div class="hidden grid-cols-[1fr_10rem_9rem] gap-2 px-1 text-xs font-semibold text-slate-500 sm:grid"><span>Item</span><span class="text-right">Penawaran / satuan</span><span class="text-right">Hasil nego / satuan</span></div>
      <div v-for="(it, i) in f.item" :key="it.id" class="grid items-center gap-2 sm:grid-cols-[1fr_10rem_9rem]">
        <span class="truncate text-sm">{{ it.nama }} <span class="text-xs text-slate-400">× {{ vol(i) }} {{ items[i]?.satuan }}</span></span>
        <InputAngka v-model="f.item[i].harga_penawaran" class="masukan angka py-2" :aria-label="`Harga penawaran ${it.nama}`" />
        <span class="angka text-right text-sm text-slate-500">{{ rupiah(items[i]?.harga) }}</span>
      </div>
      <div class="grid gap-2 rounded-xl bg-slate-50 p-3 sm:grid-cols-[1fr_10rem_9rem] dark:bg-slate-800/50">
        <b class="text-sm">Jumlah</b>
        <span class="text-right"><span class="block text-[11px] text-slate-500">Penawaran</span><b class="angka text-amber-700 dark:text-amber-300">{{ rupiah(totalTawar) }}</b></span>
        <span class="text-right"><span class="block text-[11px] text-slate-500">Hasil nego</span><b class="angka text-emerald-700 dark:text-emerald-300">{{ rupiah(totalNego) }}</b></span>
        <span v-if="totalTawar > totalNego" class="text-xs text-emerald-700 sm:col-span-3 sm:text-right dark:text-emerald-300">Hemat {{ rupiah(totalTawar - totalNego) }} dari penawaran</span>
      </div>
      <p v-if="items.length && items.every((it, i) => !f.item[i]?.harga_penawaran || f.item[i].harga_penawaran === it.harga)" class="rounded-lg bg-amber-50 p-2 text-xs text-amber-900 dark:bg-amber-950/30 dark:text-amber-200">Harga penawaran masih sama dengan harga negosiasi (harga item). Isi harga penawaran awal dari penyedia.</p>
    </template>

    <!-- Pembandingan -->
    <template v-else-if="kunci === 'pembandingan'">
      <div class="rounded-lg bg-emerald-50 p-2.5 dark:bg-emerald-950/20">
        <p class="mb-1.5 flex items-center gap-1.5 text-sm font-semibold"><span class="grid h-6 w-6 place-items-center rounded-md bg-emerald-600 text-xs font-bold text-white">1</span> {{ f.rekanan?.nama_usaha || 'Penyedia terpilih' }} <span class="text-xs font-normal text-slate-500">(terpilih)</span></p>
        <label class="label text-xs" for="kirim-1">Estimasi pengiriman</label>
        <input id="kirim-1" v-model="f.estimasi_kirim" class="masukan py-2" :placeholder="f.waktu_serah || 'Mis. 2 hari kerja'" />
      </div>
      <div class="flex items-center gap-2"><p class="flex flex-1 items-center gap-2 text-sm font-semibold"><Ikon nama="Scale" :ukuran="16" class="text-biru" /> Calon penyedia pembanding</p>
        <button type="button" class="tombol-garis py-1.5" @click="tambahPembanding"><Ikon nama="Plus" :ukuran="15" /> Pembanding</button></div>
      <datalist id="dl-rekanan-banding"><option v-for="r in (bahan?.rekanan || []).filter((x) => x.aktif !== false && x.id !== f.id_rekanan)" :key="r.id" :value="r.nama_usaha" /></datalist>
      <div v-for="(p, i) in f.pembanding" :key="i" class="flex gap-2 rounded-lg bg-slate-50 p-2 dark:bg-slate-800/50">
        <span class="grid h-9 w-7 shrink-0 place-items-center rounded-lg bg-biru/10 text-xs font-bold text-biru">{{ i + 2 }}</span>
        <div class="grid min-w-0 flex-1 gap-2 sm:grid-cols-2">
          <input v-model="p.nama" list="dl-rekanan-banding" class="masukan py-2 sm:col-span-2" placeholder="Nama calon penyedia (pilih dari Rekanan atau ketik)" :aria-label="`Nama pembanding ${i + 1}`" @change="isiPembanding(p)" />
          <input v-model="p.alamat" class="masukan py-2 sm:col-span-2" placeholder="Alamat" :aria-label="`Alamat pembanding ${i + 1}`" />
          <input v-model="p.npwp" class="masukan kode py-2" placeholder="NPWP (opsional)" :aria-label="`NPWP pembanding ${i + 1}`" />
          <InputAngka v-model="p.harga" class="masukan angka py-2" placeholder="Total harga" :aria-label="`Harga pembanding ${i + 1}`" />
          <input v-model="p.kirim" class="masukan py-2" placeholder="Estimasi pengiriman" :aria-label="`Estimasi pengiriman pembanding ${i + 1}`" />
          <input v-model="p.keterangan" class="masukan py-2" placeholder="Spesifikasi (opsional)" :aria-label="`Spesifikasi pembanding ${i + 1}`" />
        </div>
        <button type="button" class="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-rose-600 hover:bg-rose-50" aria-label="Hapus pembanding" @click="f.pembanding.splice(i, 1)"><Ikon nama="Trash2" :ukuran="16" /></button>
      </div>
    </template>

    <!-- Honor & transpor: bentuk tanda terima -->
    <template v-else-if="kunci === 'biodata'">
      <PanelPenerimaHonor v-if="f.jenis !== 'honor'" :f="f" :bahan="bahan" :total="items.reduce((t, x) => t + (Number(x.jumlah) || 0), 0)" />
      <p class="text-xs text-slate-500">Biodata dibuat untuk setiap penerima dari luar sekolah (tanpa NIP), satu lembar per orang.</p>
    </template>
    <template v-else-if="kunci === 'penerimaan_honor' || kunci === 'tanda_terima_transpor'">
      <PanelPenerimaHonor v-if="f.jenis !== 'honor'" :f="f" :bahan="bahan" :total="items.reduce((t, x) => t + (Number(x.jumlah) || 0), 0)" />
      <p class="text-sm font-semibold">Bentuk tanda terima</p>
      <div class="grid gap-1.5 sm:grid-cols-2">
        <label v-for="m in [['kolektif', 'Kolektif (satu daftar)', 'ListChecks'], ['individu', 'Individu (satu lembar per orang)', 'FileUser']]" :key="m[0]" :class="['flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border px-2 py-2 text-sm font-semibold', (L.mode_terima || 'kolektif') === m[0] ? 'border-biru bg-biru text-white' : 'border-slate-300 dark:border-slate-600']">
          <input v-model="L.mode_terima" type="radio" :value="m[0]" class="sr-only" /><Ikon :nama="m[2]" :ukuran="15" /> {{ m[1] }}</label>
      </div>
      <p class="text-xs text-slate-500">Individu: setiap penerima mendapat lembar tanda terima sendiri, selain daftar kolektif.</p>
      <DaftarPenerima v-if="f.jenis === 'honor'" :penerima="penerima" nilai />
    </template>

    <!-- Honor: daftar hadir pekanan -->
    <template v-else-if="kunci === 'hadir_pekanan'">
      <div class="grid grid-cols-2 gap-3">
        <div><label class="label text-xs" for="hp-m">Pekan mulai</label><InputTanggal id="hp-m" v-model="L.pekan_mulai" :acuan="acuanTgl" /></div>
        <div><label class="label text-xs" for="hp-n">Jumlah pekan</label><input id="hp-n" v-model.number="L.jumlah_pekan" type="number" min="1" class="masukan angka" /></div>
        <div><label class="label text-xs" for="hp-h">Hari kerja</label><select id="hp-h" v-model.number="L.hari_kerja" class="masukan"><option :value="7">7 hari</option><option :value="6">6 hari (tanpa Minggu)</option></select></div>
        <div><label class="label text-xs" for="hp-p">Pengawas pekerjaan</label><PilihOrang id="hp-p" v-model="L.pengawas" :pegawai="pegawai" placeholder="Pilih pegawai atau ketik nama" @pilih="(p) => { L.pengawas_jabatan = p.jabatan || ''; L.pengawas_nip = p.nip || '' }" /></div>
        <div class="col-span-2"><label class="label text-xs" for="hp-pj">Jabatan pengawas</label><input id="hp-pj" v-model="L.pengawas_jabatan" class="masukan" placeholder="Terisi otomatis bila pegawai, mis. Wakasek Sarana Prasarana" /></div>
      </div>
      <template v-if="penerima.length">
        <DaftarPenerima :penerima="penerima" judul="Nama tukang/pekerja yang dicetak" />
        <p class="text-xs text-slate-500">Baris daftar hadir dicetak sebanyak {{ penerima.length }} nama penerima.</p>
      </template>
      <div v-else class="space-y-2 rounded-lg bg-sky-50 p-3 text-xs text-sky-900 dark:bg-sky-950/30 dark:text-sky-200">
        <p><Ikon nama="Info" :ukuran="13" class="inline" /> Nama diambil dari <b>Tanda Terima Perorangan</b> ({{ (f.lampiran?.sopir || []).filter((x) => x.nama).length }} nama). Bila kosong, dicetak baris kosong untuk diisi tangan.</p>
        <div class="flex items-center gap-2"><label for="hp-b" class="shrink-0">Jumlah baris kosong</label><input id="hp-b" v-model.number="L.baris_tukang" type="number" min="1" class="masukan angka w-24 py-1.5" placeholder="10" /></div>
      </div>
    </template>
  </div>
</template>
