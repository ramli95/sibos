// Membaca dokumen PDF mitra SIPLah (Blibli, Telkom, Toko Ladang, …) untuk mengisi formulir belanja.
// Masukan: teks per baris (kolom dipisah " | ") hasil bacaBarisPdf. Modul murni — tanpa DOM.
// Dokumen satu pesanan biasanya: Dokumen Perencanaan, Surat Pesanan, BAST (+SHP/foto), Proforma Invoice,
// Invoice, Kuitansi. Nilai yang tidak ditemukan dibiarkan kosong — Bendahara tetap memeriksa sebelum simpan.

const BULAN = ['januari', 'februari', 'maret', 'april', 'mei', 'juni', 'juli', 'agustus', 'september', 'oktober', 'november', 'desember']
const dua = (n) => String(n).padStart(2, '0')

/** "28 Januari 2026" | "28/01/26" | "19/09/2026" | "2026-01-28" | "28-01-2026" → "2026-01-28" */
export function tanggalIso(s) {
  const t = String(s || '').toLowerCase()
  let m = t.match(/(\d{4})-(\d{2})-(\d{2})/)
  if (m) return `${m[1]}-${m[2]}-${m[3]}`
  m = t.match(/(\d{1,2})\s+(januari|februari|maret|april|mei|juni|juli|agustus|september|oktober|november|desember)\s+(\d{4})/)
  if (m) return `${m[3]}-${dua(BULAN.indexOf(m[2]) + 1)}-${dua(m[1])}`
  m = t.match(/tanggal\s+(\d{1,2})\s+bulan\s+(\w+)\s+tahun\s+(\d{4})/)
  if (m && BULAN.includes(m[2])) return `${m[3]}-${dua(BULAN.indexOf(m[2]) + 1)}-${dua(m[1])}`
  m = t.match(/(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})/)
  if (m) return `${m[3].length === 2 ? '20' + m[3] : m[3]}-${dua(m[2])}-${dua(m[1])}`
  return ''
}

/** "Rp2.320.000" | "Rp. 9,327,000" | "2.320.000" → 2320000 (tanpa desimal) */
export const angka = (s) => Number(String(s || '').replace(/[^\d]/g, '')) || 0

export const MITRA = [
  { nama: 'Blibli', re: /blibli|bilbli|global digital niaga/i },
  { nama: 'Telkom (PaDi UMKM)', re: /siplah\s*telkom|telkom indonesia/i },
  { nama: 'Toko Ladang', re: /toko\s*ladang|tokoladang|ladang karya/i },
  { nama: 'Tokopedia', re: /tokopedia/i },
  { nama: 'Eduqu', re: /eduqu/i },
  { nama: 'Mbizmarket', re: /mbiz/i },
]

// Jenis dokumen: dikenali dari baris-baris awal halaman pertama (urutan penting)
export const JENIS_PDF = [
  { kunci: 'foto_bast', re: /lampiran\s+gambar|foto\s+bast|gambar\s+bast/i },
  { kunci: 'perencanaan', re: /dokumen\s+perencanaan/i },
  { kunci: 'proforma', re: /proforma/i },
  { kunci: 'shp', re: /surat\s+hasil\s+pemeriksaan/i },
  { kunci: 'bast', re: /berita\s+acara\s+serah\s+terima/i },
  { kunci: 'kwitansi', re: /^(kw|ku)i?tansi/i },
  { kunci: 'invoice', re: /\binvoice\b/i },
  { kunci: 'sp', re: /surat\s+pesanan/i },
]

export function kenaliJenis(halaman, namaBerkas = '') {
  const awal = (halaman[0] || []).slice(0, 8)
  for (const j of JENIS_PDF) if (awal.some((b) => j.re.test(b.replace(/\s*\|\s*/g, ' ').trim()))) return j.kunci
  const n = namaBerkas.toLowerCase()
  if (/gambar|foto/.test(n)) return 'foto_bast'
  if (/proforma/.test(n)) return 'proforma'
  if (/kw?u?itansi|kuitansi/.test(n)) return 'kwitansi'
  if (/invoice/.test(n)) return 'invoice'
  if (/bast/.test(n)) return 'bast'
  if (/shp/.test(n)) return 'shp'
  if (/spk|surat.pesanan|^po|_po/.test(n)) return 'sp'
  if (/perencanaan/.test(n)) return 'perencanaan'
  return ''
}

const sel = (b) => b.split(/\s*\|\s*/).map((x) => x.trim()).filter(Boolean)
const sesudahTitikDua = (s) => String(s || '').replace(/^[^:]*:\s*/, '').trim()

/** Nilai pada baris berlabel ("Label : nilai" atau "Label | : nilai"); kolom = label berada di sel ke-berapa */
function nilaiLabel(baris, re, sah = () => true) {
  for (const b of baris) {
    const s = sel(b)
    for (let i = 0; i < s.length; i++) {
      const m = s[i].match(re)
      if (!m) continue
      const sisa = s[i].slice(m.index + m[0].length).replace(/^\s*:?\s*/, '').trim()
      if (sisa && sah(sisa)) return sisa
      const lanjut = (s[i + 1] || '').replace(/^:\s*/, '').trim()
      if (!sisa && lanjut && sah(lanjut)) return lanjut
    }
  }
  return ''
}

/** Nilai di bawah judul kolom ("Dari: | Kepada: | Nomor Order:" → baris berikutnya kolom sama) */
function bawahJudul(baris, re, geser = 1) {
  for (let i = 0; i < baris.length - geser; i++) {
    const s = sel(baris[i])
    const k = s.findIndex((x) => re.test(x))
    if (k < 0) continue
    const bawah = sel(baris[i + geser])
    if (bawah.length === s.length) return bawah[k] || ''
    if (k === 0) return bawah[0] || ''
    if (k === s.length - 1) return bawah[bawah.length - 1] || ''
    return bawah[k] || ''
  }
  return ''
}

const rapiNama = (s) => String(s || '').replace(/\s+/g, ' ').trim()
const rapiNpwp = (s) => String(s || '').replace(/[^\d]/g, '')

/* ---------------- Rincian barang ---------------- */

const RP = 'Rp\\.?\\s?([\\d.,]+)'
const LEWATI = /^(barang\s+kena\s+ppn|barang\s+tidak|jasa\s+kena|rincian\s+pekerjaan|no\b|barang\/jasa|sebelum|harga|ppn|item|dipesan|pesanan|pesan\s+terima|dpp|https?:|halaman|total|siplah\s|-$)/i
const BUKAN_BARANG = /ongkos\s*kirim|jasa\s*pengiriman|biaya\s*pengiriman/i

function itemBlibliSp(baris) {
  // Nama di baris-baris sebelum "1 | 10 | Unit | Rp54.054 | Rp540.540"
  const re = new RegExp(`^(\\d+)\\s*\\|\\s*([\\d.]+|-)\\s*\\|\\s*([^|]+?)\\s*\\|\\s*${RP}\\s*\\|\\s*${RP}$`)
  const hasil = []
  let nama = []
  for (const b of baris) {
    const m = b.match(re)
    if (m) { hasil.push({ no: Number(m[1]), nama: rapiNama(nama.join(' ')), volume: angka(m[2]), satuan: m[3] === '-' ? '' : m[3], harga_dpp: angka(m[4]) }); nama = []; continue }
    if (LEWATI.test(b) || /\|/.test(b) || /^Barang\s*>|^>|^Aksesoris/i.test(b)) { if (/^(barang\s+kena|rincian)/i.test(b)) nama = []; continue }
    nama.push(b)
  }
  return hasil
}

function ppnPerNomor(baris) {
  // Invoice Blibli/Toko Ladang: "<no> … | Rp<dpp> | Rp<ppn> | <pesan> | <terima> | Rp<total>"
  const re = new RegExp(`^(\\d+)\\b.*?\\|\\s*${RP}\\s*\\|\\s*${RP}\\s*\\|\\s*([\\d.]+|-)\\s*\\|\\s*([\\d.]+|-)\\s*\\|\\s*${RP}$`)
  const peta = new Map()
  baris.forEach((b) => { const m = b.match(re); if (m) peta.set(Number(m[1]), { dpp: angka(m[2]), ppn: angka(m[3]), pesan: angka(m[4]), terima: angka(m[5]) }) })
  return peta
}

function itemTelkom(baris) {
  // SP: "Nama | Rp67.567 | Rp7.433 | 1 Pcs | Rp67.567" · Invoice: "Nama | Rp67.567 | Rp7.433 | 1 | 1 | Rp67.567"
  const re = new RegExp(`^([^|]+?)\\s*\\|\\s*${RP}\\s*\\|\\s*${RP}\\s*\\|\\s*([\\d.]+)(?:\\s+([^|]+?))?\\s*\\|\\s*(?:([\\d.]+)\\s*\\|\\s*)?${RP}$`)
  return baris.map((b) => b.match(re)).filter(Boolean).map((m, i) => ({
    no: i + 1, nama: rapiNama(m[1]), volume: angka(m[6] ?? m[4]), volume_pesan: angka(m[4]), satuan: (m[5] || '').trim(), harga_dpp: angka(m[2]), ppn: angka(m[3]),
  }))
}

function itemTokoLadangSp(baris) {
  // "1 Sticky Notes 76x51 | 20 | PCS | Rp. 9,000 | Rp. 180,000" (harga termasuk pajak) lalu baris PPN/DPP
  const re = new RegExp(`^(\\d+)\\s+(.+?)\\s*\\|\\s*([\\d.,]+)\\s*\\|\\s*([^|]+?)\\s*\\|\\s*${RP}\\s*\\|\\s*${RP}$`)
  const hasil = []
  baris.forEach((b) => {
    const m = b.match(re)
    if (m) { hasil.push({ no: Number(m[1]), nama: rapiNama(m[2]), volume: angka(m[3]), satuan: m[4].trim(), harga: angka(m[5]) }); return }
    const p = b.match(/^PPN\s*\(\d+%\)\s*:\s*Rp\.?\s*([\d.,]+)/i)
    if (p && hasil.length) hasil[hasil.length - 1].ppn = angka(p[1])
    const d = b.match(/^DPP\s+PPH\s*:\s*Rp\.?\s*([\d.,]+)/i)
    if (d && hasil.length) hasil[hasil.length - 1].harga_dpp = angka(d[1])
  })
  return hasil
}

function itemTokoLadangInvoice(baris) {
  // "1 Sticky Notes 76x51 | Rp. 8,108 | Rp. 892 | 20 | 20 | Rp. 162,160" — nama bisa berlanjut di baris berikutnya
  const re = new RegExp(`^(\\d+)\\s+(.+?)\\s*\\|\\s*${RP}\\s*\\|\\s*${RP}\\s*\\|\\s*([\\d.]+)\\s*\\|\\s*([\\d.]+)\\s*\\|\\s*${RP}$`)
  const hasil = []
  baris.forEach((b) => {
    const m = b.match(re)
    if (m) { hasil.push({ no: Number(m[1]), nama: rapiNama(m[2]), harga_dpp: angka(m[3]), ppn: angka(m[4]), volume_pesan: angka(m[5]), volume: angka(m[6]) }); return }
    const akhir = hasil[hasil.length - 1]
    if (akhir && !/\|/.test(b) && !/^\d+\s*X\s*Rp|^=\s*Rp|^No\b|^sebelum|^Pesan|^https?:/i.test(b) && b.length < 60 && !akhir._tutup) akhir.nama = rapiNama(`${akhir.nama} ${b}`)
    if (akhir && /^=\s*Rp/i.test(b)) akhir._tutup = true
  })
  return hasil
}

/** Gabungkan item dari SP & invoice: nama, volume (diterima), satuan, harga termasuk PPN */
function satukanItem(sp, inv) {
  const dasar = sp.length ? sp : inv
  return dasar.map((x, i) => {
    const y = inv.find((z) => z.no === x.no) || inv[i] || {}
    const ppn = x.ppn ?? y.ppn ?? 0
    const dpp = x.harga_dpp ?? y.harga_dpp ?? 0
    const harga = x.harga || (dpp ? dpp + ppn : 0)
    return {
      nama: x.nama || y.nama || '', satuan: x.satuan || y.satuan || '',
      volume: y.volume || x.volume || 0, volume_pesan: y.volume_pesan || x.volume_pesan || x.volume || 0,
      harga, harga_dpp: dpp, ppn,
    }
  }).filter((it) => it.nama && !(BUKAN_BARANG.test(it.nama) && !it.harga))
}

/* ---------------- Uraikan satu pesanan ---------------- */

/**
 * dok: [{ nama, halaman: [[baris…]…] }] — PDF satu pesanan (urutan bebas)
 * Hasil: { mitra, jenis{kunci: indeks}, nomor_order, nomor_sp, nomor_bast, nomor_invoice, tgl_pesanan, tgl_terima, tgl_invoice, tgl_lunas,
 *          penyedia{nama_usaha, npwp, alamat, telepon, pemilik, jabatan}, item[], total, ppn, pph22, peringatan[] }
 */
export function uraikanSiplah(dok) {
  const semua = dok.flatMap((d) => d.halaman.flat())
  const teks = semua.join('\n')
  const mitra = MITRA.find((m) => m.re.test(teks))?.nama || ''
  const berkas = dok.map((d) => ({ ...d, jenis: kenaliJenis(d.halaman, d.nama) }))
  const ambil = (j) => berkas.find((d) => d.jenis === j)
  const baris = (j) => ambil(j)?.halaman.flat() || []
  const sp = baris('sp'), bast = baris('bast'), inv = baris('invoice'), pro = baris('proforma'), kw = baris('kwitansi'), shp = baris('shp')
  const tagihan = inv.length ? inv : pro

  // Nomor
  const nomor_order = nilaiLabel(semua, /^Nomor\s+(Order|Pesanan)\b/i) || bawahJudul(semua, /^Nomor Order:?$/i) || nilaiLabel(semua, /^No\.\s*Pesanan\b/i)
  const nomor_sp = nilaiLabel(sp, /^Nomor\s+(Surat\s+Pesanan|SP)\b/i) || nilaiLabel(semua, /^Nomor\s+Surat\s+Pesanan\b/i) || bawahJudul(semua, /^NO\.\s*SURAT\s+PESANAN$/i)
  const noDok = (b) => { for (const x of b.slice(0, 12)) { const m = x.match(/\b(?:NO|Nomor|No\.)\s*:?\s*([A-Z0-9][\w/.-]{5,})/i); if (m) return m[1] } return '' }
  let nomor_bast = noDok(bast)
  if (/^BAST\/[^/]+$/i.test(nomor_bast)) { const i = bast.findIndex((x) => x.includes(nomor_bast)); const lanjut = bast[i + 1] || ''; if (/^\/\S+$/.test(lanjut)) nomor_bast += lanjut }
  const nomor_invoice = nilaiLabel(inv, /^(Invoice\s+No\.?|No\.\s*Invoice)/i) || (inv.length ? noDok(inv) : '')
  const nomor_kwitansi = nilaiLabel(kw, /^Nomor(\s+Kwitansi)?\b/i, (v) => /\d/.test(v)) || [bawahJudul(kw, /^Nomor Kwitansi$/i), (kw[kw.findIndex((x) => /Nomor Kwitansi/i.test(x)) + 2] || '')].filter((x) => /\d/.test(x)).join('')

  // Tanggal
  const tgl_pesanan = tanggalIso(nilaiLabel(sp, /^Tanggal\s+(Pesanan|SP)\b/i) || nilaiLabel(semua, /^Tanggal\s+(Pesanan|Pemesanan|SP)\b/i))
  const tgl_terima = tanggalIso(nilaiLabel(bast, /^Tanggal\s+Barang\s+diterima/i) || (bast.find((x) => /pada\s+(tanggal\s+)?pada\s+hari\s+ini|pada\s+hari\s+ini/i.test(x)) || '') || nilaiLabel(tagihan, /^Diterima:/i) || nilaiLabel(shp, /^Tanggal/i))
  const tgl_invoice = tanggalIso(nilaiLabel(inv, /^Tanggal\s+(Invoice|Dokumen)\b/i) || bawahJudul(inv, /^Tanggal Dokumen/i))
  const tglKw = tanggalIso(nilaiLabel(kw, /^Tanggal\s+Pembayaran/i) || kw.find((x) => /\d{4}\s*$/.test(x) && /,\s*\d{1,2}\s+\w+\s+\d{4}/.test(x)) || '')
  const tgl_lunas = tglKw || tgl_invoice

  // Penyedia
  const nama_usaha = rapiNama(
    nilaiLabel(semua, /^Nama\s+Penyedia:?/i) || nilaiLabel(bast, /^Nama\s+Perusahaan/i) || bawahJudul(tagihan, /^PENYEDIA$/i)
    || bawahJudul(tagihan, /^Dari:?$/i) || bawahJudul(sp, /^Penyedia:?$/i),
  )
  // NPWP penyedia — lewati NPWP platform SIPLah di kepala halaman ("NPWP Mitra …", "NPWP: 01.000.013.1-093.000")
  const platform = new Set(dok.flatMap((d) => d.halaman.flatMap((h) => h.slice(0, 6))).filter((b) => /NPWP/i.test(b) && !/Penyedia|Satdik/i.test(b)).map((b) => rapiNpwp((b.match(/NPWP[^\d]*([\d.\-]{15,})/i) || [])[1])).filter(Boolean))
  const adaDigit = (v) => rapiNpwp(v).length >= 15 && !platform.has(rapiNpwp(v))
  const npwpTeks = [
    nilaiLabel(semua, /^NPWP\s+Penyedia:?/i, adaDigit), bawahJudul(semua, /^NPWP Penyedia:?$/i),
    ...semua.map((x) => sel(x)[0] || '').filter((c) => /^NPWP\s*:\s*[\d.\-]{15,}$/i.test(c)),
    nilaiLabel(bast.slice(0, 25), /^NPWP\b/i, adaDigit),
  ].find(adaDigit) || ''
  const alamat = rapiNama(nilaiLabel(bast, /^Alamat\s+Perusahaan/i) || nilaiLabel(semua, /^Alamat\s+Penyedia:?/i))
  const telepon = rapiNpwp(nilaiLabel(bast, /^No\.?\s*(Telp|Telepon)\b/i) || nilaiLabel(semua, /^Kontak\s+Penyedia:?/i))
  const iPihak = bast.findIndex((x) => /^1\.?\s*Nama\b/i.test(x))
  const pemilik = rapiNama(iPihak >= 0 ? sesudahTitikDua(bast[iPihak].replace(/\s*\|\s*/g, ' ')) : '')
  const jabatan = iPihak >= 0 ? sesudahTitikDua((bast.slice(iPihak + 1, iPihak + 3).find((x) => /^Jabatan/i.test(x)) || '').replace(/\s*\|\s*/g, ' ')) : ''

  // Item
  let item = []
  if (/Toko Ladang/.test(mitra)) item = satukanItem(itemTokoLadangSp(sp), itemTokoLadangInvoice(tagihan))
  else if (/Telkom/.test(mitra)) item = satukanItem(itemTelkom(sp), itemTelkom(tagihan))
  else {
    const dariSp = itemBlibliSp(sp)
    const ppn = ppnPerNomor(tagihan)
    item = satukanItem(dariSp.map((x) => ({ ...x, ppn: ppn.get(x.no)?.ppn, volume_pesan: x.volume, volume: ppn.get(x.no)?.terima || x.volume })), [])
    if (!item.length) item = satukanItem(itemTelkom(sp), itemTelkom(tagihan))
  }

  // Ringkasan nilai
  const cari = (re) => { for (const b of [...tagihan, ...sp, ...kw]) { const s = sel(b); const i = s.findIndex((x) => re.test(x)); if (i >= 0) { const v = s.slice(i).find((x) => /\d/.test(x) && !re.test(x)) || s[i].replace(re, ''); if (angka(v)) return angka(v) } } return 0 }
  const total = cari(/^(GRAND\s+TOTAL|Total\s+Pembayaran|Total\s+Tagihan)/i) || cari(/^Jumlah(\s+RP)?$/i)
  const ppn = cari(/^PPN\s*\(?\d+%\)?(\s*\(Rp\))?(\s*\*)?$|^PPN 12% \(Barang\/Jasa\)$/i)
  const pph22 = cari(/^PPh\s+(Pasal\s+)?22|^PPh\s*\(Rp\)$/i)

  const peringatan = []
  const jumlahItem = item.reduce((s, it) => s + it.volume * it.harga, 0)
  if (total && item.length && Math.abs(jumlahItem - total) > Math.max(10, item.length * 2)) peringatan.push(`Jumlah rincian ${jumlahItem.toLocaleString('id-ID')} berbeda dari total dokumen ${total.toLocaleString('id-ID')} (pembulatan harga per item). Periksa harga satuan.`)
  if (!mitra) peringatan.push('Mitra SIPLah tidak dikenali — pilih manual.')
  if (!item.length) peringatan.push('Rincian barang tidak terbaca — tambahkan item manual.')
  berkas.filter((d) => !d.jenis).forEach((d) => peringatan.push(`Jenis dokumen "${d.nama}" tidak dikenali.`))

  return {
    mitra, berkas: berkas.map((d) => ({ nama: d.nama, jenis: d.jenis })),
    nomor_order: (nomor_order || nomor_sp).split(/\s/)[0], nomor_sp: nomor_sp.split(/\s/)[0], nomor_bast, nomor_invoice: nomor_invoice.split(/\s/)[0], nomor_kwitansi: nomor_kwitansi.replace(/\s+/g, ''),
    tgl_pesanan, tgl_terima, tgl_invoice, tgl_lunas,
    penyedia: { nama_usaha, npwp: rapiNpwp(npwpTeks), alamat, telepon, pemilik, jabatan },
    item, total, ppn, pph22, peringatan,
  }
}

/** Kunci arsip SIPLah untuk tiap jenis PDF */
export const KUNCI_ARSIP = { sp: 'sp', bast: 'bast', invoice: 'invoice', kwitansi: 'kwitansi', proforma: 'proforma', perencanaan: 'perencanaan', shp: 'shp', foto_bast: 'foto_bast' }
