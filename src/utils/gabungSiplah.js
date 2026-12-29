// Menggabungkan hasil baca PDF SIPLah dengan data yang sudah tersimpan (unggahan bertahap).
// Kolom kosong diisi dari PDF baru; kolom yang sudah terisi dan nilainya berbeda dicatat sebagai "beda"
// supaya pengguna diperingatkan (mencegah salah unggah PDF dari pesanan lain).
import { hanyaAngka } from './validasi'
import { geserHari } from './tanggalInput'

const rapi = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '')

const KOLOM = [
  ['nomor_order', 'No. pesanan'],
  ['nomor_sp', 'No. SP/PO'],
  ['nomor_bast', 'No. BAST'],
  ['nomor_invoice', 'No. invoice'],
  ['nomor_kwitansi', 'No. kuitansi'],
]

/**
 * lama: { mitra_siplah, siplah: {...}, rekanan }  ·  h: hasil uraikanSiplah
 * → { isi: {kolom: nilai baru untuk kolom yang masih kosong}, beda: [{label, lama, baru}] }
 */
export function bandingkanSiplah(lama, h) {
  const s = lama.siplah || {}
  const isi = {}
  const beda = []
  const nilaiBaru = { ...h, nomor_sp: h.nomor_sp || h.nomor_order }
  for (const [k, label] of KOLOM) {
    const a = s[k], b = nilaiBaru[k]
    if (!b) continue
    if (!a) isi[k] = b
    else if (rapi(a) !== rapi(b)) beda.push({ label, lama: a, baru: b })
  }
  if (h.mitra && lama.mitra_siplah && rapi(h.mitra) !== rapi(lama.mitra_siplah)) beda.push({ label: 'Mitra SIPLah', lama: lama.mitra_siplah, baru: h.mitra })
  const r = lama.rekanan, p = h.penyedia || {}
  if (r && (p.npwp || p.nama_usaha)) {
    const samaNpwp = p.npwp && r.npwp && hanyaAngka(p.npwp) === hanyaAngka(r.npwp)
    const samaNama = p.nama_usaha && rapi(p.nama_usaha) === rapi(r.nama_usaha)
    if (!samaNpwp && !samaNama) beda.push({ label: 'Penyedia', lama: r.nama_usaha, baru: p.nama_usaha || p.npwp })
  }
  return { isi, beda }
}

export const teksBeda = (beda) => beda.map((x) => `• ${x.label}: tersimpan “${x.lama}”, PDF baru “${x.baru}”`).join('\n')

/** Item yang sama (nama & harga) tidak ditambahkan dua kali */
export const kunciItem = (it) => `${rapi(it.nama)}|${Math.round(Number(it.harga) || 0)}`

/** Rincian yang sudah tercatat jumlahnya sama dengan dokumen → barang dari PDF tidak perlu ditambahkan (nama/harga satuannya boleh berbeda) */
export function rincianSudahCocok(jumlahTercatat, h) {
  const item = h.item || [], dokumen = h.total || item.reduce((s, x) => s + x.volume * x.harga, 0)
  return jumlahTercatat > 0 && dokumen > 0 && Math.abs(jumlahTercatat - dokumen) <= Math.max(10, item.length * 2)
}

/**
 * Rincian lama yang belum dikaitkan ke RKAS (mis. catatan migrasi "1 paket") diganti rincian dari dokumen bila jumlahnya sama.
 * Id item lama dipertahankan menurut urutannya. null = rincian lama tetap dipakai.
 */
export function rincianPengganti(lama, itemPdf, h) {
  const terkait = (it) => /^\d+\.\d+/.test(String(it.kode_kegiatan || '')) && !!it.kode_rekening && it.kode_rekening !== '-'
  const jumlah = (d) => d.reduce((s, x) => s + (Number(x.volume) || 0) * (Number(x.harga) || 0), 0)
  if (!lama.length || !itemPdf.length || lama.some(terkait)) return null
  if (!rincianSudahCocok(jumlah(lama), h) || !rincianSudahCocok(jumlah(itemPdf), h)) return null
  return itemPdf.map((x, i) => (lama[i]?.id ? { ...x, id: lama[i].id } : x))
}

/** Item yang dicatat borongan (1 × jumlah) lalu diganti harga satuan: volumenya dihitung supaya jumlahnya tetap; null bila tidak habis dibagi */
export function volumeDariJumlah(it, hargaBaru) {
  const jumlah = Math.round((Number(it.volume) || 0) * (Number(it.harga) || 0)), h = Math.round(Number(hargaBaru) || 0)
  return Number(it.volume) === 1 && h > 0 && jumlah > h && jumlah % h === 0 ? jumlah / h : null
}

/** Id berkas Drive lama yang tidak lagi dipakai jenis dokumen lain → aman dibuang ke Sampah */
export function idTergantikan(berkas, kunciBaru) {
  const ids = new Set()
  for (const k of kunciBaru) if (berkas?.[k]?.id) ids.add(berkas[k].id)
  for (const [k, e] of Object.entries(berkas || {})) if (!kunciBaru.includes(k) && e?.id) ids.delete(e.id)
  return [...ids].filter((x) => x && !String(x).startsWith('contoh'))
}

/* ---------------- Tanggal mengikuti dokumen ---------------- */

const KUNCI_TGL = [['tgl_pesanan', 'pesanan'], ['tgl_terima', 'BAST'], ['tgl_invoice', 'invoice'], ['tgl_lunas', 'lunas'], ['tgl_kwitansi', 'kwitansi']]
const ADMIN_MAKS = 6500 // biaya transfer antarbank yang ikut terdebit

/** Tanggal pembayaran di rekening koran: debit senilai transaksi (boleh + biaya transfer), ±5 hari dari acuan dan tidak sebelum BAST. '' bila tidak pasti */
export function tanggalBank(mutasi, nilai, acuan, minimal = '') {
  if (!nilai || !acuan) return ''
  const dari = [geserHari(acuan, -5), minimal].sort().pop(), sampai = geserHari(acuan, 5)
  const tgl = [...new Set((mutasi || []).filter((m) => m.debit >= nilai && m.debit <= nilai + ADMIN_MAKS && m.tanggal >= dari && m.tanggal <= sampai).map((m) => m.tanggal))]
  return tgl.includes(acuan) ? acuan : tgl.length === 1 ? tgl[0] : ''
}

/**
 * Tanggal transaksi SIPLah mengikuti dokumen yang diunggah, menggantikan tanggal lama (mis. perkiraan dari catatan lama).
 * Tanggal lunas mengikuti rekening koran bila ketemu, kalau tidak mengikuti kuitansi/invoice. Tanggal yang dokumennya belum ada
 * hanya digeser bila bertabrakan dengan tanggal dari dokumen.
 * b: transaksi · h: hasil uraikanSiplah · mutasi: [{ tanggal, debit }] · nilai: jumlah dibayar
 * → { isi: { tgl_… yang berubah }, ubah: [{ kunci, label, lama, baru }] }
 */
export function tanggalSiplah(b, h, { mutasi = [], nilai = 0 } = {}) {
  const pasti = {}
  if (h.tgl_pesanan) pasti.tgl_pesanan = h.tgl_pesanan
  if (h.tgl_terima) pasti.tgl_terima = h.tgl_terima
  if (h.tgl_invoice) pasti.tgl_invoice = h.tgl_invoice
  const bayar = tanggalBank(mutasi, nilai, h.tgl_lunas || b.tgl_lunas, h.tgl_terima || '') || h.tgl_lunas
  if (bayar) pasti.tgl_lunas = bayar
  if (h.tgl_lunas) pasti.tgl_kwitansi = [h.tgl_lunas, bayar].sort().pop()
  const t = Object.fromEntries(KUNCI_TGL.map(([k]) => [k, pasti[k] || b[k] || '']))
  // Yang belum ada dokumennya: tidak sebelum tanggal di depannya, tidak sesudah tanggal di belakangnya
  const urut = KUNCI_TGL.map(([k]) => k).filter((k) => k !== 'tgl_invoice')
  let batas = ''
  urut.forEach((k) => { if (!t[k]) return; if (!pasti[k] && t[k] < batas) t[k] = batas; if (t[k] > batas) batas = t[k] })
  batas = ''
  ;[...urut].reverse().forEach((k) => { if (!t[k]) return; if (!pasti[k] && batas && t[k] > batas) t[k] = batas; if (!batas || t[k] < batas) batas = t[k] })
  const ubah = KUNCI_TGL.filter(([k]) => t[k] && t[k] !== (b[k] || '')).map(([kunci, label]) => ({ kunci, label, lama: b[kunci] || '', baru: t[kunci] }))
  return { isi: Object.fromEntries(ubah.map((x) => [x.kunci, x.baru])), ubah }
}

const tglPendek = (v) => `${v.slice(8, 10)}/${v.slice(5, 7)}`
/** "tanggal mengikuti dokumen: pesanan 05/02 → 27/01, lunas 19/02 → 20/02" — hanya yang menggantikan tanggal lama; '' bila tidak ada */
export function teksTanggalUbah(ubah) {
  const n = ubah.filter((x) => x.lama && x.kunci !== 'tgl_kwitansi').map((x) => `${x.label} ${tglPendek(x.lama)} → ${tglPendek(x.baru)}`)
  return n.length ? `tanggal mengikuti dokumen: ${n.join(', ')}` : ''
}
