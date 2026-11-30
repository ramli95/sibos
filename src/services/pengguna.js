// Kelola akun pengguna SIBOS (hanya Bendahara/Admin).
import { createClient } from '@supabase/supabase-js'
import { collection, doc, getDocs, orderBy, query, writeBatch, serverTimestamp, getDoc } from '@/services/basisdata'
import { db, auth, DOMAIN_AKUN } from './supabase'

export async function daftarPengguna() {
  const s = await getDocs(query(collection(db, 'pengguna'), orderBy('nama')))
  return s.docs.map((d) => ({ uid: d.id, ...d.data() }))
}

/** Password sementara yang mudah dibacakan: 3 huruf + 4 angka + 1 huruf, mis. "Kbt4819m" */
export function passwordSementara() {
  const huruf = 'abcdefghjkmnpqrstuvwxyz'
  const acak = (s) => s[crypto.getRandomValues(new Uint32Array(1))[0] % s.length]
  const angka = String(crypto.getRandomValues(new Uint32Array(1))[0] % 10000).padStart(4, '0')
  return acak(huruf).toUpperCase() + acak(huruf) + acak(huruf) + angka + acak(huruf)
}

/**
 * Membuat akun login Supabase tanpa mengeluarkan Admin yang sedang login (klien kedua tanpa sesi tersimpan).
 * Syarat: di Supabase → Authentication → Sign In / Providers → Email, "Confirm email" dimatikan.
 * Hasil: id akun Supabase.
 */
export async function buatAkunLogin(emailLogin, sandi) {
  const kedua = createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_KUNCI, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: `sibos-pembuat-${Date.now()}` },
  })
  const { data, error } = await kedua.auth.signUp({ email: emailLogin, password: sandi })
  if (error) {
    if (/already|registered|exists/i.test(error.message)) throw new Error('Email ini sudah terdaftar di SIBOS.')
    throw new Error(error.message)
  }
  if (!data.user || (data.user.identities && data.user.identities.length === 0)) throw new Error('Email ini sudah terdaftar di SIBOS.')
  if (!data.session) throw new Error('Akun dibuat tetapi menunggu konfirmasi email. Matikan "Confirm email" di Supabase → Authentication → Email.')
  await kedua.auth.signOut().catch(() => {})
  return data.user.id
}

export async function buatPengguna({ username, nama, email, peran, nip, id_pegawai: idPegawai }) {
  const u = username.trim().toLowerCase()
  if (!/^[a-z0-9._]{3,30}$/.test(u)) throw new Error('Username 3–30 karakter: huruf kecil, angka, titik, atau garis bawah.')
  if ((await getDoc(doc(db, 'akun_login', u))).exists()) throw new Error(`Username "${u}" sudah dipakai.`)
  const emailLogin = (email || '').trim().toLowerCase() || `${u}@${DOMAIN_AKUN}`
  const sandi = passwordSementara()

  const uid = await buatAkunLogin(emailLogin, sandi)

  const b = writeBatch(db)
  b.set(doc(db, 'pengguna', uid), {
    username: u, nama, email: email ? emailLogin : '', nip: nip || '', id_pegawai: idPegawai || '', peran, aktif: true,
    wajib_ganti_password: true, dibuat: serverTimestamp(), dibuat_oleh: auth.currentUser.uid,
  })
  b.set(doc(db, 'akun_login', u), { email: emailLogin })
  b.set(doc(collection(db, 'log_aktivitas')), {
    uid: auth.currentUser.uid, aksi: 'tambah', keterangan: `Membuat akun ${nama} (@${u}) dengan peran ${peran.join(', ')}`,
    koleksi: 'pengguna', id_dokumen: uid, sebelum: null, sesudah: { username: u, peran }, waktu: serverTimestamp(), perangkat: navigator.userAgent.slice(0, 160),
  })
  await b.commit()
  return { uid, username: u, password: sandi }
}

export async function ubahPeran(target, peran, aktif = true) {
  const b = writeBatch(db)
  b.update(doc(db, 'pengguna', target.uid), { peran, aktif, diubah: serverTimestamp(), diubah_oleh: auth.currentUser.uid })
  b.set(doc(collection(db, 'log_aktivitas')), {
    uid: auth.currentUser.uid, aksi: 'ubah', keterangan: `Mengubah peran ${target.nama}: ${peran.join(', ') || '(tanpa peran)'}${aktif ? '' : ' — dinonaktifkan'}`,
    koleksi: 'pengguna', id_dokumen: target.uid, sebelum: { peran: target.peran, aktif: target.aktif }, sesudah: { peran, aktif },
    waktu: serverTimestamp(), perangkat: navigator.userAgent.slice(0, 160),
  })
  await b.commit()
}
