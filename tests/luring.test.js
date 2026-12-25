import { describe, it, expect, vi, beforeEach } from 'vitest'
import { terapkanOp, cocokSaring, urutkanBaris, galatJaringan } from '@/services/luring'

describe('luring — aturan penulisan sama dengan database', () => {
  it('set, merge, update bertitik, nilai khusus', () => {
    const a = terapkanOp(null, { jenis: 'set', data: { a: 1, b: { c: 2 }, t: { __op: 'ts' }, h: { __op: 'hapus' } } })
    expect(a.a).toBe(1); expect(a.b).toEqual({ c: 2 }); expect(typeof a.t).toBe('string'); expect('h' in a).toBe(false)
    const b = terapkanOp(a, { jenis: 'set', merge: true, data: { b: { d: 3 }, a: { __op: 'inc', n: 4 }, l: { __op: 'union', v: [1, 2] } } })
    expect(b.b).toEqual({ c: 2, d: 3 }); expect(b.a).toBe(5); expect(b.l).toEqual([1, 2])
    const c = terapkanOp(b, { jenis: 'update', data: { 'b.c': 9, 'x.y': 'z', a: { __op: 'hapus' }, l: { __op: 'union', v: [2, 3] } } })
    expect(c.b).toEqual({ c: 9, d: 3 }); expect(c.x).toEqual({ y: 'z' }); expect('a' in c).toBe(false); expect(c.l).toEqual([1, 2, 3])
    expect(terapkanOp(c, { jenis: 'delete' })).toBeNull()
    expect(b.b).toEqual({ c: 2, d: 3 }) // data lama tidak berubah
  })
  it('saring & urut seperti kueri database', () => {
    const baris = [
      { jalur: 'k/1', data: { tahun: 2026, nama: 'B', peran: ['x', 'y'], o: { s: 'a' } } },
      { jalur: 'k/2', data: { tahun: 2025, nama: 'A', peran: ['y'] } },
      { jalur: 'k/3', data: { tahun: 2026, peran: [] } },
    ]
    const f = (s) => baris.filter((b) => cocokSaring(b.data, s)).map((b) => b.jalur)
    expect(f([{ field: 'tahun', op: '==', value: 2026 }])).toEqual(['k/1', 'k/3'])
    expect(f([{ field: 'peran', op: 'array-contains', value: 'x' }])).toEqual(['k/1'])
    expect(f([{ field: 'o.s', op: '==', value: 'a' }])).toEqual(['k/1'])
    expect(f([{ field: 'tahun', op: 'in', value: [2025] }])).toEqual(['k/2'])
    expect(f([{ field: 'nama', op: '>=', value: 'B' }])).toEqual(['k/1'])
    expect(urutkanBaris(baris, [{ field: 'nama', arah: 'asc' }]).map((b) => b.jalur)).toEqual(['k/2', 'k/1', 'k/3'])
    expect(urutkanBaris(baris, [{ field: 'tahun', arah: 'desc' }]).map((b) => b.jalur)).toEqual(['k/1', 'k/3', 'k/2'])
  })
  it('mengenali galat jaringan', () => {
    expect(galatJaringan({ message: 'TypeError: Failed to fetch' })).toBe(true)
    expect(galatJaringan({ message: 'Ditolak: Anda tidak berhak', code: '42501' })).toBe(false)
  })
})

/* ---------- basisdata dengan Supabase tiruan: luring → antrean → sinkron ---------- */
const server = new Map()
let putus = false
const galatPutus = { message: 'TypeError: Failed to fetch', code: '' }
function pembangun() {
  const s = { saring: [] }
  const b = {
    select: () => b, eq: (k, v) => { s.saring.push([k, v]); return b }, neq: () => b, not: () => b, gte: () => b, order: () => b, contains: () => b, filter: () => b, or: () => b,
    range: async () => {
      if (putus) return { data: null, error: galatPutus }
      const kol = s.saring.find((x) => x[0] === 'koleksi')?.[1]
      return { data: [...server.entries()].filter(([j]) => !kol || j.startsWith(`${kol}/`)).map(([jalur, d]) => ({ jalur, koleksi: jalur.split('/')[0], data: d, versi: 1, diperbarui: '2026-01-01T00:00:00+00:00' })), error: null }
    },
    maybeSingle: async () => {
      if (putus) return { data: null, error: galatPutus }
      const j = s.saring.find((x) => x[0] === 'jalur')[1]
      return { data: server.has(j) ? { jalur: j, data: server.get(j), versi: 1 } : null, error: null }
    },
  }
  return b
}
const rpc = vi.fn(async (_n, { ops }) => {
  if (putus) return { data: null, error: galatPutus }
  ops.forEach((o) => { if (o.jenis === 'delete') server.delete(o.jalur); else server.set(o.jalur, { ...(o.merge ? server.get(o.jalur) : {}), ...o.data }) })
  return { data: { ok: true }, error: null }
})
vi.mock('@/services/supabase', () => ({
  supabase: { from: () => pembangun(), rpc, channel: () => ({ on() { return this }, subscribe() { return this } }), removeChannel() {} },
  auth: { currentUser: { uid: 'u1' } },
}))

describe('basisdata — mode luring', () => {
  beforeEach(() => { server.clear(); putus = false })
  it('baca dari salinan saat luring, antrekan tulisan, kirim saat online', async () => {
    const B = await import('@/services/basisdata')
    const { keadaanLuring } = await import('@/services/luring')
    server.set('belanja/a', { nama: 'ATK', tahun: 2026 })
    const s1 = await B.getDocs(B.collection(null, 'belanja'))
    expect(s1.size).toBe(1)

    putus = true
    const s2 = await B.getDocs(B.query(B.collection(null, 'belanja'), B.where('tahun', '==', 2026)))
    expect(s2.docs.map((d) => d.data().nama)).toEqual(['ATK']) // dari salinan
    await B.setDoc(B.doc(null, 'belanja', 'b'), { nama: 'Laptop', tahun: 2026 })
    await B.updateDoc(B.doc(null, 'belanja', 'a'), { nama: 'ATK 2' })
    expect(keadaanLuring.antrean).toBe(2)
    expect(server.has('belanja/b')).toBe(false)
    const s3 = await B.getDocs(B.collection(null, 'belanja'))
    expect(s3.docs.map((d) => d.data().nama).sort()).toEqual(['ATK 2', 'Laptop'])
    expect((await B.getDoc(B.doc(null, 'belanja', 'b'))).exists()).toBe(true)

    putus = false
    const kini = Date.now(); vi.spyOn(Date, 'now').mockReturnValue(kini + 21000) // lewati masa tunggu setelah putus
    const n = await B.sinkronAntrean()
    expect(n).toBe(2)
    expect(server.get('belanja/b').nama).toBe('Laptop')
    expect(server.get('belanja/a').nama).toBe('ATK 2')
    expect(keadaanLuring.antrean).toBe(0)
    vi.restoreAllMocks()
  })
})
