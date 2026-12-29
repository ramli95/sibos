// Rekonsiliasi bulanan: saldo SIBOS (BKU) dibandingkan dengan saldo ARKAS, SIMAKDA, dan rekening koran,
// serta status input setiap transaksi lunas ke ARKAS & SIMAKDA. Modul murni.
import { ringkasanBulan } from './bku'
import { akhirBulanIso } from './laporan'

export const idBulan = (tahun, bulan) => `${tahun}-${String(bulan + 1).padStart(2, '0')}`
const ada = (v) => v !== '' && v != null && !Number.isNaN(Number(v))

/** Transaksi lunas pada bulan (0–11) beserta status input */
function transaksiBulan(belanja = [], tahun, bulan) {
  const id = idBulan(tahun, bulan)
  return belanja
    .filter((b) => b.status === 'lunas' && String(b.tgl_lunas || '').startsWith(id))
    .sort((a, b) => String(a.tgl_lunas).localeCompare(String(b.tgl_lunas)))
}

/**
 * Saldo akhir bulan menurut ARKAS & SIMAKDA → { arkas, simakda, dariDokumen: { arkas, simakda } }.
 * dok = baris saldo hasil baca dokumen Rekonsiliasi ({ arkas, simakda_bank }); tutup = dokumen tutup_buku/{yyyy-mm} (isian tangan).
 * Dokumen yang diunggah didahulukan; isian tangan dipakai untuk bulan yang dokumennya belum ada.
 */
export function saldoLuar(tutup, dok) {
  const pilih = (d, t) => (ada(d) ? [Number(d), true] : [ada(t) ? Number(t) : null, false])
  const [arkas, dA] = pilih(dok?.arkas, tutup?.saldo_arkas), [simakda, dS] = pilih(dok?.simakda_bank, tutup?.saldo_simakda)
  return { arkas, simakda, dariDokumen: { arkas: dA, simakda: dS } }
}

/**
 * Satu bulan: { id, belanja, saldo:{ bku, bank, tunai }, koran, arkas, simakda, dariDokumen, selisih:{ arkas, simakda, koran }, cocok,
 *               transaksi, belumArkas, belumSimakda, status: 'cocok'|'selisih'|'belum' }
 */
export function rekonBulan({ baris = [], belanja = [], koran = [], tutup = null, dok = null, tahun, bulan }) {
  const id = idBulan(tahun, bulan)
  const rb = ringkasanBulan(baris, bulan, tahun)
  const k = koran.find((x) => x.id === id || x.bulan === id) || null
  const luar = saldoLuar(tutup, dok)
  const saldoKoran = k ? Number(k.saldo_akhir) || 0 : ada(dok?.koran) ? Number(dok.koran) : null
  const selisih = {
    arkas: luar.arkas == null ? null : luar.arkas - rb.saldo_akhir,
    simakda: luar.simakda == null ? null : luar.simakda - rb.saldo_akhir,
    koran: saldoKoran == null ? null : saldoKoran - rb.saldo_bank,
  }
  const trx = transaksiBulan(belanja, tahun, bulan)
  const belumArkas = trx.filter((b) => !b.input_arkas).length
  const belumSimakda = trx.filter((b) => !b.input_simakda).length
  const nilaiAda = Object.values(selisih).filter((v) => v != null)
  const cocok = nilaiAda.length > 0 && nilaiAda.every((v) => v === 0) && !belumArkas && !belumSimakda
  return {
    id, tanggal: akhirBulanIso(tahun, bulan), belanja: rb.belanja, saldo: { bku: rb.saldo_akhir, bank: rb.saldo_bank, tunai: rb.saldo_tunai }, ada_mutasi: rb.jumlah_baris > 0,
    koran: saldoKoran, ...luar, selisih, transaksi: trx, belumArkas, belumSimakda, cocok,
    status: cocok ? 'cocok' : nilaiAda.some((v) => v !== 0) || (trx.length && (belumArkas || belumSimakda)) ? 'selisih' : 'belum',
  }
}
