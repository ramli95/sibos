// Lapisan data SIBOS di atas Supabase dengan cara pakai yang sama seperti Firestore
// (doc, collection, getDoc, getDocs, query, where, orderBy, limit, writeBatch, runTransaction, onSnapshot, …).
// Semua dokumen disimpan di tabel public.dokumen (jalur, koleksi, id, data jsonb, versi).
// Pembacaan lewat REST + RLS; penulisan selalu lewat fungsi database sibos_tulis (satu transaksi, aturan akses diperiksa di sana).
// Mode luring: setiap pembacaan disalin ke IndexedDB; tanpa jaringan, pembacaan dilayani dari salinan itu dan
// penulisan masuk antrean (diterapkan ke salinan) lalu dikirim berurutan begitu online lagi.
import { supabase, auth } from './supabase'
import { pesanRamah, galatSibuk } from '@/utils/pesanGalat'
import * as L from './luring'

/* ======================= Waktu ======================= */
export class Timestamp {
  constructor(seconds, nanoseconds = 0) { this.seconds = seconds; this.nanoseconds = nanoseconds }
  static fromDate(d) { const ms = d.getTime(); return new Timestamp(Math.floor(ms / 1000), (ms % 1000) * 1e6) }
  static fromMillis(ms) { return Timestamp.fromDate(new Date(ms)) }
  static now() { return Timestamp.fromDate(new Date()) }
  toDate() { return new Date(this.toMillis()) }
  toMillis() { return this.seconds * 1000 + Math.floor(this.nanoseconds / 1e6) }
  toJSON() { return this.toDate().toISOString() }
  toString() { return this.toDate().toISOString() }
  valueOf() { return this.toMillis() }
  isEqual(o) { return o instanceof Timestamp && o.toMillis() === this.toMillis() }
}

// Waktu disimpan sebagai teks ISO UTC "yyyy-mm-ddThh:mm:ss.sssZ" (tanggal biasa "yyyy-mm-dd" tetap teks)
const POLA_WAKTU = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?Z$/

function dariDb(v) {
  if (typeof v === 'string') return POLA_WAKTU.test(v) ? Timestamp.fromDate(new Date(v)) : v
  if (Array.isArray(v)) return v.map(dariDb)
  if (v && typeof v === 'object') { const o = {}; for (const k in v) o[k] = dariDb(v[k]); return o }
  return v
}

/* ======================= Nilai khusus ======================= */
class Khusus { constructor(isi) { this.isi = isi } }
export const serverTimestamp = () => new Khusus({ __op: 'ts' })
export const increment = (n) => new Khusus({ __op: 'inc', n: Number(n) })
export const arrayUnion = (...v) => new Khusus({ __op: 'union', v: v.map((x) => keDb(x)) })
export const deleteField = () => new Khusus({ __op: 'hapus' })

function keDb(v) {
  if (v === undefined) return undefined
  if (v === null) return null
  if (v instanceof Khusus) return v.isi
  if (v instanceof Timestamp) return v.toDate().toISOString()
  if (v instanceof Date) return isNaN(v) ? null : v.toISOString()
  if (v instanceof DocumentReference) return v.path
  if (typeof v === 'number') return Number.isFinite(v) ? v : null
  if (Array.isArray(v)) return v.map((x) => { const y = keDb(x); return y === undefined ? null : y })
  if (typeof v === 'object') {
    const o = {}
    for (const k in v) { const y = keDb(v[k]); if (y !== undefined) o[k] = y }
    return o
  }
  return v
}

/* ======================= Rujukan ======================= */
const ABJAD = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'
function idAcak() {
  const a = crypto.getRandomValues(new Uint8Array(20))
  return Array.from(a, (x) => ABJAD[x % ABJAD.length]).join('')
}

class DocumentReference {
  constructor(path) {
    this.path = path
    this.id = path.split('/').pop()
    this.type = 'document'
  }
  get parent() { return new CollectionReference(this.path.split('/').slice(0, -1).join('/')) }
}

class CollectionReference {
  constructor(path) {
    this.path = path
    this.id = path.split('/').pop()
    this.type = 'collection'
    this._saring = []
    this._urut = []
    this._batas = null
  }
}

const bagian = (x) => String(x).split('/').filter(Boolean)

function jalurDari(base, seg) {
  const awal = base && base.path ? bagian(base.path) : []
  return [...awal, ...seg.flatMap(bagian)]
}

export function collection(base, ...seg) {
  const p = jalurDari(base, seg)
  if (p.length % 2 !== 1) throw new Error(`Jalur koleksi tidak sah: ${p.join('/')}`)
  return new CollectionReference(p.join('/'))
}

export function doc(base, ...seg) {
  let p = jalurDari(base, seg)
  if (base instanceof CollectionReference && seg.length === 0) p = [...p, idAcak()]
  if (p.length % 2 !== 0 || p.length === 0) throw new Error(`Jalur dokumen tidak sah: ${p.join('/')}`)
  return new DocumentReference(p.join('/'))
}

/* ======================= Kueri ======================= */
export const where = (field, op, value) => ({ jenis: 'where', field, op, value })
export const orderBy = (field, arah = 'asc') => ({ jenis: 'orderBy', field, arah })
export const limit = (n) => ({ jenis: 'limit', n })

export function query(q, ...syarat) {
  const b = new CollectionReference(q.path)
  b._saring = [...(q._saring || [])]
  b._urut = [...(q._urut || [])]
  b._batas = q._batas ?? null
  for (const s of syarat) {
    if (s.jenis === 'where') b._saring.push(s)
    else if (s.jenis === 'orderBy') b._urut.push(s)
    else if (s.jenis === 'limit') b._batas = s.n
  }
  return b
}

/* ======================= Snapshot ======================= */
class DocumentSnapshot {
  constructor(ref, baris) {
    this.ref = ref
    this.id = ref.id
    this._ada = !!baris
    this._data = baris ? dariDb(baris.data || {}) : undefined
    this._versi = baris?.versi || 0
    this.metadata = { fromCache: false, hasPendingWrites: false }
  }
  exists() { return this._ada }
  data() { return this._ada ? { ...this._data } : undefined }
  get(field) { return field.split('.').reduce((o, k) => (o == null ? undefined : o[k]), this._data) }
}

class QuerySnapshot {
  constructor(docs) { this.docs = docs; this.size = docs.length; this.empty = docs.length === 0 }
  forEach(fn) { this.docs.forEach(fn) }
}

function salahDb(e) {
  const err = new Error(pesanRamah(e?.message || 'Gagal mengakses database.'))
  err.code = e?.code === '42501' ? 'permission-denied' : e?.code === 'P0002' ? 'not-found' : e?.code === '40001' ? 'aborted' : (e?.code || 'unknown')
  err.asli = e
  return err
}

function bersarang(field, nilai) {
  return field.split('.').reduceRight((isi, k) => ({ [k]: isi }), nilai)
}
const kolomJson = (field, teks) => `data${field.split('.').map((k, i, a) => (teks && i === a.length - 1 ? `->>${k}` : `->${k}`)).join('')}`

const OP = { '<': 'lt', '<=': 'lte', '>': 'gt', '>=': 'gte', '!=': 'neq' }

function terapkanSaring(q, s) {
  const v = keDb(s.value)
  if (s.op === '==') return q.contains('data', bersarang(s.field, v))
  if (s.op === 'array-contains') return q.contains('data', bersarang(s.field, [v]))
  if (s.op === 'in') return q.or(v.map((x) => `data.cs.${JSON.stringify(bersarang(s.field, x))}`).join(','))
  if (OP[s.op]) {
    // teks & waktu dibandingkan sebagai teks; angka/boolean sebagai JSON
    return typeof v === 'string' ? q.filter(kolomJson(s.field, true), OP[s.op], v) : q.filter(kolomJson(s.field, false), OP[s.op], JSON.stringify(v))
  }
  throw new Error(`Operator kueri belum didukung: ${s.op}`)
}

const HALAMAN = 1000

/* ======================= Luring ======================= */
let luringSampai = 0 // jaringan dianggap putus sampai waktu ini (setelah permintaan gagal walau navigator.onLine)
const onlineKah = () => typeof navigator === 'undefined' || navigator.onLine !== false
export const luringAktif = () => !onlineKah() || Date.now() < luringSampai
function tandaiLuring() { luringSampai = Date.now() + 20000; L.keadaanLuring.luring = true }
function tandaiOnline() { if (luringSampai || L.keadaanLuring.luring) { luringSampai = 0; L.keadaanLuring.luring = !onlineKah() } }
const amanCache = async (fn) => { try { return await fn() } catch { return undefined } }
const uidKini = () => auth?.currentUser?.uid || null

function galatLuring() {
  const e = new Error('Sedang luring dan data ini belum tersimpan di perangkat. Buka SIBOS saat online sekali agar data tersedia luring.')
  e.code = 'luring'
  return e
}

// Pembacaan yang punya salinan di perangkat tidak ditunggu lebih dari 8 detik: salinannya dipakai dulu
const BATAS_TUNGGU = 8000
const LAMBAT = Symbol('lambat')
async function denganBatas(janji, adaLokal) {
  let jam
  const lambat = new Promise((ok) => { jam = setTimeout(async () => { if (await amanCache(adaLokal)) ok(LAMBAT) }, BATAS_TUNGGU) })
  try {
    const h = await Promise.race([janji, lambat])
    if (h === LAMBAT) { janji.catch(() => {}); tandaiLuring() }
    return h
  } finally { clearTimeout(jam) }
}

async function barisLokal(q) {
  const saring = q._saring.map((x) => ({ ...x, value: keDb(x.value) }))
  const semua = (await amanCache(() => L.dokKoleksi(q.path))) || []
  const baris = L.urutkanBaris(semua.filter((b) => L.cocokSaring(b.data, saring)), q._urut)
  return q._batas == null ? baris : baris.slice(0, q._batas)
}

async function simpanHasil(q, baris) {
  await amanCache(async () => {
    await L.simpanDok(baris.map((b) => ({ ...b, koleksi: q.path })))
    if (!q._saring.length && q._batas == null) { // seluruh koleksi → yang tidak ada lagi di database dibuang
      const ada = new Set(baris.map((b) => b.jalur))
      await L.hapusDok((await L.dokKoleksi(q.path)).map((d) => d.jalur).filter((j) => !ada.has(j)))
    }
  })
}

async function terapkanKeCache(ops) {
  await amanCache(async () => {
    for (const op of ops) {
      const lama = await L.ambilDok(op.jalur)
      const baru = L.terapkanOp(lama?.data ?? null, op)
      if (baru === null) await L.hapusDok([op.jalur])
      else await L.simpanDok([{ jalur: op.jalur, data: baru, versi: 0 }]) // versi 0 = isi pastinya diambil ulang dari database pada pembacaan berikutnya
    }
  })
}

async function perbaruiKeadaan() {
  const uid = uidKini()
  const a = (await amanCache(() => L.daftarAntrean())) || []
  L.keadaanLuring.antrean = a.filter((x) => !uid || x.uid === uid).length
  L.keadaanLuring.gagal = ((await amanCache(() => L.daftarGagal())) || []).length
}
const adaAntrean = async () => { await perbaruiKeadaan(); return L.keadaanLuring.antrean > 0 }

async function antrekan(ops) {
  await L.tambahAntrean({ uid: uidKini(), ops, waktu: new Date().toISOString() })
  await terapkanKeCache(ops)
  await perbaruiKeadaan()
}

let janjiSinkron = null
/** Kirim antrean penulisan luring ke database, berurutan. Hasil: jumlah yang terkirim. */
export function sinkronAntrean() {
  if (!supabase) return Promise.resolve(0)
  return (janjiSinkron ??= (async () => {
    let n = 0
    L.keadaanLuring.menyinkron = true
    try {
      const uid = uidKini()
      if (!uid || luringAktif()) return 0
      for (;;) {
        const e = ((await L.daftarAntrean()) || []).find((x) => x.uid === uid)
        if (!e) break
        const { error } = await supabase.rpc('sibos_tulis', { ops: e.ops, harap: null })
        if (error) {
          if (L.galatJaringan(error)) { tandaiLuring(); break }
          await L.tambahGagal({ ...e, galat: pesanRamah(error.message || ''), waktu_gagal: new Date().toISOString() }) // ditolak database: disisihkan agar antrean tidak macet
        } else n++
        await L.hapusAntrean(e.no)
        kabariLokal(e.ops)
      }
      if (n) { tandaiOnline(); L.keadaanLuring.terakhir = new Date().toISOString() }
      return n
    } catch { return n } finally {
      L.keadaanLuring.menyinkron = false
      janjiSinkron = null
      await perbaruiKeadaan()
    }
  })())
}

const KOLEKSI_TANPA_SALIN = (k) => k === 'log_aktivitas' || /\/foto$/.test(k)
let janjiHangat = null
/** Salin data SIBOS (kecuali log & foto) ke perangkat agar siap dipakai luring. Bertahap: hanya yang berubah sejak terakhir. */
export function hangatkan() {
  if (!supabase) return Promise.resolve()
  return (janjiHangat ??= (async () => {
    try {
      const uid = uidKini()
      if (!uid || luringAktif()) return
      if ((await L.bacaMeta('uid')) !== uid) { await L.kosongkanSemua({ kecualiAntrean: true }); await L.tulisMeta('uid', uid) }
      const sejak = (await L.bacaMeta('sejak')) || '1970-01-01T00:00:00Z'
      let maks = sejak
      const tunda = new Set(((await L.daftarAntrean()) || []).flatMap((e) => e.ops.map((o) => o.jalur))) // perubahan luring yang belum terkirim tidak ditimpa
      for (let dari = 0; ; dari += HALAMAN) {
        const { data, error } = await supabase.from('dokumen').select('jalur,koleksi,data,versi,diperbarui').neq('koleksi', 'log_aktivitas').not('koleksi', 'like', '%/foto')
          .gte('diperbarui', sejak).order('diperbarui', { ascending: true }).order('jalur', { ascending: true }).range(dari, dari + HALAMAN - 1)
        if (error) throw error
        await L.simpanDok(data.filter((b) => !tunda.has(b.jalur)))
        data.forEach((b) => { if (b.diperbarui > maks) maks = b.diperbarui })
        if (data.length < HALAMAN) break
      }
      // Dokumen yang sudah dihapus di database ikut dibuang dari perangkat
      const ada = new Set()
      for (let dari = 0; ; dari += HALAMAN) {
        const { data, error } = await supabase.from('dokumen').select('jalur').neq('koleksi', 'log_aktivitas').not('koleksi', 'like', '%/foto').order('jalur').range(dari, dari + HALAMAN - 1)
        if (error) throw error
        data.forEach((b) => ada.add(b.jalur))
        if (data.length < HALAMAN) break
      }
      await L.hapusDok(((await L.semuaJalur()) || []).filter((j) => !ada.has(j) && !tunda.has(j) && !KOLEKSI_TANPA_SALIN(L.koleksiDari(j))))
      await L.tulisMeta('sejak', maks)
      await L.tulisMeta('hangat', new Date().toISOString())
      L.keadaanLuring.siap = true
    } catch (e) {
      if (L.galatJaringan(e)) tandaiLuring()
    } finally { janjiHangat = null }
  })())
}

/** Perubahan luring yang ditolak database saat disinkronkan */
export const daftarGagalLuring = async () => ((await amanCache(() => L.daftarGagal())) || []).sort((a, b) => a.no - b.no)
export async function ulangGagal(no) {
  const e = (await daftarGagalLuring()).find((x) => x.no === no)
  if (!e) return
  await L.tambahAntrean({ uid: uidKini() || e.uid, ops: e.ops, waktu: e.waktu })
  await L.hapusGagal(no)
  await perbaruiKeadaan()
  return sinkronAntrean()
}
export async function buangGagal(no) { await L.hapusGagal(no); await perbaruiKeadaan() }

/** Hapus salinan luring di perangkat ini (saat keluar). Antrean yang belum terkirim tetap disimpan. */
export const bersihkanLuring = () => amanCache(() => L.kosongkanSemua({ kecualiAntrean: true }))

if (typeof window !== 'undefined' && supabase) {
  window.addEventListener('online', () => { luringSampai = 0; L.keadaanLuring.luring = false; sinkronAntrean().then(() => hangatkan()) })
  window.addEventListener('offline', () => { L.keadaanLuring.luring = true })
  setInterval(() => { if (!luringAktif() && L.keadaanLuring.antrean > 0) sinkronAntrean() }, 30000)
  amanCache(async () => { L.keadaanLuring.siap = !!(await L.bacaMeta('hangat')); await perbaruiKeadaan() })
}

async function ambilServer(q, kolom = 'jalur,data,versi') {
  const hasil = []
  for (let dari = 0; ; dari += HALAMAN) {
    let r = supabase.from('dokumen').select(kolom).eq('koleksi', q.path)
    for (const s of q._saring) r = terapkanSaring(r, s)
    for (const u of q._urut) r = r.order(kolomJson(u.field, false), { ascending: u.arah !== 'desc', nullsFirst: false })
    r = r.order('jalur', { ascending: true })
    const sisa = q._batas == null ? HALAMAN : Math.min(HALAMAN, q._batas - hasil.length)
    if (sisa <= 0) break
    const { data, error } = await r.range(dari, dari + sisa - 1)
    if (error) throw salahDb(error)
    hasil.push(...data)
    if (data.length < sisa) break
  }
  return hasil
}

/* Koleksi besar: cukup daftar versinya yang diminta (± 20 KB), lalu hanya dokumen yang berubah yang diunduh; sisanya dari
   salinan di perangkat. Sebelumnya setiap menyimpan satu transaksi mengunduh ulang ± 2 MB. Sekali sehari tetap dimuat utuh. */
const BESAR = /^(belanja|rekonsiliasi|rekening_koran|standar_harga|agenda_surat)$|\/foto$/
const SEHARI = 24 * 3600 * 1000
const kunciUtuh = (q) => `utuh:${q.path}:${JSON.stringify(q._saring.map((s) => [s.field, s.op, keDb(s.value)]))}`
async function ambilHemat(q) {
  if (!BESAR.test(q.path) || q._batas != null) return null
  const utuh = await amanCache(() => L.bacaMeta(kunciUtuh(q)))
  if (!(Date.now() - utuh < SEHARI)) return null
  const lokal = new Map(((await amanCache(() => L.dokKoleksi(q.path))) || []).map((b) => [b.jalur, b]))
  if (!lokal.size) return null
  const daftar = await ambilServer(q, 'jalur,versi')
  const ubah = daftar.filter((b) => lokal.get(b.jalur)?.versi !== b.versi).map((b) => b.jalur)
  if (ubah.length > Math.max(20, daftar.length * 0.3)) return null // banyak yang berubah: sekalian utuh
  const baru = new Map()
  for (let i = 0; i < ubah.length; i += 40) {
    const { data, error } = await supabase.from('dokumen').select('jalur,data,versi').in('jalur', ubah.slice(i, i + 40))
    if (error) throw salahDb(error)
    data.forEach((b) => baru.set(b.jalur, b))
  }
  if (baru.size) await amanCache(() => L.simpanDok([...baru.values()].map((b) => ({ ...b, koleksi: q.path }))))
  if (!q._saring.length) { const ada = new Set(daftar.map((b) => b.jalur)); await amanCache(() => L.hapusDok([...lokal.keys()].filter((j) => !ada.has(j)))) }
  const diminta = new Set(ubah) // yang diminta tetapi tidak kembali = baru saja dihapus
  tandaiOnline()
  return daftar.map((b) => baru.get(b.jalur) || (diminta.has(b.jalur) ? null : lokal.get(b.jalur))).filter(Boolean)
}

/** Baca dari database bila online (salinan diperbarui); dari perangkat bila luring atau antrean belum terkirim */
async function ambilBaris(q) {
  if (!luringAktif() && (await adaAntrean())) await sinkronAntrean()
  if (luringAktif() || L.keadaanLuring.antrean > 0) return barisLokal(q)
  const adaLokal = async () => (await L.dokKoleksi(q.path)).length > 0
  try {
    const hasil = await denganBatas((async () => (await ambilHemat(q)) || ambilUtuh(q))(), adaLokal)
    return hasil === LAMBAT ? barisLokal(q) : hasil
  } catch (e) {
    const asli = e.asli || e
    if (galatSibuk(asli) && (await amanCache(adaLokal))) return barisLokal(q)
    if (!L.galatJaringan(asli)) throw e
    tandaiLuring()
    return barisLokal(q)
  }
}
async function ambilUtuh(q) {
  const hasil = await ambilServer(q)
  tandaiOnline()
  simpanHasil(q, hasil).then(() => BESAR.test(q.path) && q._batas == null && amanCache(() => L.tulisMeta(kunciUtuh(q), Date.now())))
  return hasil
}

async function dokLokal(ref) {
  const d = await amanCache(() => L.ambilDok(ref.path))
  if (!d && !L.keadaanLuring.siap) throw galatLuring()
  const s = new DocumentSnapshot(ref, d)
  s.metadata.fromCache = true
  return s
}

export async function getDoc(ref) {
  if (!luringAktif() && (await adaAntrean())) await sinkronAntrean()
  if (luringAktif() || L.keadaanLuring.antrean > 0) return dokLokal(ref)
  const adaLokal = async () => !!(await L.ambilDok(ref.path))
  const jawab = await denganBatas((async () => supabase.from('dokumen').select('jalur,data,versi').eq('jalur', ref.path).maybeSingle())(), adaLokal)
  if (jawab === LAMBAT) return dokLokal(ref)
  const { data, error } = jawab
  if (error) {
    if (galatSibuk(error) && (await amanCache(adaLokal))) return dokLokal(ref)
    if (!L.galatJaringan(error)) throw salahDb(error)
    tandaiLuring()
    return dokLokal(ref)
  }
  tandaiOnline()
  amanCache(() => (data ? L.simpanDok([data]) : L.hapusDok([ref.path])))
  return new DocumentSnapshot(ref, data)
}

export async function getDocs(q) {
  const baris = await ambilBaris(q)
  return new QuerySnapshot(baris.map((b) => new DocumentSnapshot(new DocumentReference(b.jalur), b)))
}

/** Subkoleksi bernama sama di satu akar (mis. pegawai → rahasia) dalam satu permintaan. Hasil: Map id induk → data */
export async function getDocsGrup(akar, sub) {
  const peta = (baris) => new Map(baris.map((b) => [b.jalur.split('/')[1], dariDb(b.data || {})]))
  const lokal = async () => peta((await amanCache(() => L.dokGrup(akar, sub))) || [])
  if (!luringAktif() && (await adaAntrean())) await sinkronAntrean()
  if (luringAktif() || L.keadaanLuring.antrean > 0) return lokal()
  const baris = []
  for (let dari = 0; ; dari += HALAMAN) {
    const { data, error } = await supabase.from('dokumen').select('jalur,data,versi').eq('akar', akar).eq('sub', sub).order('jalur').range(dari, dari + HALAMAN - 1)
    if (error) {
      if (!L.galatJaringan(error)) throw salahDb(error)
      tandaiLuring()
      return lokal()
    }
    baris.push(...data)
    if (data.length < HALAMAN) break
  }
  tandaiOnline()
  amanCache(() => L.simpanDok(baris))
  return peta(baris)
}
/** Id induk yang punya isi pada subkoleksinya (mis. belanja yang berfoto), tanpa mengunduh isinya */
export async function indukBerisi(akar, sub) {
  const id = new Set()
  for (let dari = 0; ; dari += HALAMAN) {
    const { data, error } = await supabase.from('dokumen').select('akar_id').eq('akar', akar).eq('sub', sub).order('jalur').range(dari, dari + HALAMAN - 1)
    if (error) throw salahDb(error)
    data.forEach((b) => id.add(b.akar_id))
    if (data.length < HALAMAN) return id
  }
}

/* ======================= Pemberitahuan perubahan ======================= */
const pendengarLokal = new Set()
const pendengarAkar = new Set()
function kabariLokal(ops) {
  const kol = new Set(ops.map((o) => o.jalur.split('/').slice(0, -1).join('/')))
  pendengarLokal.forEach((f) => f(kol))
  const akar = new Set(ops.map((o) => o.jalur.split('/')[0]))
  pendengarAkar.forEach((f) => { try { f(akar) } catch { /* abaikan */ } })
  const bersama = [...akar].filter((k) => ANTAR_TAB.includes(k))
  if (bersama.length) kanalTab?.postMessage(bersama)
}
// RKAS & Standar Harga yang diubah di satu tab langsung dipakai tab SIBOS lain yang sedang terbuka (data besar seperti belanja tidak)
const ANTAR_TAB = ['rkas', 'standar_harga', 'referensi']
const kanalTab = typeof window !== 'undefined' && 'BroadcastChannel' in window ? new window.BroadcastChannel('sibos-perubahan') : null
if (kanalTab) kanalTab.onmessage = (e) => { const akar = new Set(e.data); pendengarAkar.forEach((f) => { try { f(akar) } catch { /* abaikan */ } }) }

/** Dengar setiap penulisan dari perangkat ini: fn(Set nama koleksi akar). Hasil: fungsi berhenti. */
export function padaPerubahan(fn) { pendengarAkar.add(fn); return () => pendengarAkar.delete(fn) }

/** Pengganti onSnapshot: muat sekali, lalu muat ulang saat ada perubahan (realtime Supabase + tulisan sendiri) */
export function onSnapshot(q, berikut, galat) {
  let hidup = true
  let jeda = null
  const muat = () => {
    clearTimeout(jeda)
    jeda = setTimeout(async () => {
      try { const s = await getDocs(q); if (hidup) berikut(s) } catch (e) { if (hidup && galat) galat(e) }
    }, 300)
  }
  muat()
  const lokal = (kol) => { if (kol.has(q.path)) muat() }
  pendengarLokal.add(lokal)
  const kanal = supabase
    .channel(`dok-${q.path}-${idAcak()}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'dokumen', filter: `koleksi=eq.${q.path}` }, muat)
    .subscribe()
  const tiap = setInterval(muat, 120000) // cadangan bila koneksi realtime terputus
  return () => {
    hidup = false
    clearTimeout(jeda)
    clearInterval(tiap)
    pendengarLokal.delete(lokal)
    supabase.removeChannel(kanal)
  }
}

/* ======================= Penulisan ======================= */
async function kirim(ops, harap) {
  if (!ops.length) return
  if (!luringAktif() && !(await adaAntrean())) {
    const { error } = await supabase.rpc('sibos_tulis', { ops, harap: harap || null })
    if (!error) { tandaiOnline(); await terapkanKeCache(ops); kabariLokal(ops); return }
    if (!L.galatJaringan(error)) throw salahDb(error)
    tandaiLuring()
  }
  // Luring (atau masih ada antrean): simpan di perangkat, kirim berurutan saat online.
  // Pemeriksaan versi (runTransaction) tidak bisa dilakukan tanpa jaringan → dilewati.
  await antrekan(ops)
  kabariLokal(ops)
  if (!luringAktif()) sinkronAntrean()
}

function opSet(ref, data, opsi) {
  return { jenis: 'set', jalur: ref.path, data: keDb(data) || {}, merge: !!(opsi && (opsi.merge || opsi.mergeFields)) }
}
function opUpdate(ref, a, ...sisa) {
  let data = a
  if (typeof a === 'string') { data = {}; const arr = [a, ...sisa]; for (let i = 0; i < arr.length; i += 2) data[arr[i]] = arr[i + 1] }
  return { jenis: 'update', jalur: ref.path, data: keDb(data) || {} }
}

class WriteBatch {
  constructor() { this.ops = [] }
  set(ref, data, opsi) { this.ops.push(opSet(ref, data, opsi)); return this }
  update(ref, a, ...sisa) { this.ops.push(opUpdate(ref, a, ...sisa)); return this }
  delete(ref) { this.ops.push({ jenis: 'delete', jalur: ref.path }); return this }
  commit() { return kirim(this.ops) }
}

export const writeBatch = () => new WriteBatch()
export const setDoc = (ref, data, opsi) => kirim([opSet(ref, data, opsi)])
export const updateDoc = (ref, a, ...sisa) => kirim([opUpdate(ref, a, ...sisa)])
export const deleteDoc = (ref) => kirim([{ jenis: 'delete', jalur: ref.path }])
export async function addDoc(koleksi, data) {
  const ref = doc(koleksi)
  await setDoc(ref, data)
  return ref
}

/** Transaksi: dokumen yang dibaca dikunci versinya; bila berubah oleh orang lain, transaksi diulang (maks. 5 kali) */
export async function runTransaction(_db, fn) {
  for (let coba = 0; coba < 5; coba++) {
    const dibaca = new Map()
    const b = new WriteBatch()
    const tx = {
      async get(ref) { const s = await getDoc(ref); dibaca.set(ref.path, s._versi); return s },
      set(ref, data, opsi) { b.set(ref, data, opsi); return tx },
      update(ref, a, ...sisa) { b.update(ref, a, ...sisa); return tx },
      delete(ref) { b.delete(ref); return tx },
    }
    const hasil = await fn(tx)
    try {
      await kirim(b.ops, [...dibaca].map(([jalur, versi]) => ({ jalur, versi })))
      return hasil
    } catch (e) {
      if (e.code !== 'aborted' && !/SIBOS_KONFLIK/.test(e.message)) throw e
      await new Promise((r) => setTimeout(r, 150 * (coba + 1)))
    }
  }
  throw new Error('Data sedang diubah di perangkat lain. Coba lagi sebentar.')
}

/** Panggil fungsi database (RPC) dengan pesan galat yang seragam */
export async function panggilFungsi(nama, arg = {}) {
  const { data, error } = await supabase.rpc(nama, arg)
  if (error) throw salahDb(error)
  return data
}
