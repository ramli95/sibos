// Mesin rekonsiliasi dokumen (modul murni).
// Alur yang benar: Rekening Koran → BKU ARKAS (tanggal & nilai mengikuti bank) → BKU SIMAKDA (mengikuti ARKAS).
// Catatan manual bendahara dibandingkan dengan rekening koran & ARKAS; realisasi ARKAS dibandingkan dengan pagu RKAS.
import { belanjaNota, normalBukti } from './baca'
import { bandingBarang } from './barang'
import { bandingObjek } from './objek'

const bulanDari = (iso) => String(iso || '').slice(0, 7)
const hariAntara = (a, b) => Math.round((Date.parse(a) - Date.parse(b)) / 86400000)
const rp = (n) => 'Rp' + Math.round(Number(n) || 0).toLocaleString('id-ID')
export const akhirBulan = (ym) => { const [y, m] = ym.split('-').map(Number); return `${ym}-${String(new Date(y, m, 0).getDate()).padStart(2, '0')}` }
const NAMA_BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember']
export const namaBulan = (ym) => `${NAMA_BULAN[Number(ym.slice(5, 7)) - 1]} ${ym.slice(0, 4)}`
export const tglPendek = (iso) => (iso ? `${iso.slice(8, 10)}-${iso.slice(5, 7)}-${iso.slice(0, 4)}` : '')

/* ---------------- Arus kas per dokumen (satuan yang dicocokkan) ---------------- */

/** Rekening koran → transaksi bank (mutasi satu nomor CMS pada tanggal yang sama digabung) */
export function arusKoran(koran) {
  const grup = new Map()
  ;(koran?.mutasi || []).forEach((m) => {
    const ref = (m.uraian.match(/^(\d{6}\.\d{4}\.\d{4}\.\d{4})\|/) || [])[1]
    const arah = m.debit ? 'D' : 'K'
    const kunci = ref ? `${ref}|${m.tanggal}|${arah}` : `m${m.no}`
    if (!grup.has(kunci)) grup.set(kunci, { id: 'k' + m.no, sumber: 'koran', tanggal: m.tanggal, arah, nilai: 0, n: 0, ref: ref || '', uraian: '', penerima: [], no: [], saldo: null, rincian: [] })
    const g = grup.get(kunci)
    g.rincian.push(m)
    g.nilai += m.debit || m.kredit
    g.n++
    g.no.push(m.no)
    g.saldo = m.saldo
    const bag = m.uraian.split('|')
    if (ref) { if (bag[1]) g.penerima.push(bag[1].trim()); if (!g.uraian) g.uraian = (bag.slice(2).join(' ') || bag[1] || '').trim() }
    else if (!g.uraian) g.uraian = m.uraian
    g.jenis = /^SPAN\b/i.test(m.uraian) ? 'dana' : /RETUR/i.test(m.uraian) ? 'retur' : /^VA@/i.test(m.uraian) ? 'va' : /MPN|PAJAK|BILLING/i.test(m.uraian) ? 'pajak' : /\bBUNGA\b|\bINTEREST\b/i.test(m.uraian) ? 'bunga' : arah === 'K' ? 'masuk' : 'transfer'
  })
  const label = (g) => (g.ref ? `${g.penerima.slice(0, 2).join(', ')}${g.penerima.length > 2 ? ` +${g.penerima.length - 2}` : ''} — ${g.uraian}` : g.uraian)
  return [...grup.values()].map((g) => {
    const x = { ...g, label: label(g) }
    // rincian per penerima (dipakai bila gabungan satu nomor CMS tidak berpasangan utuh)
    x.pecahan = g.rincian.length > 1 ? g.rincian.map((m) => { const bag = m.uraian.split('|'); return { ...x, id: 'k' + m.no, nilai: m.debit || m.kredit, n: 1, no: [m.no], penerima: [bag[1]?.trim() || ''], rincian: [m], pecahan: null, label: `${bag[1]?.trim() || ''} — ${x.uraian}` } }) : null
    return x
  })
}

/** BKU ARKAS → arus bank yang diharapkan + catatan pajak */
export function arusArkas(arkas) {
  const baris = (arkas?.baris || []).map((b, i) => (b.no == null ? { ...b, no: i + 1 } : b)).filter((b) => b.jenis !== 'saldo')
  const grup = new Map()
  const tanpaBukti = []
  baris.forEach((b) => {
    if (b.bukti) {
      const k = `${b.bukti}|${b.tanggal}`
      if (!grup.has(k)) grup.set(k, { id: 'a' + b.no, sumber: 'arkas', tanggal: b.tanggal, bukti: b.bukti, baris: [], uraian: '' })
      grup.get(k).baris.push(b)
    } else tanpaBukti.push(b)
  })
  const arus = []
  for (const g of grup.values()) {
    const keluar = g.baris.reduce((s, b) => s + b.keluar, 0)
    const terima = g.baris.reduce((s, b) => s + b.terima, 0)
    const net = keluar - terima
    const utama = g.baris.find((b) => b.jenis === 'belanja') || g.baris[0]
    const x = { ...g, arah: net >= 0 ? 'D' : 'K', nilai: Math.abs(net), bruto: keluar, uraian: utama.uraian, jenis: g.bukti.startsWith('BBU') ? 'dana' : 'belanja' }
    const rinci = g.baris.filter((b) => b.keluar)
    x.pecahan = rinci.length > 1 && !terima ? rinci.map((b) => ({ ...x, id: 'a' + b.no, nilai: b.keluar, bruto: b.keluar, uraian: b.uraian, baris: [b], pecahan: null, potongan: true })) : null
    arus.push(x)
  }
  // Pajak tanpa bukti: pasangan terima–setor pada tanggal sama (SIPLah / potong-setor) saling meniadakan
  const sisaTerima = tanpaBukti.filter((b) => b.jenis === 'pajak_terima')
  const pajakSetor = []
  tanpaBukti.forEach((b) => {
    if (b.jenis === 'pajak_setor') {
      const i = sisaTerima.findIndex((t) => t.tanggal === b.tanggal && t.terima === b.keluar)
      if (i >= 0) sisaTerima.splice(i, 1); else pajakSetor.push(b)
    } else if (b.jenis === 'bunga' && b.terima) arus.push({ id: 'a' + b.no, sumber: 'arkas', tanggal: b.tanggal, bukti: '', arah: 'K', nilai: b.terima, uraian: b.uraian, jenis: 'bunga', baris: [b] })
    else if (b.jenis === 'pajak_bunga' && b.keluar) arus.push({ id: 'a' + b.no, sumber: 'arkas', tanggal: b.tanggal, bukti: '', arah: 'D', nilai: b.keluar, uraian: b.uraian, jenis: 'bunga', baris: [b] })
    else if (!['pajak_terima', 'pajak_setor', 'bunga', 'pajak_bunga'].includes(b.jenis) && (b.keluar || b.terima)) arus.push({ id: 'a' + b.no, sumber: 'arkas', tanggal: b.tanggal, bukti: '', arah: b.keluar ? 'D' : 'K', nilai: b.keluar || b.terima, uraian: b.uraian, jenis: b.jenis, baris: [b], tanpaBukti: true })
  })
  // Setor pajak yang tidak berpasangan → dibayar lewat bank (billing), digabung per tanggal
  const perTgl = new Map()
  pajakSetor.forEach((b) => { if (!perTgl.has(b.tanggal)) perTgl.set(b.tanggal, []); perTgl.get(b.tanggal).push(b) })
  for (const [tg, rows] of perTgl) arus.push({ id: 'p' + rows[0].no, sumber: 'arkas', tanggal: tg, bukti: '', arah: 'D', nilai: rows.reduce((s, b) => s + b.keluar, 0), uraian: rows.length > 1 ? `Setor pajak (${rows.length} baris)` : rows[0].uraian, jenis: 'pajak', baris: rows })
  return { arus: arus.sort((a, b) => a.tanggal.localeCompare(b.tanggal)), pajakTertahan: sisaTerima }
}

/** SIMAKDA → nota (belanja bruto, dana, setor pajak) */
function arusSimakda(simakda) {
  return (simakda?.nota || []).map((n) => {
    const belanja = belanjaNota(n)
    const nilai = n.jenis === 'dana' ? n.terima : n.jenis === 'pajak_setor' ? n.keluar : belanja || n.keluar
    return { id: 's' + n.no, sumber: 'simakda', tanggal: n.tanggal, arah: n.jenis === 'dana' ? 'K' : 'D', nilai, uraian: n.uraian, jenis: n.jenis, nota: n,
      pajak: n.baris.filter((b) => /^terima/i.test(b.akun)).reduce((s, b) => s + b.terima, 0) }
  })
}

/** Catatan manual → per nomor bukti */
function arusJurnal(jurnal) {
  const grup = new Map()
  ;(jurnal?.baris || []).forEach((b, i) => {
    const k = b.bukti ? normalBukti(b.bukti) : `j${i}`
    if (!grup.has(k)) grup.set(k, { id: 'j' + i, sumber: 'jurnal', tanggal: b.lunas || b.tanggal, bukti: b.bukti ? normalBukti(b.bukti) : '', nilai: 0, arah: b.masuk ? 'K' : 'D', uraian: b.uraian, baris: [] })
    const g = grup.get(k)
    g.nilai += b.masuk || b.keluar
    g.baris.push(b)
  })
  return [...grup.values()].map((g) => ({ ...g, jenis: g.arah === 'K' ? 'dana' : 'belanja' }))
}

/* ---------------- Pencocokan umum ---------------- */

const ADMIN = [2500, 2900, 6500, 5000]
const ABAI = new Set('BIAYA BAYAR UNTUK DALAM KEGIATAN PEMBAYARAN BULAN SEKOLAH TAHUN DENGAN PADA YANG DARI ATAU NEGERI MAKASSAR TRANSFER BANK PERSER PERSERO INDONESIA ADMIN JASA'.split(' '))
const kata = (t) => new Set(String(t || '').toUpperCase().replace(/[^A-Z0-9 ]+/g, ' ').split(/\s+/).filter((w) => w.length >= 4 && !ABAI.has(w) && !/^\d+$/.test(w)))
const teksArus = (x) => [x.label, x.uraian, ...(x.penerima || []), ...(x.baris || []).map((b) => b.uraian), x.nota ? x.nota.uraian : ''].join(' ')
function mirip(a, b) { const A = a._kata || (a._kata = kata(teksArus(a))); const B = b._kata || (b._kata = kata(teksArus(b))); let n = 0; for (const w of A) if (B.has(w)) n++; return n }

/** Bagian himpunan (indeks) dari daftar nilai yang jumlahnya = target (n kecil) */
function subsetJumlah(nilai, target, maks = 18) {
  const n = Math.min(nilai.length, maks)
  const memo = new Map([[0, []]])
  for (let i = 0; i < n; i++) {
    for (const [s, idx] of [...memo]) {
      const t = s + nilai[i]
      if (t <= target && !memo.has(t)) memo.set(t, [...idx, i])
    }
    if (memo.has(target)) return memo.get(target)
  }
  return null
}

/**
 * Cocokkan dua daftar arus { id, tanggal, arah, nilai } (A = acuan, mis. rekening koran).
 * Hasil: { pasangan:[{ a:[...], b:[...], status, hari, selisih }], sisaA, sisaB }
 * status: cocok | beda_tanggal | gabungan | beda_nominal
 * Bila item A punya .pecahan (mis. satu nomor CMS berisi beberapa penerima) dan belum berpasangan, dicoba lagi per pecahan.
 */
/** Sidik transaksi: kunci tetap (tidak bergantung urutan baris) untuk pasangan manual & penolakan pasangan */
export function sidik(x) {
  const u = (t) => String(t || '').replace(/\s+/g, ' ').trim().slice(0, 24)
  if (x.sumber === 'koran') return `k|${x.tanggal}|${x.arah}|${x.nilai}|${x.ref || u(x.uraian)}|${u((x.penerima || []).join(','))}`
  if (x.sumber === 'simakda') return `s|${x.tanggal}|${x.nota?.no ?? ''}|${x.nilai}`
  if (x.sumber === 'jurnal') return `j|${x.tanggal}|${x.bukti || u(x.uraian)}|${x.nilai}`
  return `a|${x.tanggal}|${x.bukti || u(x.uraian)}|${x.nilai}${x.potongan || !x.bukti ? '|' + u(x.uraian) : ''}`
}
export const kunciPasangan = (a, b) => `${[...a].sort().join('+')}>${[...b].sort().join('+')}`

/**
 * paksa: [{ a:[sidik], b:[sidik], catatan }] — pasangan manual dari pengguna (diproses lebih dulu)
 * tolak: [{ a:[sidik], b:[sidik] }] — pasangan otomatis yang ditolak pengguna (tidak akan dibentuk lagi)
 */
export function cocokkan(A, B, { batasHari = 45, toleransiNominal = 0.1, paksa = [], tolak = [] } = {}) {
  const sisaA = new Set(A.filter((x) => x.nilai))
  const sisaB = new Set(B.filter((x) => x.nilai))
  const pasangan = []
  const ditolak = new Set(tolak.map((t) => kunciPasangan(t.a, t.b)))
  const ambil = (a, b, status, ekstra) => {
    if (status !== 'manual' && ditolak.size && ditolak.has(kunciPasangan(a.map(sidik), b.map(sidik)))) return false
    a.forEach((x) => sisaA.delete(x)); b.forEach((x) => sisaB.delete(x))
    pasangan.push({ a, b, status: status === 'gabungan' || a[0].tanggal === b[0].tanggal || status !== 'cocok' ? status : 'beda_tanggal', hari: hariAntara(b[0].tanggal, a[0].tanggal), selisih: b.reduce((s, x) => s + x.nilai, 0) - a.reduce((s, x) => s + x.nilai, 0), ...ekstra })
    return true
  }
  // 0. pasangan manual: cari tiap sidik di sisa (termasuk pecahan dari gabungan satu nomor CMS / satu bukti)
  const manualGagal = []
  const cari = (S, sd) => { for (const x of S) if (sidik(x) === sd) return { x }; for (const x of S) { const p = x.pecahan?.find((y) => sidik(y) === sd); if (p) return { x: p, induk: x } } return null }
  const pecah = (S, induk) => { if (induk && S.has(induk)) { S.delete(induk); induk.pecahan.forEach((y) => S.add(y)) } }
  paksa.forEach((m) => {
    const ta = (m.a || []).map((sd) => cari(sisaA, sd)), tb = (m.b || []).map((sd) => cari(sisaB, sd))
    if (!ta.length || !tb.length || ta.some((x) => !x) || tb.some((x) => !x)) { manualGagal.push(m); return }
    ta.forEach((t) => pecah(sisaA, t.induk)); tb.forEach((t) => pecah(sisaB, t.induk))
    ambil(ta.map((t) => t.x), tb.map((t) => t.x), 'manual', { manual: m })
  })
  const jarak = (x, y) => Math.abs(hariAntara(x.tanggal, y.tanggal))
  const samaNilai = (hari, syaratMirip) => {
    const kandidat = []
    for (const a of sisaA) for (const b of sisaB) if (a.arah === b.arah && a.nilai === b.nilai) { const h = jarak(a, b), m = mirip(a, b); if (h <= hari && (!syaratMirip || m > 0)) kandidat.push({ a, b, skor: h * 100 - m * 30 }) }
    kandidat.sort((x, y) => x.skor - y.skor).forEach(({ a, b }) => { if (sisaA.has(a) && sisaB.has(b)) ambil([a], [b], 'beda_tanggal') })
  }
  // gabungan: satu transfer = beberapa bukti (atau sebaliknya); calon yang mirip & tanggal terdekat diutamakan
  const gabung = (P, Q, balik, hari, wajibMirip, selisihBoleh = [0]) => {
    for (const q of [...Q]) {
      if (!Q.has(q)) continue
      const semua = [...P].filter((p) => p.arah === q.arah && jarak(p, q) <= hari && p.nilai < q.nilai && (!wajibMirip || mirip(p, q) > 0))
        .sort((x, y) => jarak(x, q) - jarak(y, q) || mirip(q, y) - mirip(q, x))
      if (semua.length < 2) continue
      // lapis: (tanggal sama & mirip) → (tanggal sama) → (mirip) → (semua); selisih admin hanya untuk dua lapis pertama
      // selisih biaya admin hanya untuk gabungan kecil (≤ 4 bukti) atau tanggal sama
      const lapis = [[semua.filter((p) => mirip(p, q) > 0 && jarak(p, q) === 0), selisihBoleh, 12], [semua.filter((p) => jarak(p, q) === 0), selisihBoleh, 12], [semua.filter((p) => mirip(p, q) > 0), selisihBoleh, 4], [semua, selisihBoleh, 4]]
      let selesai = false
      for (const [calon, bolehD, maksAdmin] of lapis) {
        if (selesai || calon.length < 2) continue
        for (const d of bolehD) {
          const idx = subsetJumlah(calon.map((c) => c.nilai), q.nilai - d)
          if (idx && idx.length > 1 && idx.length <= (d ? maksAdmin : 12)) { const pilih = idx.map((i) => calon[i]); if (balik ? ambil([q], pilih, 'gabungan') : ambil(pilih, [q], 'gabungan')) { selesai = true; break } }
        }
      }
    }
  }
  const SELISIH = [0, ...ADMIN, ...ADMIN.map((x) => -x)]
  const putaran = () => {
    // 1. tanggal & nilai sama
    for (const a of [...sisaA]) { const b = [...sisaB].filter((x) => x.arah === a.arah && x.nilai === a.nilai && x.tanggal === a.tanggal).sort((x, y) => mirip(a, y) - mirip(a, x))[0]; if (b) ambil([a], [b], 'cocok') }
    // 2. nilai sama, beda ≤ 7 hari & uraian mirip
    samaNilai(7, true)
    // 3. gabungan ±3 hari (boleh selisih biaya admin)
    gabung(sisaA, sisaB, false, 3, false, SELISIH); gabung(sisaB, sisaA, true, 3, false, SELISIH)
    // 4. nilai sama, beda tanggal ≤ batasHari
    samaNilai(batasHari, false)
    // 5. nilai sedikit berbeda: ±3 hari (≤10%), ≤ batasHari bila mirip & selisih kecil, ≤31 hari bila selisih = biaya admin
    const dekat = []
    for (const a of sisaA) for (const b of sisaB) {
      if (a.arah !== b.arah) continue
      const h = jarak(a, b), d = Math.abs(a.nilai - b.nilai), m = mirip(a, b)
      if ((h <= 3 && d <= Math.max(10000, a.nilai * toleransiNominal)) || (h <= batasHari && d <= 10000 && m > 0) || (h <= 31 && ADMIN.includes(d))) dekat.push({ a, b, skor: h * 1e9 + d - m })
    }
    dekat.sort((x, y) => x.skor - y.skor).forEach(({ a, b }) => { if (sisaA.has(a) && sisaB.has(b)) ambil([a], [b], 'beda_nominal') })
    // 6. gabungan berjauhan (uraian mirip), jendela makin lebar
    for (const hari of [7, 15, 31, 60]) { gabung(sisaA, sisaB, false, hari, true); gabung(sisaB, sisaA, true, hari, true) }
    // 7. nilai sama, beda tanggal ≤ 90 hari bila uraian mirip (mis. langganan dibayar beberapa bulan kemudian)
    samaNilai(90, true)
  }
  putaran()
  // pecah gabungan yang belum berpasangan (satu nomor CMS / satu bukti berisi beberapa baris), lalu ulangi
  let ada = false
  ;[sisaA, sisaB].forEach((S) => [...S].filter((x) => x.pecahan?.length).forEach((x) => { S.delete(x); x.pecahan.forEach((p) => S.add(p)); ada = true }))
  if (ada) putaran()
  // terakhir: pada satu tanggal hanya tersisa satu transaksi di masing-masing sisi → pasangan beda nilai
  const perTgl = (S) => { const m = new Map(); S.forEach((x) => { const k = x.tanggal + x.arah; m.set(k, [...(m.get(k) || []), x]) }); return m }
  const tA = perTgl(sisaA), tB = perTgl(sisaB)
  for (const [k, xa] of tA) { const xb = tB.get(k); if (xa.length === 1 && xb?.length === 1 && Math.abs(xa[0].nilai - xb[0].nilai) <= Math.max(xa[0].nilai, xb[0].nilai) * 0.5) ambil(xa, xb, 'beda_nominal') }
  return { pasangan, sisaA: [...sisaA], sisaB: [...sisaB], manualGagal }
}

/* ---------------- Periode ---------------- */

/** Bulan yang benar-benar dicakup dokumen (ada transaksi selain saldo/dana), urut */
export function bulanDokumen(arus) {
  // Baris yang tanggalnya tidak terbaca dilewati: bulan kosong pernah membuat penghitungan ini berputar tanpa henti
  const b = [...new Set(arus.filter((x) => x.jenis !== 'dana' && x.jenis !== 'saldo').map((x) => bulanDari(x.tanggal)))].filter((x) => /^\d{4}-(0[1-9]|1[0-2])$/.test(x)).sort()
  if (!b.length) return []
  const urut = (ym) => Number(ym.slice(0, 4)) * 12 + Number(ym.slice(5, 7)) - 1
  const awal = urut(b[0]), akhir = urut(b.at(-1))
  if (akhir - awal > 24) return b // ada tahun yang salah baca: jangan isi bulan di antaranya
  // isi bulan kosong di antara bulan pertama & terakhir
  return Array.from({ length: akhir - awal + 1 }, (_, i) => `${Math.floor((awal + i) / 12)}-${String(((awal + i) % 12) + 1).padStart(2, '0')}`)
}
const dalam = (bulan) => (x) => bulan.includes(bulanDari(x.tanggal))

/* ---------------- Rekonsiliasi lengkap ---------------- */

/**
 * dok: { koran, arkas, simakda, jurnal, rkas } (hasil pembaca; boleh sebagian)
 * pilihBulan: ['2026-01', …] atau null (semua bulan yang dicakup bersama)
 * Hasil: { bulan, saldo:[...], pasang:{ koranArkas, arkasSimakda, koranJurnal, arkasJurnal }, rkas, temuan:[...] }
 */
export function rekonsiliasi(dok, pilihBulan = null, atur = {}) {
  const temuan = []
  const opsi = (k) => ({ paksa: (atur.manual || []).filter((m) => m.pasangan === k), tolak: (atur.tolak || []).filter((m) => m.pasangan === k) })
  const tambah = (t) => temuan.push({ tingkat: 'periksa', ...t })
  const K = dok.koran ? arusKoran(dok.koran) : null
  const AA = dok.arkas ? arusArkas(dok.arkas) : null
  const A = AA?.arus || null
  const S = dok.simakda ? arusSimakda(dok.simakda) : null
  const J = dok.jurnal ? arusJurnal(dok.jurnal) : null
  const cakup = { koran: K ? bulanDokumen(K) : [], arkas: A ? bulanDokumen(A) : [], simakda: S ? bulanDokumen(S) : [], jurnal: J ? bulanDokumen(J) : [] }
  const semuaBulan = [...new Set(Object.values(cakup).flat())].sort()
  const bulan = (pilihBulan?.length ? pilihBulan : semuaBulan).filter((b) => semuaBulan.includes(b))
  const irisan = (x, y) => bulan.filter((b) => cakup[x].includes(b) && cakup[y].includes(b))

  /* --- 1. Saldo akhir per bulan --- */
  const saldo = bulan.map((b) => {
    const akhir = akhirBulan(b)
    const terakhir = (arr, f) => { let v = null; for (const x of arr) if (x.tanggal <= akhir) v = f(x); return v }
    const sKoran = dok.koran && cakup.koran.includes(b) ? terakhir(dok.koran.mutasi, (m) => m.saldo) ?? dok.koran.saldo_awal : null
    const sArkas = dok.arkas && cakup.arkas.includes(b) ? terakhir(dok.arkas.baris, (x) => x.saldo) : null
    let sSimakda = null, pajakSimakda = 0
    if (dok.simakda && cakup.simakda.includes(b)) {
      let s = dok.simakda.saldo_awal
      dok.simakda.nota.forEach((n) => { if (n.tanggal <= akhir) { s = n.saldo ?? s; n.baris.forEach((x) => { if (/^terima/i.test(x.akun)) pajakSimakda += x.terima; if (/^setor/i.test(x.akun)) pajakSimakda -= x.keluar }) } })
      sSimakda = s
    }
    // catatan manual: baris yang tanggalnya mundur jauh (salah ketik bulan) diabaikan agar saldo akhir bulan tidak meleset
    let sJurnal = null
    if (dok.jurnal && cakup.jurnal.includes(b)) {
      let maks = ''
      for (const x of dok.jurnal.baris) {
        const t = x.lunas || x.tanggal
        if (!t) continue
        if (maks && t < maks && hariAntara(maks, t) > 7) continue
        if (t > maks) maks = t
        if (t <= akhir) sJurnal = x.saldo
      }
    }
    const r = { bulan: b, koran: sKoran, arkas: sArkas, simakda: sSimakda, simakda_bank: sSimakda == null ? null : sSimakda - pajakSimakda, pajak_simakda: pajakSimakda, jurnal: sJurnal }
    if (sKoran != null && sArkas != null && sKoran !== sArkas) tambah({ tingkat: 'penting', pasangan: 'koran-arkas', kategori: 'saldo', tanggal: akhir, nilai: sArkas - sKoran, pesan: `Saldo akhir ${namaBulan(b)}: ARKAS ${rp(sArkas)}, rekening koran ${rp(sKoran)} (selisih ${rp(sArkas - sKoran)}).`, saran: 'Cari transaksi yang belum/berlebih dicatat di ARKAS pada bulan ini (lihat daftar di bawah).' })
    if (r.simakda_bank != null && sArkas != null && r.simakda_bank !== sArkas) tambah({ tingkat: 'penting', pasangan: 'arkas-simakda', kategori: 'saldo', tanggal: akhir, nilai: r.simakda_bank - sArkas, pesan: `Saldo akhir ${namaBulan(b)}: SIMAKDA (tanpa saldo pajak ${rp(pajakSimakda)}) ${rp(r.simakda_bank)}, ARKAS ${rp(sArkas)}.`, saran: 'Samakan transaksi SIMAKDA dengan BKU ARKAS bulan ini.' })
    if (sJurnal != null && sKoran != null && sJurnal !== sKoran) tambah({ tingkat: 'info', pasangan: 'koran-jurnal', kategori: 'saldo', tanggal: akhir, nilai: sJurnal - sKoran, pesan: `Saldo akhir ${namaBulan(b)} di catatan manual ${rp(sJurnal)}, rekening koran ${rp(sKoran)}.`, saran: 'Perbaiki saldo/transaksi catatan manual.' })
    return r
  })

  const pasang = {}
  const ringkas = (h) => ({ cocok: h.pasangan.filter((p) => p.status === 'cocok').length, beda: h.pasangan.filter((p) => p.status !== 'cocok').length, sisaA: h.sisaA.length, sisaB: h.sisaB.length })

  /* --- 2. Rekening koran ↔ ARKAS --- */
  const labelA = (x) => x.bukti ? `${x.bukti}${x.potongan ? ` (${x.uraian.slice(0, 35)})` : ''}` : x.uraian.slice(0, 40)
  const statusKoran = new Map() // id arus ARKAS → { tanggal, nilai } menurut rekening koran
  if (K && A) {
    const bl = irisan('koran', 'arkas')
    const h = cocokkan(K.filter(dalam(bl)), A.filter(dalam(bl)), opsi('koranArkas'))
    pasang.koranArkas = { bulan: bl, ...h, ringkas: ringkas(h) }
    // Biaya admin yang di ARKAS dicatat sekaligus (mis. akhir bulan), padahal di bank terpotong per transaksi
    const dipakai = new Set()
    const adminLepas = new Set()
    h.sisaB.filter((a) => /admin/i.test(a.uraian)).forEach((adm) => {
      const calon = h.pasangan.filter((p) => !dipakai.has(p) && p.selisih < 0 && ADMIN.includes(-p.selisih) && (bulanDari(p.a[0].tanggal) === bulanDari(adm.tanggal) || bulanDari(p.b[0].tanggal) === bulanDari(adm.tanggal)))
      let idx = subsetJumlah(calon.map((p) => -p.selisih), adm.nilai, 40)
      const totalCalon = calon.reduce((t, p) => t - p.selisih, 0)
      if (!idx && calon.length && totalCalon < adm.nilai && ADMIN.some((x) => adm.nilai % x === 0)) idx = calon.map((_, k) => k)
      if (!idx) return
      const pilih = idx.map((k) => calon[k])
      const sisaAdm = adm.nilai - pilih.reduce((t, p) => t - p.selisih, 0)
      pilih.forEach((p) => dipakai.add(p)); adminLepas.add(adm)
      tambah({ tingkat: 'penting', pasangan: 'koran-arkas', kategori: 'admin', tanggal: adm.tanggal, nilai: adm.nilai,
        pesan: `Biaya admin ${adm.bukti} ${rp(adm.nilai)} dicatat sekaligus tanggal ${tglPendek(adm.tanggal)}, padahal di rekening koran terpotong per transaksi: ${pilih.map((p) => `${p.b.map(labelA).join('+')} ${tglPendek(p.a[0].tanggal)} (${rp(-p.selisih)})`).join(', ')}${sisaAdm ? `; sisa ${rp(sisaAdm)} belum ketemu transaksinya` : ''}.`,
        saran: `Di ARKAS, hapus ${adm.bukti} lalu tambahkan baris "Biaya Admin Transfer Bank" pada masing-masing bukti di tanggal transfernya.`, rincian: pilih })
    })
    h.pasangan.forEach((p) => {
      p.b.forEach((b) => statusKoran.set(b.id, { tanggal: p.a[0].tanggal, nilai: p.a.reduce((s, x) => s + x.nilai, 0), status: p.status }))
      if (dipakai.has(p)) return
      const beda = p.b.filter((b) => b.tanggal !== p.a[0].tanggal)
      if (p.status !== 'beda_nominal' && beda.length) tambah({ pasangan: 'koran-arkas', kategori: 'tanggal', tanggal: p.a[0].tanggal, nilai: p.a.reduce((s, x) => s + x.nilai, 0),
        pesan: `${beda.map(labelA).join(', ')} ${rp(beda.reduce((s, x) => s + x.nilai, 0))}: tanggal ARKAS ${[...new Set(beda.map((x) => tglPendek(x.tanggal)))].join('/')}, rekening koran ${tglPendek(p.a[0].tanggal)}${p.a.length > 1 ? ` (${p.a.length} transfer)` : ''}.`,
        saran: `Ubah tanggal di ARKAS menjadi ${tglPendek(p.a[0].tanggal)} (BKU mengikuti rekening koran).`, ref: p })
      if (p.status === 'beda_nominal' || (['gabungan', 'manual'].includes(p.status) && p.selisih)) tambah({ tingkat: 'penting', pasangan: 'koran-arkas', kategori: 'nominal', tanggal: p.a[0].tanggal, nilai: p.selisih,
        pesan: `${p.b.map(labelA).join(' + ')} (${tglPendek(p.b[0].tanggal)}): ARKAS ${rp(p.b.reduce((s, x) => s + x.nilai, 0))}, rekening koran ${tglPendek(p.a[0].tanggal)} ${rp(p.a.reduce((s, x) => s + x.nilai, 0))} (selisih ${rp(p.selisih)}).`,
        saran: ADMIN.includes(-p.selisih) ? 'Tambahkan biaya admin transfer pada bukti ini di ARKAS (tanggal sesuai rekening koran).' : 'Samakan nilai di ARKAS dengan rekening koran.', ref: p })
    })
    h.sisaA.forEach((k) => tambah({ tingkat: 'penting', pasangan: 'koran-arkas', kategori: 'tidak_ada_arkas', tanggal: k.tanggal, nilai: k.nilai, pesan: `Rekening koran ${tglPendek(k.tanggal)} ${k.arah === 'D' ? 'keluar' : 'masuk'} ${rp(k.nilai)} — ${k.label.slice(0, 90)} — tidak ditemukan di ARKAS.`, saran: k.jenis === 'retur' ? 'Dana retur: catat penerimaan kembali di ARKAS atau ulangi transfer.' : `Input transaksi ini di BKU ARKAS ${namaBulan(bulanDari(k.tanggal))} dengan tanggal ${tglPendek(k.tanggal)}.`, ref: k }))
    h.sisaB.filter((a) => !adminLepas.has(a)).forEach((a) => tambah({ tingkat: 'penting', pasangan: 'koran-arkas', kategori: 'tidak_ada_koran', tanggal: a.tanggal, nilai: a.nilai, pesan: `ARKAS ${labelA(a)} ${tglPendek(a.tanggal)} ${rp(a.nilai)}${a.potongan ? '' : ` — ${a.uraian.slice(0, 60)}`} — tidak ada di rekening koran.`, saran: a.jenis === 'pajak' ? 'Pastikan setoran pajak benar-benar dibayar dari rekening BOS pada tanggal tsb.' : 'Periksa nilai/tanggal (mungkin dibayar di tanggal lain atau digabung dengan transfer lain); hapus bila tidak terjadi di bank.', ref: a }))
  }
  // Untuk temuan SIMAKDA: apakah SIMAKDA sudah sama dengan rekening koran?
  const sesuaiKoran = (aItems, s) => aItems.every((a) => { const k = statusKoran.get(a.id) || (a.pecahan || []).map((x) => statusKoran.get(x.id)).find(Boolean); return k && k.tanggal === s.tanggal })
  const nilaiKoran = (aItems) => aItems.reduce((t, a) => { const k = statusKoran.get(a.id); return k ? k.nilai : t }, null)

  /* --- 3. ARKAS ↔ SIMAKDA (belanja bruto per bukti, dana, setor pajak) --- */
  if (A && S) {
    const bl = irisan('arkas', 'simakda')
    const bruto = A.filter(dalam(bl)).filter((x) => x.jenis !== 'pajak').map((x) => ({ ...x, nilai: x.jenis === 'dana' ? x.nilai : (x.bruto ?? x.nilai) - (x.baris || []).filter((b) => b.jenis === 'pajak_setor').reduce((s, b) => s + b.keluar, 0) }))
    const nota = S.filter(dalam(bl)).filter((x) => x.jenis !== 'pajak_setor')
    const h = cocokkan(bruto, nota, opsi('arkasSimakda'))
    pasang.arkasSimakda = { bulan: bl, ...h, ringkas: ringkas(h) }
    const noS = (b) => b.map((x) => x.nota.no).join(', ')
    h.pasangan.forEach((p) => {
      const nS = p.b.reduce((s, x) => s + x.nilai, 0), nA = p.a.reduce((s, x) => s + x.nilai, 0)
      if (p.status !== 'beda_nominal' && p.b.some((x) => x.tanggal !== p.a[0].tanggal)) {
        const ikutBank = sesuaiKoran(p.a, p.b[0])
        tambah({ tingkat: ikutBank ? 'info' : 'periksa', pasangan: 'arkas-simakda', kategori: 'tanggal', tanggal: p.a[0].tanggal, nilai: nA,
          pesan: `SIMAKDA no. ${noS(p.b)} ${rp(nS)}: tanggal ${tglPendek(p.b[0].tanggal)}, ARKAS ${p.a.map(labelA).join('+')} ${tglPendek(p.a[0].tanggal)}.`,
          saran: ikutBank ? 'Tanggal SIMAKDA sudah sesuai rekening koran — yang perlu diperbaiki tanggal di ARKAS.' : `Ubah tanggal di SIMAKDA menjadi ${tglPendek(p.a[0].tanggal)}.`, ref: p })
      }
      if (p.status === 'beda_nominal' || (['gabungan', 'manual'].includes(p.status) && p.selisih)) {
        const ikutBank = nilaiKoran(p.a) === nS
        tambah({ tingkat: ikutBank ? 'info' : 'penting', pasangan: 'arkas-simakda', kategori: 'nominal', tanggal: p.a[0].tanggal, nilai: p.selisih,
          pesan: `SIMAKDA no. ${noS(p.b)} ${rp(nS)} vs ARKAS ${p.a.map(labelA).join('+')} ${rp(nA)} (selisih ${rp(p.selisih)}).`,
          saran: ikutBank ? 'Nilai SIMAKDA sudah sama dengan rekening koran — perbaiki nilai di ARKAS.' : 'Samakan nilai belanja di SIMAKDA dengan ARKAS.', ref: p })
      }
      if (p.a.length === 1 && p.b.length === 1 && p.a[0].baris) {
        const katA = komposisiArkas(p.a[0].baris), katS = komposisiSimakda(p.b[0].nota)
        const beda = Object.keys({ ...katA, ...katS }).filter((k) => k !== 'Barang & Jasa' && (katA[k] || 0) !== (katS[k] || 0))
        if (beda.length) tambah({ pasangan: 'arkas-simakda', kategori: 'akun', tanggal: p.a[0].tanggal, nilai: p.a[0].nilai, pesan: `${labelA(p.a[0])} (${tglPendek(p.a[0].tanggal)}): rincian akun berbeda — ARKAS ${teksKomposisi(katA)}; SIMAKDA ${teksKomposisi(katS)}.`, saran: 'Sesuaikan akun belanja modal di SIMAKDA dengan kode rekening ARKAS (5.2.xx = belanja modal).', ref: p })
      }
    })
    h.sisaA.forEach((a) => tambah({ tingkat: /admin/i.test(a.uraian) ? 'info' : 'penting', pasangan: 'arkas-simakda', kategori: 'tidak_ada_simakda', tanggal: a.tanggal, nilai: a.nilai, pesan: `ARKAS ${labelA(a)} ${tglPendek(a.tanggal)} ${rp(a.nilai)}${a.potongan ? '' : ` — ${a.uraian.slice(0, 60)}`} — belum ada di SIMAKDA.`, saran: /admin/i.test(a.uraian) ? 'Biaya admin ini di SIMAKDA sudah termasuk dalam nilai tiap nota — rapikan pencatatan admin di ARKAS.' : `Input di SIMAKDA tanggal ${tglPendek(a.tanggal)}.`, ref: a }))
    h.sisaB.forEach((s) => tambah({ tingkat: 'penting', pasangan: 'arkas-simakda', kategori: 'tidak_ada_arkas', tanggal: s.tanggal, nilai: s.nilai, pesan: `SIMAKDA no. ${s.nota.no} ${tglPendek(s.tanggal)} ${rp(s.nilai)} — ${s.uraian.slice(0, 70)} — tidak ada di ARKAS.`, saran: 'Periksa: hapus/perbaiki di SIMAKDA bila tidak ada di ARKAS.', ref: s }))
    // Pajak per bulan: total terima & setor
    bl.forEach((b) => {
      const pa = (dok.arkas.baris || []).filter((x) => bulanDari(x.tanggal) === b)
      const ps = (dok.simakda.nota || []).filter((x) => bulanDari(x.tanggal) === b).flatMap((n) => n.baris)
      const tA = pa.filter((x) => x.jenis === 'pajak_terima').reduce((s, x) => s + x.terima, 0)
      const sA = pa.filter((x) => x.jenis === 'pajak_setor').reduce((s, x) => s + x.keluar, 0)
      const tS = ps.filter((x) => /^terima/i.test(x.akun)).reduce((s, x) => s + x.terima, 0)
      const sS = ps.filter((x) => /^setor/i.test(x.akun)).reduce((s, x) => s + x.keluar, 0)
      if (tA !== tS || sA !== sS) tambah({ pasangan: 'arkas-simakda', kategori: 'pajak', tanggal: akhirBulan(b), nilai: (tS - sS) - (tA - sA), pesan: `Pajak ${namaBulan(b)}: ARKAS pungut ${rp(tA)} / setor ${rp(sA)}; SIMAKDA pungut ${rp(tS)} / setor ${rp(sS)}.`, saran: 'Samakan pencatatan pungut & setor pajak (PPN, PPh 21, PPh 23) di kedua aplikasi.' })
    })
  }

  /* --- 4. Catatan manual ↔ rekening koran --- */
  if (J && K) {
    const bl = irisan('koran', 'jurnal')
    const h = cocokkan(K.filter(dalam(bl)), J.filter(dalam(bl)), opsi('koranJurnal'))
    pasang.koranJurnal = { bulan: bl, ...h, ringkas: ringkas(h) }
    const kelompok = (kategori, isi, pesan, saran) => { if (isi.length) tambah({ tingkat: 'info', pasangan: 'koran-jurnal', kategori, nilai: isi.reduce((s, x) => s + x.nilai, 0), pesan, saran, rincian: isi }) }
    const bedaTgl = h.pasangan.filter((p) => p.b.some((x) => x.tanggal !== p.a[0].tanggal)).map((p) => ({ tanggal: p.a[0].tanggal, nilai: p.a.reduce((s, x) => s + x.nilai, 0), teks: `${p.b.map((x) => x.bukti).join(', ')}: lunas ${tglPendek(p.b[0].tanggal)} → bank ${tglPendek(p.a[0].tanggal)}` }))
    kelompok('tanggal', bedaTgl, `${bedaTgl.length} catatan manual tanggal lunasnya berbeda dengan tanggal di rekening koran.`, 'Bila kolom "Lunas Bayar" dimaksudkan sebagai tanggal bank, samakan dengan rekening koran.')
    const bedaNom = h.pasangan.filter((p) => p.selisih).map((p) => ({ tanggal: p.a[0].tanggal, nilai: p.selisih, teks: `${p.b.map((x) => x.bukti).join(', ')} ${rp(p.b.reduce((s, x) => s + x.nilai, 0))} vs bank ${rp(p.a.reduce((s, x) => s + x.nilai, 0))}` }))
    kelompok('nominal', bedaNom, `${bedaNom.length} catatan manual nilainya berbeda dengan rekening koran.`, 'Periksa nilai di catatan manual.')
    kelompok('tidak_ada_jurnal', h.sisaA.map((k) => ({ tanggal: k.tanggal, nilai: k.nilai, teks: `${tglPendek(k.tanggal)} ${rp(k.nilai)} — ${k.label.slice(0, 80)}` })), `${h.sisaA.length} transaksi rekening koran tidak ditemukan di catatan manual.`, 'Tambahkan ke catatan manual.')
    kelompok('tidak_ada_koran', h.sisaB.map((j) => ({ tanggal: j.tanggal, nilai: j.nilai, teks: `${j.bukti} ${tglPendek(j.tanggal)} ${rp(j.nilai)} — ${j.uraian.slice(0, 70)}` })), `${h.sisaB.length} catatan manual tidak ditemukan di rekening koran.`, 'Periksa nilai/tanggal lunas di catatan manual.')
  }
  if (dok.jurnal) {
    const mundur = []
    dok.jurnal.baris.forEach((b, i) => { const p = dok.jurnal.baris[i - 1]; if (p?.lunas && b.lunas && b.lunas < p.lunas && hariAntara(p.lunas, b.lunas) > 7) mundur.push({ tanggal: b.lunas, nilai: b.keluar || b.masuk, teks: `${b.bukti || 'baris'} lunas ${tglPendek(b.lunas)} sesudah ${p.bukti || ''} ${tglPendek(p.lunas)}` }) })
    if (mundur.length) tambah({ pasangan: 'jurnal', kategori: 'tanggal', pesan: `${mundur.length} baris catatan manual tanggal lunasnya mundur jauh dari baris sebelumnya — kemungkinan salah ketik bulan, mis. ${mundur[0].teks}.`, saran: 'Periksa tanggal lunas pada baris tersebut.', rincian: mundur })
  }

  Object.entries(pasang).forEach(([k, h]) => (h.manualGagal || []).forEach((m) => tambah({ tingkat: 'info', pasangan: { koranArkas: 'koran-arkas', arkasSimakda: 'arkas-simakda', koranJurnal: 'koran-jurnal' }[k], kategori: 'manual', pesan: `Pasangan manual "${m.catatan || m.a.concat(m.b).map((x) => x.split('|').slice(1, 4).join(' ')).join(' ↔ ')}" tidak berlaku lagi karena transaksinya sudah berubah/tidak ada (mungkin sudah diperbaiki).`, saran: 'Hapus pasangan manual ini di tab Pencocokan bila tidak diperlukan lagi.', manual: m })))

  /* --- 5. Pemeriksaan dalam dokumen --- */
  if (dok.arkas) {
    if (dok.arkas.draft) tambah({ tingkat: 'info', pasangan: 'arkas', kategori: 'dokumen', pesan: 'BKU ARKAS yang diunggah masih bertanda "Draft".', saran: 'Gunakan BKU final setelah tutup buku/pengesahan untuk laporan resmi.' })
    const luar = (dok.arkas.baris || []).filter((b) => b.jenis !== 'saldo' && !cakup.arkas.includes(bulanDari(b.tanggal)))
    luar.forEach((b) => tambah({ tingkat: 'info', pasangan: 'arkas', kategori: 'dokumen', tanggal: b.tanggal, nilai: b.terima || b.keluar, pesan: `BKU ARKAS memuat ${b.uraian} tanggal ${tglPendek(b.tanggal)} di luar bulan belanja dokumen (${cakup.arkas[0] ? namaBulan(cakup.arkas[0]) : ''}–${cakup.arkas.at(-1) ? namaBulan(cakup.arkas.at(-1)) : ''}).`, saran: 'Pastikan periode cetak BKU sudah benar.' }))
    const nol = (dok.arkas.baris || []).filter((b) => ['pajak_terima', 'pajak_setor'].includes(b.jenis) && !b.terima && !b.keluar)
    if (nol.length) tambah({ pasangan: 'arkas', kategori: 'pajak', tanggal: nol[0].tanggal, pesan: `${nol.length} baris pajak di ARKAS bernilai 0, mis. "${nol[0].uraian.slice(0, 70)}" (${tglPendek(nol[0].tanggal)}).`, saran: 'Isi nilai pajak yang dipungut/disetor, atau hapus bila memang tidak ada pajak.' })
    const ganda = new Map()
    ;(dok.arkas.baris || []).filter((b) => b.bukti).forEach((b) => { const s = ganda.get(b.bukti) || new Set(); s.add(b.tanggal); ganda.set(b.bukti, s) })
    for (const [bk, s] of ganda) if (s.size > 1) tambah({ pasangan: 'arkas', kategori: 'dokumen', pesan: `Nomor bukti ${bk} dipakai pada ${s.size} tanggal berbeda (${[...s].map(tglPendek).join(', ')}).`, saran: 'Satu nomor bukti untuk satu transaksi/tanggal.' })
    ;(dok.arkas.peringatan || []).forEach((p) => tambah({ tingkat: 'info', pasangan: 'arkas', kategori: 'baca', pesan: p }))
    if (AA.pajakTertahan.length) tambah({ tingkat: 'info', pasangan: 'arkas', kategori: 'pajak', pesan: `${AA.pajakTertahan.length} pungutan pajak di ARKAS belum terlihat setorannya pada tanggal yang sama (total ${rp(AA.pajakTertahan.reduce((s, b) => s + b.terima, 0))}).`, saran: 'Pastikan sudah disetor dan dicatat "Setor Pajak" di ARKAS.' })
  }
  if (dok.simakda) (dok.simakda.peringatan || []).forEach((p) => tambah({ tingkat: 'info', pasangan: 'simakda', kategori: 'baca', pesan: p }))
  if (dok.jurnal?.peringatan?.length) tambah({ pasangan: 'jurnal', kategori: 'saldo', pesan: `${dok.jurnal.peringatan.length} baris catatan manual kolom saldonya tidak sesuai hitungan, mis. ${dok.jurnal.peringatan[0].replace(/^Catatan /, '')}`, saran: 'Periksa rumus kolom saldo di catatan manual.', rincian: dok.jurnal.peringatan.map((t) => ({ teks: t })) })
  if (dok.koran) (dok.koran.peringatan || []).filter((p) => !/Saldo awal tertulis/.test(p)).forEach((p) => tambah({ tingkat: 'info', pasangan: 'koran', kategori: 'baca', pesan: p }))
  if (dok.arkas?.ttd?.length && dok.simakda?.ttd?.length) {
    const [ksA, bdA] = dok.arkas.ttd, [ksS, bdS] = dok.simakda.ttd
    if (bdA && bdS && bdA !== bdS) tambah({ pasangan: 'arkas-simakda', kategori: 'dokumen', pesan: `NIP Bendahara berbeda: ARKAS ${bdA}, SIMAKDA ${bdS}.`, saran: 'Perbaiki NIP pada profil pengguna/penandatangan di aplikasi yang salah.' })
    if (ksA && ksS && ksA !== ksS) tambah({ pasangan: 'arkas-simakda', kategori: 'dokumen', pesan: `NIP Kepala Sekolah berbeda: ARKAS ${ksA}, SIMAKDA ${ksS}.`, saran: 'Perbaiki NIP penandatangan.' })
  }

  /* --- 6. Realisasi ARKAS ↔ pagu RKAS --- */
  let rkas = null
  if (dok.rkas && dok.arkas) rkas = bandingRkas(dok.rkas, dok.arkas, bulan, tambah)

  /* --- 7. Rekap pembelian barang milik daerah ↔ belanja modal ARKAS & SIMAKDA --- */
  let bmd = null
  if (dok.bmd && (dok.arkas || dok.simakda)) bmd = bandingBmd(dok.bmd, dok.arkas, dok.simakda, tambah)

  /* --- 8. Rekap barang ARKAS (BHM/BHP) ↔ BKU ARKAS, rekap BMD SIMAKDA & belanja modal SIBOS --- */
  let barang = null, objek = null
  const pakai = (d) => { if (!d || !pilihBulan?.length) return d; const b = d.bulan.filter((x) => pilihBulan.includes(x)); return b.length ? { ...d, bulan: b, baris: d.baris.filter((x) => b.includes(x.tanggal.slice(0, 7))) } : null }
  if (dok.bhm || dok.bhp) {
    barang = bandingBarang({ bhm: pakai(dok.bhm), bhp: pakai(dok.bhp), arkas: dok.arkas, bmd: dok.bmd }, dok.sibosBarang || null, tambah)
  }
  /* --- 9. Buku pembantu rincian objek ↔ BKU ARKAS --- */
  if (dok.objek) objek = bandingObjek(pakai(dok.objek), dok.arkas, tambah)

  temuan.forEach((t) => { t.kunci = kunciTemuan(t) })
  const urutTingkat = { penting: 0, periksa: 1, info: 2 }
  temuan.sort((a, b) => urutTingkat[a.tingkat] - urutTingkat[b.tingkat] || String(a.tanggal || '').localeCompare(String(b.tanggal || '')))
  return { bulan, cakup, saldo, pasang, rkas, bmd, barang, objek, temuan, pajakTertahanArkas: AA?.pajakTertahan || [], arus: { koran: K, arkas: A, simakda: S, jurnal: J } }
}

/* ---------------- Komposisi akun ---------------- */
const katRek = (kode) => (/^5\.2\.02/.test(kode) ? 'Modal Peralatan & Mesin' : /^5\.2\.05/.test(kode) ? 'Modal Aset Tetap Lainnya' : /^5\.2\.03/.test(kode) ? 'Modal Gedung & Bangunan' : /^5\.2/.test(kode) ? 'Modal lainnya' : 'Barang & Jasa')
const katAkun = (akun) => (/Peralatan dan Mesin/i.test(akun) ? 'Modal Peralatan & Mesin' : /Aset Tetap Lain/i.test(akun) ? 'Modal Aset Tetap Lainnya' : /Gedung/i.test(akun) ? 'Modal Gedung & Bangunan' : /Modal/i.test(akun) ? 'Modal lainnya' : 'Barang & Jasa')
function komposisiArkas(baris) { const k = {}; baris.filter((b) => b.keluar && b.jenis !== 'pajak_setor').forEach((b) => { const n = katRek(b.rekening); k[n] = (k[n] || 0) + b.keluar }); return k }
function komposisiSimakda(nota) { const k = {}; nota.baris.filter((b) => /^belanja/i.test(b.akun)).forEach((b) => { const n = katAkun(b.akun); k[n] = (k[n] || 0) + b.keluar }); return k }
const teksKomposisi = (k) => Object.entries(k).map(([n, v]) => `${n} ${rp(v)}`).join(', ') || '-'

/* ---------------- RKAS ---------------- */
/** rkas: { uraian:[{ kode_kegiatan, kode_rekening, uraian, jumlah, tahap1, tahap2 }] } */
function bandingRkas(rkas, arkas, bulan, tambah = () => {}) {
  const akhir = bulan.length ? akhirBulan(bulan.at(-1)) : '9999-12-31'
  const tahap2 = akhir.slice(5, 7) > '06'
  const pagu = new Map()
  ;(rkas.uraian || []).forEach((u) => {
    const k = `${u.kode_kegiatan}|${u.kode_rekening}`
    const p = pagu.get(k) || { kegiatan: u.kode_kegiatan, rekening: u.kode_rekening, uraian: [], tahap1: 0, tahap2: 0, jumlah: 0 }
    p.uraian.push(u.uraian); p.tahap1 += Number(u.tahap1) || 0; p.tahap2 += Number(u.tahap2) || 0; p.jumlah += Number(u.jumlah) || 0
    pagu.set(k, p)
  })
  const real = new Map()
  ;(arkas.baris || []).filter((b) => b.tanggal <= akhir && b.keluar && ['belanja', 'admin'].includes(b.jenis) && b.rekening).forEach((b) => {
    const k = `${b.kegiatan}|${b.rekening}`
    const r = real.get(k) || { kegiatan: b.kegiatan, rekening: b.rekening, uraian: b.uraian, nilai: 0, bukti: new Set() }
    r.nilai += b.keluar; r.bukti.add(b.bukti)
    real.set(k, r)
  })
  const baris = []
  for (const [k, r] of real) {
    const p = pagu.get(k)
    const batas = p ? (tahap2 ? p.tahap1 + p.tahap2 : p.tahap1) : 0
    const status = !p ? 'tidak_ada' : r.nilai > batas ? 'lebih' : 'aman'
    baris.push({ ...r, bukti: [...r.bukti], pagu: p?.jumlah || 0, batas, sisa: batas - r.nilai, status, uraian_rkas: p?.uraian.join('; ') || '' })
    if (status === 'tidak_ada') tambah({ tingkat: 'penting', pasangan: 'arkas-rkas', kategori: 'rkas', nilai: r.nilai, pesan: `Belanja ${r.kegiatan} / ${r.rekening} (${r.uraian.slice(0, 50)}) ${rp(r.nilai)} tidak ada di RKAS.`, saran: 'Tambahkan uraian lewat pergeseran/perubahan RKAS, atau perbaiki kode kegiatan/rekening di BKU.' })
    else if (status === 'lebih') tambah({ tingkat: 'penting', pasangan: 'arkas-rkas', kategori: 'rkas', nilai: r.nilai - batas, pesan: `Realisasi ${r.kegiatan} / ${r.rekening} (${r.uraian.slice(0, 50)}) ${rp(r.nilai)} melebihi anggaran ${tahap2 ? 'tahap 1+2' : 'tahap 1'} ${rp(batas)}.`, saran: 'Lakukan pergeseran anggaran atau periksa salah kode rekening.' })
  }
  return { baris: baris.sort((a, b) => (a.status === b.status ? a.kegiatan.localeCompare(b.kegiatan) : a.status === 'aman' ? 1 : -1)), tahap: tahap2 ? '1+2' : '1' }
}

/* ---------------- Bantuan tampilan ---------------- */
/** Kunci stabil sebuah temuan (untuk tanda "sudah diperbaiki") */
function kunciTemuan(t) {
  const teks = [t.pasangan, t.kategori, t.tanggal || '', t.nilai || 0, t.pesan].join('|')
  let h = 5381
  for (let i = 0; i < teks.length; i++) h = ((h << 5) + h + teks.charCodeAt(i)) >>> 0
  return h.toString(36)
}

const teksArusTampil = (x) => (x.sumber === 'koran' ? x.label : x.sumber === 'simakda' ? `No. ${x.nota.no} · ${x.uraian}` : `${x.bukti ? x.bukti + ' · ' : ''}${x.uraian}`)

/** Hasil cocokkan → baris tabel berdampingan, urut tanggal */
export function barisPasangan(h) {
  if (!h) return []
  const jumlah = (arr) => arr.reduce((s, x) => s + x.nilai, 0)
  const rows = h.pasangan.map((p) => ({ status: p.status, tglA: p.a[0].tanggal, teksA: p.a.map(teksArusTampil).join(' + '), nilaiA: jumlah(p.a), nA: p.a.length,
    tglB: p.b[0].tanggal, teksB: p.b.map(teksArusTampil).join(' + '), nilaiB: jumlah(p.b), nB: p.b.length, selisih: p.selisih, hari: p.hari, sidikA: p.a.map(sidik), sidikB: p.b.map(sidik), manual: p.manual || null }))
  h.sisaA.forEach((a) => rows.push({ status: 'hanya_a', tglA: a.tanggal, teksA: teksArusTampil(a), nilaiA: a.nilai, nA: 1, tglB: null, teksB: '', nilaiB: null, selisih: -a.nilai, sidikA: [sidik(a)], sidikB: [], arah: a.arah }))
  h.sisaB.forEach((b) => rows.push({ status: 'hanya_b', tglA: null, teksA: '', nilaiA: null, tglB: b.tanggal, teksB: teksArusTampil(b), nilaiB: b.nilai, nB: 1, selisih: b.nilai, sidikA: [], sidikB: [sidik(b)], arah: b.arah }))
  return rows.sort((x, y) => String(x.tglA || x.tglB).localeCompare(String(y.tglA || y.tglB)))
}

/* ---------------- Barang milik daerah ---------------- */
/** bmd: hasil bacaBmd. Membandingkan total per jenis belanja modal & tiap barang dengan baris belanja modal ARKAS (kode 5.2.x) dan akun modal SIMAKDA */
function bandingBmd(bmd, arkas, simakda, tambah = () => {}) {
  const dari = bmd.periode?.dari || '0000-00-00', sampai = bmd.periode?.sampai || '9999-12-31'
  const dlm = (t) => t >= dari && t <= sampai
  const modalA = (arkas?.baris || []).filter((b) => dlm(b.tanggal) && b.keluar && b.jenis === 'belanja' && /^5\.2/.test(b.rekening))
  const modalS = (simakda?.nota || []).filter((n) => dlm(n.tanggal)).flatMap((n) => n.baris.filter((b) => /^belanja modal/i.test(b.akun)).map((b) => ({ ...b, tanggal: n.tanggal, no: n.no })))
  const kat = new Map()
  const ke = (n) => { if (!kat.has(n)) kat.set(n, { nama: n, bmd: 0, arkas: arkas ? 0 : null, simakda: simakda ? 0 : null }); return kat.get(n) }
  bmd.kelompok.forEach((k) => { ke(katAkun(k.akun)).bmd += k.total })
  modalA.forEach((b) => { ke(katRek(b.rekening)).arkas += b.keluar })
  modalS.forEach((b) => { ke(katAkun(b.akun)).simakda += b.keluar })
  const periode = `${tglPendek(dari)} s.d. ${tglPendek(sampai)}`
  for (const k of kat.values()) {
    if (k.arkas != null && k.arkas !== k.bmd) tambah({ tingkat: 'penting', pasangan: 'bmd', kategori: 'bmd', nilai: k.bmd - k.arkas, pesan: `${k.nama} (${periode}): rekap BMD ${rp(k.bmd)}, belanja modal di ARKAS ${rp(k.arkas)}.`, saran: 'Samakan daftar barang di rekap BMD dengan belanja modal ARKAS (cek kode rekening 5.2.xx).' })
    if (k.simakda != null && k.simakda !== k.bmd) tambah({ tingkat: 'penting', pasangan: 'bmd', kategori: 'bmd', nilai: k.bmd - k.simakda, pesan: `${k.nama} (${periode}): rekap BMD ${rp(k.bmd)}, akun belanja modal di BKU SIMAKDA ${rp(k.simakda)}.`, saran: 'Periksa akun belanja modal pada nota SIMAKDA.' })
  }
  // per barang: jumlah sama dalam jenis belanja yang sama
  const sisa = modalA.map((b) => ({ ...b, kat: katRek(b.rekening) }))
  const barang = bmd.kelompok.flatMap((k) => k.barang.map((x) => ({ ...x, kat: katAkun(k.akun) })))
  barang.forEach((x) => {
    let i = sisa.findIndex((b) => b.kat === x.kat && b.keluar === x.jumlah)
    if (i < 0) i = sisa.findIndex((b) => b.keluar === x.jumlah)
    if (i >= 0) { x.arkas = sisa[i]; x.status = sisa[i].kat === x.kat ? 'cocok' : 'beda_akun'; sisa.splice(i, 1) } else x.status = arkas ? 'tidak_ada' : 'tanpa_arkas'
    if (x.unit && x.harga && x.unit * x.harga !== x.jumlah) tambah({ pasangan: 'bmd', kategori: 'bmd', nilai: x.jumlah, pesan: `Rekap BMD "${x.nama}": ${x.unit} × ${rp(x.harga)} ≠ ${rp(x.jumlah)}.`, saran: 'Perbaiki jumlah unit/harga satuan barang.' })
  })
  barang.filter((x) => x.status === 'beda_akun').forEach((x) => tambah({ pasangan: 'bmd', kategori: 'bmd', nilai: x.jumlah, pesan: `"${x.nama}" ${rp(x.jumlah)}: di rekap BMD tercatat ${x.kat}, di ARKAS kode ${x.arkas.rekening} (${x.arkas.kat}).`, saran: 'Samakan jenis belanja modal.' }))
  const tidak = barang.filter((x) => x.status === 'tidak_ada')
  if (tidak.length) tambah({ tingkat: 'penting', pasangan: 'bmd', kategori: 'bmd', nilai: tidak.reduce((s, x) => s + x.jumlah, 0), pesan: `${tidak.length} barang di rekap BMD tidak ditemukan nilainya pada baris belanja modal ARKAS, mis. "${tidak[0].nama}" ${rp(tidak[0].jumlah)}.`, saran: 'Periksa nilai/rincian barang, atau barang dicatat dengan kode belanja barang/jasa di ARKAS.', rincian: tidak.map((x) => ({ teks: `${x.nama} — ${x.unit} × ${rp(x.harga)} = ${rp(x.jumlah)}` })) })
  if (sisa.length) tambah({ tingkat: 'penting', pasangan: 'bmd', kategori: 'bmd', nilai: sisa.reduce((s, b) => s + b.keluar, 0), pesan: `${sisa.length} baris belanja modal di ARKAS belum ada di rekap BMD, mis. ${sisa[0].bukti} "${sisa[0].uraian.slice(0, 50)}" ${rp(sisa[0].keluar)} (${tglPendek(sisa[0].tanggal)}).`, saran: 'Tambahkan barang tersebut ke rekap pembelian BMD di SIMAKDA.', rincian: sisa.map((b) => ({ teks: `${tglPendek(b.tanggal)} ${b.bukti} ${b.rekening} — ${b.uraian} ${rp(b.keluar)}` })) })
  return { periode: { dari, sampai }, kategori: [...kat.values()], barang, sisaArkas: sisa, total: bmd.total }
}

/* ---------------- Panduan perbaikan BKU ARKAS per bulan ---------------- */
/**
 * Daftar langkah agar BKU ARKAS bulan `bulan` (yyyy-mm) sama dengan rekening koran.
 * Hasil: { bulan, baris:[{ kunci, aksi: ok|tanggal|nilai|admin|tambah|hapus|pindah, tglBank, uraianBank, nilaiBank, arkas:[{bukti,tanggal,nilai,uraian}], langkah }], saldoBank, saldoArkas, ringkas }
 */
export function panduanArkas(hasil, bulan) {
  const h = hasil?.pasang?.koranArkas
  if (!h) return null
  const bl = (t) => bulanDari(t)
  const ar = (x) => ({ bukti: x.bukti || '', tanggal: x.tanggal, nilai: x.nilai, uraian: x.uraian })
  const baris = []
  const adminGabung = new Map((hasil.temuan || []).filter((t) => t.kategori === 'admin').map((t) => [t.pesan.match(/admin (\S+)/)?.[1], t]))
  h.pasangan.forEach((p) => {
    const tglBank = p.a[0].tanggal
    const bulanArkas = [...new Set(p.b.map((x) => bl(x.tanggal)))]
    if (bl(tglBank) !== bulan && !bulanArkas.includes(bulan)) return
    const nilaiBank = p.a.reduce((s, x) => s + x.nilai, 0)
    const nilaiArkas = p.b.reduce((s, x) => s + x.nilai, 0)
    const bukti = [...new Set(p.b.map((x) => x.bukti || x.uraian.slice(0, 25)))].join(', ')
    const langkah = []
    let aksi = 'ok'
    if (bl(tglBank) !== bulan) { aksi = 'pindah'; langkah.push(`Pindahkan ${bukti} ke BKU ${namaBulan(bl(tglBank))} dengan tanggal ${tglPendek(tglBank)} (di bank terjadi bulan itu).`) }
    else {
      const bedaTgl = p.b.filter((x) => x.tanggal !== tglBank)
      if (bedaTgl.length) { aksi = 'tanggal'; langkah.push(`Ubah tanggal ${[...new Set(bedaTgl.map((x) => x.bukti || 'baris'))].join(', ')} dari ${[...new Set(bedaTgl.map((x) => tglPendek(x.tanggal)))].join('/')} menjadi ${tglPendek(tglBank)}${bulanArkas.some((b) => b !== bulan) ? ` (pindahkan dari BKU ${bulanArkas.filter((b) => b !== bulan).map(namaBulan).join(', ')})` : ''}.`) }
      const sel = nilaiBank - nilaiArkas
      if (sel) {
        if (ADMIN.includes(sel)) { aksi = aksi === 'ok' ? 'admin' : aksi; langkah.push(`Tambahkan baris "Biaya Admin Transfer Bank" ${rp(sel)} pada ${p.b[0].bukti || 'bukti ini'} tanggal ${tglPendek(tglBank)}.`) }
        else { aksi = 'nilai'; langkah.push(`Ubah nilai ${bukti}: ${rp(nilaiArkas)} → ${rp(nilaiBank)} (selisih ${rp(sel)}).`) }
      }
    }
    if (aksi === 'ok') langkah.push('Sudah sesuai.')
    baris.push({ kunci: 'pa:' + kunciTemuan({ pasangan: 'pa', kategori: aksi, tanggal: tglBank, nilai: nilaiBank, pesan: bukti }), aksi, arah: p.a[0].arah, bulanBank: bl(tglBank), tglBank, uraianBank: p.a.map((x) => x.label).join(' + '), nilaiBank, nBank: p.a.length, arkas: p.b.map(ar), langkah })
  })
  h.sisaA.filter((k) => bl(k.tanggal) === bulan).forEach((k) => baris.push({ kunci: 'pa:' + kunciTemuan({ pasangan: 'pa', kategori: 'tambah', tanggal: k.tanggal, nilai: k.nilai, pesan: k.label }), aksi: 'tambah', arah: k.arah, tglBank: k.tanggal, uraianBank: k.label, nilaiBank: k.nilai, nBank: 1, arkas: [],
    langkah: [`Input transaksi baru di BKU ARKAS tanggal ${tglPendek(k.tanggal)} ${k.arah === 'D' ? 'pengeluaran' : 'penerimaan'} ${rp(k.nilai)}${k.jenis === 'retur' ? ' (dana retur)' : ''}.`] }))
  h.sisaB.filter((a) => bl(a.tanggal) === bulan).forEach((a) => {
    const adm = /admin/i.test(a.uraian) && adminGabung.get(a.bukti)
    baris.push({ kunci: 'pa:' + kunciTemuan({ pasangan: 'pa', kategori: 'hapus', tanggal: a.tanggal, nilai: a.nilai, pesan: `${a.bukti}${a.uraian}` }), aksi: 'hapus', arah: a.arah, tglBank: null, uraianBank: '', nilaiBank: null, nBank: 0, arkas: [ar(a)],
      langkah: [adm ? `Hapus ${a.bukti} (biaya admin gabungan ${rp(a.nilai)}) — biaya admin dicatat per transaksi pada baris lain.` : `Tidak ada di rekening koran: periksa ${a.bukti || 'baris'} ${tglPendek(a.tanggal)} ${rp(a.nilai)}; hapus atau perbaiki bila transaksi tidak terjadi di bank.`] })
  })
  baris.sort((x, y) => String(x.tglBank || x.arkas[0]?.tanggal).localeCompare(String(y.tglBank || y.arkas[0]?.tanggal)))
  const s = (hasil.saldo || []).find((x) => x.bulan === bulan)
  const n = (k) => baris.filter((x) => x.aksi === k).length
  return { bulan, baris, saldoBank: s?.koran ?? null, saldoArkas: s?.arkas ?? null, ringkas: { ok: n('ok'), ubah: baris.length - n('ok') } }
}

/** Bahan Berita Acara Rekonsiliasi Bank satu bulan: saldo akhir bank vs BKU ARKAS dan rincian penyebab selisih (kumulatif s.d. akhir bulan) */
export function bahanBaRekon(hasil, bulan) {
  const s = (hasil?.saldo || []).find((x) => x.bulan === bulan) || {}
  const h = hasil?.pasang?.koranArkas
  const E = akhirBulan(bulan), awal = `${bulan}-01`
  const tanda = (arah) => (arah === 'K' ? -1 : 1)
  const rinci = []
  const tambah = (ket, nilai, tgl) => { if (nilai) rinci.push({ ket, nilai, bawaan: tgl < awal }) }
  if (h) {
    h.sisaA.filter((k) => k.tanggal <= E).forEach((k) => tambah(`Transaksi bank ${tglPendek(k.tanggal)} belum tercatat di BKU: ${k.label.slice(0, 70)}`, tanda(k.arah) * k.nilai, k.tanggal))
    h.sisaB.filter((a) => a.tanggal <= E).forEach((a) => tambah(`Tercatat di BKU ${tglPendek(a.tanggal)} tetapi tidak ada di rekening koran: ${a.bukti ? a.bukti + ' ' : ''}${a.uraian.slice(0, 55)}`, -tanda(a.arah) * a.nilai, a.tanggal))
    h.pasangan.forEach((p) => {
      const tB = p.a[0].tanggal
      const nB = tB <= E ? p.a.reduce((t, x) => t + x.nilai, 0) : 0
      const masuk = p.b.filter((x) => x.tanggal <= E)
      const nA = masuk.reduce((t, x) => t + x.nilai, 0)
      const d = tanda(p.a[0].arah) * (nB - nA)
      if (!d) return
      const bk = [...new Set(p.b.map((x) => x.bukti || x.uraian.slice(0, 20)))].join(', ')
      const tA = p.b.map((x) => x.tanggal).sort()
      const ket = tB > E ? `${bk} dicatat di BKU ${tglPendek(tA[0])}, di bank baru ${tglPendek(tB)}`
        : masuk.length < p.b.length ? `Transaksi bank ${tglPendek(tB)} (${bk}) baru dicatat di BKU ${tglPendek(tA.at(-1))}`
          : `Selisih nilai ${bk} (bank ${tglPendek(tB)}): BKU ${rp(nA)}, bank ${rp(nB)}`
      tambah(ket, d, [tB, ...tA].sort()[0])
    })
  }
  ;(hasil?.pajakTertahanArkas || []).filter((b) => b.tanggal <= E).forEach((b) => tambah(`Pungutan pajak di BKU ${tglPendek(b.tanggal)} (${b.uraian.slice(0, 50)}) yang dicatat terpisah dari bukti belanjanya`, b.terima, b.tanggal))
  rinci.sort((a, b) => Number(b.bawaan) - Number(a.bawaan))
  const selisih = s.koran != null && s.arkas != null ? s.arkas - s.koran : null
  const terjelaskan = rinci.reduce((t, x) => t + x.nilai, 0)
  return { bulan, saldoBank: s.koran ?? null, saldoArkas: s.arkas ?? null, saldoSimakda: s.simakda ?? null, pajakSimakda: s.pajak_simakda || 0, selisih, rinci, terjelaskan, sisa: selisih == null ? null : selisih - terjelaskan }
}
