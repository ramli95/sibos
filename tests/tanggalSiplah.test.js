import { describe, expect, it } from 'vitest'
import { rincianSudahCocok, tanggalBank, tanggalSiplah, teksTanggalUbah } from '../src/utils/gabungSiplah'
import { periksaUrutanTanggal } from '../src/utils/belanja'
import { uraikanSiplah } from '../src/utils/siplahPdf'

const lama = { cara: 'siplah', tgl_pesanan: '2026-02-19', tgl_terima: '2026-02-19', tgl_lunas: '2026-02-19', tgl_kwitansi: '2026-02-19' }
const dok = { tgl_pesanan: '2026-02-17', tgl_terima: '2026-02-18', tgl_invoice: '2026-02-20', tgl_lunas: '2026-02-20' }
const sesudah = (b, h, o) => ({ ...b, ...tanggalSiplah(b, h, o).isi })

describe('tanggal transaksi SIPLah mengikuti dokumen', () => {
  it('tanggal perkiraan lama diganti tanggal dokumen, tidak ada peringatan urutan', () => {
    const b = sesudah(lama, dok)
    expect(b).toMatchObject({ tgl_pesanan: '2026-02-17', tgl_terima: '2026-02-18', tgl_invoice: '2026-02-20', tgl_lunas: '2026-02-20', tgl_kwitansi: '2026-02-20' })
    expect(periksaUrutanTanggal(b)).toEqual([])
    expect(teksTanggalUbah(tanggalSiplah(lama, dok).ubah)).toBe('tanggal mengikuti dokumen: pesanan 19/02 → 17/02, BAST 19/02 → 18/02, lunas 19/02 → 20/02')
    expect(tanggalSiplah(b, dok)).toEqual({ isi: {}, ubah: [] })
  })
  it('diunggah satu per satu: yang belum ada dokumennya hanya digeser bila bertabrakan', () => {
    let b = sesudah(lama, { tgl_pesanan: '2026-02-20' })
    expect(b).toMatchObject({ tgl_pesanan: '2026-02-20', tgl_terima: '2026-02-20', tgl_lunas: '2026-02-20' }); expect(periksaUrutanTanggal(b)).toEqual([])
    b = sesudah(lama, { tgl_terima: '2026-02-16' })
    expect(b).toMatchObject({ tgl_pesanan: '2026-02-16', tgl_terima: '2026-02-16', tgl_lunas: '2026-02-19' })
    expect(sesudah({ cara: 'siplah', tgl_pesanan: '2026-12-29' }, { tgl_pesanan: '2026-02-17' })).toEqual({ cara: 'siplah', tgl_pesanan: '2026-02-17' }) // tidak mengisi tanggal lunas
  })
  it('tanggal lunas ikut rekening koran walau invoice mitra terbit sesudahnya', () => {
    const mutasi = [{ tanggal: '2026-02-19', debit: 1002900 }, { tanggal: '2026-02-18', debit: 700000 }]
    const b = sesudah(lama, dok, { mutasi, nilai: 1000000 })
    expect(b).toMatchObject({ tgl_lunas: '2026-02-19', tgl_invoice: '2026-02-20', tgl_kwitansi: '2026-02-20' }); expect(periksaUrutanTanggal(b)).toEqual([])
    expect(periksaUrutanTanggal({ ...b, cara: 'non_siplah' })).toHaveLength(1) // Non-SIPLah tetap dikunci
  })
  it('rekening koran dipakai hanya bila pasti', () => {
    const m = (...t) => t.map((tanggal) => ({ tanggal, debit: 60000 }))
    expect(tanggalBank(m('2026-02-20', '2026-02-18'), 60000, '2026-02-20')).toBe('2026-02-20')
    expect(tanggalBank(m('2026-02-19', '2026-02-18'), 60000, '2026-02-20')).toBe('')
    expect(tanggalBank(m('2026-02-16'), 60000, '2026-02-20', '2026-02-18')).toBe('') // sebelum BAST: pembayaran lain
    expect(tanggalBank(m('2026-02-10'), 60000, '2026-02-20')).toBe(''); expect(tanggalBank(m('2026-02-20'), 50000, '2026-02-20')).toBe(''); expect(tanggalBank([], 0, '')).toBe('')
  })
  it('barang dari PDF tidak ditambahkan bila jumlah rincian sudah cocok', () => {
    const item = [{ volume: 10, harga: 1800000 }]
    expect(rincianSudahCocok(18000000, { total: 18000000, item })).toBe(true); expect(rincianSudahCocok(18000000, { item })).toBe(true); expect(rincianSudahCocok(17999997, { total: 18000000, item })).toBe(true)
    expect(rincianSudahCocok(0, { total: 18000000, item })).toBe(false); expect(rincianSudahCocok(9000000, { total: 18000000, item })).toBe(false); expect(rincianSudahCocok(5000, { item: [] })).toBe(false)
  })
  it('halaman lanjutan proforma tidak terbaca sebagai invoice', () => {
    const pro = [['PROFORMA INVOICE | Mitra Contoh', 'Nomor | : PRF-1', 'Tanggal Invoice | : 03 Februari 2026'], ['1. DPP Nilai Lain', '2. Dikenakan PPh Pasal 22 dari nilai invoice di luar PPN', 'https://contoh/proforma-invoice/unduh']]
    const h = uraikanSiplah([{ nama: 'a.pdf', halaman: pro }])
    expect(h.berkas[0].semua).toEqual(['proforma']); expect(h.tgl_lunas).toBe('')
    expect(uraikanSiplah([{ nama: 'a.pdf', halaman: [...pro, ['INVOICE', 'No. Invoice | : INV-1', 'Tanggal Invoice | : 5 Februari 2026']] }])).toMatchObject({ tgl_invoice: '2026-02-05', tgl_lunas: '2026-02-05' })
  })
})
