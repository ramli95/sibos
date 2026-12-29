// Penyimpanan luring SIBOS (IndexedDB): salinan dokumen untuk dibaca saat tidak ada jaringan, dan antrean
// penulisan yang dikirim ke database (sibos_tulis) begitu online lagi. Tanpa IndexedDB (mis. pengujian) memakai memori.
// Fungsi murni terapkanOp / cocokSaring / urutkanBaris meniru aturan di database (private.gabung, perbarui, bersihkan, nilai).
import { reactive } from 'vue'

/** Keadaan yang ditampilkan di layar (indikator luring/sinkron) */
export const keadaanLuring = reactive({ luring: typeof navigator !== 'undefined' ? !navigator.onLine : false, antrean: 0, gagal: 0, menyinkron: false, terakhir: '', siap: false })

/* ======================= Penyimpanan ======================= */
const NAMA_DB = 'sibos-luring'
const TOKO = ['dok', 'antrean', 'gagal', 'meta']
let janjiDb = null
const memori = { dok: new Map(), antrean: new Map(), gagal: new Map(), meta: new Map() }
let noMemori = 0
const BATAS_TRANSAKSI = 15000

function bukaDb() {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null)
  return (janjiDb ??= new Promise((beri) => {
    // Pembukaan yang tidak pernah dijawab peramban (penyimpanan HP penuh/terkunci) tidak boleh menahan aplikasi:
    // sesudah 4 detik SIBOS jalan tanpa salinan perangkat, dan dicoba lagi 1 menit kemudian.
    let r, beres = false
    const ok = (d) => { if (beres) { d?.close?.(); return } beres = true; clearTimeout(jam); if (!d) setTimeout(() => { if (!memori.antrean.size) janjiDb = null }, 60000); beri(d) }
    const jam = setTimeout(() => ok(null), 4000)
    try { r = indexedDB.open(NAMA_DB, 1) } catch { ok(null); return }
    r.onupgradeneeded = () => {
      const d = r.result
      const dok = d.createObjectStore('dok', { keyPath: 'jalur' })
      dok.createIndex('koleksi', 'koleksi')
      d.createObjectStore('antrean', { keyPath: 'no', autoIncrement: true })
      d.createObjectStore('gagal', { keyPath: 'no', autoIncrement: true })
      d.createObjectStore('meta')
    }
    r.onsuccess = () => {
      const d = r.result
      d.onclose = () => { janjiDb = null } // ditutup paksa peramban → dibuka lagi saat diperlukan
      d.onversionchange = () => { d.close(); janjiDb = null }
      ok(d)
    }
    r.onerror = () => ok(null)
    r.onblocked = () => ok(null)
  }))
}

const janji = (req) => new Promise((ok, gagal) => { req.onsuccess = () => ok(req.result); req.onerror = () => gagal(req.error) })

async function kerjakan(toko, mode, fn) {
  const db = await bukaDb()
  if (!db) return fn(null)
  let t
  try { t = db.transaction(toko, mode) } catch (e) { janjiDb = null; throw e } // sambungan lama sudah tertutup
  const selesai = new Promise((ok, gagal) => { t.oncomplete = ok; t.onerror = () => gagal(t.error); t.onabort = () => gagal(t.error) })
  selesai.catch(() => {})
  let jam
  const batas = new Promise((_, gagal) => { jam = setTimeout(() => { try { t.abort() } catch { /* sudah selesai */ } gagal(new Error('Penyimpanan perangkat tidak menjawab.')) }, BATAS_TRANSAKSI) })
  try {
    return await Promise.race([(async () => { const hasil = await fn(t.objectStore(toko)); await selesai; return hasil })(), batas])
  } finally { clearTimeout(jam) }
}

export async function simpanDok(baris) {
  if (!baris.length) return
  await kerjakan('dok', 'readwrite', (s) => {
    for (const b of baris) {
      const isi = { jalur: b.jalur, koleksi: b.koleksi || koleksiDari(b.jalur), data: b.data ?? {}, versi: b.versi || 0 }
      if (s) s.put(isi); else memori.dok.set(isi.jalur, isi)
    }
  })
}
export async function hapusDok(jalur) {
  if (!jalur.length) return
  await kerjakan('dok', 'readwrite', (s) => { for (const j of jalur) { if (s) s.delete(j); else memori.dok.delete(j) } })
}
export const ambilDok = (jalur) => kerjakan('dok', 'readonly', async (s) => (s ? (await janji(s.get(jalur))) || null : memori.dok.get(jalur) || null))
export const dokKoleksi = (koleksi) => kerjakan('dok', 'readonly', async (s) => (s ? janji(s.index('koleksi').getAll(koleksi)) : [...memori.dok.values()].filter((d) => d.koleksi === koleksi)))
/** Dokumen subkoleksi bernama sama di satu akar, mis. pegawai/<id>/rahasia */
export const dokGrup = (akar, sub) => kerjakan('dok', 'readonly', async (s) => (s ? await janji(s.index('koleksi').getAll(IDBKeyRange.bound(`${akar}/`, `${akar}/\uffff`))) : [...memori.dok.values()]).filter((d) => d.koleksi.startsWith(`${akar}/`) && d.koleksi.endsWith(`/${sub}`)))
export const semuaJalur = () => kerjakan('dok', 'readonly', async (s) => (s ? janji(s.getAllKeys()) : [...memori.dok.keys()]))
export const kosongkanDok = () => kerjakan('dok', 'readwrite', (s) => { if (s) s.clear(); else memori.dok.clear() })

const tambah = (toko, isi) => kerjakan(toko, 'readwrite', async (s) => {
  if (s) return janji(s.add(isi))
  const no = ++noMemori
  memori[toko].set(no, { ...isi, no })
  return no
})
const daftar = (toko) => kerjakan(toko, 'readonly', async (s) => (s ? janji(s.getAll()) : [...memori[toko].values()]))
const buang = (toko, no) => kerjakan(toko, 'readwrite', (s) => { if (s) s.delete(no); else memori[toko].delete(no) })
export const tambahAntrean = (isi) => tambah('antrean', isi)
export const daftarAntrean = () => daftar('antrean')
export const hapusAntrean = (no) => buang('antrean', no)
export const tambahGagal = (isi) => tambah('gagal', isi)
export const daftarGagal = () => daftar('gagal')
export const hapusGagal = (no) => buang('gagal', no)

export const bacaMeta = (k) => kerjakan('meta', 'readonly', async (s) => (s ? janji(s.get(k)) : memori.meta.get(k)))
export const tulisMeta = (k, v) => kerjakan('meta', 'readwrite', (s) => { if (s) s.put(v, k); else memori.meta.set(k, v) })

/** Hapus semua isi penyimpanan luring (dipakai saat keluar / ganti akun dan pengujian) */
export async function kosongkanSemua({ kecualiAntrean = false } = {}) {
  for (const t of TOKO) {
    if (kecualiAntrean && (t === 'antrean' || t === 'gagal')) continue
    await kerjakan(t, 'readwrite', (s) => { if (s) s.clear(); else memori[t].clear() })
  }
}

export const koleksiDari = (jalur) => String(jalur).split('/').slice(0, -1).join('/')

/* ======================= Aturan penulisan (sama dengan database) ======================= */
const objek = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
const sentinel = (v) => objek(v) && '__op' in v
const salin = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)))
const sama = (a, b) => JSON.stringify(a) === JSON.stringify(b)
const waktuKini = () => new Date().toISOString()

function nilaiKhusus(lama, v) {
  if (v.__op === 'ts') return waktuKini()
  if (v.__op === 'inc') return (typeof lama === 'number' ? lama : 0) + Number(v.n || 0)
  const arr = Array.isArray(lama) ? lama : []
  if (v.__op === 'union') return [...arr, ...(v.v || []).filter((e) => !arr.some((x) => sama(x, e)))]
  if (v.__op === 'remove') return arr.filter((e) => !(v.v || []).some((x) => sama(x, e)))
  return lama
}
function bersihkan(baru) {
  if (!objek(baru)) return salin(baru)
  const h = {}
  for (const [k, v] of Object.entries(baru)) {
    if (sentinel(v)) { if (v.__op !== 'hapus') h[k] = nilaiKhusus(undefined, v) } else h[k] = objek(v) ? bersihkan(v) : salin(v)
  }
  return h
}
function gabung(lama, baru) {
  const h = objek(lama) ? salin(lama) : {}
  for (const [k, v] of Object.entries(baru || {})) {
    if (sentinel(v)) { if (v.__op === 'hapus') delete h[k]; else h[k] = nilaiKhusus(h[k], v) } else if (objek(v) && objek(h[k])) h[k] = gabung(h[k], v)
    else h[k] = objek(v) ? bersihkan(v) : salin(v)
  }
  return h
}
function perbarui(lama, ubah) {
  const h = objek(lama) ? salin(lama) : {}
  for (const [k, v] of Object.entries(ubah || {})) {
    const p = k.split('.')
    let o = h
    for (const s of p.slice(0, -1)) { if (!objek(o[s])) o[s] = {}; o = o[s] }
    const akhir = p[p.length - 1]
    if (sentinel(v) && v.__op === 'hapus') delete o[akhir]
    else o[akhir] = sentinel(v) ? nilaiKhusus(o[akhir], v) : bersihkan(v)
  }
  return h
}

/** Data dokumen setelah satu operasi; null = dokumen terhapus. lama = data sebelumnya (null bila belum ada) */
export function terapkanOp(lama, op) {
  if (op.jenis === 'delete') return null
  if (op.jenis === 'update') return perbarui(lama, op.data)
  return op.merge ? gabung(lama, op.data || {}) : bersihkan(op.data || {})
}

/* ======================= Kueri di perangkat ======================= */
const ambilField = (data, field) => field.split('.').reduce((o, k) => (o == null ? undefined : o[k]), data)
// Sama dengan jsonb @> : objek/array cukup memuat, nilai lain harus sama
function memuat(a, b) {
  if (Array.isArray(b)) return Array.isArray(a) && b.every((x) => a.some((y) => memuat(y, x)))
  if (objek(b)) return objek(a) && Object.entries(b).every(([k, v]) => memuat(a[k], v))
  return a === b
}
function banding(a, b) {
  if (typeof a === 'number' && typeof b === 'number') return a - b
  const x = typeof a === 'string' ? a : JSON.stringify(a)
  const y = typeof b === 'string' ? b : JSON.stringify(b)
  return x < y ? -1 : x > y ? 1 : 0
}

/** saring: [{ field, op, value }] dengan value sudah dalam bentuk database */
export function cocokSaring(data, saring) {
  return (saring || []).every((s) => {
    const f = ambilField(data, s.field)
    const v = s.value
    if (s.op === '==') return memuat(f, v)
    if (s.op === 'array-contains') return memuat(f, [v])
    if (s.op === 'in') return (v || []).some((x) => memuat(f, x))
    if (f === undefined || f === null) return false
    if (s.op === '!=') return !sama(f, v)
    const c = banding(f, v)
    return s.op === '<' ? c < 0 : s.op === '<=' ? c <= 0 : s.op === '>' ? c > 0 : s.op === '>=' ? c >= 0 : false
  })
}

export function urutkanBaris(baris, urut = []) {
  return [...baris].sort((a, b) => {
    for (const u of urut) {
      const x = ambilField(a.data, u.field)
      const y = ambilField(b.data, u.field)
      const kosongX = x === undefined || x === null
      const kosongY = y === undefined || y === null
      if (kosongX || kosongY) { if (kosongX !== kosongY) return kosongX ? 1 : -1; continue } // nulls last
      const c = banding(x, y)
      if (c) return u.arah === 'desc' ? -c : c
    }
    return a.jalur < b.jalur ? -1 : a.jalur > b.jalur ? 1 : 0
  })
}

/** Galat karena jaringan (bukan ditolak database) → boleh beralih ke mode luring */
export function galatJaringan(e) {
  if (!e) return false
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true
  const p = `${e.name || ''} ${e.message || ''} ${e.details || ''}`
  return /Failed to fetch|NetworkError|Load failed|fetch failed|Network request failed|ERR_INTERNET|ERR_NETWORK|AuthRetryableFetchError/i.test(p)
}
