// Buku Pembantu Rincian Objek Belanja dari ARKAS (modul murni): seluruh belanja satu bulan per nomor bukti —
// barang, jasa, honor, listrik, transpor, dan biaya admin — tanpa kode kegiatan/rekening.
// Dipakai untuk mencocokkan BKU ARKAS & sebagai sumber nomor BNU (utils/samakanBnu.js).
import { angkaId, normalBukti } from './baca'
import { cakupan, pecahKode } from './barang'

const RE_TGL = /^(\d{2})-(\d{2})-(\d{4})$/
const RE_UANG = /^-?\d{1,3}(\.\d{3})*(,\d+)?$/
const RE_BUKTI = /^[A-Z]{3}\s?\d+$/i
const rp = (n) => 'Rp' + Math.round(Number(n) || 0).toLocaleString('id-ID')
const tgl = (iso) => (iso ? `${iso.slice(8, 10)}-${iso.slice(5, 7)}-${iso.slice(0, 4)}` : '')
const jml = (a, f) => a.reduce((s, x) => s + (Number(f(x)) || 0), 0)

/** Biaya transfer/administrasi bank: di ARKAS menempel pada nomor bukti belanjanya, di SIBOS dicatat terpisah */
export const adminBank = (u) => /admin(istrasi)?\b.*\b(bank|transfer)/i.test(String(u || ''))

/**
 * halaman: [{ w, h, items:[{ s, x, y, w, h }] }]
 * Hasil: { jenis:'objek', bulan_cetak, bulan:[yyyy-mm], anggaran, baris:[{ tanggal, bukti, uraian, jumlah, hal }], total, sisa, npsn, peringatan }
 */
export function bacaObjekArkas(halaman) {
  const baris = [], peringatan = []
  let total = null
  const semua = halaman.flatMap((h) => h.items).map((i) => i.s.trim()).join(' ')
  const anggaran = (() => { // nilai di baris "Anggaran Belanja"
    const it = halaman[0]?.items || [], l = it.find((i) => /^Anggaran Belanja$/i.test(i.s.trim()))
    const n = l && it.find((i) => /^:?\s*Rp\.?\s*[\d.]+/.test(i.s.trim()) && Math.abs(i.y - l.y) <= 3)
    return n ? angkaId(n.s.replace(/^\W*Rp\.?/i, '')) : null
  })()
  halaman.forEach((hal, ih) => {
    const W = hal.w || 595
    const items = hal.items.filter((i) => i.s.trim()).map((i) => ({ ...i, s: i.s.trim() })).flatMap((i) => (i.x < W * 0.22 ? pecahKode(i) : [i])).map((i) => ({ ...i, x2: i.x + i.w }))
    const jangkar = items.filter((i) => RE_TGL.test(i.s) && i.x < W * 0.12).sort((a, b) => b.y - a.y)
    const lJumlah = items.filter((i) => /^Jumlah$/i.test(i.s)).find((i) => items.some((k) => RE_UANG.test(k.s) && k.x > i.x && Math.abs(k.y - i.y) <= 3))
    if (lJumlah) total = angkaId(items.filter((k) => RE_UANG.test(k.s) && k.x > lJumlah.x && Math.abs(k.y - lJumlah.y) <= 3).sort((a, b) => a.x - b.x)[0].s)
    jangkar.forEach((j, n) => {
      const bawah = Math.max(jangkar[n + 1] ? jangkar[n + 1].y + 3 : j.y - 40, lJumlah ? lJumlah.y + 3 : -Infinity)
      const angka = items.filter((i) => RE_UANG.test(i.s) && i.x2 > W * 0.55 && Math.abs(i.y - j.y) <= 3).sort((a, b) => a.x - b.x)
      if (!angka.length) { peringatan.push(`Hal. ${ih + 1}: baris ${j.s} tidak terbaca lengkap.`); return }
      const bukti = items.find((i) => RE_BUKTI.test(i.s) && i.x < W * 0.24 && Math.abs(i.y - j.y) <= 3)
      // Uraian panjang bersambung di bawah baris tanggalnya
      const uraian = items.filter((i) => i !== bukti && i.x > W * 0.2 && i.x < W * 0.56 && i.y <= j.y + 3 && i.y > bawah && !angka.includes(i) && !/^(Buku Rincian|Halaman \d)/i.test(i.s)).sort((a, b) => b.y - a.y || a.x - b.x).map((i) => i.s).join(' ').replace(/\s+/g, ' ').trim()
      const m = j.s.match(RE_TGL)
      baris.push({ tanggal: `${m[3]}-${m[2]}-${m[1]}`, bukti: bukti ? bukti.s.replace(/\s/g, '').toUpperCase() : '', uraian, jumlah: angkaId(angka[0].s), hal: ih + 1 })
    })
  })
  const t = jml(baris, (b) => b.jumlah)
  if (total != null && total !== t) peringatan.push(`Jumlah di dokumen ${rp(total)}, hasil baca ${rp(t)}.`)
  const n = baris.filter((b) => !b.bukti).length
  if (n) peringatan.push(`${n} baris tanpa nomor bukti.`)
  const c = cakupan(semua.replace(/\bBulan\s+(?=[A-Za-z]+\s+Tahun)/i, 'BULAN : '), baris)
  return { jenis: 'objek', bulan: c.bulan, bulan_cetak: c.cetak, anggaran, baris, total: total ?? t, sisa: anggaran == null ? null : anggaran - (total ?? t), peringatan, npsn: (semua.match(/NPSN[\s:]*(\d{8})/) || [])[1] || '' }
}

/** Buku pembantu ↔ BKU ARKAS bulan yang sama, per nomor bukti (biaya admin dibandingkan per bulan saja) */
export function bandingObjek(objek, arkas, tambah = () => {}) {
  if (!objek) return null
  const bulanBku = new Set((arkas?.baris || []).map((b) => b.tanggal.slice(0, 7)))
  const perBulan = objek.bulan.map((bl) => {
    const a = objek.baris.filter((b) => b.tanggal.startsWith(bl))
    const h = { bulan: bl, n: a.length, objek: jml(a, (b) => b.jumlah), bku: null, beda: [] }
    if (!bulanBku.has(bl)) return h
    const k = arkas.baris.filter((b) => b.keluar && ['belanja', 'admin'].includes(b.jenis) && b.tanggal.startsWith(bl))
    h.bku = jml(k, (b) => b.keluar)
    const grup = new Map()
    const ke = (b) => { const n = normalBukti(b.bukti) || tgl(b.tanggal); if (!grup.has(n)) grup.set(n, { bukti: b.bukti, tanggal: b.tanggal, uraian: b.uraian, objek: 0, bku: 0 }); return grup.get(n) }
    a.filter((b) => !adminBank(b.uraian)).forEach((b) => { ke(b).objek += b.jumlah })
    k.filter((b) => b.jenis !== 'admin' && !adminBank(b.uraian)).forEach((b) => { ke(b).bku += b.keluar })
    h.beda = [...grup.values()].filter((g) => g.objek !== g.bku)
    if (h.beda.length || h.objek !== h.bku) tambah({ tingkat: h.objek !== h.bku ? 'penting' : 'periksa', pasangan: 'objek', kategori: 'dokumen', tanggal: h.beda[0]?.tanggal || `${bl}-01`, nilai: h.objek - h.bku,
      pesan: `Buku Pembantu Rincian Objek ${tgl(`${bl}-01`).slice(3)}: ${rp(h.objek)}, BKU ARKAS ${rp(h.bku)}${h.beda.length ? ` (${h.beda.length} nomor bukti berbeda, mis. ${h.beda[0].bukti})` : ''}.`,
      saran: 'Unduh ulang kedua dokumen dari ARKAS agar versinya sama, lalu unggah lagi.', rincian: h.beda.map((g) => ({ teks: `${tgl(g.tanggal)} ${g.bukti} ${g.uraian} — buku pembantu ${rp(g.objek)}, BKU ${rp(g.bku)}` })) })
    return h
  })
  return { perBulan, total: jml(objek.baris, (b) => b.jumlah), n: objek.baris.length, bulanTanpaBku: objek.bulan.filter((b) => !bulanBku.has(b)) }
}
