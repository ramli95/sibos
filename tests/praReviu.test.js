import { describe, it, expect } from 'vitest'
import { periksaSpj } from '@/utils/praReviu'

const toko = { nama_usaha: 'Toko Sinar Jaya', npwp: '', status_pkp: true }
const nota = (id, tgl, total, extra = {}) => ({ id, status: 'lunas', jenis: 'barang', cara: 'luring', nama_pekerjaan: `ATK ${id}`, tgl_pesanan: tgl, tgl_terima: tgl, tgl_lunas: tgl, total, rekanan: toko, sumber: 'migrasi', item: [{ kode_kegiatan: '05.05.01', jumlah: total }], pajak: [], ...extra })

describe('pra-reviu SPJ', () => {
  const data = {
    tahun: 2026,
    hariIni: new Date('2026-12-20T00:00:00'),
    pagu: 100_000_000,
    uraian: [
      { kode_kegiatan: '07.12.01', jumlah: 25_000_000 }, // honor 25% > 20%
      { kode_kegiatan: '02.02.01', jumlah: 5_000_000 }, // perpustakaan 5% < 10%
      { kode_kegiatan: '05.05.01', jumlah: 70_000_000 },
    ],
    pegawai: [{ id: 'g1', nama: 'Budi', jabatan: 'Guru IPA', status_kepegawaian: 'PNS', nip: '1980' }],
    belanja: [
      nota('a', '2026-10-14', 1_950_000), nota('b', '2026-10-14', 1_950_000), nota('c', '2026-10-15', 1_950_000),
      nota('d', '2026-10-01', 3_000_000, { tgl_terima: '2026-10-20', tgl_lunas: '2026-10-15', rekanan: { nama_usaha: 'CV Lain', npwp: '01.234' } }),
      { id: 'h', status: 'lunas', jenis: 'honor', nama_pekerjaan: 'Honor Oktober', tgl_kegiatan: '2026-10-31', tgl_lunas: '2026-10-31', total: 1_000_000, item: [{ kode_kegiatan: '07.12.01', jumlah: 1_000_000 }], penerima: [{ sumber: 'pegawai', id: 'g1', nama: 'Budi', bruto: 1_000_000 }] },
    ],
    kewajiban: [{ id: 'k1', id_belanja: 'd', jenis: 'PPh 22', cara: 'pungut', nilai: 45_000, status: 'terutang', tgl_pungut: '2026-10-15' }],
  }
  const { temuan, risiko } = periksaSpj(data)
  const ada = (awal) => temuan.find((t) => t.id.startsWith(awal))

  it('mendeteksi batas komponen dari Juknis', () => {
    expect(ada('batas:12')?.prioritas).toBe('sedang') // anggaran > 20%, realisasi belum
    expect(ada('batas:02')?.prioritas).toBe('tinggi')
    expect(ada('batas:08')).toBeUndefined()
  })
  it('mendeteksi penerima honor ASN', () => {
    expect(ada('honor:g1')?.prioritas).toBe('tinggi')
    expect(ada('honor:g1').kondisi).toMatch(/ASN/)
  })
  it('mendeteksi bayar sebelum BAST dan pajak lewat batas setor', () => {
    expect(ada('tanggal:bayar:d')?.prioritas).toBe('tinggi')
    expect(ada('pajak:telat:d')?.prioritas).toBe('tinggi')
  })
  it('mendeteksi pemecahan nota dan penyedia tanpa NPWP', () => {
    const p = ada('pecah:pajak:')
    expect(p?.prioritas).toBe('tinggi')
    expect(p.tautan).toHaveLength(3)
    expect(ada('pajak:npwp:')?.tautan).toHaveLength(3)
    expect(risiko).toBe('tinggi')
  })
  it('tanpa masalah → aman', () => {
    expect(periksaSpj({ tahun: 2026, belanja: [], uraian: [], hariIni: new Date('2026-03-01') }).risiko).toBe('aman')
  })
})
