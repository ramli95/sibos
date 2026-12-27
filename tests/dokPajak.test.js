import { describe, it, expect } from 'vitest'
import { daftarKewajiban, kelompokPajak, setoranLepas, pajakBelumSama, centangDariManual, susunPajak } from '@/utils/pajak'
import { dokPajakTransaksi, siplahTertaut, arsipTertaut, lepasBerkasPajak, dokUntukSetoran, dokSetoranLengkap, berkasSama } from '@/utils/dokPajak'
import { susunBaris } from '@/utils/bku'

const f = (id, nama = `${id}.pdf`, waktu = '2026-08-01T00:00:00.000Z') => ({ id, nama, waktu, tautan: `https://drive.google.com/file/d/${id}/view` })
const belanja = (o = {}) => ({
  id: 'a', status: 'lunas', cara: 'non_siplah', cara_pajak: 'titip', tgl_lunas: '2026-08-10', nama_pekerjaan: 'Jasa servis AC', total: 2_220_000, rekanan: { nama_usaha: 'Toko Contoh', npwp: '1', status_pkp: true },
  item: [{ nama: 'Servis', jenis: 'jasa', jumlah: 2_220_000, kode_kegiatan: '05.08.01', kode_rekening: '5.1' }], pajak: [{ jenis: 'PPh 23', kunci: 'pph23_jasa', nilai: 40_000, cara: 'potong' }], ...o,
})
const setor = (o = {}) => ({ id: 's1', tahun: 2026, tanggal: '2026-08-12', dari: 'titip', ntpn: 'AAAABBBBCCCCDDDD', kode_billing: '012345678901234', butir: [{ id_pajak: 'a_pph23jasa', id_belanja: 'a', jenis: 'PPh 23', nilai: 40_000 }], ...o })

describe('berkas pajak cukup diunggah sekali', () => {
  it('unggahan di Arsip ke Drive tertanda di Dokumen SIPLah', () => {
    const b = belanja({ cara: 'siplah', arsip: { bukti_setor: [f('x1')], faktur_pajak: [f('x2')] }, siplah: { berkas: { invoice: f('inv') } } })
    expect(siplahTertaut(b, 'bukti_pajak').map((x) => x.id)).toEqual(['x1'])
    expect(siplahTertaut(b, 'faktur_pajak').map((x) => x.id)).toEqual(['x2'])
    expect(siplahTertaut(b, 'invoice')).toEqual([])
  })
  it('unggahan di Dokumen SIPLah atau Setoran pajak tampil di Arsip ke Drive', () => {
    const b = belanja({ siplah: { berkas: { faktur_pajak: f('x2') } } })
    const s = [setor({ dokumen: { bukti_bayar: { id_berkas_drive: 'x3', tautan: 't', nama: 'b.pdf' } } })]
    expect(arsipTertaut(b, 'faktur_pajak', s)[0]).toMatchObject({ id: 'x2', sumber: 'siplah' })
    expect(arsipTertaut(b, 'bukti_setor', s)[0]).toMatchObject({ id: 'x3', sumber: 'setoran', id_setoran: 's1' })
    expect(arsipTertaut(b, 'nota_asli', s)).toEqual([])
  })
  it('berkas yang sama di tiga tempat muncul sekali; jenis buatan sendiri "e-Billing" dikenali', () => {
    const b = belanja({ arsip: { bukti_setor: [f('x1')], lain_1: [f('eb')] }, arsip_lain: [{ kunci: 'lain_1', judul: 'e-Billing' }], siplah: { berkas: { bukti_pajak: f('x1') } } })
    const d = dokPajakTransaksi(b, [setor({ dokumen: { bukti_bayar: { id_berkas_drive: 'x1', tautan: 't' } } })])
    expect(d.bukti_bayar).toHaveLength(1)
    expect(d.ebilling.map((x) => x.id)).toEqual(['eb'])
  })
  it('dokumen bernama sama yang diunggah ulang: yang terbaru dipakai', () => {
    const b = belanja({ arsip: { e_billing: [f('baru', 'B.pdf', '2026-12-27T00:00:00.000Z')], lain_1: [f('lama', 'B.pdf', '2026-12-02T00:00:00.000Z')] }, arsip_lain: [{ kunci: 'lain_1', judul: 'e-Billing' }] })
    expect(dokPajakTransaksi(b).ebilling.map((x) => x.id)).toEqual(['baru'])
  })
  it('melepas satu berkas melepasnya dari semua tempat, berkas lain tetap', () => {
    const b = belanja({ arsip: { bukti_setor: [f('x1'), f('x9')], nota_asli: [f('n')] }, siplah: { berkas: { bukti_pajak: f('x1'), invoice: f('inv') } } })
    const h = lepasBerkasPajak(b, f('x1'), [setor({ dokumen: { bukti_bayar: { id_berkas_drive: 'x1', tautan: 't' }, ebilling: f('eb') } })])
    expect(h.arsip.bukti_setor.map((x) => x.id)).toEqual(['x9'])
    expect(h.arsip.nota_asli).toHaveLength(1)
    expect(Object.keys(h.siplah.berkas)).toEqual(['invoice'])
    expect(Object.keys(h.setoran[0].dokumen)).toEqual(['ebilling'])
    expect(h.tempat).toEqual(['Arsip ke Drive', 'Dokumen SIPLah', 'Setoran pajak'])
  })
  it('kesamaan berkas tidak memakai waktu (objek di layar vs teks di salinan)', () => {
    expect(berkasSama({ ...f('x1'), waktu: { toDate: () => new Date(0) } }, f('x1'))).toBe(true)
    expect(berkasSama(f('x1', 'sama.pdf'), f('x2', 'sama.pdf'))).toBe(false)
  })
  it('Catat setoran memakai berkas arsip, kecuali yang sudah dipakai setoran lain', () => {
    const b = belanja({ arsip: { e_billing: [f('e1')], bukti_setor: [f('b1'), f('b2', 'b2.pdf', '2026-09-01T00:00:00.000Z')] } })
    const butir = setor().butir
    expect(dokUntukSetoran(butir, [b]).bukti_bayar.map((x) => x.id)).toEqual(['b1', 'b2'])
    const lain = [setor({ id: 's2', dokumen: { bukti_bayar: { id_berkas_drive: 'b2', tautan: 't' } } })]
    expect(dokUntukSetoran(butir, [b], lain).bukti_bayar.map((x) => x.id)).toEqual(['b1'])
    expect(dokSetoranLengkap(setor(), [b], [setor()]).bukti_bayar.id).toBe('b2')
  })
})

describe('menu Pajak sejalan dengan pajak di belanja', () => {
  it('jenis pajak diubah setelah disetor: tetap terbaca sudah dibayar', () => {
    const s = setor({ butir: [{ id_pajak: 'a_pph21', id_belanja: 'a', jenis: 'PPh 21', nilai: 40_000 }] })
    const [p] = daftarKewajiban([belanja()], [s])
    expect(p).toMatchObject({ status: 'disetor', ntpn: 'AAAABBBBCCCCDDDD', id_butir: 'a_pph21' })
    expect(kelompokPajak(p)).toBe('lunas')
    expect(setoranLepas([p], [s])).toEqual([])
  })
  it('setoran bank yang tertaut lewat transaksi tidak mengurangi bank bila pajaknya dititip', () => {
    const b = belanja(), s = setor({ dari: 'bank', butir: [{ id_pajak: 'a_lama', id_belanja: 'a', jenis: 'PPh 23', nilai: 40_000 }] })
    const baris = susunBaris({ belanja: [b], kewajiban: daftarKewajiban([b], [s]), setoran: [s] })
    expect(baris.filter((r) => r.jenis === 'setor_pajak')).toEqual([])
  })
  it('kelompok: belum dibayar, tanpa bukti, lunas, SIPLah', () => {
    const satu = (b, s) => kelompokPajak(daftarKewajiban([b], s)[0])
    expect(satu(belanja(), [])).toBe('belum')
    expect(satu(belanja(), [setor({ ntpn: '' })])).toBe('tanpa_bukti')
    expect(satu(belanja(), [setor({ ntpn: '', dokumen: { bukti_bayar: { tautan: 't' } } })])).toBe('lunas')
    expect(satu(belanja({ cara: 'siplah', pajak: [{ jenis: 'PPN', kunci: 'ppn_siplah', nilai: 1, cara: 'mitra' }] }), [])).toBe('siplah')
  })
  it('setoran ganda: yang ber-NTPN dipakai, sisanya dilaporkan', () => {
    const s = [setor(), setor({ id: 's0', ntpn: '', butir: [{ id_pajak: 'a_pph23', id_belanja: 'a', jenis: 'PPh 23', nilai: 40_000 }] })]
    const k = daftarKewajiban([belanja()], s)
    expect(k[0].id_setoran).toBe('s1')
    const l = setoranLepas(k, s)
    expect(l).toHaveLength(1)
    expect(l[0].setoran.id).toBe('s0')
    expect(l[0].ganda.id).toBe('a_pph23jasa')
  })
  it('centang di belanja yang belum tersimpan terdeteksi dan bisa disusun ulang', () => {
    const b = belanja({ sumber: 'migrasi', pajak: [], pajak_pilih: { ppn: true, pph23_jasa: false, pph21_bukan_pegawai: false }, item: [{ nama: 'Besi', jenis: 'barang', jumlah: 7_600_000 }] })
    expect(pajakBelumSama([b]).map((x) => x.id)).toEqual(['a'])
    const baru = susunPajak(b)
    expect(baru.map((p) => [p.jenis, p.nilai])).toEqual([['PPN', 753_153]])
    expect(pajakBelumSama([{ ...b, pajak: baru }])).toEqual([])
    expect(pajakBelumSama([belanja({ sumber: 'migrasi' })])).toEqual([]) // migrasi tanpa centang: catatan lama dihormati
  })
  it('pajak manual menjadi centang + nilai, yang tak berpasangan disisihkan', () => {
    const h = centangDariManual(belanja({ pajak: [{ jenis: 'PPh 23', kunci: 'pph23', nilai: 41_000 }, { jenis: 'Lainnya', nilai: 5 }] }))
    expect(h.pajak_pilih.pph23_jasa).toBe(true)
    expect(h.pajak_nilai.pph23_jasa).toBe(41_000)
    expect(h.sisa).toHaveLength(1)
  })
})
