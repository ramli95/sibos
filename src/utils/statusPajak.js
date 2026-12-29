// Status pajak per transaksi (seperti daftar BKU ARKAS kolom "Pajak Wajib Lapor"): pajak apa, berapa, sudah dibayar atau belum.
// Modul murni.
import { itemRealisasi, bnuTransaksi, nomorBnu, jumlahKeluar } from './belanja'
import { kelompokPajak } from './pajak'

export const URUT_JENIS_PAJAK = ['PPN', 'PPh 21', 'PPh 22', 'PPh 23', 'PPh 4(2)']
export const STATUS_PAJAK = {
  belum: { label: 'Belum dibayar', ikon: 'CircleAlert', teks: 'text-rose-600 dark:text-rose-400' },
  sudah: { label: 'Sudah dibayar', ikon: 'CircleCheck', teks: 'text-emerald-600 dark:text-emerald-400' },
  siplah: { label: 'Dibayar SIPLah', ikon: 'ShoppingBag', teks: 'text-sky-700 dark:text-sky-300' },
}
/** belum (belum dibayar) · sudah (sudah dibayar, termasuk yang buktinya belum ada) · siplah (dipotong & dibayar SIPLah) */
export const statusPajak = (p) => ({ belum: 'belum', siplah: 'siplah' })[kelompokPajak(p)] || 'sudah'

const jml = (a) => a.reduce((s, p) => s + p.nilai, 0)
const cocokStatus = (p, status) => status === 'semua' || statusPajak(p) === status || (status === 'tanpa_bukti' && kelompokPajak(p) === 'tanpa_bukti')
const diBulan = (tgl, bulan) => bulan === '' || Number(String(tgl || '').slice(5, 7)) === Number(bulan) + 1
/** Kewajiban di satu bulan (0–11 | ''), menurut tanggal transaksi atau tanggal pajaknya dibayar */
export const pajakBulan = (kewajiban, bulan = '', menurut = 'transaksi') => (bulan === '' ? kewajiban : kewajiban.filter((p) => diBulan(menurut === 'bayar' ? p.tgl_setor : p.tgl_pungut, bulan)))
/** { wajib (yang harus dibayar sekolah), belum, sudah (termasuk tanpa_bukti), tanpa_bukti, siplah, n: { … banyaknya } } dari daftar kewajiban */
export function jumlahStatus(kewajiban) {
  const u = { belum: 0, sudah: 0, tanpa_bukti: 0, siplah: 0 }, n = { ...u }
  kewajiban.forEach((p) => Object.keys(u).forEach((k) => { if (cocokStatus(p, k)) { u[k] += p.nilai; n[k]++ } }))
  return { ...u, wajib: u.belum + u.sudah, n }
}
/** Ringkasan per jenis pajak: [{ jenis, wajib, belum, sudah, siplah, jumlahBelum }] */
export function ringkasJenis(kewajiban) {
  const ada = [...new Set(kewajiban.map((p) => p.jenis))], urut = (j) => { const i = URUT_JENIS_PAJAK.indexOf(j); return i < 0 ? 99 : i }
  return ada.sort((a, b) => urut(a) - urut(b)).map((jenis) => { const p = kewajiban.filter((x) => x.jenis === jenis); return { jenis, ...jumlahStatus(p), jumlahBelum: p.filter((x) => statusPajak(x) === 'belum').length } })
}

/**
 * Satu baris per transaksi lunas: yang masih punya pajak belum dibayar di atas, lalu urut tanggal & BNU (status sudah dibayar: yang terakhir dibayar di atas).
 * saring: { bulan (0–11 | ''), menurut ('transaksi' | 'bayar'), status (belum | sudah | tanpa_bukti | siplah | semua), jenis, cari, tanpaPajak, id (satu transaksi) }
 * → [{ id, tanggal, bnu, uraian, pihak, kegiatan: [kode], rekening: [kode], tunai, jumlah, pajak: [kewajiban + st], belum }]
 */
export function pajakPerTransaksi(belanja, kewajiban, { bulan = '', menurut = 'transaksi', status = 'semua', jenis = '', cari = '', tanpaPajak = false, id = '' } = {}) {
  const per = new Map(), q = cari.trim().toLowerCase(), angka = q.replace(/\D/g, '')
  const bayar = menurut === 'bayar' && bulan !== '', dibayar = ['sudah', 'tanpa_bukti'].includes(status)
  const bayarAkhir = (r) => r.pajak.map((p) => p.tgl_setor || '').sort().at(-1) || ''
  kewajiban.forEach((p) => per.set(p.id_belanja, [...(per.get(p.id_belanja) || []), { ...p, st: statusPajak(p) }]))
  return belanja.filter((b) => b.status === 'lunas' && (!id || b.id === id) && (bayar || diBulan(b.tgl_lunas, bulan))).map((b) => {
    const semua = per.get(b.id) || [], item = itemRealisasi(b), unik = (k) => [...new Set(item.map((i) => i[k]).filter((x) => x && x !== '-'))]
    const pajak = semua.filter((p) => cocokStatus(p, status) && (!jenis || p.jenis === jenis) && (!bayar || diBulan(p.tgl_setor, bulan)))
    return { id: b.id, tanggal: b.tgl_lunas, bnu: bnuTransaksi(b), uraian: b.nama_pekerjaan || '', pihak: b.jenis === 'honor' ? `${(b.penerima || []).length} penerima` : b.rekanan?.nama_usaha || '', kegiatan: unik('kode_kegiatan'), rekening: unik('kode_rekening'),
      tunai: b.cara_bayar === 'tunai', jumlah: jumlahKeluar(b), berpajak: semua.length > 0, pajak, belum: jml(pajak.filter((p) => p.st === 'belum')) }
  }).filter((r) => (r.pajak.length || (tanpaPajak && status === 'semua' && !jenis && !bayar && !r.berpajak))
    && (!q || [r.uraian, r.pihak, r.bnu, ...r.pajak.flatMap((p) => [p.ntpn, p.kode_billing])].some((v) => String(v || '').toLowerCase().includes(q)) || (angka.length > 3 && [r.jumlah, ...r.pajak.map((p) => p.nilai)].some((n) => String(n).includes(angka)))))
    .sort((a, b) => (dibayar ? bayarAkhir(b).localeCompare(bayarAkhir(a)) : !!b.belum - !!a.belum) || String(a.tanggal).localeCompare(String(b.tanggal)) || nomorBnu(a.bnu) - nomorBnu(b.bnu))
}
