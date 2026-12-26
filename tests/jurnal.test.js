import { describe, it, expect } from 'vitest'
import { susunJurnal, sidikJurnal, kelompokAnggaran } from '@/utils/jurnal'

describe('jurnal spreadsheet', () => {
  const belanja = [
    { id: 'b1', status: 'lunas', tgl_lunas: '2026-01-21', nama_pekerjaan: 'Listrik', item: [{ kode_kegiatan: '07.07.01', kode_rekening: '5.1.02.02.01.0061', jumlah: 3_000_000 }], bnu: { '07.07.01 5.1.02.02.01.0061': 'BNU1' }, pajak: [], biaya_admin: { ada: true, nilai: 2500 } },
    { id: 'b2', status: 'lunas', tgl_lunas: '2026-01-26', cara: 'siplah', nama_pekerjaan: 'Hardisk', rekanan: { nama_usaha: 'CV A', npwp: '01' },
      item: [{ kode_kegiatan: '05.05.01', kode_rekening: '5.2.02.05.01.0001', jumlah: 2_000_000, jenis: 'barang' }], bnu: { '05.05.01 5.2.02.05.01.0001': 'BNU2' },
      pajak: [{ jenis: 'PPN', nilai: 198_198, tarif: 11, cara: 'mitra', dasar: 1_801_802 }] },
    { id: 'x', status: 'draf', tgl_lunas: '', item: [], pajak: [] },
  ]
  const j = susunJurnal({ tahun: 2026, belanja, kas: [{ id: 't', jenis: 'terima_dana', tanggal: '2026-01-20', nilai: 10_000_000, uraian: 'Tahap 1' }],
    kewajiban: [{ id_belanja: 'b2', cara: 'mitra', status: 'disetor', tgl_setor: '2026-01-26', ntpn: 'N1' }], uraian: [{ kode_rekening: '5.1.02.02', jumlah: 5_000_000 }, { kode_rekening: '5.2.02.05', jumlah: 2_000_000 }], pagu: 7_000_000 })

  it('SIMAKDA: penerimaan, belanja per BNU, saldo berjalan, tanda pajak', () => {
    expect(j.simakda.baris).toHaveLength(3)
    const [t, b1, b2] = j.simakda.baris
    expect(t[6]).toBe(10_000_000)
    expect(b1[0]).toBe(1); expect(b1[3]).toBe('Operasional'); expect(b1[8]).toBe(7_000_000); expect(b1[13]).toBe(2500)
    expect(b2[3]).toBe('Alat Mesin'); expect(b2[9]).toBe(true); expect(b2[17]).toBe('Belanja SIPLAH'); expect(b2[18]).toBe(true)
    expect(b2[19]).toMatch(/PPN 11% \(dipungut SIPLah\)/)
    expect(j.simakda.ringkas[0][8]).toBe(2_000_000) // pagu - belanja
    expect(j.simakda.ringkas[2][4]).toMatch(/terbelanjakan Rp2\.000\.000/)
  })
  it('TAX: satu baris per transaksi berpajak', () => {
    expect(j.tax.baris).toHaveLength(1)
    expect(j.tax.kolom.map((k) => k.judul)[15]).toBe('Perlu Dilengkapi')
    const r = j.tax.baris[0]
    expect(r[2]).toBe('BNU2'); expect(r[4]).toBe('Barang'); expect(r[5]).toBe('Lewat SIPLah'); expect(r[7]).toBe(198_198); expect(r[14]).toBe('Belanja SIPLAH')
  })
  it('Ototax: rumus rekap atas lembar TAX; Ketentuan dari aturan', () => {
    const o = j.ototax.blok.find((b) => b.a1 === 'B5').nilai[0]
    expect(o[0]).toBe("=COUNTIF('📈 TAX'!$O$3:$O;$A5)")
    expect(o[6]).toMatch(/SUMIFS\('📈 TAX'!\$N\$3:\$N,.*"Belum"/)
    const bulan = j.ototax.blok.find((b) => b.a1 === 'B12').nilai
    expect(bulan).toHaveLength(12)
    // jurnal berlokal Indonesia: rumus berpemisah koma menjadi #ERROR!
    j.ototax.blok.filter((b) => b.rumus).flatMap((b) => b.nilai.flat()).forEach((f) => expect(f).not.toContain(','))
    expect(bulan[0][1]).toMatch(/DATE\(2026;1;1\).*DATE\(2026;2;1\)/)
    const k = susunJurnal({ tahun: 2026, belanja: [], aturan: { tarif: [{ kunci: 'ppn', jenis: 'PPN', judul: 'PPN', tarif: 11, cara: 'pungut', aktif: true }], batas: { ppn_instansi: 2_000_000 } } }).ketentuan
    expect(k.baris[0][3]).toBeCloseTo(0.11)
  })
  it('sidik berubah bila isi berubah', () => {
    const lain = susunJurnal({ tahun: 2026, belanja: belanja.slice(0, 1), kas: [], kewajiban: [], uraian: [], pagu: 0 })
    expect(sidikJurnal(j)).not.toBe(sidikJurnal(lain))
    expect(kelompokAnggaran('5.2.05.01')).toBe('Aset Tetap')
  })
})

describe('jurnal — rekanan & SIPLah', () => {
  it('menyusun database penyedia, transaksi, dan rincian SIPLah', async () => {
    const { susunJurnal } = await import('@/utils/jurnal')
    const r1 = { nama_usaha: 'Toko A', npwp: '01.234', pemilik: 'Ali', alamat: 'Jl. X' }
    const j = susunJurnal({ tahun: 2026, belanja: [
      { id: 'a1', id_rekanan: 'R1', rekanan: r1, jenis: 'pengadaan', cara: 'non_siplah', status: 'lunas', tgl_pesanan: '2026-02-01', tgl_lunas: '2026-02-03', nama_pekerjaan: 'ATK', total: 1_000_000, item: [{ nama: 'Kertas', volume: 5, satuan: 'rim', jumlah: 1_000_000 }] },
      { id: 'a2', id_rekanan: 'R1', rekanan: r1, jenis: 'pengadaan', cara: 'siplah', mitra_siplah: 'Blibli', status: 'diterima', tgl_pesanan: '2026-03-01', tgl_terima: '2026-03-05', nama_pekerjaan: 'Laptop', total: 8_000_000,
        siplah: { nomor_order: 'SO-1', nomor_bast: 'B-1', total_dokumen: 8_100_000, ppn: 792_000 }, item: [{ nama: 'Laptop', volume: 1, satuan: 'unit', jumlah: 8_000_000 }] },
      { id: 'h1', jenis: 'honor', status: 'lunas', tgl_lunas: '2026-02-03', total: 500_000, item: [] },
    ] })
    expect(j.rekanan.baris).toHaveLength(1)
    expect(j.rekanan.baris[0][11]).toBe(2)
    expect(j.rekanan.baris[0][12]).toBe(9_100_000)
    expect(j.transaksiRekanan.baris).toHaveLength(2)
    const s = j.siplah.baris[0]
    expect([s[4], s[6], s[11], s[16], s[18], s[19]]).toEqual(['SO-1', 'B-1', 4, 792_000, 8_100_000, 'Diterima (belum lunas)'])
  })
})

describe('jurnal — lembar tambahan', () => {
  it('realisasi RKAS, rencana & realisasi, reviu, rekonsiliasi, monev', async () => {
    const { susunJurnal, daftarLembar, sidikJurnal } = await import('@/utils/jurnal')
    const uraian = [{ kode_kegiatan: '03.01.01', kode_rekening: '5.1.02.01.01.0024', uraian: 'Kertas', jumlah: 1_200_000, bulan: [600_000, 0, 0, 0, 0, 0, 600_000, 0, 0, 0, 0, 0] }]
    const belanja = [{ id: 'b1', status: 'lunas', jenis: 'pengadaan', tgl_lunas: '2026-02-10', total: 500_000, item: [{ kode_kegiatan: '03.01.01', kode_rekening: '5.1.02.01.01.0024', uraian: 'Kertas', jumlah: 500_000 }] }]
    const j = susunJurnal({ tahun: 2026, belanja, uraian, tambahan: {
      reviu: { hasil: { temuan: [{ id: 'x1', prioritas: 'tinggi', kelompok: 'pajak', judul: 'PPh belum setor', kondisi: 'k', rekomendasi: ['a', 'b'], tautan: [{ id: 'b1', label: 'ATK' }] }] }, status: { x1: { status: 'selesai', catatan: 'sudah' } } },
      monev: { t1: { tanggal: '2026-06-30', jawab: { sk_ks: { jawab: 'tidak', ket: 'belum' }, a1: { jawab: 'ya' } } } },
    } })
    const r = j.realisasi.baris[0]
    expect([r[4], r[5], r[6], r[9]]).toEqual([1_200_000, 500_000, 700_000, 500_000])
    const snp03 = j.rencana.baris.find((x) => x[0] === 'SNP' && x[1] === '03')
    expect([snp03[3], snp03[4], snp03[6], snp03[9], snp03[10]]).toEqual([600_000, 500_000, 600_000, 1_200_000, 500_000])
    expect(j.reviu.baris[0][9]).toBe('Sudah diperbaiki')
    expect(j.reviu.baris[0][7]).toBe('1. a\n2. b')
    expect(j.monev.baris.find((x) => x[1] === 'sk_ks').slice(3, 5)).toEqual(['Tidak Ada', 'belum'])
    expect(j.rekon.baris).toEqual([])
    expect(daftarLembar(j).map((L) => L.judul)).toHaveLength(14)
    expect(sidikJurnal(j)).toMatch(/^\d+-/)
  })
})
