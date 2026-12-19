// Nama rekening belanja (Kepmendagri kodefikasi rekening APBD yang dipakai ARKAS).
// Hanya nama yang sudah dipastikan; sisanya diisi lewat Referensi → Rekening ARKAS (impor Excel dari ARKAS atau ketik manual).
export const NAMA_REKENING = {
  '5.1.02.01.01.0001': 'Belanja Bahan-Bahan Bangunan dan Konstruksi',
  '5.1.02.01.01.0012': 'Belanja Bahan-Bahan Lainnya',
  '5.1.02.01.01.0024': 'Belanja Alat/Bahan untuk Kegiatan Kantor-Alat Tulis Kantor',
  '5.1.02.01.01.0025': 'Belanja Alat/Bahan untuk Kegiatan Kantor-Kertas dan Cover',
  '5.1.02.01.01.0027': 'Belanja Alat/Bahan untuk Kegiatan Kantor-Benda Pos',
  '5.1.02.01.01.0029': 'Belanja Alat/Bahan untuk Kegiatan Kantor-Bahan Komputer',
  '5.1.02.01.01.0030': 'Belanja Alat/Bahan untuk Kegiatan Kantor-Perabot Kantor',
  '5.1.02.01.01.0031': 'Belanja Alat/Bahan untuk Kegiatan Kantor-Alat Listrik',
  '5.1.02.01.01.0036': 'Belanja Alat/Bahan untuk Kegiatan Kantor-Alat/Bahan untuk Kegiatan Kantor Lainnya',
  '5.1.02.01.01.0052': 'Belanja Makanan dan Minuman Rapat',
  '5.1.02.02.01.0003': 'Honorarium Narasumber atau Pembahas, Moderator, Pembawa Acara, dan Panitia',
  '5.1.02.02.01.0013': 'Belanja Jasa Tenaga Administrasi',
  '5.1.02.02.01.0061': 'Belanja Tagihan Listrik',
  '5.1.02.02.01.0063': 'Belanja Kawat/Faksimili/Internet/TV Berlangganan',
  '5.1.02.02.04.0355': 'Belanja Sewa Peralatan Umum',
  '5.1.02.03.02.0121': 'Belanja Pemeliharaan Alat Kantor dan Rumah Tangga-Alat Rumah Tangga-Alat Pendingin',
  '5.1.02.03.02.0405': 'Belanja Pemeliharaan Komputer-Komputer Unit-Personal Computer',
  '5.1.02.04.01.0003': 'Belanja Perjalanan Dinas Dalam Kota',
}

// Golongan rekening (tingkat objek/rincian objek) — hanya penanda kelompok saat nama rinci belum diisi, bukan nama resmi
const GOLONGAN = [
  ['5.1.02.01.01', 'Belanja Barang Pakai Habis'],
  ['5.1.02.01.02', 'Belanja Barang Tak Habis Pakai'],
  ['5.1.02.02.01', 'Belanja Jasa Kantor'],
  ['5.1.02.02.04', 'Belanja Sewa Peralatan dan Mesin'],
  ['5.1.02.03.02', 'Belanja Pemeliharaan Peralatan dan Mesin'],
  ['5.1.02.03.03', 'Belanja Pemeliharaan Gedung dan Bangunan'],
  ['5.1.02.04.01', 'Belanja Perjalanan Dinas Dalam Negeri'],
  ['5.2.02.03', 'Belanja Modal Alat Bengkel dan Alat Ukur'],
  ['5.2.02.05', 'Belanja Modal Alat Kantor dan Rumah Tangga'],
  ['5.2.02.06', 'Belanja Modal Alat Studio, Komunikasi, dan Pemancar'],
  ['5.2.02.08', 'Belanja Modal Alat Laboratorium'],
  ['5.2.02.10', 'Belanja Modal Komputer'],
  ['5.2.02', 'Belanja Modal Peralatan dan Mesin'],
  ['5.2.05', 'Belanja Modal Aset Tetap Lainnya'],
]
export const golonganRekening = (kode) => GOLONGAN.find(([k]) => String(kode || '').startsWith(k + '.'))?.[1] || ''
