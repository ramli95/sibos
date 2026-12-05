// Dokumen pendukung SPJ yang isinya diatur per transaksi (f.pendukung[kunci]) — surat dasar kegiatan, surat tugas/SPPD,
// TOR, RAB, SPK, berita acara & laporan. Nilai awal diambil dari data transaksi agar bendahara tinggal memeriksa.
import { suratTugasBaru, undanganBaru, rekomendasiBaru, izinSiswaBaru, tandaTerimaBaru } from '@/config/suratDinas'
import { keIso } from './format'

export const KUNCI_PENDUKUNG = ['undangan', 'surat_permohonan', 'permohonan_narasumber', 'tor', 'rekomendasi', 'surat_tugas', 'izin_siswa', 'rab', 'perjanjian_kerja', 'ba_pemeriksaan', 'rekap_absensi', 'ba_kegiatan', 'laporan_kegiatan', 'tanda_terima_berkas']

// Kelompok ceklis "Dokumen Pendukung"
export const KELOMPOK_PENDUKUNG = [
  { judul: 'Dasar kegiatan & surat', ikon: 'Mails', kunci: ['undangan', 'surat_permohonan', 'permohonan_narasumber', 'tor', 'rekomendasi', 'surat_tugas', 'izin_siswa', 'surat_kuasa'] },
  { judul: 'Pekerjaan & pengadaan', ikon: 'Hammer', kunci: ['rab', 'perjanjian_kerja', 'ba_pemeriksaan'] },
  { judul: 'Kehadiran & penerimaan', ikon: 'Users', kunci: ['daftar_hadir', 'penerima_konsumsi', 'rekap_absensi', 'tanda_terima_orang', 'tanda_terima_barang'] },
  { judul: 'Pelaksanaan & laporan', ikon: 'NotebookPen', kunci: ['foto', 'notulen', 'berita_acara_rapat', 'ba_kegiatan', 'laporan_kegiatan', 'tanda_terima_berkas'] },
]

const tglKeg = (f) => f.tgl_kegiatan || f.tgl_pesanan || f.tgl_terima || keIso()
const orangDari = (p) => ({ nama: p.nama || '', nip: p.nip || '', pangkat: p.pangkat || '', golongan: p.golongan || '', jabatan: p.jabatan || '' })

/** Isi awal dokumen pendukung dari data transaksi (f = formulir belanja/honor) */
export function isiAwalPendukung(kunci, f, { profil = {}, kepsek = null } = {}) {
  const tg = tglKeg(f)
  const nama = f.nama_pekerjaan || ''
  const penerima = (f.penerima || []).filter((p) => p.nama)
  switch (kunci) {
    case 'surat_tugas': {
      const s = suratTugasBaru(tg)
      return { ...s, untuk: nama ? `Mengikuti ${nama}` : '', tanggal_mulai: tg, tempat: f.tempat || '', peserta: penerima.map(orangDari), sppd: { ...s.sppd, buat: false, tujuan: f.tempat || '' } }
    }
    case 'undangan': return { ...undanganBaru(tg), acara: nama || 'Rapat', perihal: `Undangan ${nama || 'Rapat'}`.slice(0, 120), tempat: f.tempat || profil.nama_dokumen || '' }
    case 'rekomendasi': return { ...rekomendasiBaru(tg), untuk: nama ? `mengikuti ${nama}` : '', tempat: f.tempat || '', peserta: penerima.map(orangDari) }
    case 'izin_siswa': return { ...izinSiswaBaru(tg), untuk: nama ? `mengikuti ${nama}` : '', tempat: f.tempat || '' }
    case 'tanda_terima_berkas': return tandaTerimaBaru(tg, profil.nama_dokumen || profil.nama_arkas || '')
    case 'surat_permohonan': return { nomor: '', tanggal: tg, lampiran: '-', perihal: 'Permohonan', kepada: ['', 'di-', 'Tempat'], isi: '', penutup: 'Demikian permohonan ini kami sampaikan. Atas perhatian dan kerja samanya diucapkan terima kasih.' }
    case 'permohonan_narasumber': return { nomor: '', tanggal: tg, lampiran: '-', narasumber: penerima[0]?.nama || '', instansi: '', kegiatan: nama, materi: '', tanggal_mulai: tg, tanggal_selesai: '', waktu: '08.00 WITA – Selesai', tempat: f.tempat || profil.nama_dokumen || '', peran: 'Narasumber', isi: '' }
    case 'tor': return { latar: '', tujuan: '', sasaran: '', tanggal_mulai: tg, tanggal_selesai: '', tempat: f.tempat || profil.nama_dokumen || '', jadwal: [{ waktu: '', kegiatan: '', pj: '' }], pj: '', penutup: 'Demikian kerangka acuan ini dibuat sebagai pedoman pelaksanaan kegiatan.' }
    case 'rab': return { lokasi: profil.nama_dokumen || '', catatan: '', tanggal: f.tgl_pesanan || tg }
    case 'perjanjian_kerja': return { nomor: '', tanggal: f.tgl_pesanan || tg, mulai: f.tgl_pesanan || tg, selesai: f.tgl_terima || '', lingkup: nama, cara_bayar: 'Pembayaran dilakukan sekaligus setelah pekerjaan selesai 100% dan diserahterimakan, melalui transfer ke rekening Pihak Kedua.', tambahan: '' }
    case 'ba_pemeriksaan': return { nomor: '', tanggal: f.tgl_terima || tg, pemeriksa: [], hasil: 'Pekerjaan telah selesai 100% (seratus persen) dan dalam keadaan baik sesuai dengan volume dan spesifikasi.' }
    case 'rekap_absensi': {
      const d = new Date(`${tg}T00:00:00`)
      return { bulan: d.getMonth(), tahun: d.getFullYear(), hari_kerja: 6, data: penerima.map((p) => ({ nama: p.nama, jabatan: p.jabatan || '', h: '', s: 0, i: 0, a: 0 })) }
    }
    case 'ba_kegiatan': return { jenis: 'Kegiatan', nomor: '', penyelenggara: '', tanggal_mulai: tg, tanggal_selesai: '', tempat: f.tempat || '', jumlah_peserta: '', hasil: '' }
    case 'laporan_kegiatan': return { jenis: 'Laporan Hasil Kegiatan', dasar: '', tujuan: '', tanggal_mulai: tg, tanggal_selesai: '', tempat: f.tempat || '', hasil: '', saran: '', pelapor: { nama: '', nip: '', jabatan: '' }, siswa: { nama: '', kelas: '', ortu: '', alamat: '' } }
    default: return {}
  }
}
export const JENIS_LAPORAN = ['Laporan Hasil Kegiatan', 'Laporan Perjalanan Dinas', 'Berita Acara Home Visit', 'Laporan Pengembangan Diri']
export const JENIS_BA_KEGIATAN = ['Kegiatan', 'Pelatihan', 'Lomba', 'Workshop', 'Bimbingan Teknis', 'Ujian']

// Panduan Urutan Dokumen SPJ BOS (Non-SIPLah): kelompok transaksi → dokumen pendukung yang dicentang otomatis
export const PANDUAN_SPJ = [
  { kunci: 'perjalanan', judul: '1. Transpor perjalanan dinas (rapat dinas, berkas, home visit)', dokumen: ['undangan', 'rekomendasi', 'surat_tugas', 'izin_siswa', 'daftar_hadir', 'foto', 'laporan_kegiatan', 'tanda_terima_berkas'], arsip: ['undangan', 'bukti_perjalanan'] },
  { kunci: 'pendaftaran', judul: '2. Biaya pendaftaran pelatihan/bimtek/lomba', dokumen: ['rekomendasi', 'surat_tugas', 'izin_siswa', 'daftar_hadir', 'foto', 'ba_kegiatan', 'laporan_kegiatan'], arsip: ['undangan', 'brosur', 'rekomendasi_dinas', 'kwitansi_luar', 'sertifikat'] },
  { kunci: 'narasumber', judul: '3. Honor pemateri/narasumber/fasilitator', dokumen: ['permohonan_narasumber', 'daftar_hadir', 'foto', 'ba_kegiatan', 'penerimaan_honor', 'biodata'], arsip: ['surat_tugas', 'materi', 'ktp_npwp', 'e_billing', 'bukti_setor'] },
  { kunci: 'panitia', judul: '4. Transpor/honor panitia & petugas ujian', dokumen: ['tor', 'surat_tugas', 'daftar_hadir', 'foto', 'ba_kegiatan', 'penerimaan_honor', 'laporan_kegiatan'], arsip: ['sk_panitia', 'e_billing', 'bukti_setor'] },
  { kunci: 'tukang', judul: '5. Upah tukang (pemeliharaan ringan)', dokumen: ['rab', 'perjanjian_kerja', 'hadir_pekanan', 'foto', 'ba_pemeriksaan', 'penerimaan_honor'], arsip: ['ktp_npwp'] },
  { kunci: 'konsumsi', judul: '6. Belanja konsumsi', dokumen: ['undangan', 'daftar_hadir', 'penerima_konsumsi', 'foto', 'berita_acara_rapat', 'notulen'], arsip: ['nota_asli', 'e_billing', 'bukti_setor'] },
  { kunci: 'sewa_mobil', judul: '7. Sewa mobil/kendaraan', dokumen: ['surat_tugas', 'rekomendasi', 'izin_siswa', 'perjanjian_kerja', 'foto', 'tanda_terima_orang'], arsip: ['stnk', 'nota_asli', 'e_billing', 'bukti_setor'] },
  { kunci: 'barjas', judul: '8. Pengadaan barang & jasa umum / servis', dokumen: ['ba_pemeriksaan', 'foto'], arsip: ['nota_asli', 'e_billing', 'bukti_setor'] },
  { kunci: 'distribusi', judul: '9. Barang distribusi kelas (map/kertas rapor)', dokumen: ['ba_pemeriksaan', 'foto', 'tanda_terima_barang'], arsip: ['nota_asli', 'e_billing', 'bukti_setor'] },
  { kunci: 'modal', judul: '10. Belanja modal & aset tetap', dokumen: ['pembandingan', 'ba_pemeriksaan', 'foto', 'tanda_terima_barang'], arsip: ['garansi', 'nota_asli', 'kib', 'e_billing', 'bukti_setor'] },
  { kunci: 'gaji', judul: '11. Honor rutin bulanan GTT & PTT', dokumen: ['rekap_absensi', 'penerimaan_honor'], arsip: ['sk_pengangkatan', 'absensi', 'e_billing', 'bukti_setor'] },
  { kunci: 'langganan', judul: '12. Langganan daya, jasa, kebersihan & media', dokumen: ['surat_permohonan'], arsip: ['tagihan', 'struk_ppob'] },
  { kunci: 'sewa_acara', judul: '13. Sewa perlengkapan & jasa pendukung acara/seni', dokumen: ['tor', 'surat_tugas', 'izin_siswa', 'daftar_hadir', 'foto', 'ba_kegiatan'], arsip: ['ktp_npwp', 'nota_asli', 'e_billing', 'bukti_setor'] },
  { kunci: 'cetak', judul: '14. Jasa cetak, penggandaan & media info', dokumen: ['ba_pemeriksaan', 'foto', 'tanda_terima_barang'], arsip: ['nota_asli', 'e_billing', 'bukti_setor'] },
]

// Keterangan singkat di ceklis Dokumen Pendukung
export const KET_PENDUKUNG = {
  undangan: 'Undangan rapat/kegiatan dari Kepala Sekolah',
  surat_permohonan: 'Pasang baru/tambah daya, peminjaman, dsb.',
  permohonan_narasumber: 'Untuk honor narasumber/fasilitator',
  tor: 'Kerangka acuan, jadwal kegiatan/ujian & RAB',
  rekomendasi: 'Rekomendasi guru/siswa mengikuti kegiatan',
  surat_tugas: 'Surat tugas guru, bisa sekaligus SPPD per orang',
  izin_siswa: 'Bila kegiatan melibatkan siswa',
  surat_kuasa: 'Bendahara memberi kuasa kepada perantara',
  rab: 'Estimasi biaya pekerjaan dari rekanan/tukang',
  perjanjian_kerja: 'Borongan tukang / sewa kendaraan / jasa',
  ba_pemeriksaan: 'Pemeriksaan & serah terima pekerjaan/barang (non-SIPLah)',
  rekap_absensi: 'Rekap kehadiran bulanan GTT/PTT',
  ba_kegiatan: 'Pelaksanaan pelatihan, lomba, ujian',
  laporan_kegiatan: 'Laporan hasil kegiatan, perjalanan dinas, home visit',
  tanda_terima_berkas: 'Bukti penyerahan berkas ke Dinas/instansi',
}
