// Standar Harga mengikuti RKAS berlaku + pencarian uraian di formulir belanja (data tiruan)
import { describe, it, expect, vi, beforeEach } from 'vitest'

const isi = new Map() // jalur → data
vi.mock('@/services/supabase', () => ({ db: {}, auth: { currentUser: { uid: 'u1' } }, modePratinjau: false, supabase: {} }))
vi.mock('@/services/basisdata', () => {
  let n = 0
  const jalur = (...p) => p.filter((x) => typeof x === 'string').join('/')
  const snap = (p) => ({ id: p.split('/').at(-1), ref: { path: p }, exists: () => isi.has(p), data: () => isi.get(p) })
  return {
    collection: (_, ...p) => ({ koleksi: jalur(...p) }), doc: (a, ...p) => ({ path: a?.koleksi ? `${a.koleksi}/baru${++n}` : jalur(...p) }),
    query: (k) => k, where: () => null, orderBy: () => null, serverTimestamp: () => 'kini',
    getDoc: async (r) => snap(r.path), getDocs: async (k) => { const d = [...isi.keys()].filter((p) => p.split('/').slice(0, -1).join('/') === k.koleksi).map(snap); return { docs: d, empty: !d.length } },
    writeBatch: () => { const op = []; return { set: (r, d) => op.push(() => isi.set(r.path, { ...(isi.get(r.path) || {}), ...d })), update: (r, d) => op.push(() => isi.set(r.path, { ...isi.get(r.path), ...d })), delete: (r) => op.push(() => isi.delete(r.path)), commit: async () => op.forEach((f) => f()) } },
  }
})
const { sinkronHargaRkas, lupakanUraian, tebakKelompok } = await import('@/services/rkas')
const { susunUsulanHarga, itemDariUsulan, segarkanUsulan, cariKembar, tanpaKembar } = await import('@/utils/hargaRkas')
const { usulanUraian, uraianPersis, lepasTandaLuar } = await import('@/utils/belanja')

const u = (uraian, satuan, harga, rek = '5.1.02.01.01.0012', keg = '06.05.08') => ({ uraian, satuan, harga, kode_rekening: rek, kode_kegiatan: keg, kategori: 'operasional' })
const h = (id, nama_item, satuan, harga, lain = {}) => ({ id, kode_item: `SH-000${id}`, nama_item, satuan, harga, kode_rekening: '5.1.02.01.01.0012', kelompok: 'ATK', jenis: 'barang', sumber: 'RKAS 2026 Perubahan', ...lain })
const RKAS = [u('Kartu Pelajar', 'orang', 30000), u('Buku Absen', 'buah', 6000), u('Map Odner', 'buah', 40000), u('Stempel Flash', 'buah', 150000), u('Stempel Flash', 'buah', 120000), u('Kursi SSH', 'unit', 500000)]
const HARGA = [h('1', 'Buku  absen', 'Buah', 5000), h('2', 'Map Odner', 'buah', 40000), h('3', 'Stempel Flash', 'buah', 150000), h('4', 'Kursi SSH', 'unit', 450000, { sumber: 'SSH Pemkot Makassar' }), h('5', 'Barang Lama', 'buah', 1000)]

describe('usulan standar harga dari RKAS', () => {
  const baris = susunUsulanHarga(RKAS, HARGA, { tebak: tebakKelompok })
  const st = (n, hg) => baris.find((b) => b.nama_item === n && b.harga === hg).status
  it('baru, berubah, dan sama', () => {
    expect([st('Kartu Pelajar', 30000), st('Buku Absen', 6000), st('Map Odner', 40000)]).toEqual(['baru', 'berubah', 'sama'])
    expect([st('Stempel Flash', 150000), st('Stempel Flash', 120000)]).toEqual(['sama', 'baru']) // varian harga = item terpisah
  })
  it('kode rekening yang berpindah ikut diperbarui', () => {
    const [b] = susunUsulanHarga([u('Map Odner', 'buah', 40000, '5.1.02.01.01.0024')], HARGA, { tebak: tebakKelompok })
    expect(b).toMatchObject({ status: 'berubah', kode_rekening: '5.1.02.01.01.0024' })
  })
  it('item baru mendapat kode berurutan, item lama mempertahankan kodenya', () => {
    const kode = itemDariUsulan(baris.filter((b) => b.status !== 'sama'), HARGA, { tahun: 2026, nama: 'Final' }).map((x) => [x.id, x.data.kode_item])
    expect(kode).toEqual(expect.arrayContaining([['1', 'SH-0001'], [null, 'SH-0006'], [null, 'SH-0007']]))
  })
})

describe('item kembar', () => {
  const D = [h('1', 'Kartu Pelajar', 'orang', 30000), h('2', 'kartu pelajar', 'Orang', 30000), h('3', 'Kartu Pelajar', 'orang', 25000), h('4', 'Kartu Pelajar', 'orang', 30000, { kode_rekening: '5.1.02.01.01.0024' })]
  it('hanya yang sama persis; harga atau rekening berbeda bukan kembar', () => { expect(cariKembar(D).hapus.map((x) => x.id)).toEqual(['2']) })
  it('yang dipakai transaksi tidak pernah dihapus', () => {
    expect(cariKembar(D, new Set(['2'])).hapus.map((x) => x.id)).toEqual(['1'])
    expect(cariKembar(D, new Set(['1', '2'])).hapus).toEqual([])
    expect(tanpaKembar(D, '2').map((x) => x.id)).toEqual(['2', '3', '4'])
  })
  it('usulan yang sudah masuk lebih dulu tidak dibuat lagi', () => {
    const opsi = { tebak: tebakKelompok }
    const pilih = susunUsulanHarga(RKAS, HARGA, opsi).filter((b) => b.status !== 'sama')
    const sesudah = [...HARGA, h('6', 'Kartu Pelajar', 'orang', 30000)]
    expect(segarkanUsulan(pilih, RKAS, sesudah, opsi).map((b) => b.nama_item)).not.toContain('Kartu Pelajar')
    expect(segarkanUsulan(pilih, RKAS, HARGA, opsi)).toHaveLength(pilih.length)
  })
})

describe('kelompok item', () => {
  const k = (uraian, satuan = 'buah', rek = '5.1.02.01.01.0012') => { const t = tebakKelompok({ uraian, satuan, kode_rekening: rek }); return `${t.kelompok}/${t.jenis}` }
  it('ditebak dari kata utuh', () => {
    expect(k('Kartu Pelajar')).toBe('Barang Lainnya/barang')
    expect(k('Alat Pel-Panjang Gagang 120 cm')).toBe('Kebersihan/barang')
    expect(k('Pendaftaran Lomba Pramuka')).toBe('Pendaftaran/administrasi')
    expect(k('Perbaikan Pipa dan Listrik')).toBe('Pemeliharaan/barang')
    expect(k('Tagihan Listrik-Golongan P1')).toBe('Langganan/langganan')
    expect(k('IPA Kelas 9 Plus Deep Learning', 'buku')).toBe('Buku/barang')
    expect(k('Satpam Budi', 'orang / bulan', '5.1.02.02.01.0013')).toBe('Honor/honor')
    expect(k('Uang Saku Perjalanan Dinas')).toBe('Transpor/transpor')
    expect(k('Bongkar Pasang AC')).toBe('Jasa/jasa')
  })
})

describe('penyelarasan otomatis', () => {
  const V = { id: 'v1', tahun: 2026, nama: 'Pergeseran Final', berlaku: true }
  const harga = () => [...isi].filter(([p]) => p.startsWith('standar_harga/')).map(([, d]) => d)
  beforeEach(() => {
    isi.clear(); lupakanUraian()
    isi.set('rkas/v1', { ...V }); isi.set('rkas/v1/bagian/06', { snp: '06', butir: RKAS })
    HARGA.forEach(({ id, ...d }) => isi.set(`standar_harga/${id}`, { ...d, riwayat: [{ harga: d.harga, tahun: 2026 }] }))
  })
  it('menambah yang baru, memperbarui harga, tidak menyentuh item SSH, tidak menghapus item lama', async () => {
    expect(await sinkronHargaRkas(V)).toEqual({ tambah: 2, ubah: 1 })
    expect(harga()).toHaveLength(7)
    expect(isi.get('standar_harga/1')).toMatchObject({ harga: 6000, sumber: 'RKAS 2026 Pergeseran Final' })
    expect(isi.get('standar_harga/1').riwayat.map((r) => r.harga)).toEqual([5000, 6000])
    expect(isi.get('standar_harga/4').harga).toBe(450000)
    expect(isi.has('standar_harga/5')).toBe(true)
    expect(isi.get('rkas/v1').harga_disinkron).toBe('kini')
  })
  it('hanya sekali per versi, juga bila dipanggil bersamaan', async () => {
    const [a, b] = await Promise.all([sinkronHargaRkas(V), sinkronHargaRkas(V)])
    expect(a).toBe(b)
    expect(await sinkronHargaRkas(V)).toBe(null)
    expect(harga()).toHaveLength(7)
  })
  it('draf dan versi yang tidak berlaku diabaikan', async () => {
    expect(await sinkronHargaRkas({ ...V, draf: true })).toBe(null)
    expect(await sinkronHargaRkas({ ...V, berlaku: false })).toBe(null)
    expect(harga()).toHaveLength(5)
  })
})

describe('uraian RKAS di formulir belanja', () => {
  it('nama yang mirip mengalahkan kode rekening yang sama', () => {
    const d = [...Array(20)].map((_, i) => u(`Barang ${i}`, 'buah', 1000, '5.1.02.01.01.0024')).concat(u('Kartu Pelajar', 'orang', 30000))
    expect(usulanUraian('Kartu Pelajar Siswa', '5.1.02.01.01.0024', d).map((x) => x.uraian)).toEqual(['Kartu Pelajar'])
  })
  it('tautan otomatis hanya bila namanya tidak kembar', () => {
    expect(uraianPersis('kartu pelajar', RKAS)?.harga).toBe(30000)
    expect(uraianPersis('Stempel Flash', RKAS, 120000)?.harga).toBe(120000)
    expect(uraianPersis('Konsumsi', [u('Konsumsi', 'orang', 10000, undefined, '03.01.01'), u('Konsumsi', 'orang', 10000, undefined, '04.06.01')], 10000)).toBe(null)
  })
  it('tanda "di luar RKAS" lepas setelah uraiannya masuk RKAS', () => {
    const it1 = { luar_rkas: true, kode_kegiatan: '06.05.08', kode_rekening: '5.1.02.01.01.0012', uraian_rkas: 'Kartu Pelajar' }
    expect(lepasTandaLuar([it1, { ...it1, uraian_rkas: 'Lain' }], RKAS).map((x) => x.luar_rkas)).toEqual([false, true])
  })
})
