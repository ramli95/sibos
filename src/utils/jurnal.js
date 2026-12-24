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

const bnuTeks = (b) => [...new Set(Object.values(b.bnu || {}).map((v) => String(v || '').trim()).filter(Boolean))].join(', ')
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

// Kolom TAX mengikuti lembar Ototax lama (A No … P Perlu Dilengkapi) — rumus di lembar 📈 Ototax merujuk huruf kolom ini
export const KOLOM_TAX = [
  ['No.', 'angka', 5], ['Lunas Bayar', 'tanggal', 16], ['No. Bukti', 'teks', 9], ['Kegiatan/Operasional/Peruntukkan', 'teks', 60], ['Keyword', 'teks', 13],
  ['Sudah Setor', 'teks', 13], ['Harga/biaya (tanpa admin)', 'uang', 16], ['PPN', 'uang', 14], ['Tarif PPh 21', 'persen', 9], ['PPh 21', 'uang', 13],
  ['Tarif PPh 23', 'persen', 9], ['PPh 23', 'uang', 13], ['PPh Lain (22/4(2)/Final)', 'uang', 14], ['Total Pajak', 'uang', 14], ['Dibayar Oleh', 'teks', 16],
  ['Perlu Dilengkapi', 'teks', 30], ['Penyedia/Penerima', 'teks', 24], ['NPWP', 'teks', 21], ['Tanggal Setor', 'tanggal', 15], ['NTPN', 'teks', 18], ['ID SIBOS', 'teks', 14],
].map(([judul, jenis, lebar]) => ({ judul, jenis, lebar }))

/**
 * d: { tahun, belanja, kas (transaksi kas manual), kewajiban, uraian (RKAS berlaku), pagu, aturan (Aturan Tarif SIBOS) }
 * Hasil: { simakda, tax, ototax (lembar rumus), ketentuan, jumlah }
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
    const sendiri = kwB.filter((p) => p.cara !== 'mitra' && p.cara !== 'luar')
    const belum = sendiri.filter((p) => p.status !== 'disetor')
    const oleh = caraPajak(b)
    const sudah = belum.length ? 'Belum' : sendiri.length ? 'Ya' : b.cara === 'siplah' ? 'Lewat SIPLah' : oleh === 'Dibayar Rekanan' ? 'Dibayar Rekanan' : 'Ya'
    const tglSetor = [...new Set(sendiri.map((p) => p.tgl_setor).filter(Boolean))].sort().pop() || ''
    const ntpn = [...new Set(sendiri.map((p) => p.ntpn).filter(Boolean))].join(', ')
    const kurang = []
    if (belum.length) kurang.push(`Belum disetor ${rupiah(jml(belum, (p) => p.nilai))}`)
    if (sendiri.some((p) => p.status === 'disetor' && !String(p.ntpn || '').trim())) kurang.push('NTPN kosong')
    if (pajak.some((p) => p.jenis === 'PPh 21' && (p.tarif == null || p.tarif === '')) && b.jenis !== 'honor') kurang.push('Tarif PPh 21 kosong')
    if (b.jenis !== 'honor' && b.cara !== 'siplah' && b.rekanan?.nama_usaha && !String(b.rekanan.npwp || '').replace(/\D/g, '')) kurang.push('NPWP penyedia kosong')
    const dasar = Math.max(0, ...pajak.map((p) => Number(p.dasar) || 0)) || Number(b.total) || 0
    tax.push([i + 1, b.tgl_lunas, bnuTeks(b), b.uraian_pembayaran || b.nama_pekerjaan || '', jenisTransaksi(b), sudah, dasar, nilai('PPN'), tarif('PPh 21'), nilai('PPh 21'), tarif('PPh 23'), nilai('PPh 23'),
      lain, jml(pajak, (p) => p.nilai), oleh, kurang.join('; '), pihakTransaksi(b), b.jenis === 'honor' ? '' : b.rekanan?.npwp || '', tglSetor, ntpn, b.id])
  })
  const totalPajak = jml(tax, (r) => r[13])
  const belumSetor = jml(tax.filter((r) => r[5] === 'Belum'), (r) => r[13])
  const sekolah = jml(tax.filter((r) => r[14] === 'Dibayar Sekolah'), (r) => r[13])
  const ringkasTax = [['', '', `Besaran Pajak Yang harus Dibayarkan ${rupiah(totalPajak)}`, '', '', '', `Tanggungan Sekolah ${rupiah(sekolah)}`, '', '', '', '', `Belum disetor ${rupiah(belumSetor)}`, '', '']]

  return {
    simakda: { judul: '🏆 SIMAKDA', ringkas: ringkasSimakda, kolom: KOLOM_SIMAKDA, baris },
    tax: { judul: '📈 TAX', ringkas: ringkasTax, kolom: KOLOM_TAX, baris: tax },
    ototax: susunOtotax(d.tahun, d.aturan),
    ketentuan: susunKetentuan(d.aturan),
    jumlah: { simakda: baris.length, tax: tax.length },
  }
}

/* ---------- 📈 Ototax: rekap pajak otomatis berupa rumus atas lembar 📈 TAX ---------- */
// Huruf kolom TAX: B Lunas Bayar, F Sudah Setor, H PPN, J PPh 21, L PPh 23, M PPh lain, N Total, O Dibayar Oleh, P Perlu Dilengkapi, D Kegiatan
const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember']
export function susunOtotax(tahun, aturan) {
  const T = (k) => `'📈 TAX'!$${k}$3:$${k}`
  const kol = [['C', 'H'], ['D', 'J'], ['E', 'L'], ['F', 'M'], ['G', 'N']] // kolom rekap → kolom TAX
  const pihak = ['Belanja SIPLAH', 'Dibayar Rekanan', 'Dibayar Sekolah']
  const rumusPihak = pihak.map((_, i) => {
    const r = 5 + i
    return [`=COUNTIF(${T('O')},$A${r})`, ...kol.map(([, t]) => `=SUMIF(${T('O')},$A${r},${T(t)})`), `=SUMIFS(${T('N')},${T('O')},$A${r},${T('F')},"Belum")`]
  })
  const jumlah = (r1, r2) => ['B', 'C', 'D', 'E', 'F', 'G', 'H'].map((c) => `=SUM(${c}${r1}:${c}${r2})`)
  const antara = (m) => `${T('B')},">="&DATE(${tahun},${m},1),${T('B')},"<"&DATE(${tahun},${m + 1},1)`
  const rumusBulan = BULAN.map((_, i) => [
    `=COUNTIFS(${T('O')},"Dibayar Sekolah",${antara(i + 1)})`,
    ...kol.map(([, t]) => `=SUMIFS(${T(t)},${T('O')},"Dibayar Sekolah",${antara(i + 1)})`),
    `=SUMIFS(${T('N')},${T('O')},"Dibayar Sekolah",${T('F')},"Belum",${antara(i + 1)})`,
  ])
  const t = (aturan?.tarif || [])
  const tarif = (k, awal) => { const x = t.find((r) => r.kunci === k); return x ? Number(x.tarif) / 100 : awal }
  const kepala = ['Transaksi', 'PPN', 'PPh 21', 'PPh 23', 'PPh Lain', 'Total', 'Belum Setor']
  return {
    judul: '📈 Ototax', jenis: 'rumus',
    blok: [
      { a1: 'A1', nilai: [[`Rekap Pajak Otomatis dari lembar 📈 TAX (Tahun ${tahun}). Isi lembar ini berupa rumus — jangan diketik. Data TAX diperbarui dari SIBOS.`]], tebal: true },
      { a1: 'A3', nilai: [['Rekap per Dibayar Oleh']], tebal: true },
      { a1: 'A4', nilai: [['Dibayar Oleh', ...kepala]], kepala: true },
      { a1: 'A5', nilai: pihak.map((x) => [x]), teks: true },
      { a1: 'B5', nilai: rumusPihak, rumus: true, uang: 'C5:H8' },
      { a1: 'A8', nilai: [['Jumlah']], tebal: true, teks: true },
      { a1: 'B8', nilai: [jumlah(5, 7)], rumus: true, tebal: true },
      { a1: 'A10', nilai: [['Pajak Dibayar Sekolah per bulan (menurut Lunas Bayar)']], tebal: true },
      { a1: 'A11', nilai: [['Bulan', ...kepala]], kepala: true },
      { a1: 'A12', nilai: BULAN.map((b) => [`${b} ${tahun}`]), teks: true },
      { a1: 'B12', nilai: rumusBulan, rumus: true, uang: 'C12:H24' },
      { a1: 'A24', nilai: [['Jumlah']], tebal: true, teks: true },
      { a1: 'B24', nilai: [jumlah(12, 23)], rumus: true, tebal: true },
      { a1: 'J3', nilai: [['Ketentuan (dari Aturan Tarif SIBOS)']], tebal: true },
      { a1: 'J4', nilai: [['Ketentuan', 'Nilai']], kepala: true },
      { a1: 'J5', nilai: [['Tarif PPN efektif'], ['Tarif PPh 23 jasa'], ['Tarif PPh 22 SIPLah'], ['Batas PPN dipungut bendahara']], teks: true },
      { a1: 'K5', nilai: [[tarif('ppn', 0.11)], [tarif('pph23_jasa', 0.02)], [tarif('pph22_siplah', 0.005)]], persen: 'K5:K7' },
      { a1: 'K8', nilai: [[Number(aturan?.batas?.ppn_instansi) || 2_000_000]], uang: 'K8' },
      { a1: 'J10', nilai: [['Perlu Dilengkapi']], tebal: true },
      { a1: 'J11', nilai: [['Lunas Bayar', 'Kegiatan', 'Perlu Dilengkapi']], kepala: true },
      { a1: 'J12', nilai: [[`=IFERROR(FILTER({${T('B')},${T('D')},${T('P')}},${T('P')}<>""),"Tidak ada")`]], rumus: true, tanggal: 'J12:J500' },
    ],
    lebar: { A: 260, B: 90, C: 120, D: 110, E: 110, F: 110, G: 120, H: 120, I: 24, J: 230, K: 360, L: 260 },
  }
}

/* ---------- 📖 Ketentuan: tabel Aturan Tarif SIBOS ---------- */
export const KOLOM_KETENTUAN = [
  ['No.', 'angka', 5], ['Jenis', 'teks', 10], ['Ketentuan', 'teks', 48], ['Tarif', 'persen', 8], ['Tarif tanpa NPWP', 'persen', 10], ['Cara', 'teks', 10],
  ['Kata kunci', 'teks', 40], ['Dasar ketentuan', 'teks', 50], ['Keterangan', 'teks', 60], ['Aktif', 'centang', 7], ['Kunci', 'teks', 14],
].map(([judul, jenis, lebar]) => ({ judul, jenis, lebar }))
export function susunKetentuan(aturan) {
  const CARA = { pungut: 'Dipungut', potong: 'Dipotong', mitra: 'Mitra SIPLah', luar: 'Rekanan' }
  const baris = (aturan?.tarif || []).map((x, i) => [i + 1, x.jenis || '', x.judul || '', (Number(x.tarif) || 0) / 100, (Number(x.tarif_tanpa_npwp ?? x.tarif) || 0) / 100, CARA[x.cara] || x.cara || '',
    x.kata_kunci || '', x.dasar || '', x.ket || '', x.aktif !== false, x.kunci || `t${i}`])
  const b = aturan?.batas || {}
  return {
    judul: '📖 Ketentuan',
    ringkas: [[`Ketentuan pajak belanja BOSP dari SIBOS (Pajak → Aturan Tarif). Batas PPN dipungut bendahara ${rupiah(b.ppn_instansi || 2_000_000)}; upah harian ≤ ${rupiah(b.ter_harian_nol || 450_000)} tidak dipotong. Penetapan akhir mengikuti KPP.`]],
    kolom: KOLOM_KETENTUAN, baris,
  }
}

/** Sidik jari singkat isi jurnal — jurnal hanya dikirim ulang bila isinya berubah */
export function sidikJurnal(j) {
  const s = JSON.stringify([j.simakda.ringkas, j.simakda.baris, j.tax.ringkas, j.tax.baris, j.ketentuan?.baris || [], j.ototax?.blok || []])
  let h = 0
  for (let i = 0; i < s.length; i++) h = (Math.imul(31, h) + s.charCodeAt(i)) | 0
  return `${s.length}-${(h >>> 0).toString(36)}`
}
