// Master data: Pegawai & Rekanan.
// Data sensitif pegawai (NIK, NPWP pribadi, status keluarga, alamat, rekening) disimpan terpisah di
// pegawai/{id}/rahasia/data, yang hanya bisa dibaca Bendahara (lihat firestore.rules).
import {
  collection, doc, getDocs, getDocsGrup, writeBatch, serverTimestamp, query, orderBy, where,
} from '@/services/basisdata'
import { db, auth } from './supabase'
import { masihAktif } from '@/utils/pegawai'

export const KOLOM_PEGAWAI_UMUM = [
  'nip', 'nuptk', 'nama', 'gelar_depan', 'gelar', 'jenis_kelamin', 'tempat_lahir', 'tanggal_lahir',
  'golongan', 'pangkat', 'jabatan', 'status_kepegawaian', 'status_dapodik', 'sk_penugasan',
  'tmt_kgb_terakhir', 'terima_tpg', 'no_wa', 'email', 'aktif',
  // Gelombang 2: jenis ASN, SK pangkat & KGB terakhir, status nonaktif + tanggal, instansi induk, tautan akun pengguna
  'jenis_asn', 'sk_kp_nomor', 'sk_kp_tanggal', 'sk_kp_tmt', 'sk_kgb_nomor', 'sk_kgb_tanggal',
  'status_aktif', 'tanggal_nonaktif', 'ket_nonaktif', 'instansi_induk',
  // Perbaikan 4: SK penugasan honorer (tanggal, TMT, berkas) — dilampirkan pada SPJ pembayaran honor
  'sk_penugasan_tanggal', 'sk_penugasan_tmt', 'berkas_sk_penugasan',
]
export const KOLOM_PEGAWAI_RAHASIA = [
  'nik', 'npwp', 'status_kawin', 'anak', 'jiwa', 'alamat', 'bank', 'no_rekening', 'atas_nama_rekening',
  // Gelombang 2: rekening tambahan [{ bank, no_rekening, atas_nama }] & berkas SK di Drive { id_berkas_drive, tautan, nama }
  'rekening_lain', 'berkas_kp', 'berkas_kgb',
  // Perbaikan 3: keluarga (pasangan, anak tanggungan) & riwayat karier SK
  'nama_pasangan', 'anak_tanggungan', 'riwayat_sk',
]
export const KOLOM_REKANAN = [
  'nama_usaha', 'pemilik', 'jabatan_pemilik', 'alamat', 'telepon', 'no_wa', 'npwp', 'status_pkp',
  'bentuk_usaha', 'bank', 'no_rekening', 'atas_nama_rekening', 'aktif', 'suket_umkm', 'jenis_usaha', 'siplah', 'mitra_siplah', 'logo',
]

const ambil = (obj, kolom) => Object.fromEntries(kolom.map((k) => [k, obj[k] ?? (k === 'aktif' ? true : k === 'terima_tpg' || k === 'status_pkp' || k === 'suket_umkm' ? false : k === 'rekening_lain' || k === 'anak_tanggungan' || k === 'riwayat_sk' ? [] : k === 'berkas_kp' || k === 'berkas_kgb' || k === 'berkas_sk_penugasan' ? null : '')]))
const beda = (a = {}, b = {}, kolom) => kolom.filter((k) => JSON.stringify(a[k] ?? '') !== JSON.stringify(b[k] ?? ''))
const perangkat = () => navigator.userAgent.slice(0, 160)

function log(b, aksi, keterangan, koleksi, id, sebelum = null, sesudah = null) {
  b.set(doc(collection(db, 'log_aktivitas')), {
    uid: auth.currentUser.uid, aksi, keterangan, koleksi, id_dokumen: id, sebelum, sesudah, waktu: serverTimestamp(), perangkat: perangkat(),
  })
}

/* ---------------- Pegawai ---------------- */

export async function muatPegawai({ denganRahasia }) {
  const s = await getDocs(query(collection(db, 'pegawai'), orderBy('nama')))
  const daftar = s.docs.map((d) => ({ id: d.id, ...d.data() }))
  daftar.forEach((p) => {
    if (p.status_kepegawaian === 'PTT') p.status_kepegawaian = 'Honorer'
    if (!p.status_aktif) p.status_aktif = p.aktif === false ? 'berhenti' : 'aktif'
    p.aktif = masihAktif(p) // dihitung ulang setiap dimuat: nonaktif berlaku mulai tanggal_nonaktif
  })
  if (denganRahasia) {
    const rahasia = await getDocsGrup('pegawai', 'rahasia') // sekali jalan, bukan satu permintaan per pegawai
    daftar.forEach((p) => { if (rahasia.has(p.id)) Object.assign(p, ambil(rahasia.get(p.id), KOLOM_PEGAWAI_RAHASIA)) })
  }
  return daftar
}

function tulisPegawai(b, id, data, denganRahasia) {
  const ref = id ? doc(db, 'pegawai', id) : doc(collection(db, 'pegawai'))
  const umum = ambil(data, KOLOM_PEGAWAI_UMUM)
  umum.status_aktif = umum.status_aktif || (umum.aktif === false ? 'berhenti' : 'aktif')
  umum.aktif = masihAktif(umum)
  b.set(ref, { ...umum, diperbarui: serverTimestamp(), diperbarui_oleh: auth.currentUser.uid }, { merge: true })
  if (denganRahasia) b.set(doc(db, 'pegawai', ref.id, 'rahasia', 'data'), { ...ambil(data, KOLOM_PEGAWAI_RAHASIA), diperbarui: serverTimestamp() }, { merge: true })
  return ref.id
}

export async function simpanPegawai(id, data, sebelum) {
  const b = writeBatch(db)
  const idBaru = tulisPegawai(b, id, data, true)
  const ubahUmum = beda(sebelum, data, KOLOM_PEGAWAI_UMUM)
  const ubahRahasia = beda(sebelum, data, KOLOM_PEGAWAI_RAHASIA)
  // Nilai data rahasia tidak ditulis ke log (log bisa dibaca Kepala Sekolah) — hanya nama kolomnya
  log(b, id ? 'ubah' : 'tambah', `${id ? 'Mengubah' : 'Menambah'} pegawai ${data.nama}${id && (ubahUmum.length || ubahRahasia.length) ? ': ' + [...ubahUmum, ...ubahRahasia].join(', ') : ''}`,
    'pegawai', idBaru,
    id ? Object.fromEntries(ubahUmum.map((k) => [k, sebelum?.[k] ?? null])) : null,
    { ...Object.fromEntries(ubahUmum.map((k) => [k, data[k] ?? null])), ...(ubahRahasia.length ? { data_rahasia_diubah: ubahRahasia } : {}) })
  await b.commit()
  return idBaru
}

export async function hapusPegawai(p) {
  const b = writeBatch(db)
  b.delete(doc(db, 'pegawai', p.id, 'rahasia', 'data'))
  b.delete(doc(db, 'pegawai', p.id))
  log(b, 'hapus', `Menghapus pegawai ${p.nama}${p.nip ? ' (NIP ' + p.nip + ')' : ''}`, 'pegawai', p.id, ambil(p, ['nama', 'nip', 'status_kepegawaian', 'jabatan']))
  await b.commit()
}

/* ---------------- Rekanan ---------------- */

export async function muatRekanan() {
  const s = await getDocs(query(collection(db, 'rekanan'), orderBy('nama_usaha')))
  return s.docs.map((d) => ({ id: d.id, ...d.data() }))
}

function tulisRekanan(b, id, data) {
  const ref = id ? doc(db, 'rekanan', id) : doc(collection(db, 'rekanan'))
  b.set(ref, { ...ambil(data, KOLOM_REKANAN), diperbarui: serverTimestamp(), diperbarui_oleh: auth.currentUser.uid }, { merge: true })
  return ref.id
}

export async function simpanRekanan(id, data, sebelum) {
  const b = writeBatch(db)
  const idBaru = tulisRekanan(b, id, data)
  const ubah = beda(sebelum, data, KOLOM_REKANAN)
  log(b, id ? 'ubah' : 'tambah', `${id ? 'Mengubah' : 'Menambah'} rekanan ${data.nama_usaha}${id && ubah.length ? ': ' + ubah.join(', ') : ''}`, 'rekanan', idBaru,
    id ? Object.fromEntries(ubah.map((k) => [k, sebelum?.[k] ?? null])) : null, Object.fromEntries(ubah.map((k) => [k, data[k] ?? null])))
  await b.commit()
  return idBaru
}

export async function hapusRekanan(r) {
  const b = writeBatch(db)
  b.delete(doc(db, 'rekanan', r.id))
  log(b, 'hapus', `Menghapus rekanan ${r.nama_usaha}`, 'rekanan', r.id, ambil(r, ['nama_usaha', 'pemilik', 'npwp']))
  await b.commit()
}

/* ---------------- Impor massal ---------------- */

/** daftar: [{ id (null = baru), data }]. Ditulis per 200 baris (pegawai = 2 dokumen per baris). */
export async function simpanMassal(jenis, daftar, namaBerkas) {
  const PER = 200
  let tambah = 0, ubah = 0
  for (let i = 0; i < daftar.length; i += PER) {
    const b = writeBatch(db)
    daftar.slice(i, i + PER).forEach(({ id, data }) => {
      if (jenis === 'pegawai') tulisPegawai(b, id, data, true)
      else tulisRekanan(b, id, data)
      id ? ubah++ : tambah++
    })
    await b.commit()
  }
  const b = writeBatch(db)
  log(b, 'impor', `Impor ${jenis} dari "${namaBerkas}": ${tambah} baru, ${ubah} diperbarui`, jenis, null, null, { tambah, ubah })
  await b.commit()
  return { tambah, ubah }
}

/**
 * No. 16: setelah Data Pegawai diubah, pejabat yang masih menjabat (sampai kosong) dan akun pengguna
 * yang tertaut ke pegawai ini ikut diperbarui (nama, gelar, pangkat, NIP), agar dokumen & daftar selalu sama.
 */
export async function sinkronDariPegawai(id, p) {
  if (!id) return 0
  const namaGelar = [p.gelar_depan, p.nama].filter(Boolean).join(' ')
  const [pj, pg] = await Promise.all([
    getDocs(query(collection(db, 'pejabat'), where('id_pegawai', '==', id))).catch(() => ({ docs: [] })),
    getDocs(query(collection(db, 'pengguna'), where('id_pegawai', '==', id))).catch(() => ({ docs: [] })),
  ])
  const b = writeBatch(db)
  let n = 0
  pj.docs.filter((d) => !d.data().sampai).forEach((d) => {
    const x = d.data()
    const baru = { nama: namaGelar, gelar: p.gelar || '', pangkat: p.pangkat || x.pangkat || '', nip: p.nip || '' }
    if (Object.keys(baru).some((k) => (x[k] || '') !== baru[k])) { b.update(d.ref, { ...baru, diubah: serverTimestamp() }); n++ }
  })
  pg.docs.forEach((d) => {
    const x = d.data()
    const baru = { nama: namaGelar + (p.gelar ? `, ${p.gelar}` : ''), nip: p.nip || '' }
    if (x.nama !== baru.nama || (x.nip || '') !== baru.nip) { b.update(d.ref, { ...baru, diubah: serverTimestamp(), diubah_oleh: auth.currentUser.uid }); n++ }
  })
  if (n) await b.commit()
  return n
}
