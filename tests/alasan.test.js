import { describe, it, expect } from 'vitest'
import { susunAlasanOtomatis } from '@/utils/alasanPergeseran'

const u = (kode_kegiatan, uraian, volume, harga) => ({ kode_kegiatan, uraian, volume, satuan: 'Paket', harga, jumlah: volume * harga })
const pasangan = [
  { a: u('03.03.07', 'Konsumsi rapat', 10, 500000), b: u('03.03.07', 'Konsumsi rapat', 4, 500000) },
  { a: u('03.02.01', 'Buku bacaan', 10, 100000), b: null },
  { a: null, b: u('04.06.02', 'Transport peserta KKG', 20, 150000) },
  { a: u('05.08.01', 'Cat tembok', 10, 200000), b: u('05.08.01', 'Cat tembok', 10, 250000) },
]
const nama = { '03.03.07': 'Rapat pembelajaran', '04.06.02': 'Kegiatan KKG/MGMP', '05.08.01': 'Pemeliharaan gedung' }

describe('alasan pergeseran otomatis', () => {
  it('format SNP: dirinci per komponen, tanpa titik-titik', () => {
    const a = susunAlasanOtomatis(pasangan, { mode: 'snp', namaKegiatan: (k) => nama[k] })
    expect(a).toHaveLength(3)
    expect(a[0]).toMatch(/^Pengurangan pada Standar Proses \(−Rp4\.000\.000,00\)/)
    expect(a[0]).toMatch(/komponen Pelaksanaan Kegiatan Pembelajaran/)
    expect(a[0]).toMatch(/volume Konsumsi rapat berkurang dari 10 menjadi 4 Paket/)
    expect(a[1]).toMatch(/^Penambahan pada Standar Pendidik dan Tenaga Kependidikan \(\+Rp3\.000\.000,00\) dialokasikan untuk mendukung peningkatan kompetensi/)
    expect(a.join(' ')).not.toMatch(/…$|untuk …/)
  })
  it('format komponen: dirinci per kegiatan', () => {
    const a = susunAlasanOtomatis(pasangan, { mode: 'komponen', namaKegiatan: (k) => nama[k] })
    expect(a[0]).toMatch(/^Pengurangan pada komponen Pengembangan Perpustakaan/)
    expect(a.find((t) => t.includes('Pemeliharaan Sarana'))).toMatch(/kegiatan Pemeliharaan gedung \(\+Rp500\.000,00\)/)
    expect(a.find((t) => t.includes('Pemeliharaan Sarana'))).toMatch(/penyesuaian harga satuan Cat tembok/)
  })
})
