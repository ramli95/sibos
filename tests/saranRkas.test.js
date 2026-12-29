import { describe, it, expect } from 'vitest'
import { saranUraian, urutSaran, riwayatKaitan, itemDokumen } from '@/utils/saranRkas'
import { bnuIkutItem } from '@/utils/bnu'

const u = (id, uraian, harga, kode_kegiatan = '06.05.08', kode_rekening = '5.1.02.01.01.0012') => ({ id, uraian, harga, kode_kegiatan, kode_rekening })
const RKAS = [
  u('a4', 'Kertas HVS A4 75gsm', 64000), u('f4', 'Kertas HVS F4 75Gsm', 73000), u('b58', 'Buku Tulis 58 Lembar', 70000), u('b38', 'Buku Tulis 38 Lembar', 50000),
  u('hapus', 'Penghapus Whiteboard', 12000), u('papan', 'Papan Tulis Kecil', 200000, '05.08.04'), u('gel', 'Bolpoin Gel-Isi 12 Pcs', 42000), u('non', 'Bolpoin Non Gel-Isi 12 Pcs', 25500),
  u('lubang1', 'Pelubang Kertas-Uk. Besar', 55000), u('lubang2', 'Pelubang Kertas-Uk. Besar', 120000), u('aa', 'Baterai AA-Isi 2 Pcs', 10000), u('aaa', 'Baterai AAA-Isi 2 Pcs', 10000),
  u('mk1', 'Konsumsi Makan-Rapat', 30000, '06.05.06'), u('mk2', 'Konsumsi Makan-Rapat', 30000, '08.04.06'),
]
const KEG = { '06.05.06': 'Pelaksanaan Rapat Evaluasi Sekolah', '08.04.06': 'Pelaksanaan Penilaian Sumatif Akhir Semester' }
const id = (nama, harga, opsi) => saranUraian(nama, harga, RKAS, opsi).u?.id

describe('Saran uraian RKAS dari barang dokumen SIPLah', () => {
  it('harga membedakan barang yang namanya mirip', () => {
    expect([id('KERTAS HVS F4 70 GSM - MERK', 73000), id('Kertas HVS A4 Merk 70 grm', 64000), id('Buku Tulis Merk 38 Lmbr', 50000)]).toEqual(['f4', 'a4', 'b38'])
    expect([id('Punch Merk 40XL', 55000), id('Punch Merk 85XL', 120000)]).toEqual(['lubang1', 'lubang2'])
  })
  it('sebutan toko yang berbeda tetap dikenali', () => {
    expect([id('Penghapus Papan Tulis Merk', 12000), id('Ballpoin Pulpen Merk V3', 42000), id('Ballpoint Merk', 25500)]).toEqual(['hapus', 'gel', 'non'])
  })
  it('nama yang persis sama didahulukan, yang tidak meyakinkan dibiarkan kosong', () => {
    expect([id('Baterai AAA-Isi 2 Pcs', 10000), id('Baterai AA-Isi 2 Pcs', 10000)]).toEqual(['aaa', 'aa'])
    expect(saranUraian('Penghapus Papan Tulis Merk', 9999, [RKAS[5]])).toEqual({ u: null, opsi: [] })
    expect(saranUraian('Vas Bunga', 12000, RKAS)).toEqual({ u: null, opsi: [] })
    expect(urutSaran('Vas Bunga', 12000, RKAS)).toEqual([])
  })
  it('nama yang ada di beberapa kegiatan: dipilih dari nama pekerjaan, kalau tidak jelas ditawarkan', () => {
    const namaKegiatan = (k) => KEG[k] || ''
    expect(id('Konsumsi Makan', 30000, { pekerjaan: 'Biaya Konsumsi Penilaian Sumatif Akhir Semester', namaKegiatan })).toBe('mk2')
    const x = saranUraian('Konsumsi Makan', 30000, RKAS, { pekerjaan: 'Biaya Konsumsi', namaKegiatan })
    expect([x.u, x.opsi.map((o) => o.id)]).toEqual([null, ['mk1', 'mk2']])
  })
  it('kaitan yang pernah dipilih hanya menjadi cadangan', () => {
    const t = [{ id: 't1', tgl_lunas: '2026-02-01', item: [{ nama: 'Vas Bunga', harga: 15000, kode_kegiatan: '05.08.04', kode_rekening: '5.1.02.01.01.0012', uraian_rkas: 'Papan Tulis Kecil' }, { nama: 'Kertas HVS F4 Merk', harga: 73000, kode_kegiatan: '05.08.04', kode_rekening: '5.1.02.01.01.0012', uraian_rkas: 'Papan Tulis Kecil' }] }]
    expect(id('Vas Bunga', 16000, { riwayat: riwayatKaitan(t) })).toBe('papan')
    expect(id('Vas Bunga', 16000, { riwayat: riwayatKaitan(t, 't1') })).toBeUndefined()
    expect(id('Kertas HVS F4 Merk', 73000, { riwayat: riwayatKaitan(t) })).toBe('f4')
  })
  it('barang dokumen menjadi item belanja beserta kaitannya', () => {
    expect(itemDokumen({ nama: 'Cetak Spanduk', volume: 2, volume_pesan: 2, harga: 30000 }, RKAS[1])).toMatchObject({ jenis: 'jasa', volume_pesan: null, satuan: 'Buah', uraian_rkas: 'Kertas HVS F4 75Gsm', harga_rkas: 73000 })
    expect(itemDokumen({ nama: 'Map', volume: 3, volume_pesan: 4, satuan: 'PAK', harga: 5000 })).toEqual({ nama: 'Map', jenis: 'barang', volume: 3, volume_pesan: 4, satuan: 'PAK', harga: 5000 })
  })
  it('BNU ikut pindah saat item dikaitkan ke uraian lain', () => {
    expect(bnuIkutItem({ '-': 'BNU 51' }, ['06.05.08 5.1.02', '06.05.08 5.1.03'])).toEqual({ '06.05.08 5.1.02': 'BNU 51', '06.05.08 5.1.03': 'BNU 51' })
    expect(bnuIkutItem({ a: 'BNU 1', b: 'BNU 2' }, ['c'])).toEqual({ a: 'BNU 1', b: 'BNU 2' })
    expect(bnuIkutItem(null, ['c'])).toEqual({})
  })
})
