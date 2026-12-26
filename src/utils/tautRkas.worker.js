// Menghitung usulan tautan RKAS di latar agar halaman tetap lancar (± 2–4 detik untuk 400 transaksi)
import { usulkanTautan } from './tautRkas'

self.onmessage = ({ data }) => {
  const { nama, ...bahan } = data
  try { self.postMessage({ hasil: usulkanTautan({ ...bahan, namaKegiatan: (k) => nama[k] || '' }) }) } catch (e) { self.postMessage({ galat: e.message }) }
}
