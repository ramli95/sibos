import { describe, it, expect } from 'vitest'
import { isiBundel, kurangBundel, halamanPerBulan, BAGIAN_BUNDEL, KELOMPOK_BUNDEL, ASLI_DARI_REKON, bisaAsli } from '../src/utils/bundel'
import { transaksiBulan } from '../src/utils/bulanBuku'
import { susunBaris } from '../src/utils/bku'

const cari = (d, k) => d.find((b) => b.kunci === k)

describe('Bundel laporan bulanan', () => {
  it('urut: sampul, kelengkapan, rekening koran, ARKAS, SIMAKDA, pajak, penutupan', () => {
    const urut = [...new Set(BAGIAN_BUNDEL.map((b) => b.kelompok))]
    expect(urut).toEqual(KELOMPOK_BUNDEL.map((k) => k.kunci))
    expect(BAGIAN_BUNDEL.slice(0, 4).map((b) => b.kunci)).toEqual(['sampul', 'kelengkapan', 'koran', 'arkas-bku'])
    expect(new Set(BAGIAN_BUNDEL.map((b) => b.kunci)).size).toBe(BAGIAN_BUNDEL.length)
    expect(Object.values(ASLI_DARI_REKON).every((k) => bisaAsli(cari(BAGIAN_BUNDEL, k)))).toBe(true)
  })
  it('rekening koran baru lengkap bila PDF bank dilampirkan; bukti pajak bila semua terunggah', () => {
    const a = isiBundel({ koran: true, pajak: { jumlah: 3, berkas: 2 } })
    expect(kurangBundel(a).map((b) => b.kunci)).toEqual(['koran', 'pajak-bukti'])
    expect(cari(a, 'pajak-bukti').ket).toBe('2 dari 3 bukti sudah diunggah')
    const b = isiBundel({ koran: true, pajak: { jumlah: 3, berkas: 3 }, bundel: { asli: { koran: { nama: 'koran.pdf', lembar: 2 } } } })
    expect(kurangBundel(b)).toEqual([])
    expect(cari(b, 'koran')).toMatchObject({ status: 'siap', ket: 'Berkas asli' })
  })
  it('pilihan pengguna, berkas yang dilepas, lampiran, dan bagian nihil', () => {
    const d = isiBundel({ bundel: { asli: { 'arkas-bku': null }, pakai: { koran: false, 'pajak-siplah': true }, lain: [{ kunci: 'lain-1', judul: 'Berita acara', id_berkas_drive: 'x' }] }, kosong: new Set(['arkas-tunai']) })
    expect(cari(d, 'koran').pakai).toBe(false)
    expect(kurangBundel(d)).toEqual([])
    expect(cari(d, 'arkas-bku').asli).toBeNull()
    expect(cari(d, 'pajak-siplah')).toMatchObject({ pakai: true, status: 'nihil' })
    expect(cari(d, 'arkas-tunai').status).toBe('nihil')
    expect(d.at(-1)).toMatchObject({ kunci: 'lain-1', lampiran: true, pakai: true, kelompok: 'lain' })
  })
  it('halaman rekening koran dibagi per bulan', () => {
    const hal = [['REKENING KORAN', 'Periode : 01/01/2026 - 31/03/2026', '02/01/2026 SETOR 1.000,00 5.000,00'], ['28/01/2026 A 1.000,00', '03/02/2026 B 2.000,00'], ['Saldo akhir 9.000,00'], ['05/03/2026 C 1.000,00'], ['Dicetak oleh sistem']]
    expect(halamanPerBulan(hal, 2026)).toEqual({ '2026-01': [1, 2], '2026-02': [2, 3], '2026-03': [4, 5] })
    expect(halamanPerBulan(hal, 2025)).toEqual({})
  })
})

describe('Transaksi satu bulan (Tutup Buku)', () => {
  const item = (kode, jumlah) => ({ kode_kegiatan: '05.08.01.', kode_rekening: kode, jumlah, volume: 1, harga: jumlah })
  const belanja = [
    { id: 'a', status: 'lunas', tgl_lunas: '2026-05-04', nama_pekerjaan: 'ATK', item: [item('5.1.02.01.01.0024', 100000), item('5.1.02.01.01.0025', 50000)], bnu: {} },
    { id: 'b', status: 'lunas', tgl_lunas: '2026-05-10', cara_bayar: 'tunai', nama_pekerjaan: 'Transpor', item: [item('5.1.02.04.01.0003', 30000)], bnu: {} },
    { id: 'c', status: 'lunas', tgl_lunas: '2026-06-01', nama_pekerjaan: 'Juni', item: [item('5.1.02.01.01.0024', 70000)], bnu: {} },
  ]
  const kewajiban = [
    { id: 'a_ppn', id_belanja: 'a', jenis: 'PPN', nilai: 11000, status: 'terutang', cara: 'pungut', tgl_pungut: '2026-05-04' },
    { id: 'a_pph', id_belanja: 'a', jenis: 'PPh 22', nilai: 1500, status: 'disetor', cara: 'pungut', tgl_pungut: '2026-05-04' },
    { id: 'a_m', id_belanja: 'a', jenis: 'PPN', nilai: 999, status: 'disetor', cara: 'mitra', tgl_pungut: '2026-05-04' },
  ]
  const kas = [{ id: 'k', tanggal: '2026-05-01', jenis: 'terima_dana', nilai: 500000, uraian: 'Tahap I' }]
  it('nontunai, tunai, pajak, dan sisa dana', () => {
    const t = transaksiBulan({ baris: susunBaris({ belanja, kewajiban, kas }), kewajiban, tahun: 2026, bulan: 4 })
    expect(t).toMatchObject({ nontunai: 150000, tunai: 30000, pajak: 12500, belumSetor: 11000, masuk: 500000, transaksi: 2 })
    expect(t.baris).toHaveLength(4)
    expect(t.baris.filter((x) => x.pajak)).toHaveLength(1) // pajak satu transaksi hanya dihitung sekali
    expect(t.sisa).toBe(500000 - 180000 + 12500)
  })
})
