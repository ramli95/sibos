// Jurnal Dana BOS (Google Sheets) dari data SIBOS: lembar "🏆 SIMAKDA" dan "📈 TAX" mengikuti tata letak Jurnal Dana BOS
// buatan Bendahara. Disusun di SIBOS lalu dikirim ke Penghubung Apps Script (aksi 'jurnal') yang menulis ke spreadsheet
// tahun itu. Kolom di kanan "ID SIBOS" milik Bendahara (tidak ditimpa; ikut barisnya lewat ID).
// Jenis kolom: teks | angka | uang | tanggal | centang | persen.
import { kelompokRekening, jenisTransaksi, pihakTransaksi } from './belanja'
import { rupiah } from './format'

const jml = (a, f = (x) => x) => a.reduce((s, x) => s + (Number(f(x)) || 0), 0)
const nBnu = (s) => { const m = String(s || '').match(/(\d+)\s*$/); return m ? Number(m[1]) : 1e9 }

// Kelompok anggaran seperti di Jurnal: Operasional (5.1), Alat dan Mesin (5.2.02), Aset Tetap Lain (5.2.05 & lainnya)
export function kelompokAnggaran(kodeRekening) {
  const k = String(kodeRekening || '')
  if (k.startsWith('5.2.02')) return 'Alat Mesin'
  if (k.startsWith('5.2')) return 'Aset Tetap'
  return 'Operasional'
}
const JUDUL_KELOMPOK = { Operasional: 'Anggaran Dana Operasional', 'Alat Mesin': 'Anggaran Dana Alat dan Mesin', 'Aset Tetap': 'Anggaran Dana Aset Tetap Lain' }

const caraPajak = (b) => (b.cara === 'siplah' ? 'Belanja SIPLAH' : (b.pajak || []).some((p) => p.cara === 'luar') ? 'Dibayar Rekanan' : 'Dibayar Sekolah')
const tanggalTransaksi = (b) => b.tgl_kwitansi || b.tgl_invoice || b.tgl_terima || b.tgl_kegiatan || b.tgl_pesanan || b.tgl_lunas || ''

export const KOLOM_SIMAKDA = [
  ['No.', 'angka', 5], ['Lunas Bayar', 'tanggal', 16], ['Tanggal Transaksi', 'tanggal', 16], ['Rekening', 'teks', 12], ['No. Bukti', 'teks', 9],
  ['Kegiatan', 'teks', 60], ['Pemasukan', 'uang', 17], ['Pengeluaran', 'uang', 17], ['Saldo', 'uang', 18],
  ['PPN', 'centang', 6], ['PPh 21', 'centang', 7], ['PPh 23', 'centang', 7], ['Ket', 'teks', 8], ['Biaya Admin', 'uang', 11],
  ['Catatan Pembayaran', 'teks', 22], ['Tarif PPh 21', 'teks', 10], ['Dasar PPh (jika beda)', 'uang', 14], ['Pajak Dibayar Oleh', 'teks', 16],
  ['Sudah Setor', 'centang', 8], ['Rekomendasi Pajak', 'teks', 30], ['Besaran Pajak', 'uang', 14],
  ['Kode Kegiatan', 'teks', 11], ['Kode Rekening', 'teks', 19], ['Penyedia/Penerima', 'teks', 26], ['ID SIBOS', 'teks', 14],
].map(([judul, jenis, lebar]) => ({ judul, jenis, lebar }))

export const KOLOM_TAX = [
  ['No.', 'angka', 5], ['Tanggal', 'tanggal', 16], ['Kegiatan/Operasional/Peruntukkan', 'teks', 60], ['Keyword', 'teks', 13], ['Cek Up', 'centang', 7],
  ['Harga/biaya', 'uang', 16], ['PPN', 'uang', 14], ['Tarif PPh 21', 'persen', 9], ['PPh 21', 'uang', 13], ['Tarif PPh 23', 'persen', 9], ['PPh 23', 'uang', 13],
  ['PPh Lain (22/4(2)/Final)', 'uang', 14], ['Total Pajak', 'uang', 14], ['Keterangan', 'teks', 16], ['Penyedia/Penerima', 'teks', 24], ['NPWP', 'teks', 21],
  ['Tanggal Setor', 'tanggal', 15], ['NTPN', 'teks', 18], ['ID SIBOS', 'teks', 14],
].map(([judul, jenis, lebar]) => ({ judul, jenis, lebar }))

/**
 * d: { tahun, belanja, kas (transaksi kas manual), kewajiban, uraian (RKAS berlaku), pagu }
 * Hasil: { simakda: { ringkas: [[...]], kolom, baris }, tax: { ringkas, kolom, baris }, jumlah }
 */
export function susunJurnal(d) {
  const belanja = (d.belanja || []).filter((b) => b.status === 'lunas' && String(b.tgl_lunas || '').startsWith(String(d.tahun)))
  const kw = new Map()
  ;(d.kewajiban || []).forEach((p) => { if (!kw.has(p.id_belanja)) kw.set(p.id_belanja, []); kw.get(p.id_belanja).push(p) })

  /* ---------- SIMAKDA ---------- */
  const mentah = []
  ;(d.kas || []).filter((k) => ['terima_dana', 'saldo_awal', 'bunga', 'pajak_bunga'].includes(k.jenis) && String(k.tanggal || '').startsWith(String(d.tahun))).forEach((k) => {
    const masuk = k.jenis !== 'pajak_bunga'
    mentah.push({ t: k.tanggal, bnu: k.bnu || '', row: ['', k.tanggal, k.tanggal, '', k.bnu || '', k.uraian || '', masuk ? Number(k.nilai) || 0 : 0, masuk ? 0 : Number(k.nilai) || 0, 0,
      false, false, false, '', 0, '', '', 0, '', false, '', 0, '', '', '', `k-${k.id}`] })
  })
  belanja.forEach((b) => {
    const pajak = (b.pajak || []).filter((p) => p.nilai > 0)
    const ada = (j) => pajak.some((p) => p.jenis === j)
    const kwB = kw.get(b.id) || []
    const setor = kwB.length > 0 && kwB.every((p) => p.status === 'disetor')
    const p21 = pajak.find((p) => p.jenis === 'PPh 21')
    const rekom = pajak.map((p) => `${p.jenis}${p.tarif != null && p.tarif !== '' ? ` ${String(p.tarif).replace('.', ',')}%` : ''}${p.cara === 'mitra' || (b.cara === 'siplah' && /PPN|PPh 22/.test(p.jenis)) ? ' (dipungut SIPLah)' : p.cara === 'luar' ? ' (dibayar rekanan)' : ''}`).join(', ')
    const admin = b.biaya_admin?.ada ? Number(b.biaya_admin.nilai) || 0 : 0
    kelompokRekening(b.item || []).forEach((g, i) => {
      const bnu = b.bnu?.[g.kunci] || ''
      mentah.push({ t: b.tgl_lunas, bnu, row: [
        '', b.tgl_lunas, tanggalTransaksi(b), kelompokAnggaran(g.kode_rekening), bnu, b.uraian_pembayaran || b.nama_pekerjaan || '', 0, g.jumlah, 0,
        i === 0 && ada('PPN'), i === 0 && ada('PPh 21'), i === 0 && ada('PPh 23'), i === 0 && pajak.length ? 'Pajak' : '', i === 0 ? admin : 0,
        i === 0 ? b.catatan_pembayaran || '' : '', i === 0 && p21?.tarif != null ? `${String(p21.tarif).replace('.', ',')}%` : '', 0,
        i === 0 && pajak.length ? caraPajak(b) : '', i === 0 && setor, i === 0 ? rekom || 'Tidak perlu ditandai' : '', i === 0 ? jml(pajak, (p) => p.nilai) : 0,
        g.kode_kegiatan || '', g.kode_rekening || '', pihakTransaksi(b), `${b.id}|${g.kunci}`,
      ] })
    })
  })
  mentah.sort((a, b) => String(a.t).localeCompare(String(b.t)) || nBnu(a.bnu) - nBnu(b.bnu))
  let saldo = 0, no = 0, bnuLalu = null
  const baris = mentah.map((m) => {
    const r = [...m.row]
    saldo += (r[6] || 0) - (r[7] || 0)
    r[8] = saldo
    if (r[7] > 0) { if (m.bnu !== bnuLalu || !m.bnu) no++; bnuLalu = m.bnu; r[0] = no } // satu nomor per BNU
    return r
  })
  const pagu = Number(d.pagu) || jml(d.uraian || [], (u) => u.jumlah)
  const keluar = jml(baris, (r) => r[7])
  const ringkasSimakda = [
    [`Pagu Tahun ${d.tahun} ${rupiah(pagu)}`, '', '', '', '', `Sisa saldo Dana BOS Tahun ${d.tahun}`, pagu, keluar, pagu - keluar],
    ...Object.entries(JUDUL_KELOMPOK).map(([k, judul]) => {
      const ang = jml((d.uraian || []).filter((u) => kelompokAnggaran(u.kode_rekening) === k), (u) => u.jumlah)
      const real = jml(baris.filter((r) => r[3] === k), (r) => r[7])
      return ['', '', judul, '', `: Total ${rupiah(ang)} | terbelanjakan ${rupiah(real)} | tersisa ${rupiah(ang - real)}`]
    }),
  ]

  /* ---------- TAX: satu baris per transaksi yang memiliki pajak ---------- */
  const tax = []
  belanja.filter((b) => (b.pajak || []).some((p) => p.nilai > 0)).sort((a, b) => String(a.tgl_lunas).localeCompare(String(b.tgl_lunas))).forEach((b, i) => {
    const pajak = (b.pajak || []).filter((p) => p.nilai > 0)
    const nilai = (j) => jml(pajak.filter((p) => p.jenis === j), (p) => p.nilai)
    const tarif = (j) => { const p = pajak.find((x) => x.jenis === j); return p?.tarif != null && p.tarif !== '' ? Number(p.tarif) / 100 : 0 }
    const lain = jml(pajak.filter((p) => !['PPN', 'PPh 21', 'PPh 23'].includes(p.jenis)), (p) => p.nilai)
    const kwB = kw.get(b.id) || []
    const setor = kwB.length > 0 && kwB.every((p) => p.status === 'disetor')
    const tglSetor = [...new Set(kwB.map((p) => p.tgl_setor).filter(Boolean))].sort().pop() || ''
    const ntpn = [...new Set(kwB.map((p) => p.ntpn).filter(Boolean))].join(', ')
    const dasar = Math.max(0, ...pajak.map((p) => Number(p.dasar) || 0)) || Number(b.total) || 0
    tax.push([i + 1, b.tgl_lunas, b.uraian_pembayaran || b.nama_pekerjaan || '', jenisTransaksi(b), setor, dasar, nilai('PPN'), tarif('PPh 21'), nilai('PPh 21'), tarif('PPh 23'), nilai('PPh 23'),
      lain, jml(pajak, (p) => p.nilai), caraPajak(b), pihakTransaksi(b), b.jenis === 'honor' ? '' : b.rekanan?.npwp || '', tglSetor, ntpn, b.id])
  })
  const totalPajak = jml(tax, (r) => r[12])
  const disetor = jml(tax.filter((r) => r[4]), (r) => r[12])
  const sekolah = jml(tax.filter((r) => r[13] === 'Dibayar Sekolah'), (r) => r[12])
  const ringkasTax = [['', '', `Besaran Pajak Yang harus Dibayarkan ${rupiah(totalPajak)}`, '', '', '', `Tanggungan Sekolah ${rupiah(sekolah)}`, '', '', '', '', `Terbayarkan ${rupiah(disetor)}`, '', '']]

  return {
    simakda: { judul: '🏆 SIMAKDA', ringkas: ringkasSimakda, kolom: KOLOM_SIMAKDA, baris },
    tax: { judul: '📈 TAX', ringkas: ringkasTax, kolom: KOLOM_TAX, baris: tax },
    jumlah: { simakda: baris.length, tax: tax.length },
  }
}

/** Sidik jari singkat isi jurnal — jurnal hanya dikirim ulang bila isinya berubah */
export function sidikJurnal(j) {
  const s = JSON.stringify([j.simakda.ringkas, j.simakda.baris, j.tax.ringkas, j.tax.baris])
  let h = 0
  for (let i = 0; i < s.length; i++) h = (Math.imul(31, h) + s.charCodeAt(i)) | 0
  return `${s.length}-${(h >>> 0).toString(36)}`
}
