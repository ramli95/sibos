import { KUNCI_PENDUKUNG } from '@/utils/dokPendukung'
// Perhitungan belanja: kaitan ke uraian RKAS, status, urutan tanggal, perkiraan pajak, PPh 21 honor,
// pengelompokan kode rekening (kwitansi besar) dan kelengkapan dokumen.
import { DOKUMEN_WAJIB, DOKUMEN_SIPLAH, JENIS_HONOR } from '@/config/belanja'
import { kategoriRekening } from './arkas'
import { pajakTerpilih, pph21Penerima } from './pajak'

/** Salinan data biasa (aman untuk objek reaktif Vue) */
export const salin = (x) => (x == null ? x : JSON.parse(JSON.stringify(x)))

const jumlah = (arr, f) => arr.reduce((s, x) => s + (Number(f(x)) || 0), 0)
const rapi = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '')

/* ---------------- Kaitan item ↔ uraian RKAS ----------------
   Id uraian RKAS berubah setiap impor versi baru, jadi item dikaitkan dengan
   kode kegiatan + kode rekening + teks uraian (lalu harga bila teks sama). */
export const kunciUraian = (x) => `${x.kode_kegiatan}|${x.kode_rekening}|${rapi(x.uraian_rkas ?? x.uraian)}`
const nol12 = () => Array(12).fill(0)
/**
 * Pagu per uraian RKAS → Map(kunciUraian → { u: baris pertama, jumlah, bulan[12], baris: [uraian…] }).
 * RKAS bisa memuat uraian bernama sama pada kegiatan & rekening yang sama dengan harga berbeda (mis. sewa mobil 150 rb & 200 rb);
 * belanjanya tertaut ke nama itu, jadi pagunya dijumlahkan, bukan dibaca dari baris pertama saja.
 */
export function petaPagu(uraian = []) {
  const peta = new Map()
  uraian.forEach((u) => {
    const k = kunciUraian(u)
    if (!peta.has(k)) peta.set(k, { u, jumlah: 0, bulan: nol12(), baris: [] })
    const x = peta.get(k)
    x.jumlah += Number(u.jumlah) || 0; x.baris.push(u)
    ;(u.bulan || []).forEach((v, i) => { x.bulan[i] += Number(v) || 0 })
  })
  return peta
}
/** Belanja per bulan milik satu baris uraian: untuk baris bernama sama, belanja dibagi berurutan sampai rencananya penuh; sisanya di baris terakhir */
export function belanjaBaris(u, pagu, pemakaian) {
  const k = kunciUraian(u), pakai = pemakaian.get(k)?.bulanKomitmen || nol12(), baris = pagu.get(k)?.baris || [u]
  const i = baris.findIndex((x) => x === u || (x.id != null && x.id === u.id))
  if (baris.length < 2 || i < 0) return [...pakai]
  return pakai.map((n, m) => {
    const sebelum = baris.slice(0, i).reduce((s, x) => s + (Number(x.bulan?.[m]) || 0), 0), sisa = Math.max(0, n - sebelum)
    return i === baris.length - 1 ? sisa : Math.min(sisa, Number(u.bulan?.[m]) || 0)
  })
}

const KATA_SAMBUNG = new Set(['dan', 'untuk', 'dari', 'dengan', 'isi', 'ukuran', 'biaya', 'pembelian'])
/** Usulan uraian RKAS untuk item Standar Harga: nama paling mirip dulu, kode rekening & harga sebagai penentu bila seri */
export function usulanUraian(nama, kodeRekening, daftar, { harga = 0, batas = 12 } = {}) {
  const n = rapi(nama)
  const kata = [...new Set(String(nama || '').toLowerCase().split(/[^a-z0-9]+/).filter((k) => k.length > 2 && !KATA_SAMBUNG.has(k)))]
  const skor = (u) => {
    const t = u.uraian.toLowerCase()
    return kata.reduce((s, k) => s + (t.includes(k) ? 2 : 0), 0) + (n && rapi(u.uraian) === n ? 6 : 0) + (kodeRekening && u.kode_rekening === kodeRekening ? 1 : 0) + (harga && Number(u.harga) === Number(harga) ? 0.5 : 0)
  }
  const semua = daftar.map((u) => ({ u, s: skor(u) })).filter((x) => x.s >= 1).sort((a, b) => b.s - a.s)
  const mirip = semua.filter((x) => x.s >= 2) // yang hanya sama kode rekeningnya baru dipakai bila tak ada nama yang mirip
  return (mirip.length ? mirip : semua).slice(0, batas).map((x) => x.u)
}
/** Uraian RKAS yang namanya persis sama; hanya bila tepat satu (nama sama di beberapa kegiatan harus dipilih sendiri) */
export function uraianPersis(nama, daftar, harga = 0) {
  const n = rapi(nama), d = n ? daftar.filter((u) => rapi(u.uraian) === n) : []
  const h = d.filter((u) => Number(u.harga) === Number(harga))
  return d.length === 1 ? d[0] : h.length === 1 ? h[0] : null
}
/** Item bertanda "di luar RKAS" yang uraiannya kini sudah ada di RKAS berlaku: tandanya dilepas */
export function lepasTandaLuar(item = [], uraian = []) {
  const ada = new Set(uraian.map(kunciUraian))
  return item.map((i) => (i.luar_rkas && i.kode_rekening && ada.has(kunciUraian(i)) ? { ...i, luar_rkas: false } : i))
}

/* ---------------- Item & total ---------------- */

/** Nama item jasa selalu diawali kata "Jasa" */
export function rapikanNamaItem(nama, jenis) {
  const n = String(nama || '').trim()
  if (jenis === 'jasa' && n && !/^jasa\b/i.test(n)) return `Jasa ${n.charAt(0).toLowerCase() + n.slice(1)}`
  return n
}

// Catatan impor lama "Varian harga RKAS: kegiatan A; kegiatan B" bukan spesifikasi barang — dibuang.
export const bersihSpesifikasi = (v) => String(v || '').replace(/Varian harga RKAS:[^|]*/i, '').replace(/^[\s;—-]+|[\s;—-]+$/g, '').trim()
export function rapikanItem(it) {
  const volume = Number(it.volume) || 0
  const harga = Math.round(Number(it.harga) || 0)
  return {
    id: it.id || Math.random().toString(36).slice(2, 9),
    id_harga: it.id_harga || null,
    nama: rapikanNamaItem(it.nama, it.jenis),
    spesifikasi: bersihSpesifikasi(it.spesifikasi),
    jenis: it.jenis || 'barang',
    volume, satuan: String(it.satuan || '').trim(), harga, jumlah: Math.round(volume * harga),
    // Gelombang 3 (no. 25): jumlah dipesan bisa berbeda dari jumlah diterima (BAST). Pembayaran = jumlah BAST (volume).
    volume_pesan: it.volume_pesan === '' || it.volume_pesan == null || Number(it.volume_pesan) === volume ? null : Number(it.volume_pesan) || 0,
    harga_penawaran: Math.round(Number(it.harga_penawaran) || harga),
    harga_ssh: Math.round(Number(it.harga_ssh) || 0),
    kode_kegiatan: it.kode_kegiatan || '', kode_rekening: it.kode_rekening || '',
    uraian_rkas: it.uraian_rkas || '', harga_rkas: Math.round(Number(it.harga_rkas) || 0),
    kategori: it.kategori || kategoriRekening(it.kode_rekening || ''),
    // Belanja yang belum ada di RKAS: ditambahkan ke ARKAS saat pergeseran/perubahan
    luar_rkas: !!it.luar_rkas,
  }
}

export const totalItem = (item = []) => jumlah(item, (i) => i.jumlah)

/**
 * Diskon dari rekanan (persen atau nominal) atas seluruh item. Diskon dibagi ke tiap item sebanding nilainya,
 * sehingga jumlah item = nilai bersih setelah diskon → total, pajak (DPP) dan realisasi per uraian RKAS ikut benar.
 * Item menyimpan jumlah_kotor (volume × harga) dan diskon agar dokumen bisa menampilkan Subtotal − Diskon = Total.
 * diskon = { ada, jenis: 'persen' | 'nominal', nilai }
 */
export function nilaiDiskon(diskon, kotor) {
  if (!diskon?.ada || !kotor) return 0
  const v = Number(String(diskon.nilai ?? '').replace(',', '.')) || 0
  const n = diskon.jenis === 'persen' ? Math.round((kotor * Math.min(100, Math.max(0, v))) / 100) : Math.round(v)
  return Math.min(kotor, Math.max(0, n))
}
export function terapkanDiskon(item = [], diskon) {
  const kotor = item.reduce((s, i) => s + i.jumlah, 0)
  const d = nilaiDiskon(diskon, kotor)
  if (!d) return item.map(({ jumlah_kotor, diskon: _x, ...i }) => ({ ...i, jumlah: jumlah_kotor ?? i.jumlah }))
  let sisa = d
  return item.map((i, n) => {
    const potong = n === item.length - 1 ? sisa : Math.min(sisa, Math.round((d * i.jumlah) / kotor))
    sisa -= potong
    return { ...i, jumlah_kotor: i.jumlah, diskon: potong, jumlah: i.jumlah - potong }
  })
}
/** Jumlah diskon pada item (0 bila tidak ada) */
export const diskonItem = (item = []) => item.reduce((s, i) => s + (Number(i.diskon) || 0), 0)
/** Item dengan jumlah sebelum diskon (untuk baris tabel dokumen) */
export const itemKotor = (item = []) => item.map((i) => (i.jumlah_kotor != null ? { ...i, jumlah: i.jumlah_kotor } : i))
/** Label diskon untuk dokumen, mis. "Diskon (10%)" */
export const labelDiskon = (d) => (d?.ada && d.jenis === 'persen' ? `Diskon (${String(d.nilai).replace('.', ',')}%)` : 'Diskon')

/** Item menurut pesanan (surat pesanan, perencanaan, negosiasi): volume_pesan bila berbeda dari BAST */
export const itemPesanan = (item = []) => item.map((i) => (i.volume_pesan == null ? i : { ...i, volume: i.volume_pesan, jumlah: Math.round(i.volume_pesan * i.harga) - (Number(i.diskon) || 0), jumlah_kotor: Math.round(i.volume_pesan * i.harga) }))

/* ---------------- Gelombang 3: sumber dana, tahap, cara bayar, biaya admin, pembayaran bertahap ---------------- */
export const SUMBER_DANA_AWAL = 'BOSP-REG'
/** Tahap penyaluran: Januari–Juni = Tahap 1, Juli–Desember = Tahap 2 (bisa diubah per transaksi) */
export function tahapTransaksi(b) {
  if (b.tahap) return Number(b.tahap)
  const t = b.tgl_lunas || b.tgl_kwitansi || b.tgl_kegiatan || b.tgl_terima || b.tgl_pesanan || ''
  const bl = Number(String(t).slice(5, 7))
  return bl ? (bl <= 6 ? 1 : 2) : 1
}
const NAMA_SUMBER = { 'BOSP-REG': 'BOSP Reguler', 'BOSP-KIN': 'BOSP Kinerja', 'BOSP-AFR': 'BOSP Afirmasi', BOSDA: 'BOS Daerah', LAIN: 'Lainnya' }
export const namaSumberDana = (kode) => NAMA_SUMBER[kode || SUMBER_DANA_AWAL] || kode
/** Teks sumber dana lengkap untuk sampul/kwitansi: "Dana BOSP Reguler Tahap 1 Tahun 2026" */
export const teksSumberDana = (b) => `Dana ${namaSumberDana(b.sumber_dana)} Tahap ${tahapTransaksi(b)} Tahun ${b.tahun || String(b.tgl_lunas || b.tgl_pesanan || '').slice(0, 4)}`
/* SNP & komponen BOSP untuk sampul/kwitansi (arahan Dinas): tanpa awalan angka/huruf */
export const NAMA_SNP = { '01': 'Standar Kompetensi Lulusan', '02': 'Standar Isi', '03': 'Standar Proses', '04': 'Standar Pendidik dan Tenaga Kependidikan', '05': 'Standar Sarana dan Prasarana', '06': 'Standar Pengelolaan', '07': 'Standar Pembiayaan', '08': 'Standar Penilaian Pendidikan' }
export const NAMA_KOMPONEN = {
  '01': 'Penerimaan Murid Baru', '02': 'Pengembangan Perpustakaan', '03': 'Pelaksanaan Kegiatan Pembelajaran dan Ekstrakurikuler', '04': 'Pelaksanaan Kegiatan Asesmen dan Evaluasi Pembelajaran',
  '05': 'Pelaksanaan Administrasi Kegiatan Sekolah', '06': 'Pengembangan Profesi Guru dan Tenaga Kependidikan', '07': 'Pembiayaan Langganan Daya dan Jasa', '08': 'Pemeliharaan Sarana dan Prasarana Sekolah',
  '09': 'Penyediaan Alat Multimedia Pembelajaran', '10': 'Penyelenggaraan Kegiatan Peningkatan Kompetensi Keahlian', '11': 'Penyelenggaraan Kegiatan Keterserapan Lulusan', '12': 'Pembayaran Honor',
}
const dua = (x) => String(x || '').trim().padStart(2, '0')
/** Kode kegiatan sebuah transaksi (item, uraian honor, atau kode asli migrasi) */
export function kodeKegiatanTransaksi(b, daftar = null) {
  const k = daftar || [...(b.item || []).map((i) => i.kode_kegiatan), b.uraian_honor?.kode_kegiatan, b.kode_kegiatan]
  return [...new Set(k.map((x) => String(x || '').trim()).filter((x) => /^\d+\.\d+/.test(x)))]
}
/** { snp, komponen } dalam teks lengkap tanpa nomor, mis. "Standar Sarana dan Prasarana" & "Pemeliharaan Sarana dan Prasarana Sekolah" */
export function snpKomponen(b, daftar = null) {
  const kode = kodeKegiatanTransaksi(b, daftar)
  const snp = [...new Set(kode.map((x) => NAMA_SNP[dua(x.split('.')[0])]).filter(Boolean))].join('; ')
  const komponen = [...new Set(kode.map((x) => NAMA_KOMPONEN[dua(x.split('.')[1])]).filter(Boolean))].join('; ')
  return { snp, komponen }
}

/** Penerima pada kwitansi besar/sampul untuk transaksi banyak penerima: "Daftar terlampir" atau penerima pertama mewakili (no. 43) */
export function penerimaKwitansi(b) {
  const p = b.penerima || []
  if (p.length <= 1) return p[0] ? { nama: p[0].nama, nip: p[0].nip || '', sub: '' } : { nama: '', sub: '' }
  if (b.penerima_kwitansi === 'mewakili') return { nama: p[0].nama, nip: p[0].nip || '', sub: `Mewakili ${p.length} penerima (daftar terlampir)` }
  return { nama: 'Daftar terlampir', sub: `${p.length} penerima` }
}
export const CARA_BAYAR = { bank: { label: 'Non-tunai (bank)', ikon: 'Landmark' }, tunai: { label: 'Tunai', ikon: 'Banknote' } }
export const biayaAdmin = (b) => (b.biaya_admin?.ada ? Math.round(Number(b.biaya_admin.nilai) || 0) : 0)
/** Biaya pengiriman: ditanggung sekolah → ikut dibayar (masuk nilai transaksi); ditanggung toko → hanya dicantumkan */
export const biayaKirim = (b) => (b?.ongkir?.ada && b.ongkir.ditanggung === 'sekolah' ? Math.round(Number(b.ongkir.nilai) || 0) : 0)
/** Item + biaya admin bank yang sudah punya uraian RKAS sendiri: untuk realisasi & laporan, bukan untuk dokumen SPJ */
export function itemRealisasi(b) {
  const item = b?.item || [], u = b?.biaya_admin?.uraian, n = biayaAdmin(b || {})
  if (!n || !u) return item
  return [...item, { id: 'admin', nama: 'Biaya admin bank', jenis: 'admin', volume: 1, satuan: 'kali', harga: n, jumlah: n, kategori: kategoriRekening(u.kode_rekening), ...u }]
}
/** Jumlah uang keluar transaksi = nilai belanja + biaya pengiriman (sekolah) + biaya admin transfer (sesuai rekening koran) */
export const jumlahKeluar = (b) => (b?.total || 0) + biayaKirim(b) + biayaAdmin(b || {})
/** Syarat pembayaran sebelum transaksi boleh disimpan (belanja & honor) */
export function galatPembiayaan(f, total) {
  const g = []
  if (!f.sumber_dana) g.push('Sumber dana pembayaran belum dipilih.')
  if (f.pembayaran?.bertahap) {
    const p = Number(f.pembayaran.panjar) || 0
    if (!p) g.push('Panjar & Pelunasan: nilai panjar belum diisi.')
    else if (total && p >= total) g.push('Panjar & Pelunasan: nilai panjar harus lebih kecil dari jumlah transaksi.')
    if (!f.pembayaran.tgl_panjar) g.push('Panjar & Pelunasan: tanggal panjar belum diisi.')
  }
  if (f.biaya_admin?.ada && f.cara_bayar !== 'tunai' && !Number(f.biaya_admin.nilai)) g.push('Nilai biaya admin belum diisi.')
  if (f.ongkir?.ada && !Number(f.ongkir.nilai)) g.push('Nilai biaya pengiriman belum diisi.')
  if (f.perantara?.ada && !String(f.perantara.nama || '').trim()) g.push('Nama perantara belum diisi.')
  return g
}
/** Pembayaran: satu kali (bawaan) atau dua kali (panjar + pelunasan). Hasil [{ ke, jenis, tanggal, nilai }] */
export function daftarPembayaran(b) {
  const p = b.pembayaran
  // Nilai yang dibayar ke penyedia = belanja + biaya pengiriman ditanggung sekolah
  const bayar = (b.total || 0) + biayaKirim(b)
  if (!p?.bertahap) return [{ ke: 1, jenis: 'lunas', judul: 'Pembayaran', tanggal: b.tgl_lunas || '', nilai: bayar }]
  const panjar = Math.min(Math.round(Number(p.panjar) || 0), bayar)
  return [
    { ke: 1, jenis: 'panjar', judul: 'Panjar / Pembayaran I', tanggal: p.tgl_panjar || '', nilai: panjar },
    { ke: 2, jenis: 'pelunasan', judul: 'Pelunasan / Pembayaran II', tanggal: b.tgl_lunas || '', nilai: bayar - panjar },
  ]
}

/** Kategori transaksi: dari item terbanyak nilainya */
export function kategoriBelanja(item = []) {
  const per = {}
  item.forEach((i) => { per[i.kategori] = (per[i.kategori] || 0) + i.jumlah })
  return Object.entries(per).sort((a, b) => b[1] - a[1])[0]?.[0] || 'operasional'
}

/** Kelompok per kode kegiatan + rekening (dasar kwitansi besar & BNU) */
export function kelompokRekening(item = []) {
  const peta = new Map()
  item.forEach((i) => {
    const k = `${i.kode_kegiatan} ${i.kode_rekening}`.trim()
    if (!peta.has(k)) peta.set(k, { kunci: k, kode_kegiatan: i.kode_kegiatan, kode_rekening: i.kode_rekening, kategori: i.kategori, jumlah: 0, item: [] })
    const g = peta.get(k)
    g.jumlah += i.jumlah
    g.item.push(i)
  })
  return [...peta.values()]
}

/* ---------------- Status & tanggal ---------------- */

export const URUTAN_TANGGAL = [
  ['tgl_pesanan', 'Tanggal pesanan'], ['tgl_terima', 'Tanggal pemeriksaan & serah terima (BAST)'], ['tgl_proforma', 'Tanggal proforma'],
  ['tgl_invoice', 'Tanggal invoice'], ['tgl_lunas', 'Tanggal lunas bayar'], ['tgl_kwitansi', 'Tanggal kwitansi'],
]

/** Tanggal yang urutannya dikunci. SIPLah: proforma & invoice diterbitkan sistem mitra (invoice bisa terbit sesudah dibayar), jadi tidak ikut mengunci */
export const urutanTerkunci = (b) => URUTAN_TANGGAL.filter(([k]) => b.cara !== 'siplah' || (k !== 'tgl_proforma' && k !== 'tgl_invoice'))
/** Urutan dikunci: pesanan ≤ BAST ≤ proforma ≤ invoice ≤ lunas ≤ kwitansi. Hasil: daftar pesan galat */
export function periksaUrutanTanggal(b) {
  const galat = []
  let sebelum = null
  urutanTerkunci(b).forEach(([k, label]) => {
    const v = b[k]
    if (!v) return
    if (sebelum && v < sebelum.v) galat.push(`${label} tidak boleh sebelum ${sebelum.label.toLowerCase()}.`)
    sebelum = { v, label }
  })
  return galat
}

/** Status otomatis dari tanggal yang terisi */
export function statusBelanja(b) {
  if (b.jenis === 'honor') return b.tgl_lunas ? 'lunas' : b.tgl_kegiatan ? 'dipesan' : 'draf'
  if (b.tgl_lunas) return 'lunas'
  if (b.tgl_terima) return 'diterima'
  if (b.tgl_pesanan) return 'dipesan'
  return 'draf'
}

/** Tanggal realisasi (bulan masuk RKAS): lunas → kwitansi → terima → pesanan */
/** Pilihan saringan jenis transaksi (Semua Transaksi, Cetak Massal) — sesuai jenisTransaksi() */
export const JENIS_PILIHAN = ['Barang', 'Jasa', 'Barang & Jasa', 'Konsumsi', 'Belanja Modal', 'Honor', 'Transpor', 'Narasumber', 'Upah Kerja', 'Uang Saku/Hadiah', 'Insentif/Lainnya']
export const tanggalRealisasi = (b) => b.tgl_lunas || b.tgl_kwitansi || (b.jenis === 'honor' ? b.tgl_kegiatan : b.tgl_terima) || b.tgl_pesanan || ''
/** Angka BNU terkecil dari teks/objek BNU ("BNU 12, BNU 13" → 12); tanpa BNU → paling akhir */
export const nomorBnu = (v) => {
  const n = (typeof v === 'object' && v ? Object.values(v) : [v]).flatMap((x) => String(x || '').match(/\d+/g) || []).map(Number)
  return n.length ? Math.min(...n) : 1e9
}
/** Urutan baku transaksi: tanggal realisasi (lunas/rekening koran), lalu nomor BNU */
export const urutTglBnu = (a, b) => String(tanggalRealisasi(a)).localeCompare(String(tanggalRealisasi(b))) || nomorBnu(a.bnu) - nomorBnu(b.bnu)
/** Sama untuk baris laporan { tanggal, bnu } */
export const urutBarisTglBnu = (a, b) => String(a.tanggal || '').localeCompare(String(b.tanggal || '')) || nomorBnu(a.bnu) - nomorBnu(b.bnu)

/* ---------------- Pajak (dari tabel aturan — lihat utils/pajak.js) ---------------- */

/** Pajak per transaksi menurut aturan aktif (Pajak → Aturan Tarif) */
export const perkiraanPajak = (b) => pajakTerpilih(b)

export function rapikanPenerima(p, jenis) {
  const besaran = Math.round(Number(p.besaran) || 0)
  const volume = Number(p.volume) || 0
  const bruto = Math.round(besaran * volume)
  const otomatis = pph21Penerima({ ...p, sumber: p.sumber || 'pegawai' }, jenis, bruto)
  // Tarif manual hanya bila ditandai (pph21_manual); data lama tanpa tanda dihitung ulang menurut aturan
  const manual = !!p.pph21_manual && !(p.tarif_pph21 === '' || p.tarif_pph21 == null)
  const tarif = manual ? Number(p.tarif_pph21) || 0 : otomatis.tarif
  const pph21 = manual ? Math.round(bruto * tarif / 100) : otomatis.nilai
  return {
    sumber: p.sumber || 'pegawai', id: p.id || null, nama: String(p.nama || '').trim(), nip: p.nip || '', golongan: p.golongan || '',
    jabatan: p.jabatan || '', status_kepegawaian: p.status_kepegawaian || '', npwp: p.npwp || '', instansi: p.instansi || '',
    besaran, volume, satuan: p.satuan || '', hari: Number(p.hari) || 1, bruto,
    kategori_pph21: p.kategori_pph21 || '', kategori_pph21_hasil: otomatis.kategori, ptkp: p.ptkp || '', gaji_bruto: Math.round(Number(p.gaji_bruto) || 0),
    tarif_pph21: manual ? tarif : '', pph21_manual: manual, tarif_efektif: tarif, alasan_pph21: manual ? 'Diisi manual' : otomatis.alasan, pph21, diterima: bruto - pph21,
    // Uraian RKAS khusus penerima ini (mis. honor bulanan dengan kode rekening berbeda); kosong = ikut uraian utama
    uraian: p.uraian?.kode_rekening ? p.uraian : null,
  }
}

/** Syarat honor bulanan Pasal 43 Juknis BOSP (komponen pembayaran honor) */
export function syaratHonor(p) {
  if (!p || p.sumber === 'luar') return []
  const guru = /guru/i.test(p.jabatan || '')
  const asn = ['PNS', 'PPPK'].includes(String(p.status_kepegawaian || '').toUpperCase())
  const daftar = [{ syarat: 'Bukan ASN', ok: !asn }]
  if (guru) {
    daftar.push({ syarat: 'Tercatat di Dapodik', ok: !!p.status_dapodik && !/tidak|belum/i.test(String(p.status_dapodik)) })
    daftar.push({ syarat: 'Memiliki NUPTK', ok: !!p.nuptk })
    daftar.push({ syarat: 'Belum menerima TPG', ok: !p.terima_tpg })
  } else {
    daftar.push({ syarat: 'Ada SK penugasan Kepala Sekolah (nomor & berkas diunggah)', ok: !!p.sk_penugasan && !!p.berkas_sk_penugasan?.tautan })
  }
  return daftar
}

/** Uraian RKAS komponen pembayaran honor (komponen 12 / rekening ...0013) */
export const uraianHonorBulanan = (u) => !!u && (u.komponen === '12' || String(u.kode_rekening || '').endsWith('.0013'))

/* ---------------- Dokumen & kelengkapan ---------------- */

/** Daftar dokumen yang dibuat untuk satu transaksi (sesuai pilihan) */
export function dokumenTransaksi(b) {
  // Surat kuasa hanya berlaku bila dibayar melalui perantara
  return dokumenTransaksiAsli(b).filter((k) => k !== 'surat_kuasa' || (b.perantara?.ada && b.perantara.nama))
}
function dokumenTransaksiAsli(b) {
  if (b.jenis === 'honor') {
    // Dokumen bawaan jenis honor hanya dipakai bila transaksi belum pernah memilih dokumen (mis. data pindahan)
    const d = Object.keys(b.dokumen || {}).length ? { ...b.dokumen } : Object.fromEntries((JENIS_HONOR[b.jenis_honor]?.dokumen || []).map((k) => [k, true]))
    return ['sampul', 'kwitansi_besar', ...Object.keys(d).filter((k) => d[k] && !['sampul', 'kwitansi_besar'].includes(k))]
  }
  if (b.cara === 'siplah') return ['sampul', 'kwitansi_besar', ...[...new Set(['lampiran_nota', 'surat_kuasa', ...KUNCI_PENDUKUNG, 'foto', 'daftar_hadir', 'penerima_konsumsi', 'notulen', 'berita_acara_rapat', 'hadir_pekanan', 'tanda_terima_orang', 'tanda_terima_barang'])].filter((k) => b.dokumen?.[k])]
  const pilih = Object.keys(b.dokumen || {}).filter((k) => b.dokumen[k])
  return [...new Set([...DOKUMEN_WAJIB, ...pilih])]
}

/** Daftar periksa kelengkapan. foto = jumlah foto, arsip = { kunci: [berkas] } */
export function kelengkapan(b, { foto = b.jumlah_foto || 0 } = {}) {
  const dok = dokumenTransaksi(b)
  const arsip = b.arsip || {}
  const ada = (k) => (arsip[k] || []).length > 0
  const c = []
  const bnuKosong = kelompokRekening(b.item || []).filter((g) => !b.bnu?.[g.kunci]).length
  c.push({ kunci: 'item', judul: b.jenis === 'honor' ? 'Penerima & uraian RKAS' : 'Item & uraian RKAS', ok: (b.item || []).length > 0 && (b.item || []).every((i) => i.kode_rekening && i.kode_rekening !== '-' && i.kode_kegiatan),
    ket: (b.item || []).some((i) => !i.kode_kegiatan) ? 'belum dikaitkan ke RKAS' : '' })
  if (b.jenis !== 'honor') c.push({ kunci: 'penyedia', judul: 'Penyedia/rekanan', ok: !!b.rekanan?.nama_usaha })
  c.push({ kunci: 'tanggal', judul: 'Tanggal lengkap & berurutan', ok: !!b.tgl_lunas && !periksaUrutanTanggal(b).length })
  c.push({ kunci: 'bnu', judul: 'Nomor Buku Kas (BNU ARKAS)', ok: (b.item || []).length > 0 && bnuKosong === 0 })
  if (b.cara === 'siplah') {
    const kurang = DOKUMEN_SIPLAH.filter((d) => d.wajib !== false && !(b.siplah?.berkas?.[d.kunci])).length
    c.push({ kunci: 'siplah', judul: 'PDF dokumen mitra SIPLah', ok: kurang === 0, ket: kurang ? `${kurang} belum diunggah` : '' })
  }
  if (dok.includes('foto')) c.push({ kunci: 'foto', judul: 'Foto dokumentasi', ok: foto > 0, ket: foto ? `${foto} foto` : '' })
  c.push({ kunci: 'paket_ttd', judul: 'Paket SPJ bertanda tangan diunggah', ok: ada('paket_ttd') })
  if (b.jenis !== 'honor' && b.cara !== 'siplah' && !dok.includes('kwitansi_kecil')) c.push({ kunci: 'nota_asli', judul: 'Nota/kuitansi asli toko diunggah', ok: ada('nota_asli') })
  // Jenis dokumen tambahan yang ditetapkan khusus untuk transaksi ini
  ;(b.arsip_lain || []).forEach((x) => c.push({ kunci: x.kunci, judul: x.judul, ok: ada(x.kunci) }))
  return c
}

export const persenLengkap = (c) => (c.length ? Math.round((c.filter((x) => x.ok).length / c.length) * 100) : 0)

/** Singkatan rekanan untuk nomor invoice: "Toko Sejuk Jaya" → "TSJ" */
function singkatan(nama) {
  const k = String(nama || '').replace(/[^A-Za-z0-9 ]/g, ' ').split(/\s+/).filter(Boolean)
  return (k.length > 1 ? k.map((x) => x[0]).join('') : (k[0] || 'REK').slice(0, 4)).toUpperCase().slice(0, 6)
}

/** Isi pola nomor */
export function isiPola(pola, { urut, tanggal, rekanan }) {
  const d = tanggal ? new Date(tanggal + 'T00:00:00') : new Date()
  const bulan = d.getMonth() + 1
  const R = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII']
  return String(pola)
    .replaceAll('{urut3}', String(urut).padStart(3, '0'))
    .replaceAll('{urut}', String(urut))
    .replaceAll('{romawi}', R[bulan - 1])
    .replaceAll('{bulan}', String(bulan).padStart(2, '0'))
    .replaceAll('{tahun}', String(d.getFullYear()))
    .replaceAll('{rekanan}', singkatan(rekanan))
}

/** Jenis transaksi untuk daftar gabungan: Barang/Jasa/Konsumsi/Modal atau jenis honor (Honor, Transpor, Narasumber, …) */
export function jenisTransaksi(b) {
  if (b.jenis === 'honor') return JENIS_HONOR_LABEL[b.jenis_honor] || 'Honor'
  if (b.kategori === 'alat_mesin' || b.kategori === 'aset_lain') return 'Belanja Modal'
  const j = new Set((b.item || []).map((i) => i.jenis))
  if (j.has('konsumsi') && j.size === 1) return 'Konsumsi'
  if (j.has('jasa') && j.size === 1) return 'Jasa'
  if (j.has('jasa')) return 'Barang & Jasa'
  return 'Barang'
}
const JENIS_HONOR_LABEL = { honor: 'Honor', narasumber: 'Narasumber', transpor: 'Transpor', insentif: 'Insentif/Lainnya', upah: 'Upah Kerja', uang_saku: 'Uang Saku/Hadiah' }
/** Penyedia (belanja) atau ringkasan penerima (honor/transpor) */
export const pihakTransaksi = (b) => (b.jenis === 'honor'
  ? ((b.penerima || []).length === 1 ? b.penerima[0].nama : `${(b.penerima || []).length} penerima${b.penerima?.[0]?.nama ? ` (${b.penerima[0].nama}, dkk.)` : ''}`)
  : b.rekanan?.nama_usaha || '')
// BNU untuk tampilan: satu transaksi biasanya satu BNU (BKU tetap per rekening mengikuti ARKAS)
export const bnuTransaksi = (b) => [...new Set(Object.values(b.bnu || {}).map((v) => String(v || '').trim()).filter(Boolean))].join(', ')
