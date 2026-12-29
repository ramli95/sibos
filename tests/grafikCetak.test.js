import { describe, expect, it } from 'vitest'
import { susunGrafik } from '../src/utils/grafikCetak'
import { ringkasTahun, bandingkan } from '../src/utils/antarTahun'
import { daftarKewajiban } from '../src/utils/pajak'
import { susunBaris } from '../src/utils/bku'
import { DOK_CETAK, TAB_CETAK } from '../src/config/pusatCetak'
import { MENU } from '../src/config/menu'

const item = (jumlah, kode_kegiatan, kode_rekening) => ({ nama: 'x', volume: 1, harga: jumlah, jumlah, kode_kegiatan, kode_rekening })
const lunas = (id, tgl_lunas, i, x = {}) => ({ id, status: 'lunas', jenis: 'pengadaan', cara: 'non_siplah', tgl_lunas, nama_pekerjaan: id, total: i.jumlah, item: [i], ...x })
const belanja = [
  lunas('a', '2026-01-10', item(4000000, '05.02.03', '5.2.05.01.01.0001')),
  lunas('b', '2026-03-04', item(2220000, '06.05.08', '5.1.02.01.01.0012'), { cara_pajak: 'potong', pajak: [{ jenis: 'PPN', kunci: 'ppn', tarif: 11, dasar: 2000000, nilai: 220000, cara: 'pungut' }] }),
  lunas('c', '2026-05-04', item(780000, '', '-')), // belum tertaut RKAS
  { ...lunas('d', '2026-02-02', item(9, '06.05.08', '5.1.02.01.01.0012')), status: 'dipesan' },
]
const bulan = (m, n) => Array.from({ length: 12 }, (_, i) => (i === m ? n : 0))
const uraian = [
  { kode_kegiatan: '05.02.03', komponen: '02', kode_rekening: '5.2.05.01.01.0001', jumlah: 4000000, bulan: bulan(0, 4000000) },
  { kode_kegiatan: '06.05.08', komponen: '05', kode_rekening: '5.1.02.01.01.0012', jumlah: 6000000, bulan: bulan(2, 6000000) },
]
const kas = [{ id: 'k', jenis: 'terima_dana', tanggal: '2026-01-05', nilai: 10000000, uraian: 'Tahap 1' }]
const kewajiban = daftarKewajiban(belanja, [])
const c = { belanja, uraian, kewajiban, baris: susunBaris({ belanja, kewajiban, setoran: [], kas }), versi: { pagu: 10000000 }, tahun: 2026, dari: 0, sampai: 11, label: '', bulanKini: 4, ditutup: (m) => m === 0 }
const jumlah = (a) => a.reduce((s, n) => s + (n || 0), 0)

describe('grafik cetak', () => {
  it('setiap dokumen di menu Grafik bisa disusun; panjang nilai sama dengan label', () => {
    expect(TAB_CETAK.at(-1).kunci).toBe('grafik')
    const ringkas = [ringkasTahun({ tahun: 2026, uraian, item: belanja.filter((b) => b.status === 'lunas').flatMap((b) => b.item) })]
    DOK_CETAK.grafik.forEach((d) => {
      const g = susunGrafik(d.kunci, { ...c, antarTahun: ringkas })
      expect(g.kosong, d.kunci).toBe(false)
      g.gambar.forEach((x) => { expect(x.nilai.length).toBe(x.seri.length); x.nilai.forEach((n) => expect(n.length).toBe(x.label.length)) })
      expect(g.excel.baris.length).toBeGreaterThan(0)
    })
    expect(susunGrafik('tahun', c)).toBeNull() // data tahun lain belum dimuat
  })
  it('jumlah realisasi sama di semua grafik, termasuk belanja yang belum tertaut RKAS', () => {
    const total = 7000000
    const b = susunGrafik('bulanan', c), s = susunGrafik('snp', c), k = susunGrafik('komponen', c), j = susunGrafik('jenis', c)
    expect(jumlah(b.gambar[0].nilai[1])).toBe(total)
    ;[s, k].forEach((g) => { expect(jumlah(g.gambar[0].nilai[1])).toBe(total); expect(g.gambar[0].label.at(-1)).toBe('Belum tertaut RKAS') })
    expect(jumlah(j.gambar[0].nilai.map((n) => n[0]))).toBe(total)
    expect(j.baris.at(-1)).toMatchObject({ nama: 'Belum tertaut RKAS', sd: 780000 })
    const t = bandingkan([ringkasTahun({ tahun: 2026, uraian, item: belanja.slice(0, 3).flatMap((x) => x.item) })], 'komponen')
    expect(t.total[2026].p).toBe(total); expect(t.baris.at(-1).nama).toBe('Belum tertaut RKAS')
  })
  it('garis kumulatif berhenti di bulan berjalan; periode membatasi realisasi', () => {
    expect(susunGrafik('bulanan', c).gambar[1].nilai[1].slice(3, 6)).toEqual([6220000, 7000000, null])
    const g = susunGrafik('snp', { ...c, dari: 2, sampai: 2 })
    expect(g.kolom.map((x) => x.judul)).toContain('Realisasi Maret'); expect(jumlah(g.gambar[0].nilai[1])).toBe(6220000)
  })
  it('batas Juknis, arus uang, dan pajak', () => {
    expect(susunGrafik('juknis', c).baris[0]).toMatchObject({ batas: 'Minimal 10%', pr: 40, status: 'Sesuai' })
    const a = susunGrafik('arus', c); expect(a.baris[0]).toMatchObject({ masuk: 10000000, keluar: 4000000, saldo_akhir: 6000000, tutup: 'Ditutup' })
    const p = susunGrafik('pajak', c); expect(p.baris[2]).toMatchObject({ terima: 220000, setor: 0, sisa: 220000 }); expect(p.gambar[1].label).toEqual(['PPN'])
  })
  it('menu Input SIMAKDA dan Dasbor Bulanan sudah tidak ada', () => {
    const m = JSON.stringify(MENU); expect(m).not.toMatch(/input-simakda|\/keuangan/); expect(m).toMatch(/\/cetak\/grafik/)
  })
})
