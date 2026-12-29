// Buku Pembantu Rincian Objek Belanja (pembaca) & Samakan BNU (pemasangan transaksi ↔ nomor bukti) — data tiruan
import { describe, it, expect } from 'vitest'
import { bacaObjekArkas, bandingObjek } from '@/utils/rekon/objek'
import { kenaliDokumen, gabungDok } from '@/utils/rekon/muat'
import { usulanBnu, notaArkas, dataBnu, tugaskan } from '@/utils/samakanBnu'
import { uraiBnu, teksBnu, bnuTerakhir, bnuSemua, bnuUsulan } from '@/utils/bnu'
import { grupKwitansiBesar } from '@/components/spj/paket'

const t = (s, x, y, w = 40) => ({ s, x, y, w, h: 9 })
function halaman(bulan, anggaran, rows, total) {
  const kanan = (s, x2, y) => t(s, x2 - s.length * 5, y, s.length * 5)
  const items = [t('BUKU PEMBANTU RINCIAN OBJEK BELANJA', 144, 799, 305), t(`Bulan ${bulan} Tahun 2026`, 220, 778, 155), t('NPSN', 30, 748), t(':', 203, 748, 3), t('40300000', 211, 748), t('Anggaran Belanja', 30, 626, 92), t(':', 203, 626, 3), t(`Rp. ${anggaran}`, 211, 626, 80),
    t('Tanggal', 36, 595), t('No BKU', 93, 595), t('Uraian', 215, 595), t('Realisasi', 339, 595), t('Jumlah', 423, 595), t('Sisa Anggaran', 486, 595)]
  let y = 580
  rows.forEach((r) => {
    items.push(t(r[0], 31, y, 50), t(r[1], 95, y, 37), kanan(r[3], 401, y), kanan('1.000', 480, y), kanan('2.000', 565, y))
    r[2].split('|').forEach((u, k) => items.push(t(u, 143, y - k * 11, 120)))
    y -= r[2].includes('|') ? 25 : 14
  })
  items.push(t('Jumlah', 200, y, 35), t(total, 357, y, 44), t('Menyetujui,', 60, y - 40), t('Buku Rincian Pembatu Objek 2026', 30, 20, 150))
  return [{ w: 595.5, h: 842, items }]
}

describe('pembaca Buku Pembantu Rincian Objek', () => {
  const H = halaman('Januari', '10.000.000', [['21-01-2026', 'BNU01', 'Tagihan Listrik-Golongan Tarif P-1 / TR,|6.600 Va', '500.000'], ['21-01-2026', 'BNU01', 'Biaya Admin Transfer Bank', '2.500'], ['30-01-2026', 'BNU16', 'Satpam Budi', '1.500.000']], '2.002.500')
  it('mengenali jenis, uraian dua baris, jumlah, dan sisa', () => {
    expect(kenaliDokumen('BUKU PEMBANTU RINCIAN OBJEK BELANJA Bulan Januari')).toBe('objek')
    const h = bacaObjekArkas(H)
    expect(h).toMatchObject({ jenis: 'objek', bulan: ['2026-01'], bulan_cetak: '2026-01', anggaran: 10000000, total: 2002500, sisa: 7997500, peringatan: [], npsn: '40300000' })
    expect(h.baris[0]).toMatchObject({ tanggal: '2026-01-21', bukti: 'BNU01', uraian: 'Tagihan Listrik-Golongan Tarif P-1 / TR, 6.600 Va', jumlah: 500000 })
    expect(h.baris).toHaveLength(3)
  })
  it('dicocokkan dengan BKU per nomor bukti', () => {
    const o = bacaObjekArkas(H), b = (bukti, keluar, jenis = 'belanja', uraian = 'x') => ({ tanggal: '2026-01-21', bukti, keluar, jenis, uraian })
    const temuan = []
    const sama = bandingObjek(o, { baris: [b('BNU01', 500000), b('BNU02', 2500, 'admin', 'Biaya Admin Transfer Bank'), b('BNU16', 1500000)] }, (x) => temuan.push(x))
    expect(temuan).toEqual([]); expect(sama.perBulan[0]).toMatchObject({ objek: 2002500, bku: 2002500, beda: [] })
    bandingObjek(o, { baris: [b('BNU01', 500000), b('BNU17', 1500000)] }, (x) => temuan.push(x))
    expect(temuan[0].tingkat).toBe('penting'); expect(temuan[0].rincian).toHaveLength(2)
  })
  it('beberapa bulan digabung', () => {
    const feb = bacaObjekArkas(halaman('Februari', '7.997.500', [['02-02-2026', 'BNU23', 'Buku Catatan', '100.000']], '100.000'))
    expect(gabungDok('objek', [feb, bacaObjekArkas(H)])).toMatchObject({ bulan: ['2026-01', '2026-02'], total: 2102500 })
  })
})

describe('teks BNU', () => {
  it('rentang & daftar', () => {
    expect(uraiBnu('BNU 16–20, 22')).toEqual([16, 17, 18, 19, 20, 22]); expect(uraiBnu('BNU 05')).toEqual([5]); expect(uraiBnu('')).toEqual([])
    expect(teksBnu([22, 16, 17, 18])).toBe('BNU 16–18, 22'); expect(teksBnu([28, 29])).toBe('BNU 28, 29'); expect(teksBnu([5])).toBe('BNU 05'); expect(teksBnu([])).toBe('')
  })
  it('isian formulir & nomor berikutnya', () => {
    expect(bnuSemua(['a', 'b'], '16-20')).toEqual({ a: 'BNU 16-20', b: 'BNU 16-20' }); expect(bnuSemua(['a'], 'abc')).toEqual({ a: '' }); expect(bnuSemua(['a'], 'BNU 07')).toEqual({ a: 'BNU 07' })
    expect(bnuTerakhir([{ id: 1, bnu: { x: 'BNU 505–509' } }, { id: 2, bnu: { x: 'BNU 12' } }])).toEqual({ maks: 509, lebar: 3 })
    const d = [{ id: 1, tgl_lunas: '2026-12-20', bnu: { x: 'BNU 411' } }, { id: 2, tgl_lunas: '2026-02-06', bnu: {} }]
    expect([bnuUsulan(d, 2, '2026-02-06'), bnuUsulan(d, 3, '2026-12-21'), bnuUsulan(d, 3, '')]).toEqual(['', '412', '412']) // transaksi lama tidak diberi nomor terakhir
  })
})

describe('samakan BNU', () => {
  const buku = (rows) => ({ bulan: [...new Set(rows.map((r) => r[0].slice(0, 7)))], baris: rows.map(([tanggal, n, uraian, jumlah]) => ({ tanggal, bukti: `BNU${n}`, uraian, jumlah })) })
  const item = (nama, jumlah, x = {}) => ({ id: nama, nama, jumlah, kode_kegiatan: '05.08.01', kode_rekening: '5.1.02.01.01.0012', uraian_rkas: '', ...x })
  const trx = (id, tgl, nama, it, x = {}) => ({ id, status: 'lunas', jenis: 'pengadaan', tgl_lunas: tgl, nama_pekerjaan: nama, item: it, total: it.reduce((s, i) => s + i.jumlah, 0), bnu: {}, ...x })
  const cari = (h, id) => h.usulan.find((u) => u.id === id)

  it('penugasan biaya minimum', () => {
    expect(tugaskan([[1, 2], [1, 9]])).toEqual([1, 0]); expect(tugaskan([[Infinity, 3]])).toEqual([1]); expect(tugaskan([[Infinity]])).toEqual([-1])
  })
  it('isi, ganti, dan sama; biaya admin tidak ikut dihitung', () => {
    const k = '05.08.01 5.1.02.01.01.0012'
    const h = usulanBnu([trx('a', '2026-08-03', 'Pembelian Besi Pengaman Kantor', [item('Besi Pengaman Kantor', 7600000)], { bnu: { [k]: 'BNU 181' } }), trx('b', '2026-08-03', 'Pembuatan Stempel', [item('Stempel Flash', 720000)]), trx('c', '2026-08-04', 'Cetak Spanduk', [item('Spanduk', 130000)], { bnu: { [k]: 'BNU 234' } })],
      { objek: buku([['2026-08-03', 229, 'Besi Pengaman Kantor', 7600000], ['2026-08-03', 229, 'Biaya Admin Transfer Antar Bank', 2900], ['2026-08-03', 233, 'Stempel Flash', 720000], ['2026-08-05', 234, 'Spanduk', 130000]]) })
    expect(cari(h, 'a')).toMatchObject({ nomor: [229], lama: [181], status: 'ganti', yakin: 'tinggi', teks: 'BNU 229' })
    expect(cari(h, 'b')).toMatchObject({ nomor: [233], status: 'isi' }); expect(cari(h, 'c').status).toBe('sama'); expect(h.tanpaSibos).toEqual([])
  })
  it('belanja lain yang kebetulan senilai tidak dipasangkan', () => {
    const h = usulanBnu([trx('a', '2026-11-05', 'Honor Fasilitator Diklatsar PMR', [item('Honor Fasilitator', 1200000)])], { objek: buku([['2026-11-09', 383, 'Honorarium Penyuluh/Pendamping', 1200000], ['2026-12-15', 475, 'Jasa Rias/Makeup', 1200000]]) })
    expect(cari(h, 'a').nomor).toEqual([383]); expect(h.tanpaSibos.map((n) => n.n)).toEqual([475])
    const g = usulanBnu([trx('a', '2026-10-15', 'Pendaftaran Olimpiade Informatika', [item('Pendaftaran Olimpiade Informatika', 500000)])], { objek: buku([['2026-10-16', 350, 'Pendaftaran Olimpiade Informatika', 700000], ['2026-11-09', 390, 'Pendaftaran Lomba Pramuka', 500000]]) })
    expect(g.usulan).toEqual([]); expect(g.tanpaArkas[0].mirip).toMatchObject({ n: 350, total: 700000 })
  })
  it('gaji per orang & bulan yang disebut; langganan koran per media', () => {
    const orang = [['Satpam Budi', 1500000], ['Pustakawan Rina', 1200000]], media = [['Majalah PENDIDIKAN', 60000], ['Surat Kabar KOTA', 150000]]
    const rows = []; let n = 10
    for (let m = 1; m <= 12; m++) { // dicatat awal bulan berikutnya
      const tgl = m === 12 ? '2026-12-25' : `2026-${String(m + 1).padStart(2, '0')}-02`
      orang.forEach(([u, j]) => rows.push([tgl, n++, u, j])); media.forEach(([u, j]) => rows.push([tgl, n++, u, j]))
    }
    const gaji = (m, tgl, nama) => trx(`g${m}`, tgl, `Pembayaran Gaji Honorarium Bulanan PTT Bulan ${nama} 2026`, [item('Gaji', 2700000, { uraian_rkas: 'Satpam Budi' })], { jenis: 'honor', penerima: [{ nama: 'Budi S', bruto: 1500000 }, { nama: 'Rina, A.Md.', bruto: 1200000 }] })
    const h = usulanBnu([gaji(10, '2026-10-30', 'Oktober'), gaji(11, '2026-11-01', 'November'), trx('k3', '2026-03-31', 'Bayar Langganan Majalah, Surat Kabar Bulan Maret 2026', media.map(([u, j]) => item(u, j)))], { objek: buku(rows) })
    expect(cari(h, 'g10')).toMatchObject({ teks: 'BNU 46, 47', yakin: 'tinggi' }) // Oktober = urutan ke-10
    expect(cari(h, 'g11')).toMatchObject({ teks: 'BNU 50, 51' }); expect(cari(h, 'k3')).toMatchObject({ teks: 'BNU 20, 21', yakin: 'tinggi' })
  })
  it('transpor bernilai sama: urut tanggal; ARKAS tidak mendahului pembayaran; yang meragukan ditandai', () => {
    const tr = (id, tgl, bnu) => trx(id, tgl, `Biaya Transpor Kegiatan ${id}`, [item('Transpor', 100000, { uraian_rkas: 'Transportasi-Dalam Daerah' })], { bnu: bnu ? { x: `BNU ${bnu}` } : {} })
    const T = 'Transportasi-Dalam Daerah'
    const h = usulanBnu([tr('a', '2026-11-13'), tr('b', '2026-11-20')], { objek: buku([['2026-11-09', 380, T, 100000], ['2026-11-17', 419, T, 100000], ['2026-11-26', 425, T, 100000]]) })
    expect(cari(h, 'a').nomor).toEqual([419]); expect(cari(h, 'b').nomor).toEqual([425]); expect(h.tanpaSibos.map((n) => n.n)).toEqual([380])
    // kegiatannya berbeda di BKU & belum diketahui di SIBOS → perlu dipastikan
    const bku = { baris: [['BNU30', '04.06.05'], ['BNU31', '05.05.05']].map(([bukti, kegiatan]) => ({ tanggal: '2026-02-06', bukti, kegiatan, rekening: '5.1.02.04.01.0003', uraian: T, keluar: 100000, jenis: 'belanja' })) }
    const polos = (id) => ({ ...tr(id, '2026-02-06'), item: [{ ...item('Transpor', 100000), kode_kegiatan: '' }] })
    const g = usulanBnu([polos('a'), polos('b')], { arkas: bku })
    expect(g.usulan.map((u) => u.yakin)).toEqual(['sedang', 'sedang']); expect(cari(g, 'a').lain).toEqual([31]); expect(notaArkas({ arkas: bku })[0].baris[0].kegiatan).toBe('04.06.05')
  })
  it('tanggal lunas salah tahun: tetap dipasangkan lewat tanggal terima & ditandai', () => {
    const b = trx('a', '2027-01-01', 'Konsumsi Survei Lingkungan Belajar', [item('Konsumsi Makan dan Minum-Makan', 1800000), item('Konsumsi Makan dan Minum-Snack/Kudapan', 900000)], { tahun: 2026, tgl_terima: '2026-07-31' })
    const h = usulanBnu([b], { objek: buku([['2026-08-03', 232, 'Konsumsi Makan dan Minum-Makan', 1800000], ['2026-08-03', 232, 'Konsumsi Makan dan Minum-Snack/Kudapan', 900000]]) })
    expect(cari(h, 'a')).toMatchObject({ nomor: [232], salahTahun: true, lunas: '2027-01-01', yakin: 'tinggi' })
  })
  it('data simpan: BNU sama di semua rekening, kunci lama tidak tersisa', () => {
    const b = trx('a', '2026-10-26', 'Roda Speaker', [item('Roda', 485000), item('Jasa Tukang', 350000, { kode_rekening: '5.1.02.02.01.0016' })], { bnu: { 'lama lama': 'BNU 5' } })
    expect(dataBnu(b, [367])).toEqual({ bnu: { '05.08.01 5.1.02.01.01.0012': 'BNU 367', '05.08.01 5.1.02.02.01.0016': 'BNU 367' } })
  })
  it('kwitansi besar: satu nomor yang sama digabung, rentang nomor tidak', () => {
    const k = '05.08.01 5.1.02.01.01.0012', a = trx('a', '2026-01-30', 'Koran Januari', [item('Koran', 625000)], { bnu: { [k]: 'BNU 68–71' }, pajak: [] }), b = { ...a, id: 'b', nama_pekerjaan: 'Koran Februari' }
    expect(grupKwitansiBesar(a, [a, b])[0].baris).toHaveLength(1)
    const satu = (x) => ({ ...x, bnu: { [k]: 'BNU 68' } })
    expect(grupKwitansiBesar(satu(a), [satu(a), satu(b)])[0].baris).toHaveLength(2)
  })
})
