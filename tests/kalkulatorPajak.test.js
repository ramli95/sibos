import { describe, it, expect } from 'vitest'
import { bulat, hitungPpn, hitungPersen, grossUp } from '@/utils/kalkulatorPajak'
import { pph21Penerima } from '@/utils/pajak'

describe('kalkulator pajak', () => {
  it('pembulatan rupiah penuh', () => {
    expect([bulat(10.49), bulat(10.5), bulat(10.5, 'bawah'), bulat(10.01, 'atas'), bulat(0.1 + 0.2 + 9.2)]).toEqual([10, 11, 10, 11, 10])
  })
  it('PPN dari harga termasuk PPN & dari DPP', () => {
    const a = hitungPpn({ nilai: 2_220_000, termasuk: true })
    expect([a.dpp, a.ppn]).toEqual([2_000_000, 220_000])
    const b = hitungPpn({ nilai: 2_342_343, termasuk: false, mode: 'bawah' })
    expect(b.ppn).toBe(257_657) // contoh Kring Pajak: 257.657,73 → ke bawah
    expect(hitungPpn({ nilai: 2_342_343, termasuk: false }).ppn).toBe(257_658)
    expect(b.varian).toHaveLength(6)
    expect(a.varian).toHaveLength(9)
    expect(hitungPpn({ nilai: 1_234_567, mode: 'bawah' }).varian.find((v) => v.metode === 'dari_harga' && v.mode === 'bawah').ppn).toBe(122_344)
  })
  it('selisih pembulatan antar cara terlihat', () => {
    const h = hitungPpn({ nilai: 1_234_567, termasuk: true, items: [617_284, 617_283] })
    const nilai = new Set(h.varian.map((v) => v.ppn))
    expect(nilai.size).toBeGreaterThan(1)
    expect(h.perBarang).toHaveLength(3)
  })
  it('PPh persen & gross-up', () => {
    expect(hitungPersen({ nilai: 3_330_000, tarif: 2, termasukPpn: true })).toEqual({ dpp: 3_000_000, tarif: 2, pajak: 60_000 })
    const f = (b) => pph21Penerima({ kategori_pph21: 'bukan_pegawai', npwp: '1' }, 'honor', b).nilai
    const g = grossUp(1_000_000, f)
    expect(g.bruto - g.pajak).toBeGreaterThanOrEqual(1_000_000)
    expect(g.bruto - 1 - f(g.bruto - 1)).toBeLessThan(1_000_000)
  })
})
