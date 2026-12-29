import { describe, expect, it } from 'vitest'
import { adaPpnCetak, hitungPajak, kandidatPajak, pajakTerpilih } from '../src/utils/pajak'

const pkp = { nama_usaha: 'Warung Contoh', status_pkp: true, bentuk_usaha: 'badan', npwp: '0123456789012345', jenis_usaha: 'umum' }
const item = (nama, jenis, jumlah) => ({ nama, jenis, volume: 1, harga_satuan: jumlah, jumlah })
const b = (items, x = {}) => ({ jenis: 'pengadaan', cara: 'non_siplah', status: 'lunas', rekanan: pkp, item: items, ...x })
const pph = (t) => pajakTerpilih(t).find((p) => p.jenis === 'PPh 23')

describe('dasar PPh mengikuti centang PPN, bukan status PKP rekanan', () => {
  it('konsumsi dari rekanan PKP: tidak kena PPN, PPh 23 dari harga penuh', () => {
    const t = b([item('Nasi dos', 'konsumsi', 3375000)])
    expect(pajakTerpilih(t).map((p) => [p.jenis, p.dasar, p.nilai])).toEqual([['PPh 23', 3375000, 67500]])
    expect(adaPpnCetak(t)).toBe(false)
  })
  it('jasa di atas Rp2 juta: PPN tercentang → DPP; centang PPN dihapus → harga penuh', () => {
    const t = b([item('Jasa servis', 'jasa', 5550000)])
    expect(pajakTerpilih(t).map((p) => [p.jenis, p.nilai])).toEqual([['PPN', 550000], ['PPh 23', 100000]])
    expect(pph(t).ket).toContain('atas DPP')
    const tanpa = { ...t, pajak_pilih: { ppn: false } }
    expect(pajakTerpilih(tanpa).map((p) => [p.jenis, p.dasar, p.nilai])).toEqual([['PPh 23', 5550000, 111000]])
    expect(kandidatPajak(tanpa).find((p) => p.kunci === 'ppn')).toMatchObject({ usulan: true, aktif: false, nilai: 550000 })
    expect(adaPpnCetak(tanpa)).toBe(false); expect(adaPpnCetak(t)).toBe(false); expect(adaPpnCetak({ ...t, pajak: pajakTerpilih(t) })).toBe(true)
  })
  it('jasa kecil dari PKP yang PPN-nya tidak dicentang: harga penuh', () => {
    expect(pph(b([item('Jasa cetak', 'jasa', 1110000)]))).toMatchObject({ dasar: 1110000, nilai: 22200 })
    expect(hitungPajak(b([item('Jasa cetak', 'jasa', 1110000)], { termasuk_ppn: true }))[0].nilai).toBe(20000) // Kalkulator: harga sudah termasuk PPN
  })
  it('belanja campuran: hanya bagian yang kena PPN yang memakai DPP', () => {
    expect(pph(b([item('Jasa servis', 'jasa', 5550000), item('Nasi dos', 'konsumsi', 1000000)]))).toMatchObject({ dasar: 6000000, nilai: 120000 })
  })
  it('PPN dicentang manual untuk rekanan non-PKP → PPh atas DPP', () => {
    const t = b([item('Jasa servis', 'jasa', 1110000)], { rekanan: { ...pkp, status_pkp: false }, pajak_pilih: { ppn: true } })
    expect(pph(t)).toMatchObject({ dasar: 1000000, nilai: 20000 })
  })
  it('SIPLah dengan PPN 0 di invoice: PPh 23 dari harga penuh', () => {
    const t = b([item('Nasi dos', 'konsumsi', 3120000)], { cara: 'siplah', siplah: { ppn: 0, pph22: 15600 } })
    expect(pajakTerpilih(t).map((p) => [p.jenis, p.nilai])).toEqual([['PPh 22', 15600], ['PPh 23', 62400]])
    expect(pph({ ...t, siplah: { ppn: 309189, pph22: 14054 } })).toMatchObject({ dasar: 2810811, nilai: 56216 })
  })
})
