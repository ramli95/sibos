import { describe, it, expect } from 'vitest'
import { laporanMatriks } from '@/utils/laporanSekolah'

describe('urutan komponen penggunaan dana', () => {
  it('matriks SNP × komponen berurut a–l, bukan j, k, l lebih dulu', () => {
    const l = laporanMatriks({ uraian: [{ snp: '07', komponen: '12', jumlah: 300 }, { snp: '02', komponen: '01', jumlah: 200 }], belanja: [], dari: 0, sampai: 11, tahun: 2026, label: 'Setahun' })
    expect(l.kolom.map((k) => k.judul).join('')).toBe('SNPabcdefghijklJumlah')
    expect(l.baris.map((r) => [r.snp, l.kolom.map((k) => k.nilai(r)).slice(1)])).toEqual([['02', [200, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 200]], ['07', [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 300, 300]]])
  })
})
