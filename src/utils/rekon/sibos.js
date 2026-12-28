// Menautkan temuan rekonsiliasi dengan transaksi belanja di SIBOS (modul murni):
// lewat nomor BNU (bukti ARKAS) bila ada, selain itu lewat nilai transfer & tanggal lunas.
import { normalBukti } from './baca'
import { jumlahKeluar, tanggalRealisasi } from '../belanja'
import { uraiBnu } from '../bnu'

const RE_BUKTI = /\b(BNU|BPU|BBU|BKU)\s*0*(\d{1,4})\b/gi
const nb = (v) => { const t = String(v || '').trim(); return /^\d+$/.test(t) ? 'BNU' + Number(t) : normalBukti(t) }
const hari = (a, b) => Math.abs(Math.round((Date.parse(a) - Date.parse(b)) / 86400000))
const ADMIN = [0, 2500, 2900, 5000, 6500]

/** Indeks belanja SIBOS: per nomor bukti & daftar nilai yang mungkin muncul di bank */
export function indeksSibos(belanja = []) {
  const perBukti = new Map()
  const daftar = []
  belanja.forEach((b) => {
    const tgl = tanggalRealisasi(b)
    const bukti = [...new Set(Object.values(b.bnu || {}).flatMap((v) => (/^\s*(BNU)?\s*\d/i.test(String(v || '')) ? uraiBnu(v).map((n) => `BNU${n}`) : String(v || '').split(/[,;/]+/).map(nb))).filter((x) => /\d/.test(x)))]
    const potong = (b.pajak || []).filter((p) => p.nilai && p.cara !== 'mitra' && p.cara !== 'luar').reduce((s, p) => s + p.nilai, 0)
    const pajakSemua = (b.pajak || []).reduce((s, p) => s + (p.nilai || 0), 0)
    const bruto = jumlahKeluar(b)
    const nilai = [...new Set([bruto, b.total || 0, bruto - potong, bruto - pajakSemua].filter((v) => v > 0))]
    const x = { id: b.id, nama: b.nama_pekerjaan || b.uraian_pembayaran || 'Belanja', tanggal: tgl, bukti, nilai, bruto, status: b.status }
    daftar.push(x)
    bukti.forEach((k) => perBukti.set(k, [...(perBukti.get(k) || []), x]))
  })
  return { perBukti, daftar }
}

/** Nomor bukti yang disebut temuan (pesan & transaksi rujukannya) */
function buktiTemuan(t) {
  const set = new Set()
  const dari = (teks) => { for (const m of String(teks || '').matchAll(RE_BUKTI)) set.add(m[1].toUpperCase() + Number(m[2])) }
  dari(t.pesan)
  const item = t.ref ? (t.ref.a ? [...t.ref.a, ...t.ref.b] : [t.ref]) : []
  item.forEach((x) => { if (x.bukti) set.add(nb(x.bukti)); if (x.nota?.bukti) set.add(nb(x.nota.bukti)) })
  return [...set]
}

/** Transaksi SIBOS yang berkaitan dengan temuan (paling banyak 3) */
export function tautTemuan(t, indeks) {
  if (!indeks?.daftar.length) return []
  const hasil = new Map()
  buktiTemuan(t).forEach((k) => (indeks.perBukti.get(k) || []).forEach((x) => hasil.set(x.id, { ...x, lewat: 'bukti' })))
  if (!hasil.size && t.ref && t.tanggal && t.nilai) {
    // tanpa nomor bukti (mis. transaksi bank belum ada di ARKAS): cocokkan nilai transfer ± biaya admin & tanggal lunas ±5 hari
    const n = Math.abs(t.ref?.nilai ?? t.nilai)
    indeks.daftar.filter((x) => x.tanggal && hari(x.tanggal, t.tanggal) <= 5 && x.nilai.some((v) => ADMIN.some((d) => v + d === n || v === n + d)))
      .sort((a, b) => hari(a.tanggal, t.tanggal) - hari(b.tanggal, t.tanggal)).slice(0, 3)
      .forEach((x) => hasil.set(x.id, { ...x, lewat: 'nilai' }))
  }
  return [...hasil.values()].slice(0, 3)
}
