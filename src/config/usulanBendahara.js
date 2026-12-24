// Usulan / penunjukan Bendahara Dana BOS (format Dinas Pendidikan Kota Makassar):
// isian bawaan Surat Pernyataan dan pembantu pengisian dari Data Pegawai.

export const butirPernyataanAwal = (unit) => [
  `Bersedia dan sanggup untuk menjabat sebagai Bendahara Dana Bantuan Operasional Sekolah (BOS) di ${unit}.`,
  'Bersedia melaksanakan tugas dan fungsi sebagai Bendahara Dana BOS dengan penuh tanggung jawab sesuai dengan peraturan perundang-undangan yang berlaku.',
  'Tidak akan mengundurkan diri dari jabatan Bendahara Dana BOS sebelum masa jabatan berakhir, kecuali ada alasan yang mendesak dan telah disetujui oleh pihak sekolah.',
  'Pihak sekolah tidak diperkenankan mengajukan permohonan pergantian Bendahara Dana BOS ditahun berkenaan, kecuali dengan alasan Pindah Sekolah, Sakit Parah dan Meninggal Dunia.',
]

export const PENUTUP_PERNYATAAN = 'Demikian surat pernyataan ini saya buat dengan sebenar-benarnya, tanpa ada paksaan dari pihak manapun, dan siap menerima konsekuensi apabila saya melanggar pernyataan ini.'

// "Penata Muda Tingkat I" + "III/b" → "Penata Muda Tingkat I/III.b"
export function pangkatGol(p) {
  if (!p) return ''
  const gol = String(p.golongan || '').replace('/', '.')
  if (p.pangkat && gol && !String(p.pangkat).includes(gol)) return `${p.pangkat}/${gol}`
  return p.pangkat || gol || ''
}

// Jenjang jabatan fungsional guru: dari teks jabatan, atau diperkirakan dari golongan
export function jenjangDari(jabatan, golongan) {
  const m = String(jabatan || '').match(/ahli\s+(pertama|muda|madya|utama)/i)
  if (m) return `Ahli ${m[1][0].toUpperCase()}${m[1].slice(1).toLowerCase()}`
  const g = String(golongan || '').toUpperCase().replace('.', '/')
  if (/^III\/[AB]$/.test(g)) return 'Ahli Pertama'
  if (/^III\/[CD]$/.test(g)) return 'Ahli Muda'
  if (/^IV\/[ABC]$/.test(g)) return 'Ahli Madya'
  if (/^IV\/[DE]$/.test(g)) return 'Ahli Utama'
  return ''
}

const MAPEL = { BK: 'Bimbingan dan Konseling (BK)' }
// "Guru BK" + "Ahli Pertama" → "Guru Ahli Pertama – Bimbingan dan Konseling (BK)"
export function jabatanLengkap(jabatan, jenjang) {
  const j = String(jabatan || '').trim()
  const m = j.match(/^guru\s*(.*)$/i)
  if (!m || !jenjang || /ahli/i.test(j)) return j
  const mapel = m[1].trim()
  return `Guru ${jenjang}${mapel ? ' – ' + (MAPEL[mapel.toUpperCase()] || mapel) : ''}`
}

// "6285240572160" / "085240572160" → "0852 4057 2160"
export function hpLokal(n) {
  const d = String(n || '').replace(/\D/g, '').replace(/^62/, '0')
  if (!d) return ''
  return d.replace(/^(\d{4})(\d{4})(\d+)$/, '$1 $2 $3')
}

// "Ramli, S.Pd., M.Pd." → { nama: 'Ramli', gelar: 'S.Pd., M.Pd.' } (untuk Berita Acara Serah Terima)
export function pisahGelar(teks) {
  const s = String(teks || '').trim()
  const i = s.indexOf(',')
  return i > 0 ? { nama: s.slice(0, i).trim(), gelar: s.slice(i + 1).trim() } : { nama: s, gelar: '' }
}

export function samaOrang(a, b) {
  if (!a || !b) return false
  if (a.nip && b.nip) return String(a.nip).replace(/\D/g, '') === String(b.nip).replace(/\D/g, '')
  return pisahGelar(a.nama).nama.toLowerCase() === pisahGelar(b.nama).nama.toLowerCase()
}

// "UPT SPF SMP Negeri 19 Makassar" → "UPTD SPF SMP Negeri 19 Makassar" (sebutan unit kerja pada surat dinas)
export const unitKerjaDari = (profil = {}) => String(profil.nama_dokumen || 'UPT SPF SMP Negeri 19 Makassar').replace(/^UPT /, 'UPTD ')

// Isi bawaan surat permohonan (pengantar) usulan bendahara kepada Kepala Dinas Pendidikan
export function permohonanAwal({ ta, unit, guru }) {
  return {
    nomor: '', sifat: 'Penting', lampiran: '2 (dua) berkas', tujuan: 'Kepala Dinas Pendidikan Kota Makassar', tempat_tujuan: 'Makassar',
    pembuka: `Dalam rangka pengelolaan Dana Bantuan Operasional Sekolah (BOS) Tahun Anggaran ${ta}, dan sesuai Peraturan Menteri Dalam Negeri Nomor 3 Tahun 2023 tentang Pengelolaan Dana BOSP pada Pemerintah Daerah bahwa Bendahara Dana BOS ditetapkan oleh kepala daerah atas usul Kepala SKPD, dengan ini kami mengusulkan Bendahara Dana BOS pada ${unit} sebagai berikut:`,
    alasan: guru ? `Yang bersangkutan adalah guru berstatus Aparatur Sipil Negara. Usulan ini kami ajukan karena pada ${unit} tidak tersedia tenaga kependidikan nonguru berstatus ASN yang dapat ditunjuk sebagai Bendahara, sebagaimana diatur dalam Pasal 9 ayat (2) Permendagri Nomor 3 Tahun 2023.` : '',
    penutup: 'Demikian usulan ini kami sampaikan untuk dapat diproses lebih lanjut. Atas perhatian dan kerja sama Bapak/Ibu, kami ucapkan terima kasih.',
    tembusan: 'Arsip',
  }
}
