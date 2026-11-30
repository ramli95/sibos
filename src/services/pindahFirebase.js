// Pemindahan data SIBOS dari Firebase (Firestore) ke Supabase — dijalankan sekali oleh pemilik (Bendahara pertama).
// SDK Firebase dimuat hanya di halaman ini (impor dinamis), jadi tidak menambah berat aplikasi utama.
import { supabase, db, setelSesi, DOMAIN_AKUN } from './supabase'
import { panggilFungsi, writeBatch, doc } from './basisdata'
import { buatAkunLogin, passwordSementara } from './pengguna'

export const EMAIL_PEMILIK = 'ramli51@guru.sma.belajar.id'

// Koleksi tingkat atas yang dikenal firestore.rules beserta subkoleksinya
export const KOLEKSI = {
  sistem: [], pengguna: [], serah_terima: [], sekolah: [], pejabat: [], pegawai: ['rahasia'], rekanan: [], referensi: [],
  rkas: ['bagian'], rkas_pergeseran: [], standar_harga: [], ssh: ['potong'], belanja: ['foto'], penomoran: [], agenda_surat: [],
  orang_luar: [], setoran_pajak: [], kas: [], tutup_buku: [], rekening_koran: [], aset: [], aset_ruang: [], persediaan: [],
  barang_kelas: [], bast_barang: [], gaji_dasar: [], gaji: [], kgb: [], skpg: [], ba_serah_terima: [], template_wa: [],
  pesan_wa: [], catatan_kas_sekolah: [], kas_lain_pos: [], kas_lain_transaksi: [], kas_lain_tagihan: [], utang_piutang: [],
  rekonsiliasi: [], log_aktivitas: [], pemetaan_impor: [],
}
// Hanya bisa dibaca per pemilik / per dokumen
const KHUSUS = ['notifikasi', 'catatan_pribadi', 'publik', 'akun_login']

let fb = null
async function firebase() {
  if (fb) return fb
  const [{ initializeApp }, fa, fs] = await Promise.all([import('firebase/app'), import('firebase/auth'), import('firebase/firestore')])
  const app = initializeApp({
    apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
    authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
    projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
    appId: import.meta.env.VITE_FIREBASE_APP_ID,
  }, 'pindah-data')
  fb = { app, fa, fs, auth: fa.getAuth(app), db: fs.getFirestore(app) }
  return fb
}

export const firebaseTersedia = () => !!(import.meta.env.VITE_FIREBASE_API_KEY && import.meta.env.VITE_FIREBASE_PROJECT_ID)

/** Langkah 1: masuk ke SIBOS lama (Firebase) dan pastikan akun ini Bendahara pemilik */
export async function masukFirebase(email, password) {
  const f = await firebase()
  let user
  try {
    user = (await f.fa.signInWithEmailAndPassword(f.auth, email.trim().toLowerCase(), password)).user
  } catch (e) {
    throw new Error(/invalid|wrong|not-found/.test(e.code || '') ? 'Email atau password SIBOS lama salah.' : e.message)
  }
  if (user.email !== EMAIL_PEMILIK) { await f.fa.signOut(f.auth); throw new Error(`Pemindahan hanya bisa dijalankan dengan akun pemilik (${EMAIL_PEMILIK}).`) }
  const p = await f.fs.getDoc(f.fs.doc(f.db, 'pengguna', user.uid))
  if (!p.exists() || !(p.data().peran || []).includes('bendahara')) throw new Error('Akun ini bukan Bendahara (Admin) di SIBOS lama.')
  return { uid: user.uid, nama: p.data().nama }
}

/** Langkah 2: masuk (atau buat) akun Supabase dengan email & password yang sama, lalu tautkan ke UID lama */
export async function siapkanAkunSupabase(email, password, uidLama) {
  const e = email.trim().toLowerCase()
  let { data, error } = await supabase.auth.signInWithPassword({ email: e, password })
  if (error) {
    const daftar = await supabase.auth.signUp({ email: e, password })
    if (daftar.error) {
      if (/already|registered/i.test(daftar.error.message)) throw new Error('Akun Supabase untuk email ini sudah ada dengan password lain. Gunakan password yang sama dengan akun Supabase tersebut.')
      throw new Error(daftar.error.message)
    }
    if (!daftar.data.session) throw new Error('Supabase meminta konfirmasi email. Matikan dulu "Confirm email" (langkah persiapan), lalu ulangi.')
    data = daftar.data
  }
  setelSesi(data.session)
  await panggilFungsi('sibos_klaim_pemilik', { uid_lama: uidLama })
  const segar = await supabase.auth.refreshSession()
  if (segar.error) throw new Error(segar.error.message)
  setelSesi(segar.data.session)
  if (segar.data.session?.user?.app_metadata?.uid_sibos !== uidLama) throw new Error('Penautan akun belum terbaca. Muat ulang halaman lalu ulangi.')
}

// Nilai Firestore → nilai JSON penyimpanan Supabase
function ubahNilai(v) {
  if (v === null || v === undefined) return null
  if (typeof v.toDate === 'function' && 'seconds' in v) return v.toDate().toISOString()
  if (v instanceof Date) return v.toISOString()
  if (typeof v.toBase64 === 'function') return v.toBase64()
  if (v && v.type === 'document' && typeof v.path === 'string' && v.firestore) return v.path
  if ('latitude' in Object(v) && 'longitude' in Object(v) && Object.keys(v).length <= 2) return { lat: v.latitude, lng: v.longitude }
  if (typeof v === 'number') return Number.isFinite(v) ? v : null
  if (Array.isArray(v)) return v.map(ubahNilai)
  if (typeof v === 'object') { const o = {}; for (const k in v) if (v[k] !== undefined) o[k] = ubahNilai(v[k]); return o }
  return v
}

export const kunciHitung = (jalur) => { const p = jalur.split('/'); return p.length > 2 ? `${p[0]}/*/${p[2]}` : p[0] }

/** Langkah 3: baca semua dokumen Firebase. kabar(teks) untuk kemajuan. Hasil: [{ jalur, data }] */
export async function bacaSemua(uidLama, kabar = () => {}) {
  const f = await firebase()
  const { collection, getDocs, getDoc, doc: d, query, where } = f.fs
  const hasil = []
  const tambah = (snap) => {
    const data = ubahNilai(snap.data())
    if (snap.ref.path.startsWith('pengguna/')) delete data.token_fcm
    hasil.push({ jalur: snap.ref.path, data })
  }
  const lewati = []
  for (const [k, subs] of Object.entries(KOLEKSI)) {
    kabar(`Membaca ${k}…`)
    let s
    try { s = await getDocs(collection(f.db, k)) } catch (e) { lewati.push(`${k} (${e.code || e.message})`); continue }
    s.docs.forEach(tambah)
    for (const sub of subs) {
      let i = 0
      for (const x of s.docs) {
        try { (await getDocs(collection(f.db, k, x.id, sub))).docs.forEach(tambah) } catch (e) { lewati.push(`${k}/${x.id}/${sub} (${e.code || e.message})`) }
        if (++i % 20 === 0) kabar(`Membaca ${k}/…/${sub} (${i} dari ${s.size})…`)
      }
    }
  }
  kabar('Membaca notifikasi, catatan pribadi, dan papan publik…')
  for (const k of ['notifikasi', 'catatan_pribadi']) {
    try { (await getDocs(query(collection(f.db, k), where('uid', '==', uidLama)))).docs.forEach(tambah) } catch (e) { lewati.push(`${k} (${e.code || e.message})`) }
  }
  try { const p = await getDoc(d(f.db, 'publik', 'bos')); if (p.exists()) tambah(p) } catch { /* abaikan */ }
  // akun_login tidak bisa didaftar di Firestore → disusun ulang dari profil pengguna
  hasil.filter((x) => x.jalur.startsWith('pengguna/') && x.data.username).forEach((x) => {
    hasil.push({ jalur: `akun_login/${x.data.username}`, data: { email: x.data.email || `${x.data.username}@${DOMAIN_AKUN}` } })
  })
  return { dokumen: hasil, lewati }
}

/** Langkah 4: tulis ke Supabase berkelompok (maks. ±800 KB per kiriman) */
export async function tulisSemua(dokumen, kabar = () => {}) {
  // Profil pengguna dulu agar hak akses Bendahara langsung berlaku
  const urut = [...dokumen].sort((a, b) => (b.jalur.startsWith('pengguna/') - a.jalur.startsWith('pengguna/')))
  let kelompok = []
  let ukuran = 0
  let selesai = 0
  const kirim = async () => {
    if (!kelompok.length) return
    await panggilFungsi('sibos_impor', { dok: kelompok })
    selesai += kelompok.length
    kabar(`Menulis ke Supabase… ${selesai} / ${urut.length}`)
    kelompok = []
    ukuran = 0
  }
  for (const x of urut) {
    const n = JSON.stringify(x).length
    if (kelompok.length && (ukuran + n > 800_000 || kelompok.length >= 400)) await kirim()
    kelompok.push(x)
    ukuran += n
  }
  await kirim()
  return selesai
}

export function hitungPerKoleksi(dokumen) {
  const m = {}
  dokumen.forEach((x) => { const k = kunciHitung(x.jalur); m[k] = (m[k] || 0) + 1 })
  return m
}

export async function hitungSupabase() {
  const r = await panggilFungsi('sibos_hitung')
  return Object.fromEntries((r || []).map((x) => [x.koleksi, Number(x.jumlah)]))
}

/**
 * Langkah 5: buat akun login Supabase untuk pengguna lain (password sementara), tautkan ke UID lama,
 * dan tandai wajib ganti password. Hasil: [{ nama, username, password | galat }]
 */
export async function buatAkunPenggunaLain(dokumen, uidSendiri) {
  const hasil = []
  const profil = dokumen.filter((x) => x.jalur.startsWith('pengguna/') && x.jalur.split('/').length === 2)
  for (const p of profil) {
    const uid = p.jalur.split('/')[1]
    if (uid === uidSendiri || !p.data.username) continue
    const emailLogin = (p.data.email || `${p.data.username}@${DOMAIN_AKUN}`).toLowerCase()
    const sandi = passwordSementara()
    try {
      const idAuth = await buatAkunLogin(emailLogin, sandi)
      await panggilFungsi('sibos_petakan_akun', { id_auth: idAuth, uid_lama: uid })
      await writeBatch().update(doc(db, 'pengguna', uid), { wajib_ganti_password: true }).commit()
      hasil.push({ nama: p.data.nama, username: p.data.username, aktif: p.data.aktif !== false, password: sandi })
    } catch (e) {
      hasil.push({ nama: p.data.nama, username: p.data.username, aktif: p.data.aktif !== false, galat: e.message })
    }
  }
  return hasil
}

/** Menutup pemindahan: fungsi sibos_impor terkunci selamanya */
export async function tutupPemindahan(ringkas) {
  await writeBatch().set(doc(db, 'sistem', 'migrasi'), { selesai: true, waktu: new Date(), ringkasan: ringkas }).commit()
}

export async function keluarFirebase() {
  if (fb) await fb.fa.signOut(fb.auth).catch(() => {})
}
