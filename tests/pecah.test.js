import { describe, it, expect } from 'vitest'
import { pecahTransaksi, alasanTakPecah, namaLangganan, anggotaPecahan } from '@/utils/pecah'
import { usulanBnu } from '@/utils/samakanBnu'
import { galatBerkas, galatHalaman } from '@/utils/galat'

const u = (nama, harga, keg = '06.07.09', rek = '5.1.02.01.01.0012') => ({ id: nama, nama, uraian_rkas: nama, kode_kegiatan: keg, kode_rekening: rek, volume: 1, satuan: '/bulan', harga, jumlah: harga, jenis: 'barang', kategori: 'operasional' })
const rapikan = (d) => { const item = d.jenis === 'honor' ? [{ ...d.uraian_honor, nama: d.nama_pekerjaan, jumlah: d.penerima[0].bruto }] : d.item; return { ...d, item, total: item.reduce((s, i) => s + i.jumlah, 0) } }
const koran = { id: 'k1', jenis: 'pengadaan', tahun: 2026, nama_pekerjaan: 'Bayar Langganan Majalah, Surat Kabar/Berita Bulan Mei 2026', item: [u('Surat Kabar SINAR CONTOH', 100000), u('Majalah CONTOH GURU', 60000)], total: 160000, bnu: { '06.07.09 5.1.02.01.01.0012': 'BNU 10–11' }, tgl_lunas: '2026-05-29', jumlah_foto: 2, nomor: {}, baris_sumber: 5, taut_rkas: { waktu: 'x' } }
const gaji = { id: 'g1', jenis: 'honor', tahun: 2026, nama_pekerjaan: 'Gaji PTT Bulan Mei 2026', total: 2500000, bnu: {}, uraian_honor: null, item: [],
  penerima: [{ nama: 'Orang Satu', bruto: 1500000, volume: 1, satuan: 'bulan', uraian: { uraian_rkas: 'Satpam Satu', kode_kegiatan: '07.12.04', kode_rekening: '5.1.02.02.01.0013' } }, { nama: 'Orang Dua', bruto: 1000000, volume: 1, satuan: 'bulan', uraian: { uraian_rkas: 'Satpam Dua', kode_kegiatan: '07.12.04', kode_rekening: '5.1.02.02.01.0013' } }] }

describe('memecah transaksi per langganan / per orang', () => {
  it('jumlah tetap, transaksi asal jadi bagian pertama, keadaan semula tersimpan', () => {
    const h = pecahTransaksi(koran, rapikan, 'w')
    expect(h.map((x) => [x.id, x.total])).toEqual([['k1', 100000], ['k1-2', 60000]])
    expect(h[0].nama_pekerjaan).toBe('Bayar Langganan Surat Kabar/Koran Sinar Contoh Bulan Mei 2026')
    expect(h[0].pecahan.sebelum.item.length).toBe(2); expect(h[0].pecahan.anggota).toEqual(['k1', 'k1-2']); expect(h[1].pecahan).toEqual({ grup: 'k1', urut: 2, jumlah: 2, waktu: 'w' })
    expect(h[0].taut_rkas).toBeUndefined(); expect(h[1].jumlah_foto).toBe(0); expect('baris_sumber' in h[1]).toBe(false); expect(h[0].bnu).toEqual({})
    expect(anggotaPecahan([...h].reverse(), h[1]).map((x) => x.id)).toEqual(['k1', 'k1-2'])
    const g = pecahTransaksi(gaji, rapikan, 'w')
    expect(g.map((x) => [x.penerima[0].nama, x.penerima.length, x.uraian_honor.uraian_rkas, x.total])).toEqual([['Orang Satu', 1, 'Satpam Satu', 1500000], ['Orang Dua', 1, 'Satpam Dua', 1000000]])
    expect(namaLangganan(koran, u('Media Berita Online CONTOH', 1))).toBe('Bayar Langganan Media Berita Online Contoh Bulan Mei 2026')
  })
  it('hanya gaji per orang dan langganan yang belum berpajak, belum bernomor, dan uraian RKAS-nya berbeda', () => {
    expect(alasanTakPecah(koran)).toBe(''); expect(alasanTakPecah(gaji)).toBe('')
    expect(alasanTakPecah({ ...koran, nama_pekerjaan: 'Pembelian ATK' })).toMatch(/langganan/)
    expect(alasanTakPecah({ ...koran, pajak: [{ nilai: 5000 }] })).toMatch(/pajak/)
    expect(alasanTakPecah({ ...koran, nomor: { kwitansi_kecil: '1' } })).toMatch(/bernomor/)
    expect(alasanTakPecah({ ...koran, item: [koran.item[0], koran.item[0]] })).toMatch(/uraian/)
    expect(alasanTakPecah(koran, [{ butir: [{ id_belanja: 'k1' }] }])).toMatch(/pajak/)
  })
  it('BNU bagian: satu nota berisi dua bulan media yang sama tidak tertukar dengan media lain yang nilainya kebetulan sama', () => {
    // media A 75.000/bulan (dua bulan = 150.000 dalam satu nota), media B 150.000/bulan
    const baris = [], trx = []
    const BLN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember']
    let no = 1
    for (let i = 0; i < 12; i += 2) {
      const tgl = `2026-${String(i + 2).padStart(2, '0')}-20`
      ;[['Surat Kabar SINAR CONTOH', 75000], ['Surat Kabar KOTA CONTOH', 150000]].forEach(([m, h]) => {
        const n = no++
        ;[0, 1].forEach((k) => {
          baris.push({ tanggal: tgl, bukti: `BNU${n}`, uraian: m, jumlah: h })
          trx.push({ id: `${m}|${i + k}`, benar: n, jenis: 'pengadaan', tahun: 2026, status: 'lunas', nama_pekerjaan: `Bayar Langganan ${m} Bulan ${BLN[i + k]} 2026`, item: [u(m, h)], total: h, bnu: {}, tgl_lunas: `2026-${String(i + k + 1).padStart(2, '0')}-20` })
        })
      })
    }
    const h = usulanBnu(trx, { objek: { bulan: [...new Set(baris.map((b) => b.tanggal.slice(0, 7)))], baris } })
    expect(h.tanpaArkas).toEqual([]); expect(h.tanpaSibos).toEqual([])
    expect(h.usulan.every((x) => x.nomor.length === 1 && x.nomor[0] === x.b.benar && x.yakin === 'tinggi')).toBe(true)
  })
})
describe('galat', () => {
  it('mengenali berkas versi lama dan galat yang membuat halaman kosong', () => {
    expect(galatBerkas(new Error('Failed to fetch dynamically imported module: https://x/a.js'))).toBe(true); expect(galatBerkas(new Error('x is not a function'))).toBe(false)
    expect(galatHalaman('render function')).toBe(true); expect(galatHalaman('https://vuejs.org/error-reference/#runtime-1')).toBe(true); expect(galatHalaman('https://vuejs.org/error-reference/#runtime-15')).toBe(true)
    expect(galatHalaman('native event handler')).toBe(false); expect(galatHalaman('https://vuejs.org/error-reference/#runtime-5')).toBe(false); expect(galatHalaman('https://vuejs.org/error-reference/#runtime-m')).toBe(false)
  })
})
