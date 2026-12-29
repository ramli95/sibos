// Memecah satu transaksi menjadi satu transaksi per orang (gaji) atau per langganan (koran, majalah), seperti BKU ARKAS
// yang memberi satu BNU untuk tiap orang/langganan. Modul murni.
// Transaksi asal menjadi bagian pertama (id, foto, dan arsipnya tetap); keadaan semulanya disimpan di b.pecahan.sebelum
// sehingga bagian-bagiannya bisa digabungkan kembali.
import { kunciUraian } from './belanja'

const salin = (o) => JSON.parse(JSON.stringify(o ?? null))
const LANGGANAN = /langganan|surat kabar|majalah|koran/i

export const bagianPecah = (b) => (b?.jenis === 'honor' ? b.penerima : b?.item) || []

/** '' bila bisa dipecah; selain itu alasannya. Hanya gaji/honor yang uraian RKAS-nya per orang dan langganan:
 *  pengadaan lain tidak dipecah karena bisa mengubah batas pajak dan cara pengadaannya. */
export function alasanTakPecah(b, setoran = []) {
  const n = bagianPecah(b)
  if (!b || n.length < 2) return 'hanya satu bagian'
  if (b.cara === 'siplah') return 'transaksi SIPLah mengikuti invoice'
  if (b.jenis !== 'honor' && !LANGGANAN.test(b.nama_pekerjaan || '')) return 'hanya untuk gaji per orang dan langganan'
  const uraian = n.map((x) => (b.jenis === 'honor' ? x.uraian || b.uraian_honor : x)).map((u) => (u?.uraian_rkas ? kunciUraian(u) : ''))
  if (uraian.some((u) => !u) || new Set(uraian).size !== n.length) return 'uraian RKAS tiap bagian belum berbeda'
  if ((b.pajak || []).some((p) => p.nilai) || setoran.some((s) => (s.butir || []).some((x) => x.id_belanja === b.id))) return 'ada pajaknya'
  if (b.pembayaran?.bertahap || b.diskon?.ada || b.ongkir?.ada) return 'ada panjar, diskon, atau ongkir'
  if (Object.values(b.nomor || {}).some(Boolean)) return 'sudah bernomor surat/kwitansi'
  return ''
}

const huruf = (s) => String(s || '').replace(/\p{Lu}{2,}/gu, (k) => k[0] + k.slice(1).toLowerCase())
/** "Surat Kabar BERITA KOTA" + "… Bulan Mei 2026" → "Bayar Langganan Surat Kabar/Koran Berita Kota Bulan Mei 2026" */
export function namaLangganan(b, item) {
  const bulan = /\bbulan\b.*$/i.exec(b.nama_pekerjaan || '')?.[0] || ''
  return ['Bayar Langganan', huruf(item.nama).replace(/^Surat Kabar(?!\/)/i, 'Surat Kabar/Koran'), bulan].filter(Boolean).join(' ')
}

const BUANG = ['taut_rkas', 'bnu_arkas', 'tgl_bank', 'alih', 'pecahan', 'multi_transaksi']
const HANYA_ASAL = ['id', 'nomor', 'nomor_manual', 'nomor_urut', 'folder_drive', 'baris_sumber', 'biaya_admin']

/** b → daftar transaksi (yang pertama = transaksi asal). rapikan: rapikanBelanja (item, total, pajak, kelengkapan dihitung ulang) */
export function pecahTransaksi(b, rapikan, waktu = new Date().toISOString()) {
  const honor = b.jenis === 'honor', n = bagianPecah(b)
  const id = n.map((_, i) => (i ? `${b.id}-${i + 1}` : b.id))
  return n.map((x, i) => {
    const d = salin(b)
    BUANG.forEach((k) => delete d[k])
    if (i) { HANYA_ASAL.forEach((k) => delete d[k]); d.jumlah_foto = 0 }
    if (honor) {
      const u = salin(x.uraian || b.uraian_honor)
      u.satuan ||= (b.item || []).find((t) => kunciUraian(t) === kunciUraian(u))?.satuan || x.satuan || ''
      Object.assign(d, { penerima: [{ ...salin(x), satuan: x.satuan || u.satuan, uraian: null }], uraian_honor: u, item: [], penerima_kwitansi: 'terlampir', id_harga: null })
    }
    else {
      d.item = [salin(x)]
      d.nama_pekerjaan = namaLangganan(b, x)
      if (!b.uraian_pembayaran || b.uraian_pembayaran === b.nama_pekerjaan) d.uraian_pembayaran = d.nama_pekerjaan
    }
    // Satu BNU untuk semua bagian tetap dipakai; rentang (BNU 16–20) diisi ulang lewat Samakan BNU
    const u = honor ? d.uraian_honor : x, k = `${u.kode_kegiatan} ${u.kode_rekening}`, bnu = String(b.bnu?.[k] || '')
    d.bnu = bnu && !/[–,-]/.test(bnu) ? { [k]: bnu } : {}
    d.pecahan = { grup: b.id, urut: i + 1, jumlah: n.length, waktu, ...(i ? {} : { anggota: id, sebelum: salin(b) }) }
    return { ...rapikan(d), id: id[i] }
  })
}

export const anggotaPecahan = (daftar, b) => (b?.pecahan ? daftar.filter((x) => x.pecahan?.grup === b.pecahan.grup).sort((x, y) => x.pecahan.urut - y.pecahan.urut) : [])
