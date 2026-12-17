// Uji fungsi inti SIBOS (npm test): angka & terbilang, tanggal lokal, diskon, pangkat, PPh 21 penerima honor
import { describe, it, expect } from 'vitest'
import { terbilang, rupiah, keIso, dariIso } from '@/utils/format'
import { terapkanDiskon, nilaiDiskon, rapikanItem, totalItem, diskonItem, itemKotor } from '@/utils/belanja'
import { pangkatLengkap } from '@/utils/validasi'

describe('format', () => {
  it('terbilang & rupiah', () => {
    expect(terbilang(1001)).toBe('Seribu satu rupiah')
    expect(terbilang(1500000000)).toBe('Satu miliar lima ratus juta rupiah')
    expect(rupiah(1234567)).toBe('Rp1.234.567')
  })
  it('tanggal lokal tidak bergeser zona waktu', () => {
    expect(keIso(new Date(2026, 0, 31))).toBe('2026-01-31')
    expect(keIso(dariIso('2026-02-28'))).toBe('2026-02-28')
  })
})

describe('diskon rekanan', () => {
  const it0 = [{ nama: 'a', volume: 3, harga: 333 }, { nama: 'b', volume: 1, harga: 1000 }, { nama: 'c', volume: 7, harga: 1 }].map(rapikanItem)
  const kotor = totalItem(it0)
  it.each([
    [{ ada: true, jenis: 'persen', nilai: 10 }, Math.round(kotor * 0.1)],
    [{ ada: true, jenis: 'persen', nilai: '12,5' }, Math.round(kotor * 0.125)],
    [{ ada: true, jenis: 'nominal', nilai: 500 }, 500],
    [{ ada: true, jenis: 'nominal', nilai: 999999 }, kotor],
    [{ ada: false, jenis: 'persen', nilai: 50 }, 0],
  ])('%j', (d, potong) => {
    const r = terapkanDiskon(it0, d)
    expect(nilaiDiskon(d, kotor)).toBe(potong)
    expect(diskonItem(r)).toBe(potong) // seluruh diskon terbagi habis ke item
    expect(totalItem(r)).toBe(kotor - potong)
    expect(totalItem(itemKotor(r))).toBe(kotor) // dokumen tetap bisa menampilkan harga sebelum diskon
    r.forEach((x) => expect(x.jumlah).toBeGreaterThanOrEqual(0))
  })
  it('diskon dimatikan mengembalikan nilai kotor', () => {
    const r = terapkanDiskon(terapkanDiskon(it0, { ada: true, jenis: 'persen', nilai: 10 }), { ada: false })
    expect(totalItem(r)).toBe(kotor)
  })
})

describe('pangkat pejabat', () => {
  it.each([
    ['Pembina Tk. I/IV.b', '', 'Pembina Tingkat I, IV.b'],
    ['Pembina Tingkat I', '', 'Pembina Tingkat I, IV.b'],
    ['Penata Muda Tingkat I', 'III/b', 'Penata Muda Tingkat I, III.b'],
    ['', '', ''],
  ])('%s %s', (p, g, hasil) => expect(pangkatLengkap(p, g)).toBe(hasil))
})
