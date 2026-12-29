// Bundel laporan bulanan (Buku Kas → Tutup Buku): urutan bagiannya, mana yang sudah ada, dan halaman rekening koran per bulan. Modul murni.
import { DOK_CETAK } from '@/config/pusatCetak'
import { tanggalDari } from '@/utils/koran'

/** Kelompok = urutan bundel & lembar pembatas. huruf dipakai di daftar kelengkapan. */
export const KELOMPOK_BUNDEL = [
  { kunci: 'awal', huruf: '', judul: 'Sampul & Kelengkapan', ikon: 'BookOpenText', nada: 'nada-biru' },
  { kunci: 'koran', huruf: 'A', judul: 'Rekening Koran', ikon: 'Landmark', nada: 'nada-langit' },
  { kunci: 'arkas', huruf: 'B', judul: 'Laporan ARKAS', ikon: 'ClipboardList', nada: 'nada-tosca' },
  { kunci: 'simakda', huruf: 'C', judul: 'Laporan SIMAKDA', ikon: 'Building2', nada: 'nada-kuning' },
  { kunci: 'pajak', huruf: 'D', judul: 'Pajak', ikon: 'ReceiptText', nada: 'nada-mawar' },
  { kunci: 'lain', huruf: 'E', judul: 'Penutupan Kas & Lampiran', ikon: 'Archive', nada: 'nada-ungu' },
]

const dariCetak = (format) => DOK_CETAK[format].filter((d) => d.paket).map((d) => ({ kunci: `${format}-${d.kunci}`, kelompok: format, judul: d.judul, ikon: d.ikon, format, dok: d.kunci }))
/** pilihan: true = tidak ikut kecuali dicentang */
export const BAGIAN_BUNDEL = [
  { kunci: 'sampul', kelompok: 'awal', judul: 'Sampul', ikon: 'BookOpenText' },
  { kunci: 'kelengkapan', kelompok: 'awal', judul: 'Daftar Kelengkapan Laporan', ikon: 'ListChecks' },
  { kunci: 'koran', kelompok: 'koran', judul: 'Rekening Koran', ikon: 'Landmark' },
  ...dariCetak('arkas'),
  ...dariCetak('simakda'),
  { kunci: 'pajak-daftar', kelompok: 'pajak', judul: 'Daftar Setoran Pajak', ikon: 'ListChecks' },
  { kunci: 'pajak-bukti', kelompok: 'pajak', judul: 'Bukti Setor Pajak (NTPN)', ikon: 'ReceiptText' },
  { kunci: 'pajak-siplah', kelompok: 'pajak', judul: 'Bukti Pajak SIPLah (Invoice)', ikon: 'ShoppingBag', pilihan: true },
  { kunci: 'penutupan', kelompok: 'lain', judul: 'Laporan Penutupan Kas', ikon: 'CalendarCheck', format: 'sekolah', dok: 'penutupan' },
]
/** Bagian yang bisa diganti berkas asli (PDF dari bank, ARKAS, atau SIMAKDA) */
export const bisaAsli = (b) => b.kunci === 'koran' || ['arkas', 'simakda'].includes(b.format)
/** Jenis dokumen Rekonsiliasi → bagian bundel yang memakai berkas aslinya */
export const ASLI_DARI_REKON = { koran: 'koran', arkas: 'arkas-bku', objek: 'arkas-objek', bhp: 'arkas-bhp', bhm: 'arkas-bhm', simakda: 'simakda-bku', bmd: 'simakda-bmd' }

/**
 * Isi bundel satu bulan. bundel = tutup_buku.bundel { asli:{kunci:berkas|null}, pakai:{kunci:bool}, lain:[{ kunci, judul, …berkas }] }.
 * koran: mutasinya sudah terbaca · pajak/siplah: { jumlah, berkas } · kosong: Set kunci laporan tanpa transaksi
 * → [{ …bagian, pakai, asli, status: 'siap'|'nihil'|'kurang', ket }]
 */
export function isiBundel({ bundel, koran = false, pajak = { jumlah: 0, berkas: 0 }, siplah = { jumlah: 0, berkas: 0 }, kosong = new Set() }) {
  const asliDari = bundel?.asli || {}, pakaiDari = bundel?.pakai || {}
  const bukti = (x) => (!x.jumlah ? ['nihil', 'Tidak ada setoran'] : x.berkas < x.jumlah ? ['kurang', `${x.berkas} dari ${x.jumlah} bukti sudah diunggah`] : ['siap', `${x.jumlah} bukti`])
  const isi = BAGIAN_BUNDEL.map((b) => {
    const asli = (bisaAsli(b) && asliDari[b.kunci]) || null
    const [status, ket] = asli ? ['siap', 'Berkas asli']
      : b.kunci === 'koran' ? ['kurang', koran ? 'PDF bank belum dilampirkan; yang tercetak daftar mutasinya' : 'Belum diunggah']
        : b.kunci === 'pajak-bukti' ? bukti(pajak) : b.kunci === 'pajak-siplah' ? bukti(siplah)
          : b.kunci === 'pajak-daftar' && !pajak.jumlah && !siplah.jumlah ? ['nihil', 'Tidak ada setoran']
            : kosong.has(b.kunci) ? ['nihil', 'Tidak ada transaksi'] : ['siap', '']
    return { ...b, asli, status, ket, pakai: pakaiDari[b.kunci] ?? !b.pilihan }
  })
  const lain = (bundel?.lain || []).map((x) => ({ kunci: x.kunci, kelompok: 'lain', judul: x.judul, ikon: 'Paperclip', lampiran: true, asli: x, status: 'siap', ket: 'Lampiran', pakai: pakaiDari[x.kunci] ?? true }))
  return [...isi, ...lain]
}
/** Bagian yang ikut dicetak tetapi belum lengkap */
export const kurangBundel = (isi) => isi.filter((b) => b.pakai && b.status === 'kurang')

/**
 * Halaman rekening koran yang memuat transaksi tiap bulan. halaman: [[baris teks]] per halaman PDF.
 * Satu halaman bisa milik dua bulan; halaman tanpa tanggal (penutup) ikut bulan halaman sebelumnya. → { 'yyyy-mm': [nomor halaman] }
 */
export function halamanPerBulan(halaman, tahun) {
  const hasil = {}
  let terakhir = null
  halaman.forEach((baris, i) => {
    const bulan = [...new Set(baris.map((t) => tanggalDari(String(t || '').replace(/\s+/g, ' ').trim(), tahun)?.iso.slice(0, 7)).filter((b) => b?.startsWith(String(tahun))))].sort()
    if (bulan.length) terakhir = bulan.at(-1)
    for (const b of bulan.length ? bulan : terakhir ? [terakhir] : []) (hasil[b] ||= []).push(i + 1)
  })
  return hasil
}
