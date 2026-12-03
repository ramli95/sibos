<script setup>
// Isi popup "Atur dokumen" — dipakai Belanja Baru/Ubah Belanja ("Dokumen yang dibuat") dan Honor & Transpor
// ("Dokumen pendukung"). Satu komponen agar kedua formulir selalu sama.
// kunci: dokumen yang sedang diatur · f: formulir (reaktif) · items: item belanja yang sudah dirapikan
import { computed, watch } from 'vue'
import InputAngka from '@/components/InputAngka.vue'
import Ikon from '@/components/Ikon.vue'
import PilihBanyakOrang from '@/components/PilihBanyakOrang.vue'
import PilihPenanggungJawab from '@/components/PilihPenanggungJawab.vue'
import PilihOrang from '@/components/PilihOrang.vue'
import EditorTeks from '@/components/EditorTeks.vue'
import PanelLampiranTambahan from './PanelLampiranTambahan.vue'
import PanelTerimaBarang from './PanelTerimaBarang.vue'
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
const dariPenerima = () => { const ada = new Set(L[h.value[1]].map((x) => x.nama)); L[h.value[1]] = [...L[h.value[1]], ...props.penerima.filter((p) => !ada.has(p.nama)).map((p) => ({ id: p.id_pegawai || p.id || null, nama: p.nama, jabatan: p.jabatan || '' }))] }

/* ---------- Notulen & berita acara rapat ---------- */
if (props.kunci === 'notulen' || props.kunci === 'berita_acara_rapat') f.ba_rapat ||= { nomor: '', waktu: '', agenda: '', pimpinan: '', notulis: '', hasil: '' }
const notulisDipilih = (p) => { f.ba_rapat.notulis_nip = p.nip || ''; f.ba_rapat.notulis_jabatan = p.jabatan || '' }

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
  <div class="flex min-h-0 flex-1 flex-col gap-3 p-5">
    <!-- Daftar hadir & penerima konsumsi -->
    <template v-if="h">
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
      <PilihPenanggungJawab v-model="L[h[3]]" :id="`pj-${kunci}`" :pegawai="pegawai" label="Penanggung jawab (Kepala Sekolah tetap bertanda tangan &quot;Mengetahui&quot;)"
        :pilihan="kunci === 'daftar_hadir' ? [['', 'Tanpa penanggung jawab'], ['bendahara_bosp', 'Bendahara BOSP']] : [['', 'Bendahara BOSP'], ['pengurus_barang', 'Pengurus Barang']]" />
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
        <div class="sm:col-span-2"><label class="label text-xs" for="ba-p">Pimpinan rapat</label><input id="ba-p" v-model="f.ba_rapat.pimpinan" class="masukan py-2" placeholder="Kosong = Kepala Sekolah" /></div>
        <div class="sm:col-span-2"><label class="label text-xs" for="ba-ag">Agenda</label><input id="ba-ag" v-model="f.ba_rapat.agenda" class="masukan py-2" /></div>
      </div>
      <label class="label -mb-1 text-xs" for="ba-isi">Hasil rapat / kesepakatan <span class="font-normal text-slate-400">(kosong = memakai isi notulen)</span></label>
      <EditorTeks id="ba-isi" v-model="f.ba_rapat.hasil" label="Hasil rapat" placeholder="Tuliskan hasil rapat / kesepakatan…" />
    </template>

    <!-- Negosiasi -->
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
    <template v-else-if="kunci === 'penerimaan_honor' || kunci === 'tanda_terima_transpor'">
      <p class="text-sm font-semibold">Bentuk tanda terima</p>
      <div class="grid gap-1.5 sm:grid-cols-2">
        <label v-for="m in [['kolektif', 'Kolektif (satu daftar)', 'ListChecks'], ['individu', 'Individu (satu lembar per orang)', 'FileUser']]" :key="m[0]" :class="['flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border px-2 py-2 text-sm font-semibold', (L.mode_terima || 'kolektif') === m[0] ? 'border-biru bg-biru text-white' : 'border-slate-300 dark:border-slate-600']">
          <input v-model="L.mode_terima" type="radio" :value="m[0]" class="sr-only" /><Ikon :nama="m[2]" :ukuran="15" /> {{ m[1] }}</label>
      </div>
      <p class="text-xs text-slate-500">Individu: setiap penerima mendapat lembar tanda terima sendiri, selain daftar kolektif.</p>
    </template>

    <!-- Honor: daftar hadir pekanan -->
    <div v-else-if="kunci === 'hadir_pekanan'" class="grid grid-cols-2 gap-3">
      <div><label class="label text-xs" for="hp-m">Pekan mulai</label><input id="hp-m" v-model="L.pekan_mulai" type="date" class="masukan" /></div>
      <div><label class="label text-xs" for="hp-n">Jumlah pekan</label><input id="hp-n" v-model.number="L.jumlah_pekan" type="number" min="1" class="masukan angka" /></div>
      <div><label class="label text-xs" for="hp-h">Hari kerja</label><select id="hp-h" v-model.number="L.hari_kerja" class="masukan"><option :value="7">7 hari</option><option :value="6">6 hari (tanpa Minggu)</option></select></div>
      <div><label class="label text-xs" for="hp-p">Pengawas pekerjaan</label><input id="hp-p" v-model="L.pengawas" class="masukan" /></div>
    </div>
  </div>
</template>
