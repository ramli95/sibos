// Belanja & Dokumen SPJ (Fase 3).
//
// Susunan Firestore
//   belanja/{id}                    → satu transaksi (pengadaan Non-SIPLah/SIPLah atau honor/transpor)
//   belanja/{id}/foto/{idFoto}      → foto dokumentasi versi cetak (data URL ±150 KB); aslinya diarsipkan di Drive
//   penomoran/{hitung}-{tahun}      → penghitung nomor (surat, kwitansi, invoice) — ditambah lewat transaksi
//   agenda_surat/{id}               → buku agenda: setiap nomor yang terpakai (otomatis dari belanja atau manual)
//   orang_luar/{id}                 → penerima honor/transpor dari luar sekolah (narasumber, pengawas, juri)
//   sekolah/penomoran               → pola nomor (bisa diubah Bendahara)
// Uang selalu bilangan bulat rupiah; tanggal disimpan 'yyyy-mm-dd'.
import {
  collection, doc, getDoc, getDocs, query, where, writeBatch, runTransaction, serverTimestamp, setDoc, increment, orderBy,
} from '@/services/basisdata'
import { db, auth, modePratinjau } from './supabase'
import { unggahBerkas } from './penghubung'
import { idTergantikan } from '@/utils/gabungSiplah'
import { JENIS_DOK_PAJAK, PAJAK_DI_SIPLAH, jenisArsipPajak, lepasBerkasPajak, berkasSama, idBerkas, berkasSetoran } from '@/utils/dokPajak'
import { dokSetoran } from '@/config/setoranPajak'
import { POLA_NOMOR_AWAL, JENIS_NOMOR } from '@/config/belanja'
import { salin, rapikanItem, totalItem, terapkanDiskon, kategoriBelanja, statusBelanja, kelengkapan, persenLengkap, dokumenTransaksi, isiPola, perkiraanPajak, rapikanPenerima, kunciUraian } from '@/utils/belanja'
import { cadanganTautan } from '@/utils/tautRkas'
import { pecahTransaksi } from '@/utils/pecah'
import { kecilkanGambar, dataUrlKeBerkas } from '@/utils/gambar'
import { NAMA_BULAN, dariIso } from '@/utils/format'

const perangkat = () => navigator.userAgent.slice(0, 160)
const idAcak = () => Math.random().toString(36).slice(2, 11)

function log(b, aksi, keterangan, koleksi, id, sebelum = null, sesudah = null) {
  b.set(doc(collection(db, 'log_aktivitas')), {
    uid: auth.currentUser.uid, aksi, keterangan, koleksi, id_dokumen: id, sebelum, sesudah, waktu: serverTimestamp(), perangkat: perangkat(),
  })
}

/* ---------------- Mode Pratinjau (data contoh di memori) ---------------- */
let contoh = null
async function dataContoh() {
  if (!contoh) { contoh = await import('./contohBelanja'); contoh.siapkanFotoContoh() }
  return contoh
}

/* ---------------- Pola nomor ---------------- */

export async function muatPolaNomor() {
  if (modePratinjau) return { ...POLA_NOMOR_AWAL, ...((await dataContoh()).pola) }
  const s = await getDoc(doc(db, 'sekolah', 'penomoran'))
  return { ...POLA_NOMOR_AWAL, ...(s.exists() ? s.data().pola : {}) }
}

export async function simpanPolaNomor(pola) {
  if (modePratinjau) { Object.assign((await dataContoh()).pola, pola); return }
  const b = writeBatch(db)
  b.set(doc(db, 'sekolah', 'penomoran'), { pola, diperbarui: serverTimestamp() }, { merge: true })
  log(b, 'ubah', 'Mengubah pola penomoran surat/kwitansi/invoice', 'sekolah', 'penomoran', null, pola)
  await b.commit()
}

/** Penghitung terakhir per jenis (untuk Agenda Surat) */
export async function muatPenghitung(tahun) {
  if (modePratinjau) return { ...(await dataContoh()).penghitung }
  const hasil = {}
  await Promise.all(['surat', 'kwitansi', 'invoice'].map(async (h) => {
    const s = await getDoc(doc(db, 'penomoran', `${h}-${tahun}`))
    hasil[h] = s.exists() ? s.data().terakhir || 0 : 0
  }))
  return hasil
}

/* ---------------- Baca ---------------- */

export async function muatDaftarBelanja(tahun) {
  if (modePratinjau) return (await dataContoh()).daftar.filter((b) => b.tahun === Number(tahun)).map((b) => salin(b))
  const s = await getDocs(query(collection(db, 'belanja'), where('tahun', '==', Number(tahun))))
  // Kelengkapan dihitung dari isinya, bukan dari angka yang tersimpan (bisa usang, mis. bila BNU atau kaitan RKAS diisi dari halaman lain)
  return s.docs.map((d) => { const b = { id: d.id, ...d.data() }; return { ...b, persen_lengkap: persenLengkap(kelengkapan(b)) } })
}

export async function muatBelanja(id) {
  if (modePratinjau) { const b = (await dataContoh()).daftar.find((x) => x.id === id); return b ? salin(b) : null }
  const s = await getDoc(doc(db, 'belanja', id))
  return s.exists() ? { id: s.id, ...s.data() } : null
}

/* ---------------- Simpan (dengan penomoran otomatis) ---------------- */

// Tanggal yang menentukan bulan pada nomor tiap dokumen
const TANGGAL_NOMOR = {
  surat_pesanan: 'tgl_pesanan', negosiasi: 'tgl_pesanan', shp: 'tgl_terima', bast: 'tgl_terima',
  kwitansi_kecil: (b) => b.tgl_kwitansi || b.tgl_lunas, invoice: 'tgl_invoice', proforma: 'tgl_proforma',
}
const tglNomor = (b, jenis) => (typeof TANGGAL_NOMOR[jenis] === 'function' ? TANGGAL_NOMOR[jenis](b) : b[TANGGAL_NOMOR[jenis]])
const URUT_JENIS = ['negosiasi', 'surat_pesanan', 'shp', 'bast', 'proforma', 'invoice', 'kwitansi_kecil']

/** Rapikan data formulir menjadi dokumen belanja */
export function rapikanBelanja(f) {
  const honor = f.jenis === 'honor'
  // Belanja biasa juga boleh memuat penerima honor/transpor (dokumen Daftar Penerimaan Honor, Tanda Terima Transpor, Biodata)
  const pakaiPenerima = honor || ['penerimaan_honor', 'tanda_terima_transpor', 'biodata'].some((k) => f.dokumen?.[k])
  const penerima = pakaiPenerima ? (f.penerima || []).map((p) => rapikanPenerima(p, f.jenis_honor || 'honor')).filter((p) => p.nama) : []
  let item = (f.item || []).map(rapikanItem).filter((i) => i.nama)
  if (honor && f.uraian_honor) {
    // Item honor = satu baris per uraian RKAS: volume total × besaran (dipakai realisasi & kwitansi besar).
    // Penerima boleh memakai uraian RKAS sendiri (kode rekening berbeda) → baris item terpisah per uraian.
    const grup = new Map()
    penerima.forEach((p) => {
      const u = p.uraian || f.uraian_honor
      const k = kunciUraian(u)
      if (!grup.has(k)) grup.set(k, { u, bruto: 0, vol: 0 })
      const g = grup.get(k); g.bruto += p.bruto; g.vol += p.volume
    })
    if (!grup.size) grup.set(kunciUraian(f.uraian_honor), { u: f.uraian_honor, bruto: 0, vol: 0 })
    item = [...grup.values()].map((g, i) => rapikanItem({ ...g.u, id: i ? `honor${i + 1}` : 'honor', nama: f.nama_pekerjaan || g.u.uraian_rkas, volume: 1, harga: g.bruto, jenis: 'honor', volume_asli: g.vol }))
  }
  // Diskon rekanan: dibagi ke item (jumlah bersih) — tidak untuk honor
  if (!honor) item = terapkanDiskon(item, f.diskon)
  const b = {
    ...f,
    diskon: !honor && f.diskon?.ada ? { ada: true, jenis: f.diskon.jenis === 'persen' ? 'persen' : 'nominal', nilai: Number(f.diskon.nilai) || 0 } : null,
    tahun: Number(f.tahun) || dariIso(f.tgl_pesanan || f.tgl_kegiatan || f.tgl_lunas)?.getFullYear() || new Date().getFullYear(),
    nama_pekerjaan: String(f.nama_pekerjaan || '').trim(),
    item, penerima,
  }
  b.total = totalItem(item)
  b.kategori = kategoriBelanja(item)
  b.status = statusBelanja(b)
  const lama = f.pajak || []
  // BNU penerimaan pajak (diisi di Buku Kas) dipertahankan saat pajak dihitung ulang
  b.pajak = (b.pajak_manual ? (b.pajak || []) : perkiraanPajak(b)).map((p) => {
    const x = lama.find((y) => (y.kunci && y.kunci === p.kunci) || y.jenis === p.jenis)
    return x?.bnu_terima ? { ...p, bnu_terima: x.bnu_terima } : p
  })
  b.persen_lengkap = persenLengkap(kelengkapan(b))
  return b
}

/**
 * Menyimpan belanja. Nomor dokumen yang masih kosong (dan tanggalnya sudah ada) diberi nomor otomatis
 * di dalam satu transaksi Firestore bersama penghitung & Agenda Surat, sehingga nomor tidak pernah ganda.
 */
export async function simpanBelanja(id, data, sebelum, pola) {
  const b = rapikanBelanja(data)
  b.nomor = { ...(b.nomor || {}) }
  b.nomor_manual = { ...(b.nomor_manual || {}) }
  const perlu = URUT_JENIS.filter((j) => dokumenTransaksi(b).includes(j) && !String(b.nomor[j] || '').trim() && tglNomor(b, j))
  if (b.cara === 'siplah' || b.jenis === 'honor') perlu.length = 0

  if (modePratinjau) {
    const c = await dataContoh()
    const idBaru = id || 'b' + idAcak()
    const pakai = (hitung) => (c.penghitung[hitung] = (c.penghitung[hitung] || 0) + 1)
    let urutInv = null
    perlu.forEach((j) => {
      const info = JENIS_NOMOR[j]
      const urut = info.hitung === 'invoice' ? (urutInv ??= pakai('invoice')) : pakai(info.hitung)
      b.nomor[j] = isiPola(pola[info.pola], { urut, tanggal: tglNomor(b, j), rekanan: b.rekanan?.nama_usaha })
      b.nomor_manual[j] = false
    })
    const simpan = { ...b, id: idBaru, diperbarui: new Date() }
    const i = c.daftar.findIndex((x) => x.id === idBaru)
    if (i >= 0) c.daftar[i] = simpan; else c.daftar.unshift(simpan)
    c.agendaDariBelanja(simpan)
    return idBaru
  }

  const ref = id ? doc(db, 'belanja', id) : doc(collection(db, 'belanja'))
  await runTransaction(db, async (tx) => {
    // 1. Baca penghitung yang diperlukan (semua baca sebelum tulis)
    const hitungPerlu = [...new Set(perlu.map((j) => JENIS_NOMOR[j].hitung))]
    const refHitung = Object.fromEntries(hitungPerlu.map((h) => [h, doc(db, 'penomoran', `${h}-${b.tahun}`)]))
    const nilai = {}
    for (const h of hitungPerlu) { const s = await tx.get(refHitung[h]); nilai[h] = s.exists() ? s.data().terakhir || 0 : 0 }
    // Nomor invoice ganda ditolak (nomor dari penyedia)
    // 2. Beri nomor
    let urutInv = null
    perlu.forEach((j) => {
      const info = JENIS_NOMOR[j]
      const urut = info.hitung === 'invoice' ? (urutInv ??= ++nilai.invoice) : ++nilai[info.hitung]
      b.nomor[j] = isiPola(pola[info.pola], { urut, tanggal: tglNomor(b, j), rekanan: b.rekanan?.nama_usaha })
      b.nomor_manual[j] = false
      b.nomor_urut = { ...(b.nomor_urut || {}), [j]: urut }
    })
    hitungPerlu.forEach((h) => tx.set(refHitung[h], { terakhir: nilai[h], tahun: b.tahun, diperbarui: serverTimestamp() }, { merge: true }))
    // 3. Agenda surat: satu entri per nomor (id tetap → diperbarui bila transaksi diubah)
    Object.keys(JENIS_NOMOR).forEach((j) => {
      const r = doc(db, 'agenda_surat', `${ref.id}_${j}`)
      if (b.nomor[j] && dokumenTransaksi(b).includes(j)) {
        tx.set(r, {
          tahun: b.tahun, jenis: j, nomor: b.nomor[j], urut: b.nomor_urut?.[j] || null, tanggal: tglNomor(b, j) || '',
          perihal: `${JENIS_NOMOR[j].judul} — ${b.nama_pekerjaan}`, tujuan: b.rekanan?.nama_usaha || '', id_belanja: ref.id,
          sumber: b.nomor_manual[j] ? 'manual' : 'otomatis', diperbarui: serverTimestamp(), uid: auth.currentUser.uid,
        })
      } else if (sebelum?.nomor?.[j]) tx.delete(r)
    })
    // 4. Transaksi
    const { id: _a, dibuat: _b, dibuat_oleh: _c, diperbarui: _d, diperbarui_oleh: _e, ...isi } = b
    tx.set(ref, {
      ...isi, diperbarui: serverTimestamp(), diperbarui_oleh: auth.currentUser.uid,
      ...(id && sebelum?.dibuat ? { dibuat: sebelum.dibuat, dibuat_oleh: sebelum.dibuat_oleh || null } : { dibuat: serverTimestamp(), dibuat_oleh: auth.currentUser.uid }),
    })
    // 5. Log
    tx.set(doc(collection(db, 'log_aktivitas')), {
      uid: auth.currentUser.uid, aksi: id ? 'ubah' : 'tambah',
      keterangan: `${id ? 'Mengubah' : 'Menambah'} belanja "${b.nama_pekerjaan}" Rp ${b.total.toLocaleString('id-ID')}${sebelum && (sebelum.jenis === 'honor') !== (b.jenis === 'honor') ? ` · dipindahkan ke ${b.jenis === 'honor' ? 'Honor & Transpor' : 'Belanja'}` : ''}${perlu.length ? ` · nomor baru: ${perlu.map((j) => JENIS_NOMOR[j].singkat).join(', ')}` : ''}`,
      koleksi: 'belanja', id_dokumen: ref.id,
      sebelum: sebelum ? { total: sebelum.total, status: sebelum.status } : null, sesudah: { total: b.total, status: b.status },
      waktu: serverTimestamp(), perangkat: perangkat(),
    })
  })
  return ref.id
}

/** Nomor invoice/nomor penyedia yang sama sudah dipakai transaksi lain? */
export function nomorGanda(daftar, b) {
  const n = String(b.nomor?.invoice || '').trim().toLowerCase()
  if (!n) return null
  return daftar.find((x) => x.id !== b.id && String(x.nomor?.invoice || '').trim().toLowerCase() === n && (x.id_rekanan || '') === (b.id_rekanan || '')) || null
}

export async function hapusBelanja(b) {
  if (modePratinjau) { const c = await dataContoh(); c.daftar.splice(c.daftar.findIndex((x) => x.id === b.id), 1); c.agenda.splice(0, c.agenda.length, ...c.agenda.filter((a) => a.id_belanja !== b.id)); return }
  const foto = await getDocs(collection(db, 'belanja', b.id, 'foto'))
  const bt = writeBatch(db)
  foto.docs.forEach((f) => bt.delete(f.ref))
  Object.keys(JENIS_NOMOR).forEach((j) => { if (b.nomor?.[j]) bt.delete(doc(db, 'agenda_surat', `${b.id}_${j}`)) })
  bt.delete(doc(db, 'belanja', b.id))
  log(bt, 'hapus', `Menghapus belanja "${b.nama_pekerjaan}" Rp ${Number(b.total).toLocaleString('id-ID')} (nomor di Agenda Surat ikut dihapus; penghitung tidak mundur)`, 'belanja', b.id,
    { nama_pekerjaan: b.nama_pekerjaan, total: b.total, nomor: salin(b.nomor) || null })
  await bt.commit()
}

/* ---------------- Pecah per orang / per langganan ---------------- */
const tanpaId = ({ id: _i, ...isi }) => isi
/** Satu transaksi → beberapa transaksi (lihat utils/pecah). Hasil: semua bagian, yang pertama ber-id transaksi asal */
export async function pecahBelanja(b) {
  const bagian = pecahTransaksi(b, rapikanBelanja)
  if (modePratinjau) { const c = await dataContoh(), i = c.daftar.findIndex((x) => x.id === b.id); c.daftar.splice(i, 1, ...salin(bagian)); return bagian }
  const bt = writeBatch(db), siapa = auth.currentUser.uid
  bagian.forEach((x) => bt.set(doc(db, 'belanja', x.id), { ...tanpaId(x), diperbarui: serverTimestamp(), diperbarui_oleh: siapa }))
  log(bt, 'ubah', `Memecah "${b.nama_pekerjaan}" menjadi ${bagian.length} transaksi (jumlah tetap Rp ${Number(b.total).toLocaleString('id-ID')})`, 'belanja', b.id)
  await bt.commit()
  return bagian
}
/** Kembalikan bagian-bagiannya menjadi satu transaksi seperti sebelum dipecah. Hasil: transaksi asal */
export async function gabungBelanja(anggota) {
  const asal = anggota.find((x) => x.pecahan?.sebelum)
  if (!asal || anggota.length !== asal.pecahan.jumlah) throw new Error('Bagian transaksinya tidak lengkap, jadi tidak bisa digabungkan.')
  const isi = { ...salin(asal.pecahan.sebelum), jumlah_foto: asal.jumlah_foto || 0 }
  delete isi.id
  if (modePratinjau) { const c = await dataContoh(), id = new Set(anggota.map((x) => x.id)); c.daftar.splice(0, c.daftar.length, { ...isi, id: asal.id }, ...c.daftar.filter((x) => !id.has(x.id))); return { ...isi, id: asal.id } }
  const bt = writeBatch(db)
  bt.set(doc(db, 'belanja', asal.id), { ...isi, diperbarui: serverTimestamp(), diperbarui_oleh: auth.currentUser.uid })
  anggota.filter((x) => x.id !== asal.id).forEach((x) => bt.delete(doc(db, 'belanja', x.id)))
  log(bt, 'ubah', `Menggabungkan kembali ${anggota.length} bagian menjadi "${isi.nama_pekerjaan}"`, 'belanja', asal.id)
  await bt.commit()
  return { ...isi, id: asal.id }
}

/* ---------------- Foto dokumentasi ---------------- */

export const namaFolder = (b) => {
  const d = dariIso(b.tgl_terima || b.tgl_kegiatan || b.tgl_pesanan || b.tgl_lunas) || new Date()
  return [String(d.getFullYear()), `${String(d.getMonth() + 1).padStart(2, '0')} ${NAMA_BULAN[d.getMonth()]}`, 'SPJ',
    `${String(d.getDate()).padStart(2, '0')} ${b.nama_pekerjaan || 'Belanja'}`.replace(/[\\/:*?"<>|]/g, '-').slice(0, 80)]
}

export async function muatFoto(idBelanja) {
  if (modePratinjau) return ((await dataContoh()).foto[idBelanja] || []).map((f) => ({ ...f }))
  const s = await getDocs(query(collection(db, 'belanja', idBelanja, 'foto'), orderBy('urutan')))
  return s.docs.map((d) => ({ id: d.id, ...d.data() }))
}

/**
 * Tambah foto: versi cetak (maks. 1000 px) disimpan di Firestore agar selalu bisa dicetak,
 * versi arsip (maks. 1600 px) diunggah ke Drive: SIBOS/2026/10 Oktober/SPJ/<transaksi>.
 */
export async function tambahFoto(b, file, { keterangan = '', urutan = 0, kelompok = 'bast' } = {}) {
  const cetak = await kecilkanGambar(file, { maks: 1000, format: 'image/jpeg', kualitas: 0.72, batasKb: 400 })
  if (modePratinjau) {
    const c = await dataContoh()
    ;(c.foto[b.id] ||= []).push({ id: 'f' + idAcak(), data: cetak, keterangan, urutan, kelompok })
    const x = c.daftar.find((y) => y.id === b.id); if (x) x.jumlah_foto = c.foto[b.id].length
    return { drive: false }
  }
  let drive = null
  try {
    const arsip = await kecilkanGambar(file, { maks: 1600, format: 'image/jpeg', kualitas: 0.85, batasKb: 2500 })
    drive = await unggahBerkas(dataUrlKeBerkas(arsip, `Foto ${urutan + 1} - ${keterangan || b.nama_pekerjaan}.jpg`), namaFolder(b))
  } catch (e) { drive = { galat: e.message } }
  const bt = writeBatch(db)
  const r = doc(collection(db, 'belanja', b.id, 'foto'))
  bt.set(r, { data: cetak, keterangan, urutan, kelompok, id_drive: drive?.id_berkas_drive || null, tautan: drive?.tautan || null, waktu: serverTimestamp(), uid: auth.currentUser.uid })
  bt.update(doc(db, 'belanja', b.id), { jumlah_foto: increment(1), diperbarui: serverTimestamp() })
  log(bt, 'unggah', `Menambah foto dokumentasi "${b.nama_pekerjaan}"${drive?.id_berkas_drive ? ' (arsip Drive)' : ''}`, 'belanja', b.id)
  await bt.commit()
  return { drive: !!drive?.id_berkas_drive, galatDrive: drive?.galat || '' }
}

export async function ubahFoto(b, foto, data) {
  if (modePratinjau) { const f = (await dataContoh()).foto[b.id]?.find((x) => x.id === foto.id); if (f) Object.assign(f, data); return }
  await setDoc(doc(db, 'belanja', b.id, 'foto', foto.id), data, { merge: true })
}

export async function hapusFoto(b, foto) {
  if (modePratinjau) { const c = await dataContoh(); c.foto[b.id] = (c.foto[b.id] || []).filter((x) => x.id !== foto.id); const x = c.daftar.find((y) => y.id === b.id); if (x) x.jumlah_foto = c.foto[b.id].length; return }
  const bt = writeBatch(db)
  bt.delete(doc(db, 'belanja', b.id, 'foto', foto.id))
  bt.update(doc(db, 'belanja', b.id), { jumlah_foto: increment(-1), diperbarui: serverTimestamp() })
  log(bt, 'hapus', `Menghapus foto dokumentasi "${b.nama_pekerjaan}" (arsip Drive tetap ada)`, 'belanja', b.id)
  await bt.commit()
}

/* ---------------- Arsip unggah (dokumen bertanda tangan, nota asli, PDF SIPLah) ---------------- */

/** kelompok: 'arsip' (kunci ARSIP) atau 'siplah' (kunci DOKUMEN_SIPLAH).
 *  kunci boleh berupa array (PDF gabungan SIPLah: satu berkas untuk beberapa dokumen).
 *  Dokumen yang sama tidak ganda: SIPLah menggantikan berkas jenis yang sama, arsip menggantikan berkas bernama sama;
 *  berkas lama dipindah ke Sampah Drive. opsi.siplah: kolom SIPLah tambahan (nomor dari PDF) yang ikut disimpan;
 *  opsi.setoran: setoran pajak transaksi ini (bila berkas yang digantikan dipakai di sana). */
export async function unggahArsip(b, kelompok, kunci, file, opsi = {}) {
  const daftarKunci = Array.isArray(kunci) ? kunci : [kunci]
  const pasang = (x, entri) => {
    if (kelompok === 'siplah') {
      x.siplah = { ...(x.siplah || {}), ...(opsi.siplah || {}) }
      x.siplah.berkas = { ...(x.siplah.berkas || {}) }
      daftarKunci.forEach((k) => { x.siplah.berkas[k] = entri })
    } else {
      x.arsip = x.arsip || {}
      const k = daftarKunci[0]
      x.arsip[k] = [...(x.arsip[k] || []).filter((y) => y.nama !== entri.nama), entri]
    }
  }
  if (modePratinjau) {
    const x = (await dataContoh()).daftar.find((y) => y.id === b.id)
    const entri = { nama: file.name, tautan: '#', id: `contoh-${idAcak()}`, waktu: new Date().toISOString() }
    pasang(x, entri)
    x.persen_lengkap = persenLengkap(kelengkapan(x))
    return entri
  }
  const jalur = [...namaFolder(b), ...(kelompok === 'siplah' ? ['SIPLah'] : [])]
  // Berkas bernama sama di jenis lain (mis. e-billing yang sama diunggah di dua jenis) tidak ikut dibuang ke Sampah Drive
  const namaLain = kelompok !== 'siplah' && Object.entries(b.arsip || {}).some(([k, d]) => k !== daftarKunci[0] && (d || []).some((y) => y.nama === file.name))
  const ganti = kelompok === 'siplah'
    ? idTergantikan(b.siplah?.berkas, daftarKunci).filter((id) => !Object.values(b.arsip || {}).flat().some((y) => y?.id === id))
    : (b.arsip?.[daftarKunci[0]] || []).filter((y) => y.nama === file.name).map((y) => y.id)
  const h = await unggahBerkas(file, jalur, undefined, { ganti, timpa: !namaLain })
  const entri = { nama: h.nama, tautan: h.tautan, id: h.id_berkas_drive, waktu: new Date().toISOString() }
  // Disusun dari isi terbaru di server, bukan dari salinan di layar (yang bisa sudah usang)
  const baru = salin(await muatBelanja(b.id).catch(() => null) || b)
  pasang(baru, entri)
  const bt = writeBatch(db)
  // Berkas lama yang digantikan juga dipakai di Catat setoran pajak → setorannya menunjuk ke berkas baru
  ;(opsi.setoran || []).forEach((s) => {
    const d = dokSetoran(s), kena = Object.keys(d).filter((k) => ganti.includes(idBerkas(d[k])))
    if (kena.length) bt.update(doc(db, 'setoran_pajak', s.id), { bukti: null, dokumen: { ...d, ...Object.fromEntries(kena.map((k) => [k, berkasSetoran(entri)])) }, diperbarui: serverTimestamp() })
  })
  bt.update(doc(db, 'belanja', b.id), {
    ...(kelompok === 'siplah' ? { siplah: baru.siplah } : { arsip: baru.arsip }),
    ...(kelompok !== 'siplah' && h.tautan_folder && !b.folder_drive ? { folder_drive: h.tautan_folder } : {}),
    persen_lengkap: persenLengkap(kelengkapan(baru)), diperbarui: serverTimestamp(),
  })
  log(bt, 'unggah', `Mengarsipkan "${h.nama}" untuk belanja "${b.nama_pekerjaan}" ke Drive${ganti.length ? ' (menggantikan berkas lama)' : ''}`, 'belanja', b.id)
  await bt.commit()
  return entri
}

/** Lepas satu berkas. Dokumen pajak (e-billing, bukti setor, faktur, bukti potong) dilepas dari semua tempatnya:
 *  Arsip ke Drive, Dokumen SIPLah, dan Catat setoran pajak — setoran: daftar setoran transaksi ini.
 *  Hasil: setoran yang ikut berubah [{ id, dokumen, bukti }]. */
export async function hapusArsip(b, kelompok, kunci, entri, { setoran = [] } = {}) {
  const baru = salin(await muatBelanja(b.id).catch(() => null) || b)
  if (kelompok === 'siplah') { if (baru.siplah?.berkas) delete baru.siplah.berkas[kunci] }
  else if (kelompok === 'arsip') baru.arsip = { ...(baru.arsip || {}), [kunci]: (baru.arsip?.[kunci] || []).filter((x) => !berkasSama(x, entri)) }
  let ikut = []
  if (kelompok === 'setoran' || PAJAK_DI_SIPLAH[kunci] || jenisArsipPajak(baru, kunci)) {
    const h = lepasBerkasPajak(baru, entri, setoran)
    baru.arsip = h.arsip; baru.siplah = h.siplah; ikut = h.setoran
  }
  if (modePratinjau) {
    const x = (await dataContoh()).daftar.find((y) => y.id === b.id)
    Object.assign(x, { siplah: baru.siplah, arsip: baru.arsip }); x.persen_lengkap = persenLengkap(kelengkapan(x))
    const c = await import('./contohKas')
    ikut.forEach((s) => Object.assign(c.setoran.find((y) => y.id === s.id) || {}, s))
    return ikut
  }
  const bt = writeBatch(db)
  bt.update(doc(db, 'belanja', b.id), { ...(baru.siplah ? { siplah: baru.siplah } : {}), arsip: baru.arsip || {}, persen_lengkap: persenLengkap(kelengkapan(baru)), diperbarui: serverTimestamp() })
  ikut.forEach(({ id, ...isi }) => bt.update(doc(db, 'setoran_pajak', id), { ...isi, diperbarui: serverTimestamp() }))
  log(bt, 'hapus', `Melepas arsip "${entri.nama}" dari belanja "${b.nama_pekerjaan}"${ikut.length ? ' dan setoran pajaknya' : ''} (berkas di Drive tidak dihapus)`, 'belanja', b.id)
  await bt.commit()
  return ikut
}

/** Dokumen pajak yang diunggah dari menu Pajak ikut tercatat di Arsip ke Drive transaksinya (satu berkas Drive, tanpa unggah ulang).
 *  berkas: { nama, tautan, id } · ganti: berkas lama yang digantikan. Hasil: belanja terbaru. */
export async function catatArsipPajak(daftarId, jenis, berkas, { ganti = null } = {}) {
  const kunci = JENIS_DOK_PAJAK[jenis].arsip
  const entri = { nama: berkas.nama || '', tautan: berkas.tautan || '', id: idBerkas(berkas), waktu: new Date().toISOString() }
  const bt = modePratinjau ? null : writeBatch(db)
  const hasil = []
  for (const id of new Set(daftarId)) {
    const b = await muatBelanja(id)
    if (!b) continue
    const baru = salin(b)
    baru.arsip = { ...(baru.arsip || {}) }
    baru.arsip[kunci] = [...(baru.arsip[kunci] || []).filter((x) => !berkasSama(x, entri) && !(ganti && berkasSama(x, ganti))), entri]
    baru.persen_lengkap = persenLengkap(kelengkapan(baru))
    if (modePratinjau) Object.assign((await dataContoh()).daftar.find((y) => y.id === id), { arsip: baru.arsip, persen_lengkap: baru.persen_lengkap })
    else {
      bt.update(doc(db, 'belanja', id), { arsip: baru.arsip, persen_lengkap: baru.persen_lengkap, diperbarui: serverTimestamp() })
      log(bt, 'unggah', `Mengarsipkan ${JENIS_DOK_PAJAK[jenis].label} "${entri.nama}" untuk belanja "${b.nama_pekerjaan}" dari menu Pajak`, 'belanja', id)
    }
    hasil.push({ ...b, arsip: baru.arsip, persen_lengkap: baru.persen_lengkap })
  }
  if (bt && hasil.length) await bt.commit()
  return hasil
}

/* ---------------- Agenda Surat ---------------- */

export async function muatAgenda(tahun) {
  if (modePratinjau) return (await dataContoh()).agenda.filter((a) => a.tahun === Number(tahun)).map((a) => ({ ...a }))
  const s = await getDocs(query(collection(db, 'agenda_surat'), where('tahun', '==', Number(tahun))))
  return s.docs.map((d) => ({ id: d.id, ...d.data() }))
}

/** Surat manual (surat tugas, undangan, dll.) memakai penghitung surat yang sama */
export async function tambahSuratManual(data, pola) {
  const tahun = Number(String(data.tanggal).slice(0, 4))
  if (modePratinjau) {
    const c = await dataContoh()
    const urut = (c.penghitung.surat = (c.penghitung.surat || 0) + 1)
    const nomor = data.nomor?.trim() || isiPola(pola.surat, { urut, tanggal: data.tanggal })
    c.agenda.push({ id: 'a' + idAcak(), ...data, tahun, urut, nomor, sumber: 'manual' })
    return nomor
  }
  const ref = doc(collection(db, 'agenda_surat'))
  const refHitung = doc(db, 'penomoran', `surat-${tahun}`)
  let nomor = ''
  await runTransaction(db, async (tx) => {
    let urut = null
    if (!data.nomor?.trim()) {
      const s = await tx.get(refHitung)
      urut = (s.exists() ? s.data().terakhir || 0 : 0) + 1
      tx.set(refHitung, { terakhir: urut, tahun, diperbarui: serverTimestamp() }, { merge: true })
    }
    nomor = data.nomor?.trim() || isiPola(pola.surat, { urut, tanggal: data.tanggal })
    tx.set(ref, { tahun, jenis: data.jenis, nomor, urut, tanggal: data.tanggal, perihal: data.perihal, tujuan: data.tujuan || '', id_belanja: null, sumber: 'manual', diperbarui: serverTimestamp(), uid: auth.currentUser.uid })
    tx.set(doc(collection(db, 'log_aktivitas')), { uid: auth.currentUser.uid, aksi: 'tambah', keterangan: `Mengambil nomor surat ${nomor} — ${data.perihal}`, koleksi: 'agenda_surat', id_dokumen: ref.id, sebelum: null, sesudah: null, waktu: serverTimestamp(), perangkat: perangkat() })
  })
  return nomor
}

export async function ubahAgendaManual(a, data) {
  if (modePratinjau) { Object.assign((await dataContoh()).agenda.find((x) => x.id === a.id), data); return }
  const bt = writeBatch(db)
  bt.set(doc(db, 'agenda_surat', a.id), { ...data, diperbarui: serverTimestamp() }, { merge: true })
  log(bt, 'ubah', `Mengubah agenda surat ${a.nomor}`, 'agenda_surat', a.id)
  await bt.commit()
}

export async function hapusAgendaManual(a) {
  if (modePratinjau) { const c = await dataContoh(); c.agenda.splice(c.agenda.findIndex((x) => x.id === a.id), 1); return }
  const bt = writeBatch(db)
  bt.delete(doc(db, 'agenda_surat', a.id))
  log(bt, 'hapus', `Menghapus agenda surat ${a.nomor} — ${a.perihal} (nomor tidak dipakai ulang)`, 'agenda_surat', a.id)
  await bt.commit()
}

/* ---------------- Orang luar (penerima honor/transpor) ---------------- */

const KOLOM_ORANG_LUAR = ['nama', 'nip', 'golongan', 'jabatan', 'instansi', 'status_kepegawaian', 'npwp', 'no_wa']

export async function muatOrangLuar() {
  if (modePratinjau) return (await dataContoh()).orangLuar.map((o) => ({ ...o }))
  const s = await getDocs(query(collection(db, 'orang_luar'), orderBy('nama')))
  return s.docs.map((d) => ({ id: d.id, ...d.data() }))
}

/** Simpan otomatis penerima luar yang baru/berubah. Hasil: penerima dengan id terisi */
export async function simpanOrangLuar(daftarPenerima, semua) {
  const luar = daftarPenerima.filter((p) => p.sumber === 'luar' && p.nama?.trim())
  if (!luar.length) return daftarPenerima
  const isi = (p) => Object.fromEntries(KOLOM_ORANG_LUAR.map((k) => [k, String(p[k] ?? '').trim()]))
  if (modePratinjau) {
    const c = await dataContoh()
    luar.forEach((p) => { if (!p.id) { p.id = 'o' + idAcak(); c.orangLuar.push({ id: p.id, ...isi(p) }) } })
    return daftarPenerima
  }
  const bt = writeBatch(db)
  let n = 0
  luar.forEach((p) => {
    const lama = semua.find((o) => o.id === p.id) || semua.find((o) => o.nama.toLowerCase() === p.nama.trim().toLowerCase() && (o.instansi || '') === (p.instansi || ''))
    const data = isi(p)
    if (lama && JSON.stringify(isi(lama)) === JSON.stringify(data)) { p.id = lama.id; return }
    const r = lama ? doc(db, 'orang_luar', lama.id) : doc(collection(db, 'orang_luar'))
    bt.set(r, { ...data, diperbarui: serverTimestamp() }, { merge: true })
    p.id = r.id
    n++
  })
  if (n) { log(bt, 'tambah', `Menyimpan ${n} penerima luar sekolah (narasumber/pengawas)`, 'orang_luar', null); await bt.commit() }
  return daftarPenerima
}

/* ---------------- Fase 8: status input ARKAS & SIMAKDA ---------------- */

/**
 * Tandai banyak transaksi sudah/belum diinput ke ARKAS atau SIMAKDA.
 * jenis: 'arkas' | 'simakda'; tanggal: 'yyyy-mm-dd' (sudah) atau '' (belum). Hasil: daftar belanja yang diperbarui.
 */
export async function tandaiInput(daftar, jenis, tanggal) {
  const kolom = jenis === 'arkas' ? 'input_arkas' : 'input_simakda'
  const nilai = tanggal || null
  if (modePratinjau) {
    const c = await dataContoh()
    return daftar.map((b) => { const x = c.daftar.find((y) => y.id === b.id); if (x) x[kolom] = nilai; return { ...b, [kolom]: nilai } })
  }
  for (let i = 0; i < daftar.length; i += 400) {
    const bt = writeBatch(db)
    daftar.slice(i, i + 400).forEach((b) => bt.update(doc(db, 'belanja', b.id), { [kolom]: nilai, diperbarui: serverTimestamp() }))
    log(bt, 'ubah', `Menandai ${daftar.length} transaksi ${nilai ? 'sudah' : 'belum'} diinput ke ${jenis === 'arkas' ? 'ARKAS' : 'SIMAKDA'}`, 'belanja', daftar.length === 1 ? daftar[0].id : null)
    await bt.commit()
  }
  return daftar.map((b) => ({ ...b, [kolom]: nilai }))
}

/** Isian berkas Multi-Transaksi CMS Bank Sulselbar (diubah dari halaman rincian) */
export async function simpanMultiTransaksi(b, atur) {
  const nilai = JSON.parse(JSON.stringify(atur || null))
  if (modePratinjau) { const x = (await dataContoh()).daftar.find((y) => y.id === b.id); if (x) x.multi_transaksi = nilai; return { ...b, multi_transaksi: nilai } }
  const bt = writeBatch(db)
  bt.update(doc(db, 'belanja', b.id), { multi_transaksi: nilai, diperbarui: serverTimestamp() })
  await bt.commit()
  return { ...b, multi_transaksi: nilai }
}

/** Pengguna anggaran / penanggung jawab kegiatan (penerima pesan WA progres & kekurangan laporan) */
export async function simpanPenggunaAnggaran(b, p) {
  const nilai = p ? { id: p.id || null, nama: p.nama || '', no_wa: p.no_wa || '', jabatan: p.jabatan || '' } : null
  if (modePratinjau) { const x = (await dataContoh()).daftar.find((y) => y.id === b.id); if (x) x.pengguna_anggaran = nilai; return { ...b, pengguna_anggaran: nilai } }
  const bt = writeBatch(db)
  bt.update(doc(db, 'belanja', b.id), { pengguna_anggaran: nilai, diperbarui: serverTimestamp() })
  log(bt, 'ubah', `Pengguna anggaran "${b.nama_pekerjaan}": ${nilai?.nama || '-'}`, 'belanja', b.id)
  await bt.commit()
  return { ...b, pengguna_anggaran: nilai }
}

/* ---------------- Tautkan RKAS: simpan usulan yang disetujui ---------------- */

/** daftar: [{ b, data }] — data dari terapkanTautan(). Keadaan sebelumnya disimpan di taut_rkas agar bisa dibatalkan. Hasil: transaksi terbaru */
export async function simpanTautanRkas(daftar) {
  const waktu = new Date().toISOString()
  const isi = daftar.map(({ b, data }) => ({ b, data: salin({ ...data, taut_rkas: { waktu, sebelum: b.taut_rkas?.sebelum || cadanganTautan(b) } }) }))
  if (modePratinjau) { const c = await dataContoh(); isi.forEach(({ b, data }) => { const x = c.daftar.find((y) => y.id === b.id); if (x) Object.assign(x, salin(data)) }) } else {
    for (let i = 0; i < isi.length; i += 100) {
      const bt = writeBatch(db), bagian = isi.slice(i, i + 100)
      bagian.forEach(({ b, data }) => bt.update(doc(db, 'belanja', b.id), { ...data, diperbarui: serverTimestamp(), diperbarui_oleh: auth.currentUser.uid }))
      log(bt, 'ubah', `Menautkan ${bagian.length} transaksi ke uraian RKAS`, 'belanja', bagian.length === 1 ? bagian[0].b.id : null)
      await bt.commit()
    }
  }
  return isi.map(({ b, data }) => ({ ...b, ...data }))
}

/** Kembalikan satu transaksi ke keadaan sebelum ditautkan */
export async function batalkanTautanRkas(b) {
  const data = { ...salin(b.taut_rkas?.sebelum || {}), taut_rkas: null }
  if (modePratinjau) { const x = (await dataContoh()).daftar.find((y) => y.id === b.id); if (x) Object.assign(x, salin(data)) } else {
    const bt = writeBatch(db)
    bt.update(doc(db, 'belanja', b.id), { ...data, diperbarui: serverTimestamp(), diperbarui_oleh: auth.currentUser.uid })
    log(bt, 'ubah', `Membatalkan tautan RKAS "${b.nama_pekerjaan}"`, 'belanja', b.id)
    await bt.commit()
  }
  return { ...b, ...data }
}

/* ---------------- Samakan BNU dengan ARKAS ---------------- */
/** daftar: [{ b, data:{ bnu } }]. BNU sebelumnya disimpan di bnu_arkas agar bisa dikembalikan. Hasil: transaksi terbaru */
export async function simpanBnuArkas(daftar) {
  const waktu = new Date().toISOString()
  const isi = daftar.map(({ b, data }) => ({ b, data: salin({ bnu: data.bnu, bnu_arkas: { waktu, sebelum: b.bnu || {} } }) }))
  if (modePratinjau) { const c = await dataContoh(); isi.forEach(({ b, data }) => { const x = c.daftar.find((y) => y.id === b.id); if (x) Object.assign(x, salin(data)) }) } else {
    for (let i = 0; i < isi.length; i += 100) {
      const bt = writeBatch(db), bagian = isi.slice(i, i + 100)
      bagian.forEach(({ b, data }) => bt.update(doc(db, 'belanja', b.id), { ...data, diperbarui: serverTimestamp(), diperbarui_oleh: auth.currentUser.uid }))
      log(bt, 'ubah', `Menyamakan BNU ${bagian.length} transaksi dengan ARKAS`, 'belanja', bagian.length === 1 ? bagian[0].b.id : null)
      await bt.commit()
    }
  }
  return isi.map(({ b, data }) => ({ ...b, ...data }))
}

/** Kembalikan BNU beberapa transaksi ke keadaan sebelum disamakan */
export async function kembalikanBnu(daftar) {
  const isi = daftar.map((b) => ({ b, data: { bnu: salin(b.bnu_arkas?.sebelum || {}), bnu_arkas: null } }))
  if (modePratinjau) { const c = await dataContoh(); isi.forEach(({ b, data }) => { const x = c.daftar.find((y) => y.id === b.id); if (x) Object.assign(x, salin(data)) }) } else {
    for (let i = 0; i < isi.length; i += 100) {
      const bt = writeBatch(db), bagian = isi.slice(i, i + 100)
      bagian.forEach(({ b, data }) => bt.update(doc(db, 'belanja', b.id), { ...data, diperbarui: serverTimestamp(), diperbarui_oleh: auth.currentUser.uid }))
      log(bt, 'ubah', `Mengembalikan BNU ${bagian.length} transaksi`, 'belanja', bagian.length === 1 ? bagian[0].b.id : null)
      await bt.commit()
    }
  }
  return isi.map(({ b, data }) => ({ ...b, ...data }))
}

/* ---------------- Samakan tanggal lunas dengan rekening koran ---------------- */
/** Simpan perubahan kecil banyak transaksi sekaligus. isi: [{ b, data }] → transaksi terbaru. Tanggal di Agenda Surat (kwitansi) ikut. */
async function perbaruiBanyak(isi, ket) {
  const baru = isi.map(({ b, data }) => { const x = { ...b, ...data }; return { b, data: { ...data, persen_lengkap: persenLengkap(kelengkapan(x)) } } })
  if (modePratinjau) { const c = await dataContoh(); baru.forEach(({ b, data }) => { const x = c.daftar.find((y) => y.id === b.id); if (x) Object.assign(x, salin(data)) }) } else {
    for (let i = 0; i < baru.length; i += 100) {
      const bt = writeBatch(db), bagian = baru.slice(i, i + 100)
      bagian.forEach(({ b, data }) => {
        bt.update(doc(db, 'belanja', b.id), { ...data, diperbarui: serverTimestamp(), diperbarui_oleh: auth.currentUser.uid })
        if (b.nomor?.kwitansi_kecil && b.nomor_urut?.kwitansi_kecil && data.tgl_kwitansi !== b.tgl_kwitansi) bt.set(doc(db, 'agenda_surat', `${b.id}_kwitansi_kecil`), { tanggal: data.tgl_kwitansi || '' }, { merge: true })
      })
      log(bt, 'ubah', `${ket} (${bagian.length} transaksi)`, 'belanja', bagian.length === 1 ? bagian[0].b.id : null)
      await bt.commit()
    }
  }
  return baru.map(({ b, data }) => ({ ...b, ...data }))
}
/** daftar: [{ b, data:{ tgl_lunas, tgl_kwitansi } }]. Tanggal sebelumnya disimpan di tgl_bank agar bisa dikembalikan */
export const simpanTanggalBank = (daftar) => {
  const waktu = new Date().toISOString()
  return perbaruiBanyak(daftar.map(({ b, data }) => ({ b, data: { ...data, tgl_bank: { waktu, sebelum: { tgl_lunas: b.tgl_lunas || '', tgl_kwitansi: b.tgl_kwitansi || '' } } } })), 'Menyamakan tanggal lunas dengan rekening koran')
}
export const kembalikanTanggal = (daftar) => perbaruiBanyak(daftar.map((b) => ({ b, data: { ...salin(b.tgl_bank?.sebelum || {}), tgl_bank: null } })), 'Mengembalikan tanggal lunas')
