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

// Berkas dibuat dari Template_Contoh.xlsx asli BPD (public/templat) agar persis sama: shared string + gaya quotePrefix
// (tanda ' di depan NIP/NO_TLP/NO_REK seperti diketik '12345 di Excel), komentar kolom & pengaturan lain dipertahankan.
export const TEMPLAT_MULTI = 'templat/multi-transaksi-bpd.xlsx'
const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const KOL = ['A', 'B', 'C', 'D', 'E']

/** Isi berkas .xlsx (Uint8Array) dari templat BPD (ArrayBuffer) */
export async function bukuMulti(baris, templat) {
  const JSZip = (await import('jszip')).default
  const zip = await JSZip.loadAsync(templat, { createFolders: false }) // tanpa entri folder, seperti berkas Excel asli
  const ss = []
  const idx = new Map()
  const str = (t) => { if (!idx.has(t)) { idx.set(t, ss.length); ss.push(t) } return idx.get(t) }
  const sel = (r, c, v, kutip) => {
    if (c === 4 && r > 1) return `<c r="E${r}"><v>${Math.round(Number(v) || 0)}</v></c>`
    const t = String(v ?? '').trim()
    if (!t) return '' // sel kosong tidak ditulis (seperti Excel)
    return `<c r="${KOL[c]}${r}"${kutip ? ' s="1"' : ''} t="s"><v>${str(t)}</v></c>`
  }
  const rows = [`<row r="1" spans="1:5" x14ac:dyDescent="0.3">${KOLOM_MULTI.map((k, c) => sel(1, c, k, false)).join('')}</row>`]
  baris.forEach((b, i) => {
    const r = i + 2
    rows.push(`<row r="${r}" spans="1:5" x14ac:dyDescent="0.3">${[b.nip, b.nama, b.no_tlp, b.no_rek, b.nominal].map((v, c) => sel(r, c, v, c !== 1 && c !== 4)).join('')}</row>`)
  })
  const akhir = baris.length + 1
  let sheet = await zip.file('xl/worksheets/sheet1.xml').async('string')
  sheet = sheet.replace(/<dimension ref="[^"]*"\/>/, `<dimension ref="A1:E${akhir}"/>`)
    .replace(/<selection [^>]*\/>/, '<selection activeCell="A1" sqref="A1"/>')
    .replace(/<sheetData>[\s\S]*<\/sheetData>/, `<sheetData>${rows.join('')}</sheetData>`)
  zip.file('xl/worksheets/sheet1.xml', sheet, { createFolders: false })
  zip.file('xl/sharedStrings.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="${ss.length}" uniqueCount="${ss.length}">${ss.map((t) => `<si><t>${esc(t)}</t></si>`).join('')}</sst>`, { createFolders: false })
  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' })
}

/** Buat & unduh berkas .xlsx */
export async function unduhMulti(baris, namaBerkas = 'Multi-Transaksi.xlsx') {
  const { unduhBlob } = await import('./excel')
  const res = await fetch(import.meta.env.BASE_URL + TEMPLAT_MULTI)
  if (!res.ok) throw new Error('Templat BPD tidak ditemukan. Periksa koneksi internet.')
  const isi = await bukuMulti(baris, await res.arrayBuffer())
  unduhBlob(isi, namaBerkas.replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim(), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
}
