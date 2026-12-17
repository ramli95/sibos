// Status keaktifan, instansi induk, dan pilihan data pegawai (Gelombang 2).
import { keIso } from '@/utils/format'
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

// No. 6: pegawai nonaktif tetap tercatat, tetapi tidak muncul lagi sebagai penerima setelah tanggal nonaktif
export const STATUS_AKTIF = {
  aktif: { label: 'Aktif bertugas', ikon: 'UserCheck' },
  pensiun: { label: 'Pensiun', ikon: 'Armchair' },
  meninggal: { label: 'Meninggal dunia', ikon: 'Flower2' },
  pindah: { label: 'Pindah tugas', ikon: 'ArrowRightLeft' },
  berhenti: { label: 'Berhenti / mengundurkan diri', ikon: 'UserMinus' },
}

/** Masih aktif pada tanggal tertentu ('yyyy-mm-dd'; bawaan hari ini). Nonaktif berlaku mulai tanggal_nonaktif. */
export function masihAktif(p, tanggal = iso(new Date())) {
  if (!p) return false
  const st = p.status_aktif || (p.aktif === false ? 'berhenti' : 'aktif')
  if (st === 'aktif') return true
  return !!p.tanggal_nonaktif && String(tanggal).slice(0, 10) < p.tanggal_nonaktif
}

// No. 57: guru dari instansi lain (mis. Kemenag) tetap terdata di sekolah, tetapi gajinya tidak diurus sekolah
export const INSTANSI = {
  pemkot: 'Pemerintah Kota Makassar',
  kemenag: 'Kementerian Agama (guru bantu)',
  lainnya: 'Instansi lain (diperbantukan)',
}
export const gajiDiSekolah = (p) => (p?.instansi_induk || 'pemkot') === 'pemkot'

// No. 2: pilihan Status Dapodik & jenis ASN
export const STATUS_DAPODIK = ['Terdaftar di Dapodik', 'Belum terdaftar', 'Dalam proses pengajuan', 'Tidak wajib (bukan PTK sekolah)']
export const JENIS_ASN = { PNS: ['PNS', 'CPNS'], PPPK: ['PPPK Penuh Waktu', 'PPPK Paruh Waktu'] }

// No. 4: KGB berhenti pada masa kerja golongan 32 tahun
export const MKG_MAKS = 32

/** Data yang belum lengkap (untuk pengingat WhatsApp) */
export function dataKurang(p, { rahasia = false } = {}) {
  const asn = ['PNS', 'PPPK'].includes(p.status_kepegawaian)
  const cek = [
    ['nip', 'NIP', asn], ['nuptk', 'NUPTK', true], ['tanggal_lahir', 'Tanggal lahir', true], ['jabatan', 'Jabatan', true],
    ['golongan', 'Golongan', asn], ['tmt_kgb_terakhir', 'TMT KGB terakhir', asn], ['sk_kp_nomor', 'Nomor SK pangkat terakhir', asn],
    ['sk_kgb_nomor', 'Nomor SK KGB terakhir', asn], ['status_dapodik', 'Status Dapodik', true], ['no_wa', 'Nomor WhatsApp', true],
    ['nik', 'NIK', rahasia], ['npwp', 'NPWP', rahasia], ['status_kawin', 'Status kawin', rahasia], ['no_rekening', 'Nomor rekening', rahasia],
    ['berkas_sk_penugasan', 'Berkas SK penugasan/SK honor (PDF)', !asn], ['berkas_kp', 'Berkas SK pangkat terakhir (PDF)', rahasia && asn], ['berkas_kgb', 'Berkas SK KGB terakhir (PDF)', rahasia && asn],
  ]
  return cek.filter(([k, , wajib]) => wajib && (p[k] === '' || p[k] == null || (typeof p[k] === 'object' && !p[k]?.tautan))).map(([, l]) => l)
}

/* ---------- Riwayat karier: SK pangkat (KP) & SK KGB ---------- */
// Setiap SK yang pernah dicatat/diunggah disimpan di riwayat_sk (data rahasia) agar tetap bisa dilihat & dicetak.
// { id, jenis: 'kp' | 'kgb', nomor, tanggal, tmt, golongan, mkg, berkas: { id_berkas_drive, tautan, nama }, dicatat }
export const JENIS_SK = { kp: { label: 'SK Pangkat/Golongan/Jabatan', singkat: 'KP', ikon: 'Award' }, kgb: { label: 'SK/Pemberitahuan KGB', singkat: 'KGB', ikon: 'TrendingUp' }, tugas: { label: 'SK Penugasan (Honor)', singkat: 'SK Tugas', ikon: 'FileBadge' } }

const kunciSk = (x) => `${x.jenis}|${String(x.nomor || '').trim()}|${x.tmt || ''}|${x.berkas?.id_berkas_drive || ''}`

/** Gabungkan SK terakhir yang sedang tercatat di data pegawai ke riwayat (tanpa duplikat) */
export function riwayatDenganTerkini(p, mkg = null) {
  const r = Array.isArray(p.riwayat_sk) ? [...p.riwayat_sk] : []
  const kini = [
    { jenis: 'kp', nomor: p.sk_kp_nomor, tanggal: p.sk_kp_tanggal, tmt: p.sk_kp_tmt, golongan: p.golongan, berkas: p.berkas_kp || null },
    { jenis: 'kgb', nomor: p.sk_kgb_nomor, tanggal: p.sk_kgb_tanggal, tmt: p.tmt_kgb_terakhir, golongan: p.golongan, mkg, berkas: p.berkas_kgb || null },
    ...(['PNS', 'PPPK'].includes(p.status_kepegawaian) ? [] : [{ jenis: 'tugas', nomor: p.sk_penugasan, tanggal: p.sk_penugasan_tanggal, tmt: p.sk_penugasan_tmt, berkas: p.berkas_sk_penugasan || null }]),
  ].filter((x) => x.nomor || x.berkas?.tautan)
  for (const x of kini) {
    const ada = r.find((y) => kunciSk(y) === kunciSk(x))
    if (ada) continue
    // SK yang sama (nomor & TMT sama) tetapi berkasnya baru → perbarui berkas, berkas lama tetap tercatat sebagai entri tersendiri
    r.push({ id: `${x.jenis}-${Date.now().toString(36)}-${r.length}`, ...x, dicatat: keIso() })
  }
  return r.sort((a, b) => String(b.tmt || b.tanggal || '').localeCompare(String(a.tmt || a.tanggal || '')))
}

/* ---------- Mencocokkan penerima (mis. data pindahan tanpa id) dengan Data Pegawai ---------- */
const namaDasar = (n) => String(n || '').split(',')[0].toLowerCase().replace(/\b(dg|daeng)\b\.?/g, 'dg').replace(/[^a-z]/g, '')
function jarak(a, b) {
  const m = a.length, n = b.length
  if (!m || !n) return Math.max(m, n)
  let pr = Array.from({ length: n + 1 }, (_, j) => j)
  for (let i = 1; i <= m; i++) {
    const kini = [i]
    for (let j = 1; j <= n; j++) kini[j] = Math.min(pr[j] + 1, kini[j - 1] + 1, pr[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    pr = kini
  }
  return pr[n]
}
/** Pegawai yang cocok untuk seorang penerima: lewat id, NIP, lalu kemiripan nama (≥ 75%) */
export function cocokPegawai(x, daftar = []) {
  if (!x) return null
  if (x.id) { const p = daftar.find((y) => y.id === x.id); if (p) return p }
  const nip = String(x.nip || '').replace(/\D/g, '')
  if (nip.length >= 8) { const p = daftar.find((y) => String(y.nip || '').replace(/\D/g, '') === nip); if (p) return p }
  const a = namaDasar(x.nama)
  if (a.length < 3) return null
  let terbaik = null
  let skor = 0
  daftar.forEach((y) => {
    const b = namaDasar(y.nama)
    if (!b) return
    const s = a === b ? 1 : (a.includes(b) || b.includes(a)) && Math.min(a.length, b.length) >= 5 ? 0.9 : 1 - jarak(a, b) / Math.max(a.length, b.length)
    if (s > skor) { skor = s; terbaik = y }
  })
  return skor >= 0.75 ? terbaik : null
}

/** Peringkat jabatan untuk urutan daftar hadir: Kepala Sekolah → Wakasek → Koordinator/Bendahara → Guru → Tendik → lainnya */
export function peringkatJabatan(p) {
  const j = String(p?.jabatan || '').toLowerCase()
  if (/kepala\s*(sekolah|uptd|upt)/.test(j)) return 0
  if (/wakil|wakasek|waka\b/.test(j)) return 1
  if (/kepala\s*(perpus|lab|tata\s*usaha|tu\b)|koordinator|bendahara|pembina/.test(j)) return 2
  if (/guru/.test(j)) return 3
  if (/tata usaha|staf|operator|pustakawan|laboran|administrasi|tendik|tenaga/.test(j)) return 4
  if (/satpam|keamanan|kebersihan|cleaning|penjaga|sopir|caraka/.test(j)) return 5
  return 6
}
/** Urut pegawai menurut jabatan, lalu ASN lebih dulu, lalu nama */
export const urutJabatan = (daftar = []) => [...daftar].sort((a, b) =>
  peringkatJabatan(a) - peringkatJabatan(b) || (a.nip ? 0 : 1) - (b.nip ? 0 : 1) || String(a.nama || '').localeCompare(String(b.nama || ''), 'id'))

/* ---------- Urutan formal daftar hadir ----------
 * Kepala Sekolah → Wakasek → kepala-kepala lain (perpustakaan, lab, TU) → PNS (pangkat/golongan tertinggi, lalu
 * masa kerja terlama) → PPPK (golongan tertinggi), penuh waktu lalu paruh waktu → honorer/lainnya. */
const ROMAWI = { I: 1, II: 2, III: 3, IV: 4, V: 5, VI: 6, VII: 7, VIII: 8, IX: 9, X: 10, XI: 11, XII: 12, XIII: 13, XIV: 14, XV: 15, XVI: 16, XVII: 17 }
/** "IV/b" → 42, "III/c" → 33, "IX" → 90; tidak dikenal → 0 */
export function nilaiGolongan(g = '') {
  const t = String(g || '').toUpperCase()
  const m = t.match(/\b([IVX]+)\s*\/\s*([A-E])\b/) || t.trim().match(/^([IVX]+)$/) || t.match(/,\s*([IVX]+)\s*$/)
  return m && ROMAWI[m[1]] ? ROMAWI[m[1]] * 10 + (m[2] ? m[2].charCodeAt(0) - 64 : 0) : 0
}
function kelompokStatus(p) {
  const s = `${p?.jenis_asn || ''} ${p?.status_kepegawaian || p?.status || ''}`.toLowerCase()
  if (/pppk|p3k/.test(s)) return /paruh/.test(s) ? 2 : 1 // PPPK penuh waktu → PPPK paruh waktu
  if (/pns|asn|cpns/.test(s) || (!s.trim() && String(p?.nip || '').replace(/\D/g, '').length === 18)) return 0
  return 3
}
// TMT CPNS dari NIP (digit 9–14: tahun+bulan) — makin kecil makin lama masa kerjanya
const tmtNip = (p) => { const n = String(p?.nip || '').replace(/\D/g, ''); return n.length === 18 ? Number(n.slice(8, 14)) : 999999 }
export function peringkatFormal(p) {
  const j = String(p?.jabatan || '').toLowerCase()
  if (/kepala\s*(sekolah|uptd|upt)/.test(j)) return 0
  if (/wakil|wakasek|waka\b/.test(j)) return 1
  if (/^kepala\b|kepala\s*(perpus|lab|tata\s*usaha|tu\b|bengkel)|koordinator/.test(j)) return 2
  return 3 + kelompokStatus(p)
}
export const urutFormal = (daftar = []) => [...daftar].sort((a, b) =>
  peringkatFormal(a) - peringkatFormal(b) || nilaiGolongan(b.golongan || b.pangkat) - nilaiGolongan(a.golongan || a.pangkat) || tmtNip(a) - tmtNip(b) ||
  String(a.nama || '').localeCompare(String(b.nama || ''), 'id'))
