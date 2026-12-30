// Samakan tanggal lunas dengan rekening koran — data tiruan
import { describe, it, expect } from 'vitest'
import { usulanTanggal, transferBank, dataTanggal, langgarUrutan, totalSumber } from '@/utils/samakanTanggal'

let no = 0
const m = (tanggal, debit, uraian, kredit = 0) => ({ no: ++no, tanggal, debit, kredit, saldo: 0, uraian })
const ref = (n) => `${String(n).padStart(6, '0')}.1111.2222.1126`
const trx = (id, nama_pekerjaan, total, tgl_lunas, x = {}) => ({ id, jenis: 'pengadaan', cara: 'non_siplah', status: 'lunas', nama_pekerjaan, total, tgl_lunas, tgl_kwitansi: tgl_lunas, item: [], ...x })
const jalan = (belanja, mutasi, lain = {}) => { const h = usulanTanggal(belanja, { koran: { mutasi }, ...lain }); return { ...h, peta: Object.fromEntries(h.usulan.map((u) => [u.id, u])) } }

describe('samakan tanggal lunas dengan bank', () => {
  it('nilai sama & uraian mirip; bulan yang berbeda tidak tertukar', () => {
    const h = jalan([trx('a', 'Bayar Langganan Angkut Sampah Bulan Oktober 2026', 160000, '2026-10-30'), trx('b', 'Bayar Langganan Angkut Sampah Bulan November 2026', 160000, '2026-11-28')],
      [m('2026-11-09', 160000, `${ref(1)}|BUDI|BAYAR LANGGANAN ANGKUT SAMPAH BULAN OKTOBER 2026`), m('2026-11-30', 160000, `${ref(2)}|BUDI|BAYAR LANGGANAN ANGKUT SAMPAH BULAN NOVEMBER 20`)])
    expect(h.peta.a).toMatchObject({ tanggal: '2026-11-09', status: 'beda', yakin: 'tinggi', hr: 10 })
    expect(h.peta.b).toMatchObject({ tanggal: '2026-11-30', status: 'beda' })
    expect(h.tanpaBank).toEqual([]); expect(h.tanpaSibos).toEqual([])
  })
  it('satu nomor CMS berisi beberapa orang ↔ transaksi per orang', () => {
    const gaji = (id, nama, total) => trx(id, 'Pembayaran Gaji Bulan Desember 2026', total, '2026-12-25', { jenis: 'honor', penerima: [{ nama }] })
    const h = jalan([gaji('a', 'Andi', 1000000), gaji('b', 'Citra', 1000000)], [m('2026-12-25', 1000000, `${ref(3)}|CITRA|PEMBAYARAN GAJI BULAN DESEMBER 2026`), m('2026-12-25', 1000000, `${ref(3)}|ANDI|PEMBAYARAN GAJI BULAN DESEMBER 2026`)])
    expect(h.usulan).toHaveLength(2); expect(h.peta.a.bank[0].penerima).toEqual(['ANDI']); expect(h.peta.a.status).toBe('sama'); expect(h.tanpaSibos).toEqual([])
  })
  it('dibayar beberapa kali → tanggal pembayaran terakhir; neto + setor pajak → tanggal pembayaran ke rekanan', () => {
    const h = jalan([trx('g', 'Biaya Pembelian Gorden dan Taplak Meja', 14500000, '2026-11-16'), trx('p', 'Biaya Perbaikan Meja dan Kursi Kelas', 1110000, '2026-09-10')],
      [m('2026-08-07', 11500000, `${ref(4)}|SARI|BIAYA PEMBELIAN GORDEN DAN TAPLAK MEJA`), m('2026-11-17', 3000000, `${ref(5)}|SARI|BIAYA PEMBELIAN GORDEN DAN TAPLAK MEJA`), m('2026-09-12', 1000000, `${ref(6)}|JOKO|BIAYA PERBAIKAN MEJA DAN KURSI KELAS`), m('2026-09-15', 110000, 'Payment MPN@1111')])
    expect(h.peta.g).toMatchObject({ tanggal: '2026-11-17' }); expect(h.peta.g.bank).toHaveLength(2)
    expect(h.peta.p).toMatchObject({ tanggal: '2026-09-12' }); expect(h.peta.p.setor).toHaveLength(1); expect(h.tanpaSibos).toEqual([])
  })
  it('SIPLah tanpa keterangan dicocokkan dari nilai & tanggal, sesudah transfer yang uraiannya jelas', () => {
    const h = jalan([trx('s', 'Biaya Pembelian Kertas', 450000, '2026-10-26', { cara: 'siplah' }), trx('u', 'Biaya Pendaftaran Pelatihan Guru', 450000, '2026-10-26')],
      [m('2026-10-27', 450000, 'VA@123@'), m('2026-10-27', 350000, `${ref(7)}|TONO|BIAYA PENDAFTARAN PELATIHAN GURU`), m('2026-11-09', 100000, `${ref(8)}|TONO|BIAYA PENDAFTARAN PELATIHAN GURU`)])
    expect(h.peta.s.bank[0].uraian).toBe('VA@123@'); expect(h.peta.u.tanggal).toBe('2026-11-09')
  })
  it('transfer yang diretur bank diabaikan, biaya adminnya tetap', () => {
    const mut = [m('2026-10-16', 252900, `${ref(9)}|EDO PRATAMA|PT. BANK CONTOH`), m('2026-10-19', 0, 'PB 165RETUR AN EDO PRATAMA@', 250000), m('2026-10-26', 250000, `${ref(10)}|RINA|BIAYA JASA PERBAIKAN LAPTOP`)]
    expect(transferBank({ mutasi: mut }).map((k) => k.nilai).sort((a, b) => a - b)).toEqual([2900, 250000])
    const h = jalan([trx('l', 'Biaya Jasa Perbaikan Laptop', 250000, '2026-10-15', { biaya_admin: { ada: true, nilai: 2900 } })], mut)
    expect(h.peta.l).toMatchObject({ tanggal: '2026-10-26', total: 252900 }); expect(h.tanpaSibos).toEqual([])
    expect(totalSumber([], { koran: { mutasi: mut } }).koran).toBe(252900)
  })
  it('BAST sesudah tanggal bank → perlu dipastikan; yang tidak ada di bank dilaporkan', () => {
    const b = trx('k', 'Biaya Konsumsi Rapat Tahunan', 300000, '2026-12-11', { tgl_pesanan: '2026-12-01', tgl_terima: '2026-12-10' })
    const h = jalan([b, trx('x', 'Biaya Fotokopi', 77000, '2026-12-11')], [m('2026-12-07', 300000, `${ref(11)}|RINA|BIAYA KONSUMSI RAPAT TAHUNAN`), m('2026-12-07', 91000, `${ref(12)}|RINA|BIAYA SPANDUK`)])
    expect(h.peta.k.yakin).toBe('sedang'); expect(langgarUrutan(b, '2026-12-07')).toHaveLength(1)
    expect(h.tanpaBank.map((x) => x.id)).toEqual(['x']); expect(h.tanpaSibos.map((k) => k.nilai)).toEqual([91000])
  })
  it('pembayaran yang sudah dipastikan bendahara tidak tertukar dan tidak diusulkan lagi', () => {
    const pasti = (bank, alasan = '') => ({ tgl_bank: { pasti: { bank, alasan } } })
    const mut = [m('2026-11-17', 4000000, `${ref(13)}|BUDI|BIAYA PEMBELIAN PAGAR RUANG BACA`), m('2026-11-26', 4000000, `${ref(14)}|BUDI|BIAYA PEMELIHARAAN PAGAR JENDELA RUANG BACA`), m('2026-12-21', 2000000, `${ref(15)}|TONO|BIAYA BAHAN KEBUN`),
      m('2026-12-21', 660000, 'MPN 123456789012345'), m('2026-12-07', 300000, `${ref(16)}|RINA|BIAYA KONSUMSI UJIAN AKHIR`)]
    const daftar = (p) => [trx('pagar', 'Biaya Pemeliharaan Pagar Jendela Ruang Baca', 4000000, '2026-11-17', p ? pasti([{ tanggal: '2026-11-17', nilai: 4000000 }]) : {}),
      trx('kebun', 'Biaya Bahan Kebun Sekolah', 6660000, '2026-12-21', p ? pasti([{ tanggal: '2026-11-26', nilai: 4000000 }, { tanggal: '2026-12-21', nilai: 2000000 }], 'Salah tujuan') : {}),
      trx('makan', 'Biaya Konsumsi Ujian Akhir', 300000, '2026-12-11', { cara: 'siplah', tgl_terima: '2026-12-11', ...(p ? pasti([{ tanggal: '2026-12-07', nilai: 300000 }]) : {}) })]
    expect(jalan(daftar(false), mut).peta.pagar).toMatchObject({ tanggal: '2026-11-26', status: 'beda' })
    const h = jalan(daftar(true), mut)
    expect(h.usulan.map((u) => u.status)).toEqual(['sama', 'sama', 'sama']); expect(h.tanpaSibos.filter((k) => k.jenis !== 'pajak')).toEqual([])
    expect(h.peta.kebun).toMatchObject({ tanggal: '2026-12-21', pasti: 'Salah tujuan' }); expect(h.peta.makan).toMatchObject({ lunas: '2026-12-11', tanggal: '2026-12-07', langgar: [], yakin: 'tinggi' })
    // tanggal lunasnya diubah lagi sesudah dipastikan → kembali diusulkan
    expect(jalan([trx('y', 'Biaya Konsumsi Ujian Akhir', 300000, '2026-12-12', { tgl_bank: { pasti: { bank: [{ tanggal: '2026-12-07', nilai: 300000 }], lunas: '2026-12-11' } } })], mut).peta.y).toMatchObject({ pasti: '', status: 'beda' })
    // transfernya sudah tidak ada di rekening koran → kembali dicocokkan seperti biasa
    expect(jalan([trx('z', 'Biaya Konsumsi Ujian Akhir', 300000, '2026-12-07', pasti([{ tanggal: '2026-12-01', nilai: 300000 }]))], mut).peta.z).toMatchObject({ pasti: '', status: 'sama' })
  })
  it('tanggal kwitansi ikut hanya bila sama atau mendahului', () => {
    expect(dataTanggal({ tgl_lunas: '2026-11-05', tgl_kwitansi: '2026-11-05' }, '2026-11-09')).toEqual({ tgl_lunas: '2026-11-09', tgl_kwitansi: '2026-11-09' })
    expect(dataTanggal({ tgl_lunas: '2026-11-05', tgl_kwitansi: '2026-11-20' }, '2026-11-09').tgl_kwitansi).toBe('2026-11-20')
  })
  it('pembanding: tanggal ARKAS dari BNU, jurnal dari nama; jumlah empat sumber', () => {
    const b = trx('a', 'Biaya Cetak Spanduk', 60000, '2026-11-05', { bnu: { x: 'BNU 402' } })
    const arkas = { baris: [{ no: 1, tanggal: '2026-11-09', bukti: 'BNU402', keluar: 60000, terima: 0, jenis: 'belanja', uraian: 'Spanduk' }] }, jurnal = { baris: [{ uraian: 'Biaya Cetak  Spanduk', lunas: '2026-11-10', tanggal: '2026-11-04', keluar: 60000 }] }
    const mut = [m('2026-11-09', 60000, `${ref(13)}|RINA|BIAYA CETAK SPANDUK`)]
    expect(jalan([b], mut, { arkas, jurnal }).peta.a).toMatchObject({ arkas: '2026-11-09', jurnal: '2026-11-10' })
    expect(totalSumber([b], { koran: { mutasi: mut }, arkas, jurnal })).toEqual({ koran: 60000, arkas: 60000, jurnal: 60000, sibos: 60000 })
  })
})
