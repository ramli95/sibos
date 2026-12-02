// Lembar Kertas Kerja Unit Kerja seperti ARKAS:
// 1) Unit Kerja: rincian anggaran per rekening (5 → 5.1 → 5.1.02 → 5.1.02.01 …) + rencana pelaksanaan per tahap/triwulan/bulan
// 2) Program & Kegiatan: SNP → komponen → kegiatan (dipecah per kode rekening), kolom Barang & Jasa / Modal
// 3) Rincian per Rekening: 5.1.02.01 → rekening lengkap → uraian (volume, satuan, harga, jumlah)

export const NAMA_REKENING_INDUK = {
  '5': 'BELANJA', '5.1': 'BELANJA OPERASI', '5.1.02': 'BELANJA BARANG DAN JASA',
  '5.1.02.01': 'BELANJA BARANG', '5.1.02.02': 'BELANJA JASA', '5.1.02.03': 'BELANJA PEMELIHARAAN', '5.1.02.04': 'BELANJA PERJALANAN DINAS',
  '5.1.02.05': 'BELANJA UANG DAN/ATAU JASA UNTUK DIBERIKAN KEPADA PIHAK KETIGA/PIHAK LAIN/MASYARAKAT',
  '5.2': 'BELANJA MODAL', '5.2.01': 'BELANJA MODAL TANAH', '5.2.02': 'BELANJA MODAL PERALATAN DAN MESIN', '5.2.03': 'BELANJA MODAL GEDUNG DAN BANGUNAN',
  '5.2.04': 'BELANJA MODAL JALAN, JARINGAN, DAN IRIGASI', '5.2.05': 'BELANJA MODAL ASET TETAP LAINNYA',
}
// Persen pendapatan bawaan (dari Lembar Kerja ARKAS 2026); bisa diubah di tab Lembar Kerja
export const RENCANA_AWAL = {
  tahap: [50, 50],
  triwulan: [30, 24, 23.5, 22.5],
  bulan: [10, 10, 10, 8, 8, 8, 7.8, 7.8, 7.9, 7.5, 7.5, 7.5],
}

const potong = (kode, n) => kode.split('.').slice(0, n).join('.')
const jml = (arr) => arr.reduce((s, u) => s + (u.jumlah || 0), 0)

/** Ringkasan per rekening: 5, 5.1, 5.1.02, 5.1.02.01, …, 5.2, 5.2.02, … */
export function rincianRekening(uraian) {
  const peta = new Map()
  const tambah = (k, v) => peta.set(k, (peta.get(k) || 0) + v)
  for (const u of uraian) {
    const r = u.kode_rekening || ''
    tambah('5', u.jumlah)
    tambah(potong(r, 2), u.jumlah)
    if (r.startsWith('5.1')) { tambah(potong(r, 3), u.jumlah); tambah(potong(r, 4), u.jumlah) } else tambah(potong(r, 3), u.jumlah)
  }
  return [...peta.entries()].sort((a, b) => a[0].localeCompare(b[0], 'id', { numeric: true }))
    .map(([kode, nilai]) => ({ kode, nama: NAMA_REKENING_INDUK[kode] || kode, nilai }))
}

/** Rencana pelaksanaan per periode: pendapatan (persen × pagu), belanja operasi (5.1) & modal (5.2) */
export function rencanaPelaksanaan(uraian, pagu, periode, persen) {
  const kelompok = periode === 'tahap' ? [[0, 6], [6, 12]] : periode === 'triwulan' ? [[0, 3], [3, 6], [6, 9], [9, 12]] : Array.from({ length: 12 }, (_, i) => [i, i + 1])
  const nilai = (u, [a, b]) => (u.bulan ? u.bulan.slice(a, b).reduce((s, x) => s + (x || 0), 0) : periode === 'tahap' ? (a === 0 ? u.tahap1 : u.tahap2) : 0)
  const operasi = uraian.filter((u) => u.kode_rekening?.startsWith('5.1'))
  const modal = uraian.filter((u) => u.kode_rekening?.startsWith('5.2'))
  const p = persen || RENCANA_AWAL[periode]
  // Pendapatan dibulatkan per periode; periode terakhir menampung selisih pembulatan
  const pend = kelompok.map((_, i) => Math.round((pagu * (p[i] || 0)) / 100))
  const selisih = pagu - pend.reduce((a, b) => a + b, 0)
  if (Math.abs(selisih) < 1000 && Math.abs((p.reduce((a, b) => a + b, 0)) - 100) < 0.001) pend[pend.length - 1] += selisih
  return {
    kolom: kelompok.length,
    pendapatan: pend,
    operasi: kelompok.map((k) => operasi.reduce((s, u) => s + nilai(u, k), 0)),
    modal: kelompok.map((k) => modal.reduce((s, u) => s + nilai(u, k), 0)),
    jumlahOperasi: jml(operasi), jumlahModal: jml(modal),
  }
}

/** Program & kegiatan: baris SNP, komponen, lalu kegiatan per kode rekening lengkap */
export function programKegiatan(uraian, nama) {
  const snp = new Map()
  for (const u of uraian) {
    const [s1, s2] = u.kode_kegiatan.split('.')
    const kS = s1, kK = `${s1}.${s2}`, kG = u.kode_kegiatan
    const S = snp.get(kS) || snp.set(kS, { kode: kS, barang: 0, modal: 0, komp: new Map() }).get(kS)
    const K = S.komp.get(kK) || S.komp.set(kK, { kode: kK, barang: 0, modal: 0, keg: new Map() }).get(kK)
    const kunci = `${kG}|${u.kode_rekening}`
    const G = K.keg.get(kunci) || K.keg.set(kunci, { kode: kG, rek: u.kode_rekening, barang: 0, modal: 0 }).get(kunci)
    const modalkah = u.kode_rekening?.startsWith('5.2')
    for (const x of [S, K, G]) x[modalkah ? 'modal' : 'barang'] += u.jumlah
  }
  const urut = (m) => [...m.values()].sort((a, b) => a.kode.localeCompare(b.kode, 'id', { numeric: true }) || String(a.rek || '').localeCompare(String(b.rek || '')))
  const baris = []
  const rek3 = (x) => (x.barang ? '5.1.02' : x.rek ? potong(x.rek, 3) : '5.2')
  for (const S of urut(snp)) {
    baris.push({ tingkat: 1, rekening: rek3(S), kode: [S.kode], nama: nama.kegiatan(S.kode) || `SNP ${S.kode}`, barang: S.barang, modal: S.modal })
    for (const K of urut(S.komp)) {
      baris.push({ tingkat: 2, rekening: rek3(K), kode: K.kode.split('.'), nama: nama.kegiatan(K.kode), barang: K.barang, modal: K.modal })
      for (const G of urut(K.keg)) baris.push({ tingkat: 3, rekening: potong(G.rek, 3), kode: G.kode.split('.'), nama: nama.kegiatan(G.kode), barang: G.barang, modal: G.modal })
    }
  }
  return baris
}

/** Rincian per rekening: grup 4 tingkat (5.1.02.01), rekening lengkap, lalu uraian */
export function rincianPerRekening(uraian, nama, namaRekening = {}) {
  const grup = new Map()
  for (const u of uraian) {
    const r = u.kode_rekening || ''
    const k4 = potong(r, 4)
    const G = grup.get(k4) || grup.set(k4, { kode: k4, nilai: 0, rek: new Map() }).get(k4)
    const R = G.rek.get(r) || G.rek.set(r, { kode: r, nilai: 0, uraian: [] }).get(r)
    G.nilai += u.jumlah; R.nilai += u.jumlah; R.uraian.push(u)
  }
  const baris = []
  for (const G of [...grup.values()].sort((a, b) => a.kode.localeCompare(b.kode, 'id', { numeric: true }))) {
    baris.push({ jenis: 'grup', kode: G.kode, nilai: G.nilai })
    for (const R of [...G.rek.values()].sort((a, b) => a.kode.localeCompare(b.kode, 'id', { numeric: true }))) {
      baris.push({ jenis: 'rek', kode: R.kode, nama: nama.rekening(R.kode) || namaRekening[R.kode] || '', nilai: R.nilai })
      R.uraian.forEach((u) => baris.push({ jenis: 'uraian', nama: u.uraian, volume: u.volume, satuan: u.satuan, harga: u.harga, nilai: u.jumlah }))
    }
  }
  return baris
}
