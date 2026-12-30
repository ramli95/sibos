<script setup>
import { bacaBarisPdf } from '@/utils/bacaPdf'
import { uraikanSiplah } from '@/utils/siplahPdf'
import { bandingkanSiplah, teksBeda, tanggalSiplah, teksTanggalUbah, rincianPengganti } from '@/utils/gabungSiplah'
import { saranUraian, itemDokumen } from '@/utils/saranRkas'
import { cariRekanan, rekananDariPdf, nilaiMitra, centangPpn } from '@/utils/rekananSiplah'
import { simpanRekanan } from '@/services/master'
import { modePratinjau } from '@/services/supabase'
import { bnuIkutItem } from '@/utils/bnu'
import { pajakLewatKas, labelAsal, asalDariCara } from '@/config/setoranPajak'
import { JENIS_DOK_PAJAK, LABEL_SUMBER, dokPajakTransaksi, arsipTertaut, siplahTertaut, lepasBerkasPajak, jenisArsipPajak, PAJAK_DI_SIPLAH } from '@/utils/dokPajak'
import { kelompokPajak, pajakTerpilih } from '@/utils/pajak'
import { konfirmasi } from '@/utils/konfirmasi'
// Rincian satu transaksi: status, dokumen (cetak satu per satu atau Paket SPJ sekali klik), foto dokumentasi,
// unggah PDF SIPLah & arsip bertanda tangan ke Drive, serta daftar kelengkapan.
import { ref, computed, onMounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuth } from '@/stores/auth'
import { useRkas } from '@/stores/rkas'
import { useBelanja } from '@/stores/belanja'
import { useNotifikasi } from '@/stores/notifikasi'
import { muatBahan } from '@/services/bahanBelanja'
import PanelMultiTransaksi from '@/components/belanja/PanelMultiTransaksi.vue'
import { simpanMultiTransaksi } from '@/services/belanja'
import { muatBelanja, muatFoto, tambahFoto, ubahFoto, hapusFoto, unggahArsip, hapusArsip, hapusBelanja, pecahBelanja, gabungBelanja } from '@/services/belanja'
import { alasanTakPecah, anggotaPecahan, bagianPecah } from '@/utils/pecah'
import { NAMA_REKENING } from '@/services/rkas'
import { STATUS, DOKUMEN, DOKUMEN_SIPLAH, ARSIP, KATEGORI_LABEL, JENIS_HONOR, JENIS_NOMOR } from '@/config/belanja'
import { kelengkapan, persenLengkap, kelompokRekening, rapikanItem, kategoriBelanja, kunciUraian, urutTglBnu, biayaKirim } from '@/utils/belanja'
import { dariIso } from '@/utils/format'
import PilihItem from './PilihItem.vue'
import Laci from '@/components/Laci.vue'
import { panggilPenghubung } from '@/services/penghubung'
import { namaFolder } from '@/services/belanja'
import { rupiah, tanggalPanjang, tanggalPendek } from '@/utils/format'
import { pilihanPaket, grupKwitansiBesar } from '@/components/spj/paket'
import TombolSalin from '@/components/TombolSalin.vue'
import Ikon from '@/components/Ikon.vue'
import { salinTeks } from '@/utils/salin'
import PaketSpj from '@/components/spj/PaketSpj.vue'
import WaTransaksi from '@/components/WaTransaksi.vue'
import PratinjauDrive from '@/components/PratinjauDrive.vue'
import { simpanSatu as simpanSatuCatatan } from '@/services/catatan'
import { cocokPegawai } from '@/utils/pegawai'
import { useKas } from '@/stores/kas'
import { tahapTransaksi, namaSumberDana, CARA_BAYAR, biayaAdmin, daftarPembayaran, kodeKegiatanTransaksi, jumlahKeluar } from '@/utils/belanja'
import { WARNA_PAJAK } from '@/config/pajak'

const route = useRoute()
const router = useRouter()
const auth = useAuth()
const rkas = useRkas()
const belanja = useBelanja()
const notif = useNotifikasi()

const b = ref(null)
const foto = ref([])
const bahan = ref(null)
// Isian Multi-Transaksi diubah di rincian → simpan (ditunda sebentar agar ketikan beruntun cukup sekali simpan)
let tundaMulti = null
function simpanMulti() {
  clearTimeout(tundaMulti)
  tundaMulti = setTimeout(async () => {
    try { const baru = await simpanMultiTransaksi(b.value, b.value.multi_transaksi); belanja.ganti?.(baru) } catch (e) { notif.kabari('Isian Multi-Transaksi gagal disimpan: ' + e.message, 'galat') }
  }, 800)
}
const lihatDrive = ref(null) // { berkas, judul }
// SK Penugasan/SK Honor tiap penerima honorer (diunggah di Data Pegawai) — lampiran wajib SPJ honor
const skHonor = computed(() => (b.value?.jenis === 'honor' ? (b.value.penerima || []) : []).map((x) => {
  const p = x.sumber !== 'luar' ? cocokPegawai(x, bahan.value?.pegawai || []) : null
  if (!p || ['PNS', 'PPPK'].includes(p.status_kepegawaian)) return null
  return { nama: x.nama, nomor: p.sk_penugasan || '', tanggal: p.sk_penugasan_tanggal || '', berkas: p.berkas_sk_penugasan?.tautan ? p.berkas_sk_penugasan : null }
}).filter(Boolean))
const daftarSk = computed(() => skHonor.value.filter((x) => x.berkas).map((x) => ({ berkas: x.berkas, judul: `SK Honor · ${x.nama}` })))
const kas = useKas()
// Setoran pajak yang memuat kewajiban transaksi ini (Gelombang 3 no. 45)
const setoranPajak = computed(() => (kas.setoran || []).filter((st) => (st.butir || []).some((x) => x.id_belanja === b.value?.id)))
const pajakSaya = computed(() => kas.kewajiban.filter((p) => p.id_belanja === b.value?.id).map((p) => ({ ...p, kelompok: kelompokPajak(p) })))
const perluSetor = computed(() => pajakSaya.value.filter((p) => ['belum', 'tanpa_bukti'].includes(p.kelompok)))
const KET_PAJAK = { belum: ['Belum dibayar', 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300'], tanpa_bukti: ['Belum ada bukti', 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300'], lunas: ['Sudah dibayar', 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300'], siplah: ['Dibayar SIPLah', 'bg-sky-100 text-sky-700 dark:bg-sky-900/40 dark:text-sky-300'] }
// Dokumen pajak dibaca dari Arsip ke Drive, Dokumen SIPLah, dan Catat setoran pajak sekaligus (cukup diunggah sekali)
const dokPajak = computed(() => dokPajakTransaksi(b.value, setoranPajak.value))
const tautArsip = (k) => arsipTertaut(b.value, k, setoranPajak.value)
const tautSiplah = (k) => siplahTertaut(b.value, k, setoranPajak.value)
const bayar = computed(() => (b.value ? daftarPembayaran(b.value) : []))
const admin = computed(() => (b.value ? biayaAdmin(b.value) : 0))
const ongkir = computed(() => biayaKirim(b.value))
const bnuTransaksi = computed(() => [...new Set(Object.values(b.value?.bnu || {}).map((v) => String(v || '').trim()).filter(Boolean))].join(', '))
const potong = computed(() => (!pajakLewatKas(b.value?.cara_pajak) ? 0 : (b.value?.pajak || []).filter((p) => p.cara === 'potong' || p.cara === 'pungut').reduce((s2, p) => s2 + (p.nilai || 0), 0)))
const pajakTitip = computed(() => (b.value?.cara_pajak === 'titip' ? (b.value?.pajak || []).filter((p) => p.cara !== 'mitra' && p.cara !== 'luar').reduce((s2, p) => s2 + (p.nilai || 0), 0) : 0))
const fotoDok = computed(() => foto.value.filter((f) => f.kelompok !== 'nota'))
const fotoNota = computed(() => foto.value.filter((f) => f.kelompok === 'nota'))
const masukanNota = ref(null)
async function pilihNota(e) {
  const berkas = [...e.target.files]
  e.target.value = ''
  if (!berkas.length) return
  sibuk.value = 'nota'
  try {
    for (const [i, f] of berkas.entries()) await tambahFoto(b.value, f, { keterangan: 'Nota/kuitansi', urutan: 1000 + fotoNota.value.length + i, kelompok: 'nota' })
    foto.value = await muatFoto(b.value.id)
    b.value.jumlah_foto = foto.value.length
    notif.kabari(`${berkas.length} foto nota ditambahkan — tersusun otomatis di "Lampiran Nota/Kuitansi".`)
  } catch (err) { notif.kabari(err.message, 'galat') } finally { sibuk.value = '' }
}
const pratinjauArsip = (x, judul) => { lihatDrive.value = { berkas: x, judul } }
const bukaWa = ref(false)
const memuat = ref(true)
const paket = ref(null) // null | { hanya: [kunci] | null }
const sibuk = ref('')

async function muat() {
  const id = route.params.id
  const [x, f, bh] = await Promise.all([muatBelanja(id), muatFoto(id).catch(() => []), muatBahan({ rahasia: auth.isAdmin }), rkas.muat().catch(() => {}), belanja.muat().catch(() => {}), kas.muat({ latar: true }).catch(() => {})])
  b.value = x
  foto.value = f
  bahan.value = bh
  if (x) belanja.ganti(x)
}
onMounted(async () => { try { await muat() } catch (e) { notif.kabari(e.message, 'galat') } finally { memuat.value = false } })
// Pindah antartransaksi tanpa kembali ke daftar (no. 44): urutan mengikuti daftar terakhir yang dibuka
watch(() => route.params.id, async (id, lama) => {
  if (!id || id === lama) return
  memuat.value = true
  paket.value = null
  try { await muat() } catch (e) { notif.kabari(e.message, 'galat') } finally { memuat.value = false; window.scrollTo({ top: 0 }) }
})
const urutanLihat = computed(() => {
  try { const u = JSON.parse(sessionStorage.getItem('sibos.urutanLihat') || 'null'); if (Array.isArray(u) && u.includes(route.params.id)) return u } catch { /* abaikan */ }
  const jenisHonor = b.value?.jenis === 'honor'
  return belanja.daftar.filter((x) => (x.jenis === 'honor') === jenisHonor)
    .sort((x, y) => urutTglBnu(y, x)).map((x) => x.id)
})
const tutupRincian = () => router.push(/^\/belanja\/(semua|daftar|honor|arsip|massal)/.test(history.state?.back || '') ? history.state.back : '/belanja/semua')
const history = window.history
const posisi = computed(() => urutanLihat.value.indexOf(route.params.id))
const idSebelum = computed(() => (posisi.value > 0 ? urutanLihat.value[posisi.value - 1] : null))
const idBerikut = computed(() => (posisi.value >= 0 && posisi.value < urutanLihat.value.length - 1 ? urutanLihat.value[posisi.value + 1] : null))

const honor = computed(() => b.value?.jenis === 'honor')
const siplah = computed(() => b.value?.cara === 'siplah')
const st = computed(() => STATUS[b.value?.status] || STATUS.draf)
const cek = computed(() => (b.value ? kelengkapan(b.value, { foto: fotoDok.value.length }) : []))
const persen = computed(() => persenLengkap(cek.value))
const dokumen = computed(() => (b.value ? pilihanPaket(b.value, foto.value) : []))
const nomorDok = (k) => b.value?.nomor?.[k] || (['kwitansi_besar', 'sampul'].includes(k) ? bnuTransaksi.value : '')
const gabung = computed(() => (b.value ? grupKwitansiBesar(b.value, belanja.daftar).filter((g) => g.dari.size > 1) : []))
const namaRek = (k) => rkas.nama.rekening(k) || NAMA_REKENING[k] || ''
const namaKeg = (k) => rkas.nama.kegiatan(k)

// Tahap proses transaksi (bersambung): ikon & warna berbeda tiap tahap
const pajakLangkah = computed(() => {
  const x = b.value || {}
  if (!(x.pajak || []).some((p) => p.nilai)) return { tgl: 'ok', ket: 'Tanpa pajak' }
  if (!(x.pajak || []).some((p) => p.nilai && p.cara !== 'mitra')) return { tgl: 'ok', ket: 'Oleh mitra' }
  const wajib = pajakSaya.value.filter((p) => p.kelompok !== 'siplah'), belum = wajib.filter((p) => p.kelompok === 'belum')
  if (!wajib.length || belum.length) return { tgl: '', ket: belum.length && belum.length < wajib.length ? 'Sebagian' : 'Belum dibayar' }
  return { tgl: wajib.map((p) => p.tgl_setor).sort().at(-1) || 'ok', ket: '' }
})
const langkah = computed(() => {
  const x = b.value || {}
  const pj = { judul: 'Pajak', tgl: pajakLangkah.value.tgl, ket: pajakLangkah.value.ket, ikon: 'Percent', warna: 'violet' }
  const lengkap = { judul: 'Lengkap', tgl: persen.value === 100 ? 'ok' : '', ket: `${persen.value}%`, ikon: 'Archive', warna: 'tosca' }
  if (honor.value) return [
    { judul: 'Kegiatan', tgl: x.tgl_kegiatan, ikon: 'CalendarDays', warna: 'biru' },
    { judul: 'Dibayar', tgl: x.tgl_lunas, ikon: 'BadgeCheck', warna: 'hijau' },
    pj, lengkap,
  ]
  return [
    { judul: 'Dipesan', tgl: x.tgl_pesanan, ikon: 'FileSignature', warna: 'biru' },
    { judul: 'Diterima', tgl: x.tgl_terima, ikon: 'PackageCheck', warna: 'kuning' },
    { judul: 'Lunas', tgl: x.tgl_lunas, ikon: 'BadgeCheck', warna: 'hijau' },
    pj, lengkap,
  ]
})
const WARNA_LANGKAH = {
  biru: { isi: 'bg-biru text-white shadow-biru/30', garis: 'bg-biru', teks: 'text-biru dark:text-blue-300' },
  kuning: { isi: 'bg-[#E3A414] text-white shadow-amber-500/30', garis: 'bg-[#E3A414]', teks: 'text-amber-600 dark:text-amber-300' },
  hijau: { isi: 'bg-emerald-500 text-white shadow-emerald-500/30', garis: 'bg-emerald-500', teks: 'text-emerald-600 dark:text-emerald-300' },
  violet: { isi: 'bg-violet-500 text-white shadow-violet-500/30', garis: 'bg-violet-500', teks: 'text-violet-600 dark:text-violet-300' },
  tosca: { isi: 'bg-[#22A08D] text-white shadow-teal-500/30', garis: 'bg-[#22A08D]', teks: 'text-[#1c8a79] dark:text-teal-300' },
}

/* ---------- Foto ---------- */
const masukanFoto = ref(null)
async function pilihFoto(e) {
  const berkas = [...e.target.files]
  e.target.value = ''
  if (!berkas.length) return
  sibuk.value = 'foto'
  let gagalDrive = ''
  try {
    for (const [i, f] of berkas.entries()) {
      const h = await tambahFoto(b.value, f, { keterangan: '', urutan: foto.value.length + i })
      if (h.galatDrive) gagalDrive = h.galatDrive
    }
    foto.value = await muatFoto(b.value.id)
    b.value.jumlah_foto = foto.value.length
    notif.kabari(gagalDrive ? `Foto tersimpan untuk dicetak, tetapi arsip Drive gagal: ${gagalDrive}` : `${berkas.length} foto ditambahkan${honor.value ? '' : ' dan diarsipkan ke Drive'}.`, gagalDrive ? 'peringatan' : 'sukses')
  } catch (e) { notif.kabari(e.message, 'galat') } finally { sibuk.value = '' }
}
async function simpanKet(f) { try { await ubahFoto(b.value, f, { keterangan: f.keterangan }) } catch (e) { notif.kabari(e.message, 'galat') } }
async function buangFoto(f) {
  if (!(await konfirmasi('Hapus foto ini dari dokumen? (Arsip di Drive tetap ada)'))) return
  try { await hapusFoto(b.value, f); foto.value = foto.value.filter((x) => x.id !== f.id); b.value.jumlah_foto = foto.value.length } catch (e) { notif.kabari(e.message, 'galat') }
}
// Seret-lepas foto (mouse & sentuh): tahan ikon ⠿ lalu geser ke posisi baru; urutan disimpan saat dilepas
const seret = ref(null) // id foto yang sedang diseret
function mulaiSeret(e, f) {
  if (!auth.bisa('belanja')) return
  e.preventDefault()
  seret.value = f.id
  const gerak = (ev) => {
    const el = document.elementFromPoint(ev.clientX, ev.clientY)?.closest('[data-foto-id]')
    if (!el || el.dataset.fotoId === seret.value) return
    const dari = foto.value.findIndex((x) => x.id === seret.value)
    const ke = foto.value.findIndex((x) => x.id === el.dataset.fotoId)
    if (dari < 0 || ke < 0) return
    const [x] = foto.value.splice(dari, 1)
    foto.value.splice(ke, 0, x)
  }
  const lepas = async () => {
    removeEventListener('pointermove', gerak)
    removeEventListener('pointerup', lepas)
    removeEventListener('pointercancel', lepas)
    seret.value = null
    try { await Promise.all(foto.value.map((x, n) => (x.urutan !== n ? ubahFoto(b.value, x, { urutan: (x.urutan = n) }) : null))) } catch (err) { notif.kabari(err.message, 'galat') }
  }
  addEventListener('pointermove', gerak)
  addEventListener('pointerup', lepas)
  addEventListener('pointercancel', lepas)
}

async function geserFoto(i, arah) {
  const j = i + arah
  if (j < 0 || j >= fotoDok.value.length) return
  const a = foto.value[i], c = foto.value[j]
  foto.value.splice(i, 1, c); foto.value.splice(j, 1, a)
  try { await Promise.all(foto.value.map((f, n) => (f.urutan !== n ? ubahFoto(b.value, f, { urutan: (f.urutan = n) }) : null))) } catch (e) { notif.kabari(e.message, 'galat') }
}

/* ---------- Kaitkan item ke uraian RKAS langsung dari rincian ---------- */
const kaitItem = ref(null) // { indeks, item }
const belumKait = computed(() => (b.value?.item || []).map((it, i) => ({ it, i })).filter(({ it }) => !/^\d+\.\d+/.test(String(it.kode_kegiatan || '')) || !it.kode_rekening))
function bukaKaitan(i = belumKait.value[0]?.i ?? 0) { if (b.value?.item?.[i]) kaitItem.value = { indeks: i, item: { ...b.value.item[i] } } }
const bulanKait = computed(() => { const d = dariIso(b.value?.tgl_lunas || b.value?.tgl_terima || b.value?.tgl_pesanan); return d ? d.getMonth() : null })
function pakaiKait(kunci) {
  const p = belanja.hitungPemakaian(b.value.id).get(kunci) || { komitmen: 0, bulanKomitmen: Array(12).fill(0) }
  const x = { komitmen: p.komitmen, bulanKomitmen: [...p.bulanKomitmen] }
  ;(b.value.item || []).forEach((it, i) => {
    if (i === kaitItem.value?.indeks || kunciUraian(it) !== kunci) return
    x.komitmen += it.jumlah || 0
    if (bulanKait.value != null) x.bulanKomitmen[bulanKait.value] += it.jumlah || 0
  })
  return x
}
async function simpanKaitan(it) {
  const { indeks } = kaitItem.value
  const item = (b.value.item || []).map((x, i) => (i === indeks ? rapikanItem({ ...it, id: x.id }) : x))
  const total = item.reduce((s, x) => s + (x.jumlah || 0), 0)
  if (total !== (b.value.total || 0) && !(await konfirmasi(`Jumlah transaksi berubah dari ${rupiah(b.value.total || 0)} menjadi ${rupiah(total)}. Simpan perubahan item ini?`, { nada: 'peringatan' }))) return
  try {
    const data = { item, kategori: kategoriBelanja(item), total, bnu: bnuIkutItem(b.value.bnu, kelompokRekening(item).map((g) => g.kunci)) }
    await simpanSatuCatatan('belanja', b.value.id, data, `Mengaitkan item "${it.nama}" ke uraian RKAS pada ${b.value.nama_pekerjaan}`)
    b.value = { ...b.value, ...data }
    belanja.ganti(b.value)
    kaitItem.value = null
    const sisa = belumKait.value
    notif.kabari(sisa.length ? `Item dikaitkan. Masih ${sisa.length} item belum dikaitkan.` : 'Semua item sudah dikaitkan ke uraian RKAS.')
  } catch (e) { notif.kabari(e.message, 'galat') }
}

/* ---------- Folder Drive transaksi ---------- */
const bukaFolder = ref(false)
async function folderDrive() {
  if (b.value.folder_drive) return window.open(b.value.folder_drive, '_blank', 'noopener')
  bukaFolder.value = true
  try {
    const j = await panggilPenghubung('folder', { jalur: namaFolder(b.value) })
    if (!j.tautan) throw new Error('Penghubung belum mendukung tautan folder. Perbarui Kode.gs ke versi 14.')
    await simpanSatuCatatan('belanja', b.value.id, { folder_drive: j.tautan }, '')
    b.value = { ...b.value, folder_drive: j.tautan }
    belanja.ganti(b.value)
    window.open(j.tautan, '_blank', 'noopener')
  } catch (e) { notif.kabari(e.message, 'galat') } finally { bukaFolder.value = false }
}

/* ---------- Arsip & SIPLah ---------- */
const masukanArsip = ref(null)
const targetArsip = ref(null)
// Jenis dokumen tambahan khusus transaksi ini (dokumen pendukung berbeda-beda tiap kegiatan) — ikut di arsip & kelengkapan
const bukaArsip = ref(false)
const cariArsip = ref('')
const arsipTampil = computed(() => { const q = cariArsip.value.trim().toLowerCase(); return arsipDaftar.value.filter((a) => !q || `${a.judul} ${a.ket || ''}`.toLowerCase().includes(q)) })
const berkasArsip = (k) => [...(b.value?.arsip?.[k] || []), ...tautArsip(k)] // termasuk yang diunggah di Dokumen SIPLah/menu Pajak
const arsipTerisi = computed(() => arsipDaftar.value.filter((a) => berkasArsip(a.kunci).length))
const jumlahArsip = computed(() => arsipTerisi.value.reduce((s, a) => s + berkasArsip(a.kunci).length, 0))
const arsipDaftar = computed(() => [...ARSIP, ...(b.value?.arsip_lain || []).map((x) => ({ kunci: x.kunci, judul: x.judul, ikon: 'FilePlus2', lain: true }))])
const namaArsipBaru = ref('')
async function tambahJenisArsip() {
  const judul = namaArsipBaru.value.trim()
  if (!judul) return
  const arsip_lain = [...(b.value.arsip_lain || []), { kunci: `lain_${Date.now().toString(36)}`, judul }]
  try { await simpanSatuCatatan('belanja', b.value.id, { arsip_lain }, `Menambah jenis dokumen "${judul}" pada ${b.value.nama_pekerjaan}`); b.value = { ...b.value, arsip_lain }; belanja.ganti(b.value); namaArsipBaru.value = '' } catch (e) { notif.kabari(e.message, 'galat') }
}
async function hapusJenisArsip(a) {
  if ((b.value.arsip?.[a.kunci] || []).length) return notif.kabari('Lepas dulu berkasnya.', 'galat')
  const arsip_lain = (b.value.arsip_lain || []).filter((x) => x.kunci !== a.kunci)
  try { await simpanSatuCatatan('belanja', b.value.id, { arsip_lain }, ''); b.value = { ...b.value, arsip_lain }; belanja.ganti(b.value) } catch (e) { notif.kabari(e.message, 'galat') }
}
function pilihArsip(kelompok, kunci) { targetArsip.value = { kelompok, kunci }; masukanArsip.value.click() }
async function unggah(e) {
  // Arsip boleh beberapa berkas sekaligus (mis. daftar hadir beberapa hari); SIPLah satu berkas per jenis
  const berkas = [...(e.target.files || [])]
  e.target.value = ''
  if (!berkas.length || !targetArsip.value) return
  const { kelompok, kunci } = targetArsip.value
  sibuk.value = `arsip:${kunci}`
  try {
    for (const f of kelompok === 'siplah' ? berkas.slice(0, 1) : berkas) {
      await unggahArsip(b.value, kelompok, kunci, f, { setoran: setoranPajak.value })
      b.value = await muatBelanja(b.value.id)
    }
    // Satu PDF SIPLah juga dibaca isinya (toko, nomor, rincian, tanggal); PDF dari pesanan lain atau yang tidak terbaca dilewati
    let tgl = ''
    if (kelompok === 'siplah' && ['sp', 'spk', 'bast', 'shp', 'proforma', 'invoice', 'kwitansi', 'bukti_bayar'].includes(kunci) && /pdf$/i.test(berkas[0].type || berkas[0].name)) {
      const h = await bacaBarisPdf(berkas[0]).then((halaman) => uraikanSiplah([{ nama: berkas[0].name, halaman }])).catch(() => null)
      const { isi, beda } = h ? bandingkanSiplah(b.value, h) : { beda: [1] }
      if (!beda.length) tgl = [await isiToko(h, isi), await isiRincian(h), await samakanTanggal(h)].filter(Boolean).join(' · ')
    }
    belanja.ganti(b.value)
    if (setoranPajak.value.length && (PAJAK_DI_SIPLAH[kunci] || jenisArsipPajak(b.value, kunci))) await kas.muat({ segar: true, latar: true })
    notif.kabari(berkas.length > 1 && kelompok !== 'siplah' ? `${berkas.length} berkas diarsipkan ke Drive.` : `"${berkas[0].name}" diarsipkan ke Drive${tgl ? ` · ${tgl}` : ''}.`)
  } catch (err) { notif.kabari(err.message, 'galat') } finally { sibuk.value = '' }
}
// Mitra, toko, nomor, serta PPN & PPh 22 yang dipungut mitra diisi dari dokumen; yang sudah terisi tidak diganti. Hasil: teks perubahan
async function isiToko(h, nomor = {}) {
  if (b.value.cara !== 'siplah') return ''
  const lama = b.value.siplah || {}, siplah = { ...lama, ...nomor, ...nilaiMitra(h, lama) }, data = {}, catatan = []
  if (h.mitra && !b.value.mitra_siplah) { data.mitra_siplah = h.mitra; catatan.push(`mitra ${h.mitra}`) }
  if (h.penyedia?.nama_usaha && !b.value.rekanan?.nama_usaha) {
    let r = cariRekanan(bahan.value?.rekanan || [], h.penyedia)
    const baru = !r
    if (baru) {
      const isi = rekananDariPdf(h.penyedia, h.mitra)
      r = { id: modePratinjau ? `contoh-rekanan-${Date.now()}` : await simpanRekanan(null, isi), ...isi }
      bahan.value?.rekanan?.push(r)
    }
    const { logo: _logo, ...salinan } = r // logo tidak disalin ke transaksi
    Object.assign(data, { id_rekanan: r.id, rekanan: salinan })
    catatan.push(`toko ${r.nama_usaha}${baru ? ' (rekanan baru)' : ''}`)
  }
  if (['ppn', 'pph22', 'total_dokumen'].some((k) => (siplah[k] ?? null) !== (lama[k] ?? null))) {
    // Hanya pajak yang dipungut mitra yang dihitung ulang; pajak lain di transaksi ini tidak disentuh
    const pilihPpn = centangPpn(b.value.pajak_pilih, siplah.ppn)
    if (pilihPpn) data.pajak_pilih = pilihPpn
    if (!b.value.pajak_manual) data.pajak = [...pajakTerpilih({ ...b.value, ...data, siplah }).filter((p) => p.cara === 'mitra'), ...(b.value.pajak || []).filter((p) => p.cara !== 'mitra')]
    if (siplah.ppn) catatan.push(`PPN ${rupiah(siplah.ppn)}`)
  }
  if (Object.keys(siplah).some((k) => k !== 'berkas' && (siplah[k] ?? null) !== (lama[k] ?? null))) data.siplah = siplah
  if (!Object.keys(data).length) return ''
  data.persen_lengkap = persenLengkap(kelengkapan({ ...b.value, ...data }))
  await simpanSatuCatatan('belanja', b.value.id, data, `Data "${b.value.nama_pekerjaan}" dilengkapi dari dokumen SIPLah${catatan.length ? `: ${catatan.join(', ')}` : ''}`)
  b.value = { ...b.value, ...data }
  return catatan.join(', ')
}
// Rincian yang masih borongan & belum dikaitkan ke RKAS diganti barang dari dokumen yang diunggah; jumlah transaksi tetap. Hasil: teks perubahan
async function isiRincian(h) {
  if (b.value.cara !== 'siplah' || !rkas.uraian.length) return ''
  const daftar = (h.item || []).map((it) => itemDokumen(it, saranUraian(it.nama, it.harga, rkas.uraian, { pekerjaan: b.value.nama_pekerjaan, namaKegiatan: rkas.nama.kegiatan }).u))
  const item = rincianPengganti(b.value.item || [], daftar, h)?.map(rapikanItem)
  if (!item || item.reduce((s, x) => s + x.jumlah, 0) !== (b.value.total || 0)) return ''
  const data = { item, kategori: kategoriBelanja(item), bnu: bnuIkutItem(b.value.bnu, kelompokRekening(item).map((g) => g.kunci)) }
  data.persen_lengkap = persenLengkap(kelengkapan({ ...b.value, ...data }))
  await simpanSatuCatatan('belanja', b.value.id, data, `Rincian "${b.value.nama_pekerjaan}" diisi ${item.length} barang dari dokumen SIPLah`)
  b.value = { ...b.value, ...data }
  return `rincian diisi ${item.length} barang${belumKait.value.length ? `, ${belumKait.value.length} belum dikaitkan ke ARKAS` : ''}`
}
// Transaksi lunas: tanggalnya disamakan dengan dokumen SIPLah yang baru diunggah. Yang belum lunas tetap diisi lewat Ubah. Hasil: teks perubahan
async function samakanTanggal(h) {
  if (b.value.cara !== 'siplah' || !b.value.tgl_lunas) return ''
  await kas.muat({ latar: true }).catch(() => {})
  const { isi, ubah } = tanggalSiplah(b.value, h, { mutasi: kas.koran.flatMap((k) => k.mutasi || []), nilai: (b.value.total || 0) + biayaKirim(b.value) })
  if (!ubah.length) return ''
  const teks = teksTanggalUbah(ubah)
  await simpanSatuCatatan('belanja', b.value.id, { ...isi, persen_lengkap: persenLengkap(kelengkapan({ ...b.value, ...isi })) }, `Tanggal "${b.value.nama_pekerjaan}" disamakan dengan dokumen SIPLah${teks ? ` (${teks.replace(/^[^:]*: /, '')})` : ''}`)
  b.value = await muatBelanja(b.value.id)
  return teks
}
// Unggah beberapa PDF SIPLah sekaligus — jenis dokumen dikenali dari isinya.
// Boleh bertahap: unggahan berikutnya melengkapi yang sudah ada (nomor yang masih kosong diisi),
// dokumen yang sama menggantikan berkas lama (tidak ganda), dan SIBOS memperingatkan bila PDF tampak dari pesanan lain.
async function unggahBanyakSiplah(e) {
  const daftar = [...(e.target.files || [])].filter((f) => /pdf$/i.test(f.type) || /\.pdf$/i.test(f.name))
  e.target.value = ''
  if (!daftar.length) return
  sibuk.value = 'arsip:banyak'
  const hasil = []
  try {
    const dok = []
    for (const file of daftar) dok.push({ file, nama: file.name, halaman: await bacaBarisPdf(file) })
    const h = uraikanSiplah(dok.map((d) => ({ nama: d.nama, halaman: d.halaman })))
    const { isi, beda } = bandingkanSiplah(b.value, h)
    if (beda.length && !(await konfirmasi(`Data di PDF berbeda dengan transaksi ini:\n${teksBeda(beda)}\n\nMungkin PDF dari pesanan lain. Tetap unggah?`, { judul: 'PDF tidak cocok', ya: 'Tetap unggah', nada: 'peringatan' }))) return
    let tambahan = { ...isi }
    if (h.mitra && !b.value.mitra_siplah) await simpanSatuCatatan('belanja', b.value.id, { mitra_siplah: h.mitra }, '')
    for (const [i, d] of dok.entries()) {
      const jenis = h.berkas[i]?.semua?.length ? h.berkas[i].semua : [h.berkas[i]?.jenis].filter(Boolean)
      if (!jenis.length) { hasil.push(`“${d.nama}” tidak dikenali`); continue }
      const lama = jenis.filter((j) => b.value.siplah?.berkas?.[j]).length
      await unggahArsip(b.value, 'siplah', jenis, d.file, { siplah: tambahan })
      tambahan = {}
      b.value = await muatBelanja(b.value.id)
      hasil.push(jenis.map((j) => DOKUMEN_SIPLAH.find((x) => x.kunci === j)?.judul || j).join(' + ') + (lama ? ' (diganti)' : ''))
    }
    const tgl = [...(beda.length ? [] : [await isiToko(h), await isiRincian(h)]), await samakanTanggal(h)].filter(Boolean).join(' · ')
    belanja.ganti(b.value)
    const nomorBaru = Object.keys(isi).length ? ` · ${Object.keys(isi).length} nomor dokumen dilengkapi` : ''
    notif.kabari(`Diunggah: ${hasil.join(', ')}${nomorBaru}${tgl ? ` · ${tgl}` : ''}.`)
  } catch (err) { notif.kabari(err.message, 'galat') } finally { sibuk.value = '' }
}
async function lepas(kelompok, kunci, entri) {
  // Dokumen pajak yang juga tampil di tempat lain dilepas dari semuanya, supaya tidak muncul lagi
  const pajak = kelompok === 'setoran' || PAJAK_DI_SIPLAH[kunci] || jenisArsipPajak(b.value, kunci)
  const tempat = pajak ? lepasBerkasPajak(b.value, entri, setoranPajak.value).tempat : []
  if (!(await konfirmasi(`Lepas "${entri.nama}" dari transaksi ini?${tempat.length > 1 ? ` Berkas ini dilepas dari: ${tempat.join(', ')}.` : ''} Berkas di Drive tidak dihapus.`))) return
  sibuk.value = 'lepas'
  try {
    kas.ubahSetoranLokal(await hapusArsip(b.value, kelompok, kunci, entri, { setoran: setoranPajak.value }))
    b.value = await muatBelanja(b.value.id)
    belanja.ganti(b.value)
    notif.kabari(`"${entri.nama}" dilepas.`)
  } catch (e) { notif.kabari(e.message, 'galat') } finally { sibuk.value = '' }
}

async function hapus() {
  if (!(await konfirmasi(`Hapus transaksi "${b.value.nama_pekerjaan}"? Nomor suratnya dihapus dari Agenda Surat dan tidak dipakai ulang.`))) return
  try { await hapusBelanja(b.value); belanja.buang(b.value.id); notif.kabari('Transaksi dihapus.'); router.replace(honor.value ? '/belanja/honor' : '/belanja/daftar') } catch (e) { notif.kabari(e.message, 'galat') }
}
// Gaji beberapa orang / beberapa langganan dalam satu transaksi → satu transaksi tiap orang/langganan, seperti BNU di ARKAS
const bisaPecah = computed(() => !!b.value && !alasanTakPecah(b.value, kas.setoran || []))
const satuanPecah = computed(() => (honor.value ? 'orang' : 'langganan'))
const pecahan = computed(() => anggotaPecahan(belanja.daftar, b.value))
async function pecah() {
  const n = bagianPecah(b.value).length
  if (!(await konfirmasi(`Pecah menjadi ${n} transaksi, satu per ${satuanPecah.value}? Jumlahnya tetap ${rupiah(b.value.total)}. BNU tiap bagian diisi lewat Tautan → BNU ARKAS, dan bisa digabungkan kembali.`))) return
  sibuk.value = 'pecah'
  try { const h = await pecahBelanja(b.value); h.forEach((x) => belanja.ganti(x)); b.value = h[0]; notif.kabari(`Menjadi ${h.length} transaksi.`) } catch (e) { notif.kabari(e.message, 'galat') } finally { sibuk.value = '' }
}
async function gabungkan() {
  if (!(await konfirmasi(`Gabungkan ${pecahan.value.length} bagian menjadi satu transaksi lagi? BNU, tanggal, dan berkas yang diisi sesudah dipecah tidak ikut.`))) return
  sibuk.value = 'pecah'
  try {
    const lama = pecahan.value.map((x) => x.id), h = await gabungBelanja(pecahan.value)
    lama.filter((id) => id !== h.id).forEach((id) => belanja.buang(id)); belanja.ganti(h)
    notif.kabari('Digabungkan kembali.')
    if (route.params.id === h.id) b.value = h; else router.replace(`/belanja/lihat/${h.id}`)
  } catch (e) { notif.kabari(e.message, 'galat') } finally { sibuk.value = '' }
}
// Salah tempat: dibuka di formulir satunya, tersimpan setelah penerima/penyedianya dilengkapi. SIPLah selalu belanja
const pindahKe = computed(() => (siplah.value ? '' : honor.value ? `/belanja/ubah/${b.value?.id}?alih=1` : `/belanja/honor/ubah/${b.value?.id}?alih=1`))
const ubahKe = computed(() => (honor.value ? `/belanja/honor/ubah/${b.value?.id}` : `/belanja/ubah/${b.value?.id}`))
</script>

<template>
  <div class="mx-auto max-w-6xl space-y-5">
    <div v-if="memuat" class="kartu p-10 text-center text-sm text-slate-500"><Ikon nama="RefreshCw" class="inline animate-spin" /> Memuat transaksi…</div>
    <div v-else-if="!b" class="kartu flex flex-col items-center gap-3 p-10 text-center">
      <span class="grid h-14 w-14 place-items-center rounded-2xl ikon-chip-bahaya"><Ikon nama="SearchX" :ukuran="26" /></span>
      <p class="font-semibold">Transaksi tidak ditemukan.</p>
      <RouterLink to="/belanja/daftar" class="tombol-garis"><Ikon nama="ArrowLeft" :ukuran="17" /> Daftar belanja</RouterLink>
    </div>
    <template v-else>
      <!-- Navigasi antartransaksi (di luar kartu transaksi) -->
      <nav class="flex items-center gap-1.5 rounded-2xl bg-blue-50/90 p-1.5 shadow-sm ring-1 ring-blue-100 backdrop-blur dark:bg-slate-800/90 dark:ring-slate-700" aria-label="Navigasi transaksi">
        <button class="tombol bg-white px-3 text-biru ring-1 ring-blue-200 hover:bg-blue-100 dark:bg-slate-900 dark:text-blue-300 dark:ring-slate-600" title="Kembali ke halaman sebelumnya" @click="history.length > 1 ? router.back() : tutupRincian()"><Ikon nama="ArrowLeft" :ukuran="17" /> <span class="hidden sm:inline">Kembali</span></button>
        <div class="mx-auto flex items-center gap-1.5">
          <button class="tombol bg-[#22A08D] px-3 text-white shadow-sm hover:bg-[#1c8a79] disabled:bg-slate-200 disabled:text-slate-400 disabled:shadow-none dark:disabled:bg-slate-700 dark:disabled:text-slate-500" :disabled="!idSebelum" title="Transaksi sebelumnya" @click="router.replace(`/belanja/lihat/${idSebelum}`)"><Ikon nama="ChevronLeft" :ukuran="18" /> <span class="hidden min-[400px]:inline">Sebelumnya</span></button>
          <span v-if="posisi >= 0" class="angka min-w-12 rounded-lg bg-white px-2 py-1.5 text-center text-xs font-bold text-biru ring-1 ring-blue-100 dark:bg-slate-900 dark:text-blue-300 dark:ring-slate-600">{{ posisi + 1 }} / {{ urutanLihat.length }}</span>
          <button class="tombol bg-[#22A08D] px-3 text-white shadow-sm hover:bg-[#1c8a79] disabled:bg-slate-200 disabled:text-slate-400 disabled:shadow-none dark:disabled:bg-slate-700 dark:disabled:text-slate-500" :disabled="!idBerikut" title="Transaksi berikutnya" @click="router.replace(`/belanja/lihat/${idBerikut}`)"><span class="hidden min-[400px]:inline">Berikutnya</span> <Ikon nama="ChevronRight" :ukuran="18" /></button>
        </div>
        <button class="tombol bg-rose-50 px-3 text-rose-700 ring-1 ring-rose-200 hover:bg-rose-100 dark:bg-rose-950/40 dark:text-rose-300 dark:ring-rose-900" title="Tutup, kembali ke daftar" @click="tutupRincian"><Ikon nama="X" :ukuran="17" /> <span class="hidden sm:inline">Tutup</span></button>
      </nav>

      <!-- Kepala -->
      <div class="kartu overflow-hidden">
        <div class="kepala-halaman nada-hijau flex flex-wrap items-start gap-3 rounded-none p-4 shadow-none sm:p-5">
          <div class="min-w-0 flex-1">
            <div class="flex flex-wrap items-center gap-2">
              <span :class="['lencana', st.lencana]"><Ikon :nama="st.ikon" :ukuran="12" /> {{ st.label }}</span>
              <span v-if="siplah" class="lencana bg-biru/10 text-biru dark:bg-blue-400/15 dark:text-blue-300"><Ikon nama="ShoppingBag" :ukuran="12" /> SIPLah · {{ b.mitra_siplah }}</span>
              <span v-else-if="honor" class="lencana bg-biru/10 text-biru dark:bg-blue-400/15 dark:text-blue-300"><Ikon :nama="JENIS_HONOR[b.jenis_honor]?.ikon || 'Wallet'" :ukuran="12" /> {{ JENIS_HONOR[b.jenis_honor]?.label }}</span>
              <span class="lencana bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"><Ikon nama="Layers" :ukuran="12" /> {{ KATEGORI_LABEL[b.kategori] }}</span>
            </div>
            <h1 class="mt-1.5 text-lg font-extrabold leading-snug sm:text-xl">{{ b.nama_pekerjaan }}
              <button type="button" class="kembali ml-1 inline-grid h-7 w-7 place-items-center rounded-lg align-middle" title="Salin nama pekerjaan" @click="salinTeks(b.nama_pekerjaan, 'Nama pekerjaan disalin.')"><Ikon nama="Copy" :ukuran="15" /></button>
            </h1>
            <p class="text-sm text-slate-500">{{ honor ? `${(b.penerima || []).length === 1 ? b.penerima[0].nama : `${(b.penerima || []).length} penerima`} · ${b.tempat || ''}` : `${b.rekanan?.nama_usaha || '—'} · ${b.rekanan?.status_pkp ? 'PKP' : 'Non-PKP'}` }}</p>
          </div>
          <div class="flex w-full items-baseline justify-between gap-2 border-t border-white/30 pt-2 sm:block sm:w-auto sm:border-0 sm:pt-0 sm:text-right"><p class="text-xs text-slate-500">Jumlah{{ admin ? ' (termasuk biaya admin)' : '' }}</p><p class="angka text-xl font-extrabold">{{ rupiah(jumlahKeluar(b)) }}</p></div>
        </div>
        <div class="p-4 sm:p-5">
        <div class="flex flex-wrap gap-2">
          <button class="tombol-utama w-full sm:w-auto" @click="paket = { hanya: null }"><Ikon nama="ScanEye" :ukuran="17" /> Preview Paket SPJ</button>
          <button class="tombol w-full bg-emerald-600 text-white hover:bg-emerald-700 sm:w-auto" title="Dokumen SIBOS + PDF SIPLah + lampiran + arsip Drive dicetak sekaligus" @click="paket = { hanya: null, semua: true }"><Ikon nama="PrinterCheck" :ukuran="17" /> Cetak Semua</button>
          <button class="tombol-garis" @click="bukaWa = true"><Ikon nama="MessageCircle" :ukuran="17" class="text-emerald-600" /> WhatsApp</button>
          <button class="tombol-garis" :disabled="bukaFolder" title="Buka folder Drive transaksi ini" @click="folderDrive"><Ikon :nama="bukaFolder ? 'RefreshCw' : 'FolderOpen'" :ukuran="17" :class="['text-amber-500', bukaFolder && 'animate-spin']" /> Folder Drive</button>
          <template v-if="auth.bisa('belanja')">
            <RouterLink :to="ubahKe" class="tombol-garis"><Ikon nama="Pencil" :ukuran="17" class="text-biru" /> Ubah</RouterLink>
            <RouterLink v-if="pindahKe" :to="pindahKe" class="tombol-garis"><Ikon nama="ArrowLeftRight" :ukuran="17" class="text-violet-600 dark:text-violet-300" /> Pindah ke {{ honor ? 'Belanja' : 'Honor & Transpor' }}</RouterLink>
            <button v-if="bisaPecah" class="tombol-garis" :disabled="sibuk === 'pecah'" @click="pecah"><Ikon :nama="sibuk === 'pecah' ? 'RefreshCw' : 'Split'" :ukuran="17" :class="['text-sky-600 dark:text-sky-300', sibuk === 'pecah' && 'animate-spin']" /> Pecah per {{ satuanPecah }}</button>
            <button v-if="pecahan.length > 1" class="tombol-garis" :disabled="sibuk === 'pecah'" @click="gabungkan"><Ikon :nama="sibuk === 'pecah' ? 'RefreshCw' : 'Combine'" :ukuran="17" :class="['text-sky-600 dark:text-sky-300', sibuk === 'pecah' && 'animate-spin']" /> Gabungkan {{ pecahan.length }} bagian</button>
            <button v-if="auth.isAdmin" class="tombol text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40" @click="hapus"><Ikon nama="Trash2" :ukuran="17" /> <span class="hidden sm:inline">Hapus</span></button>
          </template>
        </div>
        <!-- Langkah -->
        <ol class="mt-5 flex items-start" aria-label="Tahap proses transaksi">
          <li v-for="(l, i) in langkah" :key="l.judul" class="relative flex min-w-0 flex-1 flex-col items-center gap-1 text-center">
            <!-- garis penghubung ke tahap berikutnya -->
            <span v-if="i < langkah.length - 1" class="absolute left-1/2 top-[1.05rem] h-1 w-full -translate-y-1/2 rounded-full bg-slate-200 dark:bg-slate-700" aria-hidden="true">
              <span :class="['block h-full rounded-full transition-all', WARNA_LANGKAH[langkah[i + 1].warna].garis]" :style="{ width: l.tgl && langkah[i + 1].tgl ? '100%' : l.tgl ? '35%' : '0%' }" />
            </span>
            <span :class="['relative z-10 grid h-9 w-9 place-items-center rounded-full ring-4 ring-white/90 dark:ring-[#1a2535]', l.tgl ? `${WARNA_LANGKAH[l.warna].isi} shadow-md` : 'border-2 border-dashed border-slate-300 bg-white text-slate-400 dark:border-slate-600 dark:bg-slate-900']">
              <Ikon :nama="l.ikon" :ukuran="17" />
              <span v-if="l.tgl" class="absolute -bottom-0.5 -right-0.5 grid h-4 w-4 place-items-center rounded-full bg-white text-emerald-600 ring-1 ring-emerald-200 dark:bg-slate-900"><Ikon nama="Check" :ukuran="10" /></span>
            </span>
            <span :class="['text-xs font-semibold', l.tgl ? WARNA_LANGKAH[l.warna].teks : 'text-slate-500']">{{ l.judul }}</span>
            <span class="text-[11px] leading-tight text-slate-500">{{ l.tgl && l.tgl !== 'ok' ? tanggalPendek(l.tgl) : l.ket || (l.tgl ? '✓' : '—') }}</span>
          </li>
        </ol>
        <p v-if="b.catatan" class="mt-5 flex items-start gap-2 rounded-xl bg-violet-50 p-3 text-sm leading-relaxed text-violet-950 dark:bg-violet-950/30 dark:text-violet-100"><Ikon nama="NotebookPen" :ukuran="17" class="mt-0.5 shrink-0 text-violet-600 dark:text-violet-300" /><span class="min-w-0 whitespace-pre-line break-words">{{ b.catatan }}</span></p>
        </div>
      </div>

      <div class="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div class="min-w-0 space-y-5">
          <div v-if="!kodeKegiatanTransaksi(b).length" class="flex flex-wrap items-center gap-2 rounded-2xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-100">
            <Ikon nama="TriangleAlert" :ukuran="18" class="shrink-0" />
            <span class="min-w-0 flex-1">Belum dikaitkan ke uraian RKAS, jadi <b>Standar (SNP)</b> dan <b>Komponen BOSP</b> di sampul &amp; kwitansi masih kosong.</span>
            <RouterLink v-if="auth.bisa('belanja') && honor" :to="`/belanja/honor/ubah/${b.id}`" class="tombol bg-amber-500 px-3 py-1.5 text-white hover:bg-amber-600"><Ikon nama="Link" :ukuran="15" /> Kaitkan</RouterLink>
            <button v-else-if="auth.bisa('belanja') && (b.item || []).length" type="button" class="tombol bg-amber-500 px-3 py-1.5 text-white hover:bg-amber-600" @click="bukaKaitan()"><Ikon nama="Link" :ukuran="15" /> Kaitkan</button>
          </div>
          <!-- Item / penerima -->
          <section class="kartu p-4 sm:p-5">
            <h2 class="judul-bagian mb-3 "><span class="grid h-8 w-8 place-items-center rounded-lg ikon-chip"><Ikon :nama="honor ? 'Users' : 'Package'" :ukuran="17" /></span> {{ honor ? 'Penerima' : 'Item' }}</h2>
            <div v-if="honor" class="divide-y divide-slate-100 dark:divide-slate-800">
              <div v-for="(p, i) in b.penerima" :key="i" class="flex items-start gap-3 py-2.5">
                <span class="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-slate-100 text-xs font-bold dark:bg-slate-800">{{ i + 1 }}</span>
                <div class="min-w-0 flex-1"><p class="font-semibold">{{ p.nama }}</p><p class="text-xs text-slate-500">{{ [p.golongan, p.jabatan, p.instansi].filter(Boolean).join(' · ') }} · {{ p.volume }} {{ p.satuan }} × {{ rupiah(p.besaran) }}</p></div>
                <div class="text-right text-sm"><p class="angka font-bold">{{ rupiah(p.bruto) }}</p><p v-if="p.pph21" class="angka text-xs text-slate-500">PPh {{ rupiah(p.pph21) }}</p></div>
              </div>
            </div>
            <div v-if="honor && skHonor.length" class="mt-3 rounded-xl border border-amber-200 bg-amber-50/60 p-3 dark:border-amber-900 dark:bg-amber-950/20">
              <p class="mb-2 flex items-center gap-2 text-sm font-bold"><Ikon nama="FileBadge" :ukuran="16" class="text-amber-600" /> SK Honor / SK Penugasan (lampiran SPJ)</p>
              <div v-for="(x, i) in skHonor" :key="i" class="flex flex-wrap items-center gap-2 py-1 text-sm">
                <span class="min-w-0 flex-1"><b>{{ x.nama }}</b> <span class="kode text-xs text-slate-500">{{ x.nomor || 'nomor SK belum diisi' }}<template v-if="x.tanggal"> · {{ tanggalPendek(x.tanggal) }}</template></span></span>
                <button v-if="x.berkas" type="button" class="tombol-garis bg-white px-2.5 py-1 text-xs dark:bg-slate-900" @click="lihatDrive = { berkas: x.berkas, judul: `SK Honor · ${x.nama}`, daftar: daftarSk }"><Ikon nama="ScanEye" :ukuran="14" class="text-biru" /> Preview SK</button>
                <RouterLink v-else to="/pegawai" class="lencana bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300"><Ikon nama="Upload" :ukuran="12" /> SK belum diunggah</RouterLink>
              </div>
            </div>
            <div v-else-if="!honor" class="divide-y divide-slate-100 dark:divide-slate-800">
              <div v-for="(it, i) in b.item" :key="it.id" class="flex items-start gap-3 py-2.5">
                <span class="grid h-8 w-8 shrink-0 place-items-center rounded-lg ikon-chip"><Ikon :nama="it.jenis === 'jasa' ? 'Wrench' : it.jenis === 'konsumsi' ? 'UtensilsCrossed' : 'Package'" :ukuran="15" /></span>
                <div class="min-w-0 flex-1"><p class="font-semibold leading-snug">{{ it.nama }}</p>
                  <p class="angka text-xs text-slate-500">{{ it.volume }} {{ it.satuan }} × {{ rupiah(it.harga) }}</p>
                  <p v-if="belumKait.some((x) => x.i === i)" class="mt-0.5"><button v-if="auth.bisa('belanja')" type="button" class="lencana bg-amber-100 text-amber-800 hover:bg-amber-200 dark:bg-amber-900/40 dark:text-amber-200" @click="bukaKaitan(i)"><Ikon nama="Link" :ukuran="12" /> Belum dikaitkan — kaitkan ke RKAS</button><span v-else class="text-[11px] text-amber-600">Belum dikaitkan ke RKAS</span></p>
                  <p v-else class="flex items-center gap-1"><span class="kode min-w-0 truncate text-[11px] text-slate-500">{{ it.kode_kegiatan }} · {{ it.kode_rekening }} · {{ it.uraian_rkas }}</span>
                    <button v-if="auth.bisa('belanja')" type="button" class="shrink-0 text-slate-400 hover:text-biru" title="Ubah kaitan RKAS" :aria-label="`Ubah kaitan RKAS ${it.nama}`" @click="bukaKaitan(i)"><Ikon nama="Pencil" :ukuran="12" /></button></p></div>
                <b class="angka">{{ rupiah(it.jumlah) }}</b>
              </div>
            </div>
            <div class="mt-3 space-y-1.5 border-t border-slate-100 pt-3 text-sm dark:border-slate-800">
              <p class="flex flex-wrap items-start justify-between gap-2 text-xs">
                <span class="min-w-0"><span v-for="g in kelompokRekening(b.item)" :key="g.kunci" class="block"><span class="kode">{{ g.kunci }}</span> <span class="text-slate-500">{{ namaRek(g.kode_rekening) }}</span></span></span>
                <span :class="['lencana', bnuTransaksi ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300' : 'bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-200']"><Ikon nama="BookOpenText" :ukuran="12" /> {{ bnuTransaksi || 'BNU belum diisi' }}</span>
              </p>
              <p v-for="p in b.pajak || []" :key="p.kunci || p.jenis" class="flex justify-between gap-2 text-xs"><span class="text-slate-500">{{ p.jenis }} <template v-if="p.tarif">({{ p.tarif }}%)</template> — {{ p.ket }}
                <span v-if="p.cara === 'mitra'" class="lencana ml-1 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300"><Ikon nama="BadgeCheck" :ukuran="11" /> Dibayar SIPLah {{ tanggalPendek(b.tgl_invoice || b.tgl_lunas) }} · bukti invoice</span></span><span class="angka shrink-0">{{ rupiah(p.nilai) }}</span></p>
            </div>
            <div v-for="g in gabung" :key="g.bnu" class="mt-3 flex gap-2 rounded-xl bg-blue-50 p-3 text-xs text-blue-900 dark:bg-blue-950/40 dark:text-blue-200">
              <Ikon nama="Link" :ukuran="15" /> {{ g.bnu }} digabung dengan {{ g.dari.size - 1 }} transaksi lain dalam satu kwitansi besar ({{ rupiah(g.baris.reduce((s, x) => s + x.jumlah, 0)) }}).
            </div>
          </section>

          <!-- Dokumen -->
          <section class="kartu p-4 sm:p-5">
            <div class="mb-3 flex items-center gap-2">
              <h2 class="judul-bagian flex-1 "><span class="grid h-8 w-8 place-items-center rounded-lg ikon-chip-tosca"><Ikon nama="FileStack" :ukuran="17" /></span> Dokumen ({{ dokumen.length + skHonor.length }})</h2>
              <button class="tombol-garis py-2" @click="paket = { hanya: null }"><Ikon nama="ScanEye" :ukuran="16" class="text-biru" /> Paket</button>
            </div>
            <div class="grid gap-2 sm:grid-cols-2">
              <button v-for="d in dokumen" :key="d.kunci" type="button" class="flex items-center gap-3 rounded-xl border border-slate-200 p-3 text-left transition hover:border-biru dark:border-slate-700" @click="paket = { hanya: [d.kunci] }">
                <span class="grid h-9 w-9 shrink-0 place-items-center rounded-lg ikon-chip"><Ikon :nama="d.ikon" :ukuran="17" /></span>
                <span class="min-w-0 flex-1"><b class="block truncate text-sm">{{ d.judul }}</b><span class="kode block truncate text-[11px] text-slate-500">{{ nomorDok(d.kunci) || (DOKUMEN[d.kunci]?.mendatar ? 'Kertas mendatar' : 'F4 tegak') }}</span></span>
                <Ikon nama="ScanEye" :ukuran="16" class="text-slate-400" />
              </button>
              <!-- SK Honor penerima (berkas Drive dari Data Pegawai) -->
              <button v-for="(x, i) in skHonor" :key="`sk${i}`" type="button" :disabled="!x.berkas" @click="x.berkas && (lihatDrive = { berkas: x.berkas, judul: `SK Honor · ${x.nama}`, daftar: daftarSk })"
                      :class="['flex items-center gap-3 rounded-xl border p-3 text-left transition', x.berkas ? 'border-amber-200 bg-amber-50/50 hover:border-amber-400 dark:border-amber-900 dark:bg-amber-950/20' : 'border-rose-200 bg-rose-50/50 dark:border-rose-900 dark:bg-rose-950/20']">
                <span class="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300"><Ikon nama="FileBadge" :ukuran="17" /></span>
                <span class="min-w-0 flex-1"><b class="block truncate text-sm">SK Honor · {{ x.nama }}</b><span class="kode block truncate text-[11px] text-slate-500">{{ x.berkas ? x.nomor || 'Berkas Drive' : 'Belum diunggah di Data Pegawai' }}</span></span>
                <Ikon :nama="x.berkas ? 'ScanEye' : 'FileX'" :ukuran="16" :class="x.berkas ? 'text-amber-600' : 'text-rose-500'" />
              </button>
            </div>
            <p v-if="skHonor.length" class="mt-2 text-xs text-slate-500">SK Honor berupa berkas PDF di Drive: buka lewat Preview lalu cetak, dan selipkan setelah Daftar Penerimaan Honor.</p>
            <p v-if="siplah" class="mt-3 text-xs text-slate-500">Surat pesanan, BAST dan invoice SIPLah memakai dokumen dari mitra — unggah PDF-nya di bawah.</p>
            <!-- Banyak penerima honor/transpor → berkas Multi-Transaksi CMS Bank Sulselbar -->
            <div v-if="(b.penerima || []).length && b.cara_bayar !== 'tunai'" class="mt-3">
              <PanelMultiTransaksi :f="b" :penerima="b.penerima" :bahan="bahan" :daftar-belanja="belanja.daftar" :id-ubah="b.id" @ubah="simpanMulti" />
            </div>
          </section>

          <!-- PDF SIPLah -->
          <section v-if="siplah" class="kartu p-4 sm:p-5">
            <h2 class="judul-bagian mb-3 "><span class="grid h-8 w-8 place-items-center rounded-lg ikon-chip-kuning"><Ikon nama="ShoppingBag" :ukuran="17" /></span> Dokumen mitra SIPLah</h2>
            <p class="mb-2 text-xs text-slate-500">SP {{ b.siplah?.nomor_sp || '—' }} · BAST {{ b.siplah?.nomor_bast || '—' }} · Invoice {{ b.siplah?.nomor_invoice || '—' }}</p>
            <label v-if="auth.bisa('belanja')" class="tombol-garis mb-2 h-auto w-full cursor-pointer flex-wrap justify-center whitespace-normal py-2 text-center text-sm leading-tight"><Ikon :nama="sibuk === 'arsip:banyak' ? 'RefreshCw' : 'Files'" :ukuran="15" :class="['shrink-0 text-biru', sibuk === 'arsip:banyak' && 'animate-spin']" /> <span>Unggah beberapa PDF sekaligus <span class="block text-[11px] font-normal text-slate-500">dikenali otomatis · boleh bertahap · dokumen sama diganti</span></span>
              <input type="file" accept="application/pdf" multiple class="sr-only" :disabled="!!sibuk" @change="unggahBanyakSiplah" /></label>
            <ul class="grid gap-1.5 sm:grid-cols-2">
              <li v-for="d in DOKUMEN_SIPLAH" :key="d.kunci" class="flex items-center gap-2 rounded-xl border border-slate-200 p-2 text-sm dark:border-slate-700">
                <Ikon :nama="b.siplah?.berkas?.[d.kunci] || tautSiplah(d.kunci).length ? 'CircleCheck' : d.ikon" :ukuran="16" :class="b.siplah?.berkas?.[d.kunci] || tautSiplah(d.kunci).length ? 'text-emerald-500' : 'text-slate-400'" />
                <span class="min-w-0 flex-1"><span class="block truncate">{{ d.judul }}</span><span v-if="tautSiplah(d.kunci).length" class="block truncate text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">dari {{ [...new Set(tautSiplah(d.kunci).map((x) => LABEL_SUMBER[x.sumber]))].join(' & ') }}</span></span>
                <button v-for="x in tautSiplah(d.kunci)" :key="x.id" class="text-biru" :aria-label="`Preview ${x.nama}`" :title="x.nama" @click="pratinjauArsip(x, d.judul)"><Ikon nama="ScanEye" :ukuran="16" /></button>
                <button v-if="b.siplah?.berkas?.[d.kunci]" class="text-biru" :aria-label="`Preview ${d.judul}`" title="Preview" @click="pratinjauArsip(b.siplah.berkas[d.kunci], d.judul)"><Ikon nama="ScanEye" :ukuran="16" /></button>
                <a v-if="b.siplah?.berkas?.[d.kunci]" :href="b.siplah.berkas[d.kunci].tautan" target="_blank" rel="noopener" class="text-biru" :aria-label="`Buka ${d.judul}`"><Ikon nama="ExternalLink" :ukuran="15" /></a>
                <button v-if="auth.bisa('belanja') && b.siplah?.berkas?.[d.kunci]" class="text-amber-500" title="Ganti PDF (berkas lama dibuang ke Sampah Drive)" :aria-label="`Ganti ${d.judul}`" :disabled="sibuk === `arsip:${d.kunci}`" @click="pilihArsip('siplah', d.kunci)"><Ikon :nama="sibuk === `arsip:${d.kunci}` ? 'RefreshCw' : 'RefreshCcw'" :ukuran="15" :class="sibuk === `arsip:${d.kunci}` && 'animate-spin'" /></button>
                <button v-if="auth.bisa('belanja') && b.siplah?.berkas?.[d.kunci]" class="text-rose-500" :aria-label="`Lepas ${d.judul}`" @click="lepas('siplah', d.kunci, b.siplah.berkas[d.kunci])"><Ikon nama="X" :ukuran="15" /></button>
                <button v-else-if="auth.bisa('belanja') && !tautSiplah(d.kunci).length" class="tombol-garis px-2 py-1 text-xs" :disabled="sibuk === `arsip:${d.kunci}`" @click="pilihArsip('siplah', d.kunci)"><Ikon :nama="sibuk === `arsip:${d.kunci}` ? 'RefreshCw' : 'Upload'" :ukuran="13" :class="sibuk === `arsip:${d.kunci}` && 'animate-spin'" /> PDF</button>
              </li>
            </ul>
          </section>


          <!-- Foto -->
          <section class="kartu p-4 sm:p-5">
            <div class="mb-3 flex items-center gap-2">
              <h2 class="judul-bagian flex-1 "><span class="grid h-8 w-8 place-items-center rounded-lg ikon-chip-kuning"><Ikon nama="Image" :ukuran="17" /></span> Foto dokumentasi ({{ fotoDok.length }})</h2>
              <template v-if="auth.bisa('belanja')">
                <input ref="masukanFoto" type="file" accept="image/*" multiple class="hidden" @change="pilihFoto" />
                <button class="tombol-utama py-2" :disabled="sibuk === 'foto'" @click="masukanFoto.click()"><Ikon :nama="sibuk === 'foto' ? 'RefreshCw' : 'Camera'" :ukuran="16" :class="sibuk === 'foto' && 'animate-spin'" /> Tambah</button>
              </template>
            </div>
            <div v-if="!fotoDok.length" class="rounded-xl border-2 border-dashed border-slate-200 p-6 text-center text-sm text-slate-500 dark:border-slate-700">Belum ada foto. Foto diperkecil otomatis, tampil di lampiran cetak, dan aslinya diarsipkan ke Drive.</div>
            <div v-else class="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <figure v-for="(f, i) in fotoDok" :key="f.id" :data-foto-id="f.id"
                      :class="['relative overflow-hidden rounded-xl border transition', seret === f.id ? 'scale-[0.97] border-biru opacity-70 ring-2 ring-biru' : 'border-slate-200 dark:border-slate-700']">
                <img :src="f.data" :alt="f.keterangan || `Foto ${i + 1}`" class="aspect-[4/3] w-full select-none object-cover" draggable="false" />
                <span class="absolute left-1.5 top-1.5 grid h-6 min-w-6 place-items-center rounded-md bg-black/55 px-1.5 text-xs font-bold text-white">{{ i + 1 }}</span>
                <button v-if="auth.bisa('belanja') && foto.length > 1" type="button" class="absolute right-1.5 top-1.5 grid h-8 w-8 cursor-grab touch-none place-items-center rounded-lg bg-white/90 text-slate-700 shadow active:cursor-grabbing"
                        title="Tahan lalu seret untuk memindah urutan" :aria-label="`Seret foto ${i + 1}`" @pointerdown="mulaiSeret($event, f)"><Ikon nama="GripVertical" :ukuran="17" /></button>
                <figcaption class="space-y-1.5 p-2">
                  <input v-if="auth.bisa('belanja')" v-model="f.keterangan" class="masukan px-2 py-1.5 text-xs" placeholder="Keterangan foto" @change="simpanKet(f)" />
                  <p v-else class="text-xs">{{ f.keterangan }}</p>
                  <div v-if="auth.bisa('belanja')" class="flex items-center gap-1">
                    <button class="tombol px-1.5 py-1" :aria-label="`Geser foto ${i + 1} ke kiri`" @click="geserFoto(i, -1)"><Ikon nama="ChevronLeft" :ukuran="15" /></button>
                    <button class="tombol px-1.5 py-1" :aria-label="`Geser foto ${i + 1} ke kanan`" @click="geserFoto(i, 1)"><Ikon nama="ChevronRight" :ukuran="15" /></button>
                    <a v-if="f.tautan" :href="f.tautan" target="_blank" rel="noopener" class="tombol px-1.5 py-1 text-biru" aria-label="Buka arsip Drive"><Ikon nama="ExternalLink" :ukuran="15" /></a>
                    <button class="tombol ml-auto px-1.5 py-1 text-rose-600" :aria-label="`Hapus foto ${i + 1}`" @click="buangFoto(f)"><Ikon nama="Trash2" :ukuran="15" /></button>
                  </div>
                </figcaption>
              </figure>
            </div>
          </section>
          <!-- Nota/kuitansi toko (Gelombang 3 no. 24) -->
          <section v-if="!honor" class="kartu p-4 sm:p-5">
            <div class="mb-3 flex items-center gap-2">
              <h2 class="judul-bagian flex-1 "><span class="grid h-8 w-8 place-items-center rounded-lg ikon-chip-tosca"><Ikon nama="ReceiptText" :ukuran="17" /></span> Foto nota/kuitansi ({{ fotoNota.length }})</h2>
              <template v-if="auth.bisa('belanja')">
                <input ref="masukanNota" type="file" accept="image/*" multiple class="hidden" @change="pilihNota" />
                <button class="tombol-garis py-2" :disabled="sibuk === 'nota'" @click="masukanNota.click()"><Ikon :nama="sibuk === 'nota' ? 'RefreshCw' : 'Camera'" :ukuran="16" :class="sibuk === 'nota' && 'animate-spin'" /> Foto nota</button>
              </template>
            </div>
            <p v-if="!fotoNota.length" class="text-sm text-slate-500">Foto nota/struk toko tidak perlu ditempel lagi: unggah fotonya, SIBOS menyusun lembar <b>Lampiran Nota/Kuitansi</b> di Paket SPJ{{ b.dokumen?.lampiran_nota ? '' : ' (centang dokumennya di formulir langkah 4)' }}.</p>
            <div v-else class="grid grid-cols-3 gap-2 sm:grid-cols-4">
              <figure v-for="f in fotoNota" :key="f.id" class="relative overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700">
                <img :src="f.data" alt="Nota" class="aspect-[3/4] w-full object-cover" />
                <button v-if="auth.bisa('belanja')" class="absolute right-1 top-1 grid h-7 w-7 place-items-center rounded-lg bg-white/90 text-rose-600 shadow" aria-label="Hapus foto nota" @click="buangFoto(f)"><Ikon nama="Trash2" :ukuran="14" /></button>
              </figure>
            </div>
          </section>
        </div>

        <aside class="min-w-0 space-y-5">
          <!-- Pembiayaan & pembayaran (Gelombang 3 no. 25, 32, 34, 45, 56) -->
          <section class="kartu p-4 sm:p-5">
            <h2 class="judul-bagian mb-3 "><span class="grid h-8 w-8 place-items-center rounded-lg ikon-chip-kuning"><Ikon nama="Landmark" :ukuran="17" /></span> Pembayaran</h2>
            <div class="mb-3 flex flex-wrap gap-1.5">
              <span class="lencana bg-lime-50 text-lime-800 dark:bg-lime-950/40 dark:text-lime-300"><Ikon nama="PiggyBank" :ukuran="12" /> {{ namaSumberDana(b.sumber_dana) }}</span>
              <span class="lencana bg-blue-50 text-biru dark:bg-blue-950/40 dark:text-blue-300"><Ikon nama="Layers" :ukuran="12" /> Tahap {{ tahapTransaksi(b) }}</span>
              <span class="lencana bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"><Ikon :nama="CARA_BAYAR[b.cara_bayar || 'bank'].ikon" :ukuran="12" /> {{ CARA_BAYAR[b.cara_bayar || 'bank'].label }}</span>
            </div>
            <ul class="space-y-1.5 text-sm">
              <li v-for="x in bayar" :key="x.ke" class="flex items-center justify-between gap-2"><span class="text-slate-500">{{ x.judul }}<template v-if="x.tanggal"> · {{ tanggalPendek(x.tanggal) }}</template></span><b class="angka">{{ rupiah(x.nilai) }}</b></li>
              <li v-if="potong" class="flex justify-between gap-2 text-xs"><span class="text-slate-500">Pajak dipotong/dipungut</span><span class="angka">− {{ rupiah(potong) }}</span></li>
              <li v-if="pajakTitip" class="flex justify-between gap-2 text-xs"><span class="text-violet-600">Pajak dititip rekanan (dibayar lewat Kantor Pos/mobile banking)</span><span class="angka">{{ rupiah(pajakTitip) }}</span></li>
              <li v-if="(b.pajak || []).length && ['siplah', 'luar'].includes(b.cara_pajak)" class="text-xs text-violet-600">Pajak: {{ labelAsal(asalDariCara(b.cara_pajak)) }} — tidak dipotong dari pembayaran</li>
              <li v-if="b.perantara?.ada" class="flex items-start gap-1.5 rounded-lg bg-amber-50 p-2 text-xs text-amber-900 dark:bg-amber-950/30 dark:text-amber-200"><Ikon nama="HandCoins" :ukuran="14" class="mt-0.5 shrink-0" /><span>Dibayar melalui perantara <b>{{ b.perantara.nama }}</b><template v-if="b.perantara.jabatan"> ({{ b.perantara.jabatan }})</template><template v-if="b.perantara.no_rekening"> · transfer ke {{ b.perantara.bank }} {{ b.perantara.no_rekening }}</template> — perantara menandatangani kwitansi.</span></li>
              <li v-if="b.ongkir?.ada && b.ongkir.nilai" class="flex justify-between gap-2 text-xs"><span class="text-slate-500">Biaya pengiriman{{ b.ongkir.ditanggung === 'sekolah' ? '' : ' (ditanggung toko)' }}</span><span class="angka">{{ b.ongkir.ditanggung === 'sekolah' ? '+ ' : '' }}{{ rupiah(Number(b.ongkir.nilai) || 0) }}</span></li>
              <li v-if="admin" class="flex justify-between gap-2 text-xs"><span class="text-slate-500">Biaya admin</span><span class="angka">+ {{ rupiah(admin) }}</span></li>
              <li v-if="potong || admin || ongkir" class="flex justify-between gap-2 border-t border-slate-100 pt-1.5 dark:border-slate-800"><span class="font-semibold">Terdebit dari rekening</span><b class="angka">{{ rupiah((b.total || 0) + ongkir - potong + admin) }}</b></li>
            </ul>
            <p v-if="b.cara_bayar !== 'tunai'" :class="['mt-2 flex items-center gap-1.5 text-xs font-semibold', (b.arsip?.bukti_transfer || []).length >= bayar.length ? 'text-emerald-600' : 'text-amber-600']">
              <Ikon :nama="(b.arsip?.bukti_transfer || []).length >= bayar.length ? 'CircleCheck' : 'CircleAlert'" :ukuran="14" /> Bukti transfer CMS {{ (b.arsip?.bukti_transfer || []).length }}/{{ bayar.length }} diunggah (bagian Arsip)</p>
            <div v-if="(b.pajak || []).length" class="mt-3 border-t border-slate-100 pt-3 dark:border-slate-800">
              <p class="mb-1.5 text-xs font-semibold text-slate-500">Pajak & setoran</p>
              <p v-if="b.status !== 'lunas'" class="text-xs text-slate-500">Menjadi tagihan setelah transaksi lunas.</p>
              <div v-for="p in pajakSaya" :key="p.id" class="flex flex-wrap items-center gap-1.5 py-1 text-xs">
                <span :class="['lencana', WARNA_PAJAK[p.jenis]]">{{ p.jenis }}</span><b class="angka">{{ rupiah(p.nilai) }}</b><span :class="['lencana', KET_PAJAK[p.kelompok][1]]">{{ KET_PAJAK[p.kelompok][0] }}</span>
                <span v-if="p.tgl_setor" class="text-slate-500">{{ tanggalPendek(p.tgl_setor) }}</span><TombolSalin v-if="p.ntpn" :teks="p.ntpn" nama="NTPN" />
              </div>
              <div v-if="Object.values(dokPajak).some((d) => d.length)" class="mt-1 flex flex-wrap gap-1.5">
                <template v-for="(d, j) in dokPajak" :key="j"><button v-for="x in d" :key="x.id" type="button" class="tombol-garis px-2 py-0.5 text-xs" :title="x.nama" @click="pratinjauArsip(x, JENIS_DOK_PAJAK[j].label)"><Ikon nama="ScanEye" :ukuran="13" class="text-biru" /> {{ JENIS_DOK_PAJAK[j].label }}</button></template>
              </div>
              <RouterLink v-if="perluSetor.length && auth.bisa('belanja')" :to="{ path: '/pajak/terutang', query: { transaksi: b.id, catat: 1 } }" :class="['mt-2 w-full justify-center py-2 text-sm', perluSetor.some((p) => p.kelompok === 'belum') ? 'tombol-utama' : 'tombol bg-amber-500 text-white hover:bg-amber-600']"><Ikon nama="Landmark" :ukuran="16" /> {{ perluSetor.some((p) => p.kelompok === 'belum') ? 'Catat setoran pajak' : 'Lengkapi bukti setor' }}</RouterLink>
            </div>
          </section>

          <!-- Kelengkapan -->
          <section class="kartu p-4 sm:p-5">
            <div class="mb-3 flex items-center gap-3">
              <span :class="['grid h-12 w-12 place-items-center rounded-2xl text-sm font-extrabold', persen === 100 ? 'ikon-chip-sukses' : persen >= 60 ? 'ikon-chip' : 'ikon-chip-peringatan']">{{ persen }}%</span>
              <div><h2 class="judul-bagian">Kelengkapan</h2><p class="text-xs text-slate-500">{{ cek.filter((c) => c.ok).length }} dari {{ cek.length }} terpenuhi</p></div>
            </div>
            <ul class="space-y-2">
              <li v-for="c in cek" :key="c.kunci" class="flex items-start gap-2 text-sm">
                <Ikon :nama="c.ok ? 'CircleCheck' : 'CircleAlert'" :ukuran="17" :class="c.ok ? 'text-emerald-500' : 'text-amber-500'" />
                <span :class="c.ok ? '' : 'font-semibold'">{{ c.judul }}<span v-if="c.ket" class="font-normal text-slate-500"> · {{ c.ket }}</span></span>
              </li>
            </ul>
          </section>

          <input ref="masukanArsip" type="file" accept="application/pdf,image/*" :multiple="targetArsip?.kelompok === 'arsip'" class="hidden" @change="unggah" />
          <!-- Arsip ke Drive: tombol membuka daftar jenis dokumen; di sini hanya tampil yang sudah diunggah -->
          <section class="kartu p-4 sm:p-5">
            <h2 class="judul-bagian mb-1"><span class="grid h-8 w-8 place-items-center rounded-lg ikon-chip-tosca"><Ikon nama="Archive" :ukuran="17" /></span> Arsip ke Drive<span v-if="jumlahArsip" class="lencana ml-auto bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">{{ jumlahArsip }} berkas</span></h2>
            <p class="mb-3 text-xs text-slate-500">Pindaian dokumen bertanda tangan & nota asli, tersimpan di Drive SIBOS/{{ b.tahun }}/…/SPJ.</p>
            <button v-if="auth.bisa('belanja')" type="button" class="tombol-utama w-full justify-center" @click="bukaArsip = true"><Ikon nama="CloudUpload" :ukuran="17" /> Arsip ke Drive</button>
            <div v-for="a in arsipTerisi" :key="a.kunci" class="mt-2.5 rounded-xl border border-emerald-100 bg-emerald-50/40 p-2.5 dark:border-emerald-900/50 dark:bg-emerald-950/20">
              <p class="flex items-center gap-2 text-sm font-semibold"><Ikon :nama="a.ikon" :ukuran="15" class="text-emerald-600" /> <span class="min-w-0 flex-1 truncate">{{ a.judul }}</span><span class="text-[11px] font-normal text-slate-500">{{ berkasArsip(a.kunci).length }}</span></p>
              <div v-for="(x, i) in berkasArsip(a.kunci)" :key="i" class="mt-1 flex items-center gap-2 pl-6 text-xs">
                <button type="button" class="min-w-0 flex-1 truncate text-left text-biru hover:underline" title="Preview" @click="pratinjauArsip(x, a.judul)"><Ikon nama="ScanEye" :ukuran="13" class="inline" /> {{ x.nama }}</button>
                <span v-if="x.sumber" class="lencana shrink-0 bg-sky-50 text-sky-700 dark:bg-sky-950/40 dark:text-sky-300">{{ LABEL_SUMBER[x.sumber] }}</span>
                <a :href="x.tautan" target="_blank" rel="noopener" class="text-slate-400 hover:text-biru" :aria-label="`Buka ${x.nama} di Drive`"><Ikon nama="ExternalLink" :ukuran="13" /></a>
                <button v-if="auth.bisa('belanja')" type="button" class="text-slate-400 hover:text-rose-600" :disabled="sibuk === 'lepas'" :aria-label="`Lepas ${x.nama}`" title="Lepas dari transaksi" @click="lepas(x.sumber || 'arsip', x.sumber ? x.kunci : a.kunci, x)"><Ikon nama="X" :ukuran="14" /></button>
              </div>
            </div>
            <p v-if="!arsipTerisi.length" class="mt-2.5 text-center text-xs text-slate-400">Belum ada berkas diarsipkan.</p>
          </section>

          <!-- Nomor -->
          <section v-if="!siplah && !honor" class="kartu p-4 sm:p-5">
            <h2 class="judul-bagian mb-3 "><span class="grid h-8 w-8 place-items-center rounded-lg ikon-chip-kuning"><Ikon nama="Hash" :ukuran="17" /></span> Nomor dokumen</h2>
            <dl class="space-y-1.5 text-xs">
              <div v-for="(info, kunci) in JENIS_NOMOR" v-show="b.nomor?.[kunci]" :key="kunci" class="flex justify-between gap-2"><dt class="text-slate-500">{{ info.singkat }}</dt><dd class="kode text-right">{{ b.nomor?.[kunci] }}</dd></div>
            </dl>
            <RouterLink to="/agenda-surat/daftar" class="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-biru"><Ikon nama="Mailbox" :ukuran="14" /> Lihat di Agenda Surat</RouterLink>
          </section>
          <p class="text-center text-[11px] text-slate-400">Tanggal lunas {{ b.tgl_lunas ? tanggalPanjang(b.tgl_lunas) : 'belum diisi' }}</p>
        </aside>
      </div>

      <!-- Popup Arsip ke Drive: semua jenis dokumen yang bisa diunggah -->
      <Laci v-if="bukaArsip" judul="Arsip ke Drive" :subjudul="b.nama_pekerjaan" ikon="CloudUpload" @tutup="bukaArsip = false">
        <div class="space-y-3 p-5">
          <div class="relative"><Ikon nama="Search" :ukuran="16" class="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input v-model="cariArsip" class="masukan pl-9" placeholder="Cari jenis dokumen…" aria-label="Cari jenis dokumen" /></div>
          <p class="text-xs text-slate-500">Unggah PDF/foto ke jenis yang sesuai. Satu jenis boleh beberapa berkas (pilih sekaligus). Dokumen pajak otomatis tertanda juga di Dokumen SIPLah dan menu Pajak.</p>
          <div v-for="a in arsipTampil" :key="a.kunci" :class="['rounded-xl border p-2.5', berkasArsip(a.kunci).length ? 'border-emerald-200 bg-emerald-50/40 dark:border-emerald-900/60 dark:bg-emerald-950/20' : 'border-slate-200 dark:border-slate-700']">
            <div class="flex items-center gap-2">
              <Ikon :nama="a.ikon" :ukuran="16" :class="berkasArsip(a.kunci).length ? 'text-emerald-500' : 'text-biru'" />
              <span class="min-w-0 flex-1 text-sm font-semibold">{{ a.judul }}<span v-if="a.ket" class="block text-[11px] font-normal text-slate-500">{{ a.ket }}</span></span>
              <button v-if="a.lain && !(b.arsip?.[a.kunci] || []).length" class="text-slate-400 hover:text-rose-500" :aria-label="`Hapus jenis ${a.judul}`" @click="hapusJenisArsip(a)"><Ikon nama="X" :ukuran="14" /></button>
              <button class="tombol-garis px-2 py-1 text-xs" :disabled="sibuk === `arsip:${a.kunci}`" @click="pilihArsip('arsip', a.kunci)"><Ikon :nama="sibuk === `arsip:${a.kunci}` ? 'RefreshCw' : 'Upload'" :ukuran="13" :class="sibuk === `arsip:${a.kunci}` && 'animate-spin'" /> Unggah</button>
            </div>
            <div v-for="(x, i) in berkasArsip(a.kunci)" :key="i" class="mt-1.5 flex items-center gap-2 pl-6 text-xs">
              <button type="button" class="min-w-0 flex-1 truncate text-left text-biru hover:underline" title="Preview" @click="pratinjauArsip(x, a.judul)"><Ikon nama="ScanEye" :ukuran="13" class="inline" /> {{ x.nama }}</button>
              <a :href="x.tautan" target="_blank" rel="noopener" class="text-slate-400 hover:text-biru" :aria-label="`Buka ${x.nama} di Drive`"><Ikon nama="ExternalLink" :ukuran="13" /></a>
              <span v-if="x.sumber" class="lencana shrink-0 bg-sky-50 text-sky-700 dark:bg-sky-950/40 dark:text-sky-300">{{ LABEL_SUMBER[x.sumber] }}</span>
              <button class="text-rose-500" :disabled="sibuk === 'lepas'" :aria-label="`Lepas ${x.nama}`" @click="lepas(x.sumber || 'arsip', x.sumber ? x.kunci : a.kunci, x)"><Ikon nama="X" :ukuran="14" /></button>
            </div>
          </div>
          <div class="flex gap-2 border-t border-slate-200 pt-3 dark:border-slate-700">
            <input v-model="namaArsipBaru" class="masukan flex-1 py-1.5 text-sm" placeholder="Jenis dokumen lain, mis. Sertifikat lomba" aria-label="Jenis dokumen lain" @keyup.enter="tambahJenisArsip" />
            <button class="tombol-garis px-2.5 text-xs" :disabled="!namaArsipBaru.trim()" @click="tambahJenisArsip"><Ikon nama="FilePlus2" :ukuran="14" class="text-biru" /> Tambah</button>
          </div>
        </div>
        <template #kaki><button class="tombol-utama w-full justify-center" @click="bukaArsip = false"><Ikon nama="Check" :ukuran="17" /> Selesai</button></template>
      </Laci>
      <WaTransaksi v-if="bukaWa && b" :b="b" @ubah="b = $event" @tutup="bukaWa = false" />
      <PilihItem v-if="kaitItem" :item="kaitItem.item" :harga="bahan?.harga || []" :uraian="rkas.uraian" :pakai="pakaiKait" :bulan="bulanKait"
                 :nama-rekening="namaRek" :nama-kegiatan="namaKeg" @tutup="kaitItem = null" @simpan="simpanKaitan" />
      <PratinjauDrive v-if="lihatDrive" :berkas="lihatDrive.berkas" :judul="lihatDrive.judul" :daftar="lihatDrive.daftar || []" @tutup="lihatDrive = null" />
      <PaketSpj v-if="paket && bahan" :b="b" :bahan="bahan" :foto="foto" :semua="belanja.daftar" :nama-keg="namaKeg" :nama-rek="namaRek" :hanya="paket.hanya" :lampiran-drive="daftarSk" :cetak-semua-otomatis="!!paket.semua" @tutup="paket = null" />
    </template>
  </div>
</template>
