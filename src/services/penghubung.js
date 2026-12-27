// Memanggil penghubung Google Apps Script (unggah Drive, cadangan, reset password).
// URL disimpan di Firestore sistem/penghubung, jadi bisa diganti tanpa mengubah kode.
import { auth, modePratinjau } from './supabase'
import { bacaPenghubung } from './sistem'

let urlTersimpan = null
export const lupakanUrl = () => { urlTersimpan = null }

async function ambilUrl() {
  if (!urlTersimpan) urlTersimpan = (await bacaPenghubung()).url_apps_script || ''
  return urlTersimpan
}

/** Versi Kode.gs yang dibutuhkan SIBOS saat ini (lihat apps-script/Kode.gs → VERSI) */
export const VERSI_PENGHUBUNG = 18
export const VERSI_JURNAL = 17 // versi Kode.gs terendah yang mendukung semua lembar jurnal

/** Versi penghubung terpasang, dicek paling sering sekali sehari (untuk pengingat di Dasbor). null = belum terpasang/gagal. */
export async function cekVersiPenghubung() {
  const hari = new Date().toISOString().slice(0, 10)
  try { const c = JSON.parse(localStorage.getItem('sibos.versiPenghubung') || 'null'); if (c?.hari === hari) return c.versi } catch { /* abaikan */ }
  const r = await panggilPenghubung('ping', {}).catch(() => null)
  const versi = r ? Number(r.versi) || 1 : null
  if (r) try { localStorage.setItem('sibos.versiPenghubung', JSON.stringify({ hari, versi })) } catch { /* abaikan */ }
  return versi
}

export async function panggilPenghubung(aksi, data = {}, { url } = {}) {
  if (modePratinjau) throw new Error('Mode Pratinjau: penghubung tidak tersedia.')
  const tujuan = url || (await ambilUrl())
  if (!tujuan) throw new Error('Penghubung Drive belum dipasang. Isi URL di Pengaturan → Drive & Cadangan.')
  const idToken = await auth.currentUser.getIdToken()
  let r
  try {
    // text/plain agar tidak memicu pemeriksaan CORS tambahan oleh browser
    r = await fetch(tujuan, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ aksi, idToken, ...data }) })
  } catch {
    throw new Error('Penghubung tidak dapat dihubungi. Periksa URL dan pastikan akses Web App diatur ke "Anyone".')
  }
  if (!r.ok) throw new Error(`Penghubung tidak menjawab (kode ${r.status}).`)
  let j
  try { j = await r.json() } catch { throw new Error('Jawaban penghubung tidak dikenali. Pastikan URL berakhiran /exec.') }
  if (!j.ok) {
    if (/Aksi tidak dikenal/.test(j.pesan || '')) throw new Error('Penghubung Apps Script masih versi lama. Buka Apps Script → Terapkan → Kelola deployment → ✏️ → Versi: "Versi baru" → Terapkan.')
    throw new Error(j.pesan || 'Penghubung menolak permintaan.')
  }
  return j
}

const keBase64 = (file) => new Promise((selesai, gagal) => {
  const r = new FileReader()
  r.onload = () => selesai(String(r.result).split(',')[1])
  r.onerror = () => gagal(new Error('Berkas tidak dapat dibaca.'))
  r.readAsDataURL(file)
})

/** Unggah berkas ke Drive. jalur contoh: ['2026', '10 Oktober', 'SPJ']
 *  opsi.ganti: id berkas lama yang digantikan (dipindah ke Sampah Drive) · opsi.timpa: berkas bernama sama
 *  di folder tujuan ikut dipindah ke Sampah, agar dokumen tidak ganda (penghubung v14). */
export async function unggahBerkas(file, jalur, namaBaru, { ganti = [], timpa = false } = {}) {
  if (file.size > 25 * 1024 * 1024) throw new Error('Ukuran berkas maksimal 25 MB.')
  return panggilPenghubung('unggah', { nama: namaBaru || file.name, mime: file.type, base64: await keBase64(file), jalur, ganti: ganti.filter(Boolean), timpa })
}

/** Ambil isi berkas Drive (penghubung v12) → Blob, untuk dicetak langsung dari Preview */
export async function ambilBerkas(id) {
  const j = await panggilPenghubung('ambil', { id })
  const biner = atob(j.base64)
  const bait = new Uint8Array(biner.length)
  for (let i = 0; i < biner.length; i++) bait[i] = biner.charCodeAt(i)
  return new Blob([bait], { type: j.mime || 'application/pdf' })
}
