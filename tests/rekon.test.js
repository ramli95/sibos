// Rekonsiliasi dokumen: pembaca BKU ARKAS (item PDF tiruan) & mesin pencocokan (data tiruan, bukan data sekolah)
import { describe, it, expect } from 'vitest'
import { bacaBkuArkas, bacaJurnal, angkaId, normalBukti } from '@/utils/rekon/baca'
import { cocokkan, rekonsiliasi, arusArkas, panduanArkas, bahanBaRekon, sidik, bulanDokumen } from '@/utils/rekon/cocok'
import { rekonPajak, jenisPajak } from '@/utils/rekon/pajak'
import { indeksSibos, tautTemuan } from '@/utils/rekon/sibos'
import { kenaliDokumen, gabungDok, peranBerkas } from '@/utils/rekon/muat'

const it_ = (s, x, y, w = 40, h = 9.9) => ({ s, x, y, w, h })
function halamanArkas(rows) {
  const items = [it_('BUKU KAS UMUM', 300, 569, 120, 13.9), it_('TANGGAL', 36, 404), it_('URAIAN', 410, 404), it_('PENERIMAAN', 615, 404), it_('PENGELUARAN', 682, 404), it_('SALDO', 768, 404)]
  ;['1', '2', '3', '4', '5', '6', '7', '8'].forEach((n, i) => items.push(it_(n, [52, 105, 163, 217, 422, 638, 708, 779][i], 384, 4)))
  rows.forEach((r, i) => {
    const y = 360 - i * 25
    items.push(it_(r.tgl, 33, y, 41))
    if (r.keg) items.push(it_(r.keg, 90, y, 34))
    if (r.rek) { items.push(it_(r.rek.slice(0, 15), 136, y + 6, 56)); items.push(it_(r.rek.slice(15), 160, y - 6, 9)) }
    if (r.bukti) items.push(it_(r.bukti, 206, y, 26))
    items.push(it_(r.uraian, 243, y, 200))
    items.push(it_(r.t, 670 - r.t.length * 4.5, y, r.t.length * 4.5), it_(r.k, 747 - r.k.length * 4.5, y, r.k.length * 4.5), it_(r.s, 812 - r.s.length * 4.5, y, r.s.length * 4.5))
  })
  items.push(it_('Draft', 361, 320, 276, 90.2))
  return [{ w: 842, h: 595, items }]
}

describe('pembaca BKU ARKAS', () => {
  const h = bacaBkuArkas(halamanArkas([
    { tgl: '20-01-2026', bukti: 'BBU01', uraian: 'Terima Dana BOSP Tahap 1 2026', t: '1.000.000', k: '0', s: '1.000.000' },
    { tgl: '21-01-2026', keg: '06.07.01.', rek: '5.1.02.02.01.0061', bukti: 'BNU01', uraian: 'Tagihan Listrik 6.600 Va', t: '0', k: '97.500', s: '902.500' },
    { tgl: '21-01-2026', keg: '07.05.01.', rek: '5.1.02.01.01.0012', bukti: 'BNU01', uraian: 'Biaya Admin Transfer Bank', t: '0', k: '2.500', s: '900.000' },
  ]))
  it('baris, kode & jenis', () => {
    expect(h.baris).toHaveLength(3)
    expect(h.baris[1]).toMatchObject({ tanggal: '2026-01-21', kegiatan: '06.07.01', rekening: '5.1.02.02.01.0061', bukti: 'BNU01', keluar: 97500, saldo: 902500, jenis: 'belanja' })
    expect(h.baris[1].uraian).toBe('Tagihan Listrik 6.600 Va')
    expect(h.baris[2].jenis).toBe('admin')
    expect(h.baris[0].jenis).toBe('dana')
    expect(h.draft).toBe(true)
    expect(h.peringatan).toEqual([])
  })
  it('arus bank per bukti (belanja + admin = satu transfer)', () => {
    const { arus } = arusArkas(h)
    expect(arus.find((a) => a.bukti === 'BNU01')).toMatchObject({ nilai: 100000, arah: 'D' })
  })
  it('angka & bukti', () => {
    expect(angkaId('Rp1.234.567,00')).toBe(1234567)
    expect(angkaId('590.700.000')).toBe(590700000)
    expect(normalBukti('BNU007')).toBe('BNU7')
  })
})

const k = (id, tanggal, nilai, label = '', extra = {}) => ({ id, sumber: 'koran', tanggal, arah: 'D', nilai, label, uraian: label, penerima: [], ...extra })
const a = (id, tanggal, nilai, bukti, uraian = '', extra = {}) => ({ id, sumber: 'arkas', tanggal, arah: 'D', nilai, bukti, uraian, baris: [], ...extra })

describe('pencocokan', () => {
  it('cocok, beda tanggal, gabungan, beda nilai (admin), tanpa pasangan', () => {
    const K = [k('k1', '2026-01-21', 100000), k('k2', '2026-01-25', 50000, 'TRANSPOR RAPAT'), k('k3', '2026-01-26', 300000, 'SIPLAH'), k('k4', '2026-01-27', 2602900, 'SIPLAH TELKOM'), k('k5', '2026-01-28', 77000, 'BIAYA LAIN')]
    const A = [a('a1', '2026-01-21', 100000, 'BNU1'), a('a2', '2026-01-23', 50000, 'BNU2', 'Transpor rapat'), a('a3', '2026-01-26', 120000, 'BNU3'), a('a4', '2026-01-26', 180000, 'BNU4'), a('a5', '2026-01-27', 2600000, 'BNU5'), a('a6', '2026-01-29', 999, 'BNU6')]
    const h = cocokkan(K, A)
    const st = (id) => h.pasangan.find((p) => p.a.some((x) => x.id === id))?.status
    expect(st('k1')).toBe('cocok')
    expect(st('k2')).toBe('beda_tanggal')
    expect(st('k3')).toBe('gabungan')
    expect(st('k4')).toBe('beda_nominal')
    expect(h.sisaA.map((x) => x.id)).toEqual(['k5'])
    expect(h.sisaB.map((x) => x.id)).toEqual(['a6'])
  })
  it('satu nomor CMS berisi beberapa penerima dipecah bila perlu', () => {
    const pecah = [k('p1', '2026-02-27', 1500000, 'BACHTIAR — GAJI', { penerima: ['BACHTIAR'] }), k('p2', '2026-02-27', 1300000, 'HAYA — GAJI', { penerima: ['HAYA'] })]
    const K = [{ ...k('g', '2026-02-27', 2800000, 'BACHTIAR, HAYA — GAJI'), pecahan: pecah }]
    const A = [a('x1', '2026-02-27', 1500000, 'BNU10', 'Tenaga Keamanan (Bachtiar)'), a('x2', '2026-03-02', 1300000, 'BNU11', 'Tenaga Keamanan (Haya)')]
    const h = cocokkan(K, A)
    expect(h.sisaA).toHaveLength(0)
    expect(h.sisaB).toHaveLength(0)
  })
})

describe('rekonsiliasi lengkap', () => {
  const baris = (tanggal, bukti, uraian, keluar, saldo, terima = 0) => ({ tanggal, bukti, uraian, keluar, terima, saldo, kegiatan: '06.05.08', rekening: '5.1.02.01.01.0012', jenis: /admin/i.test(uraian) ? 'admin' : terima ? 'dana' : 'belanja' })
  const dok = {
    koran: { mutasi: [
      { no: 1, tanggal: '2026-01-20', uraian: 'SPAN 123', debit: 0, kredit: 1000000, saldo: 1000000 },
      { no: 2, tanggal: '2026-01-26', uraian: '000007.1302.2288.0126|SIPLAH TELKOM|PT BANK', debit: 102900, kredit: 0, saldo: 897100 },
      { no: 3, tanggal: '2026-01-27', uraian: '000008.1302.2288.0126|SIPLAH TELKOM|PT BANK', debit: 202900, kredit: 0, saldo: 694200 },
    ], saldo_awal: 0, saldo_akhir: 694200 },
    arkas: { baris: [
      baris('2026-01-20', 'BBU01', 'Terima Dana BOSP', 0, 1000000, 1000000),
      baris('2026-01-26', 'BNU01', 'Kertas HVS', 100000, 900000),
      baris('2026-01-27', 'BNU02', 'Tinta Printer', 200000, 700000),
      baris('2026-01-31', 'BNU03', 'Biaya Admin Transfer Antar Bank', 5800, 694200),
    ], peringatan: [], ttd: ['197203191999031002', '199511152020121007'] },
    simakda: { nota: [
      { no: 1, tanggal: '2026-01-20', uraian: 'Salur Dana BOSP', baris: [{ akun: 'Pendapatan dana bos', terima: 1000000, keluar: 0, saldo: 1000000 }], terima: 1000000, keluar: 0, jenis: 'dana', saldo: 1000000 },
      { no: 2, tanggal: '2026-01-26', uraian: 'Pembelian Kertas', baris: [{ akun: 'Belanja Barang dan Jasa BOSP', terima: 0, keluar: 102900, saldo: 897100 }], terima: 0, keluar: 102900, jenis: 'belanja', saldo: 897100 },
      { no: 3, tanggal: '2026-01-27', uraian: 'Pembelian Tinta', baris: [{ akun: 'Belanja Barang dan Jasa BOSP', terima: 0, keluar: 202900, saldo: 694200 }], terima: 0, keluar: 202900, jenis: 'belanja', saldo: 694200 },
    ], saldo_awal: 0, peringatan: [], ttd: ['197203191999031002', '199515112020121007'] },
  }
  const h = rekonsiliasi(dok)
  it('biaya admin yang dicatat sekaligus dikenali', () => {
    const t = h.temuan.find((x) => x.kategori === 'admin')
    expect(t.pesan).toContain('BNU03')
    expect(t.rincian).toHaveLength(2)
    expect(h.temuan.some((x) => x.kategori === 'tidak_ada_koran')).toBe(false)
  })
  it('SIMAKDA yang sudah sama dengan bank diarahkan untuk memperbaiki ARKAS', () => {
    const t = h.temuan.filter((x) => x.pasangan === 'arkas-simakda' && x.kategori === 'nominal')
    expect(t.length).toBe(2)
    t.forEach((x) => { expect(x.tingkat).toBe('info'); expect(x.saran).toMatch(/perbaiki nilai di ARKAS/) })
  })
  it('panduan perbaikan ARKAS & berita acara menjelaskan selisih', () => {
    const p = panduanArkas(h, '2026-01')
    expect(p.baris.filter((x) => x.aksi === 'admin')).toHaveLength(2)
    expect(p.baris.find((x) => x.aksi === 'hapus').langkah[0]).toMatch(/Hapus BNU03/)
    const ba = bahanBaRekon(rekonsiliasi({ ...dok, arkas: { ...dok.arkas, baris: dok.arkas.baris.slice(0, 3).map((b, i) => (i === 2 ? { ...b, saldo: 700000 } : b)) } }), '2026-01')
    expect(ba.selisih).toBe(5800)
    expect(ba.sisa).toBe(0)
  })
  it('lembar jurnal rekonsiliasi, temuan & perbaikan', async () => {
    const { susunRekonsiliasi } = await import('@/utils/jurnalTambahan')
    const kunciAdmin = panduanArkas(h, '2026-01').baris.find((x) => x.aksi === 'admin').kunci
    const r = susunRekonsiliasi({ tahun: 2026, hasil: h, selesai: [kunciAdmin], kecuali: [{ kunci: h.temuan[0].kunci, alasan: 'wajar' }] })
    expect(r.rekon.baris[0].slice(0, 3)).toEqual(['Januari 2026', 694200, 694200])
    expect(r.temuan.baris.length).toBe(h.temuan.length)
    expect(r.temuan.baris[0][8]).toBe('Dikecualikan: wajar')
    expect(r.perbaikan.baris.some((x) => x[2] === 'Periksa/hapus' && /Hapus BNU03/.test(x[7]))).toBe(true)
    expect(r.perbaikan.baris.find((x) => x[9] === kunciAdmin)[8]).toBe(true)
  })
  it('NIP penandatangan berbeda & saldo akhir bulan', () => {
    expect(h.temuan.some((x) => /NIP Bendahara berbeda/.test(x.pesan))).toBe(true)
    expect(h.saldo[0]).toMatchObject({ bulan: '2026-01', koran: 694200, arkas: 694200 })
    expect(h.temuan.every((x) => x.kunci)).toBe(true)
  })
})

describe('kenali dokumen', () => {
  it.each([
    ['REKENING KORAN No. Rekening Saldo Awal', 'koran'],
    ['B U K U K A S U M U M T A H U N A N NPSN : 4030', 'arkas'],
    ['BUKU KAS UMUM PERIODE : 01 JANUARI Nomor Tanggal No Bukti', 'simakda'],
    ['KERTAS KERJA RENCANA KEGIATAN DAN ANGGARAN SEKOLAH (RKAS) PER TAHAP', 'rkas'],
    ['No. Lunas Bayar Tanggal Rekening Kegiatan Pemasukan Pengeluaran Saldo', 'jurnal'],
  ])('%s', (t, j) => expect(kenaliDokumen(t)).toBe(j))
})

describe('rekap BMD', () => {
  it('angka format SIMAKDA & pengenalan', async () => {
    const { angkaCampur } = await import('@/utils/rekon/baca')
    expect(angkaCampur('1,250,000.00')).toBe(1250000)
    expect(angkaCampur('1.250.000,00')).toBe(1250000)
    expect(kenaliDokumen('REKAPITULASI PEMBELIAN BARANG MILIK DAERAH Periode')).toBe('bmd')
  })
})

describe('gabung berkas sejenis', () => {
  const b = (tanggal, keluar, saldo) => ({ tanggal, bukti: 'BNU1', rekening: '5.1', uraian: 'x', terima: 0, keluar, saldo, jenis: 'belanja' })
  it('BKU bulanan & unggahan terbaru diutamakan per bulan', () => {
    const tahunan = { baris: [b('2026-01-10', 100, 900), b('2026-02-10', 100, 800)], _id: 't', _diunggah: '2026-12-01' }
    const janLama = { baris: [b('2026-01-10', 150, 850)], bulan_cetak: '2026-01', _id: 'j1', _diunggah: '2026-12-02' }
    const janBaru = { baris: [b('2026-01-10', 120, 880)], bulan_cetak: '2026-01', _id: 'j2', _diunggah: '2026-12-03' }
    const g = gabungDok('arkas', [tahunan, janLama, janBaru])
    expect(g.baris.map((x) => x.keluar)).toEqual([120, 100])
    expect(g.peringatan.some((x) => /dua versi/.test(x))).toBe(true)
    const pr = peranBerkas('arkas', [tahunan, janLama, janBaru])
    expect(pr.j1.dipakai).toEqual([])
    expect(pr.t).toEqual({ dipakai: ['2026-02'], diganti: ['2026-01'] })
  })
})

describe('pasangan manual & pelepasan', () => {
  const K = [k('m1', '2026-03-05', 400000, 'TOKO BANGUNAN'), k('m2', '2026-03-06', 100000, 'TRANSPOR')]
  const A = [a('n1', '2026-03-16', 610000, 'BNU73', 'Jaring kawat'), a('n2', '2026-03-06', 100000, 'BNU60', 'Transpor')]
  it('pasangan manual dibentuk lebih dulu (beda nilai tetap tercatat)', () => {
    const h = cocokkan(K, A, { paksa: [{ a: [sidik(K[0])], b: [sidik(A[0])], catatan: 'dibayar sebagian' }] })
    const p = h.pasangan.find((x) => x.status === 'manual')
    expect(p.selisih).toBe(210000)
    expect(p.manual.catatan).toBe('dibayar sebagian')
    expect(h.sisaA).toHaveLength(0)
  })
  it('pasangan manual yang transaksinya sudah berubah tidak berlaku', () => {
    const h = cocokkan(K, A, { paksa: [{ a: ['k|2026-03-05|D|999|x|'], b: [sidik(A[0])] }] })
    expect(h.manualGagal).toHaveLength(1)
  })
  it('pasangan otomatis yang dilepas tidak dibentuk lagi', () => {
    const h = cocokkan(K, A, { tolak: [{ a: [sidik(K[1])], b: [sidik(A[1])] }] })
    expect(h.pasangan.some((p) => p.a[0].id === 'm2' && p.b[0].id === 'n2')).toBe(false)
  })
})

describe('rekonsiliasi pajak', () => {
  it('jenis pajak dari uraian/akun', () => {
    expect(jenisPajak('Terima PPn (11 %)')).toBe('PPN')
    expect(jenisPajak('Setor PPh Pasal 23 (2%)')).toBe('PPh 23')
    expect(jenisPajak('PPh 4 ayat (2)')).toBe('PPh 4(2)')
    expect(jenisPajak('PPh 21')).toBe('PPh 21')
  })
  it('beda ARKAS–SIMAKDA dan MPN yang belum dicatat', () => {
    const arkas = { baris: [
      { tanggal: '2026-06-04', jenis: 'belanja', bukti: 'BNU1', uraian: 'Sparepart', keluar: 1000000, terima: 0 },
      { tanggal: '2026-06-04', jenis: 'pajak_terima', bukti: '', uraian: 'Terima PPN Pemeliharaan', keluar: 0, terima: 99099 },
      { tanggal: '2026-06-04', jenis: 'pajak_setor', bukti: '', uraian: 'Setor PPN Pemeliharaan', keluar: 99099, terima: 0 },
    ] }
    const simakda = { nota: [{ no: 1, tanggal: '2026-06-04', uraian: 'Sparepart', jenis: 'belanja', baris: [{ akun: 'Terima PPn (11 %)', terima: 99099, keluar: 0 }, { akun: 'Terima PPh Pasal 23 (2%)', terima: 18018, keluar: 0 }] },
      { no: 2, tanggal: '2026-06-04', uraian: 'Setor', jenis: 'pajak_setor', baris: [{ akun: 'Setor PPn (11 %)', terima: 0, keluar: 99099 }] }] }
    const koran = { mutasi: [{ no: 1, tanggal: '2026-06-04', uraian: 'Payment MPN@1302', debit: 99099, kredit: 0, saldo: 1 }, { no: 2, tanggal: '2026-06-04', uraian: 'Payment MPN@1302', debit: 18018, kredit: 0, saldo: 0 }] }
    const h = rekonPajak({ arkas, simakda, koran })
    expect(h.ambil('2026-06', 'PPh 23', 'simakda')).toEqual({ p: 18018, s: 0 })
    expect(h.temuan.some((t) => t.jenis === 'PPh 23' && t.banding === 'arkas-simakda')).toBe(true)
    expect(h.mpn[0].cocok.arkas).toHaveLength(1)
    expect(h.mpn[1].cocok.arkas).toBeNull()
    expect(h.temuan.some((t) => t.banding === 'koran-arkas' && /18\.018/.test(t.pesan))).toBe(true)
  })
})

describe('tautan ke transaksi SIBOS', () => {
  const belanja = [
    { id: 'b1', nama_pekerjaan: 'Jaring kawat loket', bnu: { x: 'BNU73' }, total: 610000, tgl_lunas: '2026-03-16', status: 'lunas', pajak: [] },
    { id: 'b2', nama_pekerjaan: 'Honor satpam', bnu: {}, total: 1500000, tgl_lunas: '2026-03-15', status: 'lunas', pajak: [] },
  ]
  const ix = indeksSibos(belanja)
  it('lewat nomor BNU di temuan', () => { expect(tautTemuan({ pesan: 'ARKAS BNU073 16-03-2026 Rp400.000 — tidak ada di rekening koran.' }, ix).map((x) => x.id)).toEqual(['b1']) })
  it('lewat nilai transfer & tanggal bila tanpa nomor bukti', () => {
    const t = { pesan: 'Rekening koran 16-03-2026 keluar Rp1.502.900', tanggal: '2026-03-16', nilai: 1502900, ref: { sumber: 'koran', nilai: 1502900 } }
    expect(tautTemuan(t, ix).map((x) => x.id)).toEqual(['b2'])
  })
})

describe('Bulan dokumen', () => {
  it('baris tanpa tanggal tidak membuat penghitungan bulan berputar tanpa henti', () => {
    const x = (tanggal, jenis = 'belanja') => ({ tanggal, jenis })
    expect(bulanDokumen([x('2025-11-20'), x(null), x('2026-02-03')])).toEqual(['2025-11', '2025-12', '2026-01', '2026-02'])
    expect(bulanDokumen([x(null), x(''), x('2026-13-01'), x('2026-01-20', 'dana')])).toEqual([])
    expect(bulanDokumen([x('0026-09-09'), x('2026-09-09')])).toEqual(['0026-09', '2026-09'])
    const baris = [{ lunas: '2026-09-02', tanggal: '2026-09-02', bukti: 'BNU1', uraian: 'A', masuk: 0, keluar: 1000, saldo: 9000 }, { lunas: null, tanggal: null, bukti: 'BNU2', uraian: 'B', masuk: 0, keluar: 2000, saldo: 7000 }]
    const koran = { saldo_awal: 10000, mutasi: [{ no: 1, tanggal: '2026-09-02', uraian: 'A', debit: 1000, kredit: 0, saldo: 9000 }] }
    expect(rekonsiliasi({ koran, jurnal: { baris } }).cakup.jurnal).toEqual(['2026-09'])
  })
})

describe('Pembaca catatan manual (jurnal Google Sheets)', () => {
  const it2 = (s, x, y, w) => ({ s, x, y, w, h: 9 })
  const judul = [it2('Kegiatan', 420, 700, 30), it2('Pemasukan', 566, 700, 40), it2('Pengeluaran', 624, 700, 40)]
  const uang = (y, a, b, c) => [it2(a, 566, y, 45), it2(b, 624, y, 50), it2(c, 676, y, 52)]
  it('kolom yang menyatu di cetakan browser dipisah lagi: dua tanggal, serta nomor bukti dengan kegiatan', () => {
    const r = bacaJurnal([{ w: 1400, h: 800, items: [...judul,
      it2('7', 118, 670, 6), it2('9 September 2026 9 September 2026', 138, 670, 110), it2('Operasional', 253, 670, 35), it2('BNU7 Bayar Langganan Contoh Bulan September 2026', 297, 670, 210), ...uang(670, 'Rp0,00', 'Rp100.000,00', 'Rp900.000,00'),
      it2('8', 118, 640, 6), it2('10 September 2026', 138, 640, 50), it2('9 September 2026', 198, 640, 50), it2('Operasional', 253, 640, 35), it2('BNU8', 297, 640, 20), it2('Biaya Transpor Contoh', 320, 648, 90), it2('Kegiatan Kedua', 320, 640, 60), it2('Baris Ketiga', 320, 632, 50), ...uang(640, 'Rp0,00', 'Rp50.000,00', 'Rp850.000,00'),
    ] }])
    expect(r.baris.map((b) => [b.no, b.lunas, b.tanggal, b.kategori, b.bukti, b.uraian, b.keluar, b.saldo])).toEqual([
      [7, '2026-09-09', '2026-09-09', 'Operasional', 'BNU7', 'Bayar Langganan Contoh Bulan September 2026', 100000, 900000],
      [8, '2026-09-10', '2026-09-09', 'Operasional', 'BNU8', 'Biaya Transpor Contoh Kegiatan Kedua Baris Ketiga', 50000, 850000],
    ])
    expect(r.peringatan).toEqual([])
  })
  it('tanggal yang tidak terbaca disebutkan', () => {
    const r = bacaJurnal([{ w: 1400, h: 800, items: [...judul, it2('BNU9', 297, 670, 20), it2('Belanja Contoh', 320, 670, 60), ...uang(670, 'Rp0,00', 'Rp1.000,00', 'Rp9.000,00')] }])
    expect(r.baris[0]).toMatchObject({ lunas: null, bukti: 'BNU9', uraian: 'Belanja Contoh' })
    expect(r.peringatan[0]).toMatch(/1 baris tanggalnya tidak terbaca.*BNU9/)
  })
})
