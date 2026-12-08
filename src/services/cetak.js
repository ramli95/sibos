import { ref } from 'vue'
// Pengaturan cetak & data bersama untuk dokumen (profil sekolah, kop, pejabat).
import { doc, getDoc, setDoc, serverTimestamp } from '@/services/basisdata'
import { db, modePratinjau } from './supabase'
import { catatAktivitas } from './log'
import { SEKOLAH_AWAL } from '@/config/sekolahAwal'

// Kertas F4 215 × 330 mm. Margin dalam cm.
export const CETAK_AWAL = {
  orientasi_bawaan: 'portrait',
  portrait: { atas: 2, bawah: 2, kiri: 3, kanan: 2 },
  landscape: { atas: 2, bawah: 2, kiri: 2, kanan: 2 },
  ukuran_huruf: 12,
  spasi: 1.15,
  tanda_tangan: 'basah', // basah | gambar
  kode_sampul: 'rekening', // Nomor Kode Rekening pada sampul: rekening | kegiatan_rekening | kegiatan | snp
}

export async function muatCetak() {
  if (modePratinjau) return structuredClone(CETAK_AWAL)
  const s = await getDoc(doc(db, 'sekolah', 'cetak'))
  const d = s.exists() ? s.data() : {}
  return { ...CETAK_AWAL, ...d, portrait: { ...CETAK_AWAL.portrait, ...d.portrait }, landscape: { ...CETAK_AWAL.landscape, ...d.landscape } }
}

export async function simpanCetak(data) {
  await setDoc(doc(db, 'sekolah', 'cetak'), { ...data, diperbarui: serverTimestamp() }, { merge: true })
  await catatAktivitas('ubah', 'Memperbarui pengaturan cetak', { koleksi: 'sekolah', id: 'cetak' })
}

// Tempat tanda tangan di semua surat = Kabupaten/Kota sekolah (Pengaturan → Profil Sekolah), tanpa awalan "Kota"/"Kabupaten"
export const namaKota = (k = '') => String(k || 'Makassar').replace(/^(Kota|Kabupaten|Kab\.)\s+/i, '').trim() || 'Makassar'
export const kotaTtd = ref(namaKota(SEKOLAH_AWAL.kota))

export async function muatProfilSekolah() {
  if (modePratinjau) return { ...SEKOLAH_AWAL }
  const s = await getDoc(doc(db, 'sekolah', 'profil'))
  const hasil = s.exists() ? { ...SEKOLAH_AWAL, ...s.data() } : { ...SEKOLAH_AWAL }
  kotaTtd.value = namaKota(hasil.kota)
  return hasil
}

/** CSS @page untuk F4 sesuai pengaturan; dipasang di <head> saat halaman cetak dibuka */
export function pasangHalamanCetak(cetak, orientasi) {
  const m = cetak[orientasi]
  const ukuran = orientasi === 'landscape' ? '330mm 215mm' : '215mm 330mm'
  let el = document.getElementById('sibos-page')
  if (!el) { el = document.createElement('style'); el.id = 'sibos-page'; document.head.appendChild(el) }
  el.textContent = `@page { size: ${ukuran}; margin: ${m.atas}cm ${m.kanan}cm ${m.bawah}cm ${m.kiri}cm; }`
  return () => el.remove()
}

/**
 * Menambahkan isi satu elemen ke PDF (bisa lebih dari satu halaman), sama persis dengan pratinjau.
 * Halaman dipotong di batas baris/paragraf agar tidak ada baris yang terbelah.
 */
async function tambahKePdf(pdf, el, { orientasi, margin, pertama }) {
  const { default: html2canvas } = await import('html2canvas-pro')
  const [lebarKertas, tinggiKertas] = orientasi === 'landscape' ? [330, 215] : [215, 330]
  const mm = (cm) => cm * 10
  const lebarIsi = lebarKertas - mm(margin.kiri) - mm(margin.kanan)
  const tinggiIsi = tinggiKertas - mm(margin.atas) - mm(margin.bawah)
  const skala = 2
  // Semua gaya halaman disalin langsung ke salinan dokumen agar hasil sama dengan pratinjau
  const gaya = [...document.styleSheets].map((ss) => { try { return [...ss.cssRules].map((r) => r.cssText).join('\n') } catch { return '' } }).join('\n')
  const kanvas = await html2canvas(el, {
    scale: skala, useCORS: true, backgroundColor: '#ffffff', logging: false,
    onclone: (d) => {
      const st = d.createElement('style'); st.textContent = gaya; d.head.appendChild(st); d.documentElement.classList.remove('dark')
      // html2canvas menggambar nomor/bullet daftar (ol/ul) tidak sejajar dengan teksnya → nomor diganti teks biasa
      // yang diletakkan absolut di kiri tiap butir (tata letak tidak berubah, baris lanjutan tetap rata dengan teks).
      d.querySelectorAll('ol, ul').forEach((daftar) => {
        if (getComputedStyle(daftar).listStyleType === 'none') return
        const bernomor = daftar.tagName === 'OL'
        let n = Number(daftar.getAttribute('start')) || 1
        ;[...daftar.children].filter((li) => li.tagName === 'LI').forEach((li) => {
          const tanda = d.createElement('span')
          tanda.textContent = bernomor ? `${n++}.` : '•'
          tanda.setAttribute('style', 'position:absolute;left:-2em;width:1.6em;text-align:right;top:0')
          li.style.listStyle = 'none'; li.style.position = 'relative'
          li.insertBefore(tanda, li.firstChild)
        })
      })
    },
  })
  const pxPerMm = el.offsetWidth / lebarIsi
  const tinggiHalamanPx = tinggiIsi * pxPerMm
  // Titik potong yang aman: bagian bawah setiap baris tabel, paragraf, dan blok
  const atas = el.getBoundingClientRect().top
  const titik = [...new Set([...el.querySelectorAll('tr, p, li, h1, h2, h3, table, .ttd, .potong, :scope > div > div')].filter((x) => x.classList.contains('ttd') || !x.closest('.ttd'))
    .map((x) => Math.round(x.getBoundingClientRect().bottom - atas)))].sort((a, b) => a - b)
  // Titik cadangan per baris teks (mis. isi notulen dalam satu kotak): dipakai bila titik blok membuang terlalu banyak
  // ruang, sehingga teks panjang berlanjut ke halaman berikutnya baris demi baris (seperti cetak browser)
  const baris = []
  const jalan = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
  const r = document.createRange()
  for (let n = jalan.nextNode(); n; n = jalan.nextNode()) {
    if (!n.textContent.trim() || n.parentElement?.closest('.ttd, tr')) continue
    r.selectNodeContents(n)
    for (const k of r.getClientRects()) if (k.height) baris.push(Math.round(k.bottom - atas + 1))
  }
  const titikBaris = [...new Set(baris)].sort((a, b) => a - b)
  const totalPx = el.scrollHeight
  let mulai = 0, ke = 0
  while (mulai < totalPx - 2) {
    const batas = mulai + tinggiHalamanPx
    let akhir = batas >= totalPx ? totalPx : Math.max(...titik.filter((t) => t > mulai + 20 && t <= batas), 0)
    if (batas < totalPx && (!akhir || akhir - mulai < tinggiHalamanPx * 0.7)) {
      const cadangan = Math.max(...titikBaris.filter((t) => t > mulai + 20 && t <= batas), 0)
      if (cadangan > akhir) akhir = cadangan
    }
    if (!akhir || akhir <= mulai) akhir = Math.min(batas, totalPx)
    const potong = document.createElement('canvas')
    potong.width = kanvas.width
    potong.height = Math.ceil((akhir - mulai) * skala)
    const ctx = potong.getContext('2d')
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, potong.width, potong.height)
    ctx.drawImage(kanvas, 0, Math.floor(mulai * skala), kanvas.width, potong.height, 0, 0, potong.width, potong.height)
    if (!(pertama && ke === 0)) pdf.addPage([215, 330], orientasi)
    pdf.addImage(potong.toDataURL('image/jpeg', 0.92), 'JPEG', mm(margin.kiri), mm(margin.atas), lebarIsi, (akhir - mulai) / pxPerMm)
    mulai = akhir
    ke++
  }
}

/**
 * Membuat PDF F4 dari elemen isi dokumen (huruf Times New Roman). margin dalam cm: { atas, bawah, kiri, kanan }
 */
export async function buatPdf(el, { orientasi = 'portrait', margin, namaBerkas = 'Dokumen SIBOS', kembalikan = false }) {
  const { jsPDF } = await import('jspdf')
  const pdf = new jsPDF({ unit: 'mm', format: [215, 330], orientation: orientasi, compress: true })
  await tambahKePdf(pdf, el, { orientasi, margin, pertama: true })
  pdf.setProperties({ title: namaBerkas, creator: 'SIBOS' })
  if (kembalikan) return pdf.output('blob') // untuk disimpan ke Google Drive
  pdf.save(`${namaBerkas}.pdf`)
}

/**
 * PDF gabungan berisi beberapa dokumen dengan arah kertas berbeda (Paket SPJ).
 * halaman: [{ el, orientasi }]; cetak: pengaturan cetak (margin tegak & mendatar).
 */
export async function buatPdfPaket(halaman, cetak, { namaBerkas = 'Paket SPJ', kembalikan = false } = {}) {
  const { jsPDF } = await import('jspdf')
  const awal = halaman[0]?.orientasi || 'portrait'
  const pdf = new jsPDF({ unit: 'mm', format: [215, 330], orientation: awal, compress: true })
  for (let i = 0; i < halaman.length; i++) {
    const h = halaman[i]
    await tambahKePdf(pdf, h.el, { orientasi: h.orientasi, margin: cetak[h.orientasi], pertama: i === 0 })
  }
  pdf.setProperties({ title: namaBerkas, creator: 'SIBOS' })
  if (kembalikan) return pdf.output('blob')
  pdf.save(`${namaBerkas}.pdf`)
}

/**
 * Simpan PDF hasil cetak ke Google Drive sekolah (Fase 8). jalur contoh: ['2026', '10 Oktober', 'Laporan'].
 * Hasil: { nama, tautan, id_berkas_drive }
 */
export async function simpanPdfKeDrive(blob, namaBerkas, jalur) {
  const { unggahBerkas } = await import('./penghubung')
  const nama = `${String(namaBerkas).replace(/[\\/:*?"<>|]/g, '-').slice(0, 140)}.pdf`
  return unggahBerkas(new File([blob], nama, { type: 'application/pdf' }), jalur, nama)
}
