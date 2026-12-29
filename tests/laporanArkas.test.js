import { describe, expect, it } from 'vitest'
import { daftarKewajiban } from '../src/utils/pajak'
import { susunBaris } from '../src/utils/bku'
import { belanjaArkas, bukuArkas, objekArkas, barangArkas, k7Arkas, realisasiArkas, sptjmArkas, sumberDanaArkas } from '../src/utils/laporanArkas'
import { bandingBelanja } from '../src/utils/bandingCetak'
import { DOK_CETAK, PILIHAN_PERIODE, periodeCetak, periodeDariBuku, keCetak } from '../src/config/pusatCetak'

const item = (nama, jumlah, kegiatan, rekening, x = {}) => ({ nama: `SPJ ${nama}`, uraian_rkas: nama, volume: 2, harga: jumlah / 2, jumlah, kode_kegiatan: kegiatan, kode_rekening: rekening, ...x })
const belanja = [
  { id: 'a', status: 'lunas', jenis: 'pengadaan', cara: 'siplah', tgl_lunas: '2026-04-10', nama_pekerjaan: 'Printer', total: 1000000, bnu: { '05.09.04 5.2.02.06.01.0004': 'BNU 100' }, item: [item('Printer', 1000000, '05.09.04', '5.2.02.06.01.0004')] },
  { id: 'b', status: 'lunas', jenis: 'pengadaan', cara: 'non_siplah', cara_pajak: 'potong', tgl_lunas: '2026-05-04', nama_pekerjaan: 'ATK', total: 2220000, bnu: { '06.05.08 5.1.02.01.01.0012': 'BNU 126' },
    item: [item('Kertas', 1220000, '06.05.08', '5.1.02.01.01.0012'), item('Spidol', 1000000, '06.05.08', '5.1.02.01.01.0012')], pajak: [{ jenis: 'PPN', kunci: 'ppn', tarif: 11, dasar: 2000000, nilai: 220000, cara: 'pungut' }],
    biaya_admin: { ada: true, nilai: 2900, uraian: { uraian_rkas: 'Biaya Admin Transfer Antar Bank', kode_kegiatan: '07.05.01', kode_rekening: '5.1.02.01.01.0012' } } },
  { id: 'c', status: 'lunas', jenis: 'pengadaan', cara: 'non_siplah', cara_bayar: 'tunai', tgl_lunas: '2026-05-04', nama_pekerjaan: 'Konsumsi', total: 300000, bnu: { '03.03.21 5.1.02.01.01.0052': 'BNU 125' }, item: [item('Konsumsi', 300000, '03.03.21', '5.1.02.01.01.0052')] },
  { id: 'd', status: 'dipesan', jenis: 'pengadaan', cara: 'non_siplah', tgl_pesanan: '2026-05-05', nama_pekerjaan: 'Belum lunas', total: 5, item: [item('X', 5, '06.05.08', '5.1.02.01.01.0012')] },
]
const kas = [{ id: 'k1', jenis: 'terima_dana', tanggal: '2026-01-20', nilai: 10000000, uraian: 'Dana Tahap 1' }, { id: 'k2', jenis: 'tarik_tunai', tanggal: '2026-05-02', nilai: 500000, uraian: 'Tarik tunai' }]
const kewajiban = daftarKewajiban(belanja, [])
const data = { belanja, kewajiban, baris: susunBaris({ belanja, kewajiban, setoran: [], kas }), uraian: [{ kode_rekening: '5.1.02.01.01.0012', jumlah: 9000000 }, { kode_rekening: '5.2.02.06.01.0004', jumlah: 1000000 }], namaKegiatan: (k) => `Kegiatan ${k}` }
const MEI = ['2026-05-01', '2026-05-31']

describe('laporan format ARKAS', () => {
  it('satu baris per uraian RKAS; biaya admin tersendiri dengan nomor bukti yang sama', () => {
    const b = belanjaArkas(belanja).filter((x) => x.tanggal.startsWith('2026-05'))
    expect(b.map((x) => [x.bukti, x.uraian, x.jumlah])).toEqual([['BNU125', 'Konsumsi', 300000], ['BNU126', 'Kertas', 1220000], ['BNU126', 'Spidol', 1000000], ['BNU126', 'Biaya Admin Transfer Antar Bank', 2900]])
    expect(b[0].kegiatan).toBe('03.03.21.')
  })
  it('BKU: saldo bulan lalu, pajak mendahului belanja, ditutup baris bunga; saldo = bank + tunai + pajak belum disetor', () => {
    const b = bukuArkas(data, ...MEI)
    expect(b.baris.slice(0, 2).map((x) => [x.uraian, x.masuk])).toEqual([['Saldo Bank Bulan April 2026', 9000000], ['Saldo Tunai Bulan April 2026', 0]])
    expect(b.baris.map((x) => x.uraian)).toEqual(['Saldo Bank Bulan April 2026', 'Saldo Tunai Bulan April 2026', 'Konsumsi', 'Terima PPN Kegiatan 06.05.08', 'Kertas', 'Spidol', 'Biaya Admin Transfer Antar Bank', 'Bunga Bank', 'Pajak Bunga'])
    expect(b.saldo).toBe(9000000 - 2522900 + 220000)
    expect(b.akhir).toMatchObject({ bank: 9000000 - 500000 - 2222900, tunai: 200000, pajak: 220000, total: b.saldo })
    expect(b.masuk - b.keluar).toBe(b.saldo)
  })
  it('buku bank & tunai tanpa baris pajak, pergeseran tunai ikut; saldonya sama dengan penutup BKU', () => {
    const bank = bukuArkas(data, ...MEI, 'bank'), tunai = bukuArkas(data, ...MEI, 'tunai')
    expect(bank.baris.some((x) => x.jenis === 'pajak')).toBe(false)
    expect(bank.saldo).toBe(bank.akhir.bank); expect(tunai.saldo).toBe(tunai.akhir.tunai)
    expect(tunai.baris.map((x) => x.uraian)).toEqual(['Saldo Tunai Bulan April 2026', 'Tarik tunai', 'Konsumsi'])
  })
  it('rincian objek: anggaran = dana tersedia; per rekening = sisa pagu', () => {
    const o = objekArkas(data, ...MEI)
    expect([o.anggaran, o.total, o.baris.at(-1).sisa]).toEqual([9000000, 2522900, 9000000 - 2522900])
    expect(objekArkas(data, ...MEI, '5.1.02.01.01.0012')).toMatchObject({ anggaran: 9000000, total: 2222900 })
  })
  it('konsumsi tidak masuk Barang Habis Pakai; K7, realisasi, dan SPTJM berjumlah sama', () => {
    expect(barangArkas(data, ...MEI, 'bhp').total).toBe(2222900)
    expect(barangArkas(data, '2026-04-01', '2026-04-30', 'bhm').baris.map((x) => x.uraian)).toEqual(['Printer'])
    const k = k7Arkas(data, ...MEI), r = realisasiArkas(data, ...MEI), s = sptjmArkas(data, ...MEI)
    expect(k.baris.find((g) => g.kode === '06').sel[4]).toBe(2220000)
    expect([k.total, r.total.kini, s.keluar]).toEqual([2522900, 2522900, 2522900])
    expect(r.baris.find((g) => g.kode === '5.2.02')).toMatchObject({ lalu: 1000000, kini: 0, selisih: 0 })
    expect(s.awal + s.terima - s.keluar).toBe(s.sisa); expect(s.sisa).toBe(s.bank + s.tunai); expect(k.akhir).toBe(s.sisa)
  })
  it('nama dana mengikuti versi RKAS', () => {
    expect(sumberDanaArkas([{ jenis: 'murni' }, { jenis: 'perubahan' }, { jenis: 'pergeseran', berlaku: true }])).toBe('BOSP Reguler Perubahan Revisi Ke 1')
    expect(sumberDanaArkas([{ jenis: 'murni', berlaku: true }])).toBe('BOSP Reguler')
  })
})

describe('Pusat Cetak', () => {
  it('semua pilihan periode menghasilkan rentang yang benar', () => {
    expect(periodeCetak('b2', 2026)).toMatchObject({ dari: '2026-02-01', sampai: '2026-02-28', bulanan: true, besar: 'BULAN : FEBRUARI TAHUN : 2026' })
    expect(periodeCetak('tahap2', 2026)).toMatchObject({ dari: '2026-07-01', sampai: '2026-12-31' })
    expect(periodeCetak('tw2', 2026)).toMatchObject({ dari: '2026-04-01', sampai: '2026-06-30' })
    expect(periodeCetak('rentang', 2026, { dari: '2026-05-10', sampai: '2026-03-02' })).toMatchObject({ dari: '2026-03-02', sampai: '2026-05-10', bulanDari: 2, bulanSampai: 4 })
    PILIHAN_PERIODE.flatMap((g) => g.isi).filter((p) => p.kunci !== 'rentang').forEach((p) => expect(periodeCetak(p.kunci, 2026).kunci).toBe(p.kunci))
    expect(periodeDariBuku('b0')).toBe('b1')
    expect(keCetak('arkas', 'bku', 4)).toEqual({ path: '/cetak/arkas', query: { dok: 'bku', periode: 'b5', lihat: 1 } })
  })
  it('kunci dokumen tidak ganda dalam satu format', () => { Object.values(DOK_CETAK).forEach((d) => expect(new Set(d.map((x) => x.kunci)).size).toBe(d.length)) })
  it('membandingkan belanja dengan dokumen ARKAS yang diunggah', () => {
    const per = periodeCetak('b5', 2026), dok = (n) => ({ arkas: { baris: [{ tanggal: '2026-05-04', jenis: 'belanja', keluar: n }, { tanggal: '2026-05-04', jenis: 'pajak_setor', keluar: 9 }] } })
    expect(bandingBelanja(dok(2522900), belanja, 'arkas', per)).toMatchObject({ status: 'sama', sibos: 2522900 })
    expect(bandingBelanja(dok(100), belanja, 'arkas', per)).toMatchObject({ status: 'beda', luar: 100, bulan: [4] })
    expect(bandingBelanja({}, belanja, 'arkas', per)).toMatchObject({ status: 'kosong', kosong: [4] })
  })
})
