// Saran uraian RKAS untuk barang dari dokumen SIPLah: nama & harga yang sama → kaitan yang pernah dipilih → nama yang mirip.
import { kunciUraian } from './belanja'

// Sebutan toko yang berbeda untuk barang yang sama
const SEBUTAN = [
  [/\b(ball?\s?point?|bolpen|bulpen|pulpen|pena)\b/g, 'bolpoin'], [/\b(punch|perforator|pembolong(\s+kertas)?)\b/g, 'pelubang'], [/\bpapan\s+tulis\b/g, 'whiteboard'],
  [/\bfoto\b/g, 'photo'], [/\b(tissue|tissu)\b/g, 'tisu'], [/\b(hekter|stepler|steples)\b/g, 'stapler'], [/\b(toner|cartridge|catridge)\b/g, 'tinta'], [/\b(stiker)\b/g, 'sticker'],
  [/\b(banner)\b/g, 'banner spanduk'], [/\b(snack|kue)\b/g, 'kudapan'], [/\b(service|servis|perawatan)\b/g, 'pemeliharaan'], [/\b(nasi|makan\s+siang)\b/g, 'makan'],
]
// Kata umum: tidak cukup menjadi satu-satunya kecocokan
const UMUM = new Set(['dan', 'untuk', 'dari', 'dengan', 'isi', 'ukuran', 'biaya', 'pembelian', 'belanja', 'jasa', 'alat', 'bahan', 'unit', 'set', 'paket', 'pcs', 'buah', 'per', 'pack', 'pak', 'box', 'hari', 'jam', 'kecil', 'besar', 'hitam', 'putih', 'merah', 'biru'])
const baku = (s) => SEBUTAN.reduce((t, [re, ke]) => t.replace(re, ke), String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim())
const pecah = (s) => { const k = [...new Set(baku(s).split(' ').filter(Boolean))]; return { inti: k.filter((w) => w.length > 2 && !/^\d+$/.test(w) && !UMUM.has(w)), rinci: k.filter((w) => w.length <= 2 || /\d/.test(w) || UMUM.has(w)) } }
const kunciNama = (s) => baku(s)

/** Kaitan yang pernah dipilih untuk nama barang yang sama: Map(nama → [{ kunci, harga }]) dari transaksi tersimpan (terbaru lebih dulu) */
export function riwayatKaitan(transaksi = [], kecuali = null) {
  const peta = new Map()
  ;[...transaksi].sort((a, b) => String(b.tgl_lunas || b.tgl_pesanan || '').localeCompare(String(a.tgl_lunas || a.tgl_pesanan || ''))).forEach((t) => {
    if (t.id === kecuali || t.status === 'batal') return
    ;(t.item || []).forEach((i) => {
      if (!/^\d+\.\d+/.test(String(i.kode_kegiatan || '')) || !i.uraian_rkas || i.luar_rkas) return
      const n = kunciNama(i.nama)
      if (!peta.has(n)) peta.set(n, [])
      peta.get(n).push({ kunci: kunciUraian(i), harga: Number(i.harga) || 0 })
    })
  })
  return peta
}

/** Uraian RKAS yang mirip dengan nama & harga barang, paling sesuai lebih dulu → [{ u, hargaSama, skor }] */
export function urutSaran(nama, harga, daftar = []) {
  const a = pecah(nama), h = Math.round(Number(harga) || 0)
  return daftar.map((u) => {
    const b = pecah(u.uraian), sama = a.inti.filter((w) => b.inti.includes(w)).length, rinci = a.rinci.filter((w) => b.rinci.includes(w)).length
    const hargaSama = h > 0 && Math.round(Number(u.harga) || 0) === h, cakup = b.inti.length ? sama / b.inti.length : 0, dekat = sama / Math.max(1, Math.min(a.inti.length, b.inti.length))
    // Harga berbeda masih diterima bila namanya sangat mirip dan harganya tidak terpaut jauh
    const wajar = !h || !Number(u.harga) || (h >= u.harga * 0.5 && h <= u.harga * 1.5)
    const layak = sama >= 1 && (hargaSama || (wajar && dekat >= 0.6 && cakup >= 0.75))
    return { u, layak, hargaSama, skor: (hargaSama ? 1 : 0) + dekat + cakup * 0.5 + sama * 0.2 + rinci * 0.1 + (baku(u.uraian) === baku(nama) ? 1 : 0) }
  }).filter((x) => x.layak).sort((x, y) => y.skor - x.skor)
}

/**
 * Uraian RKAS yang paling sesuai untuk satu barang dokumen.
 * Hasil: { u, opsi } — u null bila tidak ada yang meyakinkan; opsi berisi uraian bernama sama di beberapa kegiatan yang harus dipilih sendiri.
 */
export function saranUraian(nama, harga, daftar = [], { riwayat = null, pekerjaan = '', namaKegiatan = (k) => k } = {}) {
  const h = Math.round(Number(harga) || 0), nilai = urutSaran(nama, harga, daftar)
  const lama = riwayat?.get(kunciNama(nama)) || []
  const kunciLama = [...lama.filter((x) => x.harga === h), ...lama].map((x) => x.kunci).find((k) => daftar.some((u) => kunciUraian(u) === k))
  const dariLama = kunciLama ? daftar.filter((u) => kunciUraian(u) === kunciLama).sort((x, y) => (Math.round(y.harga) === h) - (Math.round(x.harga) === h))[0] : null
  // Kebiasaan lama hanya dipakai bila tidak ada uraian yang nama dan harganya cocok (tautan lama bisa saja menunjuk uraian yang salah)
  const puncak = nilai.find((x) => x.hargaSama)?.u || dariLama || nilai[0]?.u
  if (!puncak) return { u: null, opsi: [] }
  // Nama yang sama di beberapa kegiatan: dipilih lewat kata pada nama pekerjaan, kalau tidak ada yang menonjol dibiarkan kosong
  const seragam = daftar.filter((u) => baku(u.uraian) === baku(puncak.uraian) && (Math.round(Number(u.harga) || 0) === h || Math.round(Number(puncak.harga) || 0) !== h))
  const kegiatan = [...new Set(seragam.map((u) => u.kode_kegiatan))]
  if (kegiatan.length < 2) return { u: puncak, opsi: [] }
  const p = pecah(pekerjaan).inti.filter((w) => !pecah(nama).inti.includes(w) && w.length > 3)
  const cocok = kegiatan.map((k) => { const n = baku(namaKegiatan(k)); return { k, s: p.filter((w) => n.includes(w)).length } }).sort((x, y) => y.s - x.s)
  if (cocok[0].s > 0 && cocok[0].s > cocok[1].s) return { u: seragam.find((u) => u.kode_kegiatan === cocok[0].k), opsi: [] }
  return { u: null, opsi: kegiatan.map((k) => seragam.find((u) => u.kode_kegiatan === k)) }
}

// Nama yang menandakan jasa (PPh 21/23/4(2) tetap dipotong bendahara di luar SIPLah)
export const RE_JASA = /^(jasa|cetak|service|servis|perbaikan|pemeliharaan|perawatan|sewa|pelatihan|pemasangan|instalasi|langganan|desain|dokumentasi|katering|konsumsi)\b/i
/** Barang hasil baca dokumen SIPLah → item belanja, dengan kaitan RKAS bila ada */
export const itemDokumen = (it, u = null) => ({
  nama: it.nama, jenis: it.jasa || RE_JASA.test(it.nama) ? 'jasa' : 'barang', volume: it.volume, volume_pesan: it.volume_pesan !== it.volume ? it.volume_pesan : null, satuan: it.satuan || 'Buah', harga: it.harga,
  ...(u ? { kode_kegiatan: u.kode_kegiatan, kode_rekening: u.kode_rekening, uraian_rkas: u.uraian, harga_rkas: u.harga } : {}),
})
