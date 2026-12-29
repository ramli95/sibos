import { ref } from 'vue'
// Pengaturan cetak & data bersama untuk dokumen (profil sekolah, kop, pejabat).
import { doc, getDoc, setDoc, serverTimestamp } from '@/services/basisdata'
import { db, modePratinjau } from './supabase'
import { catatAktivitas } from './log'
import { unggahBerkas } from './penghubung'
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
const namaKota = (k = '') => String(k || 'Makassar').replace(/^(Kota|Kabupaten|Kab\.)\s+/i, '').trim() || 'Makassar'
export const kotaTtd = ref(namaKota(SEKOLAH_AWAL.kota))

export async function muatProfilSekolah() {
  if (modePratinjau) return { ...SEKOLAH_AWAL }
  const s = await getDoc(doc(db, 'sekolah', 'profil'))
  const hasil = s.exists() ? { ...SEKOLAH_AWAL, ...s.data() } : { ...SEKOLAH_AWAL }
  kotaTtd.value = namaKota(hasil.kota)
  return hasil
}

/** CSS @page untuk F4 sesuai pengaturan; dipasang di <head> saat halaman cetak dibuka. kaki: teks kiri bawah + "Halaman 1 dari n" */
export function pasangHalamanCetak(cetak, orientasi, kaki = '') {
  const m = cetak[orientasi]
  const ukuran = orientasi === 'landscape' ? '330mm 215mm' : '215mm 330mm'
  let el = document.getElementById('sibos-page')
  if (!el) { el = document.createElement('style'); el.id = 'sibos-page'; document.head.appendChild(el) }
  const huruf = 'font: 8pt "Times New Roman", Times, serif; color: #000;'
  const kotak = kaki ? ` @bottom-left { content: ${JSON.stringify(kaki)}; ${huruf} font-style: italic; width: 75%; } @bottom-right { content: "Halaman " counter(page) " dari " counter(pages); ${huruf} }` : ''
  el.textContent = `@page { size: ${ukuran}; margin: ${m.atas}cm ${m.kanan}cm ${m.bawah}cm ${m.kiri}cm;${kotak} }`
  return () => el.remove()
}

/** Elemen yang di CSS-nya pindah halaman (break-before: page) diberi kelas .halaman-baru agar pratinjau & PDF mengikutinya */
export function tandaiPindahHalaman(root) {
  if (!root) return []
  const paksa = ['page', 'always', 'left', 'right']
  return [...root.querySelectorAll('*')].filter((x) => {
    const cs = getComputedStyle(x)
    const ya = x.classList.contains('halaman-baru') || paksa.includes(cs.breakBefore) || paksa.includes(cs.pageBreakBefore)
    if (ya) x.classList.add('halaman-baru')
    return ya
  })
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
  // Jarak simulasi "lembar baru" di pratinjau tidak ikut ke PDF: .halaman-baru menjadi titik ganti halaman yang dipaksa
  el.classList.add('sedang-pdf')
  try {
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
    const atas = el.getBoundingClientRect().top
    const kotak = (x) => { const r = x.getBoundingClientRect(); return { t: r.top - atas, b: r.bottom - atas } }
    const totalPx = el.scrollHeight

    // 1) Ganti halaman yang dipaksa (lampiran/telaah mulai di lembar baru)
    const paksa = tandaiPindahHalaman(el).map((x) => Math.round(kotak(x).t)).filter((t) => t > 2).sort((a, b) => a - b)
    // 2) Bagian yang tidak boleh terbelah: blok tanda tangan, baris tabel, gambar, kop.
    //    Judul bagian (dan kepala tabel) tidak boleh menjadi baris terakhir halaman → zona sampai sedikit di bawahnya.
    //    Baris tabel yang sangat tinggi (mis. "Mengingat" di SK) boleh terpotong per baris teks.
    const zona = [
      ...[...el.querySelectorAll('.ttd, .ttd-kanan, .ttd-ks, .jangan-potong, tr, img, .kop')].map((x) => ({ ...kotak(x), maks: x.classList.contains('jangan-potong') ? 0.6 : 0.3 })).filter((z) => z.b - z.t < tinggiHalamanPx * z.maks),
      ...[...el.querySelectorAll('h1, h2, h3, thead, li > b:first-child, .judul-bab')].map((x) => { const k = kotak(x); return { t: k.t, b: k.b + 3 } }),
    ]
    const sah = (p) => !zona.some((z) => z.t + 0.5 < p && p < z.b - 0.5)
    // 3) Calon titik potong: bawah setiap baris teks, baris tabel, paragraf, butir, blok, gambar; atas setiap zona
    const calon = new Set()
    const tepiAtas = new Set() // awal isi berikutnya (untuk membuang ruang kosong di puncak halaman)
    ;[...el.querySelectorAll('tr, p, li, div, table, img, h1, h2, h3, hr')].forEach((x) => { const k = kotak(x); if (k.b > k.t) { calon.add(Math.round(k.b)); tepiAtas.add(Math.round(k.t)) } })
    zona.forEach((z) => calon.add(Math.round(z.t)))
    const jalan = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
    const r = document.createRange()
    for (let n = jalan.nextNode(); n; n = jalan.nextNode()) {
      if (!n.textContent.trim()) continue
      r.selectNodeContents(n)
      for (const k of r.getClientRects()) if (k.height) { calon.add(Math.round(k.bottom - atas + 1)); tepiAtas.add(Math.floor(k.top - atas)) }
    }
    const titik = [...calon].filter(sah).sort((a, b) => a - b)
    const awalIsi = [...tepiAtas].sort((a, b) => a - b)
    // 4) Tabel berkepala: bila halaman dimulai di tengah tabel, kepala tabel digambar ulang di atasnya
    const tabel = [...el.querySelectorAll('table')].map((t) => ({ ...kotak(t), kepala: t.tHead ? kotak(t.tHead) : null })).filter((t) => t.kepala && t.kepala.b > t.kepala.t)
    const kepalaUntuk = (s) => tabel.find((t) => t.kepala.b <= s + 1 && s < t.b - 2)?.kepala || null

    let mulai = 0, ke = 0
    while (mulai < totalPx - 2) {
      const kepala = kepalaUntuk(mulai)
      const tinggiKepala = kepala ? kepala.b - kepala.t : 0
      const batas = mulai + tinggiHalamanPx - tinggiKepala
      const berikut = paksa.find((t) => t > mulai + 2)
      let akhir
      if (berikut && berikut <= batas) akhir = berikut
      else if (batas >= totalPx) akhir = totalPx
      else akhir = Math.max(...titik.filter((t) => t > mulai + 20 && t <= batas), 0) || Math.floor(batas)
      const tinggiPotong = akhir - mulai
      const potong = document.createElement('canvas')
      potong.width = kanvas.width
      potong.height = Math.ceil((tinggiPotong + tinggiKepala) * skala)
      const ctx = potong.getContext('2d')
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, 0, potong.width, potong.height)
      if (kepala) ctx.drawImage(kanvas, 0, Math.floor(kepala.t * skala), kanvas.width, Math.ceil(tinggiKepala * skala), 0, 0, kanvas.width, Math.ceil(tinggiKepala * skala))
      ctx.drawImage(kanvas, 0, Math.floor(mulai * skala), kanvas.width, Math.ceil(tinggiPotong * skala), 0, Math.round(tinggiKepala * skala), kanvas.width, Math.ceil(tinggiPotong * skala))
      if (!(pertama && ke === 0)) pdf.addPage([215, 330], orientasi)
      pdf.addImage(potong.toDataURL('image/jpeg', 0.92), 'JPEG', mm(margin.kiri), mm(margin.atas), lebarIsi, (tinggiPotong + tinggiKepala) / pxPerMm)
      // Halaman berikutnya dimulai tepat di awal isi (sisa jarak antarparagraf tidak menjadi ruang kosong di atas)
      const lanjut = akhir < totalPx && !paksa.includes(akhir) ? awalIsi.find((t) => t >= akhir) : undefined
      mulai = lanjut !== undefined && lanjut - akhir < 40 ? Math.max(akhir, lanjut) : akhir
      ke++
    }
  } finally {
    el.classList.remove('sedang-pdf')
  }
}

/** Kaki halaman PDF untuk halaman ke-`awal` s.d. terakhir: teks di kiri, "Halaman 1 dari n" di kanan */
function kakiPdf(pdf, awal, kaki, margin, orientasi) {
  if (!kaki) return
  const n = pdf.getNumberOfPages(), [lebar, tinggi] = orientasi === 'landscape' ? [330, 215] : [215, 330]
  const y = tinggi - Math.max(6, margin.bawah * 5)
  for (let h = awal; h <= n; h++) {
    pdf.setPage(h); pdf.setFontSize(8)
    pdf.setFont('times', 'italic'); pdf.text(kaki, margin.kiri * 10, y)
    pdf.setFont('times', 'normal'); pdf.text(`Halaman ${h - awal + 1} dari ${n - awal + 1}`, lebar - margin.kanan * 10, y, { align: 'right' })
  }
}

/**
 * Membuat PDF F4 dari elemen isi dokumen (huruf Times New Roman). margin dalam cm: { atas, bawah, kiri, kanan }
 */
export async function buatPdf(el, { orientasi = 'portrait', margin, namaBerkas = 'Dokumen SIBOS', kembalikan = false, kaki = '' }) {
  const { jsPDF } = await import('jspdf')
  const pdf = new jsPDF({ unit: 'mm', format: [215, 330], orientation: orientasi, compress: true })
  await tambahKePdf(pdf, el, { orientasi, margin, pertama: true })
  kakiPdf(pdf, 1, kaki, margin, orientasi)
  pdf.setProperties({ title: namaBerkas, creator: 'SIBOS' })
  if (kembalikan) return pdf.output('blob') // untuk disimpan ke Google Drive
  pdf.save(`${namaBerkas}.pdf`)
}

/**
 * PDF gabungan berisi beberapa dokumen dengan arah kertas berbeda (Paket SPJ).
 * halaman: [{ el, orientasi, kaki? }]; cetak: pengaturan cetak (margin tegak & mendatar).
 */
export async function buatPdfPaket(halaman, cetak, { namaBerkas = 'Paket SPJ', kembalikan = false } = {}) {
  const { jsPDF } = await import('jspdf')
  const awal = halaman[0]?.orientasi || 'portrait'
  const pdf = new jsPDF({ unit: 'mm', format: [215, 330], orientation: awal, compress: true })
  for (let i = 0; i < halaman.length; i++) {
    const h = halaman[i]
    const mulai = i ? pdf.getNumberOfPages() + 1 : 1
    await tambahKePdf(pdf, h.el, { orientasi: h.orientasi, margin: cetak[h.orientasi], pertama: i === 0 })
    kakiPdf(pdf, mulai, h.kaki, cetak[h.orientasi], h.orientasi)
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
  const nama = `${String(namaBerkas).replace(/[\\/:*?"<>|]/g, '-').slice(0, 140)}.pdf`
  return unggahBerkas(new File([blob], nama, { type: 'application/pdf' }), jalur, nama)
}
