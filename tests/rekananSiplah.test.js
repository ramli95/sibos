import { describe, it, expect } from 'vitest'
import { cariRekanan, rekananDariPdf, nilaiMitra, centangPpn } from '@/utils/rekananSiplah'
import { uraikanSiplah } from '@/utils/siplahPdf'

const R = [
  { id: 'c', nama_usaha: 'Toko Contoh Celebes', pemilik: 'Budi Contoh', npwp: '1111111111111111', aktif: true },
  { id: 'n', nama_usaha: 'Toko Contoh Nusantara', pemilik: 'Budi Contoh', npwp: '22.222.222.2-222.000', aktif: true },
  { id: 'x', nama_usaha: 'CV Lain', pemilik: 'Siti', npwp: '', aktif: true },
]
describe('Toko pada dokumen SIPLah', () => {
  it('nama toko didahulukan dari NPWP karena satu pemilik bisa punya beberapa toko', () => {
    expect(cariRekanan(R, { nama_usaha: 'TOKO CONTOH NUSANTARA', npwp: '1111111111111111' }).id).toBe('n')
    expect(cariRekanan(R, { nama_usaha: 'Toko Contoh Celebes', npwp: '' }).id).toBe('c')
  })
  it('dokumen yang hanya memuat nama pemilik dikenali lewat NPWP; toko lain dengan NPWP sama tidak dipakai', () => {
    expect(cariRekanan(R, { nama_usaha: 'BUDI CONTOH', npwp: '1111111111111111' }).id).toBe('c')
    expect(cariRekanan(R, { nama_usaha: '', npwp: '1111111111111111' }).id).toBe('c')
    expect(cariRekanan(R, { nama_usaha: 'Toko Ketiga', npwp: '1111111111111111' })).toBeNull()
    expect(cariRekanan(R, { nama_usaha: 'Toko Baru', npwp: '' })).toBeNull()
    expect(cariRekanan([], {})).toBeNull()
  })
  it('rekanan baru dari dokumen', () => {
    expect(rekananDariPdf({ nama_usaha: 'CV Baru', npwp: '333' }, 'Telkom')).toMatchObject({ nama_usaha: 'CV Baru', bentuk_usaha: 'badan', siplah: true, mitra_siplah: 'Telkom', aktif: true })
  })
  it('centang PPN bawaan migrasi dinyalakan hanya bila dokumennya memuat PPN', () => {
    expect(centangPpn({ ppn_siplah: false, pph22_siplah: false }, 9000)).toEqual({ ppn_siplah: true, pph22_siplah: false })
    expect([centangPpn({ ppn_siplah: false }, 0), centangPpn({ ppn_siplah: true }, 9000), centangPpn({}, 9000), centangPpn(null, 9000)]).toEqual([null, null, null, null])
  })
  it('PPN & PPh 22 dari dokumen berharga; BAST atau kuitansi saja tidak menghapus nilai lama', () => {
    const lama = { ppn: 99000, pph22: 4500, total_dokumen: 1000000 }
    expect(nilaiMitra({ total: 1000000, ppn: 99100, pph22: 4505, berkas: [{ semua: ['invoice'] }] }, lama)).toEqual({ ppn: 99100, pph22: 4505, total_dokumen: 1000000 })
    expect(nilaiMitra({ total: 0, ppn: 0, pph22: 0, berkas: [{ semua: ['bast'] }] }, lama)).toEqual(lama)
    expect(nilaiMitra({ total: 62026, ppn: 0, pph22: 0, berkas: [{ semua: ['kwitansi'] }] }, lama)).toEqual(lama)
    expect(nilaiMitra({ total: 500000, ppn: 0, pph22: 2500, berkas: [{ semua: ['sp'] }] })).toEqual({ ppn: 0, pph22: 2500, total_dokumen: 500000 })
  })
})
describe('Pembaca surat pesanan Telkom', () => {
  it('harga dan PPN yang menempel tetap terbaca, dan mitranya dikenali dari surat pesanan saja', () => {
    const h = uraikanSiplah([{ nama: 'Surat-Pesanan.pdf', halaman: [[
      'Surat Pesanan', 'Nomor Surat Pesanan | SPK-202601011234567-1234567', 'RINCIAN PEKERJAAN', 'Barang/Jasa | Harga | PPN | Qty Satuan | Total Harga',
      'Barang Murah | Rp9.009 | Rp991 | 8 Buah | Rp72.072', 'Barang Mahal | Rp112.612 Rp12.388 | 1 Kaleng | Rp112.612', 'Ongkos Kirim (0.0 Kg) | Rp0 | Rp0 | 1 | Rp0',
      'PPN 12% * | Rp20.316', 'Total Pembayaran | Rp205.000', 'SIPLah Surat Pesanan SPK-202601011234567-1234567 | Halaman 1 dari 1',
    ]] }])
    expect(h.mitra).toBe('Telkom')
    expect(h.item.map((i) => [i.nama, i.volume, i.harga])).toEqual([['Barang Murah', 8, 10000], ['Barang Mahal', 1, 125000]])
    expect(h.total).toBe(205000)
  })
})
