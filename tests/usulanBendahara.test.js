import { describe, it, expect } from 'vitest'
import { pangkatGol, jenjangDari, jabatanLengkap, hpLokal, pisahGelar, samaOrang } from '@/config/usulanBendahara'

describe('usulan bendahara', () => {
  it('menyusun pangkat, jenjang, jabatan, dan No HP dari Data Pegawai', () => {
    expect(pangkatGol({ pangkat: 'Penata Muda Tingkat I', golongan: 'III/b' })).toBe('Penata Muda Tingkat I/III.b')
    expect(jenjangDari('Guru BK', 'III/b')).toBe('Ahli Pertama')
    expect(jenjangDari('', 'IV/b')).toBe('Ahli Madya')
    expect(jabatanLengkap('Guru BK', 'Ahli Pertama')).toBe('Guru Ahli Pertama – Bimbingan dan Konseling (BK)')
    expect(hpLokal('6285240572160')).toBe('0852 4057 2160')
  })
  it('mengenali orang yang sama dan memisah gelar', () => {
    expect(pisahGelar('Ramli, S.Pd., M.Pd., Gr.')).toEqual({ nama: 'Ramli', gelar: 'S.Pd., M.Pd., Gr.' })
    expect(samaOrang({ nama: 'Ramli, S.Pd.', nip: '199511152020121007' }, { nama: 'RAMLI', nip: '19951115 202012 1 007' })).toBe(true)
    expect(samaOrang({ nama: 'Ramli', nip: '1' }, { nama: 'Soba', nip: '2' })).toBe(false)
  })
})
