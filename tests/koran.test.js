// Satu rekening koran untuk Buku Kas dan Rekonsiliasi: pembaruan per bulan, tanda lama terbawa — data tiruan
import { describe, it, expect } from 'vitest'
import { susunKoran, bawaTanda } from '@/utils/koran'
import { koranDariBukuKas } from '@/utils/rekon/muat'

const m = (tanggal, keluar, saldo, x = {}) => ({ no: 1, tanggal, uraian: `Bayar ${keluar}`, debit: keluar > 0 ? keluar : 0, kredit: keluar < 0 ? -keluar : 0, saldo, ...x })
const baca = (mutasi, x = {}) => ({ mutasi, saldo_awal: mutasi[0].saldo + mutasi[0].debit - mutasi[0].kredit, peringatan: [], ...x })
const nov = [m('2026-11-03', -1000, 1000), m('2026-11-20', 400, 600)]
const des = [m('2026-12-04', 100, 500), m('2026-12-21', 200, 300)]
const simpan = (hasil, lama = []) => susunKoran(hasil, 2026, lama, 'Koran.pdf').map((x) => ({ id: x.id, ...x.data }))

describe('rekening koran satu simpanan', () => {
  it('dipecah per bulan; tahun lain tidak ikut; nomor rekening & catatan bacaan ikut tersimpan', () => {
    const r = susunKoran(baca([m('2025-12-30', 50, 0), ...nov, ...des], { no_rekening: '123', peringatan: ['2026-12-04: periksa', 'Saldo awal tertulis 5'] }), 2026)
    expect(r.map((x) => [x.id, x.ada, x.data.saldo_awal, x.data.saldo_akhir, x.data.no_rekening])).toEqual([['2026-11', false, 0, 600, '123'], ['2026-12', false, 600, 300, '123']])
    expect(r[1].data.peringatan).toEqual(['2026-12-04: periksa'])
  })
  it('unggahan lebih baru melengkapi bulan yang sama; pasangan manual & yang diabaikan tidak hilang', () => {
    const lama = simpan(baca([...nov, { ...des[0], id_bku: 'x1' }, { ...des[1], abaikan: true, alasan_abaikan: 'koreksi' }]))
    const r = susunKoran(baca([...nov, ...des, m('2026-12-25', 300, 0)]), 2026, lama)
    expect(r.map((x) => [x.id, x.ada, x.sama, x.mundur])).toEqual([['2026-11', true, true, false], ['2026-12', true, false, false]])
    expect(r[1].data.mutasi.map((x) => [x.no, x.id_bku || null, !!x.abaikan])).toEqual([[1, 'x1', false], [2, null, true], [3, null, false]])
    expect(r[1].data).toMatchObject({ saldo_awal: 600, saldo_akhir: 0 })
    expect(bawaTanda([], des)).toBe(des)
  })
  it('berkas lama yang kurang lengkap ditandai; berkas yang mulai di tengah bulan disambung bila saldonya bersambung', () => {
    const lama = simpan(baca([...des, m('2026-12-25', 300, 0)]))
    expect(susunKoran(baca(des), 2026, lama)[0]).toMatchObject({ mundur: true, sampai: '2026-12-21', sampaiLama: '2026-12-25' })
    const sambung = susunKoran(baca([m('2026-12-25', 300, 0), m('2026-12-29', -900, 900)]), 2026, lama)[0]
    expect(sambung).toMatchObject({ mundur: false, data: { saldo_awal: 600, saldo_akhir: 900 } }); expect(sambung.data.mutasi.map((x) => x.tanggal)).toEqual(['2026-12-04', '2026-12-21', '2026-12-25', '2026-12-29'])
    expect(susunKoran(baca([m('2026-12-25', 300, 50)]), 2026, lama)[0].mundur).toBe(true)
  })
  it('Rekonsiliasi memakai gabungan semua bulan dari simpanan yang sama', () => {
    const k = koranDariBukuKas(simpan(baca([...nov, ...des], { no_rekening: '123', nama_rekening: 'SEKOLAH' })))
    expect(k).toMatchObject({ saldo_awal: 0, saldo_akhir: 300, no_rekening: '123', nama_rekening: 'SEKOLAH' }); expect(k.mutasi.map((x) => x.no)).toEqual([1, 2, 3, 4])
    expect(koranDariBukuKas([])).toBeNull()
  })
})
