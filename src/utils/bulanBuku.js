// Transaksi satu bulan untuk Buku Kas → Tutup Buku, disusun seperti tabel BKU ARKAS (Penatausahaan). Modul murni.
import { ringkasanBulan } from './bku'

const DI_LUAR = ['mitra', 'luar'] // dibayar SIPLah / di luar rekening BOSP: bukan kewajiban bendahara
const jml = (a, f) => a.reduce((s, x) => s + (Number(f(x)) || 0), 0)

/**
 * → { baris:[{ id, tanggal, bnu, jenis:'belanja'|'kas', uraian, pihak, kegiatan, rekening, tunai, nilai (− keluar), pajak, belumSetor, id_belanja }],
 *     nontunai, tunai, pajak, belumSetor, masuk, sisa, transaksi }
 */
export function transaksiBulan({ baris = [], kewajiban = [], tahun, bulan }) {
  const ym = `${tahun}-${String(bulan + 1).padStart(2, '0')}`, r = ringkasanBulan(baris, bulan, tahun)
  const per = new Map()
  kewajiban.filter((p) => !DI_LUAR.includes(p.cara)).forEach((p) => per.set(p.id_belanja, [...(per.get(p.id_belanja) || []), p]))
  const isi = [], sudah = new Set()
  baris.filter((x) => String(x.tanggal).startsWith(ym) && !['terima_pajak', 'setor_pajak'].includes(x.jenis)).forEach((x) => {
    const belanja = x.jenis === 'belanja', idb = belanja ? x.ref.id : null
    const p = belanja && !sudah.has(idb) ? per.get(idb) || [] : [] // pajak dihitung per transaksi, ditaruh di baris pertamanya
    if (belanja) sudah.add(idb)
    isi.push({
      id: x.id, tanggal: x.tanggal, bnu: x.bnu, jenis: belanja ? 'belanja' : 'kas', kas: belanja ? '' : x.jenis, uraian: x.uraian, pihak: x.pihak || '', kegiatan: x.kode_kegiatan, rekening: x.kode_rekening,
      tunai: x.bank === 0 && x.tunai !== 0, nilai: x.bank + x.tunai, pajak: jml(p, (y) => y.nilai), belumSetor: jml(p.filter((y) => y.status === 'terutang'), (y) => y.nilai), id_belanja: idb,
    })
  })
  const belanja = isi.filter((x) => x.jenis === 'belanja')
  return {
    baris: isi, nontunai: -jml(belanja.filter((x) => !x.tunai), (x) => x.nilai), tunai: -jml(belanja.filter((x) => x.tunai), (x) => x.nilai), pajak: jml(isi, (x) => x.pajak), belumSetor: jml(isi, (x) => x.belumSetor),
    masuk: jml(isi.filter((x) => x.jenis === 'kas' && x.nilai > 0), (x) => x.nilai), sisa: r.saldo_akhir, transaksi: sudah.size,
  }
}
