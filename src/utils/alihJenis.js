// Memindahkan transaksi yang salah tempat: Belanja (Non-SIPLah) ⇄ Honor & Transpor. Modul murni.
// Dokumennya tetap satu (id sama), jadi foto, arsip Drive, BNU, tanggal, dan setoran pajaknya ikut.
// Isi sebelum dipindah disimpan di b.alih supaya bisa dikembalikan.
import { KUNCI_PENDUKUNG } from './dokPendukung'
import { JENIS_HONOR } from '@/config/belanja'

const salin = (o) => JSON.parse(JSON.stringify(o ?? null))
const berkode = (i) => !!i?.kode_kegiatan && !!i.kode_rekening && i.kode_rekening !== '-'
const teks = (b) => `${b.nama_pekerjaan || ''} ${b.uraian_pembayaran || ''}`

const POLA_JENIS = [
  ['narasumber', /narasumber|pemateri|moderator|fasilitator|pembicara|\bjuri\b/i],
  ['transpor', /\btransport?(asi)?\b|perjalanan dinas/i],
  ['uang_saku', /uang saku|hadiah/i],
  ['upah', /\bupah\b/i],
  ['honor', /\bhonor(arium)?\b|\bgaji\b|proktor|teknisi/i],
  ['insentif', /insentif/i],
]
/** Jenis honor yang paling cocok dengan nama transaksinya; '' bila tidak tampak sebagai honor/transpor */
export const tebakJenisHonor = (b) => POLA_JENIS.find(([, re]) => re.test(teks(b)))?.[0] || ''

/**
 * Transaksi Belanja yang tampaknya honor/transpor/upah → { jenis, yakin, alasan } atau null.
 * yakin = false: ada tanda bahwa tempatnya memang di Belanja (dibayar ke usaha, atau sewa kendaraan).
 */
export function condongHonor(b) {
  if (b.jenis === 'honor' || b.cara === 'siplah') return null
  const jenis = tebakJenisHonor(b)
  if (!jenis) return null
  const usaha = b.rekanan?.nama_usaha
  const sewa = (b.item || []).some((i) => /\bsewa\b/i.test(`${i.uraian_rkas || ''} ${i.nama || ''}`)) || /\bsewa\b/i.test(b.nama_pekerjaan || '')
  const alasan = usaha ? `dibayar ke ${usaha}` : sewa ? 'ada sewa kendaraan' : ''
  return { jenis, yakin: !alasan, alasan }
}

const KOLOM = ['jenis_honor', 'item', 'penerima', 'uraian_honor', 'rekanan', 'id_rekanan', 'cara', 'dokumen', 'diskon', 'pajak', 'pajak_manual', 'pajak_pilih', 'pajak_nilai', 'total']
const cadangan = (b, waktu) => ({ waktu, dari: b.jenis || 'pengadaan', sebelum: Object.fromEntries(KOLOM.map((k) => [k, salin(b[k])])) })
const PAJAK_ULANG = { pajak_manual: false, pajak_pilih: {}, pajak_nilai: {}, taut_rkas: null }
const DOK_HONOR = new Set(['penerimaan_honor', 'tanda_terima_transpor', 'biodata', 'daftar_hadir', 'foto', 'notulen', 'berita_acara_rapat', 'hadir_pekanan', 'surat_kuasa', ...KUNCI_PENDUKUNG])

/** Belanja → kolom yang berubah bila dijadikan honor/transpor. Penerimanya diisi di formulir (kecuali sudah ada) */
export function keHonor(b, waktu = new Date().toISOString()) {
  const lama = b.alih?.dari === 'honor' ? b.alih.sebelum : null
  const jenis_honor = lama?.jenis_honor || ((b.penerima || []).length && b.jenis_honor) || tebakJenisHonor(b) || 'insentif'
  const i = (b.item || []).find(berkode)
  return {
    jenis: 'honor', cara: 'non_siplah', jenis_honor,
    uraian_honor: salin(lama?.uraian_honor) || (i ? { kode_kegiatan: i.kode_kegiatan, kode_rekening: i.kode_rekening, uraian_rkas: i.uraian_rkas || i.nama, harga_rkas: Number(i.harga_rkas) || Number(i.harga) || 0, kategori: i.kategori, satuan: i.satuan || '' } : null),
    penerima: salin(lama?.penerima) || salin(b.penerima) || [],
    tgl_kegiatan: b.tgl_kegiatan || b.tgl_terima || b.tgl_pesanan || '',
    dokumen: lama?.dokumen ? salin(lama.dokumen) : Object.fromEntries([...(JENIS_HONOR[jenis_honor]?.dokumen || []), ...Object.keys(b.dokumen || {}).filter((k) => b.dokumen[k] && DOK_HONOR.has(k))].map((k) => [k, true])),
    rekanan: null, id_rekanan: null, diskon: null, ...PAJAK_ULANG, alih: cadangan(b, waktu),
  }
}

/** Honor/transpor → kolom yang berubah bila dijadikan belanja. Yang dulunya belanja kembali ke rincian semula */
export function keBelanja(b, waktu = new Date().toISOString()) {
  const lama = b.alih?.dari && b.alih.dari !== 'honor' ? b.alih.sebelum : null
  const dasar = { jenis: 'pengadaan', uraian_honor: null, tgl_pesanan: b.tgl_pesanan || b.tgl_kegiatan || '', tgl_terima: b.tgl_terima || b.tgl_kegiatan || '', taut_rkas: null, alih: cadangan(b, waktu) }
  if (lama) {
    const { total: _t, uraian_honor: _u, ...isi } = salin(lama)
    return { ...dasar, ...isi, cara: isi.cara || 'non_siplah', item: isi.item || [], penerima: isi.penerima || [], dokumen: isi.dokumen || {}, pajak: isi.pajak || [], pajak_pilih: isi.pajak_pilih || {}, pajak_nilai: isi.pajak_nilai || {} }
  }
  return {
    ...dasar, ...PAJAK_ULANG, cara: 'non_siplah', rekanan: null, id_rekanan: null, penerima: [],
    item: (b.item || []).map((i, n) => ({ ...salin(i), id: `alih${n + 1}`, jenis: 'jasa', satuan: 'paket', volume: 1, harga: i.jumlah, harga_penawaran: i.jumlah })),
    dokumen: Object.fromEntries(Object.entries(b.dokumen || {}).filter(([k, v]) => v && k !== 'penerimaan_honor' && k !== 'tanda_terima_transpor')),
  }
}
