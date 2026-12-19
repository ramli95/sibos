// Berkas "Multi - Transaksi" CMS Bank Sulselbar (tnt.banksulselbar.co.id → Transaksi Non Tunai → Multi - Transaksi).
// Format mengikuti Template_Contoh.xlsx dari BPD: Sheet1, kolom NIP | NAMA_PENERIMA | NO_TLP | NO_REK | NOMINAL.
// NIP, NO_TLP, NO_REK ditulis sebagai teks (angka nol di depan & digit panjang tidak hilang); NOMINAL angka.
// Isian yang diubah pengguna disimpan di f.multi_transaksi.data[kunci] dan diingat untuk transaksi berikutnya.

export const KOLOM_MULTI = ['NIP', 'NAMA_PENERIMA', 'NO_TLP', 'NO_REK', 'NOMINAL']
export const NIP_AWAL = 10001 // pengganti NIP bila kosong (seperti contoh BPD)

const digit = (v) => String(v ?? '').replace(/\D/g, '')
// Pegawai dikenali lewat id; orang luar lewat nama (id-nya baru ada setelah transaksi disimpan)
export const kunciOrang = (p) => (p.sumber !== 'luar' && p.id ? `pegawai:${p.id}` : `nama:${String(p.nama || '').trim().toLowerCase()}`)

/** Nomor HP ke bentuk 08…: 62812… / +62 812… / 812… → 0812… */
export function rapikanTelepon(v) {
  let d = digit(v)
  if (!d) return ''
  if (d.startsWith('62')) d = '0' + d.slice(2)
  else if (d.startsWith('8')) d = '0' + d
  return d
}

const bankSulselbar = (b) => /sulsel|bpd/i.test(String(b || ''))

/** Rekening pegawai: utamakan rekening Bank Sulselbar (rekening utama atau rekening lain) */
export function rekeningPegawai(g) {
  if (!g) return null
  const semua = [{ bank: g.bank, no_rekening: g.no_rekening, atas_nama: g.atas_nama_rekening }, ...(Array.isArray(g.rekening_lain) ? g.rekening_lain : [])]
    .filter((r) => digit(r?.no_rekening))
  return semua.find((r) => bankSulselbar(r.bank)) || semua[0] || null
}

/** Nama tanpa gelar, huruf kapital (nama rekening) */
const namaPolos = (s) => String(s || '').replace(/,.*$/, '').replace(/^((dr|drs|dra|ir|h|hj|prof)\.?\s+)+/i, '').replace(/\s+/g, ' ').trim().toUpperCase()

/** Ingatan isian dari transaksi lain (terbaru menang): kunciOrang → { nip, no_tlp, no_rek, nama } */
export function ingatanMulti(daftarBelanja = [], kecualiId = null) {
  const m = new Map()
  ;[...daftarBelanja].filter((b) => b.id !== kecualiId && b.multi_transaksi?.data)
    .sort((a, b) => String(a.tgl_lunas || a.tgl_kegiatan || '').localeCompare(String(b.tgl_lunas || b.tgl_kegiatan || '')))
    .forEach((b) => Object.entries(b.multi_transaksi.data).forEach(([k, v]) => m.set(k, { ...(m.get(k) || {}), ...Object.fromEntries(Object.entries(v || {}).filter(([, x]) => x)) })))
  return m
}

/**
 * Baris berkas multi transaksi.
 * penerima: hasil rapikanPenerima; f: formulir (multi_transaksi, cara_pajak); bahan: { pegawai, orangLuar }
 * Hasil: [{ kunci, nip, nama, no_tlp, no_rek, nominal, bank, cek: [teks peringatan], sumberRek }]
 */
export function barisMulti(penerima, f, bahan = {}, ingatan = new Map()) {
  const atur = f.multi_transaksi || {}
  const ubah = atur.data || {}
  const bersih = (atur.nominal || (f.cara_pajak === 'potong' || !f.cara_pajak ? 'bersih' : 'bruto')) === 'bersih'
  let urut = NIP_AWAL
  const baris = (penerima || []).filter((p) => p.nama).map((p) => {
    const kunci = kunciOrang(p)
    const u = ubah[kunci] || {}
    const lalu = ingatan.get(kunci) || {}
    const g = p.sumber !== 'luar' && p.id ? (bahan.pegawai || []).find((x) => x.id === p.id) : null
    const o = p.sumber === 'luar' && p.id ? (bahan.orangLuar || []).find((x) => x.id === p.id) : null
    const r = rekeningPegawai(g)
    const no_rek = digit(u.no_rek || r?.no_rekening || lalu.no_rek)
    const nipAsli = digit(u.nip || p.nip || g?.nip || lalu.nip)
    return {
      kunci, sumber: p.sumber || 'pegawai',
      nip: nipAsli || (atur.nip_kosong === 'kosong' ? '' : String(urut++)), nipOtomatis: !nipAsli,
      nama: String(u.nama || r?.atas_nama || lalu.nama || namaPolos(g?.nama || p.nama)).toUpperCase().trim(),
      no_tlp: rapikanTelepon(u.no_tlp || g?.no_wa || o?.no_wa || lalu.no_tlp),
      no_rek, bank: u.no_rek ? '' : r?.bank || '',
      nominal: Math.max(0, Math.round(bersih ? (p.diterima ?? p.bruto - (p.pph21 || 0)) : p.bruto)),
      asal: { nip: p.nip || g?.nip || '', no_rek: r?.no_rekening || lalu.no_rek || '', no_tlp: g?.no_wa || o?.no_wa || lalu.no_tlp || '' },
    }
  })
  // Pemeriksaan
  const hitungRek = baris.reduce((m, b) => (b.no_rek ? m.set(b.no_rek, (m.get(b.no_rek) || 0) + 1) : m), new Map())
  baris.forEach((b) => {
    b.cek = []
    if (!b.no_rek) b.cek.push('Nomor rekening belum ada')
    else if (b.no_rek.length < 10) b.cek.push('Nomor rekening terlalu pendek')
    else if (hitungRek.get(b.no_rek) > 1) b.cek.push('Nomor rekening sama dengan penerima lain')
    if (b.bank && !bankSulselbar(b.bank)) b.cek.push(`Rekening ${b.bank}, bukan Bank Sulselbar`)
    if (!b.no_tlp) b.cek.push('Nomor HP belum ada')
    if (!b.nominal) b.cek.push('Nominal 0')
  })
  return baris
}

/** Keterangan transaksi CMS (maks. 100 karakter) */
export function keteranganMulti(f) {
  const t = String(f.nama_pekerjaan || 'Pembayaran honor').replace(/\s+/g, ' ').trim()
  return t.length > 100 ? t.slice(0, 99).trimEnd() + '…' : t
}

/** Isi berkas .xlsx sesuai template BPD (ArrayBuffer) */
export async function bukuMulti(baris) {
  const ExcelJS = (await import('exceljs')).default
  const wb = new ExcelJS.Workbook()
  wb.creator = 'SIBOS'
  const ws = wb.addWorksheet('Sheet1')
  ws.columns = [{ width: 22 }, { width: 32 }, { width: 16 }, { width: 24 }, { width: 14 }]
  ws.addRow(KOLOM_MULTI)
  baris.forEach((b) => {
    const r = ws.addRow([String(b.nip || ''), b.nama, String(b.no_tlp || ''), String(b.no_rek || ''), Number(b.nominal) || 0])
    ;[1, 3, 4].forEach((c) => { r.getCell(c).numFmt = '@' })
  })
  return wb.xlsx.writeBuffer()
}

/** Buat & unduh berkas .xlsx */
export async function unduhMulti(baris, namaBerkas = 'Multi-Transaksi.xlsx') {
  const { unduhBlob } = await import('./excel')
  unduhBlob(await bukuMulti(baris), namaBerkas.replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim(), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
}
