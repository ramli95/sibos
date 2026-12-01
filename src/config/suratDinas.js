// Surat Tugas, SPPD, dan Surat Tanda Terima (Administrasi) — format sekolah.
// Kode klasifikasi tata naskah: 400.3.5.08 (surat tugas), 400.3.5.13 (perjalanan dinas), 421 (umum pendidikan).
export const KODE_ST = '400.3.5.08'
export const KODE_SPPD = '400.3.5.13'
export const KODE_TT = '421'
export const AKHIRAN_NOMOR = 'UPTD.SPF.SMPN.19'
export const ROMAWI = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII']

/** "400.3.5.08/306/UPTD.SPF.SMPN.19/IX/2026" dari kode, nomor urut & tanggal */
export function susunNomor(kode, urut, tanggal) {
  if (!urut) return ''
  const d = tanggal ? new Date(`${tanggal}T00:00:00`) : new Date()
  return `${kode}/${urut}/${AKHIRAN_NOMOR}/${ROMAWI[d.getMonth()]}/${d.getFullYear()}`
}

export const ANGKUTAN = ['Kendaraan Pribadi Roda Empat', 'Kendaraan Pribadi Roda Dua', 'Kendaraan Dinas', 'Angkutan Umum', 'Pesawat Udara', 'Kapal Laut']

export const PERHATIAN_SPPD = 'Pejabat yang berwenang menerbitkan SPPD, pegawai yang melakukan perjalanan dinas, pejabat yang mengesahkan tanggal berangkat/tiba serta bendaharawan bertanggung jawab berdasarkan peraturan-peraturan keuangan negara apabila negara rugi akibat kesalahan, kelalaian dan kealpaan (angka 8 lampiran Surat Menteri Keuangan tanggal 30 April 1974 Nomor B.296/MK/1/4/1974).'

export const DOKUMEN_TANDA_TERIMA = ['BERKAS PERUBAHAN RKAS', 'BERKAS PERGESERAN RKAS', 'LAPORAN PERTANGGUNGJAWABAN DANA BOSP', 'LAPORAN REALISASI DANA BOSP', 'SPJ DANA BOSP', 'BERKAS USULAN KGB', 'DAFTAR GAJI']

export function suratTugasBaru(tanggal) {
  return {
    jenis: 'surat_tugas', tanggal, urut_st: '', nomor_st: '', kota: 'Makassar',
    dasar: { jenis: 'surat', asal: '', nomor: '', perihal: '', tanggal: '', teks: '' },
    peserta: [], untuk: '', tanggal_mulai: '', tanggal_selesai: '', waktu: '', tempat: '',
    sppd: { buat: true, urut: '', nomor: '', angkutan: 'Kendaraan Pribadi Roda Empat', berangkat: 'UPT SPF SMPN 19 Makassar', tujuan: '', tiba_di: '', pengikut: '-', anggaran: 'Anggaran Sekolah (BOS)', instansi_anggaran: 'UPT SPF SMPN 19 Makassar', mak: '', keterangan: 'Surat Perintah ini supaya dilaksanakan dengan rasa penuh tanggung jawab' },
  }
}
export function tandaTerimaBaru(tanggal, satdik) {
  return { jenis: 'tanda_terima', tanggal, dokumen: 'BERKAS PERUBAHAN RKAS', nomor_surat: '', tanggal_surat: tanggal, satdik, penerima: { nama: '', nip: '', jabatan: '', unit: 'Dinas Pendidikan', telepon: '' }, tanggal_terima: '' }
}
