<script setup>
// Pusat Cetak: satu pintu cetak RKAS, laporan ARKAS & SIMAKDA, laporan sekolah, dan grafik. Pilih dokumen → periode → pratinjau langsung tampil.
// Alamat: /cetak/<format>?dok=<kunci>&periode=<b1–b12|tahap1|tahap2|tahun|rentang> sehingga tombol cetak di halaman lain bisa langsung ke sini.
import { ref, reactive, computed, watch, onMounted, shallowRef } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useKas } from '@/stores/kas'
import { useBelanja } from '@/stores/belanja'
import { useRkas } from '@/stores/rkas'
import { useRekon } from '@/stores/rekon'
import { useAuth } from '@/stores/auth'
import { useTahun } from '@/stores/tahun'
import { useNotifikasi } from '@/stores/notifikasi'
import { modePratinjau } from '@/services/supabase'
import { muatCetak, muatProfilSekolah, CETAK_AWAL } from '@/services/cetak'
import { muatPejabat, pejabatPada } from '@/services/pejabat'
import { muatReferensi } from '@/services/referensi'
import { muatAntarTahun } from '@/services/antarTahun'
import { muatUraian } from '@/services/rkas'
import { PEJABAT_CONTOH } from '@/config/sekolahAwal'
import { TAB_CETAK, DOK_CETAK, PILIHAN_PERIODE, BISA_RENTANG, cocokPeriode, periodeCetak } from '@/config/pusatCetak'
import { SUSUNAN_REALISASI } from '@/config/laporan'
import { AKUN_SIMAKDA, KODE_PAJAK_SIMAKDA, paguAkun } from '@/utils/simakda'
import { sumberDanaArkas } from '@/utils/laporanArkas'
import { ringkasRekening, akhirBulanIso } from '@/utils/laporan'
import { KATEGORI } from '@/utils/arkas'
import { bandingBelanja } from '@/utils/bandingCetak'
import { rupiah, keIso, NAMA_BULAN } from '@/utils/format'
import { eksporExcel } from '@/utils/excel'
import { susunDokumen } from './susunCetak'
import Ikon from '@/components/Ikon.vue'
import TabHalaman from '@/components/TabHalaman.vue'
import PilihTahun from '@/components/PilihTahun.vue'
import PitaArsip from '@/components/PitaArsip.vue'
import PratinjauCetak from './PratinjauCetak.vue'
import FormSts from './FormSts.vue'

const route = useRoute()
const router = useRouter()
const kas = useKas()
const belanja = useBelanja()
const rkas = useRkas()
const rekon = useRekon()
const auth = useAuth()
const notif = useNotifikasi()

/* ---------- Data ---------- */
const profil = ref(null)
const daftarPejabat = shallowRef([])
const cetak = ref(structuredClone(CETAK_AWAL))
const kodePajak = ref({ ...KODE_PAJAK_SIMAKDA })
const memuat = computed(() => kas.memuat || rkas.memuat || belanja.memuat || !profil.value)
async function muat(tahun) {
  await kas.muat(tahun ? { tahun } : {})
  if (rkas.tahun !== kas.tahun) await rkas.gantiTahun(kas.tahun); else await rkas.muat()
  await rkas.pastikanBerlaku()
  if (bisaBanding.value) rekon.muat(kas.tahun).catch(() => {})
}
const segarkan = async () => { await Promise.all([kas.segarkan(), rkas.muat({ segar: true })]) }
onMounted(async () => {
  muat()
  cetak.value = await muatCetak().catch(() => structuredClone(CETAK_AWAL))
  daftarPejabat.value = modePratinjau ? PEJABAT_CONTOH : await muatPejabat().catch(() => [])
  profil.value = await muatProfilSekolah()
  try { // kode akun pajak SIMAKDA dari Referensi → Kode Pajak
    const r = await muatReferensi('pajak'), peta = { PPN: 'PPN', PPh21: 'PPh 21', PPh22: 'PPh 22', PPh23: 'PPh 23', 'PPh4(2)': 'PPh 4(2)' }
    r.butir.forEach((b) => { if (peta[b.kode] && b.kode_simakda) kodePajak.value[peta[b.kode]] = b.kode_simakda })
  } catch { /* pakai bawaan */ }
})

/* ---------- Pilihan (alamat halaman → terakhir dipakai → bawaan) ---------- */
const paket = ref(false) // cetak beberapa dokumen sekaligus
const SIMPAN = 'sibos.pusatCetak'
const terakhir = (() => { try { return JSON.parse(localStorage.getItem(SIMPAN)) || {} } catch { return {} } })()
const format = computed(() => (DOK_CETAK[route.params.format] ? route.params.format : 'arkas'))
const daftar = computed(() => DOK_CETAK[format.value])
const kunciDok = computed(() => (daftar.value.find((d) => d.kunci === route.query.dok) || daftar.value.find((d) => d.kunci === terakhir[format.value]) || daftar.value[0]).kunci)
const def = computed(() => daftar.value.find((d) => d.kunci === kunciDok.value))
const kini = new Date()
const bulanBawaan = () => `b${kas.tahun === kini.getFullYear() ? kini.getMonth() + 1 : 12}`
const periodeDipilih = computed(() => String(route.query.periode || terakhir.periode || bulanBawaan()))
const kunciPeriode = computed(() => { // laporan setahun/bulanan memakai periodenya sendiri tanpa mengubah pilihan pengguna
  const k = periodeDipilih.value
  if (paket.value) return k
  if (cocokPeriode(format.value, def.value, k)) return k
  return def.value.periode === 'bulan' ? bulanBawaan() : Array.isArray(def.value.periode) ? def.value.periode[0] : 'tahun'
})
const dari = ref(String(route.query.dari || `${kas.tahun}-01-01`)), sampai = ref(String(route.query.sampai || keIso(kini)))
watch(() => kas.tahun, (t) => { if (!dari.value.startsWith(String(t))) { dari.value = `${t}-01-01`; sampai.value = t === kini.getFullYear() ? keIso(kini) : `${t}-12-31` } })
const per = computed(() => periodeCetak(kunciPeriode.value, kas.tahun, { dari: dari.value, sampai: sampai.value }))
const pilihanPeriode = computed(() => PILIHAN_PERIODE.map((g) => ({ ...g, isi: g.isi.filter((p) => (paket.value ? p.kunci !== 'rentang' || BISA_RENTANG.includes(format.value) : cocokPeriode(format.value, def.value, p.kunci))) })).filter((g) => g.isi.length))
/** Pindah format: dokumen sejenis (mis. Buku Kas Umum) & periodenya ikut terbawa */
function gantiFormat(f) { router.replace({ path: `/cetak/${f}`, query: { ...(DOK_CETAK[f].some((d) => d.kunci === kunciDok.value) && { dok: kunciDok.value }), periode: periodeDipilih.value } }) }
function pilih(ubah) { router.replace({ path: `/cetak/${format.value}`, query: { dok: kunciDok.value, periode: periodeDipilih.value, ...ubah } }) }
watch([format, kunciDok, kunciPeriode], ([f, d, p]) => {
  if (paket.value) return
  terakhir[f] = d
  if (!def.value.periode) terakhir.periode = p
  try { localStorage.setItem(SIMPAN, JSON.stringify(terakhir)) } catch { /* penyimpanan ditutup */ }
})

/* ---------- Pilihan tambahan per dokumen ---------- */
const opsi = reactive({ kategori: KATEGORI[route.query.kategori] ? route.query.kategori : 'semua', rekening: '', akun: AKUN_SIMAKDA[0].kode, nomor: '', susunan: 'snp', isi: 'realisasi', mitra: String(route.query.mitra || ''), hanyaLunas: route.query.lunas === '1',
  sts: { nomor: '', tanggal: keIso(), bank: 'Rekening Kas Umum Daerah Kota Makassar', rekening: '', penyetor: '', keterangan: '', baris: [{ kode: '', uraian: '', nilai: 0 }] } })
if (SUSUNAN_REALISASI.some((s) => s.kunci === route.query.susunan)) opsi.susunan = route.query.susunan
if (route.query.isi === 'anggaran') opsi.isi = 'anggaran'
const rekening = computed(() => (def.value.opsi === 'rekening' ? ringkasRekening({ uraian: rkas.uraian, belanja: belanja.daftar, nama: rkas.nama }).filter((r) => r.kode !== '-') : []))
const mitra = computed(() => [...new Set(belanja.daftar.filter((b) => b.cara === 'siplah').map((b) => b.mitra_siplah || 'Tanpa mitra'))].sort())
const pagu = computed(() => paguAkun(rkas.uraian))
const akun = computed(() => AKUN_SIMAKDA.filter((a) => pagu.value[a.kode]))
// RKAS: versi yang dicetak (bawaan: versi berlaku) tanpa mengubah versi yang dipakai belanja & laporan
const idVersi = ref(String(route.query.versi || ''))
const versiCetak = computed(() => rkas.daftarVersi.find((v) => v.id === idVersi.value) || rkas.versiBerlaku)
const rkasCetak = shallowRef(null)
watch(() => [format.value === 'rkas' && !memuat.value && versiCetak.value, rkas.uraian], async ([v]) => {
  if (!v) return
  try { const uraian = v.id === rkas.idVersi ? rkas.uraian : await muatUraian(v.id); if (v === versiCetak.value) rkasCetak.value = { versi: v, uraian } } catch (e) { notif.kabari(e.message, 'galat') }
}, { immediate: true })
const tglTtd = ref('')
const tanggal = computed(() => tglTtd.value || (format.value === 'rkas' && versiCetak.value?.tanggal_dokumen_iso) || per.value.sampai)
watch([() => per.value.sampai, format, versiCetak], () => { tglTtd.value = '' })

/* ---------- Dokumen ---------- */
const konteks = computed(() => ({
  data: { belanja: belanja.daftar, kewajiban: kas.kewajiban, setoran: kas.setoran, baris: kas.baris, kas: kas.kas, bku: kas.bku, uraian: rkas.uraian || [], namaKegiatan: (k) => rkas.nama.kegiatan(k) },
  profil: profil.value, pejabat: (j, t) => pejabatPada(daftarPejabat.value, j, t), tanggal: tanggal.value, sumberDana: sumberDanaArkas(rkas.daftarVersi), nama: rkas.nama, versi: rkas.versiBerlaku, tahun: kas.tahun, kodePajak: kodePajak.value,
  bulanKini: kas.tahun === kini.getFullYear() ? kini.getMonth() : 11, antarTahun: antarTahun.value, rkas: rkasCetak.value,
  tutup: (m) => { const id = `${kas.tahun}-${String(m + 1).padStart(2, '0')}`; return { isian: kas.tutupBulan(id), koran: kas.koran.find((k) => k.id === id) || null } },
}))
// Grafik antar tahun memuat data tahun lain, hanya saat dibuka
const antarTahun = shallowRef(null)
watch(() => format.value === 'grafik' && !paket.value && kunciDok.value === 'tahun' && !memuat.value, async (perlu) => {
  if (!perlu || antarTahun.value) return
  try { const ta = useTahun(); await ta.muat(); antarTahun.value = (await muatAntarTahun(ta, belanja)).map((d) => d.ringkas) } catch (e) { notif.kabari(e.message, 'galat') }
}, { immediate: true })
const isiPaket = ref(new Set())
const bolehPaket = computed(() => daftar.value.filter((d) => (d.paket || format.value === 'rkas') && !(format.value !== 'rkas' && d.periode === 'bulan' && !per.value.bulanan)))
watch([paket, format], () => { isiPaket.value = new Set(daftar.value.filter((d) => d.paket).map((d) => d.kunci)) })
function alih(k) { const s = new Set(isiPaket.value); if (s.has(k)) s.delete(k); else s.add(k); isiPaket.value = s }
const dokumen = computed(() => {
  if (memuat.value) return []
  const susun = (k, o = opsi, p = per.value) => susunDokumen(format.value, k, konteks.value, p, o)
  if (!paket.value) return [susun(kunciDok.value)].filter(Boolean)
  const berkas = bolehPaket.value.filter((d) => isiPaket.value.has(d.kunci))
  // RKAS: dokumen setahun tetap setahun; rincian per bulan & uraian per bulan dibuat untuk setiap bulan/tahap di periode terpilih
  if (format.value === 'rkas') return berkas.flatMap((d) => {
    const kunci = d.periode === 'bulan' ? Array.from({ length: per.value.bulanSampai - per.value.bulanDari + 1 }, (_, i) => `b${per.value.bulanDari + i + 1}`) : d.kunci === 'kolom' ? ['tahap1', 'tahap2'] : [cocokPeriode('rkas', d, per.value.kunci) ? per.value.kunci : 'tahun']
    return kunci.map((k) => { const x = susun(d.kunci, opsi, periodeCetak(k, kas.tahun)); return x && { ...x, id: `${x.id}-${k}` } })
  }).filter(Boolean)
  // Buku Subrincian Objek SIMAKDA: satu buku per akun yang ada transaksinya
  return berkas.flatMap((d) => (d.opsi === 'akun'
    ? akun.value.map((a) => ({ ...susun(d.kunci, { ...opsi, akun: a.kode }), id: `${d.kunci}-${a.kode}` })).filter((x, i, arr) => !x.kosong || arr.every((y) => y.kosong) && i === 0)
    : [susun(d.kunci, { ...opsi, rekening: '' })])).filter(Boolean)
})
const satu = computed(() => (paket.value ? null : dokumen.value[0] || null))
const namaPaket = computed(() => format.value === 'rkas' ? `Paket RKAS ${kas.tahun} ${versiCetak.value?.nama || ''} ${per.value.berkas}` : `Paket Laporan ${{ arkas: 'ARKAS', simakda: 'SIMAKDA', sekolah: 'Sekolah', grafik: 'Grafik' }[format.value]} ${per.value.berkas}`)

/* ---------- Tindakan ---------- */
const pratinjau = ref(null)
const sibuk = ref('')
async function jalankan(nama, fn, gagal) {
  if (sibuk.value) return
  sibuk.value = nama
  try { await fn() } catch (e) { notif.kabari(`${gagal}: ${e.message}`, 'galat') } finally { sibuk.value = '' }
}
const cetakSekarang = () => jalankan('cetak', () => pratinjau.value.cetak(), 'Gagal mencetak')
const unduhPdf = () => jalankan('pdf', () => pratinjau.value.unduh(), 'PDF gagal dibuat')
const simpanDrive = () => jalankan('drive', async () => {
  const p = per.value, jalur = [String(kas.tahun), ...(p.bulanan && format.value !== 'rkas' ? [`${String(p.bulanDari + 1).padStart(2, '0')} ${NAMA_BULAN[p.bulanDari]}`] : []), format.value === 'rkas' ? 'RKAS' : 'Laporan']
  const h = await pratinjau.value.keDrive(jalur)
  notif.kabari(`Tersimpan di Drive: ${jalur.join(' / ')} / ${h.nama}`)
}, 'Gagal menyimpan ke Drive')
const unduhGambar = () => jalankan('gambar', () => pratinjau.value.gambar(), 'Gambar gagal dibuat')
const unduhExcel = () => jalankan('excel', () => eksporExcel(satu.value.excel), 'Excel gagal dibuat')

/* ---------- Sudah sama dengan ARKAS/SIMAKDA? ---------- */
const bisaBanding = computed(() => ['bendahara', 'bendahara_pembantu', 'kepala_sekolah', 'tim_bos'].some((p) => auth.peran.includes(p)))
const NAMA_FORMAT = { arkas: 'ARKAS', simakda: 'SIMAKDA' }
const banding = computed(() => (bisaBanding.value && NAMA_FORMAT[format.value] && kunciDok.value !== 'sts' && rekon.tahun === kas.tahun && !rekon.memuat && !memuat.value ? bandingBelanja(rekon.dok, belanja.daftar, format.value, per.value) : null))
const bulanTeks = (d) => (d.length > 3 ? `${NAMA_BULAN[d[0]]}–${NAMA_BULAN[d.at(-1)]}` : d.map((m) => NAMA_BULAN[m]).join(', '))
const akhirTahun = computed(() => akhirBulanIso(kas.tahun, 11))
</script>

<template>
  <div class="space-y-5">
    <div class="kepala-halaman nada-jingga flex flex-wrap items-center gap-3 p-4 sm:p-5" data-tur="cetak-kepala">
      <span class="grid h-12 w-12 shrink-0 place-items-center rounded-2xl sorot-chip"><Ikon nama="Printer" :ukuran="24" /></span>
      <div class="min-w-0 flex-1">
        <p class="text-xs font-semibold uppercase tracking-wider sorot-teks">Pusat Cetak</p>
        <h1 class="truncate text-lg font-extrabold sm:text-xl">Tahun Anggaran {{ kas.tahun }}</h1>
      </div>
      <div class="flex w-full items-center gap-2 sm:w-auto">
        <PilihTahun id="tahun-cetak" :model-value="kas.tahun" @update:model-value="muat($event)" />
        <button class="tombol-garis" :disabled="memuat" aria-label="Muat ulang" @click="segarkan"><Ikon nama="RefreshCw" :ukuran="17" :class="['text-biru', memuat && 'animate-spin']" /></button>
      </div>
    </div>

    <TabHalaman :daftar="TAB_CETAK" :aktif="format" label="Format laporan" data-tur="cetak-format" @pilih="gantiFormat" />
    <PitaArsip :tahun="kas.tahun" />

    <section class="kartu space-y-3 p-4" data-tur="cetak-pilihan">
      <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,0.9fr)]">
        <div>
          <label class="label" for="pc-dok">Dokumen</label>
          <div v-if="paket" class="masukan flex items-center gap-2 font-semibold"><Ikon nama="Files" :ukuran="17" class="text-orange-600" /> Satu paket ({{ dokumen.length }} dokumen)</div>
          <select v-else id="pc-dok" :value="kunciDok" class="masukan font-semibold" @change="pilih({ dok: $event.target.value })"><option v-for="d in daftar" :key="d.kunci" :value="d.kunci">{{ d.judul }}</option></select>
        </div>
        <div>
          <label class="label" for="pc-periode">Periode</label>
          <select id="pc-periode" :value="kunciPeriode" class="masukan font-semibold" @change="pilih({ periode: $event.target.value })">
            <optgroup v-for="g in pilihanPeriode" :key="g.grup" :label="g.grup"><option v-for="p in g.isi" :key="p.kunci" :value="p.kunci">{{ p.judul }}{{ p.kunci === 'rentang' ? '' : ` ${kas.tahun}` }}</option></optgroup>
          </select>
        </div>
        <div v-if="kunciDok !== 'sts' || paket"><label class="label" for="pc-ttd">Tanggal tanda tangan</label><input id="pc-ttd" :value="tanggal" type="date" class="masukan" @input="tglTtd = $event.target.value" /></div>
        <div v-if="format === 'rkas'"><label class="label" for="pc-versi">Versi RKAS</label>
          <select id="pc-versi" :value="versiCetak?.id" class="masukan" @change="idVersi = $event.target.value"><option v-for="v in rkas.daftarVersi" :key="v.id" :value="v.id">{{ v.nama }}{{ v.berlaku ? ' (berlaku)' : v.draf ? ' (draf)' : '' }}</option></select></div>
        <div v-if="format === 'rkas' && (paket || def.kategori)"><label class="label" for="pc-kategori">Kategori belanja</label>
          <select id="pc-kategori" v-model="opsi.kategori" class="masukan"><option value="semua">Semua kategori</option><option v-for="(v, k) in KATEGORI" :key="k" :value="k">{{ v.nama }}</option></select></div>
        <template v-if="kunciPeriode === 'rentang'">
          <div><label class="label" for="pc-dari">Tanggal mulai</label><input id="pc-dari" v-model="dari" type="date" class="masukan" :min="`${kas.tahun}-01-01`" :max="akhirTahun" /></div>
          <div><label class="label" for="pc-sampai">Tanggal akhir</label><input id="pc-sampai" v-model="sampai" type="date" class="masukan" :min="`${kas.tahun}-01-01`" :max="akhirTahun" /></div>
        </template>
        <template v-if="!paket">
          <div v-if="def.opsi === 'rekening'"><label class="label" for="pc-rek">Kode rekening</label>
            <select id="pc-rek" v-model="opsi.rekening" class="masukan"><option value="">Semua rekening belanja</option><option v-for="r in rekening" :key="r.kode" :value="r.kode">{{ r.kode }} · {{ r.nama }}</option></select></div>
          <div v-if="def.opsi === 'akun'"><label class="label" for="pc-akun">Rekening objek</label>
            <select id="pc-akun" v-model="opsi.akun" class="masukan"><option v-for="a in akun" :key="a.kode" :value="a.kode">{{ a.kode }} · {{ a.nama.replace(' BOSP-BOS Reguler', '') }}</option></select></div>
          <div v-if="def.opsi === 'susunan'"><label class="label" for="pc-susunan">Susunan</label>
            <select id="pc-susunan" v-model="opsi.susunan" class="masukan"><option v-for="s in SUSUNAN_REALISASI" :key="s.kunci" :value="s.kunci">{{ s.judul }}</option></select></div>
          <template v-if="def.opsi === 'siplah'">
            <div><label class="label" for="pc-mitra">Mitra SIPLah</label><select id="pc-mitra" v-model="opsi.mitra" class="masukan"><option value="">Semua mitra</option><option v-for="m in mitra" :key="m">{{ m }}</option></select></div>
            <label class="flex items-end gap-2 pb-2.5 text-sm font-semibold"><input v-model="opsi.hanyaLunas" type="checkbox" class="h-5 w-5 accent-biru" /> Hanya yang lunas</label>
          </template>
          <div v-if="def.opsi === 'isi'"><label class="label" for="pc-isi">Isi matriks</label>
            <select id="pc-isi" v-model="opsi.isi" class="masukan"><option value="realisasi">Realisasi</option><option value="anggaran">Anggaran RKAS</option></select></div>
        </template>
        <div v-if="paket ? isiPaket.has('sptjm') : def.opsi === 'nomor'"><label class="label" for="pc-nomor">Nomor SPTJM</label><input id="pc-nomor" v-model="opsi.nomor" class="masukan" placeholder="421/600/UPT.SPF.SMPN.19/VI/2026" /></div>
      </div>

      <FormSts v-if="!paket && def.opsi === 'sts'" :sts="opsi.sts" :per="per" />

      <div v-if="paket" class="flex flex-wrap gap-2" data-tur="cetak-isi-paket">
        <label v-for="d in bolehPaket" :key="d.kunci" :class="['flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-sm font-semibold', isiPaket.has(d.kunci) ? 'border-orange-300 bg-orange-50 text-orange-900 dark:border-orange-400/40 dark:bg-orange-400/15 dark:text-orange-100' : 'border-slate-200 text-slate-500 dark:border-slate-700']">
          <input type="checkbox" class="h-4 w-4 accent-orange-600" :checked="isiPaket.has(d.kunci)" @change="alih(d.kunci)" /><Ikon :nama="d.ikon" :ukuran="15" /> {{ d.judul }}
        </label>
      </div>

      <div class="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3 dark:border-slate-800" data-tur="cetak-tombol">
        <button type="button" class="tombol-utama" :disabled="!dokumen.length || !!sibuk" @click="cetakSekarang"><Ikon :nama="sibuk === 'cetak' ? 'RefreshCw' : 'Printer'" :ukuran="17" :class="sibuk === 'cetak' && 'animate-spin'" /> Cetak</button>
        <button type="button" class="tombol-garis" :disabled="!dokumen.length || !!sibuk" @click="unduhPdf"><Ikon :nama="sibuk === 'pdf' ? 'RefreshCw' : 'FileDown'" :ukuran="17" :class="['text-rose-600', sibuk === 'pdf' && 'animate-spin']" /> PDF</button>
        <button v-if="satu?.excel" type="button" class="tombol-garis" :disabled="!!sibuk" @click="unduhExcel"><Ikon nama="FileSpreadsheet" :ukuran="17" class="text-emerald-600" /> Excel</button>
        <button v-if="format === 'grafik'" type="button" class="tombol-garis" :disabled="!dokumen.length || !!sibuk" title="Gambar PNG untuk presentasi atau WhatsApp" @click="unduhGambar"><Ikon :nama="sibuk === 'gambar' ? 'RefreshCw' : 'ImageDown'" :ukuran="17" :class="['text-violet-600', sibuk === 'gambar' && 'animate-spin']" /> Gambar</button>
        <button v-if="auth.bisa('belanja')" type="button" class="tombol-garis" :disabled="!dokumen.length || !!sibuk" @click="simpanDrive"><Ikon :nama="sibuk === 'drive' ? 'RefreshCw' : 'CloudUpload'" :ukuran="17" :class="['text-sky-600', sibuk === 'drive' && 'animate-spin']" /> Drive</button>
        <button type="button" :class="['ml-auto', paket ? 'tombol bg-orange-600 text-white hover:bg-orange-700' : 'tombol-garis']" :aria-pressed="paket" data-tur="cetak-paket" @click="paket = !paket"><Ikon nama="Files" :ukuran="17" :class="!paket && 'text-orange-600'" /> Satu paket</button>
      </div>
    </section>

    <!-- Sudah sama dengan ARKAS/SIMAKDA? -->
    <div v-if="banding" :class="['flex flex-wrap items-center gap-2 rounded-2xl border p-3 text-sm', banding.status === 'sama' ? 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-100' : banding.status === 'beda' ? 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-100' : 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800/50 dark:text-slate-300']" data-tur="cetak-banding">
      <Ikon :nama="banding.status === 'sama' ? 'BadgeCheck' : banding.status === 'beda' ? 'TriangleAlert' : 'Info'" :ukuran="17" class="shrink-0" />
      <span class="min-w-0 flex-1">
        <template v-if="banding.status === 'sama'">Belanja {{ rupiah(banding.sibos) }}, sama dengan {{ NAMA_FORMAT[format] }}.</template>
        <template v-else-if="banding.status === 'beda'"><b>Belum sama dengan {{ NAMA_FORMAT[format] }}.</b> Belanja di SIBOS {{ rupiah(banding.sibos) }}, di {{ NAMA_FORMAT[format] }} {{ rupiah(banding.luar) }}{{ banding.bulan.length ? ` (${bulanTeks(banding.bulan)})` : '' }}.</template>
        <template v-else>{{ NAMA_FORMAT[format] }} {{ bulanTeks(banding.kosong) }} belum diunggah, jadi belum bisa dibandingkan.</template>
      </span>
      <RouterLink v-if="banding.status !== 'sama'" :to="banding.status === 'beda' ? '/rekonsiliasi/pencocokan' : '/rekonsiliasi/dokumen'" class="tombol-garis px-3 py-1.5 text-xs"><Ikon :nama="banding.status === 'beda' ? 'GitCompareArrows' : 'FileUp'" :ukuran="15" class="text-biru" /> {{ banding.status === 'beda' ? 'Periksa' : 'Unggah' }}</RouterLink>
    </div>

    <div v-if="kas.galat || rkas.galat" class="kartu flex items-center gap-3 p-5 text-sm text-rose-600"><Ikon nama="CircleAlert" /> {{ kas.galat || rkas.galat }}</div>
    <div v-else-if="memuat || (!paket && !dokumen.length)" class="kartu p-10 text-center text-sm text-slate-500"><Ikon nama="RefreshCw" class="inline animate-spin" /> Menyiapkan laporan…</div>
    <div v-else-if="!dokumen.length" class="kartu p-10 text-center text-sm text-slate-500">Pilih dokumen yang ingin dicetak.</div>
    <PratinjauCetak v-else ref="pratinjau" :dokumen="dokumen" :cetak="cetak" :nama-paket="namaPaket" data-tur="cetak-pratinjau" />
  </div>
</template>
