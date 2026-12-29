// Pengolahan uraian RKAS: pohon 5 tingkat (SNP → Komponen → Kegiatan → Rekening → Uraian),
// ringkasan bulan/tahap/kategori, matriks SNP × komponen, dan proporsi juknis.
import { NAMA_KODE_ARKAS } from '@/config/kodeArkas'
import { NAMA_REKENING, NAMA_REKENING_LAMA } from '@/config/rekening'

const NOL12 = () => Array(12).fill(0)
const tambahBulan = (a, b) => { if (b) for (let i = 0; i < 12; i++) a[i] += b[i] || 0 }

/** Buat fungsi pencari nama kode dari tabel referensi + cadangan bawaan */
export function pencariNama(refKegiatan = [], refRekening = []) {
  const keg = new Map(refKegiatan.map((k) => [k.kode, k.nama]))
  const rek = new Map(refRekening.filter((k) => k.nama !== NAMA_REKENING_LAMA[k.kode]).map((k) => [k.kode, k.nama]))
  return {
    kegiatan: (kode) => keg.get(kode) || NAMA_KODE_ARKAS[kode] || '',
    rekening: (kode) => rek.get(kode) || NAMA_REKENING[kode] || '',
  }
}

function simpul(kode, nama, tingkat) {
  return { kode, nama, tingkat, jumlah: 0, tahap1: 0, tahap2: 0, bulan: NOL12(), anak: [], uraian: [], jumlahUraian: 0 }
}
function tambahkan(s, u) {
  s.jumlah += u.jumlah; s.tahap1 += u.tahap1; s.tahap2 += u.tahap2; s.jumlahUraian++
  tambahBulan(s.bulan, u.bulan)
}

/**
 * uraian → pohon. nilai(u) opsional untuk menyaring (mis. hanya bulan Maret: u => u.bulan[2]).
 * Uraian dengan nilai 0 pada saringan tidak dimasukkan.
 */
export function bangunPohon(uraian, nama, { saring } = {}) {
  const akar = new Map()
  for (const u of uraian) {
    if (saring && !saring(u)) continue
    const [s1, s2] = u.kode_kegiatan.split('.')
    const k1 = s1, k2 = `${s1}.${s2}`, k3 = u.kode_kegiatan
    if (!akar.has(k1)) akar.set(k1, simpul(k1, nama.kegiatan(k1), 1))
    const n1 = akar.get(k1)
    let n2 = n1.anak.find((x) => x.kode === k2)
    if (!n2) { n2 = simpul(k2, nama.kegiatan(k2), 2); n1.anak.push(n2) }
    let n3 = n2.anak.find((x) => x.kode === k3)
    if (!n3) { n3 = simpul(k3, nama.kegiatan(k3), 3); n2.anak.push(n3) }
    let n4 = n3.anak.find((x) => x.kode === u.kode_rekening)
    if (!n4) { n4 = simpul(u.kode_rekening, nama.rekening(u.kode_rekening), 4); n3.anak.push(n4) }
    n4.uraian.push(u)
    for (const n of [n1, n2, n3, n4]) tambahkan(n, u)
  }
  const urut = (arr) => arr.sort((a, b) => a.kode.localeCompare(b.kode, 'id', { numeric: true })).forEach((x) => urut(x.anak))
  const hasil = [...akar.values()]
  urut(hasil)
  return hasil
}

/** Baris datar untuk tabel/cetak: induk (tingkat 1–3) diikuti uraiannya, mirip Kertas Kerja ARKAS */
export function barisDatar(pohon, { denganRekening = false } = {}) {
  const out = []
  const jalan = (n) => {
    if (n.tingkat <= 3 || denganRekening) out.push({ induk: true, ...n })
    if (n.tingkat === 4) n.uraian.forEach((u) => out.push({ induk: false, rekening: n.kode, ...u }))
    n.anak.forEach(jalan)
  }
  pohon.forEach(jalan)
  return out
}

const modalkah = (kode) => String(kode || '').startsWith('5.2')
/**
 * Baris Kertas Kerja ARKAS (semua sumber dana) sampai rekening & uraian bernomor, dengan Belanja Modal (5.2) terpisah.
 * [{ t: 1 SNP | 2 komponen | 3 kegiatan | 4 rekening | 5 uraian, kode (kegiatan), rek, teks, jumlah, modal }]
 */
export function barisKertasKerja(uraian, nama, kategori = 'semua') {
  const ikut = (u) => u.jumlah > 0 && (kategori === 'semua' || u.kategori === kategori)
  const modal = new Map() // kode induk → belanja modal di bawahnya
  uraian.filter((u) => ikut(u) && modalkah(u.kode_rekening)).forEach((u) => { const s = u.kode_kegiatan.split('.'); [s[0], `${s[0]}.${s[1]}`, u.kode_kegiatan].forEach((k) => modal.set(k, (modal.get(k) || 0) + u.jumlah)) })
  let no = 0, kegiatan = ''
  return barisDatar(bangunPohon(uraian, nama, { saring: ikut }), { denganRekening: true }).map((b) => {
    if (!b.induk) return { t: 5, kode: b.kode_kegiatan, rek: b.kode_rekening, teks: `${String(++no).padStart(3, '0')}. ${b.uraian}`, jumlah: b.jumlah, modal: modalkah(b.kode_rekening) ? b.jumlah : 0 }
    no = 0
    if (b.tingkat === 4) return { t: 4, kode: kegiatan, rek: b.kode, teks: b.nama || b.kode, jumlah: b.jumlah, modal: modalkah(b.kode) ? b.jumlah : 0 }
    if (b.tingkat === 3) kegiatan = b.kode
    return { t: b.tingkat, kode: b.kode, rek: '', teks: b.nama, jumlah: b.jumlah, modal: modal.get(b.kode) || 0 }
  })
}

export function ringkasan(uraian) {
  const r = { jumlah: 0, tahap1: 0, tahap2: 0, bulan: NOL12(), kategori: { operasional: 0, alat_mesin: 0, aset_lain: 0 }, adaBulanan: uraian.length > 0 && uraian.every((u) => u.bulan) }
  for (const u of uraian) {
    r.jumlah += u.jumlah; r.tahap1 += u.tahap1; r.tahap2 += u.tahap2
    r.kategori[u.kategori] = (r.kategori[u.kategori] || 0) + u.jumlah
    tambahBulan(r.bulan, u.bulan)
  }
  return r
}

/** Matriks SNP (baris) × komponen (kolom 01–12) */
export function matriksSnpKomponen(uraian) {
  const m = {}
  for (const u of uraian) {
    m[u.snp] ??= {}
    m[u.snp][u.komponen] = (m[u.snp][u.komponen] || 0) + u.jumlah
  }
  return m
}

/** Rekening honorarium (jasa tenaga) yang dihitung ARKAS sebagai pembayaran honor */
const REKENING_HONOR = ['5.1.02.02.01.0013']

/**
 * Proporsi juknis BOSP (Permendikdasmen 8/2026 Pasal 42) terhadap pagu/alokasi,
 * dihitung dengan cara yang sama seperti "Review Kertas Kerja" ARKAS 4.3:
 *  - buku: komponen 02 kegiatan 03–05 (buku teks utama/pendamping, nonteks)
 *  - pemeliharaan sarpras: komponen 08 tanpa pengadaan peralatan/perlengkapan sekolah (kegiatan 02 & 04)
 *    dan tanpa belanja modal (5.2)
 *  - honor: komponen 12 pada rekening honorarium (5.1.02.02.01.0013)
 */
export function proporsiJuknis(uraian, pagu, { negeri = true } = {}) {
  const jml = (f) => uraian.filter(f).reduce((s, u) => s + u.jumlah, 0)
  const keg = (u) => u.kode_kegiatan.split('.')[2]
  const buku = jml((u) => u.komponen === '02' && ['03', '04', '05'].includes(keg(u)))
  const perpus = jml((u) => u.komponen === '02')
  const pemeliharaan = jml((u) => u.komponen === '08' && !['02', '04'].includes(keg(u)) && u.kode_rekening.startsWith('5.1'))
  const komp08 = jml((u) => u.komponen === '08')
  const honor = jml((u) => u.komponen === '12' && REKENING_HONOR.includes(u.kode_rekening))
  const komp12 = jml((u) => u.komponen === '12')
  const persen = (n) => (pagu ? (n / pagu) * 100 : 0)
  const batasHonor = negeri ? 20 : 40
  return [
    { kunci: 'buku', judul: 'Penyediaan buku', pasal: 'Pasal 42 ayat (2)', jenis: 'min', batas: 10, nilai: buku, persen: persen(buku), ket: `Buku teks & nonteks (05.02.03–05). Komponen perpustakaan seluruhnya ${persen(perpus).toFixed(2)}%`, ikon: 'BookCopy', warna: '#10b981' },
    { kunci: 'pemeliharaan', judul: 'Pemeliharaan sarana & prasarana', pasal: 'Pasal 42 ayat (3)', jenis: 'maks', batas: 20, nilai: pemeliharaan, persen: persen(pemeliharaan), ket: `Seperti ARKAS: tanpa pengadaan peralatan/perlengkapan (05.08.02 & 04) dan belanja modal. Komponen 08 seluruhnya ${persen(komp08).toFixed(2)}%`, ikon: 'Wrench', warna: '#f97316' },
    { kunci: 'honor', judul: 'Pembayaran honor', pasal: 'Pasal 42 ayat (4)', jenis: 'maks', batas: batasHonor, nilai: honor, persen: persen(honor), ket: `Rekening honorarium pada komponen 12; batas ${batasHonor}% sekolah ${negeri ? 'negeri' : 'swasta'}. Komponen 12 seluruhnya ${persen(komp12).toFixed(2)}%`, ikon: 'HeartHandshake', warna: '#e11d48' },
  ].map((p) => ({ ...p, aman: p.jenis === 'min' ? p.persen >= p.batas : p.persen <= p.batas }))
}

/** Proporsi antarjenis belanja dari total pagu (seperti grafik ARKAS) */
const JENIS_BELANJA = [
  { kunci: 'honorarium', nama: 'Honorarium', warna: '#7c6fb0', cocok: (r) => REKENING_HONOR.includes(r) },
  { kunci: 'barang', nama: 'Barang', warna: '#16a34a', cocok: (r) => r.startsWith('5.1.02.01') },
  { kunci: 'jasa', nama: 'Jasa', warna: '#ea580c', cocok: (r) => r.startsWith('5.1.02.02') },
  { kunci: 'pemeliharaan', nama: 'Pemeliharaan', warna: '#e11d48', cocok: (r) => r.startsWith('5.1.02.03') },
  { kunci: 'perjalanan', nama: 'Perjalanan Dinas', warna: '#ca8a04', cocok: (r) => r.startsWith('5.1.02.04') },
  { kunci: 'modal_pm', nama: 'Modal Peralatan Mesin', warna: '#db2777', cocok: (r) => r.startsWith('5.2.02') },
  { kunci: 'modal_atl', nama: 'Modal Aset Tetap Lainnya', warna: '#0284c7', cocok: (r) => r.startsWith('5.2.05') },
]
export function jenisBelanja(uraian, pagu) {
  const nilai = Object.fromEntries(JENIS_BELANJA.map((j) => [j.kunci, 0]))
  for (const u of uraian) {
    const j = JENIS_BELANJA.find((x) => x.cocok(u.kode_rekening))
    if (j) nilai[j.kunci] += u.jumlah
  }
  return JENIS_BELANJA.map((j) => ({ ...j, nilai: nilai[j.kunci], persen: pagu ? (nilai[j.kunci] / pagu) * 100 : 0 }))
}
