import { keIso } from '@/utils/format'
import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { doc, getDoc, updateDoc, serverTimestamp, panggilFungsi, bersihkanLuring, hangatkan } from '@/services/basisdata'
import { supabase, db, modePratinjau, DOMAIN_AKUN, muatSesi, setelSesi, uidDari } from '@/services/supabase'
import { catatAktivitas } from '@/services/log'
import { PEMILIK_AWAL } from '@/config/sekolahAwal'
import { HAK } from '@/config/peran'

// Login memakai username ATAU email. Username dipetakan ke email di belakang layar:
//  - email asli bila pengguna mendaftarkan email (koleksi akun_login/{username})
//  - email sintetis username@akun.sibos-smpn19.id bila tidak punya email (reset oleh Admin)
// Login & sesi memakai Supabase Auth. UID SIBOS = UID lama Firebase (app_metadata.uid_sibos) atau id akun Supabase.
// Tabel per jenis di Table Editor Supabase (view hanya-baca) disegarkan sekali sehari saat Bendahara membuka SIBOS
function segarkanTabelHarian() {
  try {
    const hari = keIso()
    if (localStorage.getItem('sibos.tabelDisegarkan') === hari) return
    panggilFungsi('sibos_segarkan_tabel').then(() => localStorage.setItem('sibos.tabelDisegarkan', hari)).catch(() => {})
    panggilFungsi('sibos_kapasitas').catch(() => {}) // catat ukuran database harian (grafik kapasitas)
  } catch { /* abaikan */ }
}

export const useAuth = defineStore('auth', () => {
  const pengguna = ref(null) // { uid, username, nama, peran[], wajib_ganti_password, email }
  const siap = ref(false)
  const akunFirebase = ref(null)

  const peran = computed(() => pengguna.value?.peran || [])
  // Bendahara Kas saja (tanpa peran lain): hanya menu Kas Lain & Iuran
  const hanyaKas = computed(() => peran.value.length > 0 && peran.value.every((p) => p === 'bendahara_kas'))
  // Tata Usaha saja: hanya Administrasi (surat-menyurat) & Data Pegawai
  const hanyaTu = computed(() => peran.value.length > 0 && peran.value.every((p) => p === 'tata_usaha'))
  const punyaPeran = (...daftar) => (daftar.length === 0 ? !hanyaKas.value && !hanyaTu.value : daftar.some((p) => peran.value.includes(p)))
  const isAdmin = computed(() => peran.value.includes('bendahara'))
  /** Hak per fitur (config/peran.js → HAK), mis. bisa('belanja') untuk Bendahara & Bendahara Pembantu */
  const bisa = (fitur) => (HAK[fitur] || ['bendahara']).some((p) => peran.value.includes(p))

  async function emailDariUsername(masukan) {
    const u = masukan.trim().toLowerCase()
    if (u.includes('@')) return { email: u, asli: true }
    const email = await panggilFungsi('sibos_email_login', { nama_pengguna: u }).catch(() => null)
    return { email: email || `${u}@${DOMAIN_AKUN}`, asli: !!email && !email.endsWith(DOMAIN_AKUN) }
  }

  // user: akun Supabase → { uid, email }
  async function muatProfil(userSupabase) {
    const user = { uid: uidDari(userSupabase), email: (userSupabase.email || '').toLowerCase() }
    akunFirebase.value = user
    // Luring dan profil belum ada di perangkat: jangan keluarkan akun, cukup gagal muat
    const snap = await getDoc(doc(db, 'pengguna', user.uid)).catch((e) => { if (e?.code === 'luring') throw e; return null })
    if (snap?.exists() && snap.data().aktif !== false) {
      pengguna.value = { uid: user.uid, ...snap.data(), ...(pemulihan.value ? { wajib_ganti_password: true } : {}) }
      setTimeout(() => hangatkan(), 4000) // salin data ke perangkat untuk dipakai luring
      if ((pengguna.value.peran || []).includes('bendahara')) segarkanTabelHarian()
      return
    }
    await supabase.auth.signOut()
    akunFirebase.value = null
    throw new Error('Akun belum terdaftar atau dinonaktifkan. Hubungi Bendahara.')
  }

  // Tautan "lupa password" dari email membuka SIBOS dalam mode pemulihan → wajib membuat password baru
  const pemulihan = ref(false)
  let mulaiJanji = null
  function mulai() {
    if (modePratinjau) { siap.value = true; return Promise.resolve() }
    if (mulaiJanji) return mulaiJanji
    supabase.auth.onAuthStateChange((e, s) => {
      setelSesi(s, e === 'SIGNED_OUT')
      if (e === 'PASSWORD_RECOVERY') {
        pemulihan.value = true
        if (pengguna.value) pengguna.value = { ...pengguna.value, wajib_ganti_password: true }
      }
      if (e === 'SIGNED_OUT') { pengguna.value = null; akunFirebase.value = null; bersihkanLuring() }
    })
    mulaiJanji = (async () => {
      try {
        const s = await muatSesi()
        if (s?.user) await muatProfil(s.user); else { pengguna.value = null; akunFirebase.value = null }
      } catch { pengguna.value = null }
      siap.value = true
    })()
    return mulaiJanji
  }

  async function masuk(username, password) {
    try { localStorage.setItem('sibos_aktif_terakhir', String(Date.now())) } catch { /* abaikan */ } // hitungan keluar otomatis mulai dari login
    if (modePratinjau) {
      pengguna.value = {
        uid: 'pratinjau', username: username || 'ramli', nama: 'Ramli, S.Pd., M.Pd., Gr.', email: PEMILIK_AWAL.email,
        peran: ['bendahara', 'tim_bos'], wajib_ganti_password: false, aktif: true,
      }
      return
    }
    const { email } = await emailDariUsername(username)
    const { data, error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) {
      if (error.status === 429 || /rate/i.test(error.message)) throw new Error('Terlalu banyak percobaan. Coba lagi beberapa menit lagi.')
      if (/invalid|credentials|not found/i.test(error.message)) throw new Error('Username atau password salah.')
      throw new Error(error.message)
    }
    setelSesi(data.session)
    await muatProfil(data.user)
    if (pengguna.value) await catatAktivitas('masuk', 'Masuk ke SIBOS')
  }

  async function muatUlangProfil() {
    const { data } = await supabase.auth.getUser()
    if (data?.user) await muatProfil(data.user)
  }

  async function buatPassword(baru) {
    if (modePratinjau) { pengguna.value.wajib_ganti_password = false; return }
    const { error } = await supabase.auth.updateUser({ password: baru })
    if (error) throw new Error(/different|same/i.test(error.message) ? 'Password baru harus berbeda dari password lama.' : /weak|short|least/i.test(error.message) ? 'Password terlalu lemah. Gunakan minimal 8 karakter.' : error.message)
    pemulihan.value = false
    await updateDoc(doc(db, 'pengguna', pengguna.value.uid), { wajib_ganti_password: false, password_diubah: serverTimestamp() })
    pengguna.value.wajib_ganti_password = false
    await catatAktivitas('ubah_password', 'Membuat password baru')
  }

  // Hasil: 'terkirim' (tautan ke email) atau 'hubungi_admin' (tidak punya email)
  async function lupaPassword(username) {
    if (modePratinjau) return 'terkirim'
    const { email, asli } = await emailDariUsername(username)
    if (!asli) return 'hubungi_admin'
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${location.origin}${import.meta.env.BASE_URL}` })
    if (error) throw new Error(/rate/i.test(error.message) ? 'Batas pengiriman email tercapai. Coba lagi satu jam lagi atau minta Bendahara mereset password.' : error.message)
    return 'terkirim'
  }

  async function keluar() {
    if (!modePratinjau) { if (pengguna.value) await catatAktivitas('keluar', 'Keluar dari SIBOS').catch(() => {}); await supabase.auth.signOut() }
    pengguna.value = null
    akunFirebase.value = null
  }

  return {
    pengguna, siap, peran, isAdmin, bisa, hanyaKas, hanyaTu, akunFirebase,
    punyaPeran, mulai, masuk, muatUlangProfil, buatPassword, lupaPassword, keluar,
  }
})
