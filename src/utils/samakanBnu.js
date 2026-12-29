// Samakan nomor BNU SIBOS dengan ARKAS (modul murni).
// Nomor bukti di ARKAS bisa bergeser setelah BKU diperbaiki, sehingga BNU yang pernah dicatat di SIBOS tidak lagi sama.
// Sumber: Buku Pembantu Rincian Objek Belanja (semua belanja per nomor bukti); bila bulannya belum ada dipakai BKU ARKAS.
//
// Satu transaksi SIBOS bisa memuat beberapa nota ARKAS (gaji 5 orang = 5 nomor bukti; koran = 1 nomor per media),
// dan sebaliknya satu nota ARKAS bisa berisi beberapa transaksi SIBOS. Urutan pemasangan:
//   1. nota utuh ↔ transaksi: nilainya sama, jenis belanjanya sejalan, tanggalnya berdekatan
//   2. rincian transaksi (item/penerima) ↔ baris nota
// Tidak ada yang disimpan di sini; hasilnya usulan yang harus disetujui pengguna.
import { adminBank } from './rekon/objek'
import { mirip } from './rekon/barang'
import { bnuTransaksi, kelompokRekening, tanggalRealisasi } from './belanja'
import { angkaBnu, teksBnu, uraiBnu } from './bnu'

const rapi = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
const nomor = (s) => Number(String(s || '').replace(/\D/g, '')) || 0
/** Hari dari pembayaran di SIBOS ke pencatatan di ARKAS (positif = ARKAS menyusul, seperti lazimnya) */
const susul = (nota, trx) => Math.round((Date.parse(nota) - Date.parse(trx)) / 864e5)
/** ARKAS hampir selalu dicatat pada hari yang sama atau sesudah pembayaran; mendahului = jarang sekali */
const biayaHari = (s) => (s >= 0 ? s + 0.08 * s * s : 4 + 3 * -s)
const hariTerbaik = (n, t) => t.tanggal.map((d) => susul(n.tanggal, d)).sort((a, b) => biayaHari(a) - biayaHari(b))[0]
const jml = (a, f) => a.reduce((s, x) => s + (Number(f(x)) || 0), 0)

/* ---------------- Jenis belanja (untuk menolak pasangan yang hanya kebetulan senilai) ---------------- */
const JENIS = [
  ['internet', /internet|wi-?fi|indihome|iconnet/], ['listrik', /(tagihan|langganan|bayar).*listrik|daya listrik|perubahan daya/], ['sampah', /(retribusi|angkut).*sampah/],
  ['koran', /surat kabar|majalah|media (berita )?online/], ['konsumsi', /konsumsi|makan dan minum|snack|air dos/], ['upah', /tenaga (kepala )?(tukang|pekerja)|upah|tukang/],
  ['gaji', /satpam|pramubersih|pustakawan|gaji honorarium|honorarium bulanan/], ['honor', /honor|narasumber|pemateri|fasilitator|proktor|panitia/], ['sewa', /sewa|jasa rias|makeup|pelatih tari/],
  ['pelatihan', /registrasi|pendaftaran|pelatihan|bimtek|simposium/], ['saku', /uang (saku|harian)/], ['transpor', /transpor/],
]
// Kata yang terlalu umum untuk membedakan satu belanja dari yang lain
const UMUM = new Set('biaya bayar pembayaran pembelian pengadaan pendaftaran registrasi jasa sewa dan untuk dalam dari dengan pada kegiatan keperluan kebutuhan mendukung peserta lomba pelatihan bimtek sekolah smp mts kota makassar tahun 2026 2027 anggaran unit buah lembar set bulan kelas ruang guru siswa dinas pendidikan ukuran uk isi pcs yang mengikuti rangka transpor transportasi daerah honorarium tenaga jam hari'.split(' '))
const khas = (t) => new Set(rapi(t).split(' ').filter((k) => k.length > 2 && !UMUM.has(k) && !/^\d+$/.test(k)))
const NAMA_BULAN = ['januari', 'februari', 'maret', 'april', 'mei', 'juni', 'juli', 'agustus', 'september', 'oktober', 'november', 'desember']
/** Bulan yang disebut di nama belanja rutin ("… Bulan Januari 2026") → 0..11 atau -1 */
const bulanSebut = (t) => NAMA_BULAN.indexOf((rapi(t).match(new RegExp(`(?:bulan|periode) (${NAMA_BULAN.join('|')})(?! *(?:sd|s d|sampai|,))`)) || [])[1])
export const jenisTeks = (t) => { const s = String(t || '').toLowerCase(); return JENIS.filter(([, re]) => re.test(s)).map(([k]) => k) }

/** Nota ARKAS per nomor bukti. dok: { objek, arkas, bhm, bhp } (hasil gabungDok) */
export function notaArkas({ objek = null, arkas = null, bhm = null, bhp = null } = {}) {
  const adaObjek = new Set(objek?.bulan || [])
  const bku = (arkas?.baris || []).filter((b) => b.keluar && b.jenis === 'belanja' && !adminBank(b.uraian))
  const adaBku = new Set((arkas?.baris || []).map((b) => b.tanggal.slice(0, 7)))
  const barang = [...(bhm?.baris || []), ...(bhp?.baris || [])].filter((b) => !adminBank(b.uraian))
  const baris = [
    ...(objek?.baris || []).filter((b) => !adminBank(b.uraian)).map((b) => ({ ...b, sumber: 'objek' })),
    ...bku.filter((b) => !adaObjek.has(b.tanggal.slice(0, 7))).map((b) => ({ ...b, jumlah: b.keluar, sumber: 'bku' })),
    // tanpa buku pembantu & BKU: hanya barang yang diketahui, nilainya belum tentu utuh
    ...barang.filter((b) => !adaObjek.has(b.tanggal.slice(0, 7)) && !adaBku.has(b.tanggal.slice(0, 7))).map((b) => ({ ...b, sumber: 'barang' })),
  ].filter((b) => /^BNU/i.test(b.bukti || ''))
  // Kode kegiatan & rekening diambil dari BKU / BHM / BHP yang barisnya sama
  const kode = new Map()
  ;[...bku.map((b) => ({ ...b, jumlah: b.keluar })), ...barang].forEach((b) => { const k = `${nomor(b.bukti)}|${b.tanggal.slice(0, 7)}|${b.jumlah}|${rapi(b.uraian)}`; if (!kode.has(k)) kode.set(k, { kegiatan: b.kegiatan || '', rekening: b.rekening || '' }) })
  const nota = new Map()
  baris.forEach((b) => {
    const n = nomor(b.bukti), k = `${n}|${b.tanggal.slice(0, 7)}`
    if (!nota.has(k)) nota.set(k, { n, tanggal: b.tanggal, total: 0, baris: [], sumber: b.sumber })
    const x = nota.get(k), kd = kode.get(`${n}|${b.tanggal.slice(0, 7)}|${b.jumlah}|${rapi(b.uraian)}`) || {}
    x.total += b.jumlah
    x.baris.push({ uraian: b.uraian, jumlah: b.jumlah, kegiatan: b.kegiatan || kd.kegiatan || '', rekening: b.rekening || kd.rekening || '' })
  })
  // Baris yang muncul tepat 12× setahun (gaji per orang, koran per media, sampah) → urutan ke-berapa = bulannya
  const seri = new Map()
  const daftar = [...nota.values()].sort((a, b) => a.n - b.n)
  daftar.forEach((x) => x.baris.forEach((l) => { const k = `${rapi(l.uraian)}|${l.jumlah}`; if (!seri.has(k)) seri.set(k, []); seri.get(k).push(l) }))
  seri.forEach((r) => { if (r.length === 12) r.forEach((l, i) => { l.seri = i }) })
  return daftar.map((x) => { const u = x.baris.map((b) => b.uraian).join(' ; '); return { ...x, jenis: jenisTeks(u), khas: khas(u), seri: x.baris.length === 1 ? x.baris[0].seri ?? null : null } })
}

/** Kunci rekening tempat BNU disimpan pada transaksi */
export const kunciBnu = (b) => {
  const k = kelompokRekening(b.item || []).map((g) => g.kunci)
  return k.length ? k : [`${b.uraian_honor?.kode_kegiatan || ''} ${b.uraian_honor?.kode_rekening || ''}`.trim() || '-']
}

function transaksiSibos(b) {
  const item = (b.item || []).map((i) => ({ nama: i.nama || '', rkas: i.uraian_rkas || '', jumlah: Number(i.jumlah) || 0, kegiatan: i.kode_kegiatan || '' }))
  const orang = (b.penerima || []).filter((p) => Number(p.bruto) > 0).map((p) => ({ nama: `${p.jabatan || ''} ${p.nama || ''}`.trim(), orang: p.nama || '', rkas: p.uraian?.uraian_rkas || b.uraian_honor?.uraian_rkas || b.item?.[0]?.uraian_rkas || '', jumlah: Number(p.bruto) || 0, kegiatan: p.uraian?.kode_kegiatan || '' }))
  const total = Number(b.total) || jml(item, (i) => i.jumlah)
  const teks = [b.nama_pekerjaan, b.uraian_pembayaran, b.uraian_honor?.uraian_rkas, ...item.flatMap((i) => [i.nama, i.rkas])].filter(Boolean)
  // Panjar/pembayaran bertahap: ARKAS sering mencatatnya pada tanggal pembayaran pertama; begitu pula yang tanggal lunasnya sudah disamakan dengan bank
  const lunas = tanggalRealisasi(b), th = String(b.tahun || '')
  // Tanggal lunas di luar tahun anggarannya (salah ketik, mis. 2027) → pakai tanggal terima/pesanan
  const salahTahun = !!th && !!lunas && !lunas.startsWith(th)
  const tanggal = (salahTahun ? [b.tgl_terima, b.tgl_kwitansi, b.tgl_kegiatan, b.tgl_pesanan].filter((d) => String(d || '').startsWith(th)).slice(0, 1).concat(lunas) : [lunas, b.pembayaran?.tgl_panjar, b.tgl_bank?.sebelum?.tgl_lunas]).filter(Boolean)
  const lama = [...new Set(kunciBnu(b).concat(Object.keys(b.bnu || {})).flatMap((k) => uraiBnu(b.bnu?.[k])))].sort((x, y) => x - y)
  return { id: b.id, b, tanggal, lunas, salahTahun, total, bulan: bulanSebut(b.nama_pekerjaan), khas: khas(teks.join(' ')), item, orang: orang.length > 1 && jml(orang, (p) => p.jumlah) === total ? orang : [], teks, gabung: teks.join(' ; '), jenis: jenisTeks(teks.join(' ; ')), kegiatan: new Set([...item.map((i) => i.kegiatan), b.uraian_honor?.kode_kegiatan].filter((k) => /^\d/.test(k || ''))), lama, urut: Number(b.baris_sumber) || lama[0] || 0 }
}

/* ---------------- Kecocokan ---------------- */
const samaTeks = (a, b) => (rapi(a) && rapi(a) === rapi(b) ? 1 : mirip(a, b) * 0.9)
/** 0..1: seberapa cocok isi nota dengan teks transaksi (ditimbang nilainya) */
function cocokIsi(n, t) {
  let s = 0
  n.baris.forEach((l) => { s += l.jumlah * Math.max(0, ...t.teks.map((x) => samaTeks(l.uraian, x))) })
  return n.total ? s / n.total : 0
}
const sejalan = (a, b) => a.some((x) => b.includes(x))
const MOBIL = /mobil|mini bus|mikrolet|pick up/i
/** Biaya pasangan nota utuh ↔ transaksi; null = tidak boleh dipasangkan */
function biaya(n, t) {
  const hr = hariTerbaik(n, t)
  const isi = cocokIsi(n, t), jenis = sejalan(n.jenis, t.jenis)
  const maks = isi >= 0.85 && !n.jenis.includes('transpor') ? 75 : 45
  if (hr > maks || hr < -12) return null
  const asing = n.khas.size > 0 && isi < 0.85 && ![...n.khas].some((k) => t.khas.has(k)) // tidak ada satu pun kata khas yang sama
  const dasar = biayaHari(hr) - 14 * isi - (jenis ? 4 : 0) - (t.lama.includes(n.n) ? 3 : 0)
  // Belanja rutin 12× setahun: bulan pada nama transaksi menentukan urutannya
  const rutin = t.bulan >= 0 && n.seri != null ? (n.seri === t.bulan ? -12 : 25) : 0
  if (asing && hr > 10) return null
  if (isi < 0.3 && !jenis) { // nama & jenisnya tidak sejalan: hanya bila tanggalnya berdekatan dan nilainya tidak umum
    const mobil = t.jenis.includes('transpor') && n.baris.every((l) => MOBIL.test(l.uraian))
    if (mobil ? hr > 10 : hr > 6 || n.total < 1e6 || (n.jenis.length && t.jenis.length)) return null
    return { nilai: dasar + 12, hr, isi, lemah: true }
  }
  const kg = n.baris.map((l) => l.kegiatan).filter(Boolean)
  const keg = kg.length && t.kegiatan.size ? (kg.some((k) => t.kegiatan.has(k)) ? -5 : 5) : 0
  return { nilai: dasar + keg + rutin, hr, isi, jenis, lemah: asing && !jenis }
}

/** Penugasan biaya minimum (Hungarian); biaya[i][j] boleh Infinity. Hasil: untuk tiap baris indeks kolom atau -1 */
export function tugaskan(m) {
  const nb = m.length, nk = m[0]?.length || 0
  if (!nb || !nk) return m.map(() => -1)
  const N = Math.max(nb, nk), BESAR = 1e6
  const a = Array.from({ length: N + 1 }, (_, i) => Array.from({ length: N + 1 }, (_, j) => (i && j ? (i <= nb && j <= nk && Number.isFinite(m[i - 1][j - 1]) ? m[i - 1][j - 1] : BESAR) : 0)))
  const u = Array(N + 1).fill(0), v = Array(N + 1).fill(0), p = Array(N + 1).fill(0), way = Array(N + 1).fill(0)
  for (let i = 1; i <= N; i++) {
    p[0] = i; let j0 = 0
    const min = Array(N + 1).fill(Infinity), pakai = Array(N + 1).fill(false)
    do {
      pakai[j0] = true
      const i0 = p[j0]; let d = Infinity, j1 = 0
      for (let j = 1; j <= N; j++) if (!pakai[j]) { const c = a[i0][j] - u[i0] - v[j]; if (c < min[j]) { min[j] = c; way[j] = j0 } if (min[j] < d) { d = min[j]; j1 = j } }
      for (let j = 0; j <= N; j++) if (pakai[j]) { u[p[j]] += d; v[j] -= d } else min[j] -= d
      j0 = j1
    } while (p[j0])
    do { const j1 = way[j0]; p[j0] = p[j1]; j0 = j1 } while (j0)
  }
  const h = Array(nb).fill(-1)
  for (let j = 1; j <= N; j++) if (p[j] && p[j] <= nb && j <= nk && a[p[j]][j] < BESAR) h[p[j] - 1] = j - 1
  return h
}

const sidikNota = (n) => `${n.tanggal}|${n.baris.map((l) => `${rapi(l.uraian)}:${l.jumlah}:${l.kegiatan}`).sort().join(',')}`

/** Langkah 1: nota utuh ↔ transaksi yang nilainya sama */
function pasangUtuh(nota, trx, hasil) {
  const perNilai = new Map()
  nota.forEach((n) => { if (!perNilai.has(n.total)) perNilai.set(n.total, { n: [], t: [] }); perNilai.get(n.total).n.push(n) })
  trx.forEach((t) => perNilai.get(t.total)?.t.push(t))
  for (const { n, t } of perNilai.values()) {
    if (!t.length) continue
    t.sort((a, b) => a.tanggal[0].localeCompare(b.tanggal[0]) || a.urut - b.urut)
    const c = t.map((x) => n.map((y) => biaya(y, x)))
    // selisih urutan sebagai penentu akhir: belanja serupa pada tanggal yang sama dibagi berurutan
    const m = c.map((r, i) => r.map((x, j) => (x ? x.nilai + 60 + 0.002 * Math.abs(i - j) * Math.abs(i - j) : Infinity)))
    const pilih = tugaskan(m)
    pilih.forEach((j, i) => {
      if (j < 0) return
      const b0 = c[i][j]
      // Pilihan lain yang hampir sama baiknya → perlu dipastikan (kecuali di ARKAS memang kembar)
      const lain = n.map((y, k) => {
        if (k === j || !c[i][k]) return null
        const pemilik = pilih.indexOf(k)
        if (pemilik >= 0 && !c[pemilik][j]) return null
        const beda = c[i][k].nilai - b0.nilai + (pemilik >= 0 ? c[pemilik][j].nilai - c[pemilik][k].nilai : 0)
        return { y, beda }
      }).filter((x) => x && x.beda < 3)
      const kembar = lain.filter((x) => sidikNota(x.y) === sidikNota(n[j]))
      const ragu = lain.length > kembar.length
      // nilainya hanya ada satu di ARKAS dan satu di SIBOS sepanjang tahun, dan tanggalnya berdekatan → cukup meyakinkan walau namanya berbeda
      const tunggal = n.length === 1 && t.length === 1 && n[0].total >= 1e6 && b0.hr >= -2 && b0.hr <= 7
      hasil.push({ t: t[i], nota: [n[j]], hr: b0.hr, isi: b0.isi, yakin: ragu || (b0.lemah && !tunggal) || b0.hr > 31 || b0.hr < -7 || n[j].sumber === 'barang' ? 'sedang' : 'tinggi', kembar: kembar.length, ragu, lain: lain.map((x) => x.y.n), cara: 'utuh' })
    })
  }
}

const cocokUnit = (l, u) => {
  const isi = Math.max(samaTeks(l.uraian, u.rkas), samaTeks(l.uraian, u.nama), u.orang ? mirip(l.uraian, u.orang) : 0)
  const kl = khas(l.uraian), ku = khas(`${u.nama} ${u.rkas} ${u.orang || ''}`)
  return { isi, jenis: sejalan(jenisTeks(l.uraian), jenisTeks(`${u.nama} ; ${u.rkas}`)), asing: kl.size > 0 && isi < 0.85 && ![...kl].some((k) => ku.has(k)) }
}
/** Beberapa baris nota berurutan yang jumlahnya pas (mis. upah tukang + pekerja) */
function gabunganBaris(baris, target, maks = 5) {
  for (let i = 0; i < baris.length; i++) {
    let s = 0
    for (let j = i; j < baris.length && j - i < maks; j++) {
      s += baris[j].l.jumlah
      if (s === target && j > i) return baris.slice(i, j + 1)
      if (s > target) break
    }
  }
  return null
}

/** Langkah 0: transaksi satu uraian yang berulang tiap bulan (gaji satu orang, langganan satu media) ↔ baris ARKAS uraian itu
 *  pada urutan bulannya. Satu nota bisa memuat dua bulan media yang sama. Hasil: baris yang sudah terpakai */
function pasangSeri(nota, trx, hasil) {
  const baris = new Map(), terpakai = new Set()
  nota.forEach((n) => n.baris.forEach((l) => { if (l.seri != null) baris.set(`${rapi(l.uraian)}|${l.jumlah}|${l.seri}`, { n, l }) }))
  trx.forEach((t) => {
    if (t.bulan < 0 || t.item.length !== 1) return
    const x = baris.get(`${rapi(t.item[0].rkas)}|${t.total}|${t.bulan}`)
    if (!x || terpakai.has(x.l)) return
    terpakai.add(x.l)
    hasil.push({ t, nota: [x.n], hr: hariTerbaik(x.n, t), isi: null, yakin: x.n.sumber === 'barang' ? 'sedang' : 'tinggi', kembar: 0, ragu: false, lain: [], cara: 'rinci', bagian: [{ n: x.n.n, uraian: x.l.uraian, jumlah: x.l.jumlah }] })
  })
  return terpakai
}

/** Langkah 2: rincian transaksi ↔ baris nota yang tersisa */
function pasangRinci(nota, trx, hasil, terpakai = new Set()) {
  const sisa = nota.flatMap((n) => n.baris.filter((l) => !terpakai.has(l)).map((l) => ({ n, l, pakai: false })))
  const x12 = (x) => x.l.seri != null
  const coba = (t, unit, maksHari) => {
    const dapat = []
    for (const u of unit) {
      const calon = sisa.filter((x) => !x.pakai && !dapat.includes(x)).map((x) => ({ x, hr: hariTerbaik(x.n, t), rutin: t.bulan >= 0 && x.l.seri === t.bulan, ...cocokUnit(x.l, u) })).filter((k) => (k.rutin ? k.isi >= 0.45 : !(k.asing && k.hr > 10) && k.hr <= maksHari && k.hr >= -12 && !(t.bulan >= 0 && x12(k.x)) && (k.isi >= 0.45 || (k.jenis && k.hr <= 31))))
      const satu = calon.filter((k) => k.x.l.jumlah === u.jumlah).sort((a, b) => b.rutin - a.rutin || biayaHari(a.hr) - 25 * a.isi - (biayaHari(b.hr) - 25 * b.isi) || a.x.n.n - b.x.n.n)[0]
      if (satu) { dapat.push(satu.x); continue }
      const dekat = calon.filter((k) => k.hr <= 20 && k.x.l.jumlah < u.jumlah).map((k) => k.x)
      const g = gabunganBaris(dekat, u.jumlah)
      if (!g) return null
      dapat.push(...g)
    }
    return dapat
  }
  const urut = [...trx].sort((a, b) => a.tanggal[0].localeCompare(b.tanggal[0]) || a.urut - b.urut)
  for (const maksHari of [31, 100]) {
    for (const t of urut) {
      if (t.beres) continue
      const utuh = [{ nama: t.gabung, rkas: t.item[0]?.rkas || '', jumlah: t.total }]
      const pilihan = [t.orang, t.item.length > 1 ? t.item : [], maksHari <= 31 ? utuh : []].filter((x) => x.length)
      for (const unit of pilihan) {
        const d = coba(t, unit, maksHari)
        if (!d) continue
        d.forEach((x) => { x.pakai = true })
        t.beres = true
        const nt = [...new Set(d.map((x) => x.n))].sort((a, b) => a.n - b.n)
        const hr = Math.max(...nt.map((n) => hariTerbaik(n, t)))
        const rutin = t.bulan >= 0 && d.every((x) => x.l.seri === t.bulan)
        // satu item upah = beberapa nomor bukti berurutan (kepala tukang, tukang, pekerja)
        const serumpun = d.length > 1 && hr >= -2 && hr <= 7 && d.every((x) => sejalan(x.n.jenis, t.jenis)) && nt.every((n, i) => !i || n.n === nt[i - 1].n + 1)
        hasil.push({ t, nota: nt, hr, isi: null, yakin: (unit === utuh && !serumpun) || (hr > 31 && !rutin) || nt.some((n) => n.sumber === 'barang') ? 'sedang' : 'tinggi', kembar: 0, ragu: false, lain: [], cara: 'rinci', bagian: d.map((x) => ({ n: x.n.n, uraian: x.l.uraian, jumlah: x.l.jumlah })) })
        break
      }
    }
  }
  return sisa.filter((x) => !x.pakai)
}

/**
 * Usulan BNU untuk semua transaksi. belanja: transaksi setahun; dok: { objek, arkas, bhm, bhp }
 * Hasil: { usulan:[{ id, b, nota, nomor:[…], teks, lama:[…], status:'sama'|'isi'|'ganti', yakin, … }], tanpaArkas:[…], tanpaSibos:[nota], nota, bulan }
 */
export function usulanBnu(belanja = [], dok = {}) {
  const nota = notaArkas(dok)
  const bulan = new Set([...(dok.objek?.bulan || []), ...(dok.arkas?.baris || []).map((b) => b.tanggal.slice(0, 7)), ...nota.map((n) => n.tanggal.slice(0, 7))])
  const trx = belanja.map(transaksiSibos).filter((t) => t.total > 0 && t.tanggal.length)
  const hasil = []
  const seri = pasangSeri(nota, trx, hasil), sebagian = (n) => n.baris.some((l) => seri.has(l)), trxSeri = new Set(hasil.map((h) => h.t))
  pasangUtuh(nota.filter((n) => !sebagian(n)), trx.filter((t) => !trxSeri.has(t)), hasil)
  const notaPakai = new Set(hasil.flatMap((h) => h.nota)), trxPakai = new Set(hasil.map((h) => h.t))
  const sisa = pasangRinci(nota.filter((n) => sebagian(n) || !notaPakai.has(n)), trx.filter((t) => !trxPakai.has(t)), hasil, seri)
  hasil.forEach((h) => trxPakai.add(h.t))
  // Satu nota dipakai beberapa transaksi → kwitansi besarnya digabung
  const pemakai = new Map()
  hasil.forEach((h) => h.nota.forEach((n) => pemakai.set(n, [...(pemakai.get(n) || []), h.t.id])))
  const usulan = hasil.map((h) => {
    const nm = h.nota.map((n) => n.n), lama = h.t.lama
    const sama = lama.length === nm.length && lama.every((x, i) => x === nm[i])
    return { id: h.t.id, b: h.t.b, tanggal: h.t.tanggal[0], lunas: h.t.lunas, salahTahun: h.t.salahTahun, nota: h.nota, nomor: nm, teks: teksBnu(nm), lama, status: sama ? 'sama' : lama.length ? 'ganti' : 'isi', yakin: h.yakin, hr: Math.round(h.hr), cara: h.cara, kembar: h.kembar, ragu: h.ragu, lain: h.lain, bagian: h.bagian || null, bersama: [...new Set(h.nota.flatMap((n) => pemakai.get(n)))].filter((id) => id !== h.t.id) }
  }).sort((a, b) => a.nomor[0] - b.nomor[0])
  const perNota = new Map()
  // Transaksi & nota yang sama-sama tersisa dan namanya mirip: kemungkinan belanja yang sama dengan nilai berbeda
  const notaSisa = [...new Set(sisa.map((x) => x.n))]
  const kerabat = (t) => notaSisa.map((n) => {
    const hr = hariTerbaik(n, t), isi = cocokIsi(n, t), sama = [...n.khas].some((k) => t.khas.has(k)), banding = Math.min(n.total, t.total) / Math.max(n.total, t.total)
    const boleh = hr >= -12 && hr <= 75 && !n.jenis.every((j) => j === 'transpor') && (banding >= 0.5 ? sama || (isi >= 0.6 && hr <= 20) || (sejalan(n.jenis, t.jenis) && hr <= 5) : hr <= 7 && sejalan(n.jenis, t.jenis))
    return boleh ? { n, nilai: isi + (sama ? 0.4 : 0) + banding - biayaHari(hr) / 60 } : null
  }).filter(Boolean).sort((a, b) => b.nilai - a.nilai)[0]?.n || null
  sisa.forEach((x) => perNota.set(x.n, [...(perNota.get(x.n) || []), x.l]))
  return {
    usulan, nota, bulan: [...bulan].sort(),
    tanpaArkas: trx.filter((t) => !trxPakai.has(t)).map((t) => ({ id: t.id, b: t.b, tanggal: t.tanggal[0], lunas: t.lunas, salahTahun: t.salahTahun, total: t.total, lama: t.lama, mirip: ((n) => n && { n: n.n, tanggal: n.tanggal, total: n.total, uraian: n.baris.map((l) => l.uraian).join('; ') })(kerabat(t)), luar: !bulan.has(t.tanggal[0].slice(0, 7)) })).sort((a, b) => a.tanggal.localeCompare(b.tanggal)),
    tanpaSibos: [...perNota].map(([n, baris]) => ({ n: n.n, tanggal: n.tanggal, baris, total: jml(baris, (l) => l.jumlah), sebagian: baris.length < n.baris.length })).sort((a, b) => a.n - b.n),
  }
}

/** Transaksi lunas yang terbukti sudah diinput ke ARKAS: nomor BNU-nya ada di dokumen ARKAS dan jumlah rupiahnya sama
 *  (transaksi yang memakai nomor yang sama dijumlahkan dulu). */
export function terbuktiDiArkas(belanja = [], dok = {}) {
  const nota = new Map(), grup = new Map()
  notaArkas(dok).forEach((n) => nota.set(n.n, (nota.get(n.n) || 0) + n.total))
  belanja.filter((b) => b.status === 'lunas').forEach((b) => { const no = uraiBnu(angkaBnu(bnuTransaksi(b))), k = no.join(); if (k) grup.set(k, { no, d: [...(grup.get(k)?.d || []), b] }) })
  return [...grup.values()].filter(({ no, d }) => no.every((n) => nota.has(n)) && jml(no, (n) => nota.get(n)) === jml(d, (b) => b.total)).flatMap(({ d }) => d)
}
/** Data yang disimpan ke transaksi: BNU yang sama di setiap kelompok rekening (satu transaksi = satu kwitansi besar) */
export const dataBnu = (b, nomorBaru) => ({ bnu: Object.fromEntries(kunciBnu(b).map((k) => [k, teksBnu(nomorBaru)])) })
/** Nomor yang diketik pengguna ("16-20, 22") → [16…20, 22] */
export const nomorDariTeks = (v) => uraiBnu(angkaBnu(v))
