import { describe, expect, it } from 'vitest'
import { barisKertasKerja, pencariNama } from '../src/utils/rkasPohon'
import { excelRkas, excelKertasKerja, excelRekap, excelLembar } from '../src/utils/excelRkas'
import { DOK_CETAK, PILIHAN_PERIODE, cocokPeriode } from '../src/config/pusatCetak'
import { kecamatanArkas } from '../src/utils/identitasArkas'

const u = (id, kode_kegiatan, kode_rekening, jumlah, bln, kategori = 'operasional') => ({
  id, kode_kegiatan, kode_rekening, uraian: `Uraian ${id}`, volume: 1, satuan: 'paket', harga: jumlah, jumlah, kategori, snp: kode_kegiatan.slice(0, 2), komponen: kode_kegiatan.slice(3, 5),
  bulan: Array.from({ length: 12 }, (_, i) => (i === bln ? jumlah : 0)), tahap1: bln < 6 ? jumlah : 0, tahap2: bln < 6 ? 0 : jumlah,
})
const uraian = [u('a', '03.05.02', '5.1.02.01.01.0012', 1000, 1), u('b', '03.05.02', '5.1.02.01.01.0012', 500, 8), u('c', '03.05.02', '5.2.02.08.03.0016', 450, 8, 'alat_mesin'), u('d', '07.12.03', '5.1.02.02.01.0013', 2400, 4)]
const nama = pencariNama([], [{ kode: '5.1.02.02.01.0013', nama: 'Belanja Jasa Tenaga Administrasi' }])
const k = { uraian, nama, versi: { nama: 'Pergeseran', pagu: 4350 }, tahun: 2026 }

describe('cetak RKAS di Pusat Cetak', () => {
  it('Kertas Kerja: SNP → komponen → kegiatan → rekening → uraian bernomor, belanja modal terpisah', () => {
    const b = barisKertasKerja(uraian, nama)
    expect(b.map((x) => x.t)).toEqual([1, 2, 3, 4, 5, 5, 4, 5, 1, 2, 3, 4, 5])
    expect(b[0]).toMatchObject({ kode: '03', jumlah: 1950, modal: 450 })
    expect(b.slice(3, 8).map((x) => [x.rek, x.teks, x.modal])).toEqual([
      ['5.1.02.01.01.0012', 'Belanja Bahan-Bahan Lainnya', 0], ['5.1.02.01.01.0012', '001. Uraian a', 0], ['5.1.02.01.01.0012', '002. Uraian b', 0],
      ['5.2.02.08.03.0016', 'Belanja Modal Alat Peraga Praktik Sekolah Lainnya', 450], ['5.2.02.08.03.0016', '001. Uraian c', 450]])
    expect(barisKertasKerja(uraian, nama, 'alat_mesin').filter((x) => x.t === 5)).toHaveLength(1)
  })
  it('nama rekening bawaan lama di Referensi diganti nama ARKAS; nama yang diisi sendiri tetap dipakai', () => {
    expect(nama.rekening('5.1.02.02.01.0013')).toBe('Belanja Jasa Tenaga Pendidikan / Honorarium Guru')
    expect(pencariNama([], [{ kode: '5.1.02.02.01.0013', nama: 'Nama sendiri' }]).rekening('5.1.02.02.01.0013')).toBe('Nama sendiri')
  })
  it('jumlah di Excel sama untuk semua bentuk', () => {
    const uraianSaja = (x) => x.baris.filter((b) => b.induk === false)
    expect(uraianSaja(excelRkas(k)).reduce((s, b) => s + b.nilaiPeriode, 0)).toBe(4350)
    expect(uraianSaja(excelRkas(k, { tahap: 2 })).map((b) => b.id)).toEqual(['b', 'c'])
    expect(uraianSaja(excelRkas(k, { bulan: 9, kategori: 'alat_mesin' })).map((b) => b.nilaiPeriode)).toEqual([450])
    expect(excelKertasKerja(k).baris.filter((b) => b.t === 1).reduce((s, b) => s + b.jumlah, 0)).toBe(4350)
    expect(excelRekap(k).baris.filter((b) => b.tingkat === 3).reduce((s, b) => s + b.jumlah, 0)).toBe(4350)
    expect(excelLembar(k, 'program').baris.at(-1)).toMatchObject({ barang: 3900, modal: 450, jumlah: 4350 })
    expect(excelLembar(k, 'rekening').baris.at(-1).nilai).toBe(4350)
    expect(excelLembar(k, 'unit', 'tahap').baris.at(-2)).toMatchObject({ jumlah: 3900, p0: 3400, p1: 500 })
  })
  it('periode yang ditawarkan mengikuti dokumennya, dan setiap dokumen punya minimal satu periode', () => {
    const semua = PILIHAN_PERIODE.flatMap((g) => g.isi.map((p) => p.kunci))
    Object.entries(DOK_CETAK).forEach(([f, d]) => d.forEach((x) => expect(semua.filter((p) => cocokPeriode(f, x, p)).length, `${f}/${x.kunci}`).toBeGreaterThan(0)))
    const cari = (n) => semua.filter((p) => cocokPeriode('rkas', DOK_CETAK.rkas.find((d) => d.kunci === n), p))
    expect(cari('tahap')).toEqual(['tahap1', 'tahap2', 'tahun']); expect(cari('bulan')).toHaveLength(12); expect(cari('kolom')).not.toContain('tahun')
    expect(cocokPeriode('sekolah', {}, 'rentang')).toBe(false); expect(cocokPeriode('arkas', {}, 'rentang')).toBe(true)
  })
  it('tempat tanda tangan ARKAS memakai kecamatan', () => {
    expect(kecamatanArkas({ alamat: 'Jl. Tamangapa Raya III No. 35, Bangkala, Kec. Manggala, Kota Makassar' })).toBe('Kec. Manggala')
    expect(kecamatanArkas({ kecamatan: 'Rappocini' })).toBe('Kec. Rappocini')
  })
})
