import { describe, expect, it } from 'vitest'
import { rekonBulan, saldoLuar } from '../src/utils/rekonsiliasi'
import { terbuktiDiArkas } from '../src/utils/samakanBnu'

const baris = [{ tanggal: '2026-01-05', jenis: 'terima_dana', bank: 1000, tunai: 0 }, { tanggal: '2026-01-20', jenis: 'belanja', bank: -300, tunai: 0, bnu: 'BNU 1' }]
describe('Saldo & Input (Uji Paralel + Tandai)', () => {
  it('saldo dari dokumen didahulukan, bulan tanpa dokumen memakai isian Tutup Buku', () => {
    expect(saldoLuar({ saldo_arkas: 650, saldo_simakda: 640 }, { arkas: 700, simakda_bank: null })).toEqual({ arkas: 700, simakda: 640, dariDokumen: { arkas: true, simakda: false } })
    expect(saldoLuar(null, null)).toEqual({ arkas: null, simakda: null, dariDokumen: { arkas: false, simakda: false } })
  })
  it('selisih terhadap SIBOS & status input', () => {
    const b = { id: 'a', status: 'lunas', tgl_lunas: '2026-01-20', total: 300, input_arkas: '2026-02-01', input_simakda: '2026-02-01' }
    const x = { baris, belanja: [b], tahun: 2026, bulan: 0, koran: [{ id: '2026-01', saldo_akhir: 700 }] }
    expect(rekonBulan({ ...x, dok: { arkas: 700, simakda_bank: 700 } })).toMatchObject({ belanja: 300, status: 'cocok', selisih: { arkas: 0, simakda: 0, koran: 0 } })
    expect(rekonBulan({ ...x, dok: { arkas: 750 }, koran: [] })).toMatchObject({ status: 'selisih', selisih: { arkas: 50, simakda: null, koran: null } })
  })
  it('terbukti di ARKAS: nomor ada dan jumlahnya sama; nomor yang dipakai bersama dijumlahkan', () => {
    const t = (id, bnu, total, x = {}) => ({ id, status: 'lunas', total, bnu: { k: bnu }, item: [], ...x })
    const n = (bukti, jumlah, uraian) => ({ tanggal: '2026-08-03', bukti: `BNU${bukti}`, uraian, jumlah })
    const dok = { objek: { bulan: ['2026-08'], baris: [n(1, 500, 'A'), n(2, 200, 'B'), n(2, 100, 'C'), n(3, 50, 'D'), n(4, 60, 'E')] } }
    const h = terbuktiDiArkas([t('a', 'BNU 01', 500), t('b', 'BNU 2', 200), t('c', 'BNU 2', 100), t('d', 'BNU 3–4', 110), t('beda', 'BNU 9', 10), t('draf', 'BNU 01', 500, { status: 'diterima' })], dok)
    expect(h.map((x) => x.id)).toEqual(['a', 'b', 'c', 'd']); expect(terbuktiDiArkas([t('a', 'BNU 01', 501)], dok)).toEqual([])
  })
})
