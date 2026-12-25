import { describe, it, expect } from 'vitest'
import { periksaSpj } from '@/utils/reviuSpj'

const toko = { nama_usaha: 'Toko Sinar Jaya', npwp: '', status_pkp: true }
const nota = (id, tgl, total, extra = {}) => ({ id, status: 'lunas', jenis: 'barang', cara: 'luring', nama_pekerjaan: `ATK ${id}`, tgl_pesanan: tgl, tgl_terima: tgl, tgl_lunas: tgl, total, rekanan: toko, sumber: 'migrasi', item: [{ kode_kegiatan: '05.05.01', jumlah: total }], pajak: [], ...extra })

describe('reviu SPJ', () => {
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

describe('reviu SPJ — pemeriksaan 6–9', () => {
  const r = (nama) => ({ nama_usaha: nama, npwp: '01.2', status_pkp: false })
  const b = (id, tgl, total, rek, extra = {}) => ({ id, status: 'lunas', jenis: 'barang', cara: 'luring', nama_pekerjaan: `Belanja ${id}`, tgl_pesanan: tgl, tgl_terima: tgl, tgl_lunas: tgl, total, rekanan: r(rek), sumber: 'migrasi',
    item: [{ kode_kegiatan: '05.05.01', kode_rekening: '5.1.02.01.01.0024', uraian_rkas: 'ATK', jumlah: total }], nomor: {}, ...extra })
  const hasil = periksaSpj({
    tahun: 2026, hariIni: new Date('2026-12-20T00:00:00'),
    uraian: [{ kode_kegiatan: '05.05.01', kode_rekening: '5.1.02.01.01.0024', uraian: 'ATK', jumlah: 10_000_000 }],
    belanja: [
      b('a', '2026-03-02', 6_000_000, 'Toko A', { nomor: { bast: '001/BAST' } }),
      b('b', '2026-04-02', 5_000_000, 'Toko A', { nomor: { bast: '001/BAST' } }),
      b('c', '2026-05-02', 4_000_000, 'Toko A', { cara_bayar: 'tunai' }),
      b('d', '2026-06-02', 1_000_000, 'Toko B', { item: [{ kode_kegiatan: '09.09.01', kode_rekening: '5.2.05', uraian_rkas: 'Laptop', jumlah: 1_000_000 }] }),
    ],
    baris: [{ tanggal: '2026-05-02', tunai: -4_000_000 }],
    tutup: [{ id: '2026-03', status: 'ditutup' }],
  })
  const ada = (awal) => hasil.temuan.find((t) => t.id.startsWith(awal))
  it('uraian RKAS terlampaui & belanja di luar RKAS', () => {
    expect(ada('anggaran:uraian')?.prioritas).toBe('tinggi')
    expect(ada('anggaran:luar')).toBeTruthy()
  })
  it('dominasi penyedia', () => { expect(ada('pecah:dominasi:')?.kondisi).toMatch(/Toko A/) })
  it('kas tunai minus & bulan belum ditutup', () => {
    expect(ada('kas:minus')?.prioritas).toBe('tinggi')
    expect(ada('kas:tutup')?.kondisi).toMatch(/April/)
  })
  it('nomor dokumen ganda & bukti belum diunggah', () => {
    expect(ada('dokumen:ganda')?.kondisi).toMatch(/001\/BAST/)
    expect(ada('dokumen:paket_ttd')).toBeTruthy()
  })
})

describe('reviu satu transaksi (formulir)', async () => {
  const { reviuTransaksi } = await import('@/utils/reviuSpj')
  const toko = { nama_usaha: 'Toko Sinar Jaya', npwp: '', status_pkp: true }
  const lama = [1, 2].map((i) => ({ id: `n${i}`, status: 'lunas', jenis: 'barang', cara: 'luring', nama_pekerjaan: `ATK ${i}`, tgl_pesanan: '2026-10-14', tgl_lunas: '2026-10-14', total: 1_950_000, rekanan: toko, sumber: 'migrasi', item: [{ kode_kegiatan: '05.05.01', jumlah: 1_950_000 }], pajak: [] }))
  const konteks = { tahun: 2026, belanja: lama, uraian: [], pagu: 0, pegawai: [], hariIni: new Date('2026-10-20T00:00:00') }
  it('nota ketiga ke toko yang sama memunculkan pemecahan & NPWP', () => {
    const t = reviuTransaksi({ jenis: 'barang', cara: 'luring', nama_pekerjaan: 'ATK 3', tgl_pesanan: '2026-10-15', rekanan: toko, sumber: 'migrasi', item: [{ kode_kegiatan: '05.05.01', jumlah: 1_950_000 }], pajak: [] }, konteks)
    expect(t.some((x) => x.id.startsWith('pecah:pajak:'))).toBe(true)
    expect(t.some((x) => x.id.startsWith('pajak:npwp:'))).toBe(true)
    expect(t.some((x) => x.id.startsWith('dokumen:'))).toBe(false)
  })
  it('transaksi biasa tanpa masalah', () => {
    const t = reviuTransaksi({ jenis: 'barang', cara: 'luring', nama_pekerjaan: 'Lain', tgl_pesanan: '2026-10-16', rekanan: { nama_usaha: 'CV B', npwp: '01.2' }, sumber: 'migrasi', item: [{ kode_kegiatan: '05.05.01', jumlah: 500_000 }], pajak: [] }, konteks)
    expect(t).toHaveLength(0)
  })
})

describe('reviu — kewajaran harga', () => {
  it('harga di atas SSH & RKAS', () => {
    const h = periksaSpj({ tahun: 2026, hariIni: new Date('2026-12-01T00:00:00'), belanja: [{ id: 'h1', status: 'lunas', jenis: 'barang', nama_pekerjaan: 'AC', tgl_lunas: '2026-05-02', total: 1, rekanan: { nama_usaha: 'X', npwp: '1' }, sumber: 'migrasi',
      item: [{ nama: 'Service AC', harga: 200_000, harga_ssh: 150_000, harga_rkas: 150_000, volume: 2, satuan: 'unit', kode_kegiatan: '05.08.03' }] }] })
    const ssh = h.temuan.find((t) => t.id === 'harga:ssh:h1')
    expect(ssh?.prioritas).toBe('tinggi')
    expect(ssh.kondisi).toMatch(/Selisih total Rp100\.000/)
    expect(h.temuan.find((t) => t.id === 'harga:rkas:h1')?.prioritas).toBe('rendah')
  })
})

describe('reviu — keabsahan bukti', () => {
  const b = (id, total, extra = {}) => ({ id, status: 'lunas', jenis: 'barang', cara: 'luring', nama_pekerjaan: `B ${id}`, tgl_lunas: '2026-05-02', total, rekanan: { nama_usaha: 'Toko', npwp: '1' }, sumber: 'migrasi', item: [], ...extra })
  const h = periksaSpj({ tahun: 2026, hariIni: new Date('2026-12-01T00:00:00'), belanja: [
    b('m1', 6_000_000), b('m2', 7_000_000, { bermeterai: true }), b('m3', 8_000_000, { bermeterai: false, ttd_penyedia: false }), b('m4', 4_000_000),
    b('hn', 9_000_000, { jenis: 'honor' }), b('sp', 9_000_000, { cara: 'siplah' }),
  ] })
  it('meterai > Rp5 juta (kecuali honor & SIPLah) dan tanda tangan penyedia', () => {
    const m = h.temuan.find((t) => t.id === 'bukti:meterai')
    expect(m.tautan.map((x) => x.id).sort()).toEqual(['m1', 'm3'])
    expect(m.prioritas).toBe('sedang')
    expect(h.temuan.find((t) => t.id === 'bukti:ttd').tautan.map((x) => x.id)).toEqual(['m3'])
  })
  it('ikut di reviu formulir', async () => {
    const { reviuTransaksi } = await import('@/utils/reviuSpj')
    const t = reviuTransaksi(b(undefined, 6_500_000, { tgl_lunas: '' }), { tahun: 2026, belanja: [], hariIni: new Date('2026-12-01T00:00:00') })
    expect(t.some((x) => x.id === 'bukti:meterai')).toBe(true)
  })
})
