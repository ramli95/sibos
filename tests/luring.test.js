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
const server = new Map(), versi = new Map(), diminta = []
let putus = false
const galatPutus = { message: 'TypeError: Failed to fetch', code: '' }
function pembangun() {
  const s = { saring: [] }
  const b = {
    select: (k) => { s.kolom = k; return b }, in: async (_k, j) => { diminta.push(`isi:${j.length}`); return { data: j.filter((x) => server.has(x)).map((x) => ({ jalur: x, data: server.get(x), versi: versi.get(x) || 1 })), error: null } }, eq: (k, v) => { s.saring.push([k, v]); return b }, neq: () => b, not: () => b, gte: () => b, order: () => b, contains: () => b, filter: () => b, or: () => b,
    range: async () => {
      if (putus) return { data: null, error: galatPutus }
      const cari = (n) => s.saring.find((x) => x[0] === n)?.[1], kol = cari('koleksi'), akar = cari('akar'), sub = cari('sub')
      diminta.push(s.kolom === 'jalur,versi' ? 'daftar' : 'utuh')
      return { data: [...server.entries()].filter(([j]) => (!kol || (j.startsWith(`${kol}/`) && j.split('/').length === kol.split('/').length + 1)) && (!akar || (j.startsWith(`${akar}/`) && j.split('/')[2] === sub))).map(([jalur, d]) => ({ jalur, koleksi: jalur.split('/')[0], akar_id: jalur.split('/')[1], data: d, versi: versi.get(jalur) || 1, diperbarui: '2026-01-01T00:00:00+00:00' })), error: null }
    },
    maybeSingle: async () => {
      if (putus) return { data: null, error: galatPutus }
      const j = s.saring.find((x) => x[0] === 'jalur')[1]
      return { data: server.has(j) ? { jalur: j, data: server.get(j), versi: versi.get(j) || 1 } : null, error: null }
    },
  }
  return b
}
const rpc = vi.fn(async (_n, { ops }) => {
  if (putus) return { data: null, error: galatPutus }
  ops.forEach((o) => { versi.set(o.jalur, (versi.get(o.jalur) || 0) + 1); if (o.jenis === 'delete') server.delete(o.jalur); else server.set(o.jalur, { ...(o.merge ? server.get(o.jalur) : {}), ...o.data }) })
  return { data: { ok: true }, error: null }
})
vi.mock('@/services/supabase', () => ({
  supabase: { from: () => pembangun(), rpc, channel: () => ({ on() { return this }, subscribe() { return this } }), removeChannel() {} },
  auth: { currentUser: { uid: 'u1' } },
}))

describe('basisdata — mode luring', () => {
  beforeEach(async () => { server.clear(); versi.clear(); diminta.length = 0; putus = false; await (await import('@/services/luring')).kosongkanSemua() })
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
  it('menyegarkan koleksi besar hanya mengunduh yang berubah', async () => {
    const B = await import('@/services/basisdata')
    for (let i = 0; i < 60; i++) server.set(`belanja/t${i}`, { nama: `Transaksi ${i}`, tahun: 2026 })
    const q = B.query(B.collection(null, 'belanja'), B.where('tahun', '==', 2026))
    expect((await B.getDocs(q)).size).toBe(60)
    await new Promise((r) => setTimeout(r, 20)) // salinan & tanda "utuh" ditulis di latar
    expect(diminta).toEqual(['utuh'])
    // diubah perangkat lain, dihapus, ditambah
    server.set('belanja/t3', { nama: 'Diubah', tahun: 2026 }); versi.set('belanja/t3', 2)
    server.delete('belanja/t9'); server.set('belanja/baru', { nama: 'Baru', tahun: 2026 })
    diminta.length = 0
    const s = await B.getDocs(q), nama = s.docs.map((d) => d.data().nama)
    expect(diminta).toEqual(['daftar', 'isi:2'])
    expect(s.size).toBe(60); expect(nama).toContain('Diubah'); expect(nama).toContain('Baru'); expect(nama).not.toContain('Transaksi 9'); expect(nama).not.toContain('Transaksi 3')
    // tulisan sendiri: isi pastinya diambil dari database
    await B.updateDoc(B.doc(null, 'belanja', 't5'), { nama: 'Ditulis' })
    server.set('belanja/t5', { ...server.get('belanja/t5'), tahun: 2026, nama: 'Ditulis (server)' })
    diminta.length = 0
    expect((await B.getDocs(q)).docs.map((d) => d.data().nama)).toContain('Ditulis (server)')
    expect(diminta).toEqual(['daftar', 'isi:1'])
    diminta.length = 0
    expect((await B.getDocs(q)).size).toBe(60); expect(diminta).toEqual(['daftar'])
  })
  it('subkoleksi sejenis diambil dalam satu permintaan', async () => {
    const B = await import('@/services/basisdata')
    server.set('pegawai/a', { nama: 'A' }); server.set('pegawai/a/rahasia/data', { bank: 'X' }); server.set('pegawai/b/rahasia/data', { bank: 'Y' }); server.set('belanja/c/foto/1', { data: '-' })
    const m = await B.getDocsGrup('pegawai', 'rahasia')
    expect([...m]).toEqual([['a', { bank: 'X' }], ['b', { bank: 'Y' }]]); expect(diminta.length).toBe(1)
    expect([...(await B.indukBerisi('belanja', 'foto'))]).toEqual(['c'])
  })
})
