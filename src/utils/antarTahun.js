// Perbandingan rencana & realisasi Dana BOSP antar tahun anggaran, per SNP atau per komponen Juknis.
// Rencana  : RKAS versi berlaku (atau versi terakhir) tiap tahun di SIBOS.
// Realisasi: belanja Lunas di SIBOS; untuk tahun sebelum SIBOS dipakai (2024, 2025) diambil dari
//            impor BKU/realisasi ARKAS (per kode kegiatan) atau isian manual per SNP/komponen.
// Modul murni (tanpa DOM/database).
import { KODE_KOMPONEN, KOMPONEN_ARKAS, WARNA_SNP } from '@/config/kodeArkas'
import { NAMA_SNP } from './belanja'

const dua = (k) => String(k || '').padStart(2, '0')
// Belanja yang belum tertaut RKAS (tanpa kode kegiatan) dikumpulkan di kode '-' supaya total realisasi tetap utuh
const kodeSnp = (kode) => { const a = String(kode || '').split('.')[0]; return a === '-' ? '-' : a ? dua(a) : '' }
const kodeKomponen = (kode) => { const a = String(kode || '').split('.')[1]; return kode === '-' ? '-' : a ? dua(a) : '' }

export const KELOMPOK = {
  snp: {
    judul: 'Standar Nasional Pendidikan', singkat: 'SNP', kunci: kodeSnp,
    daftar: Object.entries(NAMA_SNP).map(([kode, nama]) => ({ kode, nama, huruf: String(Number(kode)), warna: WARNA_SNP[kode] || '#64748b' })),
  },
  komponen: {
    judul: 'Komponen Penggunaan Dana', singkat: 'Komponen', kunci: kodeKomponen,
    daftar: KODE_KOMPONEN.map((kode) => { const k = KOMPONEN_ARKAS[kode]; return { kode, nama: k.nama, huruf: k.huruf, warna: k.warna } }),
  },
}

/** Disimpan sebagai larik [{kode, jumlah}] (penggabungan dokumen tidak bisa menghapus kunci objek) */
export const keObjek = (x) => (Array.isArray(x) ? Object.fromEntries(x.map((e) => [e.kode, Number(e.jumlah) || 0])) : { ...(x || {}) })
export const keLarik = (o) => Object.entries(o || {}).filter(([, n]) => Number(n)).map(([kode, jumlah]) => ({ kode, jumlah: Number(jumlah) }))

const tambah = (peta, k, n) => { if (!k) return; peta[k] = (peta[k] || 0) + (Number(n) || 0) }

/** { kode_kegiatan: jumlah } → { snp:{}, komponen:{} } */
function kelompokkanKegiatan(perKegiatan = {}) {
  const snp = {}, komponen = {}
  Object.entries(perKegiatan).forEach(([kode, n]) => { tambah(snp, kodeSnp(kode), n); tambah(komponen, kodeKomponen(kode), n) })
  return { snp, komponen }
}

/**
 * Ringkas satu tahun.
 * uraian  : uraian RKAS versi terpilih (boleh kosong)
 * item    : item belanja Lunas tahun itu [{kode_kegiatan, jumlah}] (boleh kosong)
 * riwayat : data tersimpan sekolah/riwayat_<tahun> { realisasi_kegiatan, realisasi_manual:{snp,komponen}, rencana_manual:{snp,komponen}, sumber_realisasi }
 */
export function ringkasTahun({ tahun, uraian = [], item = [], riwayat = null, namaVersi = '' }) {
  const rKeg = {}
  uraian.forEach((u) => tambah(rKeg, u.kode_kegiatan, u.jumlah))
  let rencana = kelompokkanKegiatan(rKeg)
  let sumberRencana = uraian.length ? `RKAS ${namaVersi}`.trim() : ''
  const rm = { snp: keObjek(riwayat?.rencana_manual?.snp), komponen: keObjek(riwayat?.rencana_manual?.komponen) }
  if (!uraian.length && Object.values({ ...rm.snp, ...rm.komponen }).some(Boolean)) { rencana = rm; sumberRencana = 'Isian manual' }

  let realisasi = { snp: {}, komponen: {} }
  let sumberRealisasi = ''
  if (item.length) {
    const pKeg = {}
    item.forEach((i) => tambah(pKeg, i.kode_kegiatan || '-', i.jumlah))
    realisasi = kelompokkanKegiatan(pKeg)
    sumberRealisasi = 'Belanja lunas SIBOS'
  } else if (Object.keys(keObjek(riwayat?.realisasi_kegiatan)).length) {
    realisasi = kelompokkanKegiatan(keObjek(riwayat.realisasi_kegiatan))
    sumberRealisasi = riwayat.sumber_realisasi || 'Impor ARKAS'
  } else if (riwayat?.realisasi_manual) {
    realisasi = { snp: keObjek(riwayat.realisasi_manual.snp), komponen: keObjek(riwayat.realisasi_manual.komponen) }
    if (Object.values({ ...realisasi.snp, ...realisasi.komponen }).some(Boolean)) sumberRealisasi = 'Isian manual'
  }
  const jml = (o) => Object.values(o).reduce((s, n) => s + (Number(n) || 0), 0)
  return {
    tahun: Number(tahun), rencana, realisasi, sumberRencana, sumberRealisasi,
    totalRencana: Math.max(jml(rencana.snp), jml(rencana.komponen)),
    totalRealisasi: Math.max(jml(realisasi.snp), jml(realisasi.komponen)),
  }
}

const pct = (a, b) => (b ? (a / b) * 100 : null)
/** Perubahan dari tahun sebelumnya (%) — null bila tahun lalu 0/kosong */
const naikTurun = (kini, lalu) => (lalu ? ((kini - lalu) / lalu) * 100 : null)

/**
 * Tabel perbandingan: baris per SNP/komponen, kolom per tahun.
 * Hasil: { baris: [{kode,nama,huruf,warna, tahun:{[t]:{r,p,serap,dR,dP}}}], total: {[t]:{r,p,serap,dR,dP}} }
 */
export function bandingkan(ringkasan = [], mode = 'snp') {
  const K = KELOMPOK[mode]
  const urut = [...ringkasan].sort((a, b) => a.tahun - b.tahun)
  const kodeAda = new Set(urut.flatMap((x) => [...Object.keys(x.rencana[mode]), ...Object.keys(x.realisasi[mode])]))
  const daftar = [...K.daftar, ...[...kodeAda].filter((k) => !K.daftar.some((d) => d.kode === k)).map((kode) => ({ kode, nama: kode === '-' ? 'Belum tertaut RKAS' : `${K.singkat} ${kode}`, huruf: '-', warna: '#94a3b8' }))]
  const sel = (r, p, rl, pl) => ({ r, p, serap: pct(p, r), dR: naikTurun(r, rl), dP: naikTurun(p, pl) })
  const baris = daftar.map((d) => {
    const tahun = {}
    urut.forEach((x, i) => {
      const r = x.rencana[mode][d.kode] || 0, p = x.realisasi[mode][d.kode] || 0
      const lalu = urut[i - 1]
      tahun[x.tahun] = sel(r, p, lalu ? lalu.rencana[mode][d.kode] || 0 : 0, lalu ? lalu.realisasi[mode][d.kode] || 0 : 0)
    })
    return { ...d, tahun }
  }).filter((b) => Object.values(b.tahun).some((v) => v.r || v.p))
  const total = {}
  urut.forEach((x, i) => {
    const jr = Object.values(x.rencana[mode]).reduce((s, n) => s + n, 0), jp = Object.values(x.realisasi[mode]).reduce((s, n) => s + n, 0)
    const l = urut[i - 1]
    const lr = l ? Object.values(l.rencana[mode]).reduce((s, n) => s + n, 0) : 0, lp = l ? Object.values(l.realisasi[mode]).reduce((s, n) => s + n, 0) : 0
    total[x.tahun] = sel(jr, jp, lr, lp)
  })
  // Porsi (% dari total tahun itu) untuk melihat pergeseran prioritas
  baris.forEach((b) => Object.entries(b.tahun).forEach(([t, v]) => { v.porsiR = pct(v.r, total[t].r); v.porsiP = pct(v.p, total[t].p) }))
  return { baris, total, tahun: urut.map((x) => x.tahun) }
}

/* ---------------- Impor realisasi dari Excel (BKU / realisasi ARKAS) ---------------- */

const RE_KODE = /^\s*(\d{1,2}\.\d{1,2}\.\d{1,2})\.?\s*$/
const angkaSel = (v) => {
  if (typeof v === 'number') return v
  const s = String(v ?? '').trim()
  if (!s) return 0
  const bersih = s.replace(/Rp\.?/i, '').replace(/\s/g, '')
  // 1.234.567,00 → 1234567 ; 1,234,567.00 → 1234567
  const n = /,\d{1,2}$/.test(bersih) ? bersih.replace(/\./g, '').replace(',', '.') : bersih.replace(/,/g, '')
  return Number(n) || 0
}

/**
 * Lembar Excel [{nama, baris:[[sel]]}] → { kegiatan: {kode: jumlah}, baris: n, kolom: 'judul kolom nilai' }
 * Mengenali kolom kode kegiatan (03.01.01) dan kolom nilai (Pengeluaran/Kredit/Realisasi/Jumlah).
 * Baris penerimaan/pajak/saldo dilewati.
 */
export function realisasiDariLembar(lembar) {
  let terbaik = null
  for (const l of lembar) {
    const b = l.baris
    const iJudul = b.findIndex((r) => r.some((c) => /kode/i.test(String(c))) && r.some((c) => /(pengeluaran|kredit|realisasi|jumlah|nilai)/i.test(String(c))))
    if (iJudul < 0) continue
    const judul = b[iJudul].map((c) => String(c || '').toLowerCase())
    // kolom kode: kolom yang paling banyak berisi pola kode kegiatan
    const hitung = judul.map((_, c) => b.slice(iJudul + 1).filter((r) => RE_KODE.test(String(r[c] ?? ''))).length)
    const cKode = hitung.indexOf(Math.max(...hitung))
    if (hitung[cKode] === 0) continue
    const cNilai = [/pengeluaran/, /kredit/, /realisasi/, /jumlah/, /nilai/].map((re) => judul.findIndex((j) => re.test(j))).find((i) => i >= 0)
    if (cNilai == null || cNilai < 0) continue
    const cUraian = judul.findIndex((j) => /uraian/.test(j))
    const kegiatan = {}
    let n = 0
    b.slice(iJudul + 1).forEach((r) => {
      const m = String(r[cKode] ?? '').match(RE_KODE)
      if (!m) return
      if (cUraian >= 0 && /^(terima|setor|saldo|penerimaan|pergeseran|bunga|pajak)/i.test(String(r[cUraian] || '').trim())) return
      const v = angkaSel(r[cNilai])
      if (!v) return
      const kode = m[1].split('.').map(dua).join('.')
      kegiatan[kode] = (kegiatan[kode] || 0) + v
      n++
    })
    if (n && (!terbaik || n > terbaik.baris)) terbaik = { kegiatan, baris: n, kolom: b[iJudul][cNilai], lembar: l.nama }
  }
  return terbaik
}
