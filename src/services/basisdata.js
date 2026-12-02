// Lapisan data SIBOS di atas Supabase dengan cara pakai yang sama seperti Firestore
// (doc, collection, getDoc, getDocs, query, where, orderBy, limit, writeBatch, runTransaction, onSnapshot, …).
// Semua dokumen disimpan di tabel public.dokumen (jalur, koleksi, id, data jsonb, versi).
// Pembacaan lewat REST + RLS; penulisan selalu lewat fungsi database sibos_tulis (satu transaksi, aturan akses diperiksa di sana).
import { supabase } from './supabase'
import { pesanRamah } from '@/utils/pesanGalat'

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
export const arrayRemove = (...v) => new Khusus({ __op: 'remove', v: v.map((x) => keDb(x)) })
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

export class DocumentReference {
  constructor(path) {
    this.path = path
    this.id = path.split('/').pop()
    this.type = 'document'
  }
  get parent() { return new CollectionReference(this.path.split('/').slice(0, -1).join('/')) }
}

export class CollectionReference {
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

async function ambilBaris(q) {
  const hasil = []
  for (let dari = 0; ; dari += HALAMAN) {
    let r = supabase.from('dokumen').select('jalur,data,versi').eq('koleksi', q.path)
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

export async function getDoc(ref) {
  const { data, error } = await supabase.from('dokumen').select('jalur,data,versi').eq('jalur', ref.path).maybeSingle()
  if (error) throw salahDb(error)
  return new DocumentSnapshot(ref, data)
}

export async function getDocs(q) {
  const baris = await ambilBaris(q)
  return new QuerySnapshot(baris.map((b) => new DocumentSnapshot(new DocumentReference(b.jalur), b)))
}

/* ======================= Pemberitahuan perubahan ======================= */
const pendengarLokal = new Set()
const pendengarAkar = new Set()
function kabariLokal(ops) {
  const kol = new Set(ops.map((o) => o.jalur.split('/').slice(0, -1).join('/')))
  pendengarLokal.forEach((f) => f(kol))
  const akar = new Set(ops.map((o) => o.jalur.split('/')[0]))
  pendengarAkar.forEach((f) => { try { f(akar) } catch { /* abaikan */ } })
}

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
  const { error } = await supabase.rpc('sibos_tulis', { ops, harap: harap || null })
  if (error) throw salahDb(error)
  kabariLokal(ops)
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
