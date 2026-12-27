// RKAS: versi (murni / pergeseran / perubahan), uraian per SNP, pergeseran, dan Standar Harga.
//
// Susunan Firestore
//   rkas/{idVersi}                     → ringkasan versi (tahun, jenis, total, tahap, berlaku, …)
//   rkas/{idVersi}/bagian/{snp}        → { snp, butir: [uraian…] } — satu dokumen per SNP (≤ 1 MB, hemat baca)
//   rkas_pergeseran/{id}               → catatan setiap pergeseran (sebelum/sesudah)
//   standar_harga/{id}                 → katalog harga satuan
// Semua angka uang disimpan sebagai bilangan bulat rupiah.
import { keIso } from '@/utils/format'
import {
  collection, doc, getDoc, getDocs, writeBatch, serverTimestamp, query, where, orderBy,
} from '@/services/basisdata'
import { db, auth, modePratinjau } from './supabase'
import { muatReferensi, simpanReferensi } from './referensi'
import { kategoriRekening, pecahKode } from '@/utils/arkas'
import { NAMA_REKENING } from '@/config/rekening'
import { susunUsulanHarga, itemDariUsulan } from '@/utils/hargaRkas'

export const JENIS_VERSI = {
  murni: { nama: 'Murni', ikon: 'FileCheck', warna: 'from-sky-400 to-blue-600', lencana: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300' },
  pergeseran: { nama: 'Pergeseran', ikon: 'ArrowRightLeft', warna: 'from-amber-400 to-orange-500', lencana: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300' },
  perubahan: { nama: 'Perubahan', ikon: 'FilePen', warna: 'from-emerald-400 to-teal-600', lencana: 'bg-biru/10 text-biru dark:bg-blue-400/15 dark:text-blue-300' },
}

const jumlahkan = (arr, f) => arr.reduce((s, x) => s + (Number(f(x)) || 0), 0)
const idAcak = () => Math.random().toString(36).slice(2, 10)
const perangkat = () => navigator.userAgent.slice(0, 160)

function log(b, aksi, keterangan, koleksi, id, sebelum = null, sesudah = null) {
  b.set(doc(collection(db, 'log_aktivitas')), {
    uid: auth.currentUser.uid, aksi, keterangan, koleksi, id_dokumen: id, sebelum, sesudah, waktu: serverTimestamp(), perangkat: perangkat(),
  })
}

/** Lengkapi satu uraian: kode turunan, kategori, jumlah = volume × harga, tahap dari bulan */
export function rapikanUraian(u) {
  const { snp, komponen } = pecahKode(u.kode_kegiatan)
  const bulan = Array.isArray(u.bulan) && u.bulan.length === 12 ? u.bulan.map((n) => Math.round(Number(n) || 0)) : null
  const jumlah = Math.round(Number(u.jumlah ?? (Number(u.volume) || 0) * (Number(u.harga) || 0)))
  return {
    id: u.id || idAcak(),
    no: u.no ?? null,
    kode_kegiatan: u.kode_kegiatan,
    snp, komponen,
    kode_rekening: u.kode_rekening,
    kategori: u.kategori || kategoriRekening(u.kode_rekening),
    uraian: String(u.uraian || '').trim(),
    volume: Number(u.volume) || 0,
    satuan: String(u.satuan || '').trim(),
    harga: Math.round(Number(u.harga) || 0),
    jumlah,
    tahap1: bulan ? jumlahkan(bulan.slice(0, 6), (x) => x) : Math.round(Number(u.tahap1) || 0),
    tahap2: bulan ? jumlahkan(bulan.slice(6), (x) => x) : Math.round(Number(u.tahap2) || 0),
    bulan,
    id_harga: u.id_harga || null,
  }
}

export function ringkasVersi(uraian) {
  return {
    total: jumlahkan(uraian, (u) => u.jumlah),
    tahap1: jumlahkan(uraian, (u) => u.tahap1),
    tahap2: jumlahkan(uraian, (u) => u.tahap2),
    jumlah_uraian: uraian.length,
    ada_bulanan: uraian.length > 0 && uraian.every((u) => Array.isArray(u.bulan)),
    per_kategori: ['operasional', 'alat_mesin', 'aset_lain'].reduce((o, k) => ({ ...o, [k]: jumlahkan(uraian.filter((u) => u.kategori === k), (u) => u.jumlah) }), {}),
  }
}

/* ---------------- Baca ---------------- */

// Mode Pratinjau: draf hanya disimpan di memori (hilang saat halaman dimuat ulang) agar alurnya bisa dicoba
const drafPratinjau = []
export async function muatDaftarVersi(tahun) {
  if (modePratinjau) {
    const daftar = await (await import('./contohRkas')).versiContoh(tahun)
    const tetap = drafPratinjau.filter((d) => !d.draf && d.tahun === Number(tahun))
    return [...daftar.map((v) => (tetap.length ? { ...v, berlaku: false } : v)), ...drafPratinjau.filter((d) => d.tahun === Number(tahun)).map((d) => ({ ...d }))]
  }
  const q = tahun ? query(collection(db, 'rkas'), where('tahun', '==', Number(tahun))) : collection(db, 'rkas')
  const s = await getDocs(q)
  return s.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => String(a.tanggal_dokumen_iso || '').localeCompare(String(b.tanggal_dokumen_iso || '')))
}

const cacheUraian = new Map()
export async function muatUraian(idVersi, { segar = false } = {}) {
  if (!segar && cacheUraian.has(idVersi)) return cacheUraian.get(idVersi)
  let hasil
  if (modePratinjau) hasil = (await import('./contohRkas')).uraianContoh(idVersi)
  else {
    const s = await getDocs(collection(db, 'rkas', idVersi, 'bagian'))
    hasil = s.docs.flatMap((d) => d.data().butir || [])
  }
  hasil.sort((a, b) => (a.no ?? 1e9) - (b.no ?? 1e9) || a.kode_kegiatan.localeCompare(b.kode_kegiatan))
  cacheUraian.set(idVersi, hasil)
  return hasil
}
export const lupakanUraian = (idVersi) => (idVersi ? cacheUraian.delete(idVersi) : cacheUraian.clear())

/* ---------------- Simpan versi (impor) ---------------- */

function tulisBagian(b, idVersi, uraian) {
  const per = new Map()
  uraian.forEach((u) => per.set(u.snp, [...(per.get(u.snp) || []), u]))
  for (const [snp, butir] of per) b.set(doc(db, 'rkas', idVersi, 'bagian', snp || 'lain'), { snp, butir })
  return [...per.keys()]
}

/**
 * Simpan RKAS hasil impor sebagai versi baru (atau timpa versi yang ada).
 * meta: { tahun, nama, jenis, tanggal_dokumen, tanggal_dokumen_iso, pagu, berlaku, sumber }
 */
export async function simpanVersi({ id, meta, uraian, induk = [], namaBerkas }) {
  const butir = uraian.map(rapikanUraian)
  const ringkas = ringkasVersi(butir)
  const ref = id ? doc(db, 'rkas', id) : doc(collection(db, 'rkas'))
  // Bersihkan bagian lama (bila menimpa)
  if (id) {
    const lama = await getDocs(collection(db, 'rkas', id, 'bagian'))
    if (!lama.empty) { const bh = writeBatch(db); lama.docs.forEach((d) => bh.delete(d.ref)); await bh.commit() }
  }
  const b = writeBatch(db)
  const snp = tulisBagian(b, ref.id, butir)
  if (meta.berlaku) {
    const semua = await getDocs(query(collection(db, 'rkas'), where('tahun', '==', Number(meta.tahun))))
    semua.docs.filter((d) => d.id !== ref.id && d.data().berlaku).forEach((d) => b.update(d.ref, { berlaku: false }))
  }
  b.set(ref, {
    ...meta, tahun: Number(meta.tahun), ...ringkas, snp, harga_disinkron: null,
    diperbarui: serverTimestamp(), diperbarui_oleh: auth.currentUser.uid, ...(id ? {} : { dibuat: serverTimestamp() }),
  }, { merge: true })
  log(b, 'impor', `Impor RKAS ${meta.tahun} versi ${meta.nama} dari "${namaBerkas || '-'}": ${butir.length} uraian, total Rp ${ringkas.total.toLocaleString('id-ID')}`,
    'rkas', ref.id, null, { total: ringkas.total, tahap1: ringkas.tahap1, tahap2: ringkas.tahap2, jumlah_uraian: butir.length })
  await b.commit()
  lupakanUraian(ref.id)
  await isiReferensiArkas(induk, butir)
  return ref.id
}

/** Tambahkan kode kegiatan & rekening ARKAS yang belum ada di tabel referensi */
async function isiReferensiArkas(induk, uraian) {
  const [keg, rek] = await Promise.all([muatReferensi('kegiatan_arkas', { segar: true }), muatReferensi('rekening_arkas', { segar: true })])
  const kegBaru = [...keg.butir]
  let nKeg = 0, nRek = 0
  for (const r of induk) {
    const ada = kegBaru.find((k) => k.kode === r.kode)
    const { snp, komponen } = pecahKode(r.kode)
    if (!ada) { kegBaru.push({ kode: r.kode, nama: r.nama, snp, komponen: r.tingkat >= 2 ? komponen : '', tingkat: r.tingkat }); nKeg++ }
    else if (!ada.nama && r.nama) ada.nama = r.nama
  }
  kegBaru.sort((a, b) => a.kode.localeCompare(b.kode, 'id', { numeric: true }))
  const rekBaru = [...rek.butir]
  for (const u of uraian) {
    if (!rekBaru.find((k) => k.kode === u.kode_rekening)) { rekBaru.push({ kode: u.kode_rekening, nama: NAMA_REKENING[u.kode_rekening] || '', kategori: u.kategori }); nRek++ }
  }
  rekBaru.sort((a, b) => a.kode.localeCompare(b.kode, 'id', { numeric: true }))
  if (nKeg) await simpanReferensi('kegiatan_arkas', kegBaru, `Menambah ${nKeg} kode kegiatan ARKAS dari impor RKAS`)
  if (nRek) await simpanReferensi('rekening_arkas', rekBaru, `Menambah ${nRek} kode rekening ARKAS dari impor RKAS`)
  return { nKeg, nRek }
}

export async function jadikanBerlaku(versi, semua) {
  const b = writeBatch(db)
  semua.filter((v) => v.tahun === versi.tahun && v.berlaku && v.id !== versi.id).forEach((v) => b.update(doc(db, 'rkas', v.id), { berlaku: false }))
  b.update(doc(db, 'rkas', versi.id), { berlaku: true, harga_disinkron: null, diperbarui: serverTimestamp(), diperbarui_oleh: auth.currentUser.uid })
  log(b, 'ubah', `Menetapkan RKAS ${versi.tahun} versi ${versi.nama} sebagai versi berlaku`, 'rkas', versi.id)
  await b.commit()
}

export async function hapusVersi(versi) {
  const bagian = await getDocs(collection(db, 'rkas', versi.id, 'bagian'))
  const b = writeBatch(db)
  bagian.docs.forEach((d) => b.delete(d.ref))
  b.delete(doc(db, 'rkas', versi.id))
  log(b, 'hapus', `Menghapus RKAS ${versi.tahun} versi ${versi.nama} (total Rp ${Number(versi.total || 0).toLocaleString('id-ID')})`, 'rkas', versi.id)
  await b.commit()
  lupakanUraian(versi.id)
}

/* ---------------- Draf pergeseran / perubahan (seperti ARKAS) ---------------- */

/**
 * Membuat draf pergeseran/perubahan: salinan versi sumber (biasanya versi berlaku) yang bisa diedit
 * per uraian lewat pop-up "Isi Detail Anggaran". Draf tidak dipakai belanja/laporan sampai ditetapkan berlaku.
 */
export async function buatDraf(sumber, uraianSumber, { jenis, nama, tahun: tahunTujuan = null }) {
  // tahunTujuan: salin RKAS ke tahun anggaran baru sebagai rancangan (Fase 7, pergantian tahun)
  if (tahunTujuan) sumber = { ...sumber, tahun: Number(tahunTujuan), pagu: 0 }
  if (modePratinjau) {
    const id = `draf-pratinjau-${drafPratinjau.length + 1}`
    const butir = uraianSumber.map((u) => rapikanUraian({ ...u }))
    const ringkas = ringkasVersi(butir)
    drafPratinjau.push({ id, tahun: sumber.tahun, nama, jenis, draf: true, berlaku: false, pagu: sumber.pagu || ringkas.total, id_sumber: sumber.id, nama_sumber: sumber.nama,
      tanggal_dokumen_iso: keIso(), ringkas_sumber: { total: ringkas.total, per_kategori: ringkas.per_kategori }, ...ringkas })
    cacheUraian.set(id, butir)
    return id
  }
  const ref = doc(collection(db, 'rkas'))
  const butir = uraianSumber.map((u) => rapikanUraian({ ...u }))
  const ringkas = ringkasVersi(butir)
  const b = writeBatch(db)
  tulisBagian(b, ref.id, butir)
  b.set(ref, {
    tahun: sumber.tahun, nama, jenis, draf: true, berlaku: false, pagu: sumber.pagu || ringkas.total, id_sumber: sumber.id, nama_sumber: sumber.nama,
    tanggal_dokumen: '', tanggal_dokumen_iso: keIso(), sumber: 'draf SIBOS',
    ringkas_sumber: { total: ringkas.total, per_kategori: ringkas.per_kategori },
    ...ringkas, snp: [...new Set(butir.map((u) => u.snp))],
    dibuat: serverTimestamp(), diperbarui: serverTimestamp(), diperbarui_oleh: auth.currentUser.uid,
  })
  log(b, 'tambah', `Membuat draf ${JENIS_VERSI[jenis]?.nama || jenis} RKAS ${sumber.tahun} "${nama}" dari versi ${sumber.nama}${tahunTujuan ? ' (salinan tahun sebelumnya)' : ''}`, 'rkas', ref.id)
  await b.commit()
  cacheUraian.set(ref.id, butir)
  return ref.id
}

/**
 * Menyimpan perubahan satu uraian pada draf (tambah / ubah / hapus).
 * lama: uraian sebelum diubah (null = baru); baru: uraian sesudah (null = hapus).
 */
export async function simpanUraianDraf(versi, semua, lama, baru) {
  if (!versi?.draf) throw new Error('Hanya draf pergeseran/perubahan yang bisa diubah. Buat draf dulu di tab Pergeseran.')
  const peta = new Map(semua.map((u) => [u.id, u]))
  if (lama) peta.delete(lama.id)
  const rapi = baru ? rapikanUraian({ ...baru, id: lama?.id || baru.id }) : null
  if (rapi) peta.set(rapi.id, rapi)
  const hasil = [...peta.values()]
  const snp = new Set([lama?.snp, rapi?.snp].filter(Boolean))
  if (modePratinjau) {
    hasil.sort((a, c) => (a.no ?? 1e9) - (c.no ?? 1e9) || a.kode_kegiatan.localeCompare(c.kode_kegiatan))
    cacheUraian.set(versi.id, hasil)
    const d = drafPratinjau.find((x) => x.id === versi.id); if (d) Object.assign(d, ringkasVersi(hasil))
    return hasil
  }
  const b = writeBatch(db)
  for (const x of snp) {
    const butir = hasil.filter((u) => u.snp === x)
    if (butir.length) b.set(doc(db, 'rkas', versi.id, 'bagian', x), { snp: x, butir })
    else b.delete(doc(db, 'rkas', versi.id, 'bagian', x))
  }
  b.update(doc(db, 'rkas', versi.id), { ...ringkasVersi(hasil), snp: [...new Set(hasil.map((u) => u.snp))], diperbarui: serverTimestamp(), diperbarui_oleh: auth.currentUser.uid })
  const ket = !rapi ? `menghapus "${lama.uraian}"` : !lama ? `menambah "${rapi.uraian}" Rp ${rapi.jumlah.toLocaleString('id-ID')}` : `mengubah "${rapi.uraian}" Rp ${lama.jumlah.toLocaleString('id-ID')} → Rp ${rapi.jumlah.toLocaleString('id-ID')}`
  log(b, 'ubah', `Draf ${versi.nama}: ${ket}`, 'rkas', versi.id)
  await b.commit()
  hasil.sort((a, c) => (a.no ?? 1e9) - (c.no ?? 1e9) || a.kode_kegiatan.localeCompare(c.kode_kegiatan))
  cacheUraian.set(versi.id, hasil)
  return hasil
}

/** Draf selesai: sudah disahkan di ARKAS → bukan draf lagi dan menjadi versi berlaku */
export async function tetapkanDraf(versi, semuaVersi, { tanggal } = {}) {
  if (modePratinjau) { drafPratinjau.forEach((d) => { d.berlaku = d.id === versi.id; if (d.id === versi.id) d.draf = false }); return }
  const b = writeBatch(db)
  semuaVersi.filter((v) => v.tahun === versi.tahun && v.berlaku && v.id !== versi.id).forEach((v) => b.update(doc(db, 'rkas', v.id), { berlaku: false }))
  b.update(doc(db, 'rkas', versi.id), { draf: false, berlaku: true, harga_disinkron: null, tanggal_dokumen_iso: tanggal || keIso(), diperbarui: serverTimestamp(), diperbarui_oleh: auth.currentUser.uid })
  log(b, 'ubah', `Menetapkan draf ${versi.nama} sebagai RKAS berlaku (sudah disahkan di ARKAS)`, 'rkas', versi.id)
  await b.commit()
}

/* ---------------- Pergeseran ---------------- */

export async function muatPergeseran(idVersi) {
  if (modePratinjau) return []
  const s = await getDocs(query(collection(db, 'rkas_pergeseran'), where('id_versi', '==', idVersi)))
  return s.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => (b.waktu?.seconds || 0) - (a.waktu?.seconds || 0))
}

/* ---------------- Standar Harga ---------------- */

const KOLOM_HARGA = ['kode_item', 'kelompok', 'nama_item', 'spesifikasi', 'satuan', 'harga', 'jenis', 'kode_rekening', 'kategori', 'pajak_bawaan', 'tahun', 'aktif', 'sumber', 'sumber_ssh', 'kode_ssh', 'uraian_ssh', 'harga_ssh']

export async function muatStandarHarga() {
  if (modePratinjau) return (await import('./contohRkas')).hargaContoh()
  const s = await getDocs(query(collection(db, 'standar_harga'), orderBy('nama_item')))
  return s.docs.map((d) => ({ id: d.id, ...d.data() }))
}

const ambilHarga = (x) => Object.fromEntries(KOLOM_HARGA.map((k) => [k, x[k] ?? (k === 'aktif' ? true : k === 'harga' || k === 'tahun' || k === 'harga_ssh' ? 0 : '')]))

export async function simpanHarga(id, data, sebelum) {
  const ref = id ? doc(db, 'standar_harga', id) : doc(collection(db, 'standar_harga'))
  const isi = ambilHarga(data)
  isi.harga = Math.round(Number(isi.harga) || 0)
  isi.tahun = Number(isi.tahun) || new Date().getFullYear()
  const riwayat = [...(sebelum?.riwayat || [])]
  if (!sebelum || sebelum.harga !== isi.harga || sebelum.tahun !== isi.tahun) riwayat.push({ tahun: isi.tahun, harga: isi.harga, tanggal: keIso() })
  const b = writeBatch(db)
  b.set(ref, { ...isi, riwayat, diperbarui: serverTimestamp(), diperbarui_oleh: auth.currentUser.uid }, { merge: true })
  const ubah = sebelum ? KOLOM_HARGA.filter((k) => String(sebelum[k] ?? '') !== String(isi[k] ?? '')) : []
  log(b, id ? 'ubah' : 'tambah', `${id ? 'Mengubah' : 'Menambah'} standar harga ${isi.nama_item}${sebelum && sebelum.harga !== isi.harga ? `: Rp ${sebelum.harga.toLocaleString('id-ID')} → Rp ${isi.harga.toLocaleString('id-ID')}` : ''}`,
    'standar_harga', ref.id, sebelum ? Object.fromEntries(ubah.map((k) => [k, sebelum[k] ?? null])) : null, Object.fromEntries(ubah.map((k) => [k, isi[k] ?? null])))
  await b.commit()
  return ref.id
}

export async function hapusHarga(h) {
  const b = writeBatch(db)
  b.delete(doc(db, 'standar_harga', h.id))
  log(b, 'hapus', `Menghapus standar harga ${h.nama_item} (Rp ${Number(h.harga).toLocaleString('id-ID')})`, 'standar_harga', h.id)
  await b.commit()
}

/** Hapus item kembar yang berlebih (hasil cariKembar) */
export async function hapusHargaKembar(daftar) {
  for (let i = 0; i < daftar.length; i += 400) {
    const b = writeBatch(db)
    daftar.slice(i, i + 400).forEach((h) => b.delete(doc(db, 'standar_harga', h.id)))
    await b.commit()
  }
  const b = writeBatch(db)
  log(b, 'hapus', `Merapikan Standar Harga: ${daftar.length} item kembar dihapus (${daftar.slice(0, 5).map((h) => h.kode_item).join(', ')}${daftar.length > 5 ? ', …' : ''})`, 'standar_harga', null, { kode: daftar.map((h) => h.kode_item) })
  await b.commit()
}

/** Simpan banyak item sekaligus (impor dari RKAS / Excel). daftar: [{ id|null, data }] */
export async function simpanHargaMassal(daftar, keterangan) {
  const PER = 400
  let tambah = 0, ubah = 0
  for (let i = 0; i < daftar.length; i += PER) {
    const b = writeBatch(db)
    daftar.slice(i, i + PER).forEach(({ id, data, sebelum }) => {
      const ref = id ? doc(db, 'standar_harga', id) : doc(collection(db, 'standar_harga'))
      const isi = ambilHarga(data)
      const riwayat = [...(sebelum?.riwayat || [])]
      if (!sebelum || sebelum.harga !== isi.harga) riwayat.push({ tahun: isi.tahun, harga: isi.harga, tanggal: keIso() })
      b.set(ref, { ...isi, riwayat, diperbarui: serverTimestamp(), diperbarui_oleh: auth.currentUser.uid }, { merge: true })
      id ? ubah++ : tambah++
    })
    await b.commit()
  }
  const b = writeBatch(db)
  log(b, 'impor', `${keterangan}: ${tambah} item baru, ${ubah} diperbarui`, 'standar_harga', null, null, { tambah, ubah })
  await b.commit()
  return { tambah, ubah }
}

/**
 * Standar Harga mengikuti RKAS berlaku: item baru ditambahkan, harga yang berubah diperbarui (harga lama tetap di riwayat).
 * Berjalan sekali per versi RKAS (ditandai harga_disinkron). Item yang diisi/diubah dari SSH tidak disentuh, item lama tidak dihapus.
 * Hasil: { tambah, ubah } atau null bila tidak ada yang perlu dikerjakan.
 */
let penyinkronHarga = null
export function sinkronHargaRkas(versi, { namaKegiatan } = {}) {
  if (modePratinjau || !versi?.id || versi.draf || !versi.berlaku || versi.harga_disinkron || (typeof navigator !== 'undefined' && navigator.onLine === false)) return Promise.resolve(null)
  penyinkronHarga ??= (async () => {
    const ref = doc(db, 'rkas', versi.id), s = await getDoc(ref)
    if (!s.exists() || s.data().harga_disinkron) return null // sudah dikerjakan di perangkat lain
    const [uraian, daftar] = await Promise.all([muatUraian(versi.id), muatStandarHarga()])
    if (!uraian.length) return null
    const baris = susunUsulanHarga(uraian, daftar, { tebak: tebakKelompok, namaKegiatan }).filter((b) => b.status === 'baru' || (b.status === 'berubah' && /^RKAS/.test(b.lama.sumber || '')))
    const r = baris.length ? await simpanHargaMassal(itemDariUsulan(baris, daftar, versi), `Standar harga mengikuti RKAS ${versi.tahun} ${versi.nama}`) : { tambah: 0, ubah: 0 }
    const b = writeBatch(db)
    b.update(ref, { harga_disinkron: serverTimestamp() })
    await b.commit()
    return r
  })().finally(() => { penyinkronHarga = null })
  return penyinkronHarga
}

/** Kelompok & jenis item ditebak dari kode rekening, nama uraian, dan satuannya (kata utuh, agar "Kartu Pelajar" tidak dianggap alat pel) */
const RE = (kata) => new RegExp(`\\b(${kata})\\b`)
const K = {
  konsumsi: RE('konsumsi|makan|snack|kudapan|nasi|kue|bosara|air (gelas|dos|mineral|minum)'), transpor: /transpor|perjalanan dinas/,
  honor: RE('honor|honorarium|narasumber|insentif|pengawas|panitia|pustakawan|pramubersih|satpam|tenaga (kebersihan|keamanan|administrasi)'),
  langganan: RE('langganan|retribusi|tagihan|surat kabar|majalah|media berita'), daftar: /^(biaya )?(pendaftaran|registrasi)|^pelatihan/, admin: RE('admin|administrasi|materai|meterai'),
  jasa: /^(jasa|sewa|service|servis|cetak|foto|fotocopy|bongkar|tambah freon|pembuatan|perubahan daya)\b|\b(tukang|pekerja|pasang|rias|pelatih|cetak|foto|jasa)\b/,
  atk: RE('kertas|map|stopmap|spidol|pulpen|bolpoin|ballpoint|stapler|staples|lakban|binder|tinta|amplop|stempel|sticky|stabilo|penghapus|penggaris|gunting|lem kertas|buku (nilai|absen|agenda|notebook|tamu)'),
  pemeliharaan: /^(perbaikan|pemeliharaan|instalasi|bahan pemeliharaan|bahan partisi|taman|urban farming|kaca jendela|besi pengaman|air kolam)/,
  bangunan: RE('semen|pasir|besi|baja|spandek|kanal|triplek|cat|gypsum|seng|baut|dinabol|keramik|tanah'),
  kebersihan: RE('sapu|pel|sabun|pembersih|kemoceng|tiss?u|kamper|sikat|obat nyamuk|kantong sampah|ember|gentong|serbet|kanebo|keset|sekop'),
  listrik: RE('lampu|kabel|baterai|stop kontak|steker|fitting'), komputer: RE('mouse|keyboard|hardisk|ram|sparepart|printer|charger'),
}
export function tebakKelompok(u) {
  const n = String(u.uraian || '').toLowerCase(), r = String(u.kode_rekening || ''), jadi = (kelompok, jenis, pajak_bawaan) => ({ kelompok, jenis, pajak_bawaan })
  if (K.konsumsi.test(n) || r.endsWith('.0052')) return jadi('Konsumsi', 'konsumsi', 'PPh 23')
  if (K.transpor.test(n) || r.startsWith('5.1.02.04')) return jadi('Transpor', 'transpor', '')
  if (K.honor.test(n) || r.endsWith('.0013') || r === '5.1.02.02.01.0003') return jadi('Honor', 'honor', 'PPh 21')
  if (K.langganan.test(n)) return jadi('Langganan', 'langganan', '')
  if (K.daftar.test(n)) return jadi('Pendaftaran', 'administrasi', '')
  if (/^(buku|eksemplar)$/.test(String(u.satuan || '').trim().toLowerCase()) || r.startsWith('5.2.05.01.01')) return jadi('Buku', 'barang', 'PPN')
  if (/^5\.2/.test(r)) return jadi('Peralatan & Mesin', 'barang', 'PPN')
  if (K.jasa.test(n) || r.startsWith('5.1.02.03')) return jadi('Jasa', 'jasa', 'PPh 23')
  if (K.admin.test(n)) return jadi('Administrasi', 'administrasi', '')
  if (r.endsWith('.0024') || r.endsWith('.0025') || K.atk.test(n)) return jadi('ATK', 'barang', 'PPN')
  if (K.pemeliharaan.test(n)) return jadi('Pemeliharaan', 'barang', 'PPN')
  if (r.endsWith('.0001') || K.bangunan.test(n)) return jadi('Bahan Bangunan', 'barang', 'PPN')
  if (r.endsWith('.0030') || K.kebersihan.test(n)) return jadi('Kebersihan', 'barang', 'PPN')
  if (r.endsWith('.0031') || K.listrik.test(n)) return jadi('Alat Listrik', 'barang', 'PPN')
  if (r.endsWith('.0029') || K.komputer.test(n)) return jadi('Bahan Komputer', 'barang', 'PPN')
  return jadi('Barang Lainnya', 'barang', 'PPN')
}

export { NAMA_REKENING }

/**
 * Lembar Kerja (Unit Kerja): rencana pendapatan per tahap/triwulan/bulan disimpan di dokumen versi RKAS.
 * rencana = { tahap: [%,%], triwulan: [%,%,%,%], bulan: [12 × %] } (persen dari pagu)
 */
export async function simpanRencanaPendapatan(versi, rencana) {
  if (modePratinjau) { versi.rencana_pendapatan = rencana; return }
  const b = writeBatch(db)
  b.update(doc(db, 'rkas', versi.id), { rencana_pendapatan: rencana, diperbarui: serverTimestamp(), diperbarui_oleh: auth.currentUser.uid })
  log(b, 'ubah', `Mengatur rencana pendapatan Lembar Kerja RKAS ${versi.tahun} ${versi.nama}`, 'rkas', versi.id)
  await b.commit()
  versi.rencana_pendapatan = rencana
}
