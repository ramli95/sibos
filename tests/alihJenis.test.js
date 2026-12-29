import { describe, expect, it } from 'vitest'
import { condongHonor, keBelanja, keHonor, tebakJenisHonor } from '../src/utils/alihJenis'
import { rapikanBelanja } from '../src/services/belanja'
import { daftarKewajiban } from '../src/utils/pajak'

const U = { kode_kegiatan: '03.04.01', kode_rekening: '5.1.02.02.01.0003', uraian_rkas: 'Honorarium Panitia-Anggota', harga_rkas: 200000, kategori: 'operasional', satuan: 'orang / kegiatan' }
const honor = { id: 'x1', jenis: 'pengadaan', cara: 'non_siplah', nama_pekerjaan: 'Bayar Honor Proktor Ujian', tahun: 2026, status: 'lunas', total: 400000, rekanan: null, dokumen: {}, arsip: { bukti_transfer: [{ nama: 'a.pdf' }] },
  tgl_pesanan: '2026-04-10', tgl_terima: '2026-04-12', tgl_lunas: '2026-04-16', tgl_kwitansi: '2026-04-16', bnu: { '03.04.01 5.1.02.02.01.0003': 'BNU 80' }, pajak_manual: true, pajak: [{ jenis: 'PPh 21', kunci: 'pph21', nilai: 60000, cara: 'potong' }],
  item: [{ id: 'm1', nama: 'Bayar Honor Proktor Ujian', jenis: 'jasa', volume: 1, satuan: 'paket', harga: 400000, jumlah: 400000, ...U }], taut_rkas: { sebelum: {} } }
const orang = (nama, o = {}) => ({ sumber: 'luar', nama, besaran: 200000, volume: 1, satuan: 'kegiatan', pph21_manual: true, tarif_pph21: 15, ...o })
const beli = (nama_pekerjaan, o = {}) => ({ jenis: 'pengadaan', cara: 'non_siplah', nama_pekerjaan, item: [], ...o })

describe('beralih antara Belanja dan Honor & Transpor', () => {
  it('mengenali transaksi yang salah tempat', () => {
    expect(['Biaya Transpor Guru Mengikuti Workshop', 'Honorarium Pemateri MPLS', 'Biaya Upah Tukang Lantai', 'Bayar Honor Teknisi Gladi', 'Bayar Uang Saku Peserta', 'Pembelian Kertas'].map((n) => tebakJenisHonor(beli(n)))).toEqual(['transpor', 'narasumber', 'upah', 'honor', 'uang_saku', ''])
    expect(condongHonor(beli('Biaya Transpor Guru'))).toMatchObject({ jenis: 'transpor', yakin: true })
    expect(condongHonor(beli('Biaya Upah Kerja Atap', { rekanan: { nama_usaha: 'CV Contoh' } }))).toMatchObject({ yakin: false, alasan: 'dibayar ke CV Contoh' })
    expect(condongHonor(beli('Biaya Transpor Siswa', { item: [{ nama: 'x', uraian_rkas: 'Jasa Sewa Mobil (Mini Bus)' }] }))).toMatchObject({ yakin: false })
    expect(condongHonor(beli('Biaya Transpor', { cara: 'siplah' }))).toBe(null); expect(condongHonor({ jenis: 'honor', nama_pekerjaan: 'Honor' })).toBe(null); expect(condongHonor(beli('Pembelian Kertas'))).toBe(null)
  })
  it('Belanja → honor: nilai, BNU, tanggal, arsip, dan setoran pajak tetap; pajak dihitung per penerima', () => {
    const f = { ...honor, ...keHonor(honor, 'W') }
    expect(f).toMatchObject({ jenis: 'honor', jenis_honor: 'honor', tgl_kegiatan: '2026-04-12', tgl_lunas: '2026-04-16', uraian_honor: U, penerima: [], dokumen: { penerimaan_honor: true }, taut_rkas: null, arsip: honor.arsip })
    const b = rapikanBelanja({ ...f, penerima: [orang('A'), orang('B')] })
    expect(b).toMatchObject({ status: 'lunas', total: 400000, rekanan: null }); expect(b.item).toHaveLength(1); expect(b.item[0]).toMatchObject({ kode_rekening: U.kode_rekening, jumlah: 400000 }); expect(b.bnu['03.04.01 5.1.02.02.01.0003']).toBe('BNU 80')
    expect(b.pajak.reduce((s, p) => s + p.nilai, 0)).toBe(60000)
    const setoran = [{ id: 's1', tanggal: '2026-04-20', ntpn: 'CONTOH', butir: [{ id_pajak: 'x1_pph21', id_belanja: 'x1', jenis: 'PPh 21', nilai: 60000 }] }]
    expect(daftarKewajiban([{ ...b, id: 'x1' }], setoran).map((k) => k.status)).toEqual(['disetor'])
  })
  it('uraian RKAS yang belum ada dibiarkan kosong supaya dipilih; penerima yang sudah ada ikut', () => {
    const b = beli('Biaya Transpor Kepala Sekolah', { item: [{ nama: 'x', kode_kegiatan: '', kode_rekening: '-', jumlah: 50000 }], dokumen: { invoice: true, foto: true, daftar_hadir: false }, penerima: [orang('A')], jenis_honor: 'transpor' })
    expect(keHonor(b)).toMatchObject({ uraian_honor: null, jenis_honor: 'transpor', dokumen: { tanda_terima_transpor: true, daftar_hadir: true, foto: true }, penerima: [{ nama: 'A' }] }); expect(keHonor(b).dokumen.invoice).toBeUndefined()
  })
  it('bisa dikembalikan: rincian belanja semula dan penerimanya tidak hilang', () => {
    const h = rapikanBelanja({ ...honor, ...keHonor(honor), penerima: [orang('A'), orang('B')] })
    const k = rapikanBelanja({ ...h, ...keBelanja(h) })
    expect(k).toMatchObject({ jenis: 'pengadaan', total: 400000, pajak_manual: true, pajak: honor.pajak, bnu: honor.bnu }); expect(k.item).toHaveLength(1); expect(k.item[0]).toMatchObject({ id: 'm1', jumlah: 400000 })
    expect(keHonor(k).penerima.map((p) => p.nama)).toEqual(['A', 'B'])
  })
  it('honor asli → belanja: rincian dibuat dari uraian honornya', () => {
    const h = rapikanBelanja({ jenis: 'honor', jenis_honor: 'transpor', nama_pekerjaan: 'Transpor', uraian_honor: U, penerima: [orang('A')], tgl_kegiatan: '2026-04-12', tgl_lunas: '2026-04-16', dokumen: { tanda_terima_transpor: true, foto: true } })
    const k = rapikanBelanja({ ...h, ...keBelanja(h) })
    expect(k).toMatchObject({ jenis: 'pengadaan', status: 'lunas', total: 200000, tgl_pesanan: '2026-04-12', tgl_terima: '2026-04-12', dokumen: { foto: true } }); expect(k.item[0]).toMatchObject({ volume: 1, harga: 200000, kode_rekening: U.kode_rekening })
  })
})
