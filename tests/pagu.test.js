import { describe, expect, it } from 'vitest'
import { belanjaBaris, kunciUraian, petaPagu } from '../src/utils/belanja'
import { daftarPengingat, pengingatUsang, rapikanLonceng } from '../src/utils/pengingat'
import { periksaSpj } from '../src/utils/reviuSpj'

const bln = (o) => Array.from({ length: 12 }, (_, i) => o[i + 1] || 0)
const u = (id, harga, bulan, o = {}) => ({ id, kode_kegiatan: '03.03.19', kode_rekening: '5.1.02.01.01.0012', uraian: 'Jasa Sewa Mobil (Mini Bus)', harga, bulan: bln(bulan), jumlah: Object.values(bulan).reduce((a, b) => a + b, 0), ...o })
const RKAS = [u('a', 170000, { 4: 340000 }), u('b', 200000, { 5: 600000, 9: 400000 }), u('c', 150000, { 9: 450000 }), u('d', 50000, { 4: 100000 }, { uraian: 'Spanduk' })]
const beli = (jumlah, bulan, o = {}) => ({ id: `x${bulan}${jumlah}`, status: 'lunas', nama_pekerjaan: 'Sewa mobil', tgl_lunas: `2026-0${bulan}-10`, item: [{ ...RKAS[0], uraian_rkas: 'Jasa sewa mobil (mini bus)', uraian: undefined, jumlah, volume: 1, harga: jumlah }], ...o })
const pakai = (daftar) => { const m = new Map(); daftar.forEach((b) => b.item.forEach((i) => { const k = kunciUraian(i); if (!m.has(k)) m.set(k, { komitmen: 0, bulanKomitmen: Array(12).fill(0) }); const x = m.get(k); x.komitmen += i.jumlah; x.bulanKomitmen[Number(b.tgl_lunas.slice(5, 7)) - 1] += i.jumlah })); return m }
const lampaui = (daftar) => daftarPengingat({ uraian: RKAS, belanja: daftar, pemakaian: pakai(daftar), tahun: 2025 }).find((x) => x.kunci === 'lampaui')

describe('pagu uraian RKAS', () => {
  it('uraian bernama sama dengan harga berbeda: pagunya dijumlahkan', () => {
    const p = petaPagu(RKAS)
    expect(p.size).toBe(2); expect(p.get(kunciUraian(RKAS[1]))).toMatchObject({ jumlah: 1790000, bulan: bln({ 4: 340000, 5: 600000, 9: 850000 }) }); expect(p.get(kunciUraian(RKAS[0])).baris).toHaveLength(3)
  })
  it('peringatan hanya muncul bila jumlah semua barisnya terlampaui', () => {
    expect(lampaui([beli(340000, 4), beli(600000, 5), beli(850000, 9)])).toBeUndefined()
    expect(lampaui([beli(340000, 4), beli(600000, 5), beli(900000, 9)])).toMatchObject({ judul: '1 uraian RKAS terlampaui' })
  })
  it('Reviu SPJ memakai pagu gabungan dan tidak menghitung draf', () => {
    const cek = (d) => periksaSpj({ tahun: 2026, belanja: d, uraian: RKAS }).temuan.some((t) => t.id === 'anggaran:uraian')
    const pas = [beli(340000, 4), beli(600000, 5), beli(850000, 9)]
    expect(cek(pas)).toBe(false); expect(cek([...pas, beli(100000, 8, { status: 'draf' })])).toBe(false); expect(cek([...pas, beli(100000, 8)])).toBe(true)
  })
  it('belanja dibagi ke baris yang rencananya ada di bulan itu', () => {
    const p = petaPagu(RKAS), m = pakai([beli(340000, 4), beli(850000, 9)])
    expect(['a', 'b', 'c'].map((id) => belanjaBaris(RKAS.find((x) => x.id === id), p, m)[8])).toEqual([0, 400000, 450000])
    expect(belanjaBaris(RKAS[0], p, m)[3]).toBe(340000); expect(belanjaBaris(RKAS[3], p, m)).toEqual(Array(12).fill(0))
  })
})

describe('lonceng mengikuti keadaan sekarang', () => {
  const n = (hari, kunci, o = {}) => ({ id: `pengingat_abc_${hari}_${kunci}`, judul: `lama ${hari}`, isi: '', dibaca: false, ...o })
  const daftar = [n('2026-12-29', 'lampaui'), n('2026-12-28', 'lampaui'), n('2026-12-28', 'pajak-lewat'), n('2026-12-27', 'tutup-2026-10'), n('2026-12-20', 'paket-kegiatan'), { id: 'acak', judul: 'Cadangan gagal' }]
  it('satu pengingat terbaru per hal', () => expect(rapikanLonceng(daftar).map((x) => x.id.slice(-30))).toEqual(['pengingat_abc_2026-12-29_lampaui', 'pengingat_abc_2026-12-28_pajak-lewat', 'pengingat_abc_2026-12-27_tutup-2026-10', 'pengingat_abc_2026-12-20_paket-kegiatan', 'acak'].map((x) => x.slice(-30))))
  it('yang sudah dikoreksi hilang, yang masih berlaku isinya diperbarui', () => {
    const kini = [{ kunci: 'pajak-lewat', judul: '2 pajak lewat', isi: 'baru' }]
    expect(rapikanLonceng(daftar, kini).map((x) => x.judul)).toEqual(['2 pajak lewat', 'lama 2026-12-20', 'Cadangan gagal'])
    expect(pengingatUsang(daftar, kini)).toHaveLength(3); expect(pengingatUsang(daftar, null)).toHaveLength(1)
    expect(rapikanLonceng([n('2026-12-29', 'lampaui', { selesai: true })])).toEqual([])
  })
})
