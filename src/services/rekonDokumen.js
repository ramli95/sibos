// Penyimpanan hasil baca dokumen rekonsiliasi (BKU ARKAS/SIMAKDA, RKAS, catatan manual; rekening koran ada di rekening_koran/, lihat stores/kas.js)
// di koleksi rekonsiliasi/ — id "dok-{tahun}-{jenis}-{nama berkas}" — agar tidak perlu mengunggah ulang.
// Tanda temuan yang sudah diperbaiki: rekonsiliasi/tanda-{tahun}.
import { muatSemua, muatSatu, simpanSatu, hapusSatu } from './catatan'

const slug = (s) => String(s || 'berkas').toLowerCase().replace(/\.[a-z0-9]+$/, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'berkas'

export async function muatDokRekon(tahun) {
  const semua = await muatSemua('rekonsiliasi')
  return semua.filter((d) => String(d.id).startsWith(`dok-${tahun}-`)).sort((a, b) => String(a.diunggah || '').localeCompare(String(b.diunggah || '')))
}

export async function simpanDokRekon(tahun, jenis, nama, hasil) {
  // Rekap BMD tiap periode biasanya bernama sama → periodenya ikut di id, supaya Semester II tidak menimpa Semester I
  const id = `dok-${tahun}-${jenis}-${slug(nama)}${jenis === 'bmd' && hasil?.periode?.sampai ? `-${hasil.periode.sampai.slice(0, 7)}` : ''}`
  await hapusSatu('rekonsiliasi', id).catch(() => null) // ganti utuh (bukan gabung) bila berkas yang sama diunggah ulang
  const data = { jenis_dok: jenis, tahun: Number(tahun), nama, diunggah: new Date().toISOString(), hasil: JSON.parse(JSON.stringify(hasil)) }
  await simpanSatu('rekonsiliasi', id, data, `Rekonsiliasi dokumen: unggah ${nama}`)
  return { id, ...data }
}

/** Rekening koran yang dulu disimpan terpisah di Rekonsiliasi dan belum dipindah ke rekening_koran */
export const muatKoranLama = async (tahun) => (await muatSemua('rekonsiliasi', ['jenis_dok', 'koran'])).filter((d) => String(d.id).startsWith(`dok-${tahun}-`) && !d.disatukan)
/** Sudah dipindah: dokumennya tidak dihapus, hanya ditandai */
export const tandaiKoranDisatukan = (id) => simpanSatu('rekonsiliasi', id, { disatukan: new Date().toISOString() }, 'Rekening koran Rekonsiliasi disatukan dengan Buku Kas')

export const hapusDokRekon = (id, nama) => hapusSatu('rekonsiliasi', id, `Rekonsiliasi dokumen: hapus ${nama}`)

// disimpan sebagai larik (penyimpanan menggabung objek secara mendalam, larik diganti utuh)
export async function muatTandaRekon(tahun) { const d = await muatSatu('rekonsiliasi', `tanda-${tahun}`); return Array.isArray(d?.selesai) ? d.selesai : [] }
export const simpanTandaRekon = (tahun, selesai) => simpanSatu('rekonsiliasi', `tanda-${tahun}`, { selesai: [...selesai], tahun: Number(tahun) })

// Riwayat hasil pencocokan tiap kali dokumen diunggah/dihapus: [{ waktu, pemicu, penting, periksa, info, kunci:[…] }] (20 terakhir)
export async function muatRiwayatRekon(tahun) { const d = await muatSatu('rekonsiliasi', `riwayat-${tahun}`); return Array.isArray(d?.catatan) ? d.catatan : [] }
export const simpanRiwayatRekon = (tahun, catatan) => simpanSatu('rekonsiliasi', `riwayat-${tahun}`, { catatan: catatan.slice(-20), tahun: Number(tahun) })

// Aturan pengguna: pasangan manual, pasangan otomatis yang ditolak, temuan yang dikecualikan (beralasan)
const ATUR_KOSONG = { manual: [], tolak: [], kecuali: [] }
export async function muatAturRekon(tahun) {
  const d = await muatSatu('rekonsiliasi', `atur-${tahun}`)
  return Object.fromEntries(Object.keys(ATUR_KOSONG).map((k) => [k, Array.isArray(d?.[k]) ? d[k] : []]))
}
export const simpanAturRekon = (tahun, atur, ket = 'Rekonsiliasi: ubah aturan pencocokan') => simpanSatu('rekonsiliasi', `atur-${tahun}`, { ...Object.fromEntries(Object.keys(ATUR_KOSONG).map((k) => [k, atur[k] || []])), tahun: Number(tahun) }, ket)
