import { afterEach, describe, expect, it } from 'vitest'
import { bedaBulat, centangDariManual, daftarKewajiban, hitungPajak, kandidatPajak, pajakBelumSama, pajakTerpilih, pasangAturan, ppnCetak, ppnDalam, salinAturan, versiPpn } from '../src/utils/pajak'
import { cocokkanDokumen } from '../src/utils/bacaPajak'
import { rekonPajak } from '../src/utils/rekon/pajak'
import { hitungPpn } from '../src/utils/kalkulatorPajak'
import { ATURAN_PAJAK_AWAL } from '../src/config/pajak'

const belanja = (nilai, lain = {}) => ({ id: 'b1', jenis: 'barang', cara: 'non_siplah', status: 'lunas', tgl_lunas: '2026-10-27', tgl_kwitansi: '2026-10-27', nama_pekerjaan: 'Penggantian atap', total: nilai,
  rekanan: { nama_usaha: 'CV Maju', status_pkp: true, npwp: '0123456789012345', bentuk_usaha: 'badan' }, item: [{ nama: 'Spandek', jenis: 'barang', volume: 1, harga_satuan: nilai, jumlah: nilai, kode_rekening: '5.1.02.01.01.0012' }], ...lain })
const ppn = (b) => pajakTerpilih(b).find((p) => p.jenis === 'PPN')
afterEach(() => pasangAturan(null))

describe('pembulatan PPN', () => {
  it('dua versi: ARKAS membuang koma, faktur pajak 0,50 ke atas naik', () => {
    expect(ppnDalam(7568000)).toMatchObject({ arkas: 749981, faktur: 749982 })
    expect(ppnDalam(14500000)).toMatchObject({ arkas: 1436936, faktur: 1436937 })
    expect(ppnDalam(7600000)).toMatchObject({ arkas: 753153, faktur: 753153 })
    expect(ppnDalam(11100000)).toMatchObject({ arkas: 1100000, faktur: 1100000 }) // tepat, tidak turun Rp1
  })
  it('belanja baru sama dengan ARKAS & SIMAKDA; bisa diatur mengikuti faktur', () => {
    expect(ppn(belanja(7568000)).nilai).toBe(749981)
    const a = salinAturan(ATURAN_PAJAK_AWAL); a.batas.bulat_ppn = 'faktur'; pasangAturan(a)
    expect(ppn(belanja(7568000)).nilai).toBe(749982)
    expect(hitungPajak(belanja(7568000)).find((p) => p.jenis === 'PPN').nilai).toBe(749982)
  })
  it('PPN yang sudah tersimpan tidak bergeser Rp1 dan tidak dianggap belum selaras', () => {
    const lama = { jenis: 'PPN', kunci: 'ppn', dasar: 13063063, tarif: 11, nilai: 1436937, cara: 'pungut' }
    const b = belanja(14500000, { pajak: [lama], pajak_pilih: { ppn: true } })
    expect(ppn(b).nilai).toBe(1436937)
    expect(pajakBelumSama([b])).toEqual([])
    expect(centangDariManual({ ...b, pajak_manual: true }).pajak_nilai).toEqual({})
    expect(ppn({ ...b, item: [{ ...b.item[0], harga_satuan: 7568000, jumlah: 7568000 }], total: 7568000 }).nilai).toBe(749981) // nilai belanja berubah → dihitung ulang
  })
  it('memakai versi lain (Rp1) bukan nilai manual; nilai yang benar-benar lain tetap manual', () => {
    const k = kandidatPajak(belanja(7568000, { pajak_nilai: { ppn: 749982 } })).find((p) => p.kunci === 'ppn')
    expect(k.nilai).toBe(749982); expect(k.diubah).toBeFalsy()
    expect(kandidatPajak(belanja(7568000, { pajak_nilai: { ppn: 700000 } })).find((p) => p.kunci === 'ppn')).toMatchObject({ nilai: 700000, nilai_usulan: 749981, diubah: true })
  })
  it('PPN SIPLah dan PPh tidak ikut dibandingkan', () => {
    expect(versiPpn({ jenis: 'PPN', cara: 'mitra', dasar: 6818018, nilai: 749982 })).toBeNull()
    expect(bedaBulat({ jenis: 'PPh 23', dasar: 100, nilai: 100 }, 101)).toBe(false)
  })
  it('bukti bayar yang beda Rp1 tetap cocok; rekonsiliasi tidak menandainya salah', () => {
    const lama = { jenis: 'PPN', kunci: 'ppn', dasar: 6818018, tarif: 11, nilai: 749982, cara: 'pungut' }
    const kw = daftarKewajiban([belanja(7568000, { pajak: [lama] })], [])
    expect(kw[0].nilai_arkas).toBe(749981)
    const [g] = cocokkanDokumen([{ id: 'd1', h: { jenis: 'bukti_bayar', nominal: 749981, ntpn: 'ABCDEF1234567890', kode_billing: '012345678901234', tanggal: '2026-11-03', jenis_pajak: 'PPN', uraian: '' } }], kw)
    expect(g.cara).toBe('nilai'); expect(g.butir[0].id).toBe(kw[0].id)
    const arkas = { baris: [{ tanggal: '2026-10-27', jenis: 'pajak_terima', bukti: '', uraian: 'Terima PPN Atap', keluar: 0, terima: 749981 }], bulan: ['2026-10'] }
    const h = rekonPajak({ arkas }, { kewajiban: kw, bulan: ['2026-10'] })
    expect(h.temuan.filter((t) => t.banding === 'arkas-sibos')).toEqual([])
  })
  it('dokumen cetak dan kalkulator memakai angka yang sama', () => {
    expect(ppnCetak(belanja(7568000), 7568000)).toBe(749981)
    expect(ppnCetak(belanja(7568000, { pajak: [{ jenis: 'PPN', nilai: 749982 }] }), 7568000)).toBe(749982)
    expect(ppnCetak({ cara: 'siplah' }, 7568000)).toBe(749982)
    expect(hitungPpn({ nilai: 7568000, mode: 'bawah' }).ppn).toBe(749981)
    expect(hitungPpn({ nilai: 7568000 }).ppn).toBe(749982)
  })
})
