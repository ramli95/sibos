<script setup>
// Administrasi → Usulan Bendahara: penunjukan/pengusulan Bendahara Dana BOS ke Dinas Pendidikan (format dinas):
// 1) Surat Permohonan kepada Kepala Dinas (Permendagri 3/2023 Pasal 9), 2) Surat Pernyataan calon bendahara (F4 tegak, kop sekolah)
// dan 3) lembar Usulan Bendahara (F4 mendatar) + Excel format dinas.
// Data diambil dari Data Pegawai & Pejabat, tersimpan per tahun anggaran di sekolah/usulan_bendahara_<ta>.
// Bila calon bendahara berbeda dengan bendahara yang menjabat, tampil pengingat menuju Serah Terima Bendahara
// (Berita Acara di sana dapat mengisi Pihak Kedua dari usulan ini).
import { ref, reactive, computed, onMounted, watch } from 'vue'
import { RouterLink } from 'vue-router'
import { useAuth } from '@/stores/auth'
import { useNotifikasi } from '@/stores/notifikasi'
import { PEJABAT_CONTOH } from '@/config/sekolahAwal'
import { butirPernyataanAwal, PENUTUP_PERNYATAAN, pangkatGol, jenjangDari, jabatanLengkap, hpLokal, samaOrang, unitKerjaDari, permohonanAwal } from '@/config/usulanBendahara'
import { modePratinjau } from '@/services/supabase'
import { muatPegawai } from '@/services/master'
import { muatPejabat, pejabatPada } from '@/services/pejabat'
import { muatProfilSekolah } from '@/services/cetak'
import { muatSatu, simpanSatu } from '@/services/catatan'
import { muatPolaNomor, tambahSuratManual } from '@/services/belanja'
import { namaGelar } from '@/utils/suratDinas'
import { keIso, tanggalPanjang } from '@/utils/format'
import { formatNip } from '@/utils/validasi'
import Ikon from '@/components/Ikon.vue'
import CetakSurat from '@/components/cetak/CetakSurat.vue'
import DokPernyataanBendahara from '@/components/cetak/DokPernyataanBendahara.vue'
import DokUsulanBendahara from '@/components/cetak/DokUsulanBendahara.vue'
import DokPermohonanBendahara from '@/components/cetak/DokPermohonanBendahara.vue'

const props = defineProps({ tahun: { type: Number, required: true } })
const auth = useAuth()
const notif = useNotifikasi()
const pegawai = ref([])
const pejabat = ref([])
const profil = ref({})
const memuat = ref(true)
const cetak = ref('') // 'permohonan' | 'pernyataan' | 'usulan'
const sekarang = new Date()
// Usulan biasanya dibuat akhir tahun untuk tahun anggaran berikutnya
const ta = ref(props.tahun + (props.tahun === sekarang.getFullYear() && sekarang.getMonth() >= 9 ? 1 : 0))
const pilihanTa = computed(() => [...new Set([props.tahun - 1, props.tahun, props.tahun + 1, ta.value])].sort())

const orangKosong = () => ({ nama: '', nip: '', pangkat: '', jabatan: '', jenjang: '', hp: '' })
const u = reactive({ ta: ta.value, tanggal: keIso(), kota: 'Makassar', nomor: '', unit_kerja: '', bendahara: orangKosong(), kepsek: orangKosong(), butir: [], penutup: PENUTUP_PERNYATAAN, meterai: true, permohonan: {} })

const golDari = (teks) => { const m = String(teks || '').match(/\b(IV|III|II|I)\s*[./]\s*([a-e])\b/i); return m ? `${m[1].toUpperCase()}/${m[2].toLowerCase()}` : '' }
const cariPegawai = (nip, nama) => pegawai.value.find((x) => (nip && x.nip === nip) || (!nip && nama && x.nama === nama))
function dariPegawai(p) {
  const jenjang = jenjangDari(p.jabatan, p.golongan)
  return { nama: namaGelar(p), nip: p.nip || '', pangkat: pangkatGol(p), jenjang, jabatan: jabatanLengkap(p.jabatan, jenjang), hp: hpLokal(p.no_wa) }
}
function dariPejabat(pj, kepala) {
  if (!pj) return orangKosong()
  const p = cariPegawai(pj.nip, pj.nama)
  if (p) return { ...dariPegawai(p), ...(kepala ? { jabatan: 'Kepala Sekolah' } : {}) }
  return { ...orangKosong(), nama: namaGelar(pj), nip: pj.nip || '', pangkat: pj.pangkat || '', jenjang: jenjangDari('', golDari(pj.pangkat)), jabatan: kepala ? 'Kepala Sekolah' : '' }
}
function susunAwal() {
  Object.assign(u, {
    unit_kerja: unitKerjaDari(profil.value),
    bendahara: dariPejabat(pejabatPada(pejabat.value, 'bendahara_bosp', u.tanggal)),
    kepsek: dariPejabat(pejabatPada(pejabat.value, 'kepala_sekolah', u.tanggal), true),
    butir: butirPernyataanAwal(unitKerjaDari(profil.value)), penutup: PENUTUP_PERNYATAAN, meterai: true,
  })
  isiPermohonan()
}
const isiPermohonan = () => { u.permohonan = permohonanAwal({ ta: ta.value, unit: u.unit_kerja || unitKerjaDari(profil.value), guru: /guru/i.test(u.bendahara.jabatan || '') }) }
const kunci = () => `usulan_bendahara_${ta.value}`
async function muatUsulan() {
  const simpan = await muatSatu('sekolah', kunci()).catch(() => null)
  Object.assign(u, { ta: ta.value, tanggal: keIso(), kota: 'Makassar', nomor: '' })
  if (simpan) {
    const { id: _id, ...isi } = simpan
    Object.assign(u, isi, { ta: ta.value, bendahara: { ...orangKosong(), ...isi.bendahara }, kepsek: { ...orangKosong(), ...isi.kepsek } })
    if (!u.butir?.length) u.butir = butirPernyataanAwal(u.unit_kerja || unitKerjaDari(profil.value))
    if (!u.unit_kerja) u.unit_kerja = unitKerjaDari(profil.value)
    if (!u.permohonan?.pembuka) isiPermohonan()
  } else susunAwal()
}
onMounted(async () => {
  memuat.value = true
  try {
    const [pg, pj, pr] = await Promise.all([
      modePratinjau ? import('@/services/contohBelanja').then((m) => m.PEGAWAI) : muatPegawai({ denganRahasia: false }).catch(() => []),
      modePratinjau ? PEJABAT_CONTOH : muatPejabat().catch(() => []),
      muatProfilSekolah().catch(() => ({})),
    ])
    pegawai.value = pg.filter((p) => p.aktif !== false); pejabat.value = pj; profil.value = pr || {}
    await muatUsulan()
  } finally { memuat.value = false }
})
watch(ta, async () => { memuat.value = true; try { await muatUsulan() } finally { memuat.value = false } })

function pilihPegawai(obj, id, kepala = false) {
  const p = pegawai.value.find((x) => x.id === id)
  if (p) Object.assign(obj, dariPegawai(p), kepala ? { jabatan: 'Kepala Sekolah' } : {})
}
function isiUlangButir() {
  u.butir = butirPernyataanAwal(u.unit_kerja || unitKerjaDari(profil.value))
  u.penutup = PENUTUP_PERNYATAAN
}

// Nomor surat pernyataan dari Buku Agenda (penomoran surat sekolah)
const ambilNomor = ref(false)
async function nomorAgenda(jenis = 'pernyataan') {
  ambilNomor.value = true
  try {
    const pola = await muatPolaNomor()
    const perihal = jenis === 'permohonan' ? `Usulan Bendahara Dana BOS TA ${ta.value}` : `Surat Pernyataan Bendahara Dana BOS TA ${ta.value}`
    const n = await tambahSuratManual({ jenis: 'lainnya', tanggal: u.tanggal, perihal, tujuan: u.permohonan?.tujuan || 'Dinas Pendidikan Kota Makassar', nomor: '' }, pola)
    if (jenis === 'permohonan') u.permohonan.nomor = n; else u.nomor = n
    notif.kabari(`Nomor surat: ${n} (tercatat di Buku Agenda). Jangan lupa Simpan.`)
  } catch (e) { notif.kabari(e.message, 'galat') } finally { ambilNomor.value = false }
}

// Pengingat serah terima bila calon bendahara berbeda dengan yang menjabat
const bendSaatIni = computed(() => pejabatPada(pejabat.value, 'bendahara_bosp', u.tanggal))
const berganti = computed(() => !!u.bendahara.nama && !!bendSaatIni.value && !samaOrang({ nama: namaGelar(bendSaatIni.value), nip: bendSaatIni.value.nip }, u.bendahara))
const bisaSerah = computed(() => auth.isAdmin || auth.punyaPeran('bendahara', 'kepala_sekolah'))

const kurang = computed(() => {
  const k = []
  if (!u.bendahara.nama) k.push('nama bendahara')
  if (!u.bendahara.hp) k.push('No HP bendahara')
  if (!u.kepsek.nama) k.push('nama kepala sekolah')
  if (!u.kepsek.hp) k.push('No HP kepala sekolah')
  if (!u.permohonan?.nomor) k.push('nomor surat permohonan')
  if (!u.nomor) k.push('nomor surat pernyataan')
  return k
})

const menyimpan = ref(false)
async function simpan() {
  menyimpan.value = true
  try {
    await simpanSatu('sekolah', kunci(), JSON.parse(JSON.stringify({ ...u, ta: ta.value })), `Menyimpan usulan Bendahara Dana BOS TA ${ta.value} (${u.bendahara.nama || '-'})`)
    notif.kabari('Usulan bendahara disimpan.')
  } catch (e) { notif.kabari(e.message, 'galat') } finally { menyimpan.value = false }
}
const mengunduh = ref(false)
async function unduhExcel() {
  mengunduh.value = true
  try { const { unduhExcelUsulanBendahara } = await import('@/utils/excelUsulanBendahara'); await unduhExcelUsulanBendahara({ ...u, ta: ta.value }, profil.value) }
  catch (e) { notif.kabari(e.message, 'galat') } finally { mengunduh.value = false }
}

const KARTU = [
  { kunci: 'bendahara', judul: 'Calon Bendahara Dana BOS', ikon: 'PiggyBank', warna: 'ikon-chip-tosca', kepala: false },
  { kunci: 'kepsek', judul: 'Kuasa Pengguna Anggaran (Kepala Sekolah)', ikon: 'Stamp', warna: 'ikon-chip-kuning', kepala: true },
]
</script>

<template>
  <div class="space-y-5">
    <div v-if="memuat" class="kartu p-8 text-center text-sm text-slate-500"><Ikon nama="RefreshCw" class="inline animate-spin" /> Memuat…</div>
    <template v-else>
      <section class="kartu space-y-3 p-4 sm:p-5" data-tur="usulan-bendahara">
        <h2 class="judul-bagian"><span class="grid h-8 w-8 place-items-center rounded-lg ikon-chip-tosca"><Ikon nama="UserCheck" :ukuran="17" /></span> Usulan Bendahara Dana BOS</h2>
        <p class="text-xs text-slate-500">Format Dinas Pendidikan: <b>Surat Pernyataan</b> calon bendahara (bermeterai) dan lembar <b>Usulan Bendahara</b> (juga bisa diunduh sebagai Excel format dinas). Tanda tangan dibubuhkan langsung setelah dicetak.</p>
        <div class="grid gap-3 sm:grid-cols-4">
          <div><label class="label" for="ub-ta">Tahun anggaran</label>
            <select id="ub-ta" v-model.number="ta" class="masukan"><option v-for="t in pilihanTa" :key="t" :value="t">TA {{ t }}</option></select></div>
          <div><label class="label" for="ub-tg">Tanggal surat</label><input id="ub-tg" v-model="u.tanggal" type="date" class="masukan" /></div>
          <div class="sm:col-span-2"><label class="label" for="ub-uk">Unit kerja</label><input id="ub-uk" v-model="u.unit_kerja" class="masukan" /></div>
          <div class="sm:col-span-3"><label class="label" for="ub-no">Nomor surat pernyataan</label>
            <div class="flex gap-2"><input id="ub-no" v-model="u.nomor" class="masukan kode flex-1" placeholder="400.3.5.06/…/UPTD.SPF.SMPN.19/XII/2026" />
              <button v-if="auth.bisa('surat') && !u.nomor" class="tombol-garis shrink-0 px-3" :disabled="ambilNomor" @click="nomorAgenda"><Ikon nama="Hash" :ukuran="16" class="text-[#22A08D]" /> Ambil dari agenda</button></div></div>
          <div><label class="label" for="ub-kt">Kota</label><input id="ub-kt" v-model="u.kota" class="masukan" /></div>
        </div>
      </section>

      <!-- Pengingat serah terima -->
      <div v-if="berganti" class="kartu flex flex-wrap items-start gap-3 border-l-4 border-amber-400 p-4">
        <span class="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-amber-100 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300"><Ikon nama="Repeat" :ukuran="18" /></span>
        <div class="min-w-[14rem] flex-1 text-sm">
          <p class="font-semibold">Bendahara diusulkan berganti</p>
          <p class="text-xs text-slate-500">Saat ini <b>{{ namaGelar(bendSaatIni) }}</b> → diusulkan <b>{{ u.bendahara.nama }}</b>. Setelah SK penunjukan terbit: lakukan <b>Serah Terima Bendahara</b> (Pihak Kedua bisa diisi dari usulan ini), lalu catat bendahara baru di Pengaturan → Pejabat.</p>
        </div>
        <RouterLink v-if="bisaSerah" to="/serah-terima/berita-acara" class="tombol-garis px-3 py-1.5 text-sm"><Ikon nama="FileSignature" :ukuran="15" class="text-biru" /> Serah Terima</RouterLink>
      </div>

      <div class="grid gap-5 lg:grid-cols-2">
        <section v-for="k in KARTU" :key="k.kunci" class="kartu space-y-3 p-4 sm:p-5">
          <div class="flex flex-wrap items-center gap-2">
            <h3 class="judul-bagian flex-1"><span class="grid h-8 w-8 place-items-center rounded-lg" :class="k.warna"><Ikon :nama="k.ikon" :ukuran="17" /></span> {{ k.judul }}</h3>
            <select class="masukan w-auto max-w-[14rem] py-1.5 text-sm" :aria-label="`Ambil ${k.judul} dari Data Pegawai`" @change="pilihPegawai(u[k.kunci], $event.target.value, k.kepala); $event.target.value = ''">
              <option value="">Ambil dari Data Pegawai…</option><option v-for="p in pegawai" :key="p.id" :value="p.id">{{ namaGelar(p) }}{{ p.jabatan ? ' — ' + p.jabatan : '' }}</option></select>
          </div>
          <div class="grid gap-2 sm:grid-cols-2">
            <div class="sm:col-span-2"><label class="label" :for="`${k.kunci}-nm`">Nama &amp; gelar</label><input :id="`${k.kunci}-nm`" v-model="u[k.kunci].nama" class="masukan" /></div>
            <div><label class="label" :for="`${k.kunci}-nip`">NIP</label><input :id="`${k.kunci}-nip`" v-model="u[k.kunci].nip" class="masukan kode" inputmode="numeric" maxlength="21" /></div>
            <div><label class="label" :for="`${k.kunci}-pg`">Pangkat/ Gol</label><input :id="`${k.kunci}-pg`" v-model="u[k.kunci].pangkat" class="masukan" placeholder="Penata Muda Tingkat I/III.b" /></div>
            <div><label class="label" :for="`${k.kunci}-jj`">Jabatan (kolom usulan)</label><input :id="`${k.kunci}-jj`" v-model="u[k.kunci].jenjang" class="masukan" placeholder="Ahli Pertama" /></div>
            <div><label class="label" :for="`${k.kunci}-hp`">No HP (WA)</label><input :id="`${k.kunci}-hp`" v-model="u[k.kunci].hp" class="masukan kode" inputmode="tel" placeholder="0852 4057 2160" /></div>
            <div v-if="!k.kepala" class="sm:col-span-2"><label class="label" :for="`${k.kunci}-jb`">Jabatan lengkap (surat pernyataan)</label><input :id="`${k.kunci}-jb`" v-model="u[k.kunci].jabatan" class="masukan" placeholder="Guru Ahli Pertama – Bimbingan dan Konseling (BK)" /></div>
          </div>
          <p v-if="u[k.kunci].nip" class="text-xs text-slate-500"><Ikon nama="IdCard" :ukuran="13" class="inline" /> NIP tercetak: <span class="kode">{{ formatNip(u[k.kunci].nip) }}</span></p>
        </section>
      </div>

      <section class="kartu space-y-3 p-4 sm:p-5">
        <h3 class="judul-bagian"><Ikon nama="Send" :ukuran="17" class="text-biru" /> Surat permohonan kepada Dinas</h3>
        <div class="grid gap-3 sm:grid-cols-3">
          <div class="sm:col-span-2"><label class="label" for="pm-no">Nomor surat permohonan</label>
            <div class="flex gap-2"><input id="pm-no" v-model="u.permohonan.nomor" class="masukan kode flex-1" placeholder="400.3.5.06/…/UPTD.SPF.SMPN.19/XII/2026" />
              <button v-if="auth.bisa('surat') && !u.permohonan.nomor" class="tombol-garis shrink-0 px-3" :disabled="ambilNomor" @click="nomorAgenda('permohonan')"><Ikon nama="Hash" :ukuran="16" class="text-[#22A08D]" /> Ambil dari agenda</button></div></div>
          <div><label class="label" for="pm-lp">Lampiran</label><input id="pm-lp" v-model="u.permohonan.lampiran" class="masukan" /></div>
          <div class="sm:col-span-2"><label class="label" for="pm-tj">Kepada Yth.</label><input id="pm-tj" v-model="u.permohonan.tujuan" class="masukan" /></div>
          <div><label class="label" for="pm-sf">Sifat</label><input id="pm-sf" v-model="u.permohonan.sifat" class="masukan" /></div>
        </div>
        <div><label class="label" for="pm-pb">Paragraf pembuka</label><textarea id="pm-pb" v-model="u.permohonan.pembuka" rows="4" class="masukan text-sm" /></div>
        <div><label class="label" for="pm-al">Keterangan (kosongkan bila tidak perlu)</label><textarea id="pm-al" v-model="u.permohonan.alasan" rows="3" class="masukan text-sm" placeholder="Mis. alasan bendahara diusulkan dari guru ASN (Permendagri 3/2023 Pasal 9 ayat (2))" /></div>
        <div class="grid gap-3 sm:grid-cols-2">
          <div><label class="label" for="pm-pt">Penutup</label><textarea id="pm-pt" v-model="u.permohonan.penutup" rows="3" class="masukan text-sm" /></div>
          <div><label class="label" for="pm-tb">Tembusan (satu per baris)</label><textarea id="pm-tb" v-model="u.permohonan.tembusan" rows="3" class="masukan text-sm" /></div>
        </div>
        <button class="tombol-garis px-3 py-1.5 text-sm" @click="isiPermohonan"><Ikon nama="Undo2" :ukuran="15" class="text-slate-500" /> Isian bawaan surat permohonan</button>
      </section>

      <section class="kartu space-y-3 p-4 sm:p-5">
        <h3 class="judul-bagian"><Ikon nama="ScrollText" :ukuran="17" class="text-[#8b5cf6]" /> Isi surat pernyataan</h3>
        <div v-for="(x, i) in u.butir" :key="i" class="flex gap-2"><span class="w-6 pt-2 text-right text-xs text-slate-500">{{ i + 1 }}.</span>
          <textarea v-model="u.butir[i]" rows="2" class="masukan flex-1 text-sm" :aria-label="`Butir pernyataan ${i + 1}`" />
          <button class="tombol px-2 text-rose-600" :aria-label="`Hapus butir ${i + 1}`" @click="u.butir.splice(i, 1)"><Ikon nama="X" :ukuran="15" /></button></div>
        <div><label class="label" for="ub-pt">Kalimat penutup</label><textarea id="ub-pt" v-model="u.penutup" rows="2" class="masukan text-sm" /></div>
        <div class="flex flex-wrap items-center gap-2">
          <button class="tombol-garis px-3 py-1.5 text-sm" @click="u.butir.push('')"><Ikon nama="Plus" :ukuran="15" class="text-biru" /> Butir</button>
          <button class="tombol-garis px-3 py-1.5 text-sm" @click="isiUlangButir"><Ikon nama="Undo2" :ukuran="15" class="text-slate-500" /> Isian bawaan</button>
          <button class="tombol-garis px-3 py-1.5 text-sm" @click="susunAwal"><Ikon nama="RefreshCw" :ukuran="15" class="text-[#22A08D]" /> Isi ulang dari Pejabat</button>
          <label class="ml-auto flex items-center gap-2 text-sm"><input v-model="u.meterai" type="checkbox" class="h-4 w-4" /> Tampilkan kotak meterai</label>
        </div>
      </section>

      <p v-if="kurang.length" class="flex gap-2 rounded-xl bg-amber-50 p-3 text-xs text-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
        <Ikon nama="TriangleAlert" :ukuran="15" class="shrink-0" /> Belum diisi: {{ kurang.join(', ') }}. Dokumen tetap bisa dicetak (bagian kosong tercetak titik-titik).</p>

      <div class="bilah-melayang sticky bottom-20 z-10 flex flex-wrap items-center justify-end gap-2 p-3 lg:bottom-4">
        <span class="mr-auto hidden text-xs text-slate-500 sm:inline">{{ tanggalPanjang(u.tanggal) }} · TA {{ ta }}</span>
        <button class="tombol-garis bg-white dark:bg-slate-900" @click="cetak = 'permohonan'"><Ikon nama="ScanEye" :ukuran="17" class="text-[#22A08D]" /> Surat Permohonan</button>
        <button class="tombol-garis bg-white dark:bg-slate-900" @click="cetak = 'pernyataan'"><Ikon nama="ScanEye" :ukuran="17" class="text-biru" /> Surat Pernyataan</button>
        <button class="tombol-garis bg-white dark:bg-slate-900" @click="cetak = 'usulan'"><Ikon nama="ScanEye" :ukuran="17" class="text-[#8b5cf6]" /> Lembar Usulan</button>
        <button class="tombol-garis bg-white dark:bg-slate-900" :disabled="mengunduh" @click="unduhExcel"><Ikon nama="FileSpreadsheet" :ukuran="17" class="text-emerald-600" /> Excel format dinas</button>
        <button v-if="auth.isAdmin" class="tombol-simpan" :disabled="menyimpan" @click="simpan"><Ikon nama="Save" :ukuran="17" /> Simpan</button>
      </div>
    </template>

    <CetakSurat v-if="cetak === 'permohonan'" :judul="`Surat Permohonan Usulan Bendahara Dana BOS TA ${ta}`" @tutup="cetak = ''">
      <template #default="{ profil: pr }"><DokPermohonanBendahara :profil="pr" :u="{ ...u, ta }" /></template>
    </CetakSurat>
    <CetakSurat v-if="cetak === 'pernyataan'" :judul="`Surat Pernyataan Bendahara Dana BOS TA ${ta}`" @tutup="cetak = ''">
      <template #default="{ profil: pr }"><DokPernyataanBendahara :profil="pr" :u="{ ...u, ta }" /></template>
    </CetakSurat>
    <CetakSurat v-if="cetak === 'usulan'" :judul="`Usulan Bendahara Dana BOS TA ${ta}`" orientasi="landscape" excel @excel="unduhExcel" @tutup="cetak = ''">
      <template #default="{ profil: pr }"><DokUsulanBendahara :profil="pr" :u="{ ...u, ta }" /></template>
    </CetakSurat>
  </div>
</template>
