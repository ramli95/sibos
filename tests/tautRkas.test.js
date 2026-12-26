import { describe, it, expect } from 'vitest'
import { usulkanTautan, terapkanTautan, cadanganTautan } from '@/utils/tautRkas'
import { jumlahKeluar, itemRealisasi } from '@/utils/belanja'
import { NAMA_KODE_ARKAS } from '@/config/kodeArkas'

const bln = (o) => Array.from({ length: 12 }, (_, i) => o[i + 1] || 0)
let no = 0
const U = (kode_kegiatan, rek, uraian, harga, bulan, satuan = 'buah') => { const b = bln(bulan), jumlah = b.reduce((s, x) => s + x, 0); return { id: `u${++no}`, kode_kegiatan, kode_rekening: `5.1.02.${rek}`, uraian, harga, volume: jumlah / harga, satuan, jumlah, bulan: b } }
const T = (id, tgl, nama, total, lain = {}) => ({ id, tahun: 2026, tgl_lunas: tgl, status: 'lunas', jenis: 'pengadaan', cara: 'non_siplah', nama_pekerjaan: nama, total, bnu: {}, biaya_admin: null, pajak: [], item: [{ id: 'm1', nama, jenis: 'barang', volume: 1, satuan: 'paket', harga: total, jumlah: total, kode_kegiatan: '', kode_rekening: '-', uraian_rkas: '' }], ...lain })
const namaKegiatan = (k) => NAMA_KODE_ARKAS[k] || ''
const uraian = [
  U('06.07.01', '02.01.0061', 'Tagihan Listrik-Golongan Tarif P-1 / TR', 900, { 2: 1_800_000, 3: 1_350_000 }, 'kwh'),
  U('07.05.01', '01.01.0012', 'Biaya Admin Transfer Bank', 2500, { 2: 2500, 3: 2500 }, 'kali'),
  U('07.05.01', '01.01.0012', 'Biaya Admin Transfer Antar Bank', 2900, { 2: 5800 }, 'kegiatan'),
  U('06.05.10', '01.01.0012', 'Bola Pingpong Nittaki', 30_000, { 2: 30_000 }),
  U('06.05.10', '01.01.0012', 'Bat Tenis Meja Donic Level 400', 285_000, { 2: 570_000 }),
  U('05.08.02', '01.01.0001', 'Meja Kerja-Dimensi 120×60×75 cm', 1_800_000, { 2: 3_600_000 }),
  U('05.08.02', '01.01.0001', 'Meja Siswa-Rangka Besi', 450_000, { 2: 4_500_000 }),
  U('03.01.01', '01.01.0052', 'Konsumsi Makan dan Minum-Makan', 30_000, { 6: 11_250_000 }, 'orang / kali'),
  U('03.01.01', '01.01.0052', 'Konsumsi Makan dan Minum-Snack/Kudapan', 15_000, { 6: 6_750_000 }, 'orang / kali'),
  U('04.06.05', '04.01.0003', 'Transportasi-Dalam Daerah', 50_000, { 2: 100_000 }, 'orang / hari'),
  U('04.06.06', '04.01.0003', 'Transportasi-Dalam Daerah', 50_000, { 2: 100_000 }, 'orang / hari'),
  U('04.06.07', '04.01.0003', 'Transportasi-Dalam Daerah', 50_000, { 2: 100_000 }, 'orang / hari'),
  U('05.08.01', '01.01.0012', 'Instalasi Listrik di Kelas', 682_000, { 10: 682_000 }, 'kegiatan'),
  U('07.12.04', '02.01.0013', 'Satpam Budi', 1_500_000, { 2: 1_500_000 }, 'orang / bulan'),
  U('07.12.04', '02.01.0013', 'Pramubersih Sari', 1_100_000, { 2: 1_100_000 }, 'orang / bulan'),
  U('05.08.03', '01.01.0012', 'Jasa Service Printer', 250_000, { 2: 500_000 }),
  U('05.08.03', '03.02.0121', 'Pemeliharaan Alat Pendingin-AC Split', 135_000, { 1: 2_295_000 }, 'unit'),
]
const cari = (r, id) => r.usulan.find((x) => x.id === id)
const isi = (x) => x.bagian.flatMap((g) => g.baris.map((y) => `${y.u.kode_kegiatan} ${y.u.uraian} ${y.jumlah}`)).sort()

describe('penaut belanja → RKAS', () => {
  it('memisahkan biaya admin dan mengenali langganan listrik', () => {
    const b = T('a', '2026-02-03', 'Bayar Langganan Listrik Sekolah (IDPEL 1) untuk Bulan Februari 2026', 1_802_500)
    const x = cari(usulkanTautan({ belanja: [b], uraian, namaKegiatan }), 'a')
    expect(isi(x)).toEqual(['06.07.01 Tagihan Listrik-Golongan Tarif P-1 / TR 1800000'])
    expect(x.admin.nilai).toBe(2500)
    expect(x.yakin).toBe('tinggi')
    const d = terapkanTautan(b, x), n = { ...b, ...d }
    expect(n.total).toBe(1_800_000)
    expect(jumlahKeluar(n)).toBe(jumlahKeluar(b)) // uang keluar dari rekening tetap
    expect(itemRealisasi(n).map((i) => [i.kode_kegiatan, i.jumlah])).toEqual([['06.07.01', 1_800_000], ['07.05.01', 2500]])
  })
  it('satu nota menjadi beberapa uraian yang jumlahnya tepat', () => {
    const x = cari(usulkanTautan({ belanja: [T('b', '2026-02-03', 'Biaya Pembelian Paket Alat Tenis Meja', 600_000)], uraian, namaKegiatan }), 'b')
    expect(isi(x)).toEqual(['06.05.10 Bat Tenis Meja Donic Level 400 570000', '06.05.10 Bola Pingpong Nittaki 30000'])
  })
  it('kata pokok menentukan: Meja Kerja, bukan Meja Siswa yang nilainya juga kelipatan', () => {
    const x = cari(usulkanTautan({ belanja: [T('c', '2026-02-06', 'Biaya Pembelian Dua (2) Unit Meja Kerja Kantor', 3_600_000)], uraian, namaKegiatan }), 'c')
    expect(isi(x)).toEqual(['05.08.02 Meja Kerja-Dimensi 120×60×75 cm 3600000'])
  })
  it('rencana Juni untuk nota yang dibayar Juli', () => {
    const x = cari(usulkanTautan({ belanja: [T('d', '2026-07-31', 'Biaya Konsumsi Panitia Sistem Penerimaan Murid Baru (SPMB) Tahun 2026', 18_000_000)], uraian, namaKegiatan }), 'd')
    expect(x.bagian[0].baris.reduce((s, y) => s + y.jumlah, 0)).toBe(18_000_000)
    expect(x.bagian[0].baris).toHaveLength(2)
    expect(x.catatan.join()).toMatch(/Juni/)
  })
  it('transpor yang kegiatannya bisa lebih dari satu tidak dianggap pasti', () => {
    const x = cari(usulkanTautan({ belanja: [T('e', '2026-02-10', 'Biaya Transpor Kepala Sekolah Rapat Koordinasi MKKS', 50_000, { jenis: 'honor', jenis_honor: 'transpor' })], uraian, namaKegiatan }), 'e')
    expect(x.bagian[0].baris[0].u.kode_kegiatan).toBe('04.06.06')
    expect(x.yakin).toBe('sedang')
    expect(x.bagian[0].lain.map((u) => u.kode_kegiatan)).toEqual(expect.arrayContaining(['04.06.05', '04.06.07']))
  })
  it('gaji honorer dibagi per orang dan penerimanya ikut tertaut', () => {
    const b = T('f', '2026-02-27', 'Pembayaran Gaji Honorarium Bulanan Pegawai Tidak Tetap (PTT) Bulan Februari 2026', 2_600_000, { jenis: 'honor', jenis_honor: 'honor', uraian_honor: { kode_kegiatan: '', kode_rekening: '-', uraian_rkas: 'x' }, penerima: [{ nama: 'Budi', bruto: 1_500_000 }, { nama: 'Sari', bruto: 1_100_000 }] })
    const x = cari(usulkanTautan({ belanja: [b], uraian, namaKegiatan }), 'f')
    const d = terapkanTautan(b, x)
    expect(d.item).toHaveLength(2)
    expect(d.penerima.map((p) => p.uraian.uraian_rkas)).toEqual(['Satpam Budi', 'Pramubersih Sari'])
    expect(d.total).toBe(2_600_000)
  })
  it('rincian barang satu nota ↔ satu uraian borongan; item tetap utuh', () => {
    const item = [['Kabel NYM', 600_000], ['MCB', 82_000]].map(([nama, jumlah], i) => ({ id: `i${i}`, nama, jenis: 'barang', volume: 1, satuan: 'buah', harga: jumlah, jumlah, kode_kegiatan: '05.08.10', kode_rekening: '5.1.02.01.01.0012', uraian_rkas: nama, luar_rkas: true }))
    const b = T('g', '2026-10-26', 'Biaya Bahan dan Pengerjaan Instalasi Listrik di Kelas', 682_000, { item, bnu: { '05.08.10 5.1.02.01.01.0012': 'BNU 210' } })
    const x = cari(usulkanTautan({ belanja: [b], uraian, namaKegiatan }), 'g')
    expect(x.sebab).toBe('lepas')
    const d = terapkanTautan(b, x)
    expect(d.item.map((i) => [i.nama, i.jumlah, i.uraian_rkas, i.luar_rkas])).toEqual([['Kabel NYM', 600_000, 'Instalasi Listrik di Kelas', false], ['MCB', 82_000, 'Instalasi Listrik di Kelas', false]])
    expect(d.bnu).toEqual({ '05.08.01 5.1.02.01.01.0012': 'BNU 210' }) // BNU ikut pindah
  })
  it('tautan lama yang melebihi rencana dicarikan padanan yang benar; yang sah dibiarkan', () => {
    const taut = (u, jumlah) => [{ id: 'i1', nama: 'Service AC', jenis: 'jasa', volume: 1, satuan: 'paket', harga: jumlah, jumlah, kode_kegiatan: '05.08.03', kode_rekening: '5.1.02.01.01.0012', uraian_rkas: u }]
    const salah = T('h', '2026-01-30', 'Biaya Jasa Pemeliharaan Service AC Sekolah', 2_295_000, { item: taut('Jasa Service Printer', 2_295_000) })
    const sah = T('i', '2026-02-06', 'Bayar Jasa Service Printer', 500_000, { item: taut('Jasa Service Printer', 500_000) })
    const r = usulkanTautan({ belanja: [salah, sah], uraian, namaKegiatan })
    expect(cari(r, 'i')).toBeUndefined()
    expect(cari(r, 'h').sebab).toBe('simpang')
    expect(isi(cari(r, 'h'))).toEqual(['05.08.03 Pemeliharaan Alat Pendingin-AC Split 2295000'])
    expect(usulkanTautan({ belanja: [{ ...salah, taut_rkas: true }], uraian, namaKegiatan }).usulan).toEqual([]) // sudah disetujui
  })
  it('tanpa padanan → tidak mengarang usulan; cadangan mengembalikan keadaan semula', () => {
    const b = T('j', '2026-05-02', 'Biaya Pembelian Drone Dokumentasi', 7_777_000)
    const x = cari(usulkanTautan({ belanja: [b], uraian, namaKegiatan }), 'j')
    expect(x.bagian).toEqual([])
    expect(x.belum[0].nilai).toBe(7_777_000)
    const c = cadanganTautan(b)
    expect({ ...b, item: [], total: 0, ...c }).toEqual({ ...b, ...c })
    expect(c.item[0].kode_rekening).toBe('-')
  })
})
