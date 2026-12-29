// Apakah belanja SIBOS pada satu periode sudah sama dengan dokumen ARKAS/SIMAKDA yang diunggah di Rekonsiliasi? (modul murni)
import { belanjaArkas } from './laporanArkas'
import { belanjaNota } from './rekon/baca'

const jml = (a, f) => a.reduce((s, x) => s + (Number(f(x)) || 0), 0)
const bulan = (iso) => String(iso || '').slice(0, 7)

/** Belanja per bulan menurut dokumen: BKU ARKAS (atau Buku Rincian Objek bila BKU-nya belum ada) / BKU SIMAKDA */
function belanjaDokumen(dok, format, { dari, sampai }) {
  const per = {}, tambah = (tgl, n) => { const b = bulan(tgl); per[b] = (per[b] || 0) + (tgl >= dari && tgl <= sampai ? n : 0) }
  if (format === 'simakda') { (dok?.simakda?.nota || []).forEach((n) => tambah(n.tanggal, belanjaNota(n))); return per }
  ;(dok?.arkas?.baris || []).forEach((b) => { if (b.jenis === 'belanja' || b.jenis === 'admin') tambah(b.tanggal, b.keluar) })
  const ada = new Set(Object.keys(per))
  ;(dok?.objek?.baris || []).forEach((b) => { if (!ada.has(bulan(b.tanggal))) tambah(b.tanggal, b.jumlah) })
  return per
}

/**
 * per: { tahun, dari, sampai, bulanDari, bulanSampai }
 * → { status:'sama'|'beda'|'kosong', sibos, luar, bulan:[bulan yang berbeda], kosong:[bulan tanpa dokumen] }
 */
export function bandingBelanja(dok, belanja, format, per) {
  const luar = belanjaDokumen(dok, format, per), rinci = belanjaArkas(belanja).filter((r) => r.tanggal >= per.dari && r.tanggal <= per.sampai)
  const semua = Array.from({ length: per.bulanSampai - per.bulanDari + 1 }, (_, i) => per.bulanDari + i)
  const kode = (m) => `${per.tahun}-${String(m + 1).padStart(2, '0')}`
  const kosong = semua.filter((m) => luar[kode(m)] == null), ada = semua.filter((m) => luar[kode(m)] != null)
  const s = (m) => jml(rinci.filter((r) => bulan(r.tanggal) === kode(m)), (r) => r.jumlah)
  const beda = ada.filter((m) => s(m) !== luar[kode(m)])
  const hasil = { sibos: jml(ada, s), luar: jml(ada, (m) => luar[kode(m)]), bulan: beda, kosong }
  return { ...hasil, status: beda.length ? 'beda' : kosong.length ? 'kosong' : 'sama' }
}
