// Samakan tanggal lunas SIBOS dengan rekening koran (modul murni).
// Rekening koran adalah rujukan pertama: tanggal lunas = tanggal uang keluar dari bank. Sesudah itu BKU ARKAS, lalu jurnal bendahara.
//
// Satu transaksi SIBOS bisa dibayar beberapa kali (panjar + pelunasan, koran ke tujuh orang, neto + setor pajak),
// dan satu nomor CMS bisa memuat beberapa transaksi (gaji per orang). Urutan pemasangan:
//   0. transfer yang sudah dipastikan bendahara (tgl_bank.pasti = { bank:[{ tanggal, nilai }], lunas, alasan }); tanggal lunasnya tidak diusulkan lagi selama belum diubah
//   1. satu transfer ↔ satu transaksi: nilainya sama, uraiannya mirip
//   2. rincian satu nomor CMS (per penerima) ↔ transaksi
//   3. beberapa transfer ↔ satu transaksi (dan sebaliknya)
//   4. sisa yang nilainya sama dan tanggalnya berdekatan → perlu dipastikan
// Tidak ada yang disimpan di sini; hasilnya usulan yang harus disetujui pengguna.
import { arusKoran } from './rekon/cocok'
import { tugaskan, notaArkas } from './samakanBnu'
import { biayaAdmin, biayaKirim, tanggalRealisasi, urutanTerkunci } from './belanja'
import { uraiBnu, angkaBnu } from './bnu'

const rapi = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
const jml = (a, f) => a.reduce((s, x) => s + (Number(f(x)) || 0), 0)
const hari = (a, b) => Math.round((Date.parse(a) - Date.parse(b)) / 864e5)
const BULAN = ['januari', 'februari', 'maret', 'april', 'mei', 'juni', 'juli', 'agustus', 'september', 'oktober', 'november', 'desember']
const UMUM = new Set('biaya bayar pembayaran dan untuk dalam dari dengan pada yang rangka tahun bulan periode kegiatan keperluan kebutuhan sekolah smp mts negeri kota makassar uptd upt spf'.split(' '))
const kata = (t) => [...new Set(rapi(t).split(' ').filter((k) => k.length > 2 && !UMUM.has(k) && !/^20\d\d$/.test(k)))]
const ADMIN = new Set([2500, 2900, 5000, 6500])
// Transfer tanpa keterangan belanja (VA mitra SIPLah, "SIPLAH TELKOM UPT SPF …", tujuan bank penampung): dicocokkan dari nilai & tanggal saja
const PENAMPUNG = new Set('siplah telkom blibli eureka gramedia temprina intan pariwara masmedia toko ladang bank negara indonesia rakyat mandiri tbk'.split(' '))

const orangSama = (x, n) => (kata((x.penerima || []).join(' ')).some((k) => n.includes(k)) ? 1 : 0)

/* ---------------- Rekening koran ---------------- */
/** Transfer keluar dari bank; yang diretur dibuang, biaya admin yang uraiannya sama disatukan dengan pembayarannya */
export function transferBank(koran) {
  const arus = arusKoran(koran), keluar = arus.filter((x) => x.arah === 'D')
  const buang = new Set()
  // Transfer yang diretur bank dianggap tidak pernah terjadi; biaya adminnya tetap terpotong
  arus.filter((x) => x.jenis === 'retur').forEach((r) => {
    const n = kata(r.uraian), umur = (x) => hari(r.tanggal, x.tanggal)
    const d = keluar.filter((x) => !buang.has(x) && umur(x) >= 0 && umur(x) <= 30 && (x.nilai === r.nilai || ADMIN.has(x.nilai - r.nilai)))
      .sort((x, y) => orangSama(y, n) - orangSama(x, n) || umur(x) - umur(y))[0]
    if (!d) return
    if (d.nilai === r.nilai) buang.add(d)
    else Object.assign(d, { nilai: d.nilai - r.nilai, jenis: 'admin', uraian: 'Biaya admin transfer yang diretur bank', pecahan: null })
  })
  keluar.filter((x) => !x.ref && ADMIN.has(x.nilai)).forEach((a) => {
    const induk = keluar.find((x) => x !== a && !buang.has(x) && x.tanggal === a.tanggal && x.uraian === a.uraian && x.nilai > a.nilai)
    if (induk) { induk.nilai += a.nilai; induk.admin = a.nilai; buang.add(a) }
  })
  const siap = (x) => ({ id: x.id, tanggal: x.tanggal, nilai: x.nilai, jenis: x.jenis, uraian: x.uraian, penerima: x.penerima || [], label: x.label, kata: kata(x.uraian), polos: x.jenis === 'va' || (!!x.uraian && !['pajak', 'admin'].includes(x.jenis) && kata(x.uraian).every((k) => PENAMPUNG.has(k) || 'persero'.startsWith(k))), nama: kata((x.penerima || []).join(' ')), akhir: rapi(x.uraian).split(' ').at(-1) || '', n: x.n })
  return keluar.filter((x) => !buang.has(x)).map((x) => ({ ...siap(x), pecahan: (x.pecahan || []).map(siap) }))
}

/* ---------------- Transaksi SIBOS ---------------- */
function transaksi(b) {
  const orang = [...(b.penerima || []).map((p) => p.nama), b.perantara?.ada ? b.perantara.nama : '', b.rekanan?.nama_usaha, b.rekanan?.pemilik]
  const teks = [b.nama_pekerjaan, b.uraian_pembayaran, ...(b.item || []).flatMap((i) => [i.nama, i.uraian_rkas])].join(' ')
  const kotor = (Number(b.total) || 0) + biayaKirim(b) + biayaAdmin(b)
  const pajak = (b.pajak || []).filter((p) => p.cara !== 'mitra' && p.cara !== 'luar').map((p) => Number(p.nilai) || 0).filter(Boolean)
  return { id: b.id, b, tanggal: tanggalRealisasi(b), kotor, admin: biayaAdmin(b), neto: kotor - jml(pajak, (x) => x), pajak, kata: new Set(kata(teks)), nama: new Set(kata(orang.join(' '))), teks: rapi(teks) }
}
const samaKata = (k, S, potong) => S.has(k) || (potong && k.length >= 1 && [...S].some((x) => x.startsWith(k)))
/** 0..1: bagian uraian transfer yang ada di nama transaksi. Bulan atau nomor pelanggan yang berbeda = pasti bukan */
function mirip(k, t) {
  if (!k.kata.length) return 0
  const bk = BULAN.filter((x) => k.kata.includes(x)), bt = BULAN.filter((x) => t.kata.has(x))
  if (bk.length && bt.length && !bk.some((x) => bt.includes(x))) return 0
  const no = k.kata.filter((x) => /^\d{8,}$/.test(x))
  if (no.length && /\d{8,}/.test(t.teks) && !no.some((x) => samaKata(x, t.kata, x === k.akhir))) return 0
  // uraian bank dipotong di ±70 huruf → kata terakhirnya bisa tidak utuh
  return k.kata.filter((x) => samaKata(x, t.kata, x === k.akhir)).length / k.kata.length
}
const orangnya = (k, t) => k.nama.length > 0 && k.nama.some((x) => t.nama.has(x))
const tanpaUraian = (k, t) => k.polos || (/^payment pln/i.test(k.uraian) && /listrik/.test(t.teks))

/** Himpunan bagian yang jumlahnya = target; calon paling mirip didahulukan */
function himpunan(calon, nilai, target, maks = 16) {
  const d = calon.slice(0, maks), memo = new Map([[0, []]])
  for (let i = 0; i < d.length; i++) {
    for (const [s, idx] of [...memo]) { const n = s + nilai(d[i]); if (n <= target && !memo.has(n)) memo.set(n, [...idx, i]) }
    if (memo.has(target)) return memo.get(target).map((j) => d[j])
  }
  return null
}

/**
 * Usulan tanggal lunas. belanja: transaksi setahun; koran: { mutasi }; arkas & jurnal: { baris } sebagai pembanding.
 * Hasil: { usulan:[{ id, b, bank:[…], tanggal, lunas, status:'sama'|'beda', yakin, hr, langgar, arkas, jurnal }], tanpaBank, tanpaSibos, total }
 */
export function usulanTanggal(belanja = [], { koran = null, arkas = null, objek = null, jurnal = null } = {}) {
  const K = new Set(transferBank(koran)), T = new Set(belanja.filter((b) => b.status === 'lunas').map(transaksi).filter((t) => t.kotor > 0 && t.tanggal))
  const hasil = []
  const ambil = (k, t, yakin, ekstra = {}) => { k.forEach((x) => K.delete(x)); T.delete(t); hasil.push({ t, bank: [...k].sort((a, b) => a.tanggal.localeCompare(b.tanggal)), yakin, ...ekstra }) }
  const nilaiSama = (k, t) => k.nilai === t.kotor || (t.pajak.length > 0 && k.nilai === t.neto) || (t.admin > 0 && k.nilai === t.kotor - t.admin)

  // 0. sudah dipastikan bendahara
  ;[...T].filter((t) => t.b.tgl_bank?.pasti?.bank?.length).forEach((t) => {
    const { bank, lunas, alasan } = t.b.tgl_bank.pasti, d = []
    for (const p of bank) { const k = [...K].find((x) => !d.includes(x) && x.tanggal === p.tanggal && x.nilai === p.nilai); if (k) d.push(k) }
    if (d.length !== bank.length) return
    const sisa = t.kotor - jml(d, (x) => x.nilai)
    const setor = sisa > 0 ? himpunan([...K].filter((x) => x.jenis === 'pajak' && d.some((y) => Math.abs(hari(x.tanggal, y.tanggal)) <= 31)), (x) => x.nilai, sisa) : null
    ambil(d, t, 'tinggi', { ...(!lunas || lunas === t.b.tgl_lunas ? { pasti: alasan || 'pembayarannya sudah benar' } : {}), ...(setor ? { setor } : {}) })
    setor?.forEach((x) => K.delete(x))
  })
  // 1. satu ↔ satu
  const satuSatu = (unit, syarat, yakin) => {
    const per = new Map()
    unit.forEach((k) => { if (!per.has(k.nilai)) per.set(k.nilai, []); per.get(k.nilai).push(k) })
    for (const [, ks] of per) {
      const ts = [...T].filter((t) => nilaiSama(ks[0], t))
      if (!ts.length) continue
      const m = ts.map((t) => ks.map((k) => syarat(k, t)))
      const pilih = tugaskan(m.map((r) => r.map((x) => (x == null ? Infinity : x + 40))))
      pilih.forEach((j, i) => { if (j >= 0 && m[i][j] != null) ambil([ks[j]], ts[i], yakin(ks[j], ts[i]), { induk: ks[j].induk }) })
    }
  }
  const biaya = (k, t, polos = false) => {
    const h = hari(k.tanggal, t.tanggal), s = mirip(k, t), j = tanpaUraian(k, t)
    if (j) return polos && Math.abs(h) <= 25 ? Math.abs(h) * 0.4 + 2 : null
    if (h < -20 || h > 120 || s < 0.6) return null
    return Math.abs(h) * 0.1 + (1 - s) * 12 - (orangnya(k, t) ? 2 : 0)
  }
  satuSatu([...K], (k, t) => biaya(k, t), () => 'tinggi')
  // 2. rincian satu nomor CMS
  const pecah = [...K].filter((k) => k.pecahan.length > 1)
  const unit = pecah.flatMap((k) => k.pecahan.map((p) => Object.assign(p, { induk: k })))
  const sebelum = hasil.length
  satuSatu(unit, (k, t) => (orangnya(k, t) ? biaya(k, t) : null), () => 'tinggi')
  const terpakai = new Set(hasil.slice(sebelum).map((h) => h.bank[0]))
  pecah.forEach((k) => { if (k.pecahan.some((p) => terpakai.has(p))) { K.delete(k); k.pecahan.filter((p) => !terpakai.has(p)).forEach((p) => K.add({ ...p, pecahan: [] })) } })
  // 3a. beberapa transfer = satu transaksi; sisanya boleh berupa pajak yang disetor lewat bank
  const banyak = (batas) => [...T].sort((a, b) => a.tanggal.localeCompare(b.tanggal)).forEach((t) => {
    const calon = [...K].filter((k) => k.jenis !== 'pajak' && (!k.polos || orangnya(k, t))).map((k) => ({ k, s: k.polos ? 0.9 : mirip(k, t), h: hari(k.tanggal, t.tanggal) }))
      .filter((x) => x.s >= batas && x.h >= -120 && x.h <= 120 && x.k.nilai < t.kotor).sort((a, b) => b.s - a.s || Math.abs(a.h) - Math.abs(b.h))
    if (!calon.length) return
    const semua = calon.filter((x) => x.s >= 0.8)
    for (const target of [t.kotor, t.neto]) {
      const d = jml(semua, (x) => x.k.nilai) === target ? semua : himpunan(calon, (x) => x.k.nilai, target)
      if (d?.length > 1) { ambil(d.map((x) => x.k), t, 'tinggi'); return }
    }
    for (const d of [semua, calon.slice(0, 1)]) {
      const sisa = t.kotor - jml(d, (x) => x.k.nilai)
      if (!d.length || sisa <= 0 || sisa > t.kotor * 0.3) continue
      const setor = himpunan([...K].filter((k) => k.jenis === 'pajak' && d.some((x) => Math.abs(hari(k.tanggal, x.k.tanggal)) <= 31)), (k) => k.nilai, sisa)
      if (setor) { ambil(d.map((x) => x.k), t, 'tinggi', { setor }); setor.forEach((k) => K.delete(k)); return }
    }
  })
  banyak(0.6)
  // Transfer tanpa keterangan belanja (VA mitra SIPLah, bank penampung): nilai sama & tanggal berdekatan, bila perlu ditambah setoran pajaknya
  satuSatu([...K].filter((k) => k.polos || /^payment pln/i.test(k.uraian)), (k, t) => biaya(k, t, true), () => 'tinggi')
  ;[...K].filter((k) => k.polos).forEach((k) => {
    const calon = [...T].filter((t) => Math.abs(hari(k.tanggal, t.tanggal)) <= 15 && k.nilai < t.kotor && k.nilai >= t.kotor * 0.7)
    for (const t of calon) {
      const setor = himpunan([...K].filter((x) => x.jenis === 'pajak' && Math.abs(hari(x.tanggal, k.tanggal)) <= 31), (x) => x.nilai, t.kotor - k.nilai)
      if (setor) { ambil([k], t, 'tinggi', { setor }); setor.forEach((x) => K.delete(x)); return }
    }
  })
  // 3b. satu transfer = beberapa transaksi
  ;[...K].forEach((k) => {
    const calon = [...T].map((t) => ({ t, s: mirip(k, t), h: hari(k.tanggal, t.tanggal) })).filter((x) => x.s >= 0.5 && x.h >= -20 && x.h <= 120 && x.t.kotor < k.nilai).sort((a, b) => b.s - a.s)
    const d = calon.length > 1 && himpunan(calon, (x) => x.t.kotor, k.nilai)
    if (d && d.length > 1) d.forEach((x) => ambil([k], x.t, 'tinggi', { gabung: d.length }))
  })
  // 4. nilainya sama, tanggalnya berdekatan, tetapi uraiannya tidak cukup mirip
  satuSatu([...K], (k, t) => { const h = hari(k.tanggal, t.tanggal), s = mirip(k, t); return k.jenis === 'pajak' || h < -10 || h > 45 || (s < 0.25 && !orangnya(k, t) && !(k.nilai >= 1e6 && Math.abs(h) <= 10)) ? null : Math.abs(h) * 0.3 + (1 - s) * 12 }, () => 'sedang')
  banyak(0.34)
  // Setoran pajak lewat bank milik transaksi yang dibayar neto
  hasil.filter((h) => !h.setor && h.t.pajak.length && jml(h.bank, (k) => k.nilai) === h.t.neto).forEach((h) => {
    h.setor = h.t.pajak.map((n) => { const k = [...K].filter((x) => x.jenis === 'pajak' && x.nilai === n).sort((a, b) => Math.abs(hari(a.tanggal, h.bank[0].tanggal)) - Math.abs(hari(b.tanggal, h.bank[0].tanggal)))[0]; if (k) K.delete(k); return k }).filter(Boolean)
  })

  // Biaya admin yang terpotong terpisah
  hasil.filter((h) => h.t.admin && jml(h.bank, (k) => k.nilai) === h.t.kotor - h.t.admin).forEach((h) => { const k = [...K].find((x) => x.jenis === 'admin' && x.nilai === h.t.admin); if (k) { K.delete(k); h.setor = [...(h.setor || []), k] } })

  /* Pembanding: tanggal menurut ARKAS (lewat BNU) dan jurnal (lewat nama) */
  const perBnu = new Map(notaArkas({ arkas, objek }).map((n) => [n.n, n.tanggal]))
  const perNama = new Map()
  ;(jurnal?.baris || []).forEach((x) => { const k = rapi(x.uraian); if (k) perNama.set(k, [...(perNama.get(k) || []), x]) })
  const pembanding = (t) => {
    const a = uraiBnu(angkaBnu(Object.values(t.b.bnu || {})[0])).map((n) => perBnu.get(n)).filter(Boolean).sort()
    const j = (perNama.get(rapi(t.b.nama_pekerjaan)) || []).map((x) => x.lunas || x.tanggal).filter(Boolean).sort((x, y) => Math.abs(hari(x, t.tanggal)) - Math.abs(hari(y, t.tanggal)))
    return { arkas: a.at(-1) || '', jurnal: j[0] || '' }
  }
  const usulan = hasil.map((h) => {
    const tanggal = h.bank.at(-1).tanggal, lunas = h.t.b.tgl_lunas || ''
    const langgar = langgarUrutan(h.t.b, tanggal)
    return { id: h.t.id, b: h.t.b, bank: h.bank, setor: h.setor || [], tanggal, lunas, hr: hari(tanggal, lunas || tanggal), status: tanggal === lunas || h.pasti ? 'sama' : 'beda', pasti: h.pasti || '', yakin: langgar.length && !h.pasti ? 'sedang' : h.yakin, lemah: h.yakin !== 'tinggi', langgar: h.pasti ? [] : langgar, gabung: h.gabung || 0, total: h.t.kotor, ...pembanding(h.t) }
  }).sort((a, b) => a.tanggal.localeCompare(b.tanggal))
  return {
    usulan,
    tanpaBank: [...T].map((t) => ({ id: t.id, b: t.b, lunas: t.b.tgl_lunas || '', tanggal: t.tanggal, total: t.kotor, ...pembanding(t) })).sort((a, b) => a.tanggal.localeCompare(b.tanggal)),
    tanpaSibos: [...K].sort((a, b) => a.tanggal.localeCompare(b.tanggal)),
  }
}

/** Tanggal dokumen yang jatuh sesudah tanggal bank (mis. BAST lebih lambat daripada pembayaran) → [label] */
export function langgarUrutan(b, tanggal) {
  if (b.jenis === 'honor') return []
  const batas = urutanTerkunci(b)
  return batas.slice(0, batas.findIndex(([k]) => k === 'tgl_lunas')).filter(([k]) => b[k] && b[k] > tanggal).map(([, l]) => l)
}

/** Data yang disimpan: tanggal kwitansi ikut bila tadinya sama dengan tanggal lunas atau menjadi mendahuluinya */
export const dataTanggal = (b, tanggal) => ({ tgl_lunas: tanggal, tgl_kwitansi: !b.tgl_kwitansi || b.tgl_kwitansi === b.tgl_lunas || b.tgl_kwitansi < tanggal ? tanggal : b.tgl_kwitansi })

/** Jumlah uang keluar setahun menurut empat sumber → { koran, arkas, jurnal, sibos } (null = belum ada dokumennya) */
export function totalSumber(belanja = [], { koran = null, arkas = null, jurnal = null } = {}) {
  const retur = arusKoran(koran).filter((x) => x.jenis === 'retur')
  return {
    koran: koran?.mutasi?.length ? jml(koran.mutasi, (m) => m.debit) - jml(retur, (x) => x.nilai) : null,
    arkas: arkas?.baris?.length ? jml(arkas.baris.filter((b) => b.jenis === 'belanja' || b.jenis === 'admin'), (b) => b.keluar) : null,
    jurnal: jurnal?.baris?.length ? jml(jurnal.baris, (b) => b.keluar) : null,
    sibos: jml(belanja.filter((b) => b.status === 'lunas'), (b) => (Number(b.total) || 0) + biayaKirim(b) + biayaAdmin(b)),
  }
}
