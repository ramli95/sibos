// Status pajak per transaksi (seperti daftar BKU ARKAS kolom "Pajak Wajib Lapor"): pajak apa, berapa, sudah dibayar atau belum.
// Modul murni.
import { itemRealisasi, bnuTransaksi, nomorBnu, jumlahKeluar } from './belanja'
import { kelompokPajak } from './pajak'

export const URUT_JENIS_PAJAK = ['PPN', 'PPh 21', 'PPh 22', 'PPh 23', 'PPh 4(2)']
/** belum (belum dibayar) · sudah (sudah dibayar, termasuk yang buktinya belum ada) · siplah (dipotong & dibayar SIPLah) */
export const statusPajak = (p) => ({ belum: 'belum', siplah: 'siplah' })[kelompokPajak(p)] || 'sudah'

const jml = (a) => a.reduce((s, p) => s + p.nilai, 0)
/** { wajib (yang harus dibayar sekolah), belum, sudah, siplah } dari daftar kewajiban */
export function jumlahStatus(kewajiban) {
  const n = { belum: 0, sudah: 0, siplah: 0 }
  kewajiban.forEach((p) => { n[statusPajak(p)] += p.nilai })
  return { ...n, wajib: n.belum + n.sudah }
}
/** Ringkasan per jenis pajak: [{ jenis, wajib, belum, sudah, siplah, jumlahBelum }] */
export function ringkasJenis(kewajiban) {
  const ada = [...new Set(kewajiban.map((p) => p.jenis))], urut = (j) => { const i = URUT_JENIS_PAJAK.indexOf(j); return i < 0 ? 99 : i }
  return ada.sort((a, b) => urut(a) - urut(b)).map((jenis) => { const p = kewajiban.filter((x) => x.jenis === jenis); return { jenis, ...jumlahStatus(p), jumlahBelum: p.filter((x) => statusPajak(x) === 'belum').length } })
}

/**
 * Satu baris per transaksi lunas: yang masih punya pajak belum dibayar di atas, lalu urut tanggal & BNU. saring: { bulan (0–11 | ''), status, jenis, cari, tanpaPajak }
 * → [{ id, tanggal, bnu, uraian, pihak, kegiatan: [kode], rekening: [kode], tunai, jumlah, pajak: [kewajiban + st], belum }]
 */
export function pajakPerTransaksi(belanja, kewajiban, { bulan = '', status = 'semua', jenis = '', cari = '', tanpaPajak = false } = {}) {
  const per = new Map(), q = cari.trim().toLowerCase(), angka = q.replace(/\D/g, '')
  kewajiban.forEach((p) => per.set(p.id_belanja, [...(per.get(p.id_belanja) || []), { ...p, st: statusPajak(p) }]))
  return belanja.filter((b) => b.status === 'lunas' && (bulan === '' || Number(String(b.tgl_lunas).slice(5, 7)) === Number(bulan) + 1)).map((b) => {
    const semua = per.get(b.id) || [], item = itemRealisasi(b), unik = (k) => [...new Set(item.map((i) => i[k]).filter((x) => x && x !== '-'))]
    const pajak = semua.filter((p) => (status === 'semua' || p.st === status) && (!jenis || p.jenis === jenis))
    return { id: b.id, tanggal: b.tgl_lunas, bnu: bnuTransaksi(b), uraian: b.nama_pekerjaan || '', pihak: b.jenis === 'honor' ? `${(b.penerima || []).length} penerima` : b.rekanan?.nama_usaha || '', kegiatan: unik('kode_kegiatan'), rekening: unik('kode_rekening'),
      tunai: b.cara_bayar === 'tunai', jumlah: jumlahKeluar(b), berpajak: semua.length > 0, pajak, belum: jml(pajak.filter((p) => p.st === 'belum')) }
  }).filter((r) => (r.pajak.length || (tanpaPajak && status === 'semua' && !jenis && !r.berpajak))
    && (!q || [r.uraian, r.pihak, r.bnu, ...r.pajak.flatMap((p) => [p.ntpn, p.kode_billing])].some((v) => String(v || '').toLowerCase().includes(q)) || (angka.length > 3 && [r.jumlah, ...r.pajak.map((p) => p.nilai)].some((n) => String(n).includes(angka)))))
    .sort((a, b) => !!b.belum - !!a.belum || String(a.tanggal).localeCompare(String(b.tanggal)) || nomorBnu(a.bnu) - nomorBnu(b.bnu))
}
