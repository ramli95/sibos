// Pengurai dokumen pajak (modul murni, tanpa layanan AI): teks PDF atau hasil OCR gambar → data setoran.
//   e-Billing Coretax   → kode billing, nominal, KAP-KJS, masa, uraian
//   Bukti bayar/BPN     → NTPN, kode billing, tanggal bayar, nominal, NTB (aplikasi bank, CMS, Kantor Pos, BPN Coretax)
//   Bukti potong        → nomor bukti potong (BPPU/BP21/BPA…), masa, DPP, tarif, PPh, nama yang dipotong
//   Faktur pajak        → nomor seri faktur, DPP, PPN
// Lalu dicocokkan ke kewajiban pajak terutang di SIBOS.
import { bedaBulat } from '@/utils/pajak'

const BULAN = { jan: 1, feb: 2, mar: 3, apr: 4, mei: 5, may: 5, jun: 6, jul: 7, agu: 8, ags: 8, agt: 8, aug: 8, sep: 9, okt: 10, oct: 10, nov: 11, nop: 11, des: 12, dec: 12 }
const pad = (n) => String(n).padStart(2, '0')
const tglSah = (y, m, d) => (y >= 2015 && y < 2100 && m >= 1 && m <= 12 && d >= 1 && d <= new Date(y, m, 0).getDate() ? `${y}-${pad(m)}-${pad(d)}` : null)

/** "Rp46.847,00" / "46.847" / "46,847.00" → 46847 */
export function uang(s) {
  let t = String(s ?? '').replace(/[^\d.,]/g, '').replace(/[.,]+$/, '')
  if (!t) return 0
  t = t.replace(/[.,]\d{2}$/, '')
  return Number(t.replace(/[.,]/g, '')) || 0
}

const BILANGAN = { nol: 0, satu: 1, dua: 2, tiga: 3, empat: 4, lima: 5, enam: 6, tujuh: 7, delapan: 8, sembilan: 9, sepuluh: 10, sebelas: 11, seratus: 100, seribu: 1000, sejuta: 1e6 }
const PENGALI = { belas: 10, puluh: 10, ratus: 100, ribu: 1000, juta: 1e6, miliar: 1e9, milyar: 1e9 }
const KATA_BILANGAN = [...Object.keys(BILANGAN), ...Object.keys(PENGALI), 'rupiah']
/** Beda ejaan paling banyak satu huruf (salah baca OCR) */
function hampirSama(a, b) {
  if (a === b) return true
  if (Math.min(a.length, b.length) < 4 || Math.abs(a.length - b.length) > 1) return false
  let i = 0; while (i < a.length && a[i] === b[i]) i++
  return a.length === b.length ? a.slice(i + 1) === b.slice(i + 1) : a.length > b.length ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1)
}
const kataBilangan = (k) => (KATA_BILANGAN.includes(k) ? k : (() => { const m = KATA_BILANGAN.filter((x) => hampirSama(x, k)); return m.length === 1 ? m[0] : null })())
const pecahKata = (s) => String(s || '').toLowerCase().replace(/[^a-z]+/g, ' ').trim().split(' ').filter(Boolean)
/** "delapan ratus ribu rupiah" → 800000; null bila ada kata yang bukan bilangan */
export function bacaTerbilang(s) {
  const kata = pecahKata(s).map(kataBilangan)
  if (!kata.length || kata.includes(null)) return null
  let total = 0, ratusan = 0, satuan = 0
  for (const k of kata) {
    if (k === 'rupiah') break
    if (k in BILANGAN) { if (BILANGAN[k] >= 1000) total += BILANGAN[k]; else if (BILANGAN[k] === 100) ratusan += 100; else satuan += BILANGAN[k] } else if (k === 'belas') satuan += 10
    else if (k === 'puluh') { ratusan += satuan * 10; satuan = 0 } else if (k === 'ratus') { ratusan += satuan * 100; satuan = 0 } else { total += (ratusan + satuan || 1) * PENGALI[k]; ratusan = satuan = 0 }
  }
  return total + ratusan + satuan || null
}
/** Terbilang bisa turun ke baris berikutnya */
function cariTerbilang(baris) {
  const i = baris.findIndex((b) => /terbi[l1i]ang/i.test(b))
  if (i < 0) return null
  let s = baris[i].replace(/^.*?terbi[l1i]ang\s*[:.=+-]*\s*/i, '')
  for (let j = i + 1; j <= i + 3 && j < baris.length && !/rupiah/i.test(s); j++) { const k = pecahKata(baris[j]); if (!k.length || k.some((x) => !kataBilangan(x))) break; s += ` ${baris[j]}` }
  return bacaTerbilang(s)
}

/** Semua tanggal di satu baris → ['yyyy-mm-dd'] */
function tanggalDi(baris) {
  const out = []
  const s = String(baris)
  for (const m of s.matchAll(/\b(\d{1,2})[\s/-]+([A-Za-z]{3,9})\.?[\s/-]+(\d{4})\b/g)) { const b = BULAN[m[2].slice(0, 3).toLowerCase()]; const t = b && tglSah(+m[3], b, +m[1]); if (t) out.push(t) }
  for (const m of s.matchAll(/\b(\d{4})[/-](\d{2})[/-](\d{2})\b/g)) { const t = tglSah(+m[1], +m[2], +m[3]); if (t) out.push(t) }
  for (const m of s.matchAll(/\b(\d{2})[/.-](\d{2})[/.-](\d{4})\b/g)) { const t = tglSah(+m[3], +m[2], +m[1]); if (t) out.push(t) }
  return out
}

/** KAP → jenis pajak di SIBOS. 411618 = deposit pajak (jenisnya ditentukan saat pemindahbukuan di Coretax) */
export const KAP_JENIS = { 411121: 'PPh 21', 411122: 'PPh 22', 411124: 'PPh 23', 411128: 'PPh 4(2)', 411211: 'PPN', 411618: 'Deposit' }

/** Masa di e-billing: MMMMYYYY = bulan awal, bulan akhir, tahun ("01122026" = Jan–Des 2026) */
function masaBilling(s) {
  const m = String(s).match(/^(\d{2})(\d{2})(20\d{2})$/)
  if (!m || +m[1] < 1 || +m[1] > 12 || +m[2] < 1 || +m[2] > 12) return null
  return { dari: `${m[3]}-${m[1]}`, sampai: `${m[3]}-${m[2]}` }
}

/** Kandidat NTPN: 16 huruf/angka; spasi/tanda hubung pengelompokan dibuang */
export const rapiNtpn = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '')
const sahNtpn = (s) => /^[A-Z0-9]{16}$/.test(s) && /\d/.test(s) && /[A-Z]/.test(s)

function cariNtpn(baris) {
  for (let i = 0; i < baris.length; i++) {
    const m = baris[i].match(/\bN\s?T\s?P\s?N\b\s*\)?\s*[:.=]?\s*(.*)$/i) || baris[i].match(/Nomor\s+Transaksi\s+Penerimaan\s+Negara\s*(?:\([^)]*\))?\s*[:.=]?\s*(.*)$/i)
    if (!m) continue
    for (const calon of [m[1], baris[i + 1] || '', baris[i + 2] || '']) {
      const tok = String(calon).split(/\s+/).map(rapiNtpn).filter(Boolean)
      const satu = tok.find(sahNtpn)
      if (satu) return satu
      // tercetak berkelompok: "3DB4 B685 0JRH U4TL"
      if (tok.length === 4 && tok.every((t) => t.length === 4) && sahNtpn(tok.join(''))) return tok.join('')
    }
  }
  return ''
}

/** Nilai di belakang label (baris yang sama atau berikutnya) */
function setelahLabel(baris, re, lolos) {
  for (let i = 0; i < baris.length; i++) {
    const m = baris[i].match(re)
    if (!m) continue
    const sisa = baris[i].slice(m.index + m[0].length).replace(/^\s*[:.=]\s*/, '').trim()
    for (const c of [sisa, (baris[i + 1] || '').trim()]) { const v = c && lolos(c); if (v) return v }
  }
  return null
}

/**
 * teks: string atau larik baris. Hasil:
 * { jenis: 'ebilling'|'bukti_bayar'|'bupot'|'faktur'|null, kode_billing, ntpn, ntb, tanggal, nominal, kap, kjs, jenis_pajak, masa, masa_sampai,
 *   uraian, npwp, nama, no_bupot, dpp, tarif, no_faktur, tanpaNtpn }
 */
export function uraiDokumenPajak(teks) {
  const baris = (Array.isArray(teks) ? teks : String(teks || '').split(/\r?\n/)).map((b) => b.replace(/\s*\|\s*/g, ' ').replace(/\s+/g, ' ').trim()).filter(Boolean)
  const semua = baris.join('\n')
  const rapat = semua.replace(/\s+/g, '').toUpperCase()
  const h = { jenis: null, kode_billing: '', ntpn: '', ntb: '', tanggal: '', nominal: 0, kap: '', kjs: '', jenis_pajak: '', masa: '', masa_sampai: '', uraian: '', npwp: '', nama: '', no_bupot: '', dpp: 0, tarif: null, no_faktur: '' }

  /* Bukti potong Coretax: BPPU, BP21, BP26, BPA1/BPA2, BPMP */
  if (/BUKTIPEMOTONGAN/.test(rapat)) {
    h.jenis = 'bupot'
    for (const b of baris) {
      const m = b.match(/^([A-Z0-9]{8,12})\s+(\d{2})-(20\d{2})\b/)
      if (m && /\d/.test(m[1])) { h.no_bupot = m[1]; h.masa = `${m[3]}-${m[2]}`; break }
    }
    const jp = semua.match(/Jenis PPh\s*:?\s*Pasal\s*([\d()\s]+?)(?:\n|$)/i)
    const ps = jp ? jp[1].replace(/\s/g, '') : /BP\s?21|PASAL\s?21/i.test(semua) ? '21' : ''
    h.jenis_pajak = ps.startsWith('4') ? 'PPh 4(2)' : ps ? `PPh ${ps.slice(0, 2)}` : ''
    for (const b of baris) {
      const m = b.match(/\b(\d{2}-\d{3}-\d{2})\b(.*)$/)
      if (!m) continue
      const angka = [...m[2].matchAll(/(?<![\d.,])\d{1,3}(?:\.\d{3})+(?:,\d+)?|(?<![\d.,])\d+(?:[.,]\d+)?(?![\d.,])/g)].map((x) => x[0])
      if (angka.length >= 3) { h.dpp = uang(angka.at(-3)); h.tarif = Number(angka.at(-2).replace(',', '.')); h.nominal = uang(angka.at(-1)) }
      break
    }
    h.nama = (semua.match(/A\.2\s+NAMA\s*:?\s*(.+)/i) || [])[1]?.trim() || ''
    h.npwp = (semua.match(/A\.1\s+NPWP\s*\/?\s*(?:NIK)?\s*:?\s*(\d{15,16})/i) || [])[1] || ''
    h.tanggal = setelahLabel(baris, /C\.4\s+TANGGAL/i, (c) => tanggalDi(c)[0]) || ''
    return h
  }

  /* Faktur pajak */
  if (/FAKTURPAJAK/.test(rapat) && /(NOMORSERIFAKTUR|KODEDANNOMORSERI)/.test(rapat)) {
    h.jenis = 'faktur'
    h.no_faktur = (semua.match(/Seri\s+Faktur\s+Pajak\s*:?\s*([\d.\- ]{16,22})/i) || [])[1]?.replace(/\D/g, '') || ''
    h.jenis_pajak = 'PPN'
    h.nominal = uang((semua.match(/(?:Jumlah|Total)\s+PPN[^\d\n]*([\d.,]+)/i) || [])[1])
    h.dpp = uang((semua.match(/Dasar\s+Pengenaan\s+Pajak[^\d\n]*([\d.,]+)/i) || [])[1])
    h.tanggal = baris.flatMap(tanggalDi).at(-1) || ''
    return h
  }

  /* e-Billing & bukti bayar */
  const digit15 = (c) => (c.match(/(?<!\d)\d{15}(?!\d)/) || c.replace(/[\s.-]/g, '').match(/(?<!\d)\d{15}(?!\d)/) || [])[0]
  h.kode_billing = setelahLabel(baris, /(?:Kode|ID|No\.?|Nomor)\s*Billing/i, digit15) || setelahLabel(baris, /MPN|Penerimaan\s+Negara/i, digit15) || ''
  h.ntpn = cariNtpn(baris)
  h.ntb = setelahLabel(baris, /\bNT[BPL]\b(?!N)/i, (c) => (c.match(/^[A-Z0-9]{6,20}\b/i) || [])[0]) || ''
  h.npwp = setelahLabel(baris, /\bNPWP\b/i, (c) => (c.replace(/[.\s-]/g, '').match(/^\d{15,16}/) || [])[0]) || ''
  h.nama = setelahLabel(baris, /^NAMA\b(?!\s*(?:Wajib|WP))/i, (c) => c) || setelahLabel(baris, /Nama\s+(?:Wajib\s+Pajak|WP|Penyetor)/i, (c) => c) || ''
  const kk = semua.match(/(?<!\d)(411\d{3})\s*[-/ ]\s*(\d{3})(?!\d)(?:\s+(\d{8})(?!\d))?/)
  if (kk) { h.kap = kk[1]; h.kjs = kk[2]; h.jenis_pajak = KAP_JENIS[kk[1]] || ''; const ms = kk[3] && masaBilling(kk[3]); if (ms) { h.masa = ms.dari; h.masa_sampai = ms.sampai } } else {
    h.kap = setelahLabel(baris, /(?:Kode\s+Akun(?:\s+Pajak)?|KAP|MAP)\b/i, (c) => (c.match(/411\d{3}/) || [])[0]) || ''
    h.kjs = setelahLabel(baris, /(?:Kode\s+Jenis\s+Setoran|KJS)\b/i, (c) => (c.match(/(?<!\d)\d{3}(?!\d)/) || [])[0]) || ''
    h.jenis_pajak = KAP_JENIS[h.kap] || ''
  }
  const adaUang = (c) => { const m = c.match(/(?:Rp\.?|IDR)?\s*(\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{2})?|\d{3,})/i); return m ? uang(m[1]) : 0 }
  h.nominal = setelahLabel(baris, /(?:Jumlah\s+Setor(?:an)?|Nominal(?:\s+Setoran)?|Jumlah\s+(?:Bayar|Pembayaran|Tagihan)|Nilai\s+Setoran|Total\s+(?:Bayar|Pembayaran|Setoran))\b/i, adaUang)
    || setelahLabel(baris, /^Total\b|^Jumlah\b(?!\s*Det)/i, adaUang) || setelahLabel(baris, /\bRp\.?\s?(?=\d)/i, adaUang) || 0
  // nominal hasil OCR disilang dengan terbilangnya
  const huruf = cariTerbilang(baris)
  if (huruf && !h.nominal) h.nominal = huruf
  else if (huruf && huruf !== h.nominal) h.terbilang = huruf
  const cetakan = /(GUNAKANKODEBILLING|MASAAKTIF|DETAILBILLING)/.test(rapat) && !h.ntpn
  const berhasil = /(TRANSAKSIBERHASIL|PEMBAYARANBERHASIL|BUKTIPENERIMAANNEGARA|BUKTIPEMBAYARAN|BUKTISETOR|NTPN|NTB)/.test(rapat)
  if (cetakan) {
    h.jenis = 'ebilling'
    h.uraian = setelahLabel(baris, /^URAIAN\s*:?/i, (c) => (/GUNAKAN KODE/i.test(c) ? '' : c)) || ''
    return h
  }
  if (h.ntpn || (berhasil && h.kode_billing)) {
    h.jenis = 'bukti_bayar'
    // Tanggal bayar: berlabel lebih dulu, lalu tanggal pertama yang bukan "tanggal buku/jatuh tempo"
    const lewati = /buku|jatuh|cetak|kedaluwarsa|kadaluarsa|aktif|lahir/i
    h.tanggal = setelahLabel(baris, /(?:Tanggal|Tgl\.?|Waktu)\s*(?:&|dan)?\s*(?:Jam)?\s*(?:Bayar|Pembayaran|Transaksi|Setor)\b/i, (c) => tanggalDi(c)[0])
      || baris.filter((b) => !lewati.test(b)).flatMap(tanggalDi)[0] || baris.flatMap(tanggalDi)[0] || ''
    h.uraian = setelahLabel(baris, /^(?:Uraian|Keterangan|Berita)\s*:?/i, (c) => c) || ''
    h.tanpaNtpn = !h.ntpn
  }
  return h
}

/* ---------------- Pencocokan ke kewajiban pajak ---------------- */
const kata = (s) => new Set(String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').split(' ').filter((x) => x.length > 2 && !/^(biaya|jasa|untuk|dan|yang|pembelian|pembayaran|bayar|sekolah|bulan|dari|pada)$/.test(x)))
export function kemiripan(a, b) {
  const A = kata(a), B = kata(b)
  if (!A.size || !B.size) return 0
  let n = 0
  A.forEach((k) => { if (B.has(k)) n++ })
  return n / Math.min(A.size, B.size)
}

/** Himpunan kewajiban yang jumlahnya tepat `total` (paling banyak 8 butir, dari maks. 24 kandidat) */
function kombinasi(calon, total) {
  const d = calon.slice(0, 24)
  let hasil = null
  const jalan = (i, sisa, ambil) => {
    if (hasil) return
    if (sisa === 0 && ambil.length) { hasil = ambil; return }
    if (i >= d.length || sisa < 0 || ambil.length >= 8) return
    jalan(i + 1, sisa - d[i].nilai, [...ambil, d[i]])
    jalan(i + 1, sisa, ambil)
  }
  jalan(0, total, [])
  return hasil
}

/** Setoran yang sudah dicatat tetapi belum punya NTPN & kode billing (mis. pindahan dari Jurnal) */
export const belumBerbukti = (s) => !rapiNtpn(s?.ntpn) && !String(s?.kode_billing || '').trim()
const selisihHari = (a, b) => (a && b ? Math.round((new Date(a) - new Date(b)) / 864e5) : 0)

/** Nilai pajak ini berapa persen dari belanjanya? → { jenis, tarif, dasar, kap, kjs } atau null */
export function tebakPajak(total, nilai, jenis = '', honor = false) {
  const dpp = total * 100 / 111
  const calon = [
    { jenis: 'PPN', tarif: 11, dasar: dpp, kap: '411211', kjs: '900' }, { jenis: 'PPh 22', tarif: 1.5, dasar: dpp, kap: '411122', kjs: '910' },
    ...(honor ? [2.5, 5, 6, 15] : []).map((tarif) => ({ jenis: 'PPh 21', tarif, dasar: total, kap: '411121', kjs: '100' })),
    ...(honor ? [] : [{ jenis: 'PPh 23', tarif: 2, dasar: total, kap: '411124', kjs: '104' }, { jenis: 'PPh 23', tarif: 2, dasar: dpp, kap: '411124', kjs: '104' }]),
  ]
  const x = calon.find((c) => (!jenis || c.jenis === jenis) && Math.abs(c.dasar * c.tarif / 100 - nilai) < 1.5)
  return x ? { ...x, dasar: Math.round(x.dasar) } : null
}

/**
 * dokumen: [{ id, h: hasil uraiDokumenPajak }] · kewajiban: daftarKewajiban · setoran: setoran_pajak yang sudah ada · belanja: transaksi (untuk pajak yang belum tercatat)
 * Hasil: [{ kunci, kode_billing, ntpn, tanggal, masa, nominal, jenis_pajak, uraian, dokumen:{ faktur, ebilling, bukti_bayar, bupot }(id), setoran|null,
 *           butir:[kewajiban], cara:'setoran'|'lengkapi'|'mitra'|'nilai'|'uraian'|'gabungan'|null, pisah, catatan:[], no_bupot, usulTransaksi:[{ id, uraian, tanggal, total, jenis, tarif, dasar, kap, kjs }] }]
 *   lengkapi = setoran sudah dicatat tanpa NTPN; mitra = tercatat dipotong SIPLah padahal ada bukti setor sendiri;
 *   pisah = setoran lama memuat beberapa pajak, tetapi bukti ini hanya untuk sebagian.
 */
export function cocokkanDokumen(dokumen, kewajiban = [], setoran = [], belanja = []) {
  const grup = new Map()
  const ke = (k, h) => { if (!grup.has(k)) grup.set(k, { kunci: k, kode_billing: '', ntpn: '', tanggal: '', masa: '', nominal: 0, jenis_pajak: '', uraian: '', dokumen: {}, no_bupot: '', catatan: [] }); const g = grup.get(k); for (const f of ['kode_billing', 'ntpn', 'masa', 'uraian', 'jenis_pajak']) if (!g[f] && h[f]) g[f] = h[f]; return g }
  const utama = dokumen.filter((d) => ['ebilling', 'bukti_bayar'].includes(d.h?.jenis))
  // e-billing dulu agar bukti bayar menempel lewat kode billing yang sama
  // kode billing hasil OCR yang meleset 1–2 angka dari e-billing bernominal sama → pakai kode e-billing (PDF, pasti benar)
  const beda = (a, c) => (a.length === c.length ? [...a].filter((x, i) => x !== c[i]).length : 99)
  const eb = utama.filter((d) => d.h.jenis === 'ebilling')
  utama.filter((d) => d.h.jenis === 'bukti_bayar' && !eb.some((e) => e.h.kode_billing === d.h.kode_billing)).forEach((d) => {
    const e = eb.find((x) => x.h.nominal === d.h.nominal && (!d.h.kode_billing || beda(x.h.kode_billing, d.h.kode_billing) <= 2))
    if (e) d.h.kode_billing = e.h.kode_billing
  })
  ;[...utama].sort((a, b) => (a.h.jenis === 'ebilling' ? 0 : 1) - (b.h.jenis === 'ebilling' ? 0 : 1)).forEach((d) => {
    const g = ke(d.h.kode_billing || d.h.ntpn || d.id, d.h)
    if (g.dokumen[d.h.jenis]) g.catatan.push(`Ada dua ${d.h.jenis === 'ebilling' ? 'e-billing' : 'bukti bayar'} untuk kode billing yang sama; dipakai yang terakhir.`)
    g.dokumen[d.h.jenis] = d.id
    if (d.h.jenis === 'bukti_bayar') { g.tanggal = d.h.tanggal; if (d.h.masa_sampai && d.h.masa !== d.h.masa_sampai) g.masa = '' }
    if (g.nominal && d.h.nominal && g.nominal !== d.h.nominal) g.catatan.push('Nominal e-billing dan bukti bayar berbeda.')
    if (d.h.terbilang) g.catatan.push(`Angka terbaca Rp${d.h.nominal.toLocaleString('id-ID')}, tetapi terbilangnya Rp${d.h.terbilang.toLocaleString('id-ID')} — pastikan nominalnya.`)
    g.nominal = (d.h.terbilang && d.h.terbilang === g.nominal ? g.nominal : d.h.nominal) || g.nominal
    if (d.h.jenis === 'ebilling' && (d.h.jenis_pajak === 'Deposit' || d.h.masa !== d.h.masa_sampai)) g.masa = ''
  })
  const terpakai = new Set()
  const bisa = kewajiban.filter((p) => p.cara !== 'mitra' && p.status === 'terutang')
  const hasil = [...grup.values()].map((g) => {
    const lama = setoran.find((s) => (g.kode_billing && s.kode_billing === g.kode_billing) || (g.ntpn && s.ntpn === g.ntpn)) || null
    const terkait = lama ? kewajiban.filter((p) => p.id_setoran === lama.id || (lama.butir || []).some((x) => x.id_pajak === p.id)) : []
    if (lama && terkait.length) return { ...g, setoran: lama, butir: terkait, cara: 'setoran' }
    // setoran lama yang pajaknya sudah tidak ada (jenis pajak transaksinya berubah) → ditautkan ulang ke kewajiban yang sekarang
    if (lama) g.catatan.push('Setoran ini sudah tercatat, tetapi pajak transaksinya berubah sehingga tautannya lepas. Pilih pajaknya lagi.')
    return { ...g, setoran: lama, lepas: !!lama, butir: [], cara: null, milikLama: new Set((lama?.butir || []).map((x) => x.id_belanja)) }
  })

  /* Pajak bernilai sama: yang masih terutang, setoran yang belum berbukti, lalu pajak SIPLah yang ternyata disetor sendiri */
  const paket = bisa.map((p) => ({ butir: [p], nilai: p.nilai, cara: 'nilai' }))
  setoran.filter(belumBerbukti).forEach((s) => {
    const isi = kewajiban.filter((p) => p.id_setoran === s.id)
    if (!isi.length) return
    paket.push({ butir: isi, nilai: isi.reduce((n, p) => n + p.nilai, 0), cara: 'lengkapi', setoran: s })
    if (isi.length > 1) isi.forEach((p) => paket.push({ butir: [p], nilai: p.nilai, cara: 'lengkapi', setoran: s, pisah: true }))
  })
  kewajiban.filter((p) => p.cara === 'mitra' && /^PPh/.test(p.jenis)).forEach((p) => paket.push({ butir: [p], nilai: p.nilai, cara: 'mitra' }))
  const kosong = () => hasil.filter((g) => !g.butir.length)
  const cocokJenis = (g, j) => !g.jenis_pajak || g.jenis_pajak === 'Deposit' || g.jenis_pajak === j
  const mirip = (g, p) => (g.milikLama?.has(p.id_belanja) ? 1 : 0) + kemiripan(g.uraian, `${p.uraian} ${p.pihak || ''}`)
  const senilai = (k, n) => k.nilai === n || (k.butir.length === 1 && bedaBulat(k.butir[0], n)) // PPN: beda Rp1 karena pembulatan
  const pasangan = kosong().flatMap((g) => paket.filter((k) => senilai(k, g.nominal) && k.butir.every((p) => cocokJenis(g, p.jenis))).map((k) => {
    const m = Math.max(...k.butir.map((p) => mirip(g, p))), pungut = k.butir.map((p) => p.tgl_pungut).sort().at(-1) || ''
    const hari = selisihHari(g.tanggal, pungut) // pajak tidak mungkin dibayar jauh sebelum dipungut
    if ((hari < -3 && m < 0.6) || (k.cara === 'mitra' && m < 0.6)) return null
    return { g, k, skor: m * 2 + (g.tanggal ? Math.max(0, 0.3 - Math.max(0, hari) / 1000) : 0) - (k.cara === 'mitra' ? 0.3 : 0), pungut }
  }).filter(Boolean)).sort((a, b) => b.skor - a.skor || b.pungut.localeCompare(a.pungut))
  for (const { g, k, skor } of pasangan) {
    if (g.butir.length || k.butir.some((p) => terpakai.has(p.id))) continue
    const lain = pasangan.filter((x) => x.g === g && x.k !== k && !x.k.butir.some((p) => terpakai.has(p.id)) && skor - x.skor < 0.1).length
    Object.assign(g, { butir: k.butir, cara: k.cara, pisah: !!k.pisah }, k.setoran && !g.setoran ? { setoran: k.setoran } : {})
    if (lain) g.catatan.push(`${lain + 1} kewajiban bernilai sama — pastikan transaksinya benar.`)
    if (k.cara === 'mitra') g.catatan.push('Di SIBOS pajak ini tercatat dipotong SIPLah. Saat disimpan, diubah menjadi disetor sendiri (di luar kas BOSP).')
    if (k.pisah) g.catatan.push('Setoran lamanya memuat beberapa pajak; bagian ini dipisahkan karena kode billingnya sendiri.')
    k.butir.forEach((p) => terpakai.add(p.id))
  }

  /* Satu kode billing untuk beberapa pajak (jenis & bulan pungut sama), lalu yang uraiannya mirip walau nominalnya beda */
  kosong().forEach((g) => {
    const calon = bisa.filter((p) => !terpakai.has(p.id) && cocokJenis(g, p.jenis) && (!g.tanggal || selisihHari(g.tanggal, p.tgl_pungut) >= -3))
    for (const k of [...new Set(calon.map((p) => `${p.jenis}|${String(p.tgl_pungut).slice(0, 7)}`))].sort().reverse()) {
      const isi = kombinasi(calon.filter((p) => `${p.jenis}|${String(p.tgl_pungut).slice(0, 7)}` === k), g.nominal)
      if (isi) { g.butir = isi; g.cara = 'gabungan'; break }
    }
    if (!g.cara) {
      const m = calon.map((p) => ({ p, s: mirip(g, p) })).filter((x) => x.s >= 0.5).sort((a, b) => b.s - a.s)[0]
      if (m) { g.butir = [m.p]; g.cara = 'uraian'; g.catatan.push('Uraian cocok, tetapi nominalnya berbeda dengan pajak di SIBOS.') }
    }
    g.butir.forEach((p) => terpakai.add(p.id))
  })

  /* Pajaknya belum tercatat di transaksi mana pun: cari belanja yang persentasenya pas */
  kosong().filter((g) => g.nominal && g.dokumen.bukti_bayar).forEach((g) => {
    const jenis = g.jenis_pajak === 'Deposit' ? '' : g.jenis_pajak
    g.usulTransaksi = belanja.filter((b) => b.status === 'lunas' && (!g.tanggal || selisihHari(g.tanggal, b.tgl_lunas) >= -3)).map((b) => {
      const t = tebakPajak(Number(b.total) || 0, g.nominal, jenis, b.jenis === 'honor')
      if (!t || (b.pajak || []).some((p) => p.jenis === t.jenis && p.nilai)) return null
      return { id: b.id, uraian: b.nama_pekerjaan, tanggal: b.tgl_lunas, total: Number(b.total) || 0, ...t, skor: kemiripan(g.uraian, b.nama_pekerjaan) - Math.max(0, selisihHari(g.tanggal, b.tgl_lunas)) / 1000 }
    }).filter(Boolean).sort((a, b) => b.skor - a.skor).slice(0, 5)
  })

  // Bukti potong & faktur: menempel ke kelompok yang nilai/jenisnya sama
  dokumen.filter((d) => ['bupot', 'faktur'].includes(d.h?.jenis)).forEach((d) => {
    const g = hasil.find((x) => !x.dokumen[d.h.jenis] && x.butir.some((p) => (p.nilai === d.h.nominal || bedaBulat(p, d.h.nominal)) && (!d.h.jenis_pajak || p.jenis === d.h.jenis_pajak)))
    if (g) { g.dokumen[d.h.jenis] = d.id; if (d.h.no_bupot) g.no_bupot = d.h.no_bupot; return }
    const p = kewajiban.find((x) => x.cara !== 'mitra' && (x.nilai === d.h.nominal || bedaBulat(x, d.h.nominal)) && (!d.h.jenis_pajak || x.jenis === d.h.jenis_pajak))
    const lama = p?.id_setoran ? setoran.find((s) => s.id === p.id_setoran) : null
    hasil.push({ kunci: d.id, kode_billing: lama?.kode_billing || '', ntpn: lama?.ntpn || '', tanggal: lama?.tanggal || '', masa: d.h.masa || lama?.masa || '', nominal: d.h.nominal, jenis_pajak: d.h.jenis_pajak, uraian: d.h.nama || '', dokumen: { [d.h.jenis]: d.id }, no_bupot: d.h.no_bupot || '', catatan: lama ? [] : ['Belum ada setoran untuk dokumen ini — tambahkan e-billing atau bukti bayarnya.'], setoran: lama, butir: p ? [p] : [], cara: lama ? 'setoran' : null })
  })
  return hasil
}
