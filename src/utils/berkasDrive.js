// Bantuan berkas Google Drive yang diunggah lewat SIBOS: tautan pratinjau/unduh dan cetak langsung
// (isi berkas diambil lewat penghubung Apps Script v12, lalu dicetak dari bingkai tersembunyi).
import { ambilBerkas } from '@/services/penghubung'

export const idDrive = (berkas) => berkas?.id_berkas_drive || (String(berkas?.tautan || '').match(/\/d\/([^/]+)/) || [])[1] || (berkas?.id && !String(berkas.id).startsWith('contoh') ? berkas.id : '')
export const tautanPratinjau = (berkas) => { const id = idDrive(berkas); return id ? `https://drive.google.com/file/d/${id}/preview` : berkas?.tautan || '' }
export const tautanUnduh = (berkas) => { const id = idDrive(berkas); return id ? `https://drive.google.com/uc?export=download&id=${id}` : berkas?.tautan || '' }

let urlCetak = ''
let bingkai = null
export function bersihkanCetak() { if (urlCetak) URL.revokeObjectURL(urlCetak); urlCetak = ''; bingkai?.remove(); bingkai = null }

/** Cetak berkas Drive langsung dari SIBOS. Gagal → berkas dibuka di Drive dan pesan peringatan dikembalikan. */
export async function cetakBerkasDrive(berkas) {
  const id = idDrive(berkas)
  if (!id) { window.open(berkas.tautan, '_blank', 'noopener'); return '' }
  try {
    const blob = await ambilBerkas(id)
    bersihkanCetak()
    urlCetak = URL.createObjectURL(blob)
    bingkai = document.createElement('iframe')
    bingkai.style.cssText = 'position:fixed;right:0;bottom:0;width:1px;height:1px;border:0;opacity:0'
    if (blob.type.startsWith('image/')) {
      bingkai.srcdoc = `<html><head><style>@page{size:215mm 330mm;margin:1cm}html,body{margin:0}img{display:block;max-width:100%;max-height:100vh;margin:0 auto;object-fit:contain}</style></head><body><img src="${urlCetak}"></body></html>`
    } else bingkai.src = urlCetak
    await new Promise((selesai) => {
      bingkai.onload = () => setTimeout(() => { try { bingkai.contentWindow.focus(); bingkai.contentWindow.print() } catch { window.open(urlCetak, '_blank') } selesai() }, 400)
      document.body.appendChild(bingkai)
    })
    return ''
  } catch (e) {
    window.open(berkas.tautan, '_blank', 'noopener')
    return /versi lama|Aksi tidak dikenal/i.test(e.message)
      ? 'Untuk cetak langsung, perbarui Penghubung Apps Script ke versi terbaru. Sementara itu berkas dibuka di Drive — tekan Ctrl+P untuk mencetak.'
      : `${e.message} — berkas dibuka di Drive, tekan Ctrl+P untuk mencetak.`
  }
}
