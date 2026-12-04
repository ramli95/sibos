// Bahan bersama dokumen SPJ: nama sekolah, pejabat penanda tangan per tanggal dokumen, penyedia.
import { pejabatPada } from '@/services/pejabat'
import { keIso, tanggalPanjang } from './format'

const SINGKATAN = ['UPT', 'SPF', 'SMP', 'SD', 'SMA', 'SMK', 'SN', 'MTS', 'CV', 'PT', 'UD']
/** "UPT SPF SMP NEGERI 19 MAKASSAR" → "UPT SPF SMP Negeri 19 Makassar" */
export function hurufJudul(s) {
  return String(s || '').toLowerCase().split(/\s+/).map((k) => (SINGKATAN.includes(k.toUpperCase()) ? k.toUpperCase() : k.charAt(0).toUpperCase() + k.slice(1))).join(' ')
}

export const namaOrang = (p) => (p ? [p.gelar_depan, p.nama].filter(Boolean).join(' ') + (p.gelar ? `, ${p.gelar}` : '') : '')

const LABEL = { kepala_sekolah: 'Kepala Sekolah', bendahara_bosp: 'Bendahara BOSP', ketua_komite: 'Ketua Komite', pengurus_barang: 'Pengurus Barang' }

/**
 * Konteks dokumen untuk satu transaksi.
 * bahan: { profil, pejabat, cetak }
 */
export function konteks(b, bahan) {
  const profil = bahan.profil || {}
  const sekolah = {
    nama: profil.nama_dokumen || hurufJudul(profil.nama_arkas || 'UPT SPF SMP Negeri 19 Makassar'),
    alamat: profil.alamat || '', telepon: profil.telepon || '', npwp: profil.npwp || '', kota: 'Makassar',
  }
  const pakaiGambar = bahan.cetak?.tanda_tangan === 'gambar'
  const pj = (jabatan, tgl) => {
    const p = pejabatPada(bahan.pejabat || [], jabatan, tgl || keIso())
    return { jabatan: jabatanPanjang(jabatan, sekolah), nama: namaOrang(p), nip: p?.nip || '', pangkat: p?.pangkat || '', ttd: pakaiGambar ? p?.tanda_tangan : null, ada: !!p }
  }
  const r = b.rekanan || {}
  const penyedia = {
    jabatan: `${r.jabatan_pemilik || 'Pemilik'} ${r.nama_usaha || ''}`.trim(), nama: r.pemilik || r.nama_usaha || '', usaha: r.nama_usaha || '',
    alamat: r.alamat || '', telepon: r.telepon || (r.no_wa ? '+' + r.no_wa : ''), npwp: r.npwp || '',
    // Logo diambil dari data Rekanan terbaru (tidak disalin ke setiap transaksi agar data ringan)
    logo: (bahan.rekanan || []).find((x) => x.id === b.id_rekanan)?.logo || r.logo || '',
  }
  // Perantara (talangan/reimburse): orang yang menerima transfer BOSP lalu membayar rekanan — menandatangani kwitansi
  const pt = b.perantara?.ada && b.perantara.nama ? b.perantara : null
  const perantara = pt ? { nama: pt.nama, nip: pt.nip || '', jabatan: pt.jabatan || '', peran: pt.peran || '', bank: pt.bank || '', no_rekening: pt.no_rekening || '', rekanan: r.nama_usaha || '' } : null
  const pemeriksa = b.pemeriksa ? { jabatan: b.pemeriksa.jabatan || 'Pemeriksa Barang', nama: namaOrang(b.pemeriksa), nip: b.pemeriksa.nip || '' } : null
  return {
    sekolah, penyedia, perantara, pemeriksa, pakaiGambar, kodeSampul: bahan.cetak?.kode_sampul || 'rekening',
    ks: (t) => pj('kepala_sekolah', t),
    bendahara: (t) => pj('bendahara_bosp', t),
    komite: (t) => pj('ketua_komite', t),
    pengurusBarang: (t) => pj('pengurus_barang', t),
    pelaksana: (t) => pj(b.pelaksana || 'kepala_sekolah', t),
    pemeriksaPada: (t) => pemeriksa || { ...pj('pengurus_barang', t), jabatan: 'Pemeriksa Barang' },
    // Penanggung jawab dokumen yang ditunjuk di popup atur dokumen: { peran: 'bendahara_bosp' | 'pengurus_barang' |
    // 'kepala_sekolah' | 'pegawai' | 'tanpa', nama, jabatan, nip, pangkat }. Kosong → bawaan (peran pejabat) atau null.
    // Kolom tanda tangan baku daftar/tanda terima: Kepala Sekolah selalu "Mengetahui"; penanggung jawab (bila ada) di kanan
    kolomPj: (t, orang, atas = 'Penanggung Jawab,') => {
      const ks = { atas: 'Mengetahui,', ...pj('kepala_sekolah', t) }
      const tg = `${sekolah.kota}, ${tanggalPanjang(t)}`
      return orang ? [ks, { tanggal: tg, atas, ...orang }] : [{}, { tanggal: tg, ...ks }]
    },
    penanggungJawab: (x, t, bawaan = '') => {
      if (x?.peran === 'pegawai' && x.nama) return { jabatan: x.jabatan || '', nama: x.nama, nip: x.nip || '', pangkat: x.pangkat || '', ttd: null, ada: true }
      if (x?.peran === 'tanpa') return null
      const peran = x?.peran && x.peran !== 'pegawai' ? x.peran : bawaan
      return peran ? pj(peran, t) : null
    },
    tempatTanggal: (tgl, f) => `${sekolah.kota}, ${f(tgl)}`,
  }
}

function jabatanPanjang(jabatan, sekolah) {
  if (jabatan === 'kepala_sekolah') return `Kepala ${sekolah.nama}`
  return LABEL[jabatan] || jabatan
}
