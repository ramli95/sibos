// Hitungan Instrumen Monev BOSP dari data SIBOS: profil PTK & sarpras, penerimaan & ringkasan keuangan (KKP),
// realisasi per bulan/jenis belanja & per komponen, pajak, serta usulan jawaban daftar periksa & kelengkapan.
import { KATEGORI_PTK, SARPRAS, JENIS_BELANJA_MONEV, PERIKSA, PILIHAN_TAHAP } from '@/config/monev'
import { KOMPONEN_ARKAS } from '@/config/kodeArkas'
import { penerimaanDana, itemLunas, akhirBulanIso } from './laporan'
import { saldoSampai } from './bku'
import { kelengkapan, persenLengkap } from './belanja'
import { rupiah } from './format'

const jml = (a, f = (x) => x) => a.reduce((s, x) => s + (Number(f(x)) || 0), 0)
const persenTeks = (n) => `${n.toFixed(1).replace('.', ',')}%`
const bulanDari = (iso) => (iso ? Number(String(iso).slice(5, 7)) - 1 : null)

/** Status kepegawaian → kolom tabel PTK */
export function kolomStatus(p) {
  const s = `${p.jenis_asn || ''} ${p.status_kepegawaian || ''}`.toLowerCase()
  if (/pppk|p3k/.test(s)) return /paruh/.test(s) ? 'paruh' : 'pppk'
  if (/pns|cpns/.test(s)) return 'pns'
  return 'honor'
}
const kategori = (p) => KATEGORI_PTK.find((k) => k.pola.test(p.jabatan || '')).kunci
const jk = (p) => (/^p/i.test(p.jenis_kelamin || '') ? 'P' : /^l/i.test(p.jenis_kelamin || '') ? 'L' : '')

/** Tabel PTK: { [kategori]: { pns, pppk, paruh, honor, jumlah } } + rekap guru per status & jenis kelamin */
export function hitungPtk(pegawai = []) {
  const aktif = pegawai.filter((p) => p.aktif !== false)
  const tabel = Object.fromEntries(KATEGORI_PTK.map((k) => [k.kunci, { pns: 0, pppk: 0, paruh: 0, honor: 0, jumlah: 0 }]))
  const guru = { pns: { L: 0, P: 0, n: 0 }, pppk: { L: 0, P: 0, n: 0 }, honor: { L: 0, P: 0, n: 0 } }
  aktif.forEach((p) => {
    const k = kategori(p)
    const s = kolomStatus(p)
    tabel[k][s]++; tabel[k].jumlah++
    if (['guru', 'ks', 'waka'].includes(k)) { const g = guru[s === 'paruh' ? 'pppk' : s]; g.n++; if (jk(p)) g[jk(p)]++ }
  })
  const total = { pns: 0, pppk: 0, paruh: 0, honor: 0, jumlah: 0 }
  Object.values(tabel).forEach((r) => Object.keys(total).forEach((x) => { total[x] += r[x] }))
  return { tabel, total, guru }
}

/** Sarpras dari data Ruang (jumlah ruang) & Aset (jumlah unit) yang namanya cocok */
export function hitungSarpras(ruang = [], aset = []) {
  return Object.fromEntries(SARPRAS.map((s) => [s.kunci, s.ruang
    ? ruang.filter((r) => s.pola.test(r.nama || '')).length
    : jml(aset.filter((a) => a.status !== 'dihapus' && s.pola.test(`${a.nama || ''} ${a.merk || ''}`)), (a) => a.jumlah || 1)]))
}

/** Anggaran RKAS yang cocok dengan kata kunci (uraian atau nama kegiatan) */
function cariAnggaran(uraian, nama, pola) {
  const cocok = uraian.filter((u) => pola.test(`${u.uraian || ''} ${nama?.kegiatan?.(u.kode_kegiatan) || ''}`))
  return { n: cocok.length, nilai: jml(cocok, (u) => u.jumlah), bulan: new Set(cocok.flatMap((u) => (u.bulan || []).map((v, i) => (v > 0 ? i : -1)).filter((i) => i >= 0))).size }
}

/**
 * Semua angka & usulan instrumen. d: { tahun, tahap, belanja, kas (baris manual), baris (BKU), kewajiban, tutup, koran,
 * uraian, nama, pegawai, ruang, aset, profil }
 */
export function hitungMonev(d) {
  const t = PILIHAN_TAHAP.find((x) => x.nilai === Number(d.tahap)) || PILIHAN_TAHAP[0]
  const awalIso = `${d.tahun}-${String(t.dari + 1).padStart(2, '0')}-01`
  const akhirIso = akhirBulanIso(d.tahun, t.sampai)
  const sebelum = (() => { const x = new Date(`${awalIso}T00:00:00`); x.setDate(x.getDate() - 1); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}` })()
  const baris = d.baris || []
  const belanja = d.belanja || []
  const uraian = d.uraian || []

  // Penerimaan & ringkasan keuangan (KKP bagian B)
  const { terima, saldoAwal } = penerimaanDana(d.kas || [])
  const terimaI = jml(terima.slice(0, 6)); const terimaII = jml(terima.slice(6))
  const terimaTahap = t.nilai === 1 ? terimaI : terimaII
  const saldoAwalPeriode = saldoSampai(baris, sebelum, 'bku')
  const dalam = (iso) => iso >= awalIso && iso <= akhirIso
  const realisasiBku = -jml(baris.filter((r) => r.jenis === 'belanja' && dalam(r.tanggal)), (r) => r.bank + r.tunai)
  const keuangan = {
    awal: awalIso, akhir: akhirIso, saldoAwal: saldoAwalPeriode, terima: terimaTahap, tersedia: saldoAwalPeriode + terimaTahap,
    realisasi: realisasiBku, saldoBku: saldoSampai(baris, akhirIso, 'bku'), saldoBank: saldoSampai(baris, akhirIso, 'bank'), saldoTunai: saldoSampai(baris, akhirIso, 'tunai'),
  }

  // Realisasi per bulan & jenis belanja (Instrumen 2024 bagian 4) dan per komponen (Instrumen 2025 bagian V)
  const item = itemLunas(belanja)
  const bulanan = []
  for (let m = t.dari; m <= t.sampai; m++) {
    const r = { bulan: m }
    JENIS_BELANJA_MONEV.forEach((j) => { r[j.kunci] = jml(item.filter((i) => i.bulan === m && String(i.kode_rekening || '').startsWith(j.awalan)), (i) => i.jumlah) })
    r.lain = jml(item.filter((i) => i.bulan === m && !JENIS_BELANJA_MONEV.some((j) => String(i.kode_rekening || '').startsWith(j.awalan))), (i) => i.jumlah)
    r.barjas += r.lain
    r.jumlah = JENIS_BELANJA_MONEV.reduce((s, j) => s + r[j.kunci], 0)
    bulanan.push(r)
  }
  const jenisAda = JENIS_BELANJA_MONEV.filter((j) => j.kunci === 'barjas' || j.kunci === 'pegawai' || j.kunci === 'mesin' || j.kunci === 'atl' || bulanan.some((r) => r[j.kunci]))
  const komponen = Object.entries(KOMPONEN_ARKAS).sort(([a], [b]) => a.localeCompare(b)).map(([kode, k]) => {
    const di = item.filter((i) => String(i.kode_kegiatan || '').split('.')[1] === kode)
    return { kode, nama: k.nama, tahap1: jml(di.filter((i) => i.bulan <= 5), (i) => i.jumlah), tahap2: jml(di.filter((i) => i.bulan >= 6), (i) => i.jumlah) }
  })

  // Pajak (Instrumen 2024 bagian 5)
  const kw = (d.kewajiban || []).filter((p) => p.cara !== 'luar')
  const pajak = {
    total: jml(kw, (p) => p.nilai),
    terutang: jml(kw.filter((p) => p.status !== 'disetor'), (p) => p.nilai),
    perBulan: Array.from({ length: t.sampai - t.dari + 1 }, (_, i) => ({ bulan: t.dari + i, nilai: jml(kw.filter((p) => p.status === 'disetor' && bulanDari(p.tgl_setor) === t.dari + i), (p) => p.nilai) })),
  }

  // Data umum
  const ptk = hitungPtk(d.pegawai || [])
  const sarpras = hitungSarpras(d.ruang || [], d.aset || [])

  // Usulan jawaban (Ya/Tidak, Ada/Tidak) beserta alasannya
  const pagu = jml(uraian, (u) => u.jumlah)
  const anggaranKomp = (kode) => jml(uraian.filter((u) => String(u.kode_kegiatan || '').split('.')[1] === kode), (u) => u.jumlah)
  const lunas = belanja.filter((b) => b.status === 'lunas' && bulanDari(b.tgl_lunas) != null && bulanDari(b.tgl_lunas) <= t.sampai)
  const lunasTahap = lunas.filter((b) => bulanDari(b.tgl_lunas) >= t.dari)
  const siplah = lunasTahap.filter((b) => b.cara === 'siplah')
  const honor = lunasTahap.filter((b) => b.jenis === 'honor')
  const lengkap = lunasTahap.map((b) => persenLengkap(kelengkapan(b)))
  const rataLengkap = lengkap.length ? Math.round(jml(lengkap) / lengkap.length) : 0
  const bulanTutup = (d.tutup || []).filter((x) => x.status === 'ditutup' && x.tahun === Number(d.tahun) && x.bulan - 1 >= t.dari && x.bulan - 1 <= t.sampai).length
  const jumlahBulan = Math.max(0, Math.min(t.sampai, new Date().getFullYear() > d.tahun ? 11 : new Date().getMonth() - 1) - t.dari + 1)
  const batasHonor = Number(d.profil?.batas_honor_persen) || (/swasta/i.test(d.profil?.status || '') ? 40 : 20)
  const asetAktif = (d.aset || []).filter((a) => a.status !== 'dihapus')
  const u = {}
  const set = (kode, jawab, ket) => { u[kode] = { jawab, ket } }
  // Kelengkapan dokumen
  if (uraian.length) set('rkas', 'ada', `Pagu RKAS ${rupiah(pagu)}`)
  if (baris.length) { set('bku', 'ada', `${baris.length} baris BKU`); set('bp_tunai', 'ada', 'Tersedia di menu Buku Kas'); set('bp_bank', 'ada', 'Tersedia di menu Buku Kas') }
  if (kw.length) set('bp_pajak', 'ada', `${kw.length} transaksi pajak`)
  if (item.length) set('realisasi', 'ada', 'Laporan Realisasi & SIMAKDA tersedia')
  set('siplah', siplah.length ? 'ada' : 'tidak', siplah.length ? `${siplah.length} transaksi SIPLah` : 'Tidak ada belanja SIPLah pada tahap ini')
  if (lunasTahap.length) set('spj', rataLengkap >= 80 ? 'ada' : 'tidak', `${lunasTahap.length} transaksi, kelengkapan rata-rata ${rataLengkap}%`)
  if (kw.length) set('pajak', pajak.terutang ? 'tidak' : 'ada', pajak.terutang ? `Pajak belum disetor ${rupiah(pajak.terutang)}` : 'Semua pajak telah disetor')
  if (asetAktif.length) set('inventaris', 'ada', `${asetAktif.length} catatan aset`)
  if ((d.persediaan || []).length) set('opname', 'ada', `${d.persediaan.length} mutasi persediaan`)
  if (lunasTahap.length) set('lpj', 'ada', 'Paket SPJ & laporan tahap dapat dicetak dari SIBOS')
  // Daftar periksa
  if (uraian.length) set('a3', 'ya', 'RKAS tercatat di SIBOS')
  if (pagu) {
    const buku = anggaranKomp('02'); const pel = anggaranKomp('08'); const hon = anggaranKomp('12')
    set('a9', buku / pagu >= 0.1 ? 'ya' : 'tidak', `Pengembangan perpustakaan ${rupiah(buku)} (${persenTeks((buku / pagu) * 100)} dari pagu)`)
    set('a10', pel / pagu <= 0.2 ? 'ya' : 'tidak', `Pemeliharaan sarpras ${rupiah(pel)} (${persenTeks((pel / pagu) * 100)})`)
    set('a11', hon / pagu <= batasHonor / 100 ? 'ya' : 'tidak', `Pembayaran honor ${rupiah(hon)} (${persenTeks((hon / pagu) * 100)}; batas ${batasHonor}%)`)
  }
  PERIKSA.find((g) => g.kunci === 'komponen').butir.filter((b) => b.kata).forEach((b) => {
    const c = cariAnggaran(uraian, d.nama, b.kata)
    if (!uraian.length) return
    if (b.kode === 'b1') set(b.kode, c.n && c.bulan >= 12 ? 'ya' : c.n ? 'tidak' : 'tidak', c.n ? `${rupiah(c.nilai)} di RKAS, dianggarkan pada ${c.bulan} bulan` : 'Tidak ditemukan di RKAS')
    else set(b.kode, c.n ? 'ya' : 'tidak', c.n ? `${c.n} uraian RKAS, ${rupiah(c.nilai)}` : 'Tidak ditemukan di RKAS')
  })
  if (terimaTahap) set('c2', 'ya', `Penerimaan tahap ${t.nilai === 1 ? 'I' : 'II'} ${rupiah(terimaTahap)} tercatat`)
  if (jumlahBulan > 0) set('c4', bulanTutup >= jumlahBulan ? 'ya' : 'tidak', `${bulanTutup} dari ${jumlahBulan} bulan sudah ditutup di SIBOS`)
  if (baris.length) set('c5', 'ya', 'Buku pembantu disusun otomatis dari BKU SIBOS')
  if ((d.koran || []).length) set('c6', 'ya', `${d.koran.length} rekening koran diimpor & dicocokkan`)
  set('c7', 'ya', `Saldo kas tunai akhir periode ${rupiah(keuangan.saldoTunai)}`)
  if (lunasTahap.length) {
    set('d1', rataLengkap >= 80 ? 'ya' : 'tidak', `Kelengkapan SPJ rata-rata ${rataLengkap}%`)
    const nonSiplah = lunasTahap.filter((b) => b.cara !== 'siplah' && b.jenis !== 'honor')
    if (nonSiplah.length) set('d2', 'ya', `${nonSiplah.length} transaksi non-SIPLah dengan nota/kwitansi`)
  }
  if (siplah.length) {
    const kurang = siplah.filter((b) => !kelengkapan(b).find((c) => c.kunci === 'siplah')?.ok).length
    set('d3', kurang ? 'tidak' : 'ya', kurang ? `${kurang} dari ${siplah.length} transaksi SIPLah belum lengkap PDF-nya` : `${siplah.length} transaksi SIPLah lengkap`)
  }
  if (kw.length) set('d4', pajak.terutang ? 'tidak' : 'ya', pajak.terutang ? `Masih terutang ${rupiah(pajak.terutang)}` : `Pajak ${rupiah(pajak.total)} telah disetor`)
  if (honor.length) set('d5', 'ya', `${honor.length} transaksi honor & transpor dengan daftar penerimaan`)
  if (asetAktif.length) { set('e1', 'ya', `${asetAktif.length} catatan aset aktif`); set('e3', 'ya', 'Tercatat di Barang & Aset SIBOS (KIB/KIR, label QR)') }
  if (lunasTahap.length) { set('f1', 'ya', 'Laporan tahap dapat dicetak dari menu Laporan'); set('f2', 'ya', 'Realisasi tercatat per BNU ARKAS') }

  return { tahap: t, keuangan, terimaI, terimaII, saldoAwal, bulanan, jenisAda, komponen, pajak, ptk, sarpras, usulan: u, ringkas: { lunasTahap: lunasTahap.length, siplah: siplah.length, rataLengkap } }
}
