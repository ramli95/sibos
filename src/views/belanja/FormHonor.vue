<script setup>
import InputTanggal from '@/components/InputTanggal.vue'
import { masihAktif, cocokPegawai } from '@/utils/pegawai'
// Formulir honor, narasumber, transpor & insentif: penerima dari data pegawai atau orang luar (tersimpan otomatis),
// besaran dari Standar Harga, PPh 21 dihitung, syarat honor Pasal 43 diperiksa untuk komponen pembayaran honor.
import InputAngka from '@/components/InputAngka.vue'
import { reactive, ref, shallowRef, computed, onMounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useRkas } from '@/stores/rkas'
import { useBelanja } from '@/stores/belanja'
import { useNotifikasi } from '@/stores/notifikasi'
import { muatBahan, namaGelar } from '@/services/bahanBelanja'
import { muatBelanja, simpanBelanja, simpanOrangLuar, rapikanBelanja } from '@/services/belanja'
import { NAMA_REKENING } from '@/services/rkas'
import { JENIS_HONOR, DOKUMEN, STATUS } from '@/config/belanja'
import { salin, rapikanPenerima, syaratHonor, uraianHonorBulanan, kunciUraian, petaPagu, periksaUrutanTanggal, kelompokRekening, galatPembiayaan, NAMA_SNP, NAMA_KOMPONEN } from '@/utils/belanja'
import { keHonor } from '@/utils/alihJenis'
import { konfirmasi } from '@/utils/konfirmasi'
import { angkaBnu, bnuSemua, bnuUsulan } from '@/utils/bnu'
import { ptkpDari } from '@/utils/pajak'
import { KATEGORI_PPH21, PTKP } from '@/config/pajak'
import { rupiah, keIso, dariIso, terbilang } from '@/utils/format'
import Ikon from '@/components/Ikon.vue'
import PanelAturDokumen from '@/components/belanja/PanelAturDokumen.vue'
import CeklisDokumen from '@/components/belanja/CeklisDokumen.vue'
import PanelMultiTransaksi from '@/components/belanja/PanelMultiTransaksi.vue'
import { KUNCI_PENDUKUNG, KELOMPOK_PENDUKUNG, KET_PENDUKUNG } from '@/utils/dokPendukung'
import { teksPolos } from '@/utils/teksKaya'
import Laci from '@/components/Laci.vue'
import PanelPerantara from '@/components/belanja/PanelPerantara.vue'
import PanelPembiayaan from '@/components/belanja/PanelPembiayaan.vue'

const route = useRoute()
const router = useRouter()
const rkas = useRkas()
const belanja = useBelanja()
const notif = useNotifikasi()
const idUbah = computed(() => route.params.id || null)
// Batal: tutup form tanpa menyimpan → kembali ke rincian transaksi (ubah) atau daftar (baru)
const batal = () => router.replace(idUbah.value ? `/belanja/lihat/${idUbah.value}` : '/belanja/honor')
const bahan = ref(null)
const sebelum = shallowRef(null)
const memuat = ref(true)
const menyimpan = ref(false)
const alih = shallowRef(null) // transaksi Belanja yang sedang dipindahkan ke sini

const f = reactive({
  jenis: 'honor', jenis_honor: 'narasumber', nama_pekerjaan: '', uraian_pembayaran: '', tempat: 'UPT SPF SMP Negeri 19 Makassar',
  tgl_kegiatan: keIso(), tgl_lunas: '', tgl_kwitansi: '', uraian_honor: null, id_harga: null, penerima: [], bnu: {},
  dokumen: { penerimaan_honor: true, daftar_hadir: true, foto: true }, lampiran: { baris_hadir: 30, foto_per_halaman: 4, peserta_pegawai: true },
  notulen: '', ba_rapat: {}, arsip: {}, jumlah_foto: 0, item: [],
  // Gelombang 3
  sumber_dana: '', tahap: '', cara_bayar: 'bank', cara_pajak: 'potong', biaya_admin: { ada: false, nilai: 2500 }, pembayaran: { bertahap: false, panjar: 0, tgl_panjar: '' }, penerima_kwitansi: 'terlampir',
})
function lengkapiBaru() {
  if (!Object.keys(f.dokumen || {}).length) f.dokumen = Object.fromEntries((JENIS_HONOR[f.jenis_honor]?.dokumen || []).map((k) => [k, true]))
  f.biaya_admin = { ada: false, nilai: 2500, ...(f.biaya_admin || {}) }
  f.pembayaran = { bertahap: false, panjar: 0, tgl_panjar: '', ...(f.pembayaran || {}) }
  f.lampiran = { baris_hadir: 30, foto_per_halaman: 4, peserta_pegawai: true, mode_terima: 'kolektif', ...(f.lampiran || {}) }
  f.cara_bayar ||= 'bank'; f.cara_pajak ||= 'potong'; f.penerima_kwitansi ||= 'terlampir'
}
lengkapiBaru()
/* Langkah formulir (Gelombang 3 no. 60) */
const LANGKAH = [
  { n: 1, judul: 'Jenis & kegiatan', ikon: 'Wallet' },
  { n: 2, judul: 'Uraian & penerima', ikon: 'Users' },
  { n: 3, judul: 'Tanggal & pembayaran', ikon: 'CalendarDays' },
  { n: 4, judul: 'Dokumen & pajak', ikon: 'FileStack' },
]
const langkah = ref(1)
function keLangkah(n) { langkah.value = n; window.scrollTo({ top: 0, behavior: 'smooth' }) }

onMounted(async () => {
  try {
    // RKAS berlaku terbaru dulu, lalu standar harganya, baru bahan formulir (agar item baru ikut tampil)
    const [b] = await Promise.all([rkas.pastikanBerlaku().then(() => rkas.sinkronHarga()).then(() => muatBahan({ rahasia: true })), belanja.muat()])
    bahan.value = b
    if (idUbah.value) {
      const x = await muatBelanja(idUbah.value)
      if (!x) { router.replace('/belanja/honor'); return }
      if (x.jenis !== 'honor' && (!route.query.alih || x.cara === 'siplah')) { router.replace(`/belanja/ubah/${x.id}`); return }
      sebelum.value = x
      Object.assign(f, salin(x))
      // Dipindahkan dari Belanja: baru tersimpan saat tombol Simpan ditekan
      if (x.jenis !== 'honor') { Object.assign(f, keHonor(x)); alih.value = x }
      f.tgl_kegiatan = f.tgl_kegiatan && alih.value ? f.tgl_kegiatan : x.tgl_kegiatan || '' // data lama tanpa tanggal kegiatan tidak diisi tanggal hari ini
      lengkapiBaru()
      // Data pindahan: penerima belum tertaut ke Data Pegawai → tautkan lewat NIP/kemiripan nama
      f.penerima.forEach((p) => { if (p.sumber !== 'luar' && !p.id) { const g = cocokPegawai(p, b.pegawai || []); if (g) p.id = g.id } })
    } else if (route.query.jenis && JENIS_HONOR[route.query.jenis]) gantiJenis(route.query.jenis)
  } catch (e) { notif.kabari(e.message, 'galat') } finally { memuat.value = false }
})

function gantiJenis(j) {
  f.jenis_honor = j
  f.dokumen = { ...Object.fromEntries(JENIS_HONOR[j].dokumen.map((k) => [k, true])) }
  f.penerima.forEach((p) => { p.tarif_pph21 = ''; p.pph21_manual = false; p.kategori_pph21 = '' })
}

/* ---------- Uraian RKAS & besaran ---------- */
const POLA = { honor: /honor|tenaga|insentif/i, narasumber: /narasumber|honorarium/i, transpor: /transport|transpor|perjalanan/i, insentif: /./, upah: /upah|tukang|harian/i, uang_saku: /saku|hadiah|lomba|rapat/i }
const cariUraian = ref('')
const saringKomponen = ref('')
// Identitas kegiatan sebuah uraian: kode 03.06.02 = SNP 03 · komponen 06 · kegiatan 02 — supaya uraian bernama sama
// (mis. "Transportasi-Dalam Daerah") tidak tertukar antara SPMB dan Pengembangan Profesi Guru
const dua = (x) => String(x || '').trim().padStart(2, '0')
const kodeKeg3 = (k) => String(k || '').split('.').slice(0, 3).join('.')
const ALIAS_KOMPONEN = { '01': 'spmb ppdb pmb murid baru', '06': 'guru kompetensi diklat pelatihan bimtek kkg mgmp pengembangan profesi', '04': 'ujian asesmen penilaian evaluasi', '03': 'pembelajaran ekstrakurikuler', '12': 'honor gaji' }
const infoKegiatan = (kode) => {
  const [a, b] = String(kode || '').split('.')
  const k3 = kodeKeg3(kode)
  return { kode: k3, nama: rkas.nama.kegiatan(k3) || rkas.nama.kegiatan(kode) || '', snp: NAMA_SNP[dua(a)] || '', komponen: NAMA_KOMPONEN[dua(b)] || '', kodeKomponen: dua(b) }
}
const WARNA_KOMPONEN = ['bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-200', 'bg-violet-100 text-violet-800 dark:bg-violet-950/60 dark:text-violet-200', 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-200', 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200', 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-200', 'bg-teal-100 text-teal-800 dark:bg-teal-950/60 dark:text-teal-200', 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-200', 'bg-orange-100 text-orange-800 dark:bg-orange-950/60 dark:text-orange-200', 'bg-lime-100 text-lime-800 dark:bg-lime-950/60 dark:text-lime-200', 'bg-fuchsia-100 text-fuchsia-800 dark:bg-fuchsia-950/60 dark:text-fuchsia-200', 'bg-cyan-100 text-cyan-800 dark:bg-cyan-950/60 dark:text-cyan-200', 'bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-200']
const warnaKomponen = (kk) => WARNA_KOMPONEN[(Number(kk) || 1) - 1] || WARNA_KOMPONEN[0]
const BLN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']
const bulanRencana = (u) => (Array.isArray(u.bulan) ? u.bulan.map((v, i) => (Number(v) ? BLN[i] : '')).filter(Boolean).join(', ') : '')
const pemakaian = computed(() => belanja.hitungPemakaian(idUbah.value))
const pagu = computed(() => petaPagu(rkas.uraian))
const paguUraian = (u) => pagu.value.get(kunciUraian(u))?.jumlah ?? (u.jumlah || 0)
const sisaUraian = (u) => paguUraian(u) - (pemakaian.value.get(kunciUraian(u))?.komitmen || 0)
const uraianCalon = computed(() => {
  const q = cariUraian.value.trim().toLowerCase()
  const pola = POLA[f.jenis_honor]
  return rkas.uraian.filter((u) => {
    if (!q) return pola.test(u.uraian) || u.kode_rekening.startsWith('5.1.02.02.01.00') || u.kode_rekening.startsWith('5.1.02.04')
    const k = infoKegiatan(u.kode_kegiatan)
    return [u.uraian, u.kode_kegiatan, u.kode_rekening, k.nama, k.komponen, k.snp, ALIAS_KOMPONEN[k.kodeKomponen] || '', rkas.nama.rekening(u.kode_rekening)].some((v) => String(v || '').toLowerCase().includes(q))
  })
})
const komponenAda = computed(() => {
  const m = new Map()
  uraianCalon.value.forEach((u) => { const k = infoKegiatan(u.kode_kegiatan); if (k.komponen) m.set(k.kodeKomponen, { kode: k.kodeKomponen, nama: k.komponen, n: (m.get(k.kodeKomponen)?.n || 0) + 1 }) })
  return [...m.values()].sort((a, b) => a.kode.localeCompare(b.kode))
})
watch(komponenAda, (d) => { if (saringKomponen.value && !d.some((x) => x.kode === saringKomponen.value)) saringKomponen.value = '' })
const daftarUraian = computed(() => uraianCalon.value.filter((u) => !saringKomponen.value || infoKegiatan(u.kode_kegiatan).kodeKomponen === saringKomponen.value))
// dikelompokkan per kegiatan (urut kode) dengan kepala: komponen BOSP, SNP, nama kegiatan
const kelompokUraian = computed(() => {
  const peta = new Map()
  daftarUraian.value.forEach((u) => { const k = infoKegiatan(u.kode_kegiatan); if (!peta.has(k.kode)) peta.set(k.kode, { ...k, isi: [] }); peta.get(k.kode).isi.push(u) })
  const saran = komponenSaran.value
  return [...peta.values()].sort((a, b) => Number(b.kodeKomponen === saran) - Number(a.kodeKomponen === saran) || a.kode.localeCompare(b.kode, undefined, { numeric: true }))
})
// nama uraian yang muncul di lebih dari satu kegiatan → beri peringatan agar tidak salah pilih
const namaKembar = computed(() => {
  const m = new Map()
  daftarUraian.value.forEach((u) => { const n = u.uraian.trim().toLowerCase(); m.set(n, new Set([...(m.get(n) || []), kodeKeg3(u.kode_kegiatan)])) })
  return new Set([...m].filter(([, v]) => v.size > 1).map(([n]) => n))
})
const kembar = (u) => namaKembar.value.has(u.uraian.trim().toLowerCase())
// Saran komponen dari nama kegiatan (mis. "Transport peserta pelatihan guru" → Pengembangan Profesi Guru), untuk mencegah salah kegiatan
const KATA_KOMPONEN = [
  ['01', /\b(spmb|ppdb|pmb)\b|murid baru|peserta didik baru|pendaftaran/i],
  ['02', /perpustakaan|literasi|pustaka/i],
  ['03', /ekstrakurikuler|ekskul|pramuka|osis|o2sn|fls[23]n|lomba siswa|pembelajaran/i],
  ['04', /ujian|asesmen|ulangan|\b(pts|pas|pat|anbk|tka)\b|penilaian|try ?out|evaluasi/i],
  ['06', /\bguru\b|pendidik|tenaga kependidikan|kompetensi|pelatihan|diklat|bimtek|workshop|\b(kkg|mgmp|ihl)\b|in ?house|seminar|lokakarya/i],
]
const komponenSaran = computed(() => {
  const t = `${f.nama_pekerjaan || ''} ${f.uraian_pembayaran || ''}`
  const kena = KATA_KOMPONEN.filter(([, re]) => re.test(t)).map(([k]) => k)
  return kena.length === 1 ? kena[0] : ''
})
// Pilihan uraian RKAS per penerima (honor/transpor sejenis), selain uraian utama
const uraianSejenis = computed(() => {
  const pola = POLA[f.jenis_honor]
  return rkas.uraian.filter((u) => pola.test(u.uraian) || u.kode_rekening.startsWith('5.1.02.02.01.00') || u.kode_rekening.startsWith('5.1.02.04'))
})
const kelompokOpsi = (d) => {
  const peta = new Map()
  d.forEach((u) => { const k = infoKegiatan(u.kode_kegiatan); if (!peta.has(k.kode)) peta.set(k.kode, { ...k, isi: [] }); peta.get(k.kode).isi.push(u) })
  return [...peta.values()].sort((a, b) => a.kode.localeCompare(b.kode, undefined, { numeric: true }))
}
const opsiUraianPenerima = (p) => {
  const utama = f.uraian_honor ? kunciUraian(f.uraian_honor) : ''
  const d = uraianSejenis.value.filter((u) => kunciUraian(u) !== utama)
  if (p.uraian?.kode_rekening && !d.some((u) => kunciUraian(u) === kunciUraian(p.uraian))) d.unshift({ ...p.uraian, uraian: p.uraian.uraian_rkas, harga: p.uraian.harga_rkas })
  return d
}
function pilihUraianPenerima(p, k) {
  const u = k && opsiUraianPenerima(p).find((x) => kunciUraian(x) === k)
  p.uraian = u ? { kode_kegiatan: u.kode_kegiatan, kode_rekening: u.kode_rekening, uraian_rkas: u.uraian, harga_rkas: u.harga, kategori: u.kategori, satuan: u.satuan } : null
  if (u && !p.besaran) p.besaran = u.harga
}
const uraianDipilih = computed(() => f.uraian_honor && rkas.uraian.find((u) => kunciUraian(u) === kunciUraian(f.uraian_honor)))
function pilihUraian(u) {
  f.uraian_honor = { kode_kegiatan: u.kode_kegiatan, kode_rekening: u.kode_rekening, uraian_rkas: u.uraian, harga_rkas: u.harga, kategori: u.kategori, satuan: u.satuan }
  cariUraian.value = ''
  f.penerima.forEach((p) => { if (!p.besaran) p.besaran = u.harga })
}
const hargaHonor = computed(() => (bahan.value?.harga || []).filter((h) => ['honor', 'transpor'].includes(h.jenis) && h.aktif !== false))
function pilihHarga(id) {
  f.id_harga = id || null
  const h = hargaHonor.value.find((x) => x.id === id)
  if (h) f.penerima.forEach((p) => { p.besaran = h.harga; p.satuan = h.satuan })
}
const besaranAwal = () => hargaHonor.value.find((h) => h.id === f.id_harga)?.harga || f.uraian_honor?.harga_rkas || 0
const satuanAwal = () => hargaHonor.value.find((h) => h.id === f.id_harga)?.satuan || f.uraian_honor?.satuan || (f.jenis_honor === 'narasumber' ? 'jam' : f.jenis_honor === 'transpor' ? 'hari' : 'bulan')

/* ---------- Penerima ---------- */
const pilihPegawai = ref(false)
const terpilih = ref([])
const cariPegawai = ref('')
const hasilPegawai = computed(() => {
  const q = cariPegawai.value.trim().toLowerCase()
  // No. 6: pegawai nonaktif (pensiun/pindah/meninggal) tidak muncul untuk kegiatan sejak tanggal nonaktifnya
  return (bahan.value?.pegawai || []).filter((p) => masihAktif(p, f.tgl_kegiatan || f.tgl_lunas || undefined) && (!q || [p.nama, p.jabatan, p.nip].some((v) => String(v || '').toLowerCase().includes(q))))
})
const sudahAda = (id) => f.penerima.some((p) => p.sumber === 'pegawai' && p.id === id)
function tambahPegawai() {
  terpilih.value.forEach((id) => {
    if (sudahAda(id)) return
    const p = bahan.value.pegawai.find((x) => x.id === id)
    f.penerima.push({ sumber: 'pegawai', id: p.id, nama: namaGelar(p), nip: p.nip || '', golongan: p.golongan || '', jabatan: p.jabatan || '', status_kepegawaian: p.status_kepegawaian || '', npwp: p.npwp || '', ptkp: ptkpDari(p), besaran: besaranAwal(), volume: 1, satuan: satuanAwal(), tarif_pph21: '' })
  })
  terpilih.value = []
  pilihPegawai.value = false
}
const luarBaru = ref(null)
function tambahLuar(o) {
  f.penerima.push({ sumber: 'luar', id: o?.id || null, nama: o?.nama || '', nip: o?.nip || '', golongan: o?.golongan || '', jabatan: o?.jabatan || '', instansi: o?.instansi || '', status_kepegawaian: o?.status_kepegawaian || '', npwp: o?.npwp || '', besaran: besaranAwal(), volume: 1, satuan: satuanAwal(), tarif_pph21: '' })
  luarBaru.value = null
}
const penerima = computed(() => f.penerima.map((p) => rapikanPenerima(p, f.jenis_honor)))
const jumlahBruto = computed(() => penerima.value.reduce((s, p) => s + p.bruto, 0))
const jumlahPph = computed(() => penerima.value.reduce((s, p) => s + p.pph21, 0))
const pegawaiAsli = (p) => p.sumber === 'pegawai' && bahan.value?.pegawai.find((x) => x.id === p.id)
const cekSyarat = computed(() => uraianHonorBulanan(f.uraian_honor || {}) ? f.penerima.map((p) => syaratHonor(pegawaiAsli(p) || p)) : [])

/* ---------- Validasi & simpan ---------- */
const sisa = computed(() => {
  const u = uraianDipilih.value
  if (!u) return null
  return sisaUraian(u)
})
// Tanggal lain pada transaksi ini, bisa dipakai langsung di kalender
const cepatTgl = (k) => [['tgl_kegiatan', 'Kegiatan'], ['tgl_lunas', 'Lunas'], ['tgl_kwitansi', 'Kwitansi']].filter(([x], i, a) => x !== k && f[x] && a.findIndex(([y]) => y !== k && f[y] === f[x]) === i).map(([x, label]) => ({ iso: f[x], label }))
// Tanggal kwitansi mengikuti tanggal lunas: dulu hanya terisi sekali sehingga bila tanggal lunas diubah ke tanggal
// yang lebih akhir, muncul galat "Tanggal kwitansi tidak boleh sebelum tanggal lunas bayar" dan transaksi tak bisa disimpan.
watch(() => f.tgl_lunas, (baru, lama) => {
  if (!baru) return
  if (!f.tgl_kwitansi || f.tgl_kwitansi < baru || f.tgl_kwitansi === lama) f.tgl_kwitansi = baru
})
// Penerima: kartu buka-tutup (penerima baru otomatis terbuka)
const bukaP = ref([])
const alihP = (i) => { bukaP.value = bukaP.value.includes(i) ? bukaP.value.filter((x) => x !== i) : [...bukaP.value, i] }
const hapusP = (i) => { f.penerima.splice(i, 1); bukaP.value = bukaP.value.filter((x) => x !== i).map((x) => (x > i ? x - 1 : x)) }
watch(() => f.penerima.length, (n, lama) => { if (lama != null && n === lama + 1) bukaP.value = [...bukaP.value, lama] })
const galat = computed(() => {
  const g = []
  if (!f.nama_pekerjaan.trim()) g.push('Nama kegiatan belum diisi.')
  if (!f.uraian_honor) g.push('Pilih uraian RKAS.')
  if (!penerima.value.length) g.push('Tambahkan minimal satu penerima.')
  if (penerima.value.some((p) => !p.nama)) g.push('Nama penerima belum diisi.')
  if (penerima.value.some((p) => !p.bruto)) g.push('Besaran & volume setiap penerima harus diisi.')
  if (f.tgl_lunas && f.tgl_kegiatan && f.tgl_lunas < f.tgl_kegiatan) g.push('Tanggal bayar tidak boleh sebelum tanggal kegiatan.')
  g.push(...galatPembiayaan(f, jumlahBruto.value))
  return [...g, ...periksaUrutanTanggal({ tgl_lunas: f.tgl_lunas, tgl_kwitansi: f.tgl_kwitansi })]
})
const peringatan = computed(() => {
  const w = []
  const kom = f.uraian_honor && infoKegiatan(f.uraian_honor.kode_kegiatan)
  if (kom && komponenSaran.value && kom.kodeKomponen !== komponenSaran.value) w.push({ nada: 'peringatan', teks: `Periksa kegiatan RKAS: nama kegiatan "${f.nama_pekerjaan}" tampaknya termasuk komponen ${NAMA_KOMPONEN[komponenSaran.value]}, tetapi uraian yang dipilih ada di komponen ${kom.komponen} (${kom.nama || kom.kode}).` })
  if (sisa.value != null && jumlahBruto.value > sisa.value) w.push({ nada: 'bahaya', teks: `Melebihi sisa pagu uraian (${rupiah(sisa.value)}). Perlu pergeseran di ARKAS.` })
  const gagal = cekSyarat.value.map((s, i) => [penerima.value[i]?.nama, s.filter((x) => !x.ok)]).filter(([, x]) => x.length)
  if (gagal.length) w.push({ nada: 'peringatan', teks: `Syarat honor Pasal 43 belum terpenuhi: ${gagal.map(([n, x]) => `${n} (${x.map((y) => y.syarat.toLowerCase()).join(', ')})`).join('; ')}.` })
  return w
})

async function simpan() {
  if (galat.value.length) { notif.kabari(galat.value[0], 'galat'); return }
  if (selisihAlih.value && !(await konfirmasi(`Jumlah penerima ${rupiah(jumlahBruto.value)}, sedangkan nilai transaksi semula ${rupiah(alih.value.total || 0)}. Buku kas akan memakai jumlah yang baru.`, { judul: 'Jumlahnya berbeda', ya: 'Tetap simpan', tidak: 'Periksa lagi', nada: 'peringatan' }))) return
  menyimpan.value = true
  try {
    if (bnuSatu.value) isiBnu(bnuSatu.value) // satu BNU untuk semua rekening
    const data = salin(f)
    // Kosong → sama dengan nama kegiatan/pembayaran (no. 52)
    if (!String(data.uraian_pembayaran || '').trim()) data.uraian_pembayaran = f.uraian_pembayaran = data.nama_pekerjaan
    await simpanOrangLuar(data.penerima, bahan.value.orangLuar)
    data.tahun = dariIso(f.tgl_kegiatan || f.tgl_lunas)?.getFullYear() || belanja.tahun
    const id = await simpanBelanja(idUbah.value, data, sebelum.value, bahan.value.pola)
    const baru = await muatBelanja(id)
    if (baru) belanja.ganti(baru)
    notif.kabari(`"${f.nama_pekerjaan}" tersimpan.`)
    router.replace(`/belanja/lihat/${id}`)
  } catch (e) { notif.kabari('Gagal menyimpan: ' + e.message, 'galat') } finally { menyimpan.value = false }
}
const pratinjau = computed(() => rapikanBelanja({ ...f }))
const selisihAlih = computed(() => (alih.value ? Math.round((alih.value.total || 0) - jumlahBruto.value) : 0))
const pajakSemula = computed(() => (alih.value?.pajak || []).filter((p) => p.nilai > 0).map((p) => `${p.jenis} ${rupiah(p.nilai)}`).join(', '))
const status = computed(() => pratinjau.value.status)
// BNU: cukup angka, satu BNU untuk seluruh transaksi; terisi otomatis dari BNU terakhir (tetap bisa diubah)
const kunciBnuSemua = computed(() => kelompokRekening(pratinjau.value.item || []).map((g) => g.kunci))
const kunciBnu = computed(() => kunciBnuSemua.value[0] || '')
const bnuSatu = computed(() => angkaBnu(kunciBnuSemua.value.map((k) => f.bnu?.[k]).find((v) => angkaBnu(v)) || Object.values(f.bnu || {}).find((v) => angkaBnu(v)) || ''))
const bnuOtomatis = ref(false)
const isiBnu = (v) => { f.bnu = bnuSemua(kunciBnuSemua.value, v) }
watch(() => langkah.value === 3 && kunciBnuSemua.value.join(), (v) => {
  if (!v) return
  if (bnuSatu.value) { if (kunciBnuSemua.value.some((k) => angkaBnu(f.bnu?.[k]) !== bnuSatu.value)) isiBnu(bnuSatu.value); return }
  const n = bnuUsulan(belanja.daftar, idUbah.value, f.tgl_lunas)
  if (n) { isiBnu(n); bnuOtomatis.value = true }
})
const NADA = { bahaya: 'bg-rose-50 text-rose-800 dark:bg-rose-950/40 dark:text-rose-200', peringatan: 'bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-200' }
// Dokumen dengan isian tambahan → popup saat dicentang / lewat ikon atur (sama dengan Belanja)
const ADA_ATUR = new Set([...KUNCI_PENDUKUNG, 'surat_kuasa', 'penerimaan_honor', 'tanda_terima_transpor', 'daftar_hadir', 'hadir_pekanan', 'foto', 'notulen', 'berita_acara_rapat', 'penerima_konsumsi', 'tanda_terima_orang', 'tanda_terima_barang'])
const aturDok = ref('')
function centangDok(k, v) { f.dokumen[k] = v; if (v && ADA_ATUR.has(k)) aturDok.value = k }
// Ceklis berkelompok sama dengan Belanja (dokumen honor + kelompok dokumen pendukung)
const grupCeklis = computed(() => [
  { judul: 'Dokumen honor & transpor', ikon: 'Wallet', butir: ['penerimaan_honor', 'tanda_terima_transpor', 'biodata'].map((k) => ({ kunci: k, ket: '' })) },
  ...KELOMPOK_PENDUKUNG.map((g) => ({ ...g, butir: g.kunci.map((k) => ({ kunci: k, ket: k === 'surat_kuasa' && !f.perantara?.ada ? 'Aktifkan "Dibayar melalui perantara" di bagian Pembayaran' : KET_PENDUKUNG[k] || '' })) })),
])
function ringkasDok(k) {
  const P = f.pendukung?.[k]
  if (f.dokumen[k] && P && k === 'hadir_honor') return `${P.jumlah_pekan || 1} pekan · ${((P.orang || []).filter((x) => x.nama).length || (f.penerima || []).filter((x) => x.nama).length)} nama`
  if (f.dokumen[k] && P?.lain?.length) return `${P.lain.length + 1} surat`
  if (KUNCI_PENDUKUNG.includes(k)) return f.dokumen[k] ? (f.pendukung?.[k] ? ((f.pendukung[k].nomor || f.pendukung[k].nomor_st) ? 'No. ' + (f.pendukung[k].nomor || f.pendukung[k].nomor_st) : 'Sudah diatur') : 'Klik ikon atur untuk mengisi') : ''
  if (!f.dokumen[k]) return ''
  const L = f.lampiran || {}
  const hariTeks = (L.hari_kegiatan || []).length > 1 ? ` · ${L.hari_kegiatan.length} hari` : ''
  if (k === 'daftar_hadir') return (L.hadir_mode === 'nama' ? `${(L.hadir_nama || []).length} nama dipilih` : L.hadir_mode === 'kosong' ? `${L.baris_hadir || 30} baris kosong` : 'Nama penerima honor') + hariTeks
  if (k === 'penerimaan_honor' || k === 'tanda_terima_transpor') return L.mode_terima === 'individu' ? 'Individu (satu lembar per orang)' : 'Kolektif (satu daftar)'
  if (k === 'hadir_pekanan') return `${L.jumlah_pekan || 1} pekan`
  if (k === 'foto') return `${L.foto_per_halaman || 4} foto per halaman`
  if (k === 'surat_kuasa') return !f.perantara?.ada ? 'Belum dibayar melalui perantara' : [f.surat_kuasa?.nomor && 'No. ' + f.surat_kuasa.nomor, 'kepada ' + (f.surat_kuasa?.penerima?.nama || f.perantara?.nama || '…')].filter(Boolean).join(' · ')
  if (k === 'notulen') return teksPolos(f.notulen) ? `${teksPolos(f.notulen).split(/\s+/).length} kata` : 'Isi notulen belum diisi'
  if (k === 'berita_acara_rapat') return [f.tempat, f.ba_rapat?.notulis && 'notulis ' + f.ba_rapat.notulis].filter(Boolean).join(' · ')
  return ''
}
const selesaiLangkah = computed(() => ({ 1: !!f.nama_pekerjaan.trim(), 2: !!f.uraian_honor && f.penerima.length > 0, 3: !!f.tgl_kegiatan, 4: true }))
</script>

<template>
  <div class="mx-auto max-w-5xl space-y-5">
    <div class="kepala-halaman nada-hijau flex items-center gap-3 p-3 sm:p-4">
      <button class="kembali grid h-10 w-10 shrink-0 place-items-center rounded-xl" aria-label="Kembali" @click="router.back()"><Ikon nama="ArrowLeft" :ukuran="20" /></button>
      <span class="hidden h-11 w-11 shrink-0 place-items-center rounded-xl sorot-chip sm:grid"><Ikon nama="Wallet" :ukuran="21" /></span>
      <div class="min-w-0 flex-1">
        <h1 class="truncate text-lg font-extrabold sm:text-xl">{{ idUbah ? 'Ubah honor & transpor' : 'Honor & transpor baru' }}</h1>
        <p class="text-xs text-slate-500">Penerima dari data pegawai atau orang luar sekolah.</p>
      </div>
      <span :class="['lencana', STATUS[status].lencana]"><Ikon :nama="STATUS[status].ikon" :ukuran="12" /> {{ STATUS[status].label }}</span>
    </div>

    <div v-if="memuat" class="kartu p-10 text-center text-sm text-slate-500"><Ikon nama="RefreshCw" class="inline animate-spin" /> Menyiapkan formulir…</div>
    <template v-else>
      <nav class="grid grid-cols-4 gap-1 rounded-2xl border border-slate-200/80 bg-slate-100/80 p-1 dark:border-slate-700/50 dark:bg-slate-800/50" aria-label="Langkah pengisian">
        <button v-for="l in LANGKAH" :key="l.n" type="button" :aria-current="langkah === l.n ? 'step' : undefined" @click="keLangkah(l.n)"
                :class="['flex flex-col items-center gap-1 rounded-xl px-1 py-2 text-center text-[11px] font-semibold leading-tight transition sm:flex-row sm:gap-2 sm:px-3 sm:text-left sm:text-sm', langkah === l.n ? 'bg-white text-slate-900 shadow-kartu ring-1 ring-emerald-200 dark:bg-slate-700 dark:text-white dark:ring-emerald-500/30' : 'text-slate-600 hover:bg-white/60 dark:text-slate-300 dark:hover:bg-slate-700/40']">
          <span :class="['grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-bold', langkah === l.n ? 'bg-emerald-600 text-white' : selesaiLangkah[l.n] ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300' : 'bg-white text-slate-500 ring-1 ring-slate-200 dark:bg-slate-800 dark:ring-slate-700']">
            <Ikon v-if="selesaiLangkah[l.n] && langkah !== l.n" nama="Check" :ukuran="14" /><template v-else>{{ l.n }}</template></span>
          <span>{{ l.judul }}</span>
        </button>
      </nav>

      <!-- Dipindahkan dari Belanja: nilai & rincian semula tetap terlihat sampai disimpan -->
      <section v-if="alih" class="space-y-2 rounded-2xl border border-violet-300 bg-violet-50 p-4 text-sm text-violet-950 dark:border-violet-800 dark:bg-violet-950/40 dark:text-violet-100" data-uji="alih">
        <p class="flex items-center gap-2 font-bold"><Ikon nama="ArrowLeftRight" :ukuran="17" /> Dipindahkan dari Belanja — belum tersimpan sampai Anda menekan Simpan</p>
        <p class="text-xs">Foto, arsip, BNU, dan tanggalnya ikut. Isi penerimanya di langkah 2.</p>
        <ul class="space-y-0.5 text-xs">
          <li v-for="(i, n) in alih.item || []" :key="n" class="flex justify-between gap-3"><span class="min-w-0">{{ i.nama }} · {{ i.volume }} {{ i.satuan }} × {{ rupiah(i.harga) }}</span><b class="angka shrink-0">{{ rupiah(i.jumlah) }}</b></li>
        </ul>
        <div class="flex flex-wrap gap-x-5 gap-y-1 border-t border-violet-200 pt-2 text-xs dark:border-violet-800">
          <span>Nilai semula <b class="angka">{{ rupiah(alih.total || 0) }}</b></span>
          <span>Penerima terisi <b class="angka">{{ rupiah(jumlahBruto) }}</b></span>
          <span v-if="selisihAlih" class="flex items-center gap-1 font-semibold text-rose-700 dark:text-rose-300"><Ikon nama="TriangleAlert" :ukuran="13" /> {{ selisihAlih > 0 ? 'Kurang' : 'Lebih' }} {{ rupiah(Math.abs(selisihAlih)) }}</span>
          <span v-else class="flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-300"><Ikon nama="CircleCheck" :ukuran="13" /> Sudah sama</span>
          <span v-if="pajakSemula || jumlahPph">Pajak semula {{ pajakSemula || 'tidak ada' }}, menjadi PPh 21 {{ rupiah(jumlahPph) }}</span>
        </div>
      </section>

      <section v-show="langkah === 1" class="kartu space-y-4 p-4 sm:p-5">
        <h2 class="judul-bagian"><span class="grid h-8 w-8 place-items-center rounded-lg ikon-chip"><Ikon nama="Wallet" :ukuran="17" /></span> Jenis &amp; kegiatan</h2>
        <div class="grid grid-cols-[repeat(2,minmax(0,1fr))] gap-2 lg:grid-cols-[repeat(3,minmax(0,1fr))]">
          <button v-for="(j, k) in JENIS_HONOR" :key="k" type="button" @click="gantiJenis(k)"
                  :class="['rounded-xl border p-3 text-left', f.jenis_honor === k ? 'border-biru bg-biru/5 dark:bg-blue-950/30' : 'border-slate-300 dark:border-slate-600']">
            <span class="flex items-center gap-2 font-bold"><Ikon :nama="j.ikon" :ukuran="17" class="text-biru" /> {{ j.label }}</span>
            <span class="mt-0.5 block break-words text-xs text-slate-500">{{ j.ket }}</span>
          </button>
        </div>
        <div><label class="label" for="nk">Nama kegiatan / pembayaran <span class="text-merah">*</span></label><input id="nk" v-model="f.nama_pekerjaan" class="masukan" placeholder="Contoh: Honor Narasumber Workshop Kurikulum" /></div>
        <div><label class="label" for="upb">Untuk pembayaran (kwitansi)</label><textarea id="upb" v-model="f.uraian_pembayaran" rows="2" class="masukan" :placeholder="f.nama_pekerjaan ? `${f.nama_pekerjaan} (terisi otomatis bila dikosongkan)` : 'Terisi otomatis sama dengan nama kegiatan bila dikosongkan'" /></div>
        <div><label class="label" for="tp">Tempat kegiatan</label><input id="tp" v-model="f.tempat" class="masukan" /></div>
        <div class="border-t border-slate-200 pt-4 dark:border-slate-700"><PanelPembiayaan :f="f" :total="jumlahBruto" bagian="dana" /></div>
      </section>

      <section v-show="langkah === 3" class="kartu space-y-4 p-4 sm:p-5">
        <h2 class="judul-bagian"><span class="grid h-8 w-8 place-items-center rounded-lg ikon-chip-kuning"><Ikon nama="CalendarDays" :ukuran="17" /></span> Tanggal, BNU &amp; pembayaran</h2>
        <div class="grid gap-3 sm:grid-cols-3">
          <div><label class="label" for="tk">Tanggal kegiatan</label><InputTanggal id="tk" v-model="f.tgl_kegiatan" :acuan="f.tgl_lunas || f.tgl_kwitansi" :cepat="cepatTgl('tgl_kegiatan')" /></div>
          <div><label class="label" for="tl">Tanggal dibayar (lunas)</label><InputTanggal id="tl" v-model="f.tgl_lunas" :acuan="f.tgl_kegiatan || f.tgl_kwitansi" :min="f.tgl_kegiatan" :cepat="cepatTgl('tgl_lunas')" /></div>
          <div><label class="label" for="tkw">Tanggal kwitansi</label><InputTanggal id="tkw" v-model="f.tgl_kwitansi" :acuan="f.tgl_lunas || f.tgl_kegiatan" :min="f.tgl_lunas" :cepat="cepatTgl('tgl_kwitansi')" /></div>
          <div v-if="kunciBnu"><label class="label" for="bnu">Nomor Buku Kas (BNU ARKAS)</label>
            <div class="flex items-stretch overflow-hidden rounded-xl border border-slate-300 focus-within:border-biru focus-within:ring-2 focus-within:ring-biru/20 dark:border-slate-600">
              <span class="grid place-items-center bg-slate-100 px-2.5 text-xs font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">BNU</span>
              <input id="bnu" :value="bnuSatu" inputmode="numeric" class="kode min-w-0 flex-1 bg-transparent px-3 py-2 outline-none" placeholder="mis. 188 atau 16-20" @input="isiBnu($event.target.value); $event.target.value = bnuSatu; bnuOtomatis = false" />
            </div>
            </div>
        </div>
        <PanelPembiayaan :f="f" :total="jumlahBruto" bagian="bayar" :ada-pajak="jumlahPph > 0" />
          <PanelPerantara :f="f" :pegawai="bahan?.pegawai || []" honor />
        <div v-if="f.penerima.length > 1" class="rounded-xl border border-slate-200 p-3 dark:border-slate-700">
          <p class="mb-2 text-sm font-semibold">Penerima di sampul &amp; kwitansi besar</p>
          <div class="grid gap-2 sm:grid-cols-2">
            <label :class="['cursor-pointer rounded-xl border p-2.5 text-sm', f.penerima_kwitansi !== 'mewakili' ? 'border-biru bg-biru/5 dark:bg-blue-950/30' : 'border-slate-300 dark:border-slate-600']"><input v-model="f.penerima_kwitansi" type="radio" value="terlampir" class="sr-only" /><b>Daftar terlampir</b><span class="block text-xs text-slate-500">Nama: "Daftar terlampir" ({{ f.penerima.length }} penerima)</span></label>
            <label :class="['cursor-pointer rounded-xl border p-2.5 text-sm', f.penerima_kwitansi === 'mewakili' ? 'border-biru bg-biru/5 dark:bg-blue-950/30' : 'border-slate-300 dark:border-slate-600']"><input v-model="f.penerima_kwitansi" type="radio" value="mewakili" class="sr-only" /><b>Satu orang mewakili</b><span class="block text-xs text-slate-500">{{ f.penerima[0]?.nama || 'Penerima pertama' }} menandatangani atas nama semua penerima</span></label>
          </div>
        </div>
      </section>

      <section v-show="langkah === 2" class="kartu space-y-3 p-4 sm:p-5">
        <h2 class="judul-bagian"><span class="grid h-8 w-8 place-items-center rounded-lg ikon-chip-kuning"><Ikon nama="ClipboardList" :ukuran="17" /></span> Uraian RKAS &amp; besaran</h2>
        <div v-if="f.uraian_honor" class="space-y-2 rounded-xl border border-biru/40 bg-biru/5 p-3 dark:bg-blue-950/30">
          <div class="flex items-start gap-3">
            <Ikon nama="BadgeCheck" :ukuran="18" class="mt-0.5 shrink-0 text-biru" />
            <div class="min-w-0 flex-1"><p class="font-semibold">{{ f.uraian_honor.uraian_rkas }}</p>
              <p class="kode text-[11px] text-slate-500">{{ f.uraian_honor.kode_kegiatan }} · {{ f.uraian_honor.kode_rekening }} · {{ rkas.nama.rekening(f.uraian_honor.kode_rekening) || NAMA_REKENING[f.uraian_honor.kode_rekening] }}</p>
              <p v-if="sisa != null" class="text-xs">Sisa pagu: <b :class="['angka', jumlahBruto > sisa ? 'text-rose-600' : 'text-emerald-600 dark:text-emerald-400']">{{ rupiah(sisa) }}</b></p></div>
            <button type="button" class="tombol-garis shrink-0 px-3 py-1.5" @click="f.uraian_honor = null"><Ikon nama="Repeat" :ukuran="15" /> Ganti</button>
          </div>
          <dl class="grid gap-1.5 text-xs sm:grid-cols-3">
            <div class="rounded-lg bg-white/70 p-2 dark:bg-slate-900/40"><dt class="flex items-center gap-1 text-[11px] text-slate-500"><Ikon nama="Layers" :ukuran="12" /> Komponen BOSP</dt>
              <dd :class="['mt-0.5 inline-block rounded-md px-1.5 py-0.5 font-semibold', warnaKomponen(infoKegiatan(f.uraian_honor.kode_kegiatan).kodeKomponen)]">{{ infoKegiatan(f.uraian_honor.kode_kegiatan).komponen || '—' }}</dd></div>
            <div class="rounded-lg bg-white/70 p-2 dark:bg-slate-900/40"><dt class="flex items-center gap-1 text-[11px] text-slate-500"><Ikon nama="FolderKanban" :ukuran="12" /> Kegiatan</dt>
              <dd class="mt-0.5 font-semibold">{{ infoKegiatan(f.uraian_honor.kode_kegiatan).nama || '—' }}</dd></div>
            <div class="rounded-lg bg-white/70 p-2 dark:bg-slate-900/40"><dt class="flex items-center gap-1 text-[11px] text-slate-500"><Ikon nama="Award" :ukuran="12" /> SNP</dt>
              <dd class="mt-0.5 font-semibold">{{ infoKegiatan(f.uraian_honor.kode_kegiatan).snp || '—' }}</dd></div>
          </dl>
          <p v-if="komponenSaran && infoKegiatan(f.uraian_honor.kode_kegiatan).kodeKomponen !== komponenSaran" class="flex items-start gap-1.5 rounded-lg bg-amber-100 px-2.5 py-1.5 text-xs font-semibold text-amber-800 dark:bg-amber-950/50 dark:text-amber-200">
            <Ikon nama="TriangleAlert" :ukuran="14" class="mt-0.5 shrink-0" /> Nama kegiatan menunjukkan komponen {{ NAMA_KOMPONEN[komponenSaran] }} — yakin uraian ini benar? Tekan Ganti bila keliru.</p>
        </div>
        <template v-else>
          <div class="relative"><Ikon nama="Search" :ukuran="17" class="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input v-model="cariUraian" class="masukan pl-9" placeholder="Cari uraian, kegiatan atau komponen (mis. transport, SPMB, kompetensi guru)…" /></div>
          <div v-if="komponenAda.length > 1" class="flex flex-wrap items-center gap-1.5">
            <span class="flex items-center gap-1 text-[11px] font-semibold text-slate-500"><Ikon nama="Layers" :ukuran="13" /> Komponen:</span>
            <button type="button" :class="['rounded-lg px-2.5 py-1 text-xs font-semibold', !saringKomponen ? 'bg-slate-700 text-white dark:bg-slate-200 dark:text-slate-900' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300']" @click="saringKomponen = ''">Semua</button>
            <button v-for="k in komponenAda" :key="k.kode" type="button" :class="['rounded-lg px-2.5 py-1 text-xs font-semibold transition', saringKomponen === k.kode ? 'ring-2 ring-offset-1 ring-slate-500 dark:ring-offset-slate-900 ' + warnaKomponen(k.kode) : warnaKomponen(k.kode) + ' opacity-80 hover:opacity-100']" @click="saringKomponen = saringKomponen === k.kode ? '' : k.kode"><Ikon v-if="k.kode === komponenSaran" nama="Sparkles" :ukuran="11" class="inline" /> {{ k.nama }} <span class="opacity-70">({{ k.n }})</span></button>
            <span v-if="komponenSaran && komponenAda.some((k) => k.kode === komponenSaran)" class="text-[11px] text-slate-500"><Ikon nama="Sparkles" :ukuran="11" class="inline text-amber-500" /> = sesuai nama kegiatan</span>
          </div>
          <p v-if="namaKembar.size" class="flex items-start gap-1.5 rounded-lg bg-amber-50 px-2.5 py-1.5 text-xs text-amber-800 dark:bg-amber-950/40 dark:text-amber-200"><Ikon nama="TriangleAlert" :ukuran="14" class="mt-0.5 shrink-0" /> Ada uraian bernama sama di beberapa kegiatan (ditandai <b class="mx-0.5">Nama sama</b>). Pilih sesuai <b class="mx-0.5">komponen & kegiatan</b> transaksi ini — menentukan kwitansi, sampul & laporan.</p>
          <div class="gulir-halus max-h-[26rem] space-y-2 overflow-y-auto overscroll-contain pr-1">
            <div v-for="g in kelompokUraian" :key="g.kode" class="space-y-1.5">
              <div :class="['sticky top-0 z-[1] rounded-lg px-2.5 py-1.5 text-xs shadow-sm', warnaKomponen(g.kodeKomponen)]">
                <p class="flex items-center gap-1.5 font-bold"><Ikon nama="FolderKanban" :ukuran="14" class="shrink-0" /><span class="kode shrink-0">{{ g.kode }}</span><span class="min-w-0 flex-1">{{ g.nama || 'Kegiatan' }}</span><span class="shrink-0 font-normal opacity-75">{{ g.isi.length }} uraian</span></p>
                <p class="mt-0.5 flex flex-wrap gap-x-3 pl-5 text-[11px] opacity-90"><span><Ikon nama="Layers" :ukuran="11" class="inline" /> {{ g.komponen || 'Komponen —' }}</span><span><Ikon nama="Award" :ukuran="11" class="inline" /> {{ g.snp || 'SNP —' }}</span></p>
              </div>
              <button v-for="u in g.isi" :key="u.id" type="button" class="w-full rounded-xl border border-slate-200 p-2.5 text-left text-sm transition hover:border-biru hover:bg-biru/5 dark:border-slate-700 dark:hover:bg-blue-950/20" @click="pilihUraian(u)">
                <span class="flex items-start justify-between gap-2"><span class="min-w-0 flex-1"><b>{{ u.uraian }}</b><span v-if="kembar(u)" class="lencana ml-1.5 bg-amber-100 align-middle text-amber-700 dark:bg-amber-950/50 dark:text-amber-300"><Ikon nama="Copy" :ukuran="10" /> Nama sama</span></span><b class="angka shrink-0">{{ rupiah(u.harga) }}</b></span>
                <span class="mt-0.5 block text-[11px] text-slate-500"><span class="kode">{{ u.kode_rekening }}</span> · {{ rkas.nama.rekening(u.kode_rekening) || NAMA_REKENING[u.kode_rekening] || 'Rekening' }}</span>
                <span class="mt-0.5 flex flex-wrap gap-x-3 text-[11px] text-slate-500"><span>{{ u.volume }} {{ u.satuan }}</span><span>Pagu <b class="angka">{{ rupiah(paguUraian(u)) }}</b> · sisa <b :class="['angka', sisaUraian(u) <= 0 ? 'text-rose-600' : 'text-emerald-600 dark:text-emerald-400']">{{ rupiah(sisaUraian(u)) }}</b></span><span v-if="bulanRencana(u)"><Ikon nama="CalendarDays" :ukuran="11" class="inline" /> {{ bulanRencana(u) }}</span></span>
              </button>
            </div>
            <p v-if="!daftarUraian.length" class="rounded-xl bg-slate-50 p-3 text-center text-xs text-slate-500 dark:bg-slate-800/50">Tidak ditemukan. Coba kata lain, mis. nama kegiatan atau komponen.</p>
          </div>
        </template>
        <div class="grid gap-3 sm:grid-cols-2">
          <div><label class="label" for="sh">Besaran dari Standar Harga</label>
            <select id="sh" :value="f.id_harga || ''" class="masukan" @change="pilihHarga($event.target.value)">
              <option value="">— pakai harga uraian RKAS —</option>
              <option v-for="h in hargaHonor" :key="h.id" :value="h.id">{{ h.nama_item }} · {{ rupiah(h.harga) }}/{{ h.satuan }}</option>
            </select></div>
        </div>
      </section>

      <section v-show="langkah === 2" class="kartu space-y-3 p-4 sm:p-5">
        <div class="flex flex-wrap items-center gap-2">
          <h2 class="judul-bagian flex-1 "><span class="grid h-8 w-8 place-items-center rounded-lg ikon-chip-tosca"><Ikon nama="Users" :ukuran="17" /></span> Penerima ({{ penerima.length }})</h2>
          <button type="button" class="tombol-garis py-2" @click="pilihPegawai = true"><Ikon nama="UserPlus" :ukuran="16" class="text-biru" /> Pegawai</button>
          <button type="button" class="tombol-utama py-2" @click="luarBaru = {}"><Ikon nama="UserRound" :ukuran="16" /> Orang luar</button>
        </div>
        <div v-if="!f.penerima.length" class="rounded-xl border-2 border-dashed border-slate-200 p-6 text-center text-sm text-slate-500 dark:border-slate-700">Belum ada penerima.</div>
        <div v-if="f.penerima.length > 1" class="flex justify-end gap-2 text-xs"><button type="button" class="font-semibold text-biru hover:underline" @click="bukaP = f.penerima.map((_, j) => j)">Buka semua</button><button type="button" class="font-semibold text-slate-500 hover:underline" @click="bukaP = []">Tutup semua</button></div>
        <!-- Kartu buka-tutup per penerima: ringkas saat penerima banyak -->
        <div v-for="(p, i) in f.penerima" :key="i" :class="['rounded-xl border p-3 transition', bukaP.includes(i) ? 'space-y-2 border-sky-300 bg-sky-50/70 dark:border-sky-800 dark:bg-sky-950/25' : 'border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900']">
          <div class="flex items-center gap-3">
            <button type="button" class="flex min-w-0 flex-1 items-center gap-3 text-left" :aria-expanded="bukaP.includes(i)" :aria-label="`${bukaP.includes(i) ? 'Tutup' : 'Buka'} ${p.nama || 'penerima ' + (i + 1)}`" @click="alihP(i)">
              <span :class="['grid h-9 w-9 shrink-0 place-items-center rounded-lg', p.sumber === 'luar' ? 'ikon-chip-peringatan' : 'ikon-chip']"><Ikon :nama="p.sumber === 'luar' ? 'UserRound' : 'IdCard'" :ukuran="17" /></span>
              <span class="min-w-0 flex-1">
                <b class="block truncate">{{ i + 1 }}. {{ p.nama || 'Nama belum diisi' }}</b>
                <span class="block truncate text-xs text-slate-500">{{ [p.jabatan || p.instansi, `${rupiah(penerima[i]?.bruto || 0)}`, `PPh ${rupiah(penerima[i]?.pph21 || 0)}`].filter(Boolean).join(' · ') }}</span>
              </span>
              <Ikon :nama="bukaP.includes(i) ? 'ChevronUp' : 'ChevronDown'" :ukuran="17" class="shrink-0 text-slate-400" />
            </button>
            <button type="button" class="tombol px-2 text-rose-600" :aria-label="`Hapus ${p.nama}`" @click="hapusP(i)"><Ikon nama="Trash2" :ukuran="16" /></button>
          </div>
          <template v-if="bukaP.includes(i)">
          <input v-if="p.sumber === 'luar'" v-model="p.nama" class="masukan py-1.5 font-semibold" placeholder="Nama lengkap & gelar" :aria-label="`Nama penerima ${i + 1}`" />
          <p class="text-xs text-slate-500">{{ [p.status_kepegawaian, p.golongan, p.jabatan, p.instansi].filter(Boolean).join(' · ') || 'Lengkapi data' }}</p>
          <div v-if="p.sumber === 'luar'" class="grid grid-cols-2 gap-2 sm:grid-cols-5">
            <input v-model="p.nip" class="masukan kode py-1.5 text-xs" placeholder="NIP/NIK" />
            <select v-model="p.status_kepegawaian" class="masukan py-1.5 text-xs"><option value="">Status…</option><option>PNS</option><option>PPPK</option><option>Non-ASN</option></select>
            <input v-model="p.golongan" class="masukan py-1.5 text-xs" placeholder="Golongan" />
            <input v-model="p.jabatan" class="masukan py-1.5 text-xs" placeholder="Jabatan" />
            <input v-model="p.instansi" class="masukan py-1.5 text-xs" placeholder="Instansi" />
          </div>
          <!-- Uraian RKAS per penerima: untuk honor bulanan yang kode rekeningnya berbeda-beda dalam satu laporan -->
          <label v-if="f.uraian_honor" class="block text-[11px] text-slate-500">Uraian RKAS penerima ini
            <select :value="p.uraian?.kode_rekening ? kunciUraian(p.uraian) : ''" :class="['masukan py-1.5 text-xs', p.uraian?.kode_rekening && 'border-violet-400 bg-violet-50/60 dark:bg-violet-950/30']" @change="pilihUraianPenerima(p, $event.target.value)">
              <option value="">Sama dengan uraian utama — {{ f.uraian_honor.kode_rekening }} · {{ f.uraian_honor.uraian_rkas }}</option>
              <optgroup v-for="g in kelompokOpsi(opsiUraianPenerima(p))" :key="g.kode" :label="`${g.kode} · ${g.nama || 'Kegiatan'} — ${g.komponen}`">
                <option v-for="u in g.isi" :key="kunciUraian(u)" :value="kunciUraian(u)">{{ u.uraian }} · {{ u.kode_rekening }} ({{ rupiah(u.harga) }})</option>
              </optgroup>
            </select>
          </label>
          <div class="grid grid-cols-2 gap-2 sm:grid-cols-5">
            <label class="text-[11px] text-slate-500">Besaran<InputAngka v-model="p.besaran" class="masukan angka py-1.5" /></label>
            <label class="text-[11px] text-slate-500">Volume<InputAngka v-model="p.volume" class="masukan angka py-1.5" /></label>
            <label class="text-[11px] text-slate-500">Satuan<input v-model="p.satuan" class="masukan py-1.5" /></label>
            <label class="text-[11px] text-slate-500">PPh 21 manual (%)<input v-model="p.tarif_pph21" type="number" step="any" class="masukan angka py-1.5" :placeholder="String(penerima[i].tarif_efektif)" @input="p.pph21_manual = $event.target.value !== ''" /></label>
            <div class="col-span-2 rounded-lg bg-slate-50 px-2.5 py-1.5 text-xs sm:col-span-1 dark:bg-slate-800/50">
              <p class="flex justify-between"><span class="text-slate-500">Bruto</span><b class="angka">{{ rupiah(penerima[i].bruto) }}</b></p>
              <p class="flex justify-between"><span class="text-slate-500">PPh 21</span><span class="angka">{{ rupiah(penerima[i].pph21) }}</span></p>
              <p class="flex justify-between"><span class="text-slate-500">Diterima</span><b class="angka text-emerald-600 dark:text-emerald-400">{{ rupiah(penerima[i].diterima) }}</b></p>
            </div>
          </div>
          <div class="grid grid-cols-2 gap-2 rounded-lg bg-[#22A08D]/6 p-2 sm:grid-cols-4 dark:bg-[#22A08D]/10">
            <label class="col-span-2 text-[11px] text-slate-500">Perlakuan PPh 21
              <select v-model="p.kategori_pph21" class="masukan py-1.5 text-xs"><option value="">Otomatis — {{ KATEGORI_PPH21[penerima[i].kategori_pph21_hasil]?.label }}</option>
                <option v-for="(k, kunci) in KATEGORI_PPH21" :key="kunci" :value="kunci">{{ k.label }}</option></select></label>
            <label v-if="['pegawai_tetap', 'tidak_tetap_bulanan'].includes(penerima[i].kategori_pph21_hasil)" class="text-[11px] text-slate-500">Status PTKP
              <select v-model="p.ptkp" class="masukan py-1.5 text-xs"><option value="">TK/0</option><option v-for="x in PTKP" :key="x">{{ x }}</option></select></label>
            <label v-if="penerima[i].kategori_pph21_hasil === 'pegawai_tetap'" class="text-[11px] text-slate-500">Gaji bruto bulan ini
              <InputAngka v-model="p.gaji_bruto" class="masukan angka py-1.5" placeholder="opsional" /></label>
            <label v-if="penerima[i].kategori_pph21_hasil === 'tidak_tetap_harian'" class="text-[11px] text-slate-500">Jumlah hari kerja
              <input v-model.number="p.hari" type="number" min="1" class="masukan angka py-1.5" placeholder="1" /></label>
            <p class="col-span-2 self-center text-[11px] text-slate-600 sm:col-span-4 dark:text-slate-300"><Ikon nama="Calculator" :ukuran="12" class="inline text-[#22A08D]" /> {{ penerima[i].alasan_pph21 }}</p>
          </div>
          <div v-if="cekSyarat[i]?.length" class="flex flex-wrap gap-1.5">
            <span v-for="s in cekSyarat[i]" :key="s.syarat" :class="['lencana', s.ok ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300' : 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300']">
              <Ikon :nama="s.ok ? 'CircleCheck' : 'CircleX'" :ukuran="12" /> {{ s.syarat }}</span>
          </div>
          </template>
        </div>
        <div v-if="penerima.length" class="grid grid-cols-3 gap-2 rounded-xl bg-navy p-3 text-white">
          <div><p class="text-[11px] text-blue-200">Bruto</p><p class="angka font-bold">{{ rupiah(jumlahBruto) }}</p></div>
          <div><p class="text-[11px] text-blue-200">PPh 21</p><p class="angka font-bold">{{ rupiah(jumlahPph) }}</p></div>
          <div><p class="text-[11px] text-blue-200">Diterima</p><p class="angka font-bold">{{ rupiah(jumlahBruto - jumlahPph) }}</p></div>
        </div>
        <p v-if="penerima.length" class="text-xs italic text-slate-500">Terbilang: {{ terbilang(jumlahBruto) }}</p>
        <p class="text-xs text-slate-500">PPh 21 mengikuti Pajak → Aturan Tarif: PNS final PP 80/2010 (0/5/15%); pegawai tetap & honorer bulanan TER (PP 58/2023); harian/per kegiatan TER harian; bukan pegawai 50% × Pasal 17; peserta kegiatan 100% × Pasal 17; penggantian transport bukan objek (PMK 168/2023).</p>
      </section>

      <section v-show="langkah === 4" class="kartu space-y-3 p-4 sm:p-5">
        <h2 class="judul-bagian"><span class="grid h-8 w-8 place-items-center rounded-lg ikon-chip-kuning"><Ikon nama="FileStack" :ukuran="17" /></span> Dokumen Pendukung</h2>
        <!-- Sama dengan "Dokumen Pendukung" di belanja: ceklis berkelompok, isian tambahan lewat popup -->
        <span class="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm font-semibold text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200"><Ikon nama="BookOpenText" :ukuran="16" /> Sampul &amp; Kwitansi Besar (selalu)</span>
        <CeklisDokumen :f="f" :profil="bahan?.profil || {}" :grup="grupCeklis" :ada-atur="ADA_ATUR" :ringkas="ringkasDok" awalan="dokh" @centang="centangDok" @atur="aturDok = $event" />
        <!-- Banyak penerima honor/transpor → berkas Multi-Transaksi CMS Bank Sulselbar -->
        <PanelMultiTransaksi v-if="penerima.length && f.cara_bayar !== 'tunai'" :f="f" :penerima="penerima" :bahan="bahan" :daftar-belanja="belanja.daftar" :id-ubah="idUbah" />
        <div class="rounded-xl bg-slate-50 p-3 text-sm dark:bg-slate-800/50">
          <p class="flex items-center gap-2 font-semibold"><Ikon nama="Percent" :ukuran="16" class="text-[#E3A414]" /> Pajak: PPh 21 dipotong {{ rupiah(jumlahPph) }}</p>
          <p class="text-xs text-slate-500">Diatur per penerima di langkah 2 (perlakuan PPh 21 &amp; tarif manual).</p>
        </div>
      </section>

      <div v-for="(w, i) in peringatan" v-show="langkah === 4 || langkah === 2" :key="i" :class="['flex gap-2 rounded-xl p-3 text-sm', NADA[w.nada]]"><Ikon nama="TriangleAlert" :ukuran="17" class="mt-0.5 shrink-0" /> {{ w.teks }}</div>

      <div class="bilah-melayang nada-hijau sticky bottom-20 z-20 flex flex-wrap items-center gap-3 p-3 lg:bottom-4">
        <div class="min-w-0 flex-1"><p class="text-xs text-slate-500">{{ penerima.length }} penerima</p><p class="angka text-lg font-extrabold">{{ rupiah(jumlahBruto) }}</p></div>
        <p v-if="galat.length" class="hidden max-w-xs text-xs text-rose-600 sm:block">{{ galat[0] }}</p>
        <button class="tombol bg-rose-600 text-white hover:bg-rose-700" title="Batal — tutup tanpa menyimpan" @click="batal"><Ikon nama="X" :ukuran="17" /> <span class="hidden sm:inline">Batal</span></button>
        <button v-if="langkah > 1" class="tombol-garis bg-white dark:bg-slate-900" @click="keLangkah(langkah - 1)"><Ikon nama="ChevronLeft" :ukuran="17" /> <span class="hidden sm:inline">Sebelumnya</span></button>
        <button v-if="langkah < 4" class="tombol bg-[#22A08D] text-white hover:bg-[#1c8a79]" @click="keLangkah(langkah + 1)">Berikutnya <Ikon nama="ChevronRight" :ukuran="17" /></button>
        <button class="tombol-simpan" :disabled="menyimpan" @click="simpan"><Ikon :nama="menyimpan ? 'RefreshCw' : 'Save'" :ukuran="17" :class="menyimpan && 'animate-spin'" /> Simpan</button>
      </div>
    </template>

    <!-- Pilih pegawai -->
    <!-- Popup isian dokumen pendukung (sama dengan Belanja) -->
    <Laci v-if="aturDok" :judul="DOKUMEN[aturDok].judul" subjudul="Atur isian dokumen" :ikon="DOKUMEN[aturDok].ikon" :lebar="['notulen', 'berita_acara_rapat'].includes(aturDok) ? 'max-w-4xl' : KUNCI_PENDUKUNG.includes(aturDok) ? 'max-w-3xl' : 'max-w-2xl'" @tutup="aturDok = ''">
      <PanelAturDokumen :key="aturDok" :kunci="aturDok" :f="f" :bahan="bahan" :penerima="penerima" />
      <template #kaki><button class="tombol-utama w-full justify-center" @click="aturDok = ''"><Ikon nama="Check" :ukuran="17" /> Selesai</button></template>
    </Laci>
    <Laci v-if="pilihPegawai" judul="Pilih pegawai" subjudul="Centang penerima" ikon="Users" @tutup="pilihPegawai = false">
      <div class="space-y-3 p-5">
        <div class="relative"><Ikon nama="Search" :ukuran="17" class="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input v-model="cariPegawai" class="masukan pl-9" placeholder="Cari nama/jabatan…" /></div>
        <label v-for="p in hasilPegawai" :key="p.id" :class="['flex cursor-pointer items-center gap-3 rounded-xl border p-2.5', sudahAda(p.id) ? 'opacity-50' : '', terpilih.includes(p.id) ? 'border-biru bg-biru/5 dark:bg-blue-950/30' : 'border-slate-200 dark:border-slate-700']">
          <input v-model="terpilih" type="checkbox" :value="p.id" :disabled="sudahAda(p.id)" class="h-5 w-5 accent-biru" />
          <span class="min-w-0 flex-1"><b class="block truncate text-sm">{{ namaGelar(p) }}</b><span class="text-xs text-slate-500">{{ [p.status_kepegawaian, p.golongan, p.jabatan].filter(Boolean).join(' · ') }}</span></span>
        </label>
      </div>
      <template #kaki>
        <button class="tombol-utama" :disabled="!terpilih.length" @click="tambahPegawai"><Ikon nama="UserPlus" :ukuran="17" /> Tambahkan {{ terpilih.length || '' }}</button>
        <button class="tombol-garis" @click="pilihPegawai = false">Batal</button>
      </template>
    </Laci>

    <!-- Orang luar -->
    <Laci v-if="luarBaru" judul="Penerima luar sekolah" subjudul="Narasumber, pengawas, juri tamu — tersimpan otomatis" ikon="UserRound" @tutup="luarBaru = null">
      <div class="space-y-3 p-5">
        <p class="text-sm font-semibold">Pernah dicatat</p>
        <button v-for="o in bahan.orangLuar" :key="o.id" type="button" class="flex w-full items-center gap-3 rounded-xl border border-slate-200 p-2.5 text-left hover:border-biru dark:border-slate-700" @click="tambahLuar(o)">
          <Ikon nama="UserRound" :ukuran="17" class="text-biru" /><span class="min-w-0 flex-1"><b class="block truncate text-sm">{{ o.nama }}</b><span class="text-xs text-slate-500">{{ [o.jabatan, o.instansi].filter(Boolean).join(' · ') }}</span></span>
        </button>
        <p v-if="!bahan.orangLuar.length" class="text-xs text-slate-500">Belum ada. Penerima baru akan tersimpan otomatis saat transaksi disimpan.</p>
      </div>
      <template #kaki>
        <button class="tombol-utama" @click="tambahLuar(null)"><Ikon nama="Plus" :ukuran="17" /> Penerima baru</button>
        <button class="tombol-garis" @click="luarBaru = null">Tutup</button>
      </template>
    </Laci>
  </div>
</template>
