// Pembaca dokumen pajak (e-billing, bukti bayar, bukti potong) & pencocokan ke kewajiban — data tiruan
import { describe, it, expect } from 'vitest'
import { uraiDokumenPajak, cocokkanDokumen, uang, rapiNtpn, bacaTerbilang, tebakPajak } from '@/utils/bacaPajak'
import { keAbu, kumpulanBentuk, bacaKode, bukaBaku, kemasBaku, bentuk, potongGlif, nolAtauO, padukanBacaan } from '@/utils/ocrGlif'
import hurufBaku from '@/utils/hurufBaku'

const EBILLING = (kode, nominal, uraian, kap = '411618-100 01122026') => `K O D E B I L L I N G
KEMENTERIAN KEUANGAN RI
${kode}
DIREKTORAT JENDERAL PAJAK
NPWP : 0001234567805000
NAMA : DINAS CONTOH
ALAMAT : JL CONTOH NO.2
NOMINAL : ${nominal},00
JUMLAH DETAIL : 1
DETAIL BILLING:
KAP-KJS MASA PAJAK REF TAGIHAN NOP NOMINAL
${kap} - - Rp${nominal},00
TOTAL Rp${nominal},00
URAIAN:
${uraian}
GUNAKAN KODE BILLING DI BAWAH INI
UNTUK MELAKUKAN PEMBAYARAN
KODE BILLING : ${kode}
MASA AKTIF : 01/09/2026 08:35:05`
const WONDR = `Transaksi berhasil!
Rp46.800
20 Agu 2026 - 22:43:02 WIB -
Ref ID: 202608201042570000
Penerimaan Negara - MPN IDR
042390000001477 - DINAS CONTOH
Nama Wajib Pajak DINAS CONTOH
Jumlah Setoran Rp46.800
Kode Billing 042390000001477
Tanggal Buku 21/08/2026
Ntb 640343020117
Total Rp46.800
Jumlah Detil 1
Npwp 0001234567805000
Ntpn 3AC7B9150JRHU4TL
Nomor jurnal 020117`

describe('pengurai dokumen pajak', () => {
  it('uang dengan & tanpa desimal', () => {
    expect(uang('Rp46.800,00')).toBe(46800)
    expect(uang('2.831.700,00')).toBe(2831700)
    expect(uang('46.800')).toBe(46800)
    expect(uang('46,800.00')).toBe(46800)
  })
  it('e-billing Coretax (deposit): kode, nominal, KAP-KJS, uraian', () => {
    const h = uraiDokumenPajak(EBILLING('042390000001477', '46.800', 'Jasa Bongkar Pasang Partisi'))
    expect(h).toMatchObject({ jenis: 'ebilling', kode_billing: '042390000001477', nominal: 46800, kap: '411618', kjs: '100', jenis_pajak: 'Deposit', uraian: 'Jasa Bongkar Pasang Partisi', masa: '2026-01', masa_sampai: '2026-12' })
    expect(h.ntpn).toBe('')
  })
  it('e-billing PPN dengan masa satu bulan', () => {
    expect(uraiDokumenPajak(EBILLING('041690000002172', '2.831.700', 'B-163', '411211-108 12122025'))).toMatchObject({ jenis_pajak: 'PPN', masa: '2025-12', masa_sampai: '2025-12', nominal: 2831700 })
  })
  it('bukti bayar: tanggal transaksi dipakai, bukan tanggal buku', () => {
    expect(uraiDokumenPajak(WONDR)).toMatchObject({ jenis: 'bukti_bayar', ntpn: '3AC7B9150JRHU4TL', kode_billing: '042390000001477', tanggal: '2026-08-20', nominal: 46800, ntb: '640343020117' })
  })
  it('BPN berlabel resmi & NTPN tercetak berkelompok', () => {
    const h = uraiDokumenPajak(`BUKTI PENERIMAAN NEGARA\nTanggal dan Jam Bayar : 2026-01-09 10:20:30\nTanggal Buku : 2026-01-10\nKode Billing : 041660000003337\nNTB : 000012345678\nNTPN : 1FE0 93JQ 8UN2 D4GS\nJumlah Setoran : 756.000,00`)
    expect(h).toMatchObject({ jenis: 'bukti_bayar', ntpn: '1FE093JQ8UN2D4GS', tanggal: '2026-01-09', nominal: 756000, kode_billing: '041660000003337' })
  })
  it('bukti bayar tanpa NTPN ditandai', () => {
    const h = uraiDokumenPajak('Pembayaran Berhasil\nKode Billing 041660000003337\nNominal Rp756.000\n09/01/2026')
    expect(h).toMatchObject({ jenis: 'bukti_bayar', ntpn: '', tanpaNtpn: true, tanggal: '2026-01-09' })
  })
  it('bukti potong BPPU', () => {
    const h = uraiDokumenPajak(`KEMENTERIAN KEUANGAN BUKTI PEMOTONGAN DAN/ATAU PEMUNGUTAN PPh\nBPPU\n2508XYZ93 12-2025 TIDAK FINAL NORMAL\nA.1 NPWP / NIK : 7371000000000002\nA.2 NAMA : TOKO CONTOH\nB.2 Jenis PPh : Pasal 23\n24-104-65 Jasa Selain Jasa Tersebut di Atas yang 11.930.000 2 238.600\nC.4 TANGGAL : 13 Januari 2026`)
    expect(h).toMatchObject({ jenis: 'bupot', no_bupot: '2508XYZ93', masa: '2025-12', jenis_pajak: 'PPh 23', dpp: 11930000, tarif: 2, nominal: 238600, nama: 'TOKO CONTOH', tanggal: '2026-01-13' })
  })
  it('dokumen lain tidak dikenali', () => {
    expect(uraiDokumenPajak('INVOICE\nTotal Rp4.194.000\n07/12/2026').jenis).toBe(null)
    expect(rapiNtpn(' 1fe0-93jq 8un2d4gs ')).toBe('1FE093JQ8UN2D4GS')
  })
})

const kw = (id, jenis, nilai, uraian, extra = {}) => ({ id, id_belanja: 'b' + id, jenis, nilai, uraian, pihak: '', cara: 'potong', status: 'terutang', tgl_pungut: '2026-01-30', ...extra })
const D = (id, t) => ({ id, h: uraiDokumenPajak(t) })
describe('pencocokan dokumen ke kewajiban', () => {
  const eb = EBILLING('042390000001477', '46.800', 'Jasa Bongkar Pasang Partisi')
  it('e-billing + bukti bayar satu kode billing → satu setoran, kewajiban bernominal sama', () => {
    const [g, ...sisa] = cocokkanDokumen([D('f1', WONDR), D('f2', eb)], [kw('1', 'PPh 23', 46800, 'Jasa partisi TU'), kw('2', 'PPh 23', 41300, 'Service AC')])
    expect(sisa).toHaveLength(0)
    expect(g).toMatchObject({ ntpn: '3AC7B9150JRHU4TL', tanggal: '2026-08-20', masa: '', dokumen: { ebilling: 'f2', bukti_bayar: 'f1' }, cara: 'nilai' })
    expect(g.butir.map((x) => x.id)).toEqual(['1'])
  })
  it('kode billing hasil OCR meleset satu angka → ikut e-billing', () => {
    const [g, ...sisa] = cocokkanDokumen([D('f1', WONDR.replaceAll('042390000001477', '042390000007477')), D('f2', eb)], [])
    expect(sisa).toHaveLength(0)
    expect(g.kode_billing).toBe('042390000001477')
  })
  it('nominal sama lebih dari satu → uraian menentukan; gabungan beberapa kewajiban; pajak mitra SIPLah dilewati', () => {
    const [a] = cocokkanDokumen([D('f', eb)], [kw('1', 'PPh 23', 46800, 'Service AC'), kw('2', 'PPh 23', 46800, 'Bongkar pasang partisi ruang TU')])
    expect(a.butir[0].id).toBe('2')
    const [b] = cocokkanDokumen([D('f', eb)], [kw('1', 'PPh 21', 40000, 'Honor A'), kw('2', 'PPh 21', 6800, 'Honor B'), kw('3', 'PPN', 46800, 'ATK', { cara: 'mitra', status: 'disetor' })])
    expect(b).toMatchObject({ cara: 'gabungan' })
    expect(b.butir.map((x) => x.id).sort()).toEqual(['1', '2'])
  })
  it('setoran yang sudah tercatat dilengkapi, bukan digandakan', () => {
    const s = { id: 's1', kode_billing: '042390000001477', ntpn: '', butir: [{ id_pajak: '1' }] }
    const [g] = cocokkanDokumen([D('f1', WONDR)], [kw('1', 'PPh 23', 46800, 'x', { status: 'disetor' })], [s])
    expect(g).toMatchObject({ cara: 'setoran', setoran: { id: 's1' }, ntpn: '3AC7B9150JRHU4TL' })
  })
  it('setoran lama yang tautannya lepas ditautkan ulang ke pajak transaksi yang sama', () => {
    const s = { id: 's1', kode_billing: '042390000001477', butir: [{ id_pajak: 'b1_pph23', id_belanja: 'b1' }] }
    const [g] = cocokkanDokumen([D('f1', WONDR)], [kw('1', 'PPh 21', 58500, 'Partisi'), kw('2', 'PPh 21', 100, 'Lain')], [s])
    expect(g).toMatchObject({ lepas: true, setoran: { id: 's1' }, cara: 'uraian' })
    expect(g.butir.map((x) => x.id)).toEqual(['1'])
  })
  it('uraian mirip tetapi nominal beda → diberi catatan', () => {
    const [g] = cocokkanDokumen([D('f', eb)], [kw('1', 'PPh 21', 58500, 'Biaya Jasa Bongkar Pasang Partisi Ruangan')])
    expect(g).toMatchObject({ cara: 'uraian' })
    expect(g.catatan.join()).toMatch(/nominalnya berbeda/)
  })
})

/* Huruf titik 5×7 sederhana untuk menguji pemeriksa bentuk huruf */
const TITIK = {
  4: ['00010', '00110', '01010', '10010', '11111', '00010', '00010'], A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  1: ['00100', '01100', '00100', '00100', '00100', '00100', '01110'], K: ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'], 5: ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
}
function gambar(barisTeks, skala = 4) {
  const w = 20 + Math.max(...barisTeks.map((t) => t.length)) * 7 * skala, h = barisTeks.length * 12 * skala + 10
  const rgba = new Uint8ClampedArray(w * h * 4).fill(255), kotak = []
  barisTeks.forEach((t, b) => {
    const y0 = 8 + b * 12 * skala
    ;[...t].forEach((ch, i) => TITIK[ch].forEach((r, y) => [...r].forEach((v, x) => { if (v === '1') for (let yy = 0; yy < skala; yy++) for (let xx = 0; xx < skala; xx++) { const p = ((y0 + y * skala + yy) * w + 10 + (i * 7 + x) * skala + xx) * 4; rgba[p] = rgba[p + 1] = rgba[p + 2] = 20 } })))
    kotak.push({ x0: 10, y0, x1: 10 + t.length * 7 * skala, y1: y0 + 7 * skala })
  })
  return { c: keAbu(rgba, w, h), kotak }
}
describe('pemeriksa bentuk huruf NTPN', () => {
  const { c, kotak } = gambar(['4151', 'KASA', '4A154K'])
  const peta = kumpulanBentuk(c, [{ teks: '4151', ...kotak[0] }, { teks: 'KASA', ...kotak[1] }])
  it('memotong huruf & mengumpulkan contoh', () => {
    expect(potongGlif(c, kotak[2])).toHaveLength(6)
    expect([...peta.keys()].sort().join('')).toBe('145AKS')
  })
  // kumpulan huruf baku dari gambar yang sama, seperti hurufBaku.js
  const baku = bukaBaku({ titik: kemasBaku(new Map(['4151', 'KASA'].flatMap((t, b) => potongGlif(c, kotak[b]).map((g, i) => [t[i], bentuk(c, g)])))) })
  it('"A" hasil OCR dikoreksi menjadi "4" menurut bentuknya', () => { expect(bacaKode(c, kotak[2], ['AA154K'], peta, baku, 6).teks).toBe('4A154K') })
  it('tanpa contoh huruf sama sekali: bacaan OCR dipertahankan dan semuanya ditandai', () => { expect(bacaKode(c, kotak[2], ['4A154K'], new Map(), [], 6)).toEqual({ teks: '4A154K', ragu: [0, 1, 2, 3, 4, 5] }) })
  it('bacaan yang benar tidak diubah dan tidak ditandai', () => { expect(bacaKode(c, kotak[2], ['4A154K'], peta, baku, 6)).toEqual({ teks: '4A154K', ragu: [] }) })
  it('hasil OCR yang kelebihan satu huruf tetap sejajar', () => { expect(bacaKode(c, kotak[2], ['4A1I54K'], peta, baku, 6).teks).toBe('4A154K') })
  it('kumpulan huruf baku lengkap & bisa dibuka', () => {
    const b = bukaBaku(hurufBaku)
    expect(b.length).toBeGreaterThan(15)
    b.forEach((x) => expect(x.m.size).toBeGreaterThanOrEqual(31))
  })
})

describe('bukti bayar dompet digital (DANA)', () => {
  it('NTL terbaca sebagai nomor transaksi, NTPN & kode billing tetap benar', () => {
    const h = uraiDokumenPajak(`Transaksi Berhasil
29 Des 2026 • 14:01
Total Bayar Rp33.600
Kode Billing 042740000122233
NTPN C71234ABCD5T4O30
NTL 298600001111`)
    expect(h).toMatchObject({ kode_billing: '042740000122233', ntpn: 'C71234ABCD5T4O30', ntb: '298600001111', nominal: 33600 })
  })
  it('huruf O dibedakan dari angka 0 menurut lebarnya; contoh yang kurang atau tidak seragam tidak dipakai', () => {
    const nol = [0.6, 0.61, 0.62, 0.62, 0.63]
    expect([nolAtauO(0.82, nol), nolAtauO(0.62, nol), nolAtauO(0.7, nol)]).toEqual(['O', '0', ''])
    expect(nolAtauO(0.82, nol.slice(0, 3))).toBe('')
    expect(nolAtauO(0.82, [0.5, 0.6, 0.62, 0.7])).toBe('')
  })
  it('NTPN yang tercetak dua kali saling mengecek', () => {
    expect(padukanBacaan({ teks: 'AB0C', ragu: [2, 3] }, { teks: 'AB0C', ragu: [3] })).toEqual({ teks: 'AB0C', ragu: [3] })
    expect(padukanBacaan({ teks: 'AB0C', ragu: [2] }, { teks: 'ABOC', ragu: [] })).toEqual({ teks: 'ABOC', ragu: [2] })
    expect(padukanBacaan({ teks: 'AB0C', ragu: [] }, null)).toEqual({ teks: 'AB0C', ragu: [] })
  })
})

describe('bukti setor bank lain', () => {
  // titik dua yang terbaca "1"/"2 §", dua kolom dalam satu baris, nominal bertitik ganda
  const KB = `BANK CONTOH INDONESIA BUKTI PENERIMAAN NEGARA Kementerian Keuangan
Tanggal dan Jam Bayar  : 21/09/2026 09:01:02 NTB  : 102300001111
Tanggal Buku : 21/09/2026 NTPN : 01A9C3E720KJNMB5
Kode Billing 1 042490000111222
Jumlah Setoran 2 § 881,982.00 Mata Uang : IDR
Terbilang : DELAPAN RATUS DELAPAN PULUH SATU RIBU SEMBILAN.RATUS DELAPAN PULUH DUA`
  it('dua kolom & angka sisipan dari titik dua', () => {
    expect(uraiDokumenPajak(KB)).toMatchObject({ jenis: 'bukti_bayar', kode_billing: '042490000111222', ntpn: '01A9C3E720KJNMB5', tanggal: '2026-09-21', nominal: 881982, ntb: '102300001111' })
  })
  it('terbilang dibaca walau ada salah huruf & turun baris', () => {
    expect(bacaTerbilang('Sepuluh Ribu Dua Puluh Dua')).toBe(10022)
    expect(bacaTerbilang('satu juta seratus tiga pu1uh sembilan')).toBe(null)
    expect(bacaTerbilang('DELAPAN RATUS DELAPAN PULUH SATU RlBU SEMBILAN RATUS DELAPAN PULUH DUA')).toBe(881982)
    expect(bacaTerbilang('dua belas ribu lima ratus rupiah')).toBe(12500)
    expect(uraiDokumenPajak('Kode Billing 042390000001477\nNTPN 3AC7B9150JRHU4TL\nTerbilang seratus lima ribu\nsembilan ratus rupiah').nominal).toBe(105900)
  })
  it('angka yang berbeda dengan terbilangnya diberi catatan', () => {
    const h = uraiDokumenPajak('Kode Billing 042390000001477\nNTPN 3AC7B9150JRHU4TL\nJumlah Setoran Rp46.300\nTerbilang empat puluh enam ribu delapan ratus rupiah')
    expect(h).toMatchObject({ nominal: 46300, terbilang: 46800 })
    expect(cocokkanDokumen([{ id: 'a', h }])[0].catatan.join()).toMatch(/terbilangnya Rp46\.800/)
  })
})

describe('mencocokkan ke setoran & transaksi yang sudah ada', () => {
  const bukti = (id, kode, ntpn, nominal, tanggal, uraian = '') => ({ id, h: { jenis: 'bukti_bayar', kode_billing: kode, ntpn, nominal, tanggal, jenis_pajak: '', uraian } })
  const k = (id, jenis, nilai, uraian, lain = {}) => ({ id, id_belanja: `b${id}`, jenis, nilai, uraian, pihak: '', tgl_pungut: '2026-04-16', cara: 'luar', status: 'disetor', ...lain })
  it('setoran tanpa NTPN dilengkapi; nominal kembar dibedakan dari uraian', () => {
    const kw = [k('1', 'PPh 21', 360000, 'Honor Proktor TKA', { id_setoran: 's1' }), k('2', 'PPh 23', 360000, 'Konsumsi Panitia SPMB', { id_setoran: 's2' })]
    const st = [{ id: 's1', butir: [{ id_pajak: '1' }] }, { id: 's2', butir: [{ id_pajak: '2' }] }]
    const r = cocokkanDokumen([bukti('a', '1'.repeat(15), 'A'.repeat(15) + '1', 360000, '2026-08-20', 'Jasa Konsumsi Panitia SPMB 2026'), bukti('b', '2'.repeat(15), 'B'.repeat(15) + '1', 360000, '2026-08-20', 'Honor Proktor Pelaksanaan TKA')], kw, st)
    expect(r.map((g) => [g.cara, g.setoran.id])).toEqual([['lengkapi', 's2'], ['lengkapi', 's1']])
  })
  it('setoran gabungan dipisah bila buktinya hanya untuk satu pajak', () => {
    const kw = [k('1', 'PPN', 1000000, 'Laptop', { id_setoran: 's1' }), k('2', 'PPh 23', 15000, 'Laptop', { id_setoran: 's1' })]
    const [g] = cocokkanDokumen([bukti('a', '1'.repeat(15), '', 15000, '2026-06-04', 'PPh 23 Laptop')], kw, [{ id: 's1', butir: [{ id_pajak: '1' }, { id_pajak: '2' }] }])
    expect(g).toMatchObject({ cara: 'lengkapi', pisah: true })
    expect(g.butir.map((p) => p.id)).toEqual(['2'])
  })
  it('pajak tidak dibayar sebelum dipungut', () => {
    const [g] = cocokkanDokumen([bukti('a', '1'.repeat(15), '', 22500, '2026-08-22')], [k('1', 'PPh 21', 22500, 'Honor', { status: 'terutang', cara: 'potong', tgl_pungut: '2026-11-05' })])
    expect(g.butir).toEqual([])
  })
  it('tercatat dipotong SIPLah padahal ada bukti setor sendiri', () => {
    const [g] = cocokkanDokumen([bukti('a', '1'.repeat(15), '', 36000, '2026-08-20', 'Pemeliharaan Pohon')], [k('1', 'PPh 23', 36000, 'Pemeliharaan Pohon Sekolah', { cara: 'mitra' })])
    expect(g).toMatchObject({ cara: 'mitra', setoran: null })
  })
  it('pajak yang belum tercatat → usul transaksi yang persentasenya pas', () => {
    const b = [{ id: 'x', status: 'lunas', nama_pekerjaan: 'Pembelian AC', tgl_lunas: '2026-09-08', total: 8900000, pajak: [] }, { id: 'y', status: 'lunas', nama_pekerjaan: 'Lain', tgl_lunas: '2026-09-08', total: 5000000 }]
    const [g] = cocokkanDokumen([bukti('a', '1'.repeat(15), '', 881982, '2026-09-21')], [], [], b)
    expect(g.usulTransaksi).toHaveLength(1)
    expect(g.usulTransaksi[0]).toMatchObject({ id: 'x', jenis: 'PPN', dasar: 8018018 })
    expect(tebakPajak(5500000, 110000)).toMatchObject({ jenis: 'PPh 23', tarif: 2 })
    expect(tebakPajak(700000, 105000, '', true)).toMatchObject({ jenis: 'PPh 21', tarif: 15 })
    expect(tebakPajak(700000, 123)).toBe(null)
  })
})
