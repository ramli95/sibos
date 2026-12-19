// Berkas Multi-Transaksi CMS Bank Sulselbar (format Template_Contoh.xlsx BPD)
import { describe, it, expect } from 'vitest'
import ExcelJS from 'exceljs'
import JSZip from 'jszip'
import { readFileSync } from 'node:fs'
import { barisMulti, bukuMulti, rapikanTelepon, ingatanMulti, keteranganMulti } from '@/utils/multiTransaksi'

const bahan = {
  pegawai: [
    { id: 'g1', nama: 'Syaifullah', nip: '198001012005011001', no_wa: '6281312229091', bank: 'BRI', no_rekening: '0011223344556', rekening_lain: [{ bank: 'Bank Sulselbar', no_rekening: '1302010110819880', atas_nama: 'SYAIFULLAH' }] },
    { id: 'g2', nama: 'Nur Aini', nip: '', no_wa: '0852 1111 2222', bank: 'BPD Sulselbar', no_rekening: '1302-0101-1081-9999', atas_nama_rekening: '' },
  ],
  orangLuar: [{ id: 'o1', nama: 'Dr. Andi Baso, M.Pd.', no_wa: '+62 811 444 555' }],
}
const penerima = [
  { sumber: 'pegawai', id: 'g1', nama: 'Syaifullah, S.Pd.', nip: '198001012005011001', bruto: 300000, pph21: 15000, diterima: 285000 },
  { sumber: 'pegawai', id: 'g2', nama: 'Nur Aini', bruto: 200000, pph21: 0, diterima: 200000 },
  { sumber: 'luar', id: 'o1', nama: 'Dr. Andi Baso, M.Pd.', bruto: 500000, pph21: 25000, diterima: 475000 },
]

describe('multi transaksi', () => {
  it('telepon ke 08…', () => {
    expect(rapikanTelepon('6281312229091')).toBe('081312229091')
    expect(rapikanTelepon('+62 811-444-555')).toBe('0811444555')
    expect(rapikanTelepon('812 33')).toBe('081233')
    expect(rapikanTelepon('')).toBe('')
  })
  it('baris dari pegawai & orang luar', () => {
    const b = barisMulti(penerima, { cara_pajak: 'potong' }, bahan)
    expect(b[0]).toMatchObject({ nip: '198001012005011001', nama: 'SYAIFULLAH', no_tlp: '081312229091', no_rek: '1302010110819880', nominal: 285000 })
    expect(b[0].cek).toEqual([]) // rekening Sulselbar diutamakan
    expect(b[1]).toMatchObject({ nip: '10001', nipOtomatis: true, nama: 'NUR AINI', no_rek: '1302010110819999', no_tlp: '085211112222' })
    expect(b[2]).toMatchObject({ nip: '10002', nama: 'ANDI BASO', no_tlp: '0811444555', no_rek: '' })
    expect(b[2].cek).toContain('Nomor rekening belum ada')
  })
  it('nominal bruto, NIP dikosongkan, isian manual', () => {
    const f = { cara_pajak: 'potong', multi_transaksi: { nominal: 'bruto', nip_kosong: 'kosong', data: { 'nama:dr. andi baso, m.pd.': { no_rek: '1302 0000 1111 2222' } } } }
    const b = barisMulti(penerima, f, bahan)
    expect(b.map((x) => x.nominal)).toEqual([300000, 200000, 500000])
    expect(b[1].nip).toBe('')
    expect(b[2].no_rek).toBe('1302000011112222')
    expect(b[2].cek).not.toContain('Nomor rekening belum ada')
  })
  it('rekening ganda & bank lain diperingatkan', () => {
    const p2 = [{ ...penerima[0] }, { ...penerima[1], id: 'g3', nama: 'Lain' }]
    const bh = { pegawai: [{ id: 'g1', bank: 'BNI', no_rekening: '1234567890' }, { id: 'g3', bank: 'BNI', no_rekening: '1234567890' }] }
    const b = barisMulti(p2, {}, bh)
    expect(b[0].cek).toContain('Nomor rekening sama dengan penerima lain')
    expect(b[0].cek).toContain('Rekening BNI, bukan Bank Sulselbar')
  })
  it('ingat isian dari transaksi sebelumnya', () => {
    const m = ingatanMulti([{ id: 'a', tgl_lunas: '2026-01-01', multi_transaksi: { data: { 'nama:dr. andi baso, m.pd.': { no_rek: '1302999988887777' } } } }], 'b')
    expect(barisMulti(penerima, {}, bahan, m)[2].no_rek).toBe('1302999988887777')
  })
  it('keterangan maks 100 karakter', () => {
    expect(keteranganMulti({ nama_pekerjaan: 'x'.repeat(150) }).length).toBeLessThanOrEqual(100)
  })
  it('berkas xlsx sama dengan template BPD', async () => {
    const templat = readFileSync(new URL('../public/templat/multi-transaksi-bpd.xlsx', import.meta.url))
    const buf = await bukuMulti(barisMulti(penerima, {}, bahan), templat)
    const wb = new ExcelJS.Workbook(); await wb.xlsx.load(buf)
    const ws = wb.getWorksheet('Sheet1')
    expect(ws.getRow(1).values.slice(1)).toEqual(['NIP', 'NAMA_PENERIMA', 'NO_TLP', 'NO_REK', 'NOMINAL'])
    expect(ws.getRow(2).values.slice(1)).toEqual(['198001012005011001', 'SYAIFULLAH', '081312229091', '1302010110819880', 285000])
    expect(typeof ws.getCell('D2').value).toBe('string')
    expect(ws.rowCount).toBe(4)
    expect(ws.getCell('C4').value).toBe('0811444555')
    expect(ws.getCell('D4').value).toBe(null) // rekening kosong → sel tidak ditulis
    // Sama dengan templat BPD: NIP/NO_TLP/NO_REK bergaya quotePrefix (tanda ') + shared string; NOMINAL angka
    const zip = await JSZip.loadAsync(buf)
    const xml = await zip.file('xl/worksheets/sheet1.xml').async('string')
    expect(xml).toContain('<c r="A2" s="1" t="s">')
    expect(xml).toContain('<c r="D2" s="1" t="s">')
    expect(xml).toContain('<c r="E2"><v>285000</v></c>')
    expect(await zip.file('xl/styles.xml').async('string')).toContain('quotePrefix="1"')
    expect(zip.file('xl/comments1.xml')).toBeTruthy()
  })
})
