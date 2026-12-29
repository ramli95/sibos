<script setup>
import InputAngka from '@/components/InputAngka.vue'
import InputTanggal from '@/components/InputTanggal.vue'
import { tanggalSekitar, lengkapiTanggal } from '@/utils/tanggalInput'
import { peringatanPajak, kandidatPajak, centangDariManual } from '@/utils/pajak'
import CentangPajak from '@/components/pajak/CentangPajak.vue'
import { reviuTransaksi } from '@/utils/reviuSpj'
import { PRIORITAS, KELOMPOK_TEMUAN } from '@/config/reviuSpj'
import { muatSatu } from '@/services/catatan'
import PanelPembiayaan from '@/components/belanja/PanelPembiayaan.vue'
import PanelAturDokumen from '@/components/belanja/PanelAturDokumen.vue'
import CeklisDokumen from '@/components/belanja/CeklisDokumen.vue'
import PanelMultiTransaksi from '@/components/belanja/PanelMultiTransaksi.vue'
import { KUNCI_PENDUKUNG, KELOMPOK_PENDUKUNG, KET_PENDUKUNG } from '@/utils/dokPendukung'
import Laci from '@/components/Laci.vue'
import BacaSiplah from '@/components/belanja/BacaSiplah.vue'
import { simpanRekanan } from '@/services/master'
import FormRekanan from '@/views/master/FormRekanan.vue'
import PanelPerantara from '@/components/belanja/PanelPerantara.vue'
import { modePratinjau } from '@/services/supabase'
import { unggahBerkas } from '@/services/penghubung'
import { namaFolder } from '@/services/belanja'
import { bandingkanSiplah, teksBeda, kunciItem, rincianSudahCocok, rincianPengganti, idTergantikan, tanggalSiplah, teksTanggalUbah } from '@/utils/gabungSiplah'
// Formulir belanja barang/jasa (Non-SIPLah & SIPLah). Satu formulir, boleh disimpan sebagian:
// status Draf → Dipesan → Diterima → Lunas ditentukan otomatis dari tanggal yang terisi.
import { reactive, ref, shallowRef, computed, onMounted, watch, watchEffect } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useRkas } from '@/stores/rkas'
import { useBelanja } from '@/stores/belanja'
import { useKas } from '@/stores/kas'
import { useNotifikasi } from '@/stores/notifikasi'
import { muatBahan, namaGelar } from '@/services/bahanBelanja'
import { muatBelanja, simpanBelanja, nomorGanda, rapikanBelanja } from '@/services/belanja'
import { NAMA_REKENING } from '@/services/rkas'
import { pejabatPada } from '@/services/pejabat'
import { DOKUMEN_SIPLAH } from '@/config/belanja'
import { CARA, MITRA_SIPLAH, DOKUMEN, DOKUMEN_PILIHAN, JENIS_NOMOR, BATAS, KATEGORI_LABEL, STATUS } from '@/config/belanja'
import {
  rapikanItem, totalItem, terapkanDiskon, diskonItem, kunciUraian, petaPagu, kelompokRekening, periksaUrutanTanggal, URUTAN_TANGGAL, urutanTerkunci, perkiraanPajak, statusBelanja, dokumenTransaksi,
  salin, galatPembiayaan, biayaKirim, rapikanPenerima,
  lepasTandaLuar,
} from '@/utils/belanja'
import { keBelanja } from '@/utils/alihJenis'
import { angkaBnu, bnuSemua, bnuUsulan } from '@/utils/bnu'
import { rupiah, keIso, dariIso, terbilang, tanggalPendek } from '@/utils/format'
import { hanyaAngka } from '@/utils/validasi'
import { teksPolos } from '@/utils/teksKaya'
import Ikon from '@/components/Ikon.vue'
import { konfirmasi } from '@/utils/konfirmasi'
import PilihItem from './PilihItem.vue'

const route = useRoute()
const router = useRouter()
const rkas = useRkas()
const belanja = useBelanja()
const kas = useKas()
const notif = useNotifikasi()

const idUbah = computed(() => route.params.id || null)
// Batal: tutup form tanpa menyimpan → kembali ke rincian transaksi (ubah) atau daftar (baru)
const batal = () => router.replace(idUbah.value ? `/belanja/lihat/${idUbah.value}` : '/belanja/daftar')
const bahan = ref(null)
const sebelum = shallowRef(null)
const memuat = ref(true)
const menyimpan = ref(false)
const alih = shallowRef(null) // transaksi Honor & Transpor yang sedang dipindahkan ke sini

const hariIni = keIso()
const f = reactive({
  jenis: 'pengadaan', cara: 'non_siplah', mitra_siplah: '', nama_pekerjaan: '', uraian_pembayaran: '',
  id_rekanan: null, rekanan: null, item: [], pelaksana: 'kepala_sekolah', pemeriksa: null,
  tgl_pesanan: hariIni, tgl_terima: '', tgl_proforma: '', tgl_invoice: '', tgl_lunas: '', tgl_kwitansi: '',
  waktu_serah: '', lokasi_serah: 'UPT SPF SMP Negeri 19 Makassar', persyaratan: ['Identitas penyedia', 'NPWP'],
  nomor: {}, nomor_manual: {}, bnu: {}, dokumen: Object.fromEntries(DOKUMEN_PILIHAN.map((d) => [d.kunci, d.bawaan])),
  lampiran: { baris_hadir: 30, baris_konsumsi: 50, foto_per_halaman: 4, peserta_pegawai: true },
  pembanding: [], siplah: { nomor_sp: '', nomor_bast: '', nomor_invoice: '', berkas: {} }, catatan: '', notulen: '', ba_rapat: {},
  arsip: {}, jumlah_foto: 0,
  // Gelombang 3
  sumber_dana: '', tahap: '', cara_bayar: 'bank', cara_pajak: 'potong', bermeterai: null, ttd_penyedia: null, biaya_admin: { ada: false, nilai: 2500 }, ongkir: { ada: false, nilai: 0, ditanggung: 'sekolah' }, pembayaran: { bertahap: false, panjar: 0, tgl_panjar: '' }, pajak_pilih: {},
})
// Lengkapi data lama yang belum punya isian Gelombang 3
function lengkapiBaru() {
  f.biaya_admin = { ada: false, nilai: 2500, ...(f.biaya_admin || {}) }
  f.pembayaran = { bertahap: false, panjar: 0, tgl_panjar: '', ...(f.pembayaran || {}) }
  f.pajak_pilih = { ...(f.pajak_pilih || {}) }
  f.pajak_nilai = { ...(f.pajak_nilai || {}) }
  f.lampiran = { baris_hadir: 30, baris_konsumsi: 50, foto_per_halaman: 4, peserta_pegawai: true, sopir: [], mode_terima: 'kolektif', terima_barang: [], mode_terima_barang: 'kolektif', penyerah_barang: '', konsumsi_pegawai: false, hadir_nama: [], konsumsi_nama: [], ...(f.lampiran || {}) }
  f.ongkir = { ada: false, nilai: 0, ditanggung: 'sekolah', ...(f.ongkir || {}) }
  f.perantara = { ada: false, id_pegawai: null, nama: '', nip: '', jabatan: '', bank: '', no_rekening: '', ...(f.perantara || {}) }
  f.cara_bayar ||= 'bank'; f.cara_pajak ||= 'potong'
  ambilAlihPajakManual()
}
// Pajak hasil migrasi/Asisten Pajak (pajak_manual) diubah menjadi centang + nilai di formulir,
// supaya perubahan "Pajak yang dikenakan" benar-benar tersimpan (tidak lagi memakai catatan migrasi lama).
function ambilAlihPajakManual() {
  if (!f.pajak_manual) return
  const { pajak_pilih, pajak_nilai } = centangDariManual(f)
  f.pajak_pilih = pajak_pilih
  f.pajak_nilai = pajak_nilai
  f.pajak_manual = false
}
lengkapiBaru()

/* ---------- Langkah formulir (Gelombang 3 no. 60) ---------- */
const LANGKAH = [
  { n: 1, judul: 'Pekerjaan & penyedia', ikon: 'ClipboardList' },
  { n: 2, judul: 'Rincian belanja', ikon: 'Package' },
  { n: 3, judul: 'Tanggal & penanda tangan', ikon: 'CalendarDays' },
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
      if (!x) { notif.kabari('Transaksi tidak ditemukan.', 'galat'); router.replace('/belanja/daftar'); return }
      if (x.jenis === 'honor' && !route.query.alih) { router.replace(`/belanja/honor/ubah/${x.id}`); return }
      sebelum.value = x
      Object.assign(f, salin(x))
      // Dipindahkan dari Honor & Transpor: baru tersimpan saat tombol Simpan ditekan
      if (x.jenis === 'honor') { Object.assign(f, keBelanja(x)); alih.value = x }
      f.tgl_pesanan = (alih.value ? f.tgl_pesanan : x.tgl_pesanan) || '' // data lama tanpa tanggal pesanan tidak diisi tanggal hari ini
      lengkapiBaru()
      f.item = lepasTandaLuar(f.item, rkas.uraian)
    } else {
      const pb = pejabatPada(b.pejabat, 'pengurus_barang', hariIni)
      if (pb) f.pemeriksa = { nama: pb.nama, gelar: pb.gelar, nip: pb.nip, jabatan: 'Pengurus Barang' }
    }
  } catch (e) { notif.kabari(e.message, 'galat') } finally { memuat.value = false }
})

/* ---------- Penyedia ---------- */
const cariRekanan = ref('')
// Tanpa pencarian: 4 rekanan paling cocok — kemiripan kata dengan transaksi ini (nama pekerjaan & barang
// dibanding riwayat belanja rekanan tsb.), lalu paling sering dan paling baru dipakai.
const KATA_UMUM = new Set(['dan', 'yang', 'untuk', 'belanja', 'pembayaran', 'pengadaan', 'bulan', 'tahun', 'sekolah', 'kegiatan', 'jasa', 'barang', 'smp', 'negeri', 'makassar'])
const kataDari = (t) => new Set(String(t || '').toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length >= 3 && !KATA_UMUM.has(w)))
const riwayatRekanan = computed(() => {
  const m = new Map()
  ;(belanja.daftar || []).filter((x) => x.id !== idUbah.value && x.id_rekanan).forEach((x) => {
    const r = m.get(x.id_rekanan) || { n: 0, akhir: '', kata: new Set() }
    r.n++
    const t = x.tgl_lunas || x.tgl_pesanan || ''
    if (t > r.akhir) r.akhir = t
    kataDari(`${x.nama_pekerjaan} ${(x.item || []).map((i) => `${i.nama} ${i.uraian_rkas || ''}`).join(' ')}`).forEach((w) => r.kata.add(w))
    m.set(x.id_rekanan, r)
  })
  return m
})
const skorRekanan = (r, kataKini) => {
  const h = riwayatRekanan.value.get(r.id) || { n: 0, akhir: '', kata: new Set() }
  const milik = kataDari(`${r.nama_usaha} ${r.jenis_usaha || ''}`)
  let cocok = 0
  kataKini.forEach((w) => { if (h.kata.has(w)) cocok += 3; if (milik.has(w) || [...milik].some((m) => m.startsWith(w) || w.startsWith(m))) cocok += 5 })
  return cocok * 10 + Math.min(h.n, 20) + (h.akhir ? Number(h.akhir.slice(0, 10).replace(/-/g, '')) / 1e8 : 0)
}
const hasilRekanan = computed(() => {
  const q = cariRekanan.value.trim().toLowerCase()
  const aktif = (bahan.value?.rekanan || []).filter((r) => r.aktif !== false)
  if (q) return aktif.filter((r) => [r.nama_usaha, r.pemilik, r.npwp].some((v) => String(v || '').toLowerCase().includes(q))).slice(0, 8)
  const kataKini = kataDari(`${f.nama_pekerjaan} ${f.item.map((i) => `${i.nama} ${i.uraian_rkas || ''}`).join(' ')}`)
  return aktif.map((r) => [r, skorRekanan(r, kataKini)]).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([r]) => r)
})
function pilihRekanan(r) { f.id_rekanan = r.id; f.rekanan = { ...r, logo: undefined }; cariRekanan.value = '' } // logo tidak disalin ke transaksi
// Tambah rekanan langsung dari formulir belanja (tersimpan ke data Rekanan)
const rekananBaru = ref(null)
const menyimpanRekanan = ref(false)
async function simpanRekananBaru(data) {
  menyimpanRekanan.value = true
  try {
    const id = modePratinjau ? `contoh-rekanan-${Date.now()}` : await simpanRekanan(null, data) // Mode Pratinjau: hanya di memori
    const r = { id, ...data }
    bahan.value?.rekanan?.push(r)
    pilihRekanan(r)
    rekananBaru.value = null
    notif.kabari(`Rekanan "${data.nama_usaha}" ditambahkan dan dipilih.`)
  } catch (e) { notif.kabari(e.message, 'galat') } finally { menyimpanRekanan.value = false }
}

const normNama = (s) => String(s || '').toLowerCase().replace(/[^a-z]/g, '')
const milikPegawai = computed(() => {
  const r = f.rekanan
  if (!r) return []
  return (bahan.value?.pegawai || []).filter((p) => (r.npwp && p.npwp && hanyaAngka(p.npwp) === hanyaAngka(r.npwp)) || (normNama(r.pemilik).length > 3 && normNama(p.nama) === normNama(r.pemilik)))
})

/* ---------- Baca PDF SIPLah (Gelombang 5) ---------- */
const bukaSiplah = ref(false)
const mengisiSiplah = ref(false)
async function terapkanSiplah({ hasil: h, rekanan, item, berkas }) {
  bukaSiplah.value = false
  // Unggahan bertahap: PDF berikutnya melengkapi data yang sudah terbaca, bukan menggantikannya.
  const { isi, beda } = bandingkanSiplah({ mitra_siplah: f.mitra_siplah, siplah: f.siplah, rekanan: f.rekanan }, h)
  let pakaiBaru = false
  if (beda.length) {
    pakaiBaru = await konfirmasi(`Data di PDF berbeda dengan yang sudah terisi:\n${teksBeda(beda)}\n\nMungkin PDF dari pesanan lain. Pakai data PDF baru?`, { judul: 'PDF tidak cocok', ya: 'Pakai data baru', tidak: 'Batal', nada: 'peringatan' })
    if (!pakaiBaru) return
  }
  mengisiSiplah.value = true
  const catatan = []
  try {
    f.cara = 'siplah'
    if (h.mitra && (pakaiBaru || !f.mitra_siplah)) f.mitra_siplah = h.mitra
    const nomorPdf = { nomor_order: h.nomor_order, nomor_sp: h.nomor_sp || h.nomor_order, nomor_bast: h.nomor_bast, nomor_invoice: h.nomor_invoice, nomor_kwitansi: h.nomor_kwitansi }
    const ganti = pakaiBaru ? Object.fromEntries(Object.entries(nomorPdf).filter(([, v]) => v)) : {}
    f.siplah = { ...f.siplah, ...isi, ...ganti, berkas: { ...(f.siplah.berkas || {}) },
      // PPN & PPh 22 dipungut mitra — nilai dari invoice dipakai mesin pajak (yang terbaca terakhir melengkapi)
      ppn: h.ppn ?? f.siplah.ppn ?? null, pph22: h.pph22 ?? f.siplah.pph22 ?? null, total_dokumen: h.total || f.siplah.total_dokumen || null }
    // Pajak jasa (PPh 21/23/4(2)) tidak bisa dipotong dari pembayaran Virtual Account SIPLah → dibayar rekanan
    // PPN & PPh 22 SIPLah otomatis dibayar sistem; pajak lain (mis. PPh 23 jasa) tidak bisa dipotong dari VA → dibayar rekanan
    if (!f.cara_pajak || f.cara_pajak === 'potong') f.cara_pajak = 'titip'
    // Penyedia: pakai rekanan yang cocok, atau tambahkan baru (hanya bila belum ada / pengguna memilih data baru)
    if (rekanan && (pakaiBaru || !f.rekanan)) pilihRekanan(rekanan)
    else if (!rekanan && h.penyedia.nama_usaha && (pakaiBaru || !f.rekanan)) {
      const p = h.penyedia
      const data = { nama_usaha: p.nama_usaha, pemilik: p.pemilik || '', jabatan_pemilik: p.jabatan || '', alamat: p.alamat || '', telepon: p.telepon || '', no_wa: '', npwp: p.npwp || '',
        status_pkp: false, bentuk_usaha: /^(PT|CV|UD|PD|KOPERASI)\b/i.test(p.nama_usaha) ? 'badan' : 'orang_pribadi', bank: '', no_rekening: '', atas_nama_rekening: '', aktif: true, suket_umkm: false, jenis_usaha: '', siplah: true, mitra_siplah: h.mitra || '' }
      try {
        const id = await simpanRekanan(null, data)
        const r = { id, ...data }
        bahan.value?.rekanan?.push(r)
        pilihRekanan(r)
        catatan.push(`rekanan baru “${p.nama_usaha}” ditambahkan`)
      } catch (e) { f.rekanan = { ...data }; f.id_rekanan = null; catatan.push(`rekanan belum tersimpan (${e.message})`) }
    }
    // Rincian barang: item yang sudah ada (nama & harga sama) tidak digandakan
    // dan bila jumlah rincian yang tercatat sudah sama dengan dokumen, tidak ada yang ditambahkan (total tidak jadi dobel)
    const ada = new Set(f.item.map(kunciItem)), cocok = rincianSudahCocok(total.value, h)
    // kecuali rinciannya masih borongan & belum dikaitkan ke RKAS → diganti barang, volume, dan harga dari dokumen
    const pengganti = rincianPengganti(f.item, item, h)
    if (pengganti) f.item = pengganti.map(rapikanItem)
    const baru = cocok ? [] : item.filter((it) => !ada.has(kunciItem(it)))
    baru.forEach((it) => f.item.push(rapikanItem(it)))
    if (!f.nama_pekerjaan.trim() && baru.length) f.nama_pekerjaan = `Belanja ${baru[0].nama}${baru.length > 1 ? ` dan ${baru.length - 1} barang lainnya` : ''}`
    if (baru.length) catatan.push(`${baru.length} item ditambahkan`)
    if (pengganti) catatan.push(`rincian diganti ${pengganti.length} barang dari dokumen`)
    else if (cocok) catatan.push('rincian barang tetap (jumlahnya sudah cocok)')
    else if (item.length - baru.length) catatan.push(`${item.length - baru.length} item sudah ada`)
    const nIsi = Object.keys(isi).length
    if (nIsi) catatan.push(`${nIsi} nomor dokumen dilengkapi`)
    // Tanggal mengikuti dokumen (dan rekening koran untuk tanggal lunas), termasuk menggantikan tanggal lama yang tidak cocok
    await kas.muat({ latar: true }).catch(() => {})
    const tgl = tanggalSiplah(f, h, { mutasi: kas.koran.flatMap((k) => k.mutasi || []), nilai: (h.total || total.value) + ongkirSekolah.value })
    Object.assign(f, tgl.isi)
    if (teksTanggalUbah(tgl.ubah)) catatan.push(teksTanggalUbah(tgl.ubah))
    // PDF → Drive (folder SPJ transaksi / SIPLah). Jenis dokumen yang sama menggantikan berkas lama (tidak ganda).
    let naik = 0, diganti = 0
    for (const b of berkas) {
      if (!b.jenis.length) continue
      try {
        const lama = idTergantikan(f.siplah.berkas, b.jenis)
        const x = await unggahBerkas(b.file, [...namaFolder(f), 'SIPLah'], undefined, { ganti: lama, timpa: true })
        const entri = { nama: x.nama || b.file.name, tautan: x.tautan, id: x.id_berkas_drive, waktu: new Date().toISOString() }
        b.jenis.forEach((j) => { f.siplah.berkas[j] = entri }) // PDF gabungan: satu berkas untuk beberapa dokumen
        naik++
        if (lama.length) diganti++
      } catch (e) { catatan.push(`PDF belum terunggah (${e.message})`); break }
    }
    if (naik) catatan.push(`${naik} PDF diunggah${diganti ? ` (${diganti} menggantikan berkas lama)` : ''}`)
    notif.kabari(`Formulir diisi dari PDF SIPLah: ${catatan.join(' · ') || 'tidak ada data baru'}. Periksa kembali sebelum simpan.`)
  } finally { mengisiSiplah.value = false }
}

/* ---------- BNU: cukup angka; "BNU" ditambahkan sistem, terisi otomatis dari BNU terakhir ---------- */
// Satu transaksi = satu BNU (meski ada beberapa rekening belanja); disimpan di semua kelompok rekening
const bnuSatu = computed(() => angkaBnu(kelompok.value.map((g) => f.bnu?.[g.kunci]).find((v) => angkaBnu(v)) || Object.values(f.bnu || {}).find((v) => angkaBnu(v)) || ''))
const bnuBeda = computed(() => new Set(kelompok.value.map((g) => angkaBnu(f.bnu?.[g.kunci])).filter(Boolean)).size > 1)
const isiBnu = (v) => { f.bnu = bnuSemua(kelompok.value.map((g) => g.kunci), v) }
const bnuOtomatis = ref(false)
function isiBnuOtomatis() {
  if (bnuSatu.value) { if (bnuBeda.value || kelompok.value.some((g) => angkaBnu(f.bnu?.[g.kunci]) !== bnuSatu.value)) isiBnu(bnuSatu.value); return }
  const n = bnuUsulan(belanja.daftar, idUbah.value, f.tgl_lunas)
  if (!n) return
  isiBnu(n)
  bnuOtomatis.value = true
}
watch(() => langkah.value === 3 && kelompok.value.map((g) => g.kunci).join(), (v) => { if (v) isiBnuOtomatis() })

/* ---------- Item ---------- */
const itemDiubah = ref(null) // { indeks, item } ; indeks -1 = baru
const bulanTransaksi = computed(() => { const d = dariIso(f.tgl_lunas || f.tgl_terima || f.tgl_pesanan); return d ? d.getMonth() : null })
const pemakaianLain = computed(() => belanja.hitungPemakaian(idUbah.value))
function pakai(kunci, kecualiIndeks = itemDiubah.value?.indeks ?? -1) {
  const p = pemakaianLain.value.get(kunci) || { komitmen: 0, bulanKomitmen: Array(12).fill(0) }
  const x = { komitmen: p.komitmen, bulanKomitmen: [...p.bulanKomitmen] }
  f.item.forEach((it, i) => {
    if (i === kecualiIndeks || kunciUraian(it) !== kunci) return
    const j = rapikanItem(it).jumlah
    x.komitmen += j
    if (bulanTransaksi.value != null) x.bulanKomitmen[bulanTransaksi.value] += j
  })
  return x
}
function simpanItem(it) {
  const baru = rapikanItem(it)
  if (itemDiubah.value.indeks >= 0) f.item.splice(itemDiubah.value.indeks, 1, baru); else f.item.push(baru)
  if (!f.nama_pekerjaan) f.nama_pekerjaan = baru.nama.replace(/^Jasa\s+/i, (m) => m)
  itemDiubah.value = null
}
const hapusItem = (i) => f.item.splice(i, 1)
// Diskon rekanan (persen/nominal) dibagi ke item → total, pajak & realisasi memakai nilai bersih
const itemsKotor = computed(() => f.item.map(rapikanItem))
const items = computed(() => terapkanDiskon(itemsKotor.value, f.diskon))
const subtotal = computed(() => totalItem(itemsKotor.value))
const diskonRp = computed(() => diskonItem(items.value))
const total = computed(() => totalItem(items.value))
// Data lama/tersimpan tanpa diskon (null) → objek kosong agar isian diskon selalu siap
watchEffect(() => { if (!f.diskon) f.diskon = { ada: false, jenis: 'persen', nilai: '' } })
const kelompok = computed(() => kelompokRekening(items.value))
const adaKonsumsi = computed(() => items.value.some((i) => i.jenis === 'konsumsi'))
watch(adaKonsumsi, (v) => { if (v) { f.dokumen.daftar_hadir ??= true; f.dokumen.penerima_konsumsi ??= true } })

const namaRek = (k) => rkas.nama.rekening(k) || NAMA_REKENING[k] || ''
const namaKeg = (k) => rkas.nama.kegiatan(k)

// Peringatan per item: melebihi sisa pagu uraian
const pagu = computed(() => petaPagu(rkas.uraian))
const lewatPagu = computed(() => items.value.map((it, i) => {
  const u = pagu.value.get(kunciUraian(it))
  if (!u) return { tidakAda: !it.luar_rkas, luar: it.luar_rkas }
  const p = pakai(kunciUraian(it), i)
  return { sisa: u.jumlah - p.komitmen, lewat: it.jumlah > u.jumlah - p.komitmen }
}))

/* ---------- Tanggal, nomor, dokumen ---------- */
const siplah = computed(() => f.cara === 'siplah')
// Dokumen yang punya isian tambahan → dibuka di popup saat dicentang / ikon atur
const ADA_ATUR = new Set([...KUNCI_PENDUKUNG, 'penerimaan_honor', 'tanda_terima_transpor', 'biodata', 'surat_kuasa', 'daftar_hadir', 'penerima_konsumsi', 'foto', 'notulen', 'berita_acara_rapat', 'tanda_terima_orang', 'tanda_terima_barang', 'negosiasi', 'pembandingan', 'hadir_pekanan'])
const aturDok = ref('')
const LEBAR_ATUR = { notulen: 'max-w-4xl', berita_acara_rapat: 'max-w-4xl', pembandingan: 'max-w-3xl', surat_tugas: 'max-w-3xl', tor: 'max-w-3xl', laporan_kegiatan: 'max-w-3xl', ba_kegiatan: 'max-w-3xl', surat_permohonan: 'max-w-3xl', rekomendasi: 'max-w-3xl', izin_siswa: 'max-w-3xl', undangan: 'max-w-3xl', permohonan_narasumber: 'max-w-3xl', rab: 'max-w-3xl', perjanjian_sewa: 'max-w-2xl' }
function centangDok(k, v) { f.dokumen[k] = v; if (v && ADA_ATUR.has(k)) aturDok.value = k }
function ringkasDok(k) {
  const P = f.pendukung?.[k]
  if (f.dokumen[k] && P && k === 'hadir_honor') return `${P.jumlah_pekan || 1} pekan · ${((P.orang || []).filter((x) => x.nama).length || (f.penerima || []).filter((x) => x.nama).length)} nama`
  if (f.dokumen[k] && P?.lain?.length) return `${P.lain.length + 1} surat`
  if (KUNCI_PENDUKUNG.includes(k)) return f.dokumen[k] ? (f.pendukung?.[k] ? ((f.pendukung[k].nomor || f.pendukung[k].nomor_st) ? 'No. ' + (f.pendukung[k].nomor || f.pendukung[k].nomor_st) : 'Sudah diatur') : 'Klik ikon atur untuk mengisi') : ''
  if (!f.dokumen[k]) return ''
  const L = f.lampiran || {}
  const hariTeks = (L.hari_kegiatan || []).length > 1 ? ` · ${L.hari_kegiatan.length} hari` : ''
  if (k === 'daftar_hadir') return (L.hadir_mode === 'nama' ? `${(L.hadir_nama || []).length} nama dipilih` : `${L.baris_hadir || 30} baris kosong`) + hariTeks
  if (k === 'penerima_konsumsi') return (L.konsumsi_mode === 'nama' ? `${(L.konsumsi_nama || []).length} nama dipilih` : `${L.baris_konsumsi || 50} baris kosong`) + hariTeks
  if (k === 'tanda_terima_orang') return `${(L.sopir || []).filter((x) => x.nama).length} penerima`
  if (k === 'tanda_terima_barang') return `${(L.terima_barang || []).filter((x) => x.nama).length} penerima`
  if (k === 'pembandingan') return `${(f.pembanding || []).filter((x) => x.nama).length} pembanding`
  if (k === 'foto') return `${L.foto_per_halaman || 4} foto per halaman`
  if (k === 'surat_kuasa') return !f.perantara?.ada ? 'Belum dibayar melalui perantara' : [f.surat_kuasa?.nomor && 'No. ' + f.surat_kuasa.nomor, 'kepada ' + (f.surat_kuasa?.penerima?.nama || f.perantara?.nama || '…')].filter(Boolean).join(' · ')
  if (k === 'notulen') return teksPolos(f.notulen) ? `${teksPolos(f.notulen).split(/\s+/).length} kata${f.ba_rapat?.notulis ? ' · notulis ' + f.ba_rapat.notulis : ''}` : 'Isi notulen belum diisi'
  if (k === 'berita_acara_rapat') return [f.tempat, f.ba_rapat?.notulis && 'notulis ' + f.ba_rapat.notulis].filter(Boolean).join(' · ')
  if (k === 'negosiasi') return (f.item || []).some((i) => i.harga_penawaran) ? 'Harga penawaran terisi' : 'Harga penawaran belum diisi'
  return ''
}
// Daftar ceklis "Dokumen Pendukung": dokumen transaksi + kelompok surat/pekerjaan/kehadiran/laporan
const KET_LAMPIRAN = {
  lampiran_nota: 'Foto nota/struk toko disusun otomatis (unggah fotonya di halaman rincian)',
  daftar_hadir: 'Lampiran kegiatan', penerima_konsumsi: 'Lampiran kegiatan konsumsi', notulen: 'Laporan singkat kegiatan (opsional)',
  berita_acara_rapat: 'Untuk konsumsi/kegiatan rapat', tanda_terima_orang: 'Sewa mobil/transpor: besaran yang diterima sopir atau pihak lain',
  tanda_terima_barang: 'Penyerahan barang ke pemakai, mis. map rapor ke wali kelas',
}
const grupCeklis = computed(() => [
  { judul: 'Dokumen transaksi', ikon: 'FileStack', butir: [...DOKUMEN_PILIHAN.filter((x) => !siplah.value || x.kunci === 'foto').filter((x) => x.kunci !== 'foto'), { kunci: 'lampiran_nota', ket: KET_LAMPIRAN.lampiran_nota }] },
  { judul: 'Dokumen honor & transpor', ikon: 'Wallet', butir: [['penerimaan_honor', 'Honor/upah/uang saku perorangan + PPh 21 otomatis'], ['tanda_terima_transpor', 'Uang transpor peserta/pendamping'], ['biodata', 'Untuk narasumber/penerima dari luar sekolah']].map(([kunci, ket]) => ({ kunci, ket })) },
  ...KELOMPOK_PENDUKUNG.map((g) => ({ ...g, butir: g.kunci.map((k) => ({ kunci: k, ket: k === 'surat_kuasa' && !f.perantara?.ada ? 'Aktifkan "Dibayar melalui perantara" di bagian Pembayaran' : k === 'foto' ? 'Dokumentasi BAST/kegiatan' : KET_PENDUKUNG[k] || (adaKonsumsi.value && ['daftar_hadir', 'penerima_konsumsi'].includes(k) ? 'Disarankan untuk belanja konsumsi' : KET_LAMPIRAN[k]) })) })),
])
const pdfSiplah = computed(() => DOKUMEN_SIPLAH.filter((d) => f.siplah?.berkas?.[d.kunci]).map((d) => ({ ...d, berkas: f.siplah.berkas[d.kunci] })))
const tanggalTampil = computed(() => URUTAN_TANGGAL.filter(([k]) => !siplah.value || ['tgl_pesanan', 'tgl_terima', 'tgl_lunas'].includes(k)))
// Isi tanggal berikutnya otomatis (boleh diubah) agar urutan selalu benar
function isiTanggal(k) {
  const urut = urutanTerkunci(f).map(([x]) => x)
  const i = urut.indexOf(k)
  if (!f[k]) return
  urut.slice(i + 1).forEach((n) => { if (f[n] && f[n] < f[k]) f[n] = f[k] })
  if (k === 'tgl_lunas' && !f.tgl_kwitansi) f.tgl_kwitansi = f.tgl_lunas
  if (k === 'tgl_terima' && !f.tgl_proforma && f.dokumen.proforma) f.tgl_proforma = f.tgl_terima
}
// Kalender isian kosong dibuka di sekitar tanggal lain pada transaksi ini; tanggal lain bisa dipakai langsung
const SEBUT_TGL = { tgl_pesanan: 'Pesanan', tgl_terima: 'BAST', tgl_proforma: 'Proforma', tgl_invoice: 'Invoice', tgl_lunas: 'Lunas', tgl_kwitansi: 'Kwitansi' }
const sekitar = (k) => tanggalSekitar(f, k, URUTAN_TANGGAL)?.iso || ''
const tglSebelum = (k) => tanggalSekitar(f, k, URUTAN_TANGGAL.slice(0, URUTAN_TANGGAL.findIndex(([x]) => x === k) + 1))?.iso || ''
const cepatTgl = (k) => { const m = new Map(); tanggalTampil.value.forEach(([x]) => { if (x !== k && f[x] && !m.has(f[x])) m.set(f[x], SEBUT_TGL[x]) }); return [...m].map(([iso, label]) => ({ iso, label })) }
const bisaDilengkapi = computed(() => lengkapiTanggal(f, tanggalTampil.value))
const galatTanggal = computed(() => periksaUrutanTanggal(f))
const status = computed(() => statusBelanja(f))
const dokumen = computed(() => dokumenTransaksi({ ...f, item: items.value }))
const nomorTampil = computed(() => Object.entries(JENIS_NOMOR).filter(([k]) => dokumen.value.includes(k)))
function ketikNomor(k, v) { f.nomor[k] = v; f.nomor_manual[k] = !!v.trim() }
const ganda = computed(() => nomorGanda(belanja.daftar, { ...f, id: idUbah.value }))
const spk = computed(() => total.value > BATAS.spk)

// Penerima honor/transpor (dokumen honor di belanja) → PPh 21 ikut dihitung di pajak transaksi
const penerimaRapi = computed(() => ['penerimaan_honor', 'tanda_terima_transpor', 'biodata'].some((k) => f.dokumen[k]) ? (f.penerima || []).map((p) => rapikanPenerima(p, f.jenis_honor || 'honor')).filter((p) => p.nama) : [])
const pajak = computed(() => perkiraanPajak({ ...f, item: items.value, penerima: penerimaRapi.value }))
const kandidat = computed(() => kandidatPajak({ ...f, item: items.value, penerima: penerimaRapi.value }))
const pajakDiubah = computed(() => Object.keys(f.pajak_pilih || {}).length > 0 || Object.keys(f.pajak_nilai || {}).length > 0)
const selesaiLangkah = computed(() => ({
  1: !!f.nama_pekerjaan.trim() && !!f.rekanan && (!siplah.value || !!f.mitra_siplah),
  2: items.value.length > 0 && items.value.every((i) => i.kode_rekening),
  3: !galatTanggal.value.length && !!f.tgl_pesanan,
  4: true,
}))
const catatanPajak = computed(() => peringatanPajak({ ...f, item: items.value }))

/* ---------- Pemeriksa & pelaksana ---------- */
function pilihPemeriksa(id) {
  const p = (bahan.value?.pegawai || []).find((x) => x.id === id)
  f.pemeriksa = p ? { id: p.id, nama: p.nama, gelar: p.gelar || '', nip: p.nip || '', jabatan: p.jabatan || '' } : null
}

/* ---------- Simpan ---------- */
const ongkirSekolah = computed(() => biayaKirim(f))
const galat = computed(() => {
  const g = []
  if (!f.nama_pekerjaan.trim()) g.push('Nama pekerjaan belum diisi.')
  if (!f.rekanan) g.push(siplah.value ? 'Pilih mitra/penyedia SIPLah (rekanan).' : 'Pilih penyedia (rekanan).')
  if (!items.value.length) g.push('Tambahkan minimal satu item.')
  if (items.value.some((i) => !i.kode_rekening)) g.push('Setiap item harus dikaitkan ke uraian RKAS.')
  if (siplah.value && !f.mitra_siplah) g.push('Pilih mitra SIPLah.')
  if (ganda.value) g.push(`Nomor invoice sudah dipakai di "${ganda.value.nama_pekerjaan}".`)
  // Barang diterima tidak boleh lebih banyak dari yang dipesan (kurang boleh)
  const lebih = items.value.filter((i) => i.volume_pesan != null && Number(i.volume) > Number(i.volume_pesan))
  if (lebih.length) g.push(`Jumlah diterima melebihi jumlah dipesan: ${lebih.map((i) => `${i.nama} (dipesan ${i.volume_pesan}, diterima ${i.volume})`).join('; ')}.`)
  g.push(...galatPembiayaan(f, total.value + ongkirSekolah.value))
  return [...g, ...galatTanggal.value]
})
// Nilai yang sudah dibayar tidak boleh berubah diam-diam: dibandingkan dengan total dokumen SIPLah, atau nilai tersimpan bila sudah lunas
const bedaNilai = computed(() => {
  const dok = siplah.value ? Number(f.siplah?.total_dokumen) || 0 : 0, lunasLama = sebelum.value?.status === 'lunas' && !alih.value ? Number(sebelum.value.total) || 0 : 0
  if (dok && Math.abs(total.value - dok) > Math.max(10, items.value.length * 2)) return `Jumlah rincian ${rupiah(total.value)} berbeda dengan total di dokumen SIPLah ${rupiah(dok)}. Periksa volume dan harganya.`
  if (!dok && lunasLama && total.value !== lunasLama) return `Transaksi ini sudah lunas ${rupiah(lunasLama)}, sekarang rinciannya ${rupiah(total.value)}. Periksa volume dan harganya.`
  return ''
})
const peringatan = computed(() => {
  const w = []
  if (bedaNilai.value) w.push({ nada: 'bahaya', ikon: 'TriangleAlert', teks: bedaNilai.value })
  if (milikPegawai.value.length) w.push({ nada: 'info', ikon: 'Info', teks: `Usaha ini milik pegawai sekolah (${milikPegawai.value.map((p) => p.nama).join(', ')}). Tetap boleh; pastikan harga wajar dan dokumen lengkap.` })
  if (lewatPagu.value.some((x) => x.lewat)) w.push({ nada: 'bahaya', ikon: 'TriangleAlert', teks: 'Ada item yang melebihi sisa pagu uraian RKAS. Lakukan pergeseran di ARKAS sebelum dibayar.' })
  if (lewatPagu.value.some((x) => x.luar)) w.push({ nada: 'info', ikon: 'ClipboardList', teks: 'Ada item di luar RKAS. Tambahkan uraiannya di ARKAS saat pergeseran/perubahan — daftarnya ada di RKAS → Pergeseran.' })
  if (lewatPagu.value.some((x) => x.tidakAda) && rkas.uraian.length) w.push({ nada: 'peringatan', ikon: 'SearchX', teks: 'Ada item yang uraiannya tidak ditemukan di RKAS versi berlaku.' })
  if (spk.value && !siplah.value) w.push({ nada: 'peringatan', ikon: 'Scale', teks: 'Di atas Rp 50 juta: surat pesanan berbentuk SPK dan wajib pembandingan minimal 2 calon penyedia (Pasal 16).' })
  if (!siplah.value && total.value <= BATAS.perencanaan && f.dokumen.perencanaan) w.push({ nada: 'info', ikon: 'Info', teks: 'Belanja ≤ Rp 1 juta boleh tanpa Dokumen Perencanaan (Pasal 12 ayat 3).' })
  if (!f.pemeriksa && !siplah.value) w.push({ nada: 'peringatan', ikon: 'UserCheck', teks: 'Pemeriksa barang belum dipilih (SHP & BAST).' })
  return w
})

async function simpan() {
  if (galat.value.length) { notif.kabari(galat.value[0], 'galat'); return }
  if (bedaNilai.value && !(await konfirmasi(bedaNilai.value, { judul: 'Jumlahnya berbeda', ya: 'Tetap simpan', tidak: 'Periksa lagi', nada: 'peringatan' }))) return
  menyimpan.value = true
  try {
    if (bnuSatu.value) isiBnu(bnuSatu.value) // satu BNU untuk semua rekening
    if (f.cara === 'siplah' && (!f.cara_pajak || f.cara_pajak === 'siplah')) f.cara_pajak = 'titip' // pajak di luar SIPLah
    const data = { ...salin(f), item: items.value, tahun: dariIso(f.tgl_pesanan || f.tgl_lunas)?.getFullYear() || belanja.tahun }
    const id = await simpanBelanja(idUbah.value, data, sebelum.value, bahan.value.pola)
    const baru = await muatBelanja(id)
    if (baru) belanja.ganti(baru)
    notif.kabari(`Belanja "${f.nama_pekerjaan}" tersimpan.`)
    router.replace(`/belanja/lihat/${id}`)
  } catch (e) { notif.kabari('Gagal menyimpan: ' + e.message, 'galat') } finally { menyimpan.value = false }
}

// Reviu SPJ transaksi ini (langkah 4, sebelum disimpan) — penanda saja, tidak menghalangi simpan
const ambangReviu = ref({})
const reviu = ref([])
const bukaReviu = ref({})
let jedaReviu = null
watch(() => [langkah.value, f, items.value, pajak.value, penerimaRapi.value, total.value], () => {
  clearTimeout(jedaReviu)
  if (langkah.value !== 4 || memuat.value) return
  jedaReviu = setTimeout(() => {
    try {
      reviu.value = reviuTransaksi({ ...salin(f), id: idUbah.value || '__baru', item: items.value, pajak: pajak.value, penerima: penerimaRapi.value.length ? penerimaRapi.value : f.penerima || [], total: total.value },
        { tahun: belanja.tahun, belanja: belanja.daftar, uraian: rkas.uraian, pagu: rkas.versiBerlaku?.pagu, pegawai: bahan.value?.pegawai || [], ambang: ambangReviu.value })
    } catch { reviu.value = [] }
  }, 600)
}, { deep: true, immediate: true })
watch(() => belanja.tahun, async (t) => { ambangReviu.value = (await muatSatu('sekolah', `pra_reviu_${t}`).catch(() => null))?.ambang || {} }, { immediate: true })

const NADA = { bahaya: 'bg-rose-50 text-rose-800 dark:bg-rose-950/40 dark:text-rose-200', peringatan: 'bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-200', info: 'bg-blue-50 text-blue-900 dark:bg-blue-950/40 dark:text-blue-200' }
const pratinjau = computed(() => rapikanBelanja({ ...f, item: items.value }))
</script>

<template>
  <div class="mx-auto flex min-h-[calc(100dvh-7.5rem)] max-w-5xl flex-col gap-5">
    <div class="kepala-halaman nada-hijau flex items-center gap-3 p-3 sm:p-4">
      <button class="kembali grid h-10 w-10 shrink-0 place-items-center rounded-xl" aria-label="Kembali" @click="router.back()"><Ikon nama="ArrowLeft" :ukuran="20" /></button>
      <span class="hidden h-11 w-11 shrink-0 place-items-center rounded-xl sorot-chip sm:grid"><Ikon nama="ShoppingCart" :ukuran="21" /></span>
      <div class="min-w-0 flex-1">
        <h1 class="truncate text-lg font-extrabold sm:text-xl">{{ idUbah ? 'Ubah belanja' : 'Belanja baru' }}</h1>
        <p class="text-xs text-slate-500">Isi seperlunya lalu simpan — dokumen & nomor dibuat otomatis.</p>
      </div>
      <span :class="['lencana', STATUS[status].lencana]"><Ikon :nama="STATUS[status].ikon" :ukuran="12" /> {{ STATUS[status].label }}</span>
    </div>

    <div v-if="memuat" class="kartu p-10 text-center text-sm text-slate-500"><Ikon nama="RefreshCw" class="inline animate-spin" /> Menyiapkan formulir…</div>
    <template v-else>
      <!-- Langkah -->
      <nav class="grid grid-cols-4 gap-1 rounded-2xl border border-slate-200/80 bg-slate-100/80 p-1 dark:border-slate-700/50 dark:bg-slate-800/50" aria-label="Langkah pengisian">
        <button v-for="l in LANGKAH" :key="l.n" type="button" :aria-current="langkah === l.n ? 'step' : undefined" @click="keLangkah(l.n)"
                :class="['flex flex-col items-center gap-1 rounded-xl px-1 py-2 text-center text-[11px] font-semibold leading-tight transition sm:flex-row sm:gap-2 sm:px-3 sm:text-left sm:text-sm', langkah === l.n ? 'bg-white text-slate-900 shadow-kartu ring-1 ring-emerald-200 dark:bg-slate-700 dark:text-white dark:ring-emerald-500/30' : 'text-slate-600 hover:bg-white/60 dark:text-slate-300 dark:hover:bg-slate-700/40']">
          <span :class="['grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-bold', langkah === l.n ? 'bg-emerald-600 text-white' : selesaiLangkah[l.n] ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300' : 'bg-white text-slate-500 ring-1 ring-slate-200 dark:bg-slate-800 dark:ring-slate-700']">
            <Ikon v-if="selesaiLangkah[l.n] && langkah !== l.n" nama="Check" :ukuran="14" /><template v-else>{{ l.n }}</template></span>
          <span>{{ l.judul }}</span>
        </button>
      </nav>

      <section v-if="alih" class="space-y-1 rounded-2xl border border-violet-300 bg-violet-50 p-4 text-sm text-violet-950 dark:border-violet-800 dark:bg-violet-950/40 dark:text-violet-100" data-uji="alih">
        <p class="flex items-center gap-2 font-bold"><Ikon nama="ArrowLeftRight" :ukuran="17" /> Dipindahkan dari Honor &amp; Transpor — belum tersimpan sampai Anda menekan Simpan</p>
        <p class="text-xs">Foto, arsip, BNU, dan tanggalnya ikut. Nilai semula <b class="angka">{{ rupiah(alih.total || 0) }}</b>, sekarang <b class="angka">{{ rupiah(total) }}</b>. Lengkapi penyedia dan rinciannya.</p>
      </section>

      <!-- 1. Cara & pekerjaan -->
      <section v-show="langkah === 1" class="kartu space-y-4 p-4 sm:p-5">
        <h2 class="judul-bagian"><span class="grid h-8 w-8 place-items-center rounded-lg ikon-chip"><Ikon nama="ClipboardList" :ukuran="17" /></span> Pekerjaan</h2>
        <div class="grid grid-cols-2 gap-2">
          <label v-for="(c, k) in CARA" :key="k" :class="['cursor-pointer rounded-xl border p-3', f.cara === k ? 'border-biru bg-biru/5 dark:bg-blue-950/30' : 'border-slate-300 dark:border-slate-600']">
            <input v-model="f.cara" type="radio" :value="k" class="sr-only" />
            <span class="flex items-center gap-2 font-bold"><Ikon :nama="c.ikon" :ukuran="17" class="text-biru" /> {{ c.label }}</span>
            <span class="mt-0.5 block text-xs text-slate-500">{{ c.ket }}</span>
          </label>
        </div>
        <button v-if="siplah || !f.item.length" type="button" :disabled="mengisiSiplah" class="flex w-full items-center gap-3 rounded-xl border-2 border-dashed border-biru/40 bg-blue-50/60 p-3 text-left transition hover:border-biru dark:bg-blue-950/20" @click="bukaSiplah = true">
          <span class="grid h-10 w-10 shrink-0 place-items-center rounded-xl ikon-chip"><Ikon :nama="mengisiSiplah ? 'RefreshCw' : 'FileSearch'" :ukuran="19" :class="mengisiSiplah && 'animate-spin'" /></span>
          <span class="min-w-0 flex-1"><b class="block text-sm">Baca PDF SIPLah</b><span class="text-xs text-slate-500">Pilih PDF pesanan (SP, BAST, invoice, kuitansi…) — mitra, nomor, tanggal, penyedia & rincian barang terisi otomatis.</span></span>
          <Ikon nama="ArrowRight" :ukuran="17" class="text-biru" />
        </button>
        <div v-if="siplah" class="grid gap-3 sm:grid-cols-4">
          <div><label class="label" for="mitra">Mitra SIPLah <span class="text-merah">*</span></label>
            <select id="mitra" v-model="f.mitra_siplah" class="masukan"><option value="">Pilih…</option><option v-for="m in MITRA_SIPLAH" :key="m">{{ m }}</option></select></div>
          <div><label class="label" for="s-sp">No. SP/PO mitra</label><input id="s-sp" v-model="f.siplah.nomor_sp" class="masukan kode" /></div>
          <div><label class="label" for="s-bast">No. BAST mitra</label><input id="s-bast" v-model="f.siplah.nomor_bast" class="masukan kode" /></div>
          <div><label class="label" for="s-inv">No. invoice mitra</label><input id="s-inv" v-model="f.siplah.nomor_invoice" class="masukan kode" /></div>
        </div>
        <div><label class="label" for="np">Nama pekerjaan <span class="text-merah">*</span></label>
          <input id="np" v-model="f.nama_pekerjaan" class="masukan" placeholder="Contoh: Service AC Ruang Kelas dan Kantor" /></div>
        <div><label class="label" for="up">Untuk pembayaran (kwitansi)</label>
          <textarea id="up" v-model="f.uraian_pembayaran" rows="2" class="masukan" :placeholder="`Pembayaran ${f.nama_pekerjaan ? f.nama_pekerjaan.toLowerCase() : '…'} UPT SPF SMP Negeri 19 Makassar`" /></div>
      </section>

      <!-- 2. Penyedia -->
      <section v-show="langkah === 1" class="kartu space-y-3 p-4 sm:p-5">
        <h2 class="judul-bagian"><span class="grid h-8 w-8 place-items-center rounded-lg ikon-chip-tosca"><Ikon nama="Store" :ukuran="17" /></span> Penyedia</h2>
        <div v-if="f.rekanan" class="flex flex-wrap items-start gap-3 rounded-xl border border-slate-200 p-3 dark:border-slate-700">
          <span class="grid h-10 w-10 shrink-0 place-items-center rounded-xl ikon-chip"><Ikon :nama="f.rekanan.bentuk_usaha === 'badan' ? 'Building2' : 'Store'" :ukuran="19" /></span>
          <div class="min-w-0 flex-1">
            <p class="flex flex-wrap items-center gap-2 font-bold">{{ f.rekanan.nama_usaha }}
              <span :class="['lencana', f.rekanan.status_pkp ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300' : 'bg-biru/10 text-biru dark:bg-blue-400/15 dark:text-blue-300']">{{ f.rekanan.status_pkp ? 'PKP' : 'Non-PKP' }}</span></p>
            <p class="text-xs text-slate-500">{{ f.rekanan.pemilik || '—' }} · NPWP <span class="kode">{{ f.rekanan.npwp || '—' }}</span></p>
            <p class="truncate text-xs text-slate-500">{{ f.rekanan.alamat }}</p>
          </div>
          <button type="button" class="tombol-garis px-3 py-1.5" @click="f.rekanan = null; f.id_rekanan = null"><Ikon nama="Repeat" :ukuran="15" /> Ganti</button>
        </div>
        <template v-else>
          <div class="relative">
            <Ikon nama="Search" :ukuran="17" class="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input v-model="cariRekanan" class="masukan pl-9" placeholder="Cari nama toko/penyedia…" />
          </div>
          <div class="grid gap-2 sm:grid-cols-2">
            <button v-for="r in hasilRekanan" :key="r.id" type="button" class="flex items-center gap-3 rounded-xl border border-slate-200 p-2.5 text-left text-sm hover:border-biru dark:border-slate-700" @click="pilihRekanan(r)">
              <Ikon :nama="r.bentuk_usaha === 'badan' ? 'Building2' : 'Store'" :ukuran="17" class="text-biru" />
              <span class="min-w-0 flex-1"><b class="block truncate">{{ r.nama_usaha }}</b><span class="text-xs text-slate-500">{{ r.status_pkp ? 'PKP' : 'Non-PKP' }} · {{ r.pemilik || '—' }}</span></span>
            </button>
          </div>
          <p class="flex flex-wrap items-center gap-2 text-xs text-slate-500"><span v-if="!cariRekanan">Saran rekanan untuk transaksi ini — ketik untuk mencari yang lain.</span><span v-else>Penyedia belum ada?</span>
            <button type="button" class="tombol-garis ml-auto px-2.5 py-1 text-xs" @click="rekananBaru = { nama_usaha: cariRekanan.trim() }"><Ikon nama="Plus" :ukuran="14" class="text-biru" /> Tambah rekanan baru</button></p>
        </template>

      </section>

      <!-- Pembiayaan -->
      <section v-show="langkah === 1" class="kartu space-y-3 p-4 sm:p-5">
        <h2 class="judul-bagian"><span class="grid h-8 w-8 place-items-center rounded-lg ikon-chip-kuning"><Ikon nama="PiggyBank" :ukuran="17" /></span> Sumber dana &amp; pembayaran</h2>
        <PanelPembiayaan :f="f" :total="total" bagian="dana" />
      </section>

      <!-- 3. Item -->
      <section v-show="langkah === 2" class="kartu space-y-3 p-4 sm:p-5">
        <div class="flex items-center gap-2">
          <h2 class="judul-bagian flex-1 "><span class="grid h-8 w-8 place-items-center rounded-lg ikon-chip"><Ikon nama="Package" :ukuran="17" /></span> Item belanja</h2>
          <button type="button" class="tombol-utama py-2" @click="itemDiubah = { indeks: -1, item: null }"><Ikon nama="Plus" :ukuran="17" /> Item</button>
        </div>
        <p v-if="!rkas.uraian.length" class="flex gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-950/40 dark:text-amber-200"><Ikon nama="TriangleAlert" :ukuran="17" /> RKAS belum diimpor — item tidak bisa dikaitkan ke uraian.</p>
        <div v-if="!items.length" class="rounded-xl border-2 border-dashed border-slate-200 p-6 text-center text-sm text-slate-500 dark:border-slate-700">Belum ada item. Tekan <b>+ Item</b> untuk memilih dari Standar Harga.</div>
        <!-- Item ringkas per baris: nama, qty dipesan, qty diterima, harga, jumlah, aksi (ikon) -->
        <div v-if="items.length" class="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700">
          <div class="hidden grid-cols-[2rem_1fr_6.5rem_5.5rem_8rem_8.5rem_4.5rem] gap-2 bg-slate-50 px-3 py-2 text-[11px] font-bold uppercase tracking-wide text-slate-500 sm:grid dark:bg-slate-800/60">
            <span>No</span><span>Nama item</span><span class="text-center">{{ siplah ? '' : 'Dipesan' }}</span><span class="text-center">Diterima</span><span class="text-right">Harga</span><span class="text-right">Jumlah</span><span></span>
          </div>
          <div v-for="(it, i) in items" :key="it.id" class="grid grid-cols-[2rem_1fr_auto] items-center gap-x-2 gap-y-1 border-t border-slate-100 px-3 py-2 text-sm first:border-t-0 sm:grid-cols-[2rem_1fr_6.5rem_5.5rem_8rem_8.5rem_4.5rem] dark:border-slate-800">
            <span class="angka text-xs text-slate-500">{{ i + 1 }}</span>
            <span class="min-w-0">
              <span class="block font-semibold leading-snug">{{ it.nama }}</span>
              <span v-if="it.luar_rkas" class="lencana bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200">di luar RKAS</span>
              <span v-if="lewatPagu[i]?.lewat" class="lencana bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300" :title="`Sisa pagu ${rupiah(lewatPagu[i].sisa)}`">melebihi pagu</span>
              <span v-if="!it.kode_rekening || it.kode_rekening === '-'" class="lencana bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300">belum dikaitkan</span>
              <span v-else-if="rkas.uraian.length && lewatPagu[i]?.tidakAda" class="lencana bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300">uraian tidak ada di RKAS</span>
            </span>
            <span class="flex justify-end gap-0.5 sm:order-last">
              <button type="button" class="grid h-8 w-8 place-items-center rounded-lg text-biru hover:bg-biru/10" title="Ubah item" :aria-label="`Ubah ${it.nama}`" @click="itemDiubah = { indeks: i, item: { ...f.item[i] } }"><Ikon nama="Pencil" :ukuran="15" /></button>
              <button type="button" class="grid h-8 w-8 place-items-center rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40" title="Hapus item" :aria-label="`Hapus ${it.nama}`" @click="hapusItem(i)"><Ikon nama="Trash2" :ukuran="15" /></button>
            </span>
            <span class="col-span-3 grid grid-cols-4 items-center gap-2 text-xs sm:contents sm:text-sm">
              <span class="sm:text-center">
                <input v-if="!siplah" :id="`vp-${i}`" type="number" min="0" step="any" :class="['masukan angka w-full py-1 text-center text-xs', it.volume_pesan != null && it.volume > it.volume_pesan && 'border-rose-400 bg-rose-50']" :value="f.item[i].volume_pesan ?? it.volume" :aria-label="`Jumlah dipesan ${it.nama}`" title="Jumlah dipesan" @input="f.item[i].volume_pesan = $event.target.value === '' ? null : Number($event.target.value)" />
              </span>
              <span class="angka sm:text-center" title="Jumlah diterima (BAST)">{{ it.volume }} {{ it.satuan }}</span>
              <span class="angka text-right">{{ rupiah(it.harga) }}</span>
              <b class="angka text-right">{{ rupiah(it.jumlah_kotor ?? it.jumlah) }}<span v-if="it.diskon" class="block text-[10px] font-normal text-rose-600">− {{ rupiah(it.diskon) }}</span></b>
            </span>
          </div>
        </div>
        <p v-if="items.some((it) => it.volume_pesan != null && it.volume < it.volume_pesan)" class="text-xs text-amber-700">Ada item yang diterima kurang dari dipesan — dibayar sesuai jumlah diterima (BAST).</p>
        <!-- Diskon dari rekanan -->
        <div v-if="items.length && !siplah && f.diskon" :class="['space-y-2 rounded-xl border p-3', f.diskon.ada ? 'border-rose-200 bg-rose-50/60 dark:border-rose-900 dark:bg-rose-950/20' : 'border-slate-200 dark:border-slate-700']">
          <label class="flex cursor-pointer items-center gap-2 text-sm font-bold"><input v-model="f.diskon.ada" type="checkbox" class="h-4 w-4 accent-rose-600" /><Ikon nama="BadgePercent" :ukuran="17" class="text-rose-600" /> Diskon dari rekanan</label>
          <div v-if="f.diskon.ada" class="grid gap-2 sm:grid-cols-[auto_1fr_auto] sm:items-end">
            <div class="grid grid-cols-2 gap-1 rounded-lg bg-white p-1 ring-1 ring-rose-200 dark:bg-slate-900 dark:ring-rose-900" role="radiogroup" aria-label="Jenis diskon">
              <label v-for="[k, l, ik] in [['persen', 'Persen', 'Percent'], ['nominal', 'Nominal', 'Banknote']]" :key="k" :class="['flex cursor-pointer items-center justify-center gap-1 rounded-md px-3 py-1.5 text-xs font-semibold', f.diskon.jenis === k ? 'bg-rose-600 text-white' : 'text-slate-600 dark:text-slate-300']">
                <input v-model="f.diskon.jenis" type="radio" :value="k" class="sr-only" /><Ikon :nama="ik" :ukuran="14" /> {{ l }}</label>
            </div>
            <div>
              <label class="label text-xs" for="dsk-n">{{ f.diskon.jenis === 'persen' ? 'Besar diskon (%)' : 'Besar diskon (Rp)' }}</label>
              <input v-if="f.diskon.jenis === 'persen'" id="dsk-n" v-model="f.diskon.nilai" type="number" min="0" max="100" step="any" class="masukan angka py-2" placeholder="mis. 10" />
              <InputAngka v-else id="dsk-n" v-model="f.diskon.nilai" class="masukan angka py-2" placeholder="mis. 50.000" />
            </div>
            <p class="text-right text-sm sm:pb-2">Potongan <b class="angka text-rose-600">− {{ rupiah(diskonRp) }}</b></p>
          </div>
          <p v-if="f.diskon.ada" class="text-[11px] text-slate-600 dark:text-slate-300">Diskon dibagi ke setiap item sebanding nilainya. Total, pajak, kwitansi, dan realisasi RKAS memakai nilai setelah diskon; faktur/invoice menampilkan Subtotal − Diskon = Total.</p>
        </div>
        <div v-if="items.length && diskonRp" class="flex items-center justify-between px-4 text-sm"><span class="text-slate-500">Subtotal</span><span class="angka">{{ rupiah(subtotal) }}</span></div>
        <div v-if="items.length && diskonRp" class="flex items-center justify-between px-4 text-sm"><span class="text-rose-600">Diskon</span><span class="angka text-rose-600">− {{ rupiah(diskonRp) }}</span></div>
        <div v-if="items.length" class="flex items-center justify-between rounded-xl bg-navy px-4 py-3 text-white">
          <span class="text-sm">Total <span class="text-blue-200">· {{ KATEGORI_LABEL[pratinjau.kategori] }}</span></span><b class="angka text-lg">{{ rupiah(total) }}</b>
        </div>
        <p v-if="items.length" class="text-xs italic text-slate-500">Terbilang: {{ terbilang(total) }}</p>
      </section>

      <!-- 4. Tanggal & nomor -->
      <section v-show="langkah === 3" class="kartu space-y-4 p-4 sm:p-5">
        <h2 class="judul-bagian"><span class="grid h-8 w-8 place-items-center rounded-lg ikon-chip-kuning"><Ikon nama="CalendarDays" :ukuran="17" /></span> Tanggal &amp; nomor</h2>
        <div class="grid grid-cols-2 gap-3 lg:grid-cols-3">
          <div v-for="([k, l], i) in tanggalTampil" :key="k">
            <label class="label text-xs" :for="k"><span class="mr-1 inline-grid h-5 w-5 place-items-center rounded-full bg-slate-100 text-[10px] dark:bg-slate-800">{{ i + 1 }}</span>{{ l }}</label>
            <InputTanggal :id="k" v-model="f[k]" :acuan="sekitar(k)" :min="tglSebelum(k)" :cepat="cepatTgl(k)" @change="isiTanggal(k)" />
          </div>
        </div>
        <button v-if="Object.keys(bisaDilengkapi).length" type="button" class="tombol-garis max-w-full whitespace-normal px-3 py-1.5 text-left text-xs" title="Disamakan dengan tanggal sebelumnya; masih bisa diubah" @click="Object.assign(f, bisaDilengkapi)"><Ikon nama="CalendarCheck" :ukuran="15" class="shrink-0 text-emerald-600" /> <span>Isi {{ Object.keys(bisaDilengkapi).length }} tanggal kosong: {{ Object.keys(bisaDilengkapi).map((k) => `${SEBUT_TGL[k].toLowerCase()} ${bisaDilengkapi[k].slice(8, 10)}/${bisaDilengkapi[k].slice(5, 7)}`).join(', ') }}</span></button>
        <p v-if="siplah" class="text-xs text-slate-500">Tanggal mengikuti dokumen SIPLah yang diunggah<template v-if="f.tgl_invoice"> (invoice {{ tanggalPendek(f.tgl_invoice) }})</template>. Urutan: pesanan ≤ serah terima ≤ lunas.</p>
        <p v-else class="text-xs text-slate-500">Urutan dikunci: pesanan ≤ serah terima ≤ proforma ≤ invoice ≤ lunas ≤ kwitansi. Isi tanggal lunas bila sudah dibayar.</p>
        <div v-for="g in galatTanggal" :key="g" class="flex gap-2 rounded-xl bg-rose-50 p-2.5 text-sm text-rose-800 dark:bg-rose-950/40 dark:text-rose-200"><Ikon nama="CircleX" :ukuran="17" /> {{ g }}</div>

        <div v-if="!siplah" class="grid gap-3 sm:grid-cols-2">
          <div v-for="[k, info] in nomorTampil" :key="k">
            <label class="label text-xs" :for="`no-${k}`">No. {{ info.judul }}<span v-if="f.nomor_manual[k]" class="ml-1 text-amber-600">(manual)</span></label>
            <input :id="`no-${k}`" :value="f.nomor[k] || ''" class="masukan kode" :placeholder="k === 'invoice' ? 'Nomor dari penyedia, atau kosong = otomatis' : 'Otomatis saat disimpan'" @input="ketikNomor(k, $event.target.value)" />
          </div>
        </div>
        <div v-if="ganda" class="flex gap-2 rounded-xl bg-rose-50 p-2.5 text-sm text-rose-800 dark:bg-rose-950/40 dark:text-rose-200"><Ikon nama="CircleX" :ukuran="17" /> Nomor invoice ini sudah dipakai di “{{ ganda.nama_pekerjaan }}”.</div>

        <div v-if="kelompok.length" class="space-y-2 border-t border-slate-200 pt-4 dark:border-slate-700">
          <div class="grid items-start gap-2 sm:grid-cols-[1fr_14rem]">
            <div>
              <p class="flex items-center gap-2 text-sm font-semibold"><Ikon nama="BookOpenText" :ukuran="16" class="text-biru" /> Nomor Buku Kas (BNU ARKAS)</p>
              <p class="mt-0.5 text-xs text-slate-500">Satu BNU untuk seluruh transaksi ini<template v-if="kelompok.length > 1"> ({{ kelompok.length }} rekening belanja)</template>.</p>
            </div>
            <div>
              <div class="flex items-stretch overflow-hidden rounded-xl border border-slate-300 focus-within:border-biru focus-within:ring-2 focus-within:ring-biru/20 dark:border-slate-600">
                <span class="grid place-items-center bg-slate-100 px-2.5 text-xs font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">BNU</span>
                <input id="bnu" :value="bnuSatu" inputmode="numeric" class="kode min-w-0 flex-1 bg-transparent px-3 py-2 outline-none" placeholder="mis. 214 atau 16-20" aria-label="Nomor Buku Kas (BNU)" @input="isiBnu($event.target.value); $event.target.value = bnuSatu; bnuOtomatis = false" />
              </div>
            </div>
          </div>
          <div v-if="kelompok.length > 1" class="flex flex-wrap gap-1.5">
            <span v-for="g in kelompok" :key="g.kunci" class="lencana bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300" :title="namaRek(g.kode_rekening)"><span class="kode">{{ g.kode_kegiatan }} · {{ g.kode_rekening }}</span> · {{ rupiah(g.jumlah) }}</span>
          </div>
          <p class="text-xs text-slate-500">Transaksi lain dengan BNU yang sama digabung dalam satu kwitansi besar.</p>
        </div>
      </section>

      <!-- Pembayaran (biaya admin, panjar) -->
      <section v-show="langkah === 3" class="kartu space-y-3 p-4 sm:p-5">
        <h2 class="judul-bagian"><span class="grid h-8 w-8 place-items-center rounded-lg ikon-chip-tosca"><Ikon nama="Landmark" :ukuran="17" /></span> Pembayaran</h2>
        <PanelPembiayaan :f="f" :total="total" bagian="bayar" :ada-pajak="pajak.some((p) => p.cara !== 'mitra')" :pajak-mitra="pajak.some((p) => p.cara === 'mitra')" />
        <PanelPerantara :f="f" :pegawai="bahan?.pegawai || []" />
      </section>

      <!-- 5. Pelaksana, pemeriksa, serah terima -->
      <section v-if="!siplah" v-show="langkah === 3" class="kartu space-y-4 p-4 sm:p-5">
        <h2 class="judul-bagian"><span class="grid h-8 w-8 place-items-center rounded-lg ikon-chip"><Ikon nama="UserCheck" :ukuran="17" /></span> Penanda tangan &amp; serah terima</h2>
        <div class="grid gap-3 sm:grid-cols-2">
          <div><label class="label" for="pl">Pelaksana (pemesan & penerima)</label>
            <select id="pl" v-model="f.pelaksana" class="masukan"><option value="kepala_sekolah">Kepala Sekolah</option><option value="bendahara_bosp">Bendahara BOSP</option></select></div>
          <div><label class="label" for="pm">Pemeriksa barang</label>
            <select id="pm" :value="f.pemeriksa?.id || ''" class="masukan" @change="pilihPemeriksa($event.target.value)">
              <option value="">{{ f.pemeriksa && !f.pemeriksa.id ? namaGelar(f.pemeriksa) + ' (pejabat)' : 'Pilih pegawai…' }}</option>
              <option v-for="p in bahan.pegawai.filter((x) => x.aktif !== false)" :key="p.id" :value="p.id">{{ namaGelar(p) }}{{ p.jabatan ? ' — ' + p.jabatan : '' }}</option>
            </select></div>
          <div><label class="label" for="ws">Waktu serah terima</label><input id="ws" v-model="f.waktu_serah" class="masukan" placeholder="Mis. 3 (tiga) hari kerja sejak surat pesanan" /></div>
          <div><label class="label" for="ls">Lokasi serah terima</label><input id="ls" v-model="f.lokasi_serah" class="masukan" /></div>
        </div>
      </section>

      <!-- 6. Dokumen -->
      <section v-show="langkah === 4" class="kartu space-y-4 p-4 sm:p-5">
        <h2 class="judul-bagian"><span class="grid h-8 w-8 place-items-center rounded-lg ikon-chip-tosca"><Ikon nama="FileStack" :ukuran="17" /></span> Dokumen Pendukung</h2>
        <div v-if="!siplah" class="flex flex-wrap gap-1.5">
          <span v-for="k in ['sampul', 'kwitansi_besar', 'surat_pesanan', 'shp', 'bast']" :key="k" class="lencana bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300"><Ikon :nama="DOKUMEN[k].ikon" :ukuran="12" /> {{ k === 'surat_pesanan' && spk ? 'Surat Perintah Kerja' : DOKUMEN[k].judul }}</span>
        </div>
        <template v-else>
          <p class="text-sm text-slate-500">SIPLah: SIBOS membuat kwitansi besar (sampul) dan lampiran; dokumen mitra memakai PDF yang diunggah.</p>
          <div class="rounded-xl border border-slate-200 p-3 dark:border-slate-700">
            <p class="mb-2 flex items-center gap-2 text-sm font-semibold"><Ikon nama="ShoppingBag" :ukuran="15" class="text-[#22A08D]" /> PDF mitra SIPLah terunggah ({{ pdfSiplah.length }})</p>
            <div class="flex flex-wrap gap-1.5">
              <a v-for="d in pdfSiplah" :key="d.kunci" :href="d.berkas.tautan !== '#' ? d.berkas.tautan : undefined" target="_blank" rel="noopener" class="lencana bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:text-emerald-300" :title="d.berkas.nama"><Ikon nama="FileCheck2" :ukuran="12" /> {{ d.judul }}</a>
              <span v-for="d in DOKUMEN_SIPLAH.filter((x) => x.wajib !== false && !f.siplah.berkas?.[x.kunci])" :key="`b-${d.kunci}`" class="lencana bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-200"><Ikon nama="FileX" :ukuran="12" /> {{ d.judul }} belum</span>
            </div>
            <p class="mt-2 text-xs text-slate-500">Unggah lewat <b>Baca PDF SIPLah</b> di langkah 1, atau di halaman rincian setelah disimpan.</p>
          </div>
        </template>
        <!-- Semua dokumen pendukung dalam ceklis berkelompok; isian tambahan dibuka lewat popup -->
        <CeklisDokumen :f="f" :profil="bahan?.profil || {}" :grup="grupCeklis" :ada-atur="ADA_ATUR" :ringkas="ringkasDok" @centang="centangDok" @atur="aturDok = $event" />
        <!-- Keabsahan bukti (dipakai Reviu SPJ): tanda tangan/cap penyedia & meterai kuitansi > Rp5 juta (UU 10/2020) -->
        <div v-if="!siplah && f.jenis !== 'honor'" class="space-y-2 rounded-xl border border-slate-200 p-3 dark:border-slate-700" data-tur="belanja-keabsahan">
          <p class="flex items-center gap-2 text-sm font-semibold"><Ikon nama="Stamp" :ukuran="15" class="text-violet-600" /> Keabsahan bukti</p>
          <label class="flex cursor-pointer items-start gap-2 text-sm"><input v-model="f.ttd_penyedia" type="checkbox" class="mt-0.5 h-4 w-4 accent-biru" /> Nota/kuitansi asli sudah ditandatangani &amp; dicap penyedia</label>
          <label v-if="total > 5_000_000" class="flex cursor-pointer items-start gap-2 text-sm"><input v-model="f.bermeterai" type="checkbox" class="mt-0.5 h-4 w-4 accent-biru" />
            <span>Kuitansi bermeterai Rp10.000 <span class="block text-xs text-slate-500">Nilai {{ rupiah(total) }} &gt; Rp5.000.000 — dokumen penerimaan uang dikenai bea meterai (UU 10/2020 Pasal 3 ayat (2) huruf g, Pasal 5).</span></span></label>
        </div>
        <!-- Banyak penerima honor/transpor → berkas Multi-Transaksi CMS Bank Sulselbar -->
        <PanelMultiTransaksi v-if="penerimaRapi.length && f.cara_bayar !== 'tunai'" :f="f" :penerima="penerimaRapi" :bahan="bahan" :daftar-belanja="belanja.daftar" :id-ubah="idUbah" />
      </section>

      <!-- 7. Pajak (dipilih dengan centang) -->
      <section v-show="langkah === 4" class="kartu space-y-3 p-4 sm:p-5">
        <div class="flex flex-wrap items-center gap-2">
          <h2 class="judul-bagian flex-1 "><span class="grid h-8 w-8 place-items-center rounded-lg ikon-chip-kuning"><Ikon nama="Percent" :ukuran="17" /></span> Pajak yang dikenakan</h2>
          <button v-if="pajakDiubah" type="button" class="tombol-garis py-1.5 text-xs" @click="f.pajak_pilih = {}; f.pajak_nilai = {}"><Ikon nama="RotateCcw" :ukuran="14" /> Kembalikan usulan</button>
        </div>
        <p class="text-xs text-slate-500">Centang pajak yang dikenakan. Yang berlabel <b>usulan</b> sesuai aturan tarif; boleh lebih dari satu (mis. PPN dan PPh). Nilainya bisa diubah dengan ikon pensil.</p>
        <CentangPajak v-model:pilih="f.pajak_pilih" v-model:nilai="f.pajak_nilai" :kandidat="kandidat" />
        <p v-if="pajak.length" class="flex justify-between border-t border-slate-200 pt-2 text-sm font-semibold dark:border-slate-700"><span>Total pajak dipilih</span><span class="angka">{{ rupiah(pajak.reduce((s, p) => s + p.nilai, 0)) }}</span></p>
        <p v-for="w in catatanPajak" :key="w" class="flex gap-1.5 text-xs text-amber-700 dark:text-amber-300"><Ikon nama="Info" :ukuran="13" class="mt-0.5 shrink-0" /> {{ w }}</p>
        <p class="text-xs text-slate-500">Setelah lunas, pajak ini masuk daftar Belum dibayar di menu Pajak → Status Pajak.</p>
      </section>

      <!-- Peringatan & simpan -->
      <div v-for="(w, i) in peringatan" v-show="langkah === 4" :key="i" :class="['flex gap-2 rounded-xl p-3 text-sm', NADA[w.nada]]"><Ikon :nama="w.ikon" :ukuran="17" class="mt-0.5 shrink-0" /> {{ w.teks }}</div>

      <section v-show="langkah === 4" class="kartu space-y-2 p-4 sm:p-5" data-tur="belanja-reviu">
        <h2 class="judul-bagian"><span class="grid h-8 w-8 place-items-center rounded-lg ikon-chip-tosca"><Ikon nama="ScanSearch" :ukuran="17" /></span> Reviu SPJ transaksi ini</h2>
        <p v-if="!reviu.length" class="flex items-center gap-2 text-sm text-emerald-700 dark:text-emerald-300"><Ikon nama="ShieldCheck" :ukuran="17" /> Tidak ada potensi temuan dari data yang diisi.</p>
        <template v-else>
          <p class="text-xs text-slate-500">Penanda dari aturan Reviu SPJ — tidak menghalangi penyimpanan. Periksa sebelum menyimpan.</p>
          <div v-for="t in reviu" :key="t.id" :class="['rounded-xl border border-l-4 border-slate-200 p-3 dark:border-slate-700', PRIORITAS[t.prioritas].garis]">
            <button type="button" class="flex w-full items-start gap-2 text-left" @click="bukaReviu[t.id] = !bukaReviu[t.id]">
              <span :class="['lencana shrink-0', PRIORITAS[t.prioritas].chip]">{{ PRIORITAS[t.prioritas].label }}</span>
              <span class="min-w-0 flex-1 text-sm"><b>{{ t.judul }}</b><span class="block text-[11px] text-slate-500">{{ KELOMPOK_TEMUAN[t.kelompok].judul }}</span></span>
              <Ikon :nama="bukaReviu[t.id] ? 'ChevronUp' : 'ChevronDown'" :ukuran="16" class="mt-0.5 shrink-0 text-slate-400" />
            </button>
            <div v-if="bukaReviu[t.id]" class="mt-2 space-y-1.5 pl-1 text-xs">
              <p><b>Kondisi:</b> {{ t.kondisi }}</p>
              <p><b>Kriteria:</b> {{ t.kriteria }}</p>
              <p><b>Saran:</b> {{ t.rekomendasi[0] }}</p>
            </div>
          </div>
        </template>
      </section>

      <div class="bilah-melayang nada-hijau sticky bottom-20 z-20 mt-auto flex flex-wrap items-center gap-3 p-3 lg:bottom-4">
        <div class="min-w-0 flex-1">
          <p class="text-xs text-slate-500">{{ items.length }} item · {{ dokumen.length }} dokumen</p>
          <p class="angka text-lg font-extrabold">{{ rupiah(total) }}</p>
        </div>
        <p v-if="galat.length" class="hidden max-w-xs text-xs text-rose-600 sm:block">{{ galat[0] }}</p>
        <button class="tombol bg-rose-600 text-white hover:bg-rose-700" title="Batal — tutup tanpa menyimpan" @click="batal"><Ikon nama="X" :ukuran="17" /> <span class="hidden sm:inline">Batal</span></button>
        <button v-if="langkah > 1" class="tombol-garis bg-white dark:bg-slate-900" @click="keLangkah(langkah - 1)"><Ikon nama="ChevronLeft" :ukuran="17" /> <span class="hidden sm:inline">Sebelumnya</span></button>
        <button v-if="langkah < 4" class="tombol bg-[#22A08D] text-white hover:bg-[#1c8a79]" @click="keLangkah(langkah + 1)"><span>Berikutnya</span> <Ikon nama="ChevronRight" :ukuran="17" /></button>
        <button class="tombol-simpan" :disabled="menyimpan" @click="simpan"><Ikon :nama="menyimpan ? 'RefreshCw' : 'Save'" :ukuran="17" :class="menyimpan && 'animate-spin'" /> Simpan</button>
      </div>
    </template>

    <!-- Popup isian dokumen yang dicentang -->
    <Laci v-if="aturDok" :judul="DOKUMEN[aturDok].judul" subjudul="Atur isian dokumen" :ikon="DOKUMEN[aturDok].ikon" :lebar="LEBAR_ATUR[aturDok] || 'max-w-2xl'" @tutup="aturDok = ''">
      <PanelAturDokumen :key="aturDok" :kunci="aturDok" :f="f" :bahan="bahan" :items="items" :penerima="penerimaRapi" />
      <template #kaki><button class="tombol-utama w-full justify-center" @click="aturDok = ''"><Ikon nama="Check" :ukuran="17" /> Selesai</button></template>
    </Laci>
    <FormRekanan v-if="rekananBaru" :rekanan="rekananBaru" :boleh-ubah="true" :menyimpan="menyimpanRekanan" :pegawai="bahan?.pegawai || []" :semua-rekanan="bahan?.rekanan || []" @tutup="rekananBaru = null" @simpan="simpanRekananBaru" />
    <PilihItem v-if="itemDiubah" :item="itemDiubah.item" :harga="bahan?.harga || []" :uraian="rkas.uraian" :pakai="(k) => pakai(k)" :bulan="bulanTransaksi"
               :nama-rekening="namaRek" :nama-kegiatan="namaKeg" @tutup="itemDiubah = null" @simpan="simpanItem" />
    <BacaSiplah v-if="bukaSiplah" :rekanan="bahan?.rekanan || []" :uraian="rkas.uraian" :nama-kegiatan="namaKeg" :transaksi="belanja.daftar || []" :kecuali="idUbah" :pekerjaan="f.nama_pekerjaan" @tutup="bukaSiplah = false" @terapkan="terapkanSiplah" />
  </div>
</template>
