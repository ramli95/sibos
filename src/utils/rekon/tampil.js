// Label, warna & ikon tampilan rekonsiliasi (dipakai semua tab menu Rekonsiliasi)
export const TINGKAT = {
  penting: { label: 'Penting', kelas: 'bg-rose-100 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300', ikon: 'CircleAlert', garis: 'border-l-rose-500' },
  periksa: { label: 'Periksa', kelas: 'bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300', ikon: 'TriangleAlert', garis: 'border-l-amber-500' },
  info: { label: 'Info', kelas: 'bg-sky-100 text-sky-700 dark:bg-sky-950/50 dark:text-sky-300', ikon: 'Info', garis: 'border-l-sky-400' },
}
export const PASANGAN = {
  'koran-arkas': { label: 'Koran ↔ ARKAS', ikon: 'ArrowRightLeft', kelas: 'text-amber-700 dark:text-amber-300' },
  'arkas-simakda': { label: 'ARKAS ↔ SIMAKDA', ikon: 'ArrowRightLeft', kelas: 'text-emerald-700 dark:text-emerald-300' },
  'arkas-rkas': { label: 'ARKAS ↔ RKAS', ikon: 'ClipboardList', kelas: 'text-violet-700 dark:text-violet-300' },
  'koran-jurnal': { label: 'Koran ↔ Catatan', ikon: 'NotebookPen', kelas: 'text-rose-700 dark:text-rose-300' },
  arkas: { label: 'Dokumen ARKAS', ikon: 'BookOpenText', kelas: 'text-amber-700 dark:text-amber-300' },
  simakda: { label: 'Dokumen SIMAKDA', ikon: 'Building2', kelas: 'text-emerald-700 dark:text-emerald-300' },
  jurnal: { label: 'Catatan manual', ikon: 'NotebookPen', kelas: 'text-rose-700 dark:text-rose-300' },
  koran: { label: 'Rekening koran', ikon: 'Landmark', kelas: 'text-sky-700 dark:text-sky-300' },
  objek: { label: 'Rincian Objek ↔ BKU', ikon: 'NotebookTabs', kelas: 'text-fuchsia-700 dark:text-fuchsia-300' },
  barang: { label: 'BHM/BHP ARKAS', ikon: 'Boxes', kelas: 'text-indigo-700 dark:text-indigo-300' },
  bmd: { label: 'Rekap BMD', ikon: 'Package', kelas: 'text-teal-700 dark:text-teal-300' },
}
export const STATUS = {
  cocok: { label: 'Cocok', kelas: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300', ikon: 'CircleCheck' },
  beda_tanggal: { label: 'Beda tanggal', kelas: 'bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300', ikon: 'CalendarDays' },
  gabungan: { label: 'Gabungan', kelas: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300', ikon: 'Link2' },
  manual: { label: 'Manual', kelas: 'bg-violet-100 text-violet-700 dark:bg-violet-950/50 dark:text-violet-300', ikon: 'Link2' },
  beda_nominal: { label: 'Beda nilai', kelas: 'bg-rose-100 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300', ikon: 'Scale' },
  hanya_a: { label: 'Hanya kiri', kelas: 'bg-rose-100 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300', ikon: 'CircleX' },
  hanya_b: { label: 'Hanya kanan', kelas: 'bg-rose-100 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300', ikon: 'CircleX' },
}
export const JUDUL_PASANG = { koranArkas: ['Rekening koran', 'BKU ARKAS'], arkasSimakda: ['BKU ARKAS', 'BKU SIMAKDA'], koranJurnal: ['Rekening koran', 'Catatan manual'] }
export const WARNA_DOK = { sky: 'from-sky-500 to-cyan-500', amber: 'from-amber-500 to-orange-500', emerald: 'from-emerald-500 to-teal-500', violet: 'from-violet-500 to-fuchsia-500', rose: 'from-rose-500 to-pink-500', teal: 'from-teal-500 to-emerald-600', indigo: 'from-indigo-500 to-blue-600', lime: 'from-lime-600 to-green-600', fuchsia: 'from-fuchsia-500 to-purple-600' }

/** Teks singkat dari sidik transaksi (lihat cocok.js → sidik) untuk daftar pasangan manual */
export function teksSidik(sd) {
  const [j, tgl, x, y] = String(sd).split('|')
  const t = tgl ? `${tgl.slice(8, 10)}-${tgl.slice(5, 7)}` : ''
  const rp = (n) => 'Rp' + Number(n || 0).toLocaleString('id-ID')
  if (j === 'k') return `Bank ${t} ${rp(y)}`
  if (j === 's') return `SIMAKDA no. ${x} ${t} ${rp(y)}`
  if (j === 'j') return `Catatan ${x} ${t} ${rp(y)}`
  return `${x} ${t} ${rp(y)}`
}
