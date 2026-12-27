// Menggabungkan hasil baca PDF SIPLah dengan data yang sudah tersimpan (unggahan bertahap).
// Kolom kosong diisi dari PDF baru; kolom yang sudah terisi dan nilainya berbeda dicatat sebagai "beda"
// supaya pengguna diperingatkan (mencegah salah unggah PDF dari pesanan lain).
import { hanyaAngka } from './validasi'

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

/** Id berkas Drive lama yang tidak lagi dipakai jenis dokumen lain → aman dibuang ke Sampah */
export function idTergantikan(berkas, kunciBaru) {
  const ids = new Set()
  for (const k of kunciBaru) if (berkas?.[k]?.id) ids.add(berkas[k].id)
  for (const [k, e] of Object.entries(berkas || {})) if (!kunciBaru.includes(k) && e?.id) ids.delete(e.id)
  return [...ids].filter((x) => x && !String(x).startsWith('contoh'))
}
