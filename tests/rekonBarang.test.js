// Rekap barang ARKAS (BHM/BHP): pembaca PDF & pencocokan ke BKU ARKAS, Rekap BMD SIMAKDA, dan belanja SIBOS — data tiruan
import { describe, it, expect } from 'vitest'
import { bacaBarangArkas, bandingBarang, itemSibos } from '@/utils/rekon/barang'
import { kenaliDokumen, gabungDok } from '@/utils/rekon/muat'
import { rekonsiliasi } from '@/utils/rekon/cocok'

const t = (s, x, y, w = 40) => ({ s, x, y, w, h: 9 })
function halaman(jenis, bulan, rows, total) {
  const kanan = (s, x2, y) => t(s, x2 - s.length * 5, y, s.length * 5)
  const items = [t(`REKAPITULASI REALISASI BELANJA DANA BOSP ( ${jenis === 'bhm' ? 'BARANG MODAL / ASET' : 'BARANG HABIS PAKAI'} )`, 164, 552, 500), t(`BULAN : ${bulan} TAHUN : 2026`, 346, 534, 150),
    t('NPSN', 30, 508), t(': 40300000', 124, 508), t('Tanggal', 35, 360), t('Kode', 94, 366), t('Kegiatan ', 85, 353), t('Kode Rekening', 136, 360, 79), t('No.', 232, 366), t('Bukti', 228, 354), t('ID Barang', 289, 360), t('Uraian', 482, 360), t('Jumlah', 635, 366), t('Barang', 635, 354), t('Harga', 688, 366), t('Satuan', 685, 354), t('Realisasi', 751, 360)]
  rows.forEach((r, i) => {
    const y = 336 - i * 26
    items.push(t(r[0], 30, y, 51), t(r[1], 87, y, 42), t(r[2], 136, y, 80), t(r[3], 224, y, 32), kanan(r[5], 661, y), kanan(r[6], 730, y), kanan(r[7], 812, y))
    r[4].split('|').forEach((u, k, a) => items.push(t(u, 365, a.length > 1 ? y + 5 - k * 11 : y, 120)))
    if (r[8]) r[8].split('|').forEach((u, k) => items.push(t(u, 262, y + 5 - k * 11, 90)))
  })
  const y = 336 - rows.length * 26
  items.push(t('Jumlah', 579, y, 35), t(`Rp. ${total}`, 744, y, 68), t('Menyetujui,', 114, y - 30), t('31 Januari 2026', 660, y - 30))
  return [{ w: 842, h: 595, items }]
}
const BHM = halaman('bhm', 'JANUARI', [['27-01-2026', '05.02.03.', '5.2.05.01.01.0002', 'BNU09', 'Buku Contoh Kelas 3', '100', '125.000', '12.500.000'], ['30-01-2026', '05.08.02.', '5.2.02.10.02.0005', 'BNU12', 'Hardisk 1Tb', '2', '1.050.000', '2.100.000']], '14.600.000')
const BHP = halaman('bhp', 'JANUARI', [
  ['27-01-2026', '05.02.03.', '5.1.02.01.01.0012', 'BNU09', 'Buku Latihan|Kelas 1', '10', '50.000', '500.000'],
  ['26-01-2026', '06.05.08.', '5.1.02.01.01.0029', 'BNU06', 'Tinta Printer', '2', '100.000', '200.000', '1.1.12.01.03.0006.001|61-1-510201010029'],
  ['26-01-2026', '07.05.01.', '5.1.02.01.01.0012', 'BNU06', 'Biaya Admin Transfer Antar Bank', '1', '2.900', '2.900']], '702.900')

describe('pembaca BHM/BHP ARKAS', () => {
  it('mengenali jenis dokumen', () => {
    expect(kenaliDokumen('REKAPITULASI REALISASI BELANJA DANA BOSP ( BARANG MODAL / ASET )')).toBe('bhm')
    expect(kenaliDokumen('REKAPITULASI REALISASI BELANJA DANA BOSP ( BARANG HABIS PAKAI )')).toBe('bhp')
    expect(kenaliDokumen('REKAPITULASI PEMBELIAN BARANG MILIK DAERAH')).toBe('bmd')
  })
  it('baris, uraian dua baris, ID barang, dan jumlah', () => {
    const h = bacaBarangArkas(BHP)
    expect(h).toMatchObject({ jenis: 'bhp', bulan: ['2026-01'], bulan_cetak: '2026-01', total: 702900, peringatan: [], npsn: '40300000' })
    expect(h.baris[0]).toMatchObject({ tanggal: '2026-01-27', kegiatan: '05.02.03', rekening: '5.1.02.01.01.0012', bukti: 'BNU09', uraian: 'Buku Latihan Kelas 1', unit: 10, harga: 50000, jumlah: 500000 })
    expect(h.baris[1].id_barang).toBe('1.1.12.01.03.0006.00161-1-510201010029')
    expect(bacaBarangArkas(BHM)).toMatchObject({ jenis: 'bhm', total: 14600000 })
  })
  it('kode rekening & nomor bukti yang tercetak menyatu dipisahkan (cetakan April dan sesudahnya)', () => {
    const h = halaman('bhm', 'APRIL', [['20-04-2026', '05.02.03.', '5.2.05.01.01.0002', 'BNU101', 'IPS Kelas 1', '32', '118.000', '3.776.000']], '3.776.000')
    const [rek, bukti] = ['5.2.05.01.01.0002', 'BNU101'].map((s) => h[0].items.findIndex((i) => i.s === s))
    h[0].items[rek] = { ...h[0].items[rek], s: '5.2.05.01.01.0002 BNU101', w: 123 }
    h[0].items.splice(bukti, 1)
    expect(bacaBarangArkas(h).baris[0]).toMatchObject({ kegiatan: '05.02.03', rekening: '5.2.05.01.01.0002', bukti: 'BNU101', uraian: 'IPS Kelas 1', jumlah: 3776000 })
  })
  it('jumlah barang di atas 999 yang dicetak tanpa titik tetap terbaca', () => {
    const h = bacaBarangArkas(halaman('bhp', 'FEBRUARI', [['02-02-2026', '06.05.08.', '5.1.02.01.01.0012', 'BNU23', 'Jurnal Kegiatan', '1035', '12.000', '12.420.000']], '12.420.000'))
    expect(h).toMatchObject({ total: 12420000, peringatan: [] })
    expect(h.baris[0]).toMatchObject({ unit: 1035, harga: 12000, jumlah: 12420000 })
  })
  it('total yang tidak cocok diberi peringatan', () => {
    expect(bacaBarangArkas(halaman('bhm', 'MARET', [['02-03-2026', '05.08.02.', '5.2.02.05.02.0001', 'BNU56', 'Meja', '2', '450.000', '900.000']], '950.000')).peringatan[0]).toMatch(/Jumlah di dokumen/)
  })
})

describe('pencocokan barang', () => {
  const bhm = bacaBarangArkas(BHM), bhp = bacaBarangArkas(BHP)
  const bku = (tanggal, rekening, bukti, keluar, uraian, jenis = 'belanja') => ({ tanggal, rekening, bukti, keluar, terima: 0, uraian, jenis, kegiatan: '05.02.03', saldo: 0 })
  const arkas = { baris: [bku('2026-01-27', '5.2.05.01.01.0002', 'BNU9', 12500000, 'Buku Contoh'), bku('2026-01-30', '5.2.02.10.02.0005', 'BNU12', 2100000, 'Hardisk'), bku('2026-01-27', '5.1.02.01.01.0012', 'BNU09', 500000, 'Buku Latihan'), bku('2026-01-26', '5.1.02.01.01.0029', 'BNU06', 200000, 'Tinta'),
    bku('2026-01-31', '5.1.02.01.01.0012', 'BNU24', 2900, 'Biaya Admin Transfer Antar Bank', 'admin'), bku('2026-01-31', '5.1.02.01.01.0012', 'BNU23', 625000, 'Langganan surat kabar'), bku('2026-01-30', '5.1.02.02.01.0013', 'BNU16', 1500000, 'Tenaga Keamanan'), bku('2026-03-02', '5.2.02.05.02.0001', 'BNU56', 900000, 'Meja')] }
  const bmd = { periode: { dari: '2026-01-01', sampai: '2026-06-30' }, total: 0, kelompok: [{ akun: 'Belanja Modal Peralatan dan Mesin', total: 3000000, barang: [{ nama: 'HARDISK EXTERNAL 1TB', unit: 2, harga: 1050000, jumlah: 2100000 }, { nama: 'Meja', unit: 2, harga: 450000, jumlah: 900000 }] }] }
  it('BHP ↔ BKU: hanya beda sungguhan; admin beda nomor bukti & jasa tidak dihitung', () => {
    const temuan = []
    const r = bandingBarang({ bhm, bhp, arkas }, null, (x) => temuan.push(x))
    expect(r.bhm.beda).toEqual([])
    expect(r.bhp.beda.map((x) => x.bukti)).toEqual(['BNU23'])
    expect(r.bhp.perBulan[0]).toMatchObject({ bulan: '2026-01', rekap: 702900, bku: 1327900, admin: { rekap: 2900, bku: 2900 } })
    expect(temuan).toHaveLength(1)
    expect(temuan[0].pesan).toMatch(/BNU23 tidak ada di BHP/)
  })
  it('konsumsi di BKU tidak dianggap selisih BHP (ARKAS tidak mencetaknya), kecuali BHP-nya memuat rekening itu', () => {
    const makan = bku('2026-01-28', '5.1.02.01.01.0052', 'BNU11', 750000, 'Konsumsi Makan dan Minum-Makan')
    const surat = { ...bhp.baris[0], bukti: 'BNU23', jumlah: 625000, tanggal: '2026-01-31' }
    const lengkap = { ...bhp, baris: [...bhp.baris, surat] }, a = { baris: [...arkas.baris, makan] }
    const temuan = []
    const h = bandingBarang({ bhp: lengkap, arkas: a }, null, (x) => temuan.push(x))
    expect(temuan).toEqual([])
    expect(h.bhp.perBulan[0]).toMatchObject({ rekap: 1327900, bku: 1327900, konsumsi: 750000 })
    const h2 = bandingBarang({ bhp: { ...lengkap, baris: [...lengkap.baris, { ...surat, rekening: '5.1.02.01.01.0052', bukti: 'BNU10', jumlah: 90000 }] }, arkas: a }, null)
    expect(h2.bhp.beda).toHaveLength(2)
  })
  it('tiga arah: cocok, belum di BMD, gabungan di SIBOS, menunggu BHM bulan lain', () => {
    const sibos = [{ id_belanja: 'b1', pekerjaan: 'HDD', tanggal: '2026-01-30', nama: 'Hardisk 1Tb', unit: 2, harga: 1050000, jumlah: 2100000, rekening: '5.2.02.10.02.0005' },
      { id_belanja: 'b2', pekerjaan: 'Buku', tanggal: '2026-01-27', nama: 'Pembelian buku', unit: 1, harga: 13000000, jumlah: 13000000, rekening: '-' }]
    const { modal } = bandingBarang({ bhm, bhp, arkas, bmd }, sibos)
    const cari = (n) => [...modal.baris, ...modal.menunggu].find((x) => x.nama.startsWith(n))
    expect(cari('Hardisk')).toMatchObject({ status: 'cocok', kurang: [] })
    expect(cari('Buku Contoh')).toMatchObject({ status: 'periksa', gabungan: true, kurang: ['BMD SIMAKDA', 'rincian SIBOS'] })
    expect(cari('Meja')).toMatchObject({ status: 'menunggu', bulan: '2026-03', bukti: 'BNU56' })
    expect(modal.bulanMenunggu).toEqual(['2026-03'])
  })
  it('rekening SIBOS bukan belanja modal dilaporkan', () => {
    const s = itemSibos([{ id: 'x', status: 'lunas', nama_pekerjaan: 'HDD', tgl_lunas: '2026-01-30', bnu: { '05.08.02 5.1.02.01.01.0012': 'BNU 12' }, item: [{ nama: 'Hardisk 1Tb', volume: 2, harga: 1050000, jumlah: 2100000, kode_kegiatan: '05.08.02', kode_rekening: '5.1.02.01.01.0012' }] }], (b) => b.tgl_lunas)
    expect(s[0]).toMatchObject({ bukti: 'BNU12', unit: 2 })
    expect(bandingBarang({ bhm }, s).modal.baris.find((x) => x.nama.startsWith('Hardisk'))).toMatchObject({ salahRekening: true, status: 'periksa' })
  })
  const baris = (tanggal, bukti, uraian, unit, harga, rekening = '5.2.02.05.02.0001') => ({ tanggal, bukti, uraian, unit, harga, jumlah: unit * harga, rekening, kegiatan: '05.08.02' })
  const rekap = (...b) => ({ jenis: 'bhm', bulan: ['2026-03', '2026-10', '2026-12'], bulan_cetak: null, baris: b, total: 0, peringatan: [] })
  const item = (id, tanggal, nama, unit, harga, rekening = '5.2.02.05.02.0001') => ({ id_belanja: id, pekerjaan: id, tanggal, nama, unit, harga, jumlah: unit * harga, rekening })
  it('pembelian yang sama dua kali setahun tidak tertukar; rincian yang berbeda dilaporkan', () => {
    const temuan = []
    const r = bandingBarang({ bhm: rekap(baris('2026-03-02', 'BNU52', 'Meja Siswa', 64, 450000), baris('2026-03-02', 'BNU52', 'Kursi Sekolah', 64, 300000), baris('2026-12-07', 'BNU461', 'Meja Siswa', 64, 450000), baris('2026-12-07', 'BNU461', 'Kursi Sekolah', 64, 300000)) },
      [item('maret', '2026-02-27', 'Meja Siswa', 64, 450000), item('maret', '2026-02-27', 'Kursi Sekolah', 4, 300000), item('maret', '2026-02-27', 'Meja Kerja', 10, 1800000), item('des', '2026-12-07', 'Kursi Kayu Siswa', 64, 300000), item('des', '2026-12-07', 'Meja Kayu Siswa', 64, 450000)], (x) => temuan.push(x))
    expect(r.modal.ringkas).toMatchObject({ cocok: 3, periksa: 1 })
    expect(r.modal.baris[0]).toMatchObject({ bukti: 'BNU52', nama: 'Kursi Sekolah', rincianBeda: true, kurang: ['rincian SIBOS'] })
    expect(r.modal.baris[0].isiSibos.map((x) => x.nama)).toEqual(['Kursi Sekolah', 'Meja Kerja'])
    expect(r.modal.baris.filter((x) => x.asal === 'sibos')).toEqual([])
    expect(temuan).toHaveLength(1)
  })
  it('barang lain yang kebetulan senilai tidak dianggap sama', () => {
    const r = bandingBarang({ bhm: rekap(baris('2026-12-25', 'BNU504', 'Tensimeter Digital', 1, 450000)) }, [item('spanduk', '2026-10-26', 'Cetak Spanduk', 1, 450000, '5.1.02.01.01.0012')])
    expect(r.modal.baris[0]).toMatchObject({ kurang: ['SIBOS'], sibos: null })
  })
  it('Rekap BMD baru satu semester: barang sesudahnya menunggu, bukan salah; dua semester disatukan', () => {
    const temuan = []
    const isi = rekap(baris('2026-12-14', 'BNU472', 'Kipas Angin', 5, 780000))
    const r = bandingBarang({ bhm: isi, bmd }, null, (x) => temuan.push(x))
    expect(r.modal.baris[0]).toMatchObject({ status: 'cocok', bmdMenunggu: true, kurang: [] })
    expect(temuan.map((x) => x.tingkat)).toEqual(['info'])
    const s2 = { periode: { dari: '2026-07-01', sampai: '2026-12-31' }, total: 3900000, _diunggah: '2', kelompok: [{ akun: 'Belanja Modal Peralatan dan Mesin', total: 3900000, barang: [{ nama: 'Kipas Angin', unit: 5, harga: 780000, jumlah: 3900000 }] }] }
    const g = gabungDok('bmd', [{ ...bmd, total: 3000000, _diunggah: '1' }, s2])
    expect(g).toMatchObject({ total: 6900000, periode: { dari: '2026-01-01', sampai: '2026-12-31' } })
    expect(g.kelompok).toHaveLength(1)
    expect(bandingBarang({ bhm: isi, bmd: g }, null).modal.baris.find((x) => x.nama === 'Kipas Angin').bmd).toBeTruthy()
    expect(gabungDok('bmd', [{ ...bmd, _diunggah: '1' }, { ...bmd, total: 9, _diunggah: '3' }]).total).toBe(9) // periode sama: unggahan terbaru
  })
  it('masuk ke mesin rekonsiliasi & penggabungan per bulan', () => {
    const feb = { ...bhm, bulan: ['2026-02'], bulan_cetak: '2026-02', baris: [], total: 0 }
    const g = gabungDok('bhm', [bhm, feb])
    expect(g).toMatchObject({ bulan: ['2026-01', '2026-02'], total: 14600000 })
    const h = rekonsiliasi({ arkas, bhm: g, bhp })
    expect(h.temuan.some((x) => x.pasangan === 'barang' && x.kunci)).toBe(true)
    expect(rekonsiliasi({ arkas, bhm, bhp }, ['2026-03']).barang).toBe(null)
  })
})
