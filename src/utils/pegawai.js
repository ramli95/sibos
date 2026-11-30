// Status keaktifan, instansi induk, dan pilihan data pegawai (Gelombang 2).
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

// No. 6: pegawai nonaktif tetap tercatat, tetapi tidak muncul lagi sebagai penerima setelah tanggal nonaktif
export const STATUS_AKTIF = {
  aktif: { label: 'Aktif bertugas', ikon: 'UserCheck' },
  pensiun: { label: 'Pensiun', ikon: 'Armchair' },
  meninggal: { label: 'Meninggal dunia', ikon: 'Flower2' },
  pindah: { label: 'Pindah tugas', ikon: 'ArrowRightLeft' },
  berhenti: { label: 'Berhenti / mengundurkan diri', ikon: 'UserMinus' },
}

/** Masih aktif pada tanggal tertentu ('yyyy-mm-dd'; bawaan hari ini). Nonaktif berlaku mulai tanggal_nonaktif. */
export function masihAktif(p, tanggal = iso(new Date())) {
  if (!p) return false
  const st = p.status_aktif || (p.aktif === false ? 'berhenti' : 'aktif')
  if (st === 'aktif') return true
  return !!p.tanggal_nonaktif && String(tanggal).slice(0, 10) < p.tanggal_nonaktif
}

// No. 57: guru dari instansi lain (mis. Kemenag) tetap terdata di sekolah, tetapi gajinya tidak diurus sekolah
export const INSTANSI = {
  pemkot: 'Pemerintah Kota Makassar',
  kemenag: 'Kementerian Agama (guru bantu)',
  lainnya: 'Instansi lain (diperbantukan)',
}
export const gajiDiSekolah = (p) => (p?.instansi_induk || 'pemkot') === 'pemkot'

// No. 2: pilihan Status Dapodik & jenis ASN
export const STATUS_DAPODIK = ['Terdaftar di Dapodik', 'Belum terdaftar', 'Dalam proses pengajuan', 'Tidak wajib (bukan PTK sekolah)']
export const JENIS_ASN = { PNS: ['PNS', 'CPNS'], PPPK: ['PPPK Penuh Waktu', 'PPPK Paruh Waktu'] }

// No. 4: KGB berhenti pada masa kerja golongan 32 tahun
export const MKG_MAKS = 32

/** Data yang belum lengkap (untuk pengingat WhatsApp) */
export function dataKurang(p, { rahasia = false } = {}) {
  const asn = ['PNS', 'PPPK'].includes(p.status_kepegawaian)
  const cek = [
    ['nip', 'NIP', asn], ['nuptk', 'NUPTK', true], ['tanggal_lahir', 'Tanggal lahir', true], ['jabatan', 'Jabatan', true],
    ['golongan', 'Golongan', asn], ['tmt_kgb_terakhir', 'TMT KGB terakhir', asn], ['sk_kp_nomor', 'Nomor SK pangkat terakhir', asn],
    ['sk_kgb_nomor', 'Nomor SK KGB terakhir', asn], ['status_dapodik', 'Status Dapodik', true], ['no_wa', 'Nomor WhatsApp', true],
    ['nik', 'NIK', rahasia], ['npwp', 'NPWP', rahasia], ['status_kawin', 'Status kawin', rahasia], ['no_rekening', 'Nomor rekening', rahasia],
    ['berkas_kp', 'Berkas SK pangkat terakhir (PDF)', rahasia && asn], ['berkas_kgb', 'Berkas SK KGB terakhir (PDF)', rahasia && asn],
  ]
  return cek.filter(([k, , wajib]) => wajib && (p[k] === '' || p[k] == null || (typeof p[k] === 'object' && !p[k]?.tautan))).map(([, l]) => l)
}
