// Koneksi SIBOS ke Supabase (database Postgres + login).
// Konfigurasi dibaca dari VITE_SUPABASE_URL dan VITE_SUPABASE_KUNCI (kunci publishable, memang publik;
// keamanan data dijaga aturan RLS dan fungsi sibos_tulis di database).
// Bila konfigurasi belum diisi, SIBOS berjalan dalam "Mode Pratinjau" tanpa koneksi data.
import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const kunci = import.meta.env.VITE_SUPABASE_KUNCI

export const modePratinjau = !url || !kunci

export const supabase = modePratinjau
  ? null
  : createClient(url, kunci, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce', storageKey: 'sibos-auth' } })

let sesi = null
if (supabase) supabase.auth.onAuthStateChange((_e, s) => { sesi = s })

/** Muat sesi tersimpan (dipanggil sekali saat aplikasi mulai) */
export async function muatSesi() {
  if (!supabase) return null
  sesi = (await supabase.auth.getSession()).data.session
  return sesi
}
export const setelSesi = (s) => { sesi = s }

/** UID SIBOS: UID lama dari Firebase (app_metadata.uid_sibos) atau id akun Supabase untuk akun baru */
export const uidDari = (user) => user?.app_metadata?.uid_sibos || user?.id || null

// Pengganti objek `auth` Firebase yang dipakai di banyak layanan (auth.currentUser.uid / email / getIdToken)
export const auth = modePratinjau
  ? null
  : {
      get currentUser() {
        const u = sesi?.user
        if (!u) return null
        return {
          uid: uidDari(u),
          email: u.email || '',
          idAuth: u.id,
          getIdToken: async () => (await supabase.auth.getSession()).data.session?.access_token || '',
        }
      },
    }

export const db = modePratinjau ? null : { sibos: true }

// Domain email sintetis untuk pengguna tanpa email (username → email di belakang layar)
export const DOMAIN_AKUN = 'akun.sibos-smpn19.id'
