// Toko/penyedia pada dokumen SIPLah ↔ data Rekanan, dan nilai pajak yang dipungut mitra.
import { hanyaAngka } from './validasi'

const rapi = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '')

/**
 * Rekanan yang sesuai dengan penyedia di dokumen. Satu pemilik bisa punya beberapa toko dengan NPWP yang sama,
 * jadi nama toko didahulukan; NPWP dipakai bila nama tokonya tidak ada di daftar.
 */
export function cariRekanan(daftar = [], p = {}) {
  const npwp = hanyaAngka(p.npwp || ''), nama = rapi(p.nama_usaha)
  const senama = nama ? daftar.filter((r) => rapi(r.nama_usaha) === nama) : []
  if (senama.length) return senama.find((r) => npwp && hanyaAngka(r.npwp || '') === npwp) || senama[0]
  const senpwp = npwp ? daftar.filter((r) => hanyaAngka(r.npwp || '') === npwp) : []
  // Dokumen yang hanya memuat nama pemilik (mis. invoice Blibli) dikenali lewat NPWP
  return !nama || senpwp.some((r) => rapi(r.pemilik) === nama) ? senpwp.find((r) => r.aktif !== false) || senpwp[0] || null : null
}

/** Isi rekanan baru dari penyedia di dokumen */
export const rekananDariPdf = (p, mitra = '') => ({
  nama_usaha: p.nama_usaha, pemilik: p.pemilik || '', jabatan_pemilik: p.jabatan || '', alamat: p.alamat || '', telepon: p.telepon || '', no_wa: '', npwp: p.npwp || '',
  status_pkp: false, bentuk_usaha: /^(PT|CV|UD|PD|KOPERASI)\b/i.test(p.nama_usaha) ? 'badan' : 'orang_pribadi', bank: '', no_rekening: '', atas_nama_rekening: '', aktif: true, suket_umkm: false, jenis_usaha: '', siplah: true, mitra_siplah: mitra || '',
})

/** Dokumen memuat PPN, tetapi centang PPN-nya mati (bawaan migrasi) → dinyalakan. null = tidak perlu diubah */
export const centangPpn = (pilih, ppn) => (Number(ppn) > 0 && pilih?.ppn_siplah === false ? { ...pilih, ppn_siplah: true } : null)

/** PPN, PPh 22 & total hanya diambil dari dokumen yang memuat harga; BAST/kuitansi saja tidak menghapus nilai yang sudah terbaca */
export function nilaiMitra(h, lama = {}) {
  const berharga = h.total > 0 && (h.berkas || []).some((b) => (b.semua || []).some((j) => ['sp', 'spk', 'proforma', 'invoice'].includes(j)))
  return berharga
    ? { ppn: h.ppn || (lama.ppn ?? h.ppn ?? null), pph22: h.pph22 || (lama.pph22 ?? h.pph22 ?? null), total_dokumen: h.total }
    : { ppn: lama.ppn ?? null, pph22: lama.pph22 ?? null, total_dokumen: lama.total_dokumen ?? null }
}
