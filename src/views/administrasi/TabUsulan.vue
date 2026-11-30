<script setup>
// Administrasi → Usulan Pergeseran/Perubahan: membandingkan dua versi RKAS (sebelum & sesudah), lalu mencetak
// Surat Permohonan + Telaah (F4 tegak) dan Matriks Perubahan/Pergeseran (F4 mendatar, juga Excel) sesuai format Dinas.
import { ref, reactive, computed, onMounted, watch } from 'vue'
import { useRkas } from '@/stores/rkas'
import { useAuth } from '@/stores/auth'
import { useNotifikasi } from '@/stores/notifikasi'
import { PEJABAT_CONTOH } from '@/config/sekolahAwal'
import { NAMA_KODE_ARKAS } from '@/config/kodeArkas'
import { modePratinjau } from '@/services/supabase'
import { muatUraian, JENIS_VERSI } from '@/services/rkas'
import { muatPejabat, pejabatPada } from '@/services/pejabat'
import { muatSatu, simpanSatu } from '@/services/catatan'
import { kunciUraian } from '@/utils/belanja'
import { rupiah, keIso, NAMA_BULAN } from '@/utils/format'
import { eksporExcel } from '@/utils/excel'
import Ikon from '@/components/Ikon.vue'
import CetakSurat from '@/components/cetak/CetakSurat.vue'
import DokUsulanPerubahan from '@/components/cetak/DokUsulanPerubahan.vue'
import DokMatriksPerubahan from '@/components/cetak/DokMatriksPerubahan.vue'

const props = defineProps({ tahun: { type: Number, required: true } })
const rkas = useRkas()
const auth = useAuth()
const notif = useNotifikasi()
const pejabat = ref([])
const idSebelum = ref('')
const idSesudah = ref('')
const a = ref([])
const b = ref([])
const memuat = ref(false)
const hanyaBerubah = ref(true)
const cetak = ref('') // 'surat' | 'matriks'

const awalSurat = (jenis = 'pergeseran') => ({
  jenis, tahun: props.tahun, nomor: '', tanggal: keIso(), kota: 'Makassar', sifat: 'Biasa', lampiran: '1 (satu) berkas',
  perihal: `Permohonan Persetujuan ${jenis === 'perubahan' ? 'Perubahan' : 'Pergeseran'} Anggaran BOS melalui Aplikasi ARKAS`,
  tujuan: 'Kepala Dinas Pendidikan Kota Makassar', tempat_tujuan: 'Makassar', sapaan: 'Bapak/Ibu',
  pembuka: `Sehubungan dengan pelaksanaan kegiatan dan pengelolaan Dana Bantuan Operasional Sekolah (BOS) Tahun Anggaran ${props.tahun}, kami bermaksud untuk melakukan ${jenis} anggaran melalui Aplikasi ARKAS.`,
  alasan_singkat: `Adapun ${jenis} anggaran tersebut diperlukan karena adanya penyesuaian kebutuhan riil sekolah yang tidak sesuai dengan perencanaan awal, khususnya untuk mendukung kegiatan pembelajaran dan pemenuhan sarana prasarana yang lebih prioritas.`,
  latar: `Dalam pelaksanaan program sekolah Tahun Anggaran ${props.tahun}, terdapat beberapa kegiatan yang realisasinya tidak sesuai dengan perencanaan awal pada RKAS. Di sisi lain, terdapat kebutuhan mendesak untuk menunjang proses pembelajaran, khususnya pengadaan sarana pembelajaran dan pemeliharaan ringan ruang kelas.`,
  maksud: `Maksud ${jenis} anggaran ini adalah untuk menyesuaikan penggunaan dana BOS dengan kebutuhan aktual sekolah.`,
  tujuan_telaah: `Tujuan ${jenis} anggaran ini adalah agar pelaksanaan kegiatan pembelajaran berjalan optimal dan sarana pendukung dapat terpenuhi.`,
  alasan: [
    'Terdapat efisiensi dan penyesuaian volume pada beberapa item, serta penundaan pengadaan yang belum menjadi prioritas.',
    'Terdapat kebutuhan prioritas untuk menunjang pembelajaran.',
    'Penyesuaian volume kegiatan (konsumsi, transportasi, dan honorarium) agar sesuai dengan kebutuhan riil pelaksanaan kegiatan sekolah, dengan tetap menjaga total pagu tidak berubah.',
  ],
  dampak: `${jenis === 'perubahan' ? 'Perubahan' : 'Pergeseran'} anggaran ini tidak mengganggu kegiatan utama sekolah, justru mendukung peningkatan kenyamanan dan efektivitas proses pembelajaran.`,
  penutup: `Demikian telaah ini dibuat sebagai bahan pertimbangan dalam rangka permohonan persetujuan ${jenis} anggaran BOS melalui Aplikasi ARKAS.`,
})
const u = reactive(awalSurat())
const kunciSimpan = computed(() => `usulan_rkas_${idSesudah.value || props.tahun}`)

onMounted(async () => {
  await rkas.muat().catch(() => {})
  pejabat.value = modePratinjau ? PEJABAT_CONTOH : await muatPejabat().catch(() => [])
  const v = [...rkas.daftarVersi]
  const sesudah = v.filter((x) => x.draf).slice(-1)[0] || rkas.versiBerlaku || v.slice(-1)[0]
  idSesudah.value = sesudah?.id || ''
  idSebelum.value = sesudah?.id_sumber || v.filter((x) => x.id !== sesudah?.id && !x.draf).slice(-1)[0]?.id || ''
})
watch([idSebelum, idSesudah], async () => {
  if (!idSebelum.value || !idSesudah.value) return
  memuat.value = true
  try {
    ;[a.value, b.value] = await Promise.all([muatUraian(idSebelum.value), muatUraian(idSesudah.value)])
    const v = rkas.daftarVersi.find((x) => x.id === idSesudah.value)
    const simpan = await muatSatu('sekolah', kunciSimpan.value).catch(() => null)
    Object.assign(u, awalSurat(v?.jenis === 'perubahan' ? 'perubahan' : 'pergeseran'), simpan || {})
  } catch (e) { notif.kabari(e.message, 'galat') } finally { memuat.value = false }
})
function gantiJenis(j) { const isi = awalSurat(j); Object.assign(u, { jenis: j, perihal: isi.perihal, pembuka: isi.pembuka, alasan_singkat: isi.alasan_singkat, maksud: isi.maksud, tujuan_telaah: isi.tujuan_telaah, dampak: isi.dampak, penutup: isi.penutup }) }

// Pasangan uraian sebelum ↔ sesudah (id sama, atau kunci kegiatan+rekening+uraian+harga sama)
const baris = computed(() => {
  const sisaB = [...b.value]
  const hasil = []
  const ambil = (x) => {
    let i = sisaB.findIndex((y) => y.id === x.id)
    if (i < 0) i = sisaB.findIndex((y) => kunciUraian(y) === kunciUraian(x) && y.harga === x.harga)
    if (i < 0) i = sisaB.findIndex((y) => kunciUraian(y) === kunciUraian(x))
    return i >= 0 ? sisaB.splice(i, 1)[0] : null
  }
  a.value.forEach((x) => hasil.push({ a: x, b: ambil(x) }))
  sisaB.forEach((y) => hasil.push({ a: null, b: y }))
  const kode = (x) => { const u0 = x.a || x.b; return `${String(u0.kode_rekening || '').split('.').slice(0, 5).join('.')}.${u0.kode_kegiatan}.` }
  return hasil.map((x) => ({ ...x, kode: kode(x) }))
    .filter((x) => !hanyaBerubah.value || !x.a || !x.b || x.a.jumlah !== x.b.jumlah || x.a.volume !== x.b.volume || x.a.harga !== x.b.harga || x.a.uraian !== x.b.uraian)
    .sort((p, q) => p.kode.localeCompare(q.kode, 'id', { numeric: true }))
})
// Ringkasan per SNP
const snp = computed(() => {
  const per = (arr) => { const m = {}; arr.forEach((x) => { const s = String(x.kode_kegiatan || '').split('.')[0]; m[s] = (m[s] || 0) + (x.jumlah || 0) }); return m }
  const pa = per(a.value), pb = per(b.value)
  return [...new Set([...Object.keys(pa), ...Object.keys(pb)])].sort().filter((k) => pa[k] || pb[k]).map((k) => ({ kode: k, nama: NAMA_KODE_ARKAS[k] || `SNP ${k}`, sebelum: pa[k] || 0, sesudah: pb[k] || 0 }))
})
const tot = computed(() => ({ a: a.value.reduce((s, x) => s + x.jumlah, 0), b: b.value.reduce((s, x) => s + x.jumlah, 0) }))
const ttd = computed(() => ({ kepsek: pejabatPada(pejabat.value, 'kepala_sekolah', u.tanggal), bendahara: pejabatPada(pejabat.value, 'bendahara_bosp', u.tanggal), komite: pejabatPada(pejabat.value, 'ketua_komite', u.tanggal) }))
const namaVersi = (v) => `${v.nama || JENIS_VERSI[v.jenis]?.nama || 'Versi'}${v.draf ? ' (draf)' : v.berlaku ? ' (berlaku)' : ''}`

async function simpan() {
  try { await simpanSatu('sekolah', kunciSimpan.value, JSON.parse(JSON.stringify({ ...u })), `Menyimpan usulan ${u.jenis} RKAS`); notif.kabari('Isian surat usulan disimpan.') } catch (e) { notif.kabari(e.message, 'galat') }
}
async function excel() {
  try {
    await eksporExcel({
      judul: `Matriks ${u.jenis === 'perubahan' ? 'Perubahan' : 'Pergeseran'} RKAS BOSP TA ${u.tahun}`, namaBerkas: `Matriks ${u.jenis} RKAS ${u.tahun}`, baris: baris.value,
      kolom: [
        { judul: 'Kode Rekening', lebar: 24, nilai: (x) => x.kode }, { judul: 'Uraian (sebelum)', lebar: 38, nilai: (x) => x.a?.uraian || '' },
        { judul: 'Vol', lebar: 7, jenis: 'angka', nilai: (x) => x.a?.volume || 0 }, { judul: 'Satuan', lebar: 10, nilai: (x) => x.a?.satuan || '' },
        { judul: 'Harga Satuan', lebar: 13, jenis: 'uang', nilai: (x) => x.a?.harga || 0 }, { judul: 'Jumlah', lebar: 14, jenis: 'uang', nilai: (x) => x.a?.jumlah || 0 },
        { judul: 'Uraian (setelah)', lebar: 38, nilai: (x) => x.b?.uraian || '' }, { judul: 'Vol', lebar: 7, jenis: 'angka', nilai: (x) => x.b?.volume || 0 },
        { judul: 'Satuan', lebar: 10, nilai: (x) => x.b?.satuan || '' }, { judul: 'Harga Satuan', lebar: 13, jenis: 'uang', nilai: (x) => x.b?.harga || 0 },
        { judul: 'Jumlah', lebar: 14, jenis: 'uang', nilai: (x) => x.b?.jumlah || 0 }, { judul: 'Bertambah/Berkurang', lebar: 15, jenis: 'uang', nilai: (x) => (x.b?.jumlah || 0) - (x.a?.jumlah || 0) },
      ],
    })
  } catch (e) { notif.kabari(e.message, 'galat') }
}
</script>

<template>
  <div class="space-y-5">
    <section class="kartu space-y-3 p-4 sm:p-5">
      <h2 class="flex items-center gap-2 font-bold"><span class="grid h-8 w-8 place-items-center rounded-lg ikon-chip-kuning"><Ikon nama="ArrowRightLeft" :ukuran="17" /></span> Usulan pergeseran / perubahan RKAS</h2>
      <p class="text-sm text-slate-500">Pilih versi RKAS sebelum dan sesudah. Buat draf pergeseran/perubahan dulu di <RouterLink to="/rkas/pergeseran" class="font-semibold text-biru">RKAS → Pergeseran &amp; Perubahan</RouterLink>.</p>
      <div class="grid gap-3 sm:grid-cols-3">
        <div><label class="label" for="us-a">Sebelum</label><select id="us-a" v-model="idSebelum" class="masukan"><option value="">— pilih versi —</option><option v-for="v in rkas.daftarVersi" :key="v.id" :value="v.id">{{ namaVersi(v) }}</option></select></div>
        <div><label class="label" for="us-b">Sesudah</label><select id="us-b" v-model="idSesudah" class="masukan"><option value="">— pilih versi —</option><option v-for="v in rkas.daftarVersi" :key="v.id" :value="v.id">{{ namaVersi(v) }}</option></select></div>
        <div><span class="label">Jenis usulan</span>
          <div class="grid grid-cols-2 gap-1.5"><button v-for="j in ['pergeseran', 'perubahan']" :key="j" type="button" :class="['rounded-xl border px-2 py-2.5 text-sm font-semibold capitalize', u.jenis === j ? 'border-biru bg-biru/5 text-biru dark:bg-blue-950/30 dark:text-blue-300' : 'border-slate-300 dark:border-slate-600']" @click="gantiJenis(j)">{{ j }}</button></div></div>
      </div>
      <div v-if="memuat" class="text-sm text-slate-500"><Ikon nama="RefreshCw" class="inline animate-spin" :ukuran="15" /> Membandingkan…</div>
      <div v-else-if="idSebelum && idSesudah" class="grid gap-2 sm:grid-cols-3">
        <div class="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/50"><p class="text-xs text-slate-500">Total sebelum</p><p class="angka font-bold">{{ rupiah(tot.a) }}</p></div>
        <div class="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/50"><p class="text-xs text-slate-500">Total sesudah</p><p class="angka font-bold">{{ rupiah(tot.b) }}</p></div>
        <div :class="['rounded-xl p-3', tot.b === tot.a ? 'bg-emerald-50 dark:bg-emerald-950/30' : 'bg-amber-50 dark:bg-amber-950/30']"><p class="text-xs text-slate-500">Selisih · {{ baris.length }} baris berubah</p><p class="angka font-bold">{{ rupiah(tot.b - tot.a) }}</p></div>
      </div>
    </section>

    <section v-if="snp.length" class="kartu overflow-hidden">
      <table class="w-full text-sm">
        <thead class="bg-slate-50 text-xs uppercase text-slate-500 dark:bg-slate-800/60"><tr><th class="px-3 py-2 text-left">Standar</th><th class="px-3 py-2 text-right">Sebelum</th><th class="px-3 py-2 text-right">Sesudah</th><th class="px-3 py-2 text-right">Selisih</th></tr></thead>
        <tbody class="divide-y divide-slate-100 dark:divide-slate-800">
          <tr v-for="x in snp" :key="x.kode"><td class="px-3 py-2">{{ x.nama }}</td><td class="angka px-3 py-2 text-right">{{ rupiah(x.sebelum) }}</td><td class="angka px-3 py-2 text-right">{{ rupiah(x.sesudah) }}</td>
            <td :class="['angka px-3 py-2 text-right font-semibold', x.sesudah > x.sebelum ? 'text-emerald-600' : x.sesudah < x.sebelum ? 'text-rose-600' : 'text-slate-400']">{{ x.sesudah === x.sebelum ? '—' : (x.sesudah > x.sebelum ? '+' : '') + rupiah(x.sesudah - x.sebelum) }}</td></tr>
        </tbody>
      </table>
    </section>

    <section class="kartu space-y-3 p-4 sm:p-5">
      <h3 class="flex items-center gap-2 font-bold"><Ikon nama="FilePen" :ukuran="17" class="text-biru" /> Isian surat permohonan &amp; telaah</h3>
      <div class="grid gap-3 sm:grid-cols-3">
        <div><label class="label" for="us-no">Nomor surat</label><input id="us-no" v-model="u.nomor" class="masukan kode" /></div>
        <div><label class="label" for="us-tg">Tanggal</label><input id="us-tg" v-model="u.tanggal" type="date" class="masukan" /></div>
        <div><label class="label" for="us-sf">Sifat</label><input id="us-sf" v-model="u.sifat" class="masukan" /></div>
        <div class="sm:col-span-2"><label class="label" for="us-ph">Perihal</label><input id="us-ph" v-model="u.perihal" class="masukan" /></div>
        <div><label class="label" for="us-sp">Sapaan pejabat</label><select id="us-sp" v-model="u.sapaan" class="masukan"><option>Bapak/Ibu</option><option>Bapak</option><option>Ibu</option></select></div>
        <div class="sm:col-span-3"><label class="label" for="us-tj">Kepada Yth.</label><input id="us-tj" v-model="u.tujuan" class="masukan" /></div>
      </div>
      <div v-for="[k, l] in [['pembuka', 'Paragraf pembuka'], ['alasan_singkat', 'Alasan singkat (surat)'], ['latar', 'A. Latar belakang'], ['maksud', 'B. Maksud'], ['tujuan_telaah', 'B. Tujuan'], ['dampak', 'E. Dampak'], ['penutup', 'F. Penutup']]" :key="k">
        <label class="label" :for="`us-${k}`">{{ l }}</label><textarea :id="`us-${k}`" v-model="u[k]" rows="2" class="masukan text-sm" />
      </div>
      <div>
        <p class="label">D. Alasan (butir)</p>
        <div v-for="(x, i) in u.alasan" :key="i" class="mb-1.5 flex gap-2"><span class="w-5 pt-2 text-right text-xs text-slate-500">{{ i + 1 }}.</span><textarea v-model="u.alasan[i]" rows="2" class="masukan flex-1 text-sm" /><button class="tombol px-2 text-rose-600" aria-label="Hapus alasan" @click="u.alasan.splice(i, 1)"><Ikon nama="X" :ukuran="15" /></button></div>
        <button class="tombol-garis px-3 py-1.5 text-xs" @click="u.alasan.push('')"><Ikon nama="Plus" :ukuran="14" /> Alasan</button>
      </div>
      <label class="flex items-center gap-2 text-sm"><input v-model="hanyaBerubah" type="checkbox" class="h-4 w-4 accent-biru" /> Matriks hanya memuat uraian yang berubah</label>
    </section>

    <div class="bilah-melayang sticky bottom-20 z-10 flex flex-wrap items-center justify-end gap-2 p-3 lg:bottom-4">
      <button class="tombol-garis bg-white dark:bg-slate-900" :disabled="!snp.length" @click="cetak = 'surat'"><Ikon nama="ScanEye" :ukuran="17" class="text-biru" /> Preview surat &amp; telaah</button>
      <button class="tombol-garis bg-white dark:bg-slate-900" :disabled="!baris.length" @click="cetak = 'matriks'"><Ikon nama="ScanEye" :ukuran="17" class="text-[#22A08D]" /> Preview matriks</button>
      <button v-if="auth.isAdmin" class="tombol-simpan" @click="simpan"><Ikon nama="Save" :ukuran="17" /> Simpan</button>
    </div>

    <CetakSurat v-if="cetak === 'surat'" :judul="`Surat Permohonan ${u.jenis} RKAS TA ${u.tahun}`" @tutup="cetak = ''">
      <template #default="{ profil }"><DokUsulanPerubahan :profil="profil" :u="u" :snp="snp" :kepsek="ttd.kepsek" /></template>
    </CetakSurat>
    <CetakSurat v-if="cetak === 'matriks'" :judul="`Matriks ${u.jenis} RKAS BOSP TA ${u.tahun}`" orientasi="landscape" excel @excel="excel" @tutup="cetak = ''">
      <template #default="{ profil }"><DokMatriksPerubahan :profil="profil" :baris="baris" :u="u" :ttd="ttd" /></template>
    </CetakSurat>
  </div>
</template>
