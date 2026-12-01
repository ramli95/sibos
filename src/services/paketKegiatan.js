// Paket Kegiatan (Administrasi / Tata Usaha): satu kegiatan = surat masuk (undangan/dasar) + surat yang dibuat SIBOS
// (Surat Tugas & SPPD, Undangan, Rekomendasi, Izin Siswa) + dokumen lain, masing-masing dengan versi bertanda tangan.
// Transaksi belanja ditautkan lewat b.id_paket → dokumen paket ikut tampil & tercetak di Paket SPJ.
import { muatSemua, muatSatu, simpanSatu, hapusSatu } from './catatan'
import { unggahBerkas } from './penghubung'
import { modePratinjau } from './supabase'
import { JENIS_SURAT_PAKET } from '@/config/suratDinas'

export const muatPaket = (tahun) => muatSemua('paket_kegiatan', ['tahun', Number(tahun)])
export const muatSatuPaket = (id) => muatSatu('paket_kegiatan', id)
export const muatSuratPaket = (id) => muatSemua('surat_dinas', ['id_paket', id])

export async function simpanPaket(p, ket) {
  const { id, ...isi } = p
  const tahun = Number(String(p.tanggal_mulai || '').slice(0, 4)) || new Date().getFullYear()
  return simpanSatu('paket_kegiatan', id || null, { ...JSON.parse(JSON.stringify(isi)), tahun }, ket)
}
export const hapusPaket = (p) => hapusSatu('paket_kegiatan', p.id, `Menghapus paket kegiatan "${p.nama}"`)

const bersih = (s) => String(s || '').replace(/[\\/:*?"<>|]/g, '-').trim().slice(0, 80)
export const folderPaket = (p) => ['Paket Kegiatan', String(p.tahun || String(p.tanggal_mulai || '').slice(0, 4)), bersih(`${p.tanggal_mulai || ''} ${p.nama}`)]

/** Unggah berkas ke Drive di folder paket. Hasil entri { nama, tautan, id, waktu } */
export async function unggahKePaket(p, file, namaBaru) {
  if (modePratinjau) return { nama: file.name, tautan: '#', id: 'contoh', waktu: new Date().toISOString() }
  const h = await unggahBerkas(file, folderPaket(p), namaBaru)
  return { nama: h.nama, tautan: h.tautan, id: h.id_berkas_drive, waktu: new Date().toISOString() }
}

/** Daftar dokumen paket yang perlu versi bertanda tangan. surat = surat_dinas milik paket. */
export function dokumenPaket(p, surat = []) {
  const d = []
  ;(p.surat_masuk || []).forEach((m, i) => d.push({ kunci: `masuk:${m.kode || i}`, judul: `Surat masuk: ${m.perihal || m.nama || 'Undangan'}`, ikon: 'Inbox', masuk: true, berkas: m.berkas }))
  surat.forEach((s) => {
    const j = JENIS_SURAT_PAKET[s.jenis] || { judul: s.jenis, ikon: 'FileText' }
    if (s.jenis === 'surat_tugas') {
      d.push({ kunci: `st:${s.id}`, judul: `Surat Tugas ${s.nomor_st || ''}`.trim(), ikon: 'FileSignature', surat: s, cetak: 'st' })
      if (s.sppd?.buat) d.push({ kunci: `sppd:${s.id}`, judul: `SPPD (${(s.peserta || []).length} orang)`, ikon: 'Bus', surat: s, cetak: 'sppd' })
    } else d.push({ kunci: `${s.jenis}:${s.id}`, judul: `${j.judul} ${s.nomor || ''}`.trim(), ikon: j.ikon, surat: s, cetak: s.jenis })
  })
  ;(p.dokumen_lain || []).forEach((x) => d.push({ kunci: `lain:${x.kode}`, judul: x.nama, ikon: 'FilePlus2', lain: true }))
  const ttd = new Map((p.ttd || []).map((t) => [t.kunci, t]))
  return d.map((x) => ({ ...x, ttd: x.masuk ? x.berkas : ttd.get(x.kunci) || null }))
}
export function ringkasTtd(p, surat = []) {
  const d = dokumenPaket(p, surat).filter((x) => !x.masuk)
  return { ada: d.filter((x) => x.ttd).length, semua: d.length }
}

/** Simpan versi bertanda tangan satu dokumen (menggantikan yang lama) */
export async function simpanTtd(p, kunci, judul, file, oleh) {
  const e = await unggahKePaket(p, file, `${bersih(judul)} (TTD).${(file.name.split('.').pop() || 'pdf').toLowerCase()}`)
  const ttd = [...(p.ttd || []).filter((t) => t.kunci !== kunci), { kunci, ...e, oleh }]
  await simpanSatu('paket_kegiatan', p.id, { ttd }, `Mengunggah "${judul}" bertanda tangan untuk paket "${p.nama}"`)
  return ttd
}
export async function lepasTtd(p, kunci) {
  const ttd = (p.ttd || []).filter((t) => t.kunci !== kunci)
  await simpanSatu('paket_kegiatan', p.id, { ttd }, `Melepas dokumen bertanda tangan paket "${p.nama}"`)
  return ttd
}

/** Tautkan / lepas transaksi belanja ke paket (dicatat di kedua sisi) */
export async function tautkanBelanja(b, paketBaru, paketLama) {
  await simpanSatu('belanja', b.id, { id_paket: paketBaru?.id || null }, paketBaru ? `Menautkan belanja "${b.nama_pekerjaan}" ke paket "${paketBaru.nama}"` : `Melepas tautan paket belanja "${b.nama_pekerjaan}"`)
  if (paketLama && paketLama.id !== paketBaru?.id) await simpanSatu('paket_kegiatan', paketLama.id, { belanja: (paketLama.belanja || []).filter((x) => x.id !== b.id) })
  if (paketBaru) await simpanSatu('paket_kegiatan', paketBaru.id, { belanja: [...(paketBaru.belanja || []).filter((x) => x.id !== b.id), { id: b.id, nama: b.nama_pekerjaan, total: b.total || 0 }] })
}
