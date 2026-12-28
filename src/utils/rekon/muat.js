// Membaca berkas dokumen rekonsiliasi di peramban: kenali jenisnya, baca, ringkas, dan gabungkan beberapa berkas sejenis
// (mis. BKU bulanan Januari–Juni). Pembacaan isi ada di baca.js (modul murni).
import { bacaBarangArkas } from './barang'
import { bacaObjekArkas } from './objek'
import { bacaBkuArkas, bacaBkuSimakda, bacaJurnal, bacaBmd, teksBaris, jenisBarisArkas, jenisNotaSimakda } from './baca'

export const JENIS_DOK = {
  koran: { judul: 'Rekening Koran', ket: 'Mutasi bank (CMS Bank Sulselbar) — acuan utama', ikon: 'Landmark', warna: 'sky' },
  arkas: { judul: 'BKU ARKAS', ket: 'Buku Kas Umum dari ARKAS (tahunan/bulanan)', ikon: 'BookOpenText', warna: 'amber' },
  simakda: { judul: 'BKU SIMAKDA', ket: 'Buku Kas Umum dari SIMAKDA', ikon: 'Building2', warna: 'emerald' },
  rkas: { judul: 'RKAS', ket: 'Kertas Kerja RKAS per Tahap (ARKAS)', ikon: 'ClipboardList', warna: 'violet' },
  bhm: { judul: 'Barang Modal (BHM)', ket: 'Rekapitulasi Barang Modal/Aset dari ARKAS', ikon: 'Boxes', warna: 'indigo' },
  bhp: { judul: 'Barang Habis Pakai (BHP)', ket: 'Rekapitulasi Barang Habis Pakai dari ARKAS', ikon: 'PackageSearch', warna: 'lime' },
  objek: { judul: 'Rincian Objek Belanja', ket: 'Buku Pembantu Rincian Objek dari ARKAS (sumber BNU)', ikon: 'NotebookTabs', warna: 'fuchsia' },
  bmd: { judul: 'Rekap BMD', ket: 'Rekapitulasi Pembelian Barang Milik Daerah (SIMAKDA)', ikon: 'Package', warna: 'teal' },
  jurnal: { judul: 'Catatan Manual', ket: 'Jurnal/catatan bendahara (ekspor PDF Google Sheets)', ikon: 'NotebookPen', warna: 'rose' },
}

/** Tebak jenis dokumen dari teks halaman pertama */
export function kenaliDokumen(teks) {
  const r = String(teks || '').replace(/\s+/g, '').toUpperCase() // tahan judul berhuruf renggang ("B U K U  K A S")
  if (/REKENINGKORAN/.test(r) && /SALDO/.test(r)) return 'koran'
  if (/KERTASKERJA/.test(r) && /RKAS|RENCANAKEGIATAN/.test(r)) return 'rkas'
  if (/REKAPITULASIREALISASIBELANJA/.test(r) && /BARANGMODAL/.test(r)) return 'bhm'
  if (/REKAPITULASIREALISASIBELANJA/.test(r) && /HABISPAKAI/.test(r)) return 'bhp'
  if (/REKAPITULASIPEMBELIANBARANG/.test(r)) return 'bmd'
  if (/BUKUPEMBANTURINCIANOBJEK/.test(r)) return 'objek'
  if (/BUKUKASUMUM/.test(r) && /(KODEKODE|KODEKEGIATAN|KEGIATANREKENING|NO\.BUKTI|NPSN)/.test(r)) return 'arkas'
  if (/BUKUKASUMUM/.test(r)) return 'simakda'
  if (/(LUNASBAYAR|PEMASUKAN)/.test(r) && /PENGELUARAN/.test(r)) return 'jurnal'
  return null
}

const akhirBulan = (ym) => `${ym}-${String(new Date(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)), 0).getDate()).padStart(2, '0')}`
const rentang = (tgl) => { const t = tgl.filter(Boolean).sort(); return t.length ? { dari: t[0], sampai: t.at(-1) } : { dari: null, sampai: null } }

/** Ringkasan satu hasil baca untuk ditampilkan di kartu dokumen */
export function ringkasDok(jenis, h) {
  if (!h) return null
  if (jenis === 'koran') return { ...rentang(h.mutasi.map((m) => m.tanggal)), baris: h.mutasi.length, saldo: h.saldo_akhir, peringatan: h.peringatan?.length || 0 }
  if (jenis === 'arkas') return { ...rentang(h.baris.filter((b) => b.jenis !== 'saldo').map((b) => b.tanggal)), baris: h.baris.length, saldo: h.saldo_akhir, peringatan: h.peringatan?.length || 0, draft: h.draft }
  if (jenis === 'simakda') return { ...rentang(h.nota.map((n) => n.tanggal)), baris: h.nota.length, saldo: h.saldo_akhir, peringatan: h.peringatan?.length || 0 }
  if (jenis === 'jurnal') return { ...rentang(h.baris.map((b) => b.lunas || b.tanggal)), baris: h.baris.length, saldo: h.saldo_akhir, peringatan: h.peringatan?.length || 0 }
  if (['bhm', 'bhp', 'objek'].includes(jenis)) { const b = [...(h.bulan || [])].sort(); return { dari: b.length ? `${b[0]}-01` : null, sampai: b.length ? akhirBulan(b.at(-1)) : null, baris: h.baris.length, saldo: h.total, peringatan: h.peringatan?.length || 0 } }
  if (jenis === 'bmd') return { dari: h.periode?.dari || null, sampai: h.periode?.sampai || null, baris: h.kelompok.reduce((s, k) => s + k.barang.length, 0), saldo: h.total, peringatan: 0 }
  if (jenis === 'rkas') return { dari: null, sampai: null, baris: h.uraian.length, saldo: h.total ?? h.uraian.reduce((s, u) => s + (Number(u.jumlah) || 0), 0), peringatan: h.galat?.length || 0 }
  return null
}

/** Baca satu berkas → { jenis, hasil } (jenis boleh dipaksa) */
export async function bacaDokumen(file, { jenis: paksa = null, kemajuan } = {}) {
  const pdf = /\.pdf$/i.test(file.name) || file.type === 'application/pdf'
  if (!pdf) {
    // rekening koran dari Excel/CSV tetap didukung
    if (paksa && paksa !== 'koran') throw new Error('Unggah dalam bentuk PDF.')
    const { bacaBerkasKoran, uraiKoran } = await import('@/utils/koran')
    const h = uraiKoran(await bacaBerkasKoran(file), new Date().getFullYear())
    if (!h.mutasi.length) throw new Error('Tidak ada mutasi yang terbaca dari berkas ini.')
    return { jenis: 'koran', hasil: h }
  }
  const { bacaItemPdf } = await import('@/utils/bacaPdf')
  const halaman = await bacaItemPdf(file, { kemajuan })
  const awal = teksBaris(halaman.slice(0, 2)).join('\n')
  const tebak = kenaliDokumen(awal)
  const jenis = paksa || tebak
  if (!jenis) throw new Error('Jenis dokumen tidak dikenali. Unggah lewat kartu dokumen yang sesuai.')
  let hasil
  if (jenis === 'koran') {
    const { uraiKoran } = await import('@/utils/koran')
    const tahun = Number((awal.match(/\/(20\d{2})/) || [])[1]) || new Date().getFullYear()
    hasil = uraiKoran(teksBaris(halaman), tahun)
    if (!hasil.mutasi.length) throw new Error('Mutasi rekening koran tidak terbaca.')
    hasil.no_rekening = (awal.match(/No\.?\s*Rekening\s*:\s*([\d.-]+)/i) || [])[1] || ''
    hasil.nama_rekening = ((awal.match(/Nama\s*:\s*(.+)/i) || [])[1] || '').trim()
  } else if (jenis === 'arkas') {
    hasil = bacaBkuArkas(halaman)
    if (!hasil.baris.length) throw new Error('Baris BKU ARKAS tidak terbaca.')
  } else if (jenis === 'simakda') {
    hasil = bacaBkuSimakda(halaman)
    if (!hasil.nota.length) throw new Error('Baris BKU SIMAKDA tidak terbaca.')
  } else if (jenis === 'jurnal') {
    hasil = bacaJurnal(halaman)
    if (!hasil.baris.length) throw new Error('Baris catatan tidak terbaca. Pastikan kolomnya: Lunas Bayar, Tanggal, Rekening, No. Bukti, Kegiatan, Pemasukan, Pengeluaran, Saldo.')
  } else if (jenis === 'bhm' || jenis === 'bhp') {
    hasil = bacaBarangArkas(halaman)
    if (!hasil.bulan.length) throw new Error('Bulan rekap barang ARKAS tidak terbaca.')
    if (paksa) hasil.jenis = paksa
  } else if (jenis === 'objek') {
    hasil = bacaObjekArkas(halaman)
    if (!hasil.baris.length || !hasil.bulan.length) throw new Error('Baris Buku Pembantu Rincian Objek tidak terbaca.')
  } else if (jenis === 'bmd') {
    hasil = bacaBmd(halaman)
    if (!hasil.kelompok.length) throw new Error('Daftar barang tidak terbaca dari Rekapitulasi Pembelian Barang.')
  } else if (jenis === 'rkas') {
    const { bacaTeksPdf, } = await import('@/utils/bacaPdf')
    const { uraiKertasKerjaTahap } = await import('@/utils/arkas')
    const { halaman: teks } = await bacaTeksPdf(file)
    const r = uraiKertasKerjaTahap(teks)
    if (!r.uraian.length) throw new Error('Uraian RKAS tidak terbaca. Gunakan "Kertas Kerja RKAS per Tahap" dari ARKAS.')
    hasil = { uraian: r.uraian.map((u) => ({ kode_kegiatan: u.kode_kegiatan, kode_rekening: u.kode_rekening, uraian: u.uraian, jumlah: u.jumlah, tahap1: u.tahap1, tahap2: u.tahap2 })), total: r.total, galat: r.galat }
  }
  return { jenis, hasil, tebakan: tebak }
}

/* ---------------- Penggabungan berkas sejenis ---------------- */
const BARIS = { koran: (h) => h.mutasi, arkas: (h) => h.baris.filter((b) => b.jenis !== 'saldo'), simakda: (h) => h.nota, jurnal: (h) => h.baris, bhm: (h) => h.baris, bhp: (h) => h.baris, objek: (h) => h.baris }
const tglBaris = (jenis, b) => (jenis === 'jurnal' ? b.lunas || b.tanggal : b.tanggal) || ''
const bulanBerkas = (jenis, h) => (Array.isArray(h.bulan) ? new Set(h.bulan) : new Set((BARIS[jenis]?.(h) || []).map((b) => tglBaris(jenis, b).slice(0, 7)).filter(Boolean)))
/** Prioritas berkas: BKU bulanan > tahunan/periode, lalu yang paling baru diunggah */
const prioritas = (h) => `${h.bulan_cetak ? 1 : 0}|${h._diunggah || ''}`

/**
 * Untuk tiap bulan, berkas mana yang dipakai. daftar: hasil baca (boleh berisi _id & _diunggah).
 * Hasil: Map(bulan → indeks berkas)
 */
function pilihBerkasPerBulan(jenis, daftar) {
  const per = new Map()
  daftar.forEach((h, i) => { if (!h || !BARIS[jenis]) return; bulanBerkas(jenis, h).forEach((b) => { const j = per.get(b); if (j == null || prioritas(h) > prioritas(daftar[j])) per.set(b, i) }) })
  return per
}

/** Peran tiap berkas: { [_id]: { dipakai:[bulan], diganti:[bulan] } } — untuk penanda "digantikan versi lebih baru" */
export function peranBerkas(jenis, daftar) {
  const per = pilihBerkasPerBulan(jenis, daftar)
  const hasil = {}
  daftar.forEach((h, i) => {
    if (!h) return
    const bln = [...bulanBerkas(jenis, h)].sort()
    hasil[h._id ?? i] = { dipakai: bln.filter((b) => per.get(b) === i), diganti: bln.filter((b) => per.get(b) !== i) }
  })
  return hasil
}

/** Rekap BMD per periode (mis. Semester I & II) disatukan; periode yang tumpang-tindih memakai unggahan terbaru */
function gabungBmd(ada) {
  const pakai = []
  ;[...ada].reverse().sort((a, b) => String(b._diunggah || '').localeCompare(String(a._diunggah || ''))).forEach((h) => {
    const p = h.periode
    if (!pakai.length || (p?.dari && p?.sampai && pakai.every((x) => x.periode?.sampai && (x.periode.sampai < p.dari || x.periode.dari > p.sampai)))) pakai.push(h)
  })
  if (pakai.length === 1) return pakai[0]
  const kel = new Map()
  pakai.sort((a, b) => a.periode.dari.localeCompare(b.periode.dari)).forEach((h) => h.kelompok.forEach((k) => { const x = kel.get(k.akun) || { ...k, total: 0, barang: [] }; x.total += k.total; x.barang = [...x.barang, ...k.barang]; kel.set(k.akun, x) }))
  return { ...pakai.at(-1), kelompok: [...kel.values()], total: pakai.reduce((s, h) => s + h.total, 0), periode: { dari: pakai[0].periode.dari, sampai: pakai.at(-1).periode.sampai } }
}

/** Gabungkan beberapa hasil baca sejenis: per bulan dipakai satu berkas (bulanan/terbaru), baris diurut tanggal */
export function gabungDok(jenis, daftar) {
  const ada = daftar.filter(Boolean)
  if (!ada.length) return null
  if (jenis === 'bmd') return gabungBmd(ada)
  if (ada.length === 1 || !BARIS[jenis]) return ada.at(-1) // rkas: pakai yang terakhir
  const per = pilihBerkasPerBulan(jenis, ada)
  const ambil = (h, i) => (BARIS[jenis](h) || []).filter((b) => per.get(tglBaris(jenis, b).slice(0, 7)) === i)
  const catatan = []
  // berkas versi lain untuk bulan yang sama dengan saldo akhir berbeda
  if (jenis === 'arkas' || jenis === 'simakda') {
    const saldoBulan = (h, b) => { const r = (BARIS[jenis](h) || []).filter((x) => x.tanggal.slice(0, 7) === b); return r.length ? (jenis === 'arkas' ? r.at(-1).saldo : r.at(-1).saldo ?? r.at(-1).baris?.at(-1)?.saldo) : null }
    for (const [b, i] of per) ada.forEach((h, k) => {
      if (k === i || !bulanBerkas(jenis, h).has(b)) return
      const x = saldoBulan(h, b), y = saldoBulan(ada[i], b)
      if (x != null && y != null && x !== y) catatan.push(`${jenis === 'arkas' ? 'BKU ARKAS' : 'BKU SIMAKDA'} ${b}: ada dua versi dengan saldo akhir berbeda (${x.toLocaleString('id-ID')} dan ${y.toLocaleString('id-ID')}) — dipakai ${ada[i].bulan_cetak ? 'BKU bulanan' : 'unggahan terbaru'}.`)
    })
  }
  const unik = (arr, kunci) => { const s = new Set(); return arr.filter((x) => { const k = kunci(x); if (s.has(k)) return false; s.add(k); return true }) }
  const urut = (a, b) => tglBaris(jenis, a).localeCompare(tglBaris(jenis, b))
  const semua = ada.flatMap(ambil)
  const terawal = [...ada].sort((a, b) => [...bulanBerkas(jenis, a)].sort()[0]?.localeCompare([...bulanBerkas(jenis, b)].sort()[0] || '') || 0)[0]
  const terakhir = [...ada].sort((a, b) => ([...bulanBerkas(jenis, b)].sort().at(-1) || '').localeCompare([...bulanBerkas(jenis, a)].sort().at(-1) || '') || prioritas(b).localeCompare(prioritas(a)))[0]
  const pr = [...catatan, ...ada.flatMap((h) => h.peringatan || [])]
  if (['bhm', 'bhp', 'objek'].includes(jenis)) { // satu berkas per bulan: baris kembar dalam satu berkas adalah barang yang memang dibeli dua kali
    const baris = semua.sort(urut)
    return { ...terakhir, bulan_cetak: null, bulan: [...per.keys()].sort(), baris, total: baris.reduce((s, b) => s + b.jumlah, 0), peringatan: pr }
  }
  if (jenis === 'koran') {
    const mutasi = unik(semua, (m) => [m.tanggal, m.uraian, m.debit, m.kredit, m.saldo].join('|')).sort(urut).map((m, i) => ({ ...m, no: i + 1 }))
    return { ...terakhir, mutasi, saldo_awal: terawal.saldo_awal, saldo_akhir: mutasi.at(-1)?.saldo ?? terakhir.saldo_akhir, peringatan: pr }
  }
  if (jenis === 'arkas') {
    const baris = unik(semua, (b) => [b.tanggal, b.bukti, b.rekening, b.uraian, b.terima, b.keluar, b.saldo].join('|')).sort(urut).map((b, i) => ({ ...b, no: i + 1, jenis: b.jenis || jenisBarisArkas(b) }))
    return { ...terakhir, bulan_cetak: null, baris, peringatan: pr, draft: ada.some((h) => h.draft), total: { terima: baris.reduce((s, b) => s + b.terima, 0), keluar: baris.reduce((s, b) => s + b.keluar, 0) } }
  }
  if (jenis === 'simakda') {
    const nota = unik(semua, (n) => [n.tanggal, n.uraian, n.terima, n.keluar].join('|')).sort(urut).map((n) => ({ ...n, jenis: n.jenis || jenisNotaSimakda(n) }))
    return { ...terakhir, bulan_cetak: null, nota, saldo_awal: terawal.saldo_awal, peringatan: pr }
  }
  const baris = unik(semua, (b) => [b.lunas, b.bukti, b.uraian, b.masuk, b.keluar].join('|'))
  return { ...terakhir, baris, saldo_akhir: baris.at(-1)?.saldo ?? 0, peringatan: pr }
}

/** Rekening koran yang sudah diimpor di Buku Kas (rekening_koran/{yyyy-mm}) → satu hasil */
export function koranDariBukuKas(daftar = []) {
  const urut = [...daftar].filter((k) => k.mutasi?.length).sort((a, b) => a.id.localeCompare(b.id))
  if (!urut.length) return null
  const mutasi = urut.flatMap((k) => k.mutasi.map((m) => ({ ...m })))
  mutasi.forEach((m, i) => { m.no = i + 1 })
  return { mutasi, saldo_awal: Number(urut[0].saldo_awal) || 0, saldo_akhir: Number(urut.at(-1).saldo_akhir) || mutasi.at(-1)?.saldo || 0, peringatan: [], dari_buku_kas: urut.map((k) => k.id) }
}
