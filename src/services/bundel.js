// Berkas asli bundel bulanan (rekening koran dari bank, cetakan ARKAS/SIMAKDA, lampiran): disimpan di folder bulan pada Google Drive,
// dicatat di tutup_buku/<yyyy-mm>.bundel. Cukup unggah sekali: PDF yang masuk lewat Rekening Koran atau Rekonsiliasi ikut tersimpan di sini.
import { modePratinjau } from '@/services/supabase'
import { unggahBerkas, ambilBerkas } from '@/services/penghubung'
import { simpanTutupBuku } from '@/services/kas'
import { ASLI_DARI_REKON, BAGIAN_BUNDEL, halamanPerBulan } from '@/utils/bundel'
import { ringkasDok } from '@/utils/rekon/muat'
import { idBerkas } from '@/utils/dokPajak'
import { NAMA_BULAN } from '@/utils/format'

const simpanan = new Map() // id Drive → Promise<Blob>; berkas yang sama cukup diambil sekali
/** Isi berkas Drive → Blob */
export function ambilAsli(berkas) {
  const id = idBerkas(berkas)
  if (!simpanan.has(id)) {
    const janji = modePratinjau ? Promise.reject(new Error('Mode Pratinjau: berkas Drive tidak bisa diambil.')) : ambilBerkas(id)
    janji.catch(() => simpanan.delete(id))
    simpanan.set(id, janji)
  }
  return simpanan.get(id)
}

const judulBagian = (kunci) => { const b = BAGIAN_BUNDEL.find((x) => x.kunci === kunci); return `${b.judul}${{ arkas: ' ARKAS', simakda: ' SIMAKDA' }[b.format] || ''}` }
export const folderBulan = (id) => [id.slice(0, 4), `${id.slice(5)} ${NAMA_BULAN[Number(id.slice(5)) - 1]}`, 'Laporan']
async function jumlahHalaman(file) {
  if (!/pdf/i.test(file.type) && !/\.pdf$/i.test(file.name || '')) return 1
  const { PDFDocument } = await import('pdf-lib')
  return (await PDFDocument.load(await file.arrayBuffer(), { ignoreEncryption: true })).getPageCount()
}
/** Unggah satu berkas ke folder bulan → { id_berkas_drive, tautan, nama, lembar } */
async function kirim(file, id, judul, lama, tanda = ' (asli)') {
  const lembar = await jumlahHalaman(file)
  const akhiran = (/\.[a-z0-9]+$/i.exec(file.name || '') || ['.pdf'])[0], nama = `${judul} ${NAMA_BULAN[Number(id.slice(5)) - 1]} ${id.slice(0, 4)}${tanda}${akhiran}`
  const h = modePratinjau ? { id_berkas_drive: `contoh-${Date.now().toString(36)}`, tautan: '#' } : await unggahBerkas(file, folderBulan(id), nama, { ganti: [idBerkas(lama)], timpa: true })
  const berkas = { id_berkas_drive: h.id_berkas_drive || h.id || '', tautan: h.tautan || '', nama, lembar }
  simpanan.set(idBerkas(berkas), Promise.resolve(file))
  return berkas
}
/** Simpan catatan bundel satu bulan (digabung dengan yang ada; null = dilepas) */
export const simpanBundel = (id, bundel, ket) => simpanTutupBuku(id, { bundel }, ket)

export async function unggahAsli({ file, id, kunci, lama }) {
  const berkas = await kirim(file, id, judulBagian(kunci), lama)
  await simpanBundel(id, { asli: { [kunci]: berkas } }, `Melampirkan ${berkas.nama} ke bundel`)
  return berkas
}
export async function unggahLampiran({ file, id, judul, lain }) {
  const berkas = await kirim(file, id, judul, null, '')
  await simpanBundel(id, { lain: [...lain, { kunci: `lain-${Date.now().toString(36)}`, judul, ...berkas }] }, `Menambah lampiran ${judul} ke bundel`)
}

/** Rekening koran PDF → [{ id: 'yyyy-mm', file (hanya halaman bulan itu) }] */
export async function pecahKoran(file, tahun) {
  const { bacaItemPdf } = await import('@/utils/bacaPdf'), { teksBaris } = await import('@/utils/rekon/baca'), { ambilHalaman } = await import('@/utils/gabungPdf')
  const per = halamanPerBulan((await bacaItemPdf(file)).map((h) => teksBaris([h])), tahun)
  const hasil = []
  for (const [id, hal] of Object.entries(per).sort()) hasil.push({ id, file: await ambilHalaman(file, hal) })
  return hasil
}

/**
 * PDF yang sudah dibaca Rekening Koran/Rekonsiliasi ikut disimpan sebagai berkas asli bundel.
 * Rekening koran dipecah per bulan; laporan lain hanya bila isinya tepat satu bulan. tutup(id) = catatan tutup buku bulan itu. → [id bulan tersimpan]
 */
export async function simpanAsliDariBaca({ file, jenis, hasil, tahun, tutup }) {
  const kunci = ASLI_DARI_REKON[jenis]
  if (!kunci || modePratinjau || !/\.pdf$/i.test(file.name || '')) return []
  let daftar
  if (jenis === 'koran') daftar = await pecahKoran(file, tahun)
  else { const r = ringkasDok(jenis, hasil), a = r?.dari?.slice(0, 7); daftar = a && a === r.sampai?.slice(0, 7) && a.startsWith(String(tahun)) ? [{ id: a, file }] : [] }
  for (const x of daftar) await unggahAsli({ file: x.file, id: x.id, kunci, lama: tutup(x.id)?.bundel?.asli?.[kunci] })
  return daftar.map((x) => x.id)
}
