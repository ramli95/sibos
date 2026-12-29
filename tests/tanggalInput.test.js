import { describe, expect, it } from 'vitest'
import { bacaTanggal, geserHari, kotakBulan, lengkapiTanggal, tanggalSekitar, teksTanggal } from '../src/utils/tanggalInput'
import { URUTAN_TANGGAL } from '../src/utils/belanja'

describe('isian tanggal', () => {
  it('membaca tanggal yang diketik', () => {
    expect(['12/2/2026', '12-02-26', '12022026', '2026-02-12'].map((t) => bacaTanggal(t))).toEqual(Array(4).fill('2026-02-12'))
    expect(bacaTanggal('12/2', 2025)).toBe('2025-02-12'); expect(bacaTanggal('')).toBe('')
    expect(['30/02/2026', '12', 'abc', '1/13/2026'].map((t) => bacaTanggal(t))).toEqual([null, null, null, null]); expect(teksTanggal('2026-02-03')).toBe('03/02/2026')
  })
  it('kalender mulai hari Senin; geser hari melewati bulan', () => {
    const k = kotakBulan(2026, 1); expect(k).toHaveLength(42); expect(k[0]).toEqual({ iso: '2026-01-26', tgl: 26, luar: true }); expect(k[6]).toMatchObject({ iso: '2026-02-01', luar: false })
    expect(geserHari('2026-02-28', 1)).toBe('2026-03-01')
  })
  it('acuan = tanggal terisi terdekat, yang sebelumnya didahulukan', () => {
    const b = { tgl_pesanan: '2026-02-03', tgl_terima: '2026-02-10', tgl_lunas: '2026-03-02' }
    expect(tanggalSekitar(b, 'tgl_proforma', URUTAN_TANGGAL)).toMatchObject({ iso: '2026-02-10', kunci: 'tgl_terima' })
    expect(tanggalSekitar({ tgl_lunas: '2026-03-02' }, 'tgl_pesanan', URUTAN_TANGGAL).iso).toBe('2026-03-02'); expect(tanggalSekitar({}, 'tgl_terima', URUTAN_TANGGAL)).toBe(null)
  })
  it('melengkapi yang diapit tanggal lain; tidak pernah mengisi tanggal lunas atau BAST yang belum terjadi', () => {
    expect(lengkapiTanggal({ tgl_pesanan: '2026-02-03', tgl_terima: '2026-02-10', tgl_lunas: '2026-03-02' }, URUTAN_TANGGAL)).toEqual({ tgl_proforma: '2026-02-10', tgl_invoice: '2026-02-10', tgl_kwitansi: '2026-03-02' })
    expect(lengkapiTanggal({ tgl_pesanan: '2026-02-03' }, URUTAN_TANGGAL)).toEqual({})
    expect(lengkapiTanggal({ tgl_lunas: '2026-03-02', tgl_kwitansi: '2026-03-02' }, URUTAN_TANGGAL).tgl_pesanan).toBe('2026-03-02')
  })
})
