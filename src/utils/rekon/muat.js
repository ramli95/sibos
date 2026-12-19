// Membaca berkas dokumen rekonsiliasi di peramban: kenali jenisnya, baca, ringkas, dan gabungkan beberapa berkas sejenis
// (mis. BKU bulanan Januari–Juni). Pembacaan isi ada di baca.js (modul murni).
import { bacaBkuArkas, bacaBkuSimakda, bacaJurnal, bacaBmd, teksBaris, jenisBarisArkas, jenisNotaSimakda } from './baca'

export const JENIS_DOK = {
  koran: { judul: 'Rekening Koran', ket: 'Mutasi bank (CMS Bank Sulselbar) — acuan utama', ikon: 'Landmark', warna: 'sky' },
  arkas: { judul: 'BKU ARKAS', ket: 'Buku Kas Umum dari ARKAS (tahunan/bulanan)', ikon: 'BookOpenText', warna: 'amber' },
  simakda: { judul: 'BKU SIMAKDA', ket: 'Buku Kas Umum dari SIMAKDA', ikon: 'Building2', warna: 'emerald' },
  rkas: { judul: 'RKAS', ket: 'Kertas Kerja RKAS per Tahap (ARKAS)', ikon: 'ClipboardList', warna: 'violet' },
  bmd: { judul: 'Rekap BMD', ket: 'Rekapitulasi Pembelian Barang Milik Daerah (SIMAKDA)', ikon: 'Package', warna: 'teal' },
  jurnal: { judul: 'Catatan Manual', ket: 'Jurnal/catatan bendahara (ekspor PDF Google Sheets)', ikon: 'NotebookPen', warna: 'rose' },
}

/** Tebak jenis dokumen dari teks halaman pertama */
export function kenaliDokumen(teks) {
  const r = String(teks || '').replace(/\s+/g, '').toUpperCase() // tahan judul berhuruf renggang ("B U K U  K A S")
  if (/REKENINGKORAN/.test(r) && /SALDO/.test(r)) return 'koran'
  if (/KERTASKERJA/.test(r) && /RKAS|RENCANAKEGIATAN/.test(r)) return 'rkas'
  if (/REKAPITULASIPEMBELIANBARANG/.test(r)) return 'bmd'
  if (/BUKUKASUMUM/.test(r) && /(KODEKODE|KODEKEGIATAN|KEGIATANREKENING|NO\.BUKTI|NPSN)/.test(r)) return 'arkas'
  if (/BUKUKASUMUM/.test(r)) return 'simakda'
  if (/(LUNASBAYAR|PEMASUKAN)/.test(r) && /PENGELUARAN/.test(r)) return 'jurnal'
  return null
}

const rentang = (tgl) => { const t = tgl.filter(Boolean).sort(); return t.length ? { dari: t[0], sampai: t.at(-1) } : { dari: null, sampai: null } }

/** Ringkasan satu hasil baca untuk ditampilkan di kartu dokumen */
export function ringkasDok(jenis, h) {
  if (!h) return null
  if (jenis === 'koran') return { ...rentang(h.mutasi.map((m) => m.tanggal)), baris: h.mutasi.length, saldo: h.saldo_akhir, peringatan: h.peringatan?.length || 0 }
  if (jenis === 'arkas') return { ...rentang(h.baris.filter((b) => b.jenis !== 'saldo').map((b) => b.tanggal)), baris: h.baris.length, saldo: h.saldo_akhir, peringatan: h.peringatan?.length || 0, draft: h.draft }
  if (jenis === 'simakda') return { ...rentang(h.nota.map((n) => n.tanggal)), baris: h.nota.length, saldo: h.saldo_akhir, peringatan: h.peringatan?.length || 0 }
  if (jenis === 'jurnal') return { ...rentang(h.baris.map((b) => b.lunas || b.tanggal)), baris: h.baris.length, saldo: h.saldo_akhir, peringatan: h.peringatan?.length || 0 }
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
  } else if (jenis === 'arkas') {
    hasil = bacaBkuArkas(halaman)
    if (!hasil.baris.length) throw new Error('Baris BKU ARKAS tidak terbaca.')
  } else if (jenis === 'simakda') {
    hasil = bacaBkuSimakda(halaman)
    if (!hasil.nota.length) throw new Error('Baris BKU SIMAKDA tidak terbaca.')
  } else if (jenis === 'jurnal') {
    hasil = bacaJurnal(halaman)
    if (!hasil.baris.length) throw new Error('Baris catatan tidak terbaca. Pastikan kolomnya: Lunas Bayar, Tanggal, Rekening, No. Bukti, Kegiatan, Pemasukan, Pengeluaran, Saldo.')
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

/** Gabungkan beberapa hasil baca sejenis (urut tanggal, buang baris kembar) */
export function gabungDok(jenis, daftar) {
  const ada = daftar.filter(Boolean)
  if (!ada.length) return null
  if (ada.length === 1) return ada[0]
  const unik = (arr, kunci) => { const s = new Set(); return arr.filter((x) => { const k = kunci(x); if (s.has(k)) return false; s.add(k); return true }) }
  if (jenis === 'koran') {
    const mutasi = unik(ada.flatMap((h) => h.mutasi), (m) => [m.tanggal, m.uraian, m.debit, m.kredit, m.saldo].join('|')).sort((a, b) => a.tanggal.localeCompare(b.tanggal) || 0)
    mutasi.forEach((m, i) => { m.no = i + 1 })
    const awal = [...ada].sort((a, b) => (a.mutasi[0]?.tanggal || '').localeCompare(b.mutasi[0]?.tanggal || ''))[0]
    return { mutasi, saldo_awal: awal.saldo_awal, saldo_akhir: mutasi.at(-1)?.saldo ?? awal.saldo_akhir, peringatan: ada.flatMap((h) => h.peringatan || []) }
  }
  if (jenis === 'arkas') {
    // BKU bulanan diutamakan; BKU tahunan hanya mengisi bulan yang tidak punya BKU bulanan
    const bulanan = ada.filter((h) => h.bulan_cetak)
    const bln = new Set(bulanan.map((h) => h.bulan_cetak))
    const catatan = []
    ada.filter((h) => !h.bulan_cetak).forEach((h) => bln.forEach((b) => {
      const ta = [...h.baris].filter((x) => x.tanggal.slice(0, 7) === b).at(-1)?.saldo
      const bu = bulanan.find((x) => x.bulan_cetak === b)?.saldo_akhir
      if (ta != null && bu != null && ta !== bu) catatan.push(`BKU tahunan dan BKU bulanan ${b} berbeda: saldo akhir ${ta.toLocaleString('id-ID')} vs ${bu.toLocaleString('id-ID')} — dipakai BKU bulanan.`)
    }))
    const pakai = ada.flatMap((h) => (h.bulan_cetak ? h.baris : h.baris.filter((b) => !bln.has(b.tanggal.slice(0, 7)))))
    const baris = unik(pakai.filter((b) => b.jenis !== 'saldo' || ada.length === 1), (b) => [b.tanggal, b.bukti, b.rekening, b.uraian, b.terima, b.keluar, b.saldo].join('|'))
      .sort((a, b) => a.tanggal.localeCompare(b.tanggal))
    baris.forEach((b, i) => { b.no = i + 1; b.jenis ||= jenisBarisArkas(b) })
    const akhir = [...ada].sort((a, b) => (b.baris.at(-1)?.tanggal || '').localeCompare(a.baris.at(-1)?.tanggal || '') || (b.bulan_cetak ? 1 : 0) - (a.bulan_cetak ? 1 : 0))[0]
    return { ...akhir, bulan_cetak: null, baris, peringatan: [...catatan, ...ada.flatMap((h) => h.peringatan || [])], draft: ada.some((h) => h.draft), total: { terima: baris.reduce((s, b) => s + b.terima, 0), keluar: baris.reduce((s, b) => s + b.keluar, 0) } }
  }
  if (jenis === 'simakda') {
    const bln = new Set(ada.filter((h) => h.bulan_cetak).map((h) => h.bulan_cetak))
    const pakai = ada.flatMap((h) => (h.bulan_cetak ? h.nota : h.nota.filter((n) => !bln.has(n.tanggal.slice(0, 7)))))
    const nota = unik(pakai, (n) => [n.tanggal, n.uraian, n.terima, n.keluar].join('|')).sort((a, b) => a.tanggal.localeCompare(b.tanggal))
    nota.forEach((n) => { n.jenis ||= jenisNotaSimakda(n) })
    const awal = [...ada].sort((a, b) => (a.nota[0]?.tanggal || '').localeCompare(b.nota[0]?.tanggal || ''))[0]
    const akhir = [...ada].sort((a, b) => (b.nota.at(-1)?.tanggal || '').localeCompare(a.nota.at(-1)?.tanggal || '') || (b.bulan_cetak ? 1 : 0) - (a.bulan_cetak ? 1 : 0))[0]
    return { ...akhir, bulan_cetak: null, nota, saldo_awal: awal.saldo_awal, peringatan: ada.flatMap((h) => h.peringatan || []) }
  }
  if (jenis === 'jurnal') {
    const baris = unik(ada.flatMap((h) => h.baris), (b) => [b.lunas, b.bukti, b.uraian, b.masuk, b.keluar].join('|'))
    return { baris, saldo_akhir: baris.at(-1)?.saldo ?? 0, peringatan: ada.flatMap((h) => h.peringatan || []) }
  }
  return ada.at(-1) // rkas: pakai yang terakhir
}

/** Rekening koran yang sudah diimpor di Buku Kas (rekening_koran/{yyyy-mm}) → satu hasil */
export function koranDariBukuKas(daftar = []) {
  const urut = [...daftar].filter((k) => k.mutasi?.length).sort((a, b) => a.id.localeCompare(b.id))
  if (!urut.length) return null
  const mutasi = urut.flatMap((k) => k.mutasi.map((m) => ({ ...m })))
  mutasi.forEach((m, i) => { m.no = i + 1 })
  return { mutasi, saldo_awal: Number(urut[0].saldo_awal) || 0, saldo_akhir: Number(urut.at(-1).saldo_akhir) || mutasi.at(-1)?.saldo || 0, peringatan: [], dari_buku_kas: urut.map((k) => k.id) }
}
