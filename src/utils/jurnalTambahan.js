// Lembar tambahan Jurnal Dana BOS (Google Sheets): Realisasi RKAS, Rencana & Realisasi (Papan Informasi), Reviu SPJ,
// Rekonsiliasi (saldo per bulan, temuan, perbaikan ARKAS) dan Monev. Fungsi murni: data disiapkan composable jurnal.
import { kunciUraian, tanggalRealisasi, itemRealisasi } from './belanja'
import { rupiah } from './format'
import { NAMA_KODE_ARKAS, KODE_KOMPONEN, KOMPONEN_ARKAS } from '@/config/kodeArkas'
import { KELOMPOK_TEMUAN, STATUS_TEMUAN, PRIORITAS } from '@/config/reviuSpj'
import { KELENGKAPAN, PERIKSA, CATATAN } from '@/config/monev'
import { TINGKAT, PASANGAN } from './rekon/tampil'
import { panduanArkas, namaBulan } from './rekon/cocok'

const kolom = (daftar) => daftar.map(([judul, jenis, lebar, bungkus]) => ({ judul, jenis, lebar, bungkus: !!bungkus }))
const jml = (a, f = (x) => x) => a.reduce((s, x) => s + (Number(f(x)) || 0), 0)
const persen = (a, b) => (b ? a / b : 0)
const BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']
const lunasTahun = (belanja, tahun) => (belanja || []).filter((b) => b.status === 'lunas' && String(tanggalRealisasi(b)).startsWith(String(tahun)))

/* ---------- 📊 Realisasi RKAS: per uraian, per bulan ---------- */
export const KOLOM_REALISASI = kolom([
  ['Kode Kegiatan', 'teks', 11], ['Nama Kegiatan', 'teks', 34, true], ['Kode Rekening', 'teks', 19], ['Uraian', 'teks', 40, true],
  ['Anggaran', 'uang', 16], ['Realisasi', 'uang', 16], ['Sisa', 'uang', 16], ['% Realisasi', 'persen', 9],
  ...BULAN.map((b) => [`Realisasi ${b}`, 'uang', 13]), ['ID SIBOS', 'teks', 14],
])
export function susunRealisasiRkas({ tahun, belanja, uraian, namaKegiatan }) {
  const nama = (k) => namaKegiatan?.(k) || NAMA_KODE_ARKAS[k] || ''
  const peta = new Map()
  ;(uraian || []).forEach((u) => {
    const k = kunciUraian(u)
    if (!peta.has(k)) peta.set(k, { kode_kegiatan: u.kode_kegiatan, kode_rekening: u.kode_rekening, uraian: u.uraian, anggaran: 0, bulan: Array(12).fill(0) })
    peta.get(k).anggaran += Number(u.jumlah) || 0
  })
  lunasTahun(belanja, tahun).forEach((b) => {
    const m = Number(String(tanggalRealisasi(b)).slice(5, 7)) - 1
    ;itemRealisasi(b).forEach((i) => {
      // transaksi migrasi yang belum dirinci (tanpa kode rekening) dikumpulkan dalam satu baris berlabel jelas
      const kosong = !String(i.kode_rekening || '').replace(/[-\s]/g, '') && !String(i.kode_kegiatan || '').replace(/[-\s]/g, '')
      const k = kosong ? 'belum-dirinci' : kunciUraian(i)
      if (!peta.has(k)) peta.set(k, kosong ? { kode_kegiatan: '', kode_rekening: '-', uraian: 'Belum dirinci ke uraian RKAS (transaksi hasil migrasi)', anggaran: 0, bulan: Array(12).fill(0) } : { kode_kegiatan: i.kode_kegiatan, kode_rekening: i.kode_rekening, uraian: `${i.uraian_rkas || i.uraian || i.nama || ''} (di luar RKAS)`, anggaran: 0, bulan: Array(12).fill(0) })
      if (m >= 0 && m < 12) peta.get(k).bulan[m] += Number(i.jumlah) || 0
    })
  })
  const baris = [...peta.entries()].map(([k, x]) => {
    const real = jml(x.bulan)
    return [x.kode_kegiatan || '', nama(x.kode_kegiatan), x.kode_rekening || '', x.uraian || '', x.anggaran, real, x.anggaran - real, persen(real, x.anggaran), ...x.bulan, k]
  }).sort((a, b) => String(a[0]).localeCompare(String(b[0])) || String(a[2]).localeCompare(String(b[2])))
  const ang = jml(baris, (r) => r[4])
  const real = jml(baris, (r) => r[5])
  return {
    judul: '📊 Realisasi RKAS',
    ringkas: [[`Realisasi RKAS ${tahun}: anggaran ${rupiah(ang)}, terealisasi ${rupiah(real)} (${(persen(real, ang) * 100).toFixed(1).replace('.', ',')}%), sisa ${rupiah(ang - real)}. Realisasi = belanja lunas menurut tanggal realisasi.`]],
    kolom: KOLOM_REALISASI, baris,
  }
}

/* ---------- 📌 Rencana & Realisasi (Papan Informasi): per SNP & komponen, per tahap ---------- */
const NAMA_SNP_PAPAN = { '01': 'Pengembangan Standar Kompetensi Lulusan', '02': 'Pengembangan Standar Isi', '03': 'Pengembangan Standar Proses', '04': 'Pengembangan Pendidik dan Tenaga Kependidikan', '05': 'Pengembangan Sarana dan Prasarana Sekolah', '06': 'Standar Pengelolaan', '07': 'Pengembangan Standar Pembiayaan', '08': 'Pengembangan dan Implementasi Sistem Penilaian' }
export const KOLOM_RENCANA = kolom([
  ['Kelompok', 'teks', 11], ['Kode', 'teks', 7], ['Uraian', 'teks', 40, true],
  ['Rencana Tahap I', 'uang', 16], ['Realisasi Tahap I', 'uang', 16], ['% Tahap I', 'persen', 9],
  ['Rencana Tahap II', 'uang', 16], ['Realisasi Tahap II', 'uang', 16], ['% Tahap II', 'persen', 9],
  ['Rencana Setahun', 'uang', 17], ['Realisasi Setahun', 'uang', 17], ['% Setahun', 'persen', 9], ['Sisa', 'uang', 16], ['ID SIBOS', 'teks', 10],
])
export function susunRencanaRealisasi({ tahun, belanja, uraian }) {
  const kunci = (kode, mode) => { const p = String(kode || '').split('.'); return String((mode === 'snp' ? p[0] : p[1]) || '').padStart(2, '0') }
  const blok = (mode, daftar, namaDari) => {
    const R = {}, P = {}
    lunasTahun(belanja, tahun).forEach((b) => {
      const bl = Number(String(tanggalRealisasi(b)).slice(5, 7))
      const t = b.tahap ? Number(b.tahap) : bl && bl <= 6 ? 1 : 2
      ;itemRealisasi(b).forEach((i) => { const k = kunci(i.kode_kegiatan, mode); if (k === '00') return; (R[k] ||= [0, 0])[t === 1 ? 0 : 1] += Number(i.jumlah) || 0 })
    })
    ;(uraian || []).forEach((u) => {
      const k = kunci(u.kode_kegiatan, mode); if (k === '00') return
      const t1 = Array.isArray(u.bulan) ? jml(u.bulan.slice(0, 6)) : Number(u.tahap1) || 0
      const t2 = Array.isArray(u.bulan) ? jml(u.bulan.slice(6)) : u.tahap2 != null ? Number(u.tahap2) || 0 : (Number(u.jumlah) || 0) - t1
      ;(P[k] ||= [0, 0])[0] += t1; P[k][1] += t2
    })
    return daftar.map((k) => {
      const [r1, r2] = R[k] || [0, 0]
      const [p1, p2] = P[k] || [0, 0]
      return [mode === 'snp' ? 'SNP' : 'Komponen', k, namaDari(k), p1, r1, persen(r1, p1), p2, r2, persen(r2, p2), p1 + p2, r1 + r2, persen(r1 + r2, p1 + p2), p1 + p2 - r1 - r2, `${mode}-${k}`]
    }).filter((r) => mode === 'snp' || r[9] + r[10] > 0)
  }
  const snp = blok('snp', Object.keys(NAMA_SNP_PAPAN), (k) => NAMA_SNP_PAPAN[k])
  const komp = blok('komponen', KODE_KOMPONEN, (k) => KOMPONEN_ARKAS[k].nama)
  const tot = (r) => ['', '', `Jumlah per ${r === snp ? 'SNP' : 'komponen'}`, jml(r, (x) => x[3]), jml(r, (x) => x[4]), persen(jml(r, (x) => x[4]), jml(r, (x) => x[3])), jml(r, (x) => x[6]), jml(r, (x) => x[7]), persen(jml(r, (x) => x[7]), jml(r, (x) => x[6])), jml(r, (x) => x[9]), jml(r, (x) => x[10]), persen(jml(r, (x) => x[10]), jml(r, (x) => x[9])), jml(r, (x) => x[12]), '']
  return {
    judul: '📌 Rencana & Realisasi',
    ringkas: [[`Rencana (RKAS berlaku) dan realisasi (belanja lunas) tahun ${tahun} per Standar Nasional Pendidikan dan per komponen BOSP, seperti tabel di Papan Informasi.`]],
    kolom: KOLOM_RENCANA,
    baris: [...snp, tot(snp), ...komp, tot(komp)],
  }
}

/* ---------- 🔎 Reviu SPJ ---------- */
export const KOLOM_REVIU = kolom([
  ['No.', 'angka', 5], ['Prioritas', 'teks', 10], ['Kelompok', 'teks', 18], ['Temuan', 'teks', 40, true], ['Kondisi', 'teks', 60, true],
  ['Kriteria / Dasar', 'teks', 50, true], ['Akibat', 'teks', 36, true], ['Rekomendasi', 'teks', 50, true], ['Transaksi Terkait', 'teks', 36, true],
  ['Status Tindak Lanjut', 'teks', 18], ['Catatan Tindak Lanjut', 'teks', 36, true], ['Diperbarui', 'tanggal', 14], ['ID SIBOS', 'teks', 14],
])
export function susunReviu({ tahun, hasil, status = {} }) {
  const temuan = hasil?.temuan || []
  const baris = temuan.map((t, i) => {
    const s = status[t.id] || {}
    return [i + 1, PRIORITAS[t.prioritas]?.label || t.prioritas, KELOMPOK_TEMUAN[t.kelompok]?.judul || t.kelompok, t.judul, t.kondisi || '', t.kriteria || '', t.akibat || '',
      (t.rekomendasi || []).map((x, j) => `${j + 1}. ${x}`).join('\n'), (t.tautan || []).map((x) => x.label).slice(0, 12).join('\n'),
      STATUS_TEMUAN[s.status || 'perlu']?.label || '', s.catatan || '', String(s.waktu || '').slice(0, 10), t.id]
  })
  const terbuka = temuan.filter((t) => ['perlu', 'dijelaskan', undefined].includes(status[t.id]?.status))
  const n = (p) => terbuka.filter((t) => t.prioritas === p).length
  return {
    judul: '🔎 Reviu SPJ',
    ringkas: [[`Reviu SPJ ${tahun}: ${temuan.length} temuan, ${terbuka.length} belum tuntas (tinggi ${n('tinggi')}, sedang ${n('sedang')}, rendah ${n('rendah')}). Status tindak lanjut diubah di SIBOS → Laporan → Reviu SPJ.`]],
    kolom: KOLOM_REVIU, baris,
  }
}

/* ---------- 🔁 Rekonsiliasi, 🧩 Temuan Rekonsiliasi, 🛠 Perbaikan ARKAS ---------- */
export const KOLOM_REKON = kolom([
  ['Bulan', 'teks', 12], ['Rekening Koran', 'uang', 17], ['BKU ARKAS', 'uang', 17], ['BKU SIMAKDA (bank)', 'uang', 17], ['Pajak di SIMAKDA', 'uang', 14], ['Catatan Manual', 'uang', 16],
  ['Selisih ARKAS − Koran', 'uang', 16], ['Selisih SIMAKDA − ARKAS', 'uang', 16], ['Temuan Terbuka', 'angka', 10], ['Perbaikan Belum Selesai', 'angka', 11], ['Keterangan', 'teks', 26, true], ['ID SIBOS', 'teks', 9],
])
export const KOLOM_TEMUAN_REKON = kolom([
  ['No.', 'angka', 5], ['Tingkat', 'teks', 9], ['Pasangan', 'teks', 16], ['Kategori', 'teks', 14], ['Tanggal', 'tanggal', 14], ['Nilai', 'uang', 15],
  ['Temuan', 'teks', 60, true], ['Saran', 'teks', 50, true], ['Status', 'teks', 26, true], ['ID SIBOS', 'teks', 14],
])
export const KOLOM_PERBAIKAN = kolom([
  ['No.', 'angka', 5], ['Bulan BKU', 'teks', 11], ['Langkah', 'teks', 14], ['Tanggal di Bank', 'tanggal', 14], ['Uraian di Bank', 'teks', 40, true], ['Nilai di Bank', 'uang', 15],
  ['Bukti ARKAS', 'teks', 26, true], ['Yang Harus Dilakukan', 'teks', 60, true], ['Selesai', 'centang', 8], ['ID SIBOS', 'teks', 14],
])
const LABEL_AKSI = { tanggal: 'Ubah tanggal', admin: 'Tambah admin', nilai: 'Ubah nilai', tambah: 'Input baru', hapus: 'Periksa/hapus', pindah: 'Pindah bulan' }
const LABEL_KATEGORI = { saldo: 'Saldo akhir', admin: 'Biaya admin', tanggal: 'Beda tanggal', nominal: 'Beda nilai', tidak_ada_arkas: 'Tidak ada di ARKAS', tidak_ada_koran: 'Tidak ada di koran' }

export function susunRekonsiliasi({ tahun, hasil, selesai = [], kecuali = [] }) {
  const sel = new Set(selesai)
  const kec = new Map((kecuali || []).map((x) => [x.kunci, x]))
  const temuan = hasil?.temuan || []
  const bulanTemuan = (t) => String(t.tanggal || '').slice(0, 7)
  // Perbaikan per bulan (rekening koran & ARKAS sama-sama ada)
  const bulanPerbaikan = hasil ? (hasil.cakup?.arkas || []).filter((b) => (hasil.cakup?.koran || []).includes(b)) : []
  const perbaikan = []
  bulanPerbaikan.forEach((bl) => {
    ;(panduanArkas(hasil, bl)?.baris || []).filter((x) => x.aksi !== 'ok').forEach((x) => perbaikan.push({ bl, ...x }))
  })
  const unik = new Map(perbaikan.map((x) => [x.kunci, x]))
  const barisPerbaikan = [...unik.values()].map((x, i) => [i + 1, namaBulan(x.bl), LABEL_AKSI[x.aksi] || x.aksi, x.tglBank || '', x.uraianBank || '', x.nilaiBank || 0,
    (x.arkas || []).map((a) => [a.bukti, a.uraian].filter(Boolean).join(' — ')).join('\n'), (x.langkah || []).join('\n'), sel.has(x.kunci), x.kunci])

  const barisBulan = (hasil?.saldo || []).map((s) => {
    const terbuka = temuan.filter((t) => bulanTemuan(t) === s.bulan && !sel.has(t.kunci) && !kec.has(t.kunci)).length
    const sisaPerbaikan = [...unik.values()].filter((x) => x.bl === s.bulan && !sel.has(x.kunci)).length
    const a = s.arkas != null && s.koran != null ? s.arkas - s.koran : ''
    const b = s.simakda_bank != null && s.arkas != null ? s.simakda_bank - s.arkas : ''
    const ket = (a === '' || a === 0) && (b === '' || b === 0) ? (terbuka ? 'Saldo sama, masih ada temuan' : 'Sesuai') : 'Ada selisih saldo'
    return [namaBulan(s.bulan), s.koran ?? '', s.arkas ?? '', s.simakda_bank ?? '', s.pajak_simakda || 0, s.jurnal ?? '', a, b, terbuka, sisaPerbaikan, ket, s.bulan]
  })
  const barisTemuan = temuan.map((t, i) => {
    const st = sel.has(t.kunci) ? 'Selesai' : kec.has(t.kunci) ? `Dikecualikan${kec.get(t.kunci).alasan ? `: ${kec.get(t.kunci).alasan}` : ''}` : 'Terbuka'
    return [i + 1, TINGKAT[t.tingkat]?.label || t.tingkat, PASANGAN[t.pasangan]?.label || t.pasangan || '', LABEL_KATEGORI[t.kategori] || t.kategori || '', t.tanggal || '', t.nilai || 0, t.pesan || '', t.saran || '', st, t.kunci]
  })
  const terbuka = barisTemuan.filter((r) => r[8] === 'Terbuka').length
  const keterangan = hasil ? '' : ' Belum ada dokumen rekonsiliasi yang diunggah (SIBOS → Rekonsiliasi → Dokumen).'
  return {
    rekon: { judul: '🔁 Rekonsiliasi', ringkas: [[`Rekonsiliasi ${tahun}: saldo akhir per bulan rekening koran, BKU ARKAS dan BKU SIMAKDA.${keterangan}`]], kolom: KOLOM_REKON, baris: barisBulan },
    temuan: { judul: '🧩 Temuan Rekonsiliasi', ringkas: [[`${barisTemuan.length} temuan rekonsiliasi ${tahun}, ${terbuka} masih terbuka.`]], kolom: KOLOM_TEMUAN_REKON, baris: barisTemuan },
    perbaikan: { judul: '🛠 Perbaikan ARKAS', ringkas: [[`Langkah agar BKU ARKAS sama dengan rekening koran: ${barisPerbaikan.length} langkah, ${barisPerbaikan.filter((r) => !r[8]).length} belum selesai. Tanda selesai diubah di SIBOS → Rekonsiliasi → Perbaikan.`]], kolom: KOLOM_PERBAIKAN, baris: barisPerbaikan },
  }
}

/* ---------- 📋 Monev ---------- */
export const KOLOM_MONEV = kolom([
  ['Bagian', 'teks', 28, true], ['Kode', 'teks', 7], ['Butir', 'teks', 60, true], ['Jawaban Tahap I', 'teks', 12], ['Keterangan Tahap I', 'teks', 36, true],
  ['Jawaban Tahap II', 'teks', 12], ['Keterangan Tahap II', 'teks', 36, true], ['ID SIBOS', 'teks', 10],
])
const labelJawab = (v) => ({ ya: 'Ya', tidak: 'Tidak', ada: 'Ada', tidak_ada: 'Tidak Ada' }[v] || (v ? String(v) : ''))
export function susunMonev({ tahun, t1, t2 }) {
  const jw = (d, k, dok = false) => { const v = d?.jawab?.[k]?.jawab; return [dok && v === 'tidak' ? 'Tidak Ada' : labelJawab(v), d?.jawab?.[k]?.ket || ''] }
  const baris = [
    ...KELENGKAPAN.map((b) => ['Kelengkapan Dokumen', b.kode, b.teks, ...jw(t1, b.kode, true), ...jw(t2, b.kode, true), b.kode]),
    ...PERIKSA.flatMap((g) => g.butir.map((b) => [g.judul, b.kode, b.teks, ...jw(t1, b.kode), ...jw(t2, b.kode), b.kode])),
    ...CATATAN.map((c) => ['Catatan', '', c.judul, '', t1?.catatan?.[c.kunci] || '', '', t2?.catatan?.[c.kunci] || '', `cat-${c.kunci}`]),
    ['Berita Acara', '', 'Rekomendasi tim monev', '', t1?.bap?.rekomendasi || '', '', t2?.bap?.rekomendasi || '', 'bap-rek'],
    ['Berita Acara', '', 'Batas waktu tindak lanjut', '', t1?.bap?.batas || '', '', t2?.bap?.batas || '', 'bap-batas'],
  ]
  const isi = (d) => (d ? `tersimpan${d.tanggal ? ` (${d.tanggal})` : ''}` : 'belum diisi')
  const tidak = (d) => (d ? Object.values(d.jawab || {}).filter((x) => /^tidak/.test(x?.jawab || '')).length : 0)
  return {
    judul: '📋 Monev',
    ringkas: [[`Instrumen Monev BOSP ${tahun}: Tahap I ${isi(t1)}${t1 ? `, ${tidak(t1)} jawaban Tidak` : ''}; Tahap II ${isi(t2)}${t2 ? `, ${tidak(t2)} jawaban Tidak` : ''}. Diisi di SIBOS → Laporan → Monev.`]],
    kolom: KOLOM_MONEV, baris,
  }
}
