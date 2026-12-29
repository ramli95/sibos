import { describe, expect, it } from 'vitest'
import { daftarKewajiban } from '../src/utils/pajak'
import { pajakPerTransaksi, pajakBulan, jumlahStatus, ringkasJenis } from '../src/utils/statusPajak'

const lunas = (id, tgl, total, pajak = [], x = {}) => ({ id, status: 'lunas', jenis: 'pengadaan', cara: 'non_siplah', tgl_lunas: tgl, nama_pekerjaan: `Belanja ${id}`, total, item: [{ kode_kegiatan: '05.08.01', kode_rekening: '5.1.02.01.01.0012', jumlah: total }], bnu: { k: `BNU ${x.no || 1}` }, pajak, ...x })
const ppn = (nilai) => ({ jenis: 'PPN', kunci: 'ppn', nilai, dasar: nilai * 9, tarif: 11, cara: 'pungut' })
const pph = (nilai) => ({ jenis: 'PPh 23', kunci: 'pph23', nilai, dasar: nilai * 50, tarif: 2, cara: 'potong' })
const belanja = [
  lunas('a', '2026-12-03', 200000, [], { no: 372 }),
  lunas('b', '2026-12-11', 150000, [pph(6000)], { no: 386 }),
  lunas('c', '2026-12-07', 3120000, [{ jenis: 'PPh 22', kunci: 'pph22', nilai: 15600, cara: 'mitra' }, pph(56216)], { no: 377, cara: 'siplah' }),
  lunas('d', '2026-12-20', 7575000, [ppn(750675)], { no: 353 }),
  lunas('e', '2026-11-20', 1110000, [ppn(110000)], { no: 300 }),
]
const kw = daftarKewajiban(belanja, [])
const setoran = [{ id: 's', tanggal: '2026-12-29', ntpn: '63F1C3ISQHCVNRMG', butir: [{ id_pajak: kw.find((p) => p.id_belanja === 'b').id, id_belanja: 'b', jenis: 'PPh 23', nilai: 6000 }] }]
const kewajiban = daftarKewajiban(belanja, setoran)

describe('status pajak per transaksi', () => {
  it('belum dibayar di atas, lalu urut tanggal; SIPLah tidak dihitung sebagai yang harus dibayar sekolah', () => {
    const r = pajakPerTransaksi(belanja, kewajiban, { bulan: 11 })
    expect(r.map((x) => [x.id, x.belum])).toEqual([['c', 56216], ['d', 750675], ['b', 0]])
    expect(r[0].pajak.map((p) => [p.jenis, p.st])).toEqual([['PPh 22', 'siplah'], ['PPh 23', 'belum']])
    expect(r[2].pajak[0]).toMatchObject({ st: 'sudah', tgl_setor: '2026-12-29', ntpn: '63F1C3ISQHCVNRMG' })
    expect(jumlahStatus(kewajiban)).toEqual({ belum: 916891, sudah: 6000, tanpa_bukti: 0, siplah: 15600, wajib: 922891, n: { belum: 3, sudah: 1, tanpa_bukti: 0, siplah: 1 } })
  })
  it('saringan status, jenis, pencarian, dan belanja tanpa pajak seperti daftar BKU ARKAS', () => {
    const id = (x) => pajakPerTransaksi(belanja, kewajiban, x).map((r) => r.id)
    expect(id({ status: 'sudah' })).toEqual(['b']); expect(id({ status: 'belum', jenis: 'PPN' })).toEqual(['e', 'd'])
    expect(id({ cari: '750.675' })).toEqual(['d']); expect(id({ cari: '63f1c3' })).toEqual(['b'])
    expect(id({ bulan: 11, tanpaPajak: true })).toEqual(['c', 'd', 'a', 'b'])
    expect(pajakPerTransaksi(belanja, kewajiban, { status: 'siplah' })[0].belum).toBe(0)
  })
  it('riwayat setoran: belum ada bukti, bulan pembayaran, satu transaksi, dan yang terakhir dibayar di atas', () => {
    const idPajak = (b) => kw.find((p) => p.id_belanja === b).id
    const k = daftarKewajiban(belanja, [...setoran, { id: 't', tanggal: '2027-01-05', butir: [{ id_pajak: idPajak('d'), id_belanja: 'd', jenis: 'PPN', nilai: 750675 }] }])
    const id = (x) => pajakPerTransaksi(belanja, k, x).map((r) => r.id)
    expect(id({ status: 'sudah' })).toEqual(['d', 'b']); expect(id({ status: 'tanpa_bukti' })).toEqual(['d'])
    expect(id({ bulan: 0 })).toEqual([]); expect(id({ bulan: 0, menurut: 'bayar' })).toEqual(['d']); expect(id({ bulan: 11, menurut: 'bayar', tanpaPajak: true })).toEqual(['c', 'b'])
    expect(id({ id: 'e' })).toEqual(['e'])
    expect(pajakBulan(k, 0, 'bayar').map((p) => p.id_belanja)).toEqual(['d'])
    expect(jumlahStatus(k)).toMatchObject({ sudah: 756675, tanpa_bukti: 750675, n: { tanpa_bukti: 1 } })
  })
  it('ringkasan per jenis pajak', () => {
    expect(ringkasJenis(kewajiban).map((j) => [j.jenis, j.belum, j.wajib, j.jumlahBelum])).toEqual([['PPN', 860675, 860675, 2], ['PPh 22', 0, 0, 0], ['PPh 23', 56216, 62216, 1]])
  })
})
