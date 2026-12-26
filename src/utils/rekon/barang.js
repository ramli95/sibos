// Rekapitulasi Realisasi Belanja Dana BOSP dari ARKAS (modul murni):
//   BHM = Barang Modal / Aset · BHP = Barang Habis Pakai — dicetak per bulan (atau periode lain bila tersedia).
// Pembaca PDF-nya dan pencocokan: BHM/BHP ↔ BKU ARKAS (per nomor bukti & rekening) serta
// cek barang modal tiga arah: BHM ARKAS ↔ Rekap BMD SIMAKDA ↔ belanja modal di SIBOS.
import { angkaId, normalBukti } from './baca'

const BULAN_ID = { januari: 1, februari: 2, maret: 3, april: 4, mei: 5, juni: 6, juli: 7, agustus: 8, september: 9, oktober: 10, november: 11, desember: 12 }
const NAMA = Object.keys(BULAN_ID).map((x) => x[0].toUpperCase() + x.slice(1))
const pad = (n) => String(n).padStart(2, '0')
const rp = (n) => 'Rp' + Math.round(Number(n) || 0).toLocaleString('id-ID')
const jml = (a, f) => a.reduce((s, x) => s + (Number(f(x)) || 0), 0)
const tgl = (iso) => (iso ? `${iso.slice(8, 10)}-${iso.slice(5, 7)}-${iso.slice(0, 4)}` : '')
const namaBulan = (ym) => `${NAMA[Number(ym.slice(5, 7)) - 1]} ${ym.slice(0, 4)}`

/* ---------------- Pembaca ---------------- */
const RE_TGL = /^(\d{2})-(\d{2})-(\d{4})$/
const RE_KEG = /^\d{2}\.\d{2}\.\d{2}\.?$/
const RE_REK = /^5\.\d\.\d{2}\.\d{2}\.\d{2}\.\d{4}$/
const RE_BUKTI = /^[A-Z]{3}\s?\d+$/i
const RE_UANG = /^\d{1,3}(\.\d{3})*(,\d+)?$/
const RE_ID_BARANG = /^\d(\.\d+){3,}$|^\d{1,4}-\d+-\d{6,}$/

/** Bulan yang dicakup berkas menurut judulnya ("BULAN : JANUARI TAHUN : 2026", "TAHAP/SEMESTER/TRIWULAN : 1", atau setahun) */
function cakupan(teks, baris) {
  const thn = (teks.match(/TAHUN\s*(?:ANGGARAN)?\s*:?\s*(20\d{2})/i) || [])[1] || baris[0]?.tanggal?.slice(0, 4)
  if (!thn) return { bulan: [], cetak: null }
  const rentang = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => `${thn}-${pad(a + i)}`)
  const mb = teks.match(/BULAN\s*:\s*([A-Za-z]+)/i)
  const b = mb && BULAN_ID[mb[1].toLowerCase()]
  if (b) return { bulan: [`${thn}-${pad(b)}`], cetak: `${thn}-${pad(b)}` }
  const ke = (re) => { const m = teks.match(re); return m ? ({ I: 1, II: 2, III: 3, IV: 4 }[m[1].toUpperCase()] || Number(m[1]) || 0) : 0 }
  const s = ke(/(?:SEMESTER|TAHAP)\s*:?\s*(I{1,2}|[12])\b/i)
  if (s) return { bulan: rentang(s === 1 ? 1 : 7, s === 1 ? 6 : 12), cetak: null }
  const t = ke(/TRI\s?WULAN\s*:?\s*(I{1,3}|IV|[1-4])\b/i)
  if (t) return { bulan: rentang(t * 3 - 2, t * 3), cetak: null }
  const akhir = Math.max(0, ...baris.map((x) => Number(x.tanggal.slice(5, 7))))
  return { bulan: akhir ? rentang(1, akhir) : [], cetak: null }
}

/**
 * halaman: [{ w, h, items:[{ s, x, y, w, h }] }]
 * Hasil: { jenis:'bhm'|'bhp', bulan_cetak, bulan:[yyyy-mm], sumber_dana, npsn,
 *          baris:[{ tanggal, kegiatan, rekening, bukti, id_barang, uraian, unit, harga, jumlah, hal }], total, peringatan }
 */
export function bacaBarangArkas(halaman) {
  const baris = [], peringatan = []
  let total = null
  const semua = halaman.flatMap((h) => h.items).map((i) => i.s.trim()).join(' ')
  halaman.forEach((hal, ih) => {
    const W = hal.w || 842
    const items = hal.items.filter((i) => i.s.trim()).map((i) => ({ ...i, s: i.s.trim(), x2: i.x + i.w }))
    const jangkar = items.filter((i) => RE_TGL.test(i.s) && i.x < W * 0.12).sort((a, b) => b.y - a.y)
    const jumlah = items.find((i) => /^Jumlah$/i.test(i.s) && items.some((k) => /^Rp\.?\s*[\d.]+/.test(k.s) && Math.abs(k.y - i.y) <= 3))
    if (jumlah) total = angkaId(items.find((k) => /^Rp\.?\s*[\d.]+/.test(k.s) && Math.abs(k.y - jumlah.y) <= 3).s.replace(/^Rp\.?/i, ''))
    if (!jangkar.length) return
    const atas = jangkar[0].y + 14, bawah = jumlah ? jumlah.y + 3 : jangkar.at(-1).y - 18
    const isi = items.filter((i) => !jangkar.includes(i) && i.y < atas && i.y > bawah && !/^Halaman \d+ dari/i.test(i.s) && !/NPSN\s*:/.test(i.s) && !(i.x < W * 0.8 && /^(Tanggal|Kode|Kegiatan|Kode Rekening|No\.|Bukti|ID Barang|Uraian|Jumlah|Barang|Harga|Satuan)$/.test(i.s) && i.y > jangkar[0].y + 2))
    const kel = jangkar.map((j) => ({ j, isi: [] }))
    for (const it of isi) {
      let dekat = null, d = Infinity
      for (const k of kel) { const x = Math.abs(k.j.y - it.y); if (x < d) { d = x; dekat = k } }
      if (dekat && d <= 20) dekat.isi.push(it)
    }
    for (const { j, isi: ks } of kel) {
      const angka = ks.filter((i) => RE_UANG.test(i.s) && i.x2 > W * 0.74 && Math.abs(i.y - j.y) <= 3).sort((a, b) => a.x - b.x)
      if (angka.length < 3) { peringatan.push(`Hal. ${ih + 1}: baris ${j.s} tidak terbaca lengkap.`); continue }
      const [unit, harga, nilai] = angka.slice(-3).map((a) => angkaId(a.s))
      const cari = (re) => ks.find((i) => re.test(i.s) && i.x < W * 0.34)
      const keg = cari(RE_KEG), rek = cari(RE_REK), bukti = cari(RE_BUKTI)
      const idb = ks.filter((i) => RE_ID_BARANG.test(i.s) && i !== rek && i.x < W * 0.45).sort((a, b) => b.y - a.y)
      const pakai = new Set([keg, rek, bukti, ...idb, ...angka.slice(-3)])
      const uraian = ks.filter((i) => !pakai.has(i) && i.x > W * 0.3 && i.x < W * 0.76).sort((a, b) => b.y - a.y || a.x - b.x).map((i) => i.s).join(' ').replace(/\s+/g, ' ').trim()
      const m = j.s.match(RE_TGL)
      const r = { tanggal: `${m[3]}-${m[2]}-${m[1]}`, kegiatan: keg ? keg.s.replace(/\.$/, '') : '', rekening: rek?.s || '', bukti: bukti ? bukti.s.replace(/\s/g, '').toUpperCase() : '', id_barang: idb.map((i) => i.s).join(''), uraian, unit, harga, jumlah: nilai, hal: ih + 1 }
      if (unit && harga && unit * harga !== nilai) peringatan.push(`${tgl(r.tanggal)} ${r.bukti} "${uraian.slice(0, 40)}": ${unit} × ${rp(harga)} ≠ ${rp(nilai)}.`)
      baris.push(r)
    }
  })
  const jenis = /BARANG\s+MODAL/i.test(semua) || /\bBHM\b/.test(semua) ? 'bhm' : 'bhp'
  const t = jml(baris, (b) => b.jumlah)
  if (total != null && total !== t) peringatan.push(`Jumlah di dokumen ${rp(total)}, hasil baca ${rp(t)}.`)
  const c = cakupan(semua, baris)
  return { jenis, bulan: c.bulan, bulan_cetak: c.cetak, baris, total: total ?? t, peringatan,
    npsn: (semua.match(/NPSN\s*:?\s*(\d{8})/) || [])[1] || '', sumber_dana: ((semua.match(/Sumber Dana\s*:?\s*(BOSP?[^:]*?)\s*(?:Tanggal|Kode|$)/i) || [])[1] || '').trim() }
}

/* ---------------- Pencocokan ---------------- */
const rapi = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
/** Kemiripan nama 0..1 (kata yang sama) */
export function mirip(a, b) {
  const A = new Set(rapi(a).split(' ').filter((k) => k.length > 1)), B = new Set(rapi(b).split(' ').filter((k) => k.length > 1))
  if (!A.size || !B.size) return 0
  let n = 0
  A.forEach((k) => { if (B.has(k)) n++ })
  return n / Math.min(A.size, B.size)
}
/** Ambil pasangan terbaik dari daftar (nilai sama; nama paling mirip) lalu keluarkan dari daftar */
function ambil(daftar, x) {
  const c = daftar.map((d, i) => ({ d, i, m: mirip(d.nama, x.nama), h: d.harga === x.harga && d.unit === x.unit ? 1 : 0 })).filter((k) => k.d.jumlah === x.jumlah).sort((a, b) => b.m + b.h - (a.m + a.h))[0]
  return c ? daftar.splice(c.i, 1)[0] : null
}

/** BHP mencakup rekening belanja barang (5.1.02.01); BHM belanja modal (5.2) */
const lingkup = { bhp: (rek) => /^5\.1\.02\.01/.test(rek), bhm: (rek) => /^5\.2/.test(rek) }

/** BHM/BHP ↔ BKU ARKAS bulan yang sama, per nomor bukti & rekening */
function keBku(jenis, dok, arkas, tambah) {
  const bulanBku = new Set(arkas.baris.map((b) => b.tanggal.slice(0, 7)))
  const bulan = dok.bulan.filter((b) => bulanBku.has(b))
  const dlm = (t) => bulan.includes(t.slice(0, 7))
  const admin = (b) => b.jenis === 'admin' || /admin(istrasi)?\b.*\b(bank|transfer)/i.test(b.uraian)
  const adm = new Map() // biaya admin dibandingkan per bulan saja: letak nomor buktinya boleh berbeda
  const catatAdmin = (b, sisi, nilai) => { const k = b.tanggal.slice(0, 7); const x = adm.get(k) || { rekap: 0, bku: 0 }; x[sisi] += nilai; adm.set(k, x) }
  const grup = new Map()
  const ke = (b) => { const k = `${normalBukti(b.bukti) || tgl(b.tanggal)}|${b.rekening}`; if (!grup.has(k)) grup.set(k, { bukti: b.bukti, rekening: b.rekening, tanggal: b.tanggal, rekap: 0, bku: 0, isiRekap: [], isiBku: [] }); return grup.get(k) }
  dok.baris.filter((b) => dlm(b.tanggal)).forEach((b) => { if (admin(b)) return catatAdmin(b, 'rekap', b.jumlah); const g = ke(b); g.rekap += b.jumlah; g.isiRekap.push(b) })
  arkas.baris.filter((b) => b.keluar && ['belanja', 'admin'].includes(b.jenis) && lingkup[jenis](b.rekening) && dlm(b.tanggal)).forEach((b) => { if (admin(b)) return catatAdmin(b, 'bku', b.keluar); const g = ke(b); g.bku += b.keluar; g.isiBku.push(b) })
  const beda = [...grup.values()].filter((g) => g.rekap !== g.bku).sort((a, b) => a.tanggal.localeCompare(b.tanggal) || a.bukti.localeCompare(b.bukti, 'id', { numeric: true }))
  const label = jenis.toUpperCase()
  const perBulan = bulan.map((b) => ({ bulan: b, rekap: jml([...grup.values()].filter((g) => g.tanggal.startsWith(b)), (g) => g.rekap) + (adm.get(b)?.rekap || 0), bku: jml([...grup.values()].filter((g) => g.tanggal.startsWith(b)), (g) => g.bku) + (adm.get(b)?.bku || 0), admin: adm.get(b) || { rekap: 0, bku: 0 } }))
  perBulan.forEach((p) => {
    if (p.admin.rekap !== p.admin.bku) tambah({ pasangan: 'barang', kategori: 'bmd', tanggal: `${p.bulan}-01`, nilai: p.admin.rekap - p.admin.bku, pesan: `Biaya admin bank ${namaBulan(p.bulan)}: ${label} ${rp(p.admin.rekap)}, BKU ARKAS ${rp(p.admin.bku)}.`, saran: 'Samakan jumlah biaya admin; unggah ulang BKU bila sudah diperbaiki.' })
    const d = beda.filter((g) => g.tanggal.startsWith(p.bulan))
    if (!d.length) return
    const s = p.rekap - p.bku
    tambah({ tingkat: s ? 'penting' : 'periksa', pasangan: 'barang', kategori: 'bmd', tanggal: d[0].tanggal, nilai: s,
      pesan: `${label} ${namaBulan(p.bulan)}: ${d.length} nomor bukti berbeda dengan BKU ARKAS${d.length <= 3 ? ` — ${d.map((g) => `${g.bukti || tgl(g.tanggal)} ${g.rekap ? (g.bku ? 'beda nilai' : 'tidak ada di BKU') : `tidak ada di ${label}`}`).join(', ')}` : ''} (${label} ${rp(p.rekap)}, BKU ${rp(p.bku)}${s ? `, selisih ${rp(Math.abs(s))}` : ', jumlahnya sama'}).`,
      saran: `Bila BKU ARKAS bulan ini sudah Bapak perbaiki, unggah ulang BKU terbarunya. Bila belum, periksa nomor bukti pada rincian.`,
      rincian: d.map((g) => ({ teks: `${tgl(g.tanggal)} ${g.bukti || '-'} ${g.rekening} — ${label} ${rp(g.rekap)}, BKU ${rp(g.bku)} (${(g.isiRekap[0]?.uraian || g.isiBku[0]?.uraian || '').slice(0, 50)})` })) })
  })
  return { perBulan, beda, bulanTanpaBku: dok.bulan.filter((b) => !bulanBku.has(b)) }
}

/**
 * Bandingkan rekap barang ARKAS dengan dokumen lain.
 * dok: { bhm, bhp, arkas, bmd } · sibos: [{ id_belanja, tanggal, nama, unit, harga, jumlah, rekening, pekerjaan }] (item belanja lunas)
 * Hasil: { bhm, bhp, modal:{ baris, ringkas, belumBhm } } | null
 */
export function bandingBarang({ bhm, bhp, arkas, bmd }, sibos = null, tambah = () => {}) {
  if (!bhm && !bhp) return null
  const hasil = { bhm: bhm ? { bulan: bhm.bulan, total: jml(bhm.baris, (b) => b.jumlah), n: bhm.baris.length } : null, bhp: bhp ? { bulan: bhp.bulan, total: jml(bhp.baris, (b) => b.jumlah), n: bhp.baris.length } : null, modal: null }
  if (arkas) for (const j of ['bhm', 'bhp']) { const d = { bhm, bhp }[j]; if (d) Object.assign(hasil[j], keBku(j, d, arkas, tambah)) }
  if (!bhm) return hasil

  /* Barang modal tiga arah */
  const adaBmd = !!bmd, adaSibos = Array.isArray(sibos)
  const cakup = new Set(bhm.bulan)
  const dariBmd = adaBmd ? bmd.kelompok.flatMap((k) => k.barang.map((x) => ({ ...x, akun: k.akun }))) : []
  const modalSibos = adaSibos ? sibos.filter((x) => /^5\.2/.test(x.rekening || '')) : []
  const lainSibos = adaSibos ? sibos.filter((x) => !/^5\.2/.test(x.rekening || '') && cakup.has(String(x.tanggal || '').slice(0, 7))) : []
  // Transaksi SIBOS yang itemnya digabung (mis. hasil migrasi jurnal: satu item untuk satu nota) dicocokkan lewat total nota
  const nota = new Map()
  ;[...bhm.baris, ...(bhp?.baris || [])].filter((b) => !/admin/i.test(b.uraian)).forEach((b) => { const k = `${normalBukti(b.bukti)}|${b.tanggal.slice(0, 7)}`; nota.set(k, (nota.get(k) || 0) + b.jumlah) })
  const transaksi = new Map()
  if (adaSibos) sibos.forEach((i) => { const t = transaksi.get(i.id_belanja) || { id_belanja: i.id_belanja, pekerjaan: i.pekerjaan, tanggal: i.tanggal, rekening: i.rekening, total: 0, n: 0 }; t.total += i.jumlah; t.n++; transaksi.set(i.id_belanja, t) })
  const gabungan = (b) => { const tot = nota.get(`${normalBukti(b.bukti)}|${b.tanggal.slice(0, 7)}`); return [...transaksi.values()].find((t) => t.n === 1 && t.total === tot && tot > b.jumlah && String(t.tanggal).slice(0, 7) === b.tanggal.slice(0, 7)) || null }
  const baris = bhm.baris.map((b) => {
    const x = { nama: b.uraian, unit: b.unit, harga: b.harga, jumlah: b.jumlah }
    const m = ambil(dariBmd, x)
    const s = ambil(modalSibos, x)
    // di SIBOS ada, tetapi memakai rekening bukan belanja modal
    const salah = !s && adaSibos ? ambil(lainSibos, x) : null
    const gab = !s && !salah && adaSibos ? gabungan(b) : null
    const kurang = [adaBmd && !m && 'BMD SIMAKDA', adaSibos && !s && (salah ? 'rekening SIBOS' : gab ? 'rincian SIBOS' : 'SIBOS')].filter(Boolean)
    return { asal: 'bhm', tanggal: b.tanggal, bukti: b.bukti, rekening: b.rekening, ...x, bhm: b, bmd: m, sibos: s || salah || gab, salahRekening: !!salah, gabungan: !!gab, kurang, status: kurang.length ? 'periksa' : 'cocok' }
  })
  // Belanja modal di SIBOS yang tidak ada di BHM (bulan yang sudah tercakup)
  modalSibos.filter((s) => cakup.has(String(s.tanggal || '').slice(0, 7))).forEach((s) => { modalSibos.splice(modalSibos.indexOf(s), 1); const m = ambil(dariBmd, s); baris.push({ asal: 'sibos', tanggal: s.tanggal, bukti: s.bukti || '', rekening: s.rekening, nama: s.nama, unit: s.unit, harga: s.harga, jumlah: s.jumlah, bhm: null, bmd: m, sibos: s, kurang: ['BHM ARKAS', ...(adaBmd && !m ? ['BMD SIMAKDA'] : [])], status: 'periksa' }) })
  // Sisa Rekap BMD: bulan pembeliannya diketahui dari SIBOS; bila bulannya belum ada BHM-nya → menunggu
  const menunggu = []
  const dlmBmd = (t) => !bmd?.periode?.dari || (t >= bmd.periode.dari && t <= bmd.periode.sampai)
  const sibosBmd = modalSibos.filter((x) => dlmBmd(String(x.tanggal || '')))
  const bkuModal = (arkas?.baris || []).filter((b) => b.keluar && b.jenis === 'belanja' && /^5\.2/.test(b.rekening) && dlmBmd(b.tanggal) && !cakup.has(b.tanggal.slice(0, 7))).map((b) => ({ ...b, nama: b.uraian, jumlah: b.keluar }))
  dariBmd.forEach((m) => {
    const a = ambil(bkuModal, m) // bulan & bukti diketahui dari BKU ARKAS
    const s = ambil(sibosBmd, m) || (a ? { ...a, dariBku: true } : null)
    const bl = s ? String(s.tanggal || '').slice(0, 7) : ''
    const penuh = bmd.periode && semuaTercakup(bmd.periode, cakup)
    const x = { asal: 'bmd', tanggal: s?.tanggal || '', bukti: s?.bukti || '', rekening: s?.rekening || '', nama: m.nama, unit: m.unit, harga: m.harga, jumlah: m.jumlah, bhm: null, bmd: m, sibos: s?.dariBku ? null : s }
    if (penuh || (bl && cakup.has(bl))) baris.push({ ...x, kurang: ['BHM ARKAS'], status: 'periksa' })
    else menunggu.push({ ...x, bulan: bl, kurang: [], status: 'menunggu' })
  })
  const periksa = baris.filter((b) => b.status === 'periksa')
  const lapor = (f, pesan, saran) => { const d = periksa.filter(f); if (d.length) tambah({ tingkat: 'penting', pasangan: 'barang', kategori: 'bmd', tanggal: d[0].tanggal || undefined, nilai: jml(d, (x) => x.jumlah), pesan: pesan(d), saran, rincian: d.map((x) => ({ teks: `${tgl(x.tanggal)} ${x.bukti} ${x.nama} — ${x.unit} × ${rp(x.harga)} = ${rp(x.jumlah)}`.trim() })) }) }
  lapor((x) => x.bhm && x.kurang.includes('BMD SIMAKDA'), (d) => `${d.length} barang modal di BHM ARKAS belum ada di Rekap BMD SIMAKDA, mis. "${d[0].nama}" ${rp(d[0].jumlah)}.`, 'Tambahkan barang ini ke rekap pembelian BMD di SIMAKDA.')
  lapor((x) => x.bhm && x.kurang.includes('SIBOS'), (d) => `${d.length} barang modal di BHM ARKAS belum ada di belanja SIBOS, mis. "${d[0].nama}" ${rp(d[0].jumlah)}.`, 'Catat belanjanya di SIBOS, atau samakan nilai barangnya.')
  lapor((x) => x.salahRekening, (d) => `${d.length} barang modal di BHM ARKAS memakai rekening bukan belanja modal di SIBOS, mis. "${d[0].nama}" (${d[0].rekening} di ARKAS, ${d[0].sibos.rekening || 'kosong'} di SIBOS).`, 'Ubah rekening item di SIBOS menjadi belanja modal (5.2.xx) agar masuk KIB dan rekap BMD.')
  { const d = periksa.filter((x) => x.gabungan); if (d.length) tambah({ tingkat: 'periksa', pasangan: 'barang', kategori: 'bmd', tanggal: d[0].tanggal, nilai: jml(d, (x) => x.jumlah), pesan: `${d.length} barang modal di BHM ARKAS masih tercatat gabungan di transaksi SIBOS, mis. "${d[0].nama}" ${rp(d[0].jumlah)} (${d[0].bukti}).`, saran: 'Rinci item transaksinya di SIBOS dan pilih rekening 5.2.xx agar barang masuk KIB.', rincian: d.map((x) => ({ teks: `${tgl(x.tanggal)} ${x.bukti} ${x.nama} ${rp(x.jumlah)} — ${x.sibos.pekerjaan}` })) }) }
  lapor((x) => !x.bhm, (d) => `${d.length} barang modal tidak ada di BHM ARKAS, mis. "${d[0].nama}" ${rp(d[0].jumlah)}.`, 'Periksa kode rekening belanja di ARKAS: barang modal harus memakai 5.2.xx.')
  hasil.modal = { adaBmd, adaSibos, baris: baris.sort((a, b) => (a.status === b.status ? String(a.tanggal).localeCompare(String(b.tanggal)) : a.status === 'periksa' ? -1 : 1)), menunggu, bulanMenunggu: [...new Set(menunggu.map((x) => x.bulan).filter(Boolean))].sort(),
    ringkas: { cocok: baris.length - periksa.length, periksa: periksa.length, menunggu: menunggu.length } }
  return hasil
}
function semuaTercakup(p, cakup) {
  if (!p?.dari || !p?.sampai) return false
  let [y, m] = p.dari.slice(0, 7).split('-').map(Number)
  const akhir = p.sampai.slice(0, 7)
  for (let i = 0; i < 24; i++) {
    const k = `${y}-${pad(m)}`
    if (!cakup.has(k)) return false
    if (k === akhir) return true
    m++; if (m > 12) { m = 1; y++ }
  }
  return false
}

/** Item belanja lunas SIBOS → bentuk untuk bandingBarang */
export function itemSibos(belanja = [], tanggalRealisasi) {
  return belanja.filter((b) => b.status === 'lunas' && b.jenis !== 'honor').flatMap((b) => (b.item || []).map((i) => ({
    id_belanja: b.id, pekerjaan: b.nama_pekerjaan || '', tanggal: tanggalRealisasi(b), nama: i.nama || '', unit: Number(i.volume) || 0, harga: Number(i.harga) || 0, jumlah: Number(i.jumlah) || 0, rekening: i.kode_rekening || '',
    bukti: String(b.bnu?.[`${i.kode_kegiatan} ${i.kode_rekening}`] || '').replace(/\s/g, ''),
  })))
}
