// Grafik cetak (Pusat Cetak → Grafik): setiap dokumen berisi 1–2 gambar grafik dan tabel angkanya. Digambar GambarGrafik.vue.
// Gambar: { tipe: 'kolom'|'garis'|'batang'|'porsi', judul, satuan: 'rupiah'|'persen', seri: [{ nama, warna, corak }], label: [], nilai: [[per label] per seri], batas: [per label] }
// Setiap seri dibedakan warna DAN corak supaya tetap terbaca bila dicetak hitam-putih. null = belum ada data. Modul murni.
import { rekapRealisasi, realisasiPerBulan, rencanaPerBulan, itemLunas, katKode } from './laporan'
import { proporsiJuknis, jenisBelanja } from './rkasPohon'
import { ringkasanBulan, kejadianPajak } from './bku'
import { bandingkan } from './antarTahun'
import { lebarExcel } from './laporanSekolah'
import { KATEGORI } from './arkas'
import { KOMPONEN_ARKAS } from '@/config/kodeArkas'
import { persen, NAMA_BULAN } from './format'

const jml = (a, f = (x) => x) => a.reduce((s, x) => s + (Number(f(x)) || 0), 0)
const kumulatif = (a) => { let s = 0; return a.map((n) => (s += n || 0)) }
const bagi = (a, b) => (b ? (a / b) * 100 : 0)
const BIRU = '#2563eb', TOSCA = '#0d9488', JINGGA = '#f97316', RAMP = ['#93b8f5', '#3b74dd', '#1b3a7d']
const seri = (nama, warna, corak = '') => ({ nama, warna, corak })
const BELUM = 'Belum tertaut RKAS' // belanja yang kode kegiatan/rekeningnya masih kosong
const ANGGARAN = seri('Anggaran RKAS', BIRU, 'garis'), REALISASI = seri('Realisasi', TOSCA)
export const BULAN_PENDEK = NAMA_BULAN.map((n) => n.slice(0, 3))

const uang = (judul, kunci, lain = {}) => ({ judul, nilai: (r) => r[kunci], lebar: '2.5cm', uang: true, jumlah: true, ...lain })
const pct = (judul, kunci) => ({ judul, nilai: (r) => (r[kunci] == null ? '' : persen(r[kunci], 1)), lebar: '1.5cm', rata: 'kanan', angka: kunci })
const TANPA_JUMLAH = { jumlah: false }

/* c: { belanja, uraian, nama, versi, tahun, dari, sampai (bulan 0–11), label, baris (BKU), kewajiban, ditutup(bulan), bulanKini, antarTahun } */
const sdBulan = (c) => `Realisasi s.d. ${NAMA_BULAN[c.sampai]} ${c.tahun}`
const setahun = (c) => `Dana BOSP Reguler Tahun Anggaran ${c.tahun}`
const paguDari = (c, total) => c.versi?.pagu || total
/** Bulan yang belum berjalan dikosongkan di grafik garis (bukan digambar datar) */
const sampaiKini = (c, a) => a.map((n, i) => (i > (c.bulanKini ?? 11) ? null : n))

function bulanan(c) {
  const renc = rencanaPerBulan(c.uraian), real = realisasiPerBulan(c.belanja), kR = kumulatif(renc), kP = kumulatif(real), total = kR[11]
  const RENCANA = { ...ANGGARAN, nama: 'Rencana RKAS' }
  return {
    judul: 'Grafik Rencana dan Realisasi per Bulan', subjudul: setahun(c), kosong: !total && !kP[11],
    gambar: [
      { tipe: 'kolom', judul: 'Rencana dan realisasi per bulan', seri: [RENCANA, REALISASI], label: BULAN_PENDEK, nilai: [renc, real] },
      { tipe: 'garis', judul: 'Jumlah kumulatif sejak Januari', seri: [RENCANA, REALISASI], label: BULAN_PENDEK, nilai: [kR, sampaiKini(c, kP)] },
    ],
    kolom: [{ judul: 'Bulan', nilai: (r) => r.nama }, uang('Rencana', 'rencana'), uang('Realisasi', 'realisasi'), uang('Selisih', 'selisih'), uang('Realisasi s.d. Bulan Ini', 'sd', TANPA_JUMLAH), pct('% dari Anggaran', 'persen')],
    baris: NAMA_BULAN.map((nama, i) => ({ nama, rencana: renc[i], realisasi: real[i], selisih: renc[i] - real[i], sd: kP[i], persen: bagi(kP[i], total) })),
    ringkasan: [],
  }
}

function perKelompok(c, susunan, judul) {
  const r = rekapRealisasi({ uraian: c.uraian, belanja: c.belanja, susunan, dari: c.dari, sampai: c.sampai, nama: c.nama }), t = r.total
  r.baris.sort((a, b) => (a.kode === '-') - (b.kode === '-')) // yang belum tertaut di paling bawah
  const nama = (x) => (x.kode === '-' ? BELUM : susunan === 'komponen' ? KOMPONEN_ARKAS[x.kode]?.nama || x.nama : x.nama || `SNP ${x.kode}`)
  const sebagian = c.dari > 0
  return {
    judul: `Grafik Anggaran dan Realisasi per ${judul}`, subjudul: sdBulan(c), kosong: !t.anggaran && !t.sd,
    gambar: [{ tipe: 'batang', judul: `Anggaran setahun dan realisasi per ${judul}`, seri: [ANGGARAN, REALISASI], label: r.baris.map(nama), nilai: [r.baris.map((x) => x.anggaran), r.baris.map((x) => x.sd)] }],
    kolom: [{ judul: 'Kode', nilai: (x) => x.kode, lebar: '1.1cm', rata: 'tengah' }, { judul: 'Uraian', nilai: nama }, uang('Anggaran', 'anggaran'), ...(sebagian ? [uang(`Realisasi ${c.dari === c.sampai ? NAMA_BULAN[c.dari] : 'Periode Ini'}`, 'kini')] : []), uang('Realisasi s.d. Ini', 'sd'), uang('Sisa', 'sisa'), pct('%', 'persen')],
    baris: r.baris, rapat: r.baris.length > 8, ringkasan: [['Terserap', persen(t.persen)]],
  }
}

const GAYA = { operasional: [BIRU, ''], alat_mesin: [JINGGA, 'garis'], aset_lain: [TOSCA, 'titik'] }
function jenis(c) {
  const item = itemLunas(c.belanja).filter((i) => i.bulan <= c.sampai), total = jml(c.uraian, (u) => u.jumlah), real = jml(item, (i) => i.jumlah)
  const a = jenisBelanja(c.uraian, total), p = jenisBelanja(item, real)
  const baris = a.map((x, i) => ({ nama: x.nama, anggaran: x.nilai, pa: x.persen, sd: p[i].nilai, pr: p[i].persen, sisa: x.nilai - p[i].nilai })).filter((x) => x.anggaran || x.sd).sort((x, y) => y.anggaran - x.anggaran)
  // Yang belum berkode rekening atau di luar kelompok tetap ditampilkan supaya jumlahnya cocok dengan total
  const berkode = (i) => /^\d/.test(i.kode_rekening || ''), kosong = jml(item.filter((i) => !berkode(i)), (i) => i.jumlah)
  if (kosong) baris.push({ nama: BELUM, anggaran: 0, pa: 0, sd: kosong, pr: bagi(kosong, real), sisa: -kosong })
  const la = total - jml(baris, (x) => x.anggaran), lr = real - jml(baris, (x) => x.sd)
  if (Math.round(la) || Math.round(lr)) baris.push({ nama: 'Lainnya', anggaran: la, pa: bagi(la, total), sd: lr, pr: bagi(lr, real), sisa: la - lr })
  const kat = Object.fromEntries(Object.keys(KATEGORI).map((k) => [k, 0]))
  item.forEach((i) => { if (berkode(i)) kat[katKode(i.kode_rekening)] += i.jumlah || 0 })
  const porsi = [...Object.entries(KATEGORI).map(([k, v]) => ({ nama: v.nama, gaya: GAYA[k], n: kat[k] })), ...(kosong ? [{ nama: BELUM, gaya: ['#6b7280', ''], n: kosong }] : [])]
  return {
    judul: 'Grafik Belanja menurut Jenis', subjudul: sdBulan(c), kosong: !total && !real,
    gambar: [
      { tipe: 'porsi', judul: 'Porsi realisasi menurut kategori', seri: porsi.map((p) => seri(p.nama, ...p.gaya)), label: [''], nilai: porsi.map((p) => [p.n]) },
      { tipe: 'batang', judul: 'Anggaran setahun dan realisasi menurut jenis belanja', seri: [ANGGARAN, REALISASI], label: baris.map((x) => x.nama), nilai: [baris.map((x) => x.anggaran), baris.map((x) => x.sd)] },
    ],
    kolom: [{ judul: 'Jenis Belanja', nilai: (x) => x.nama }, uang('Anggaran', 'anggaran'), pct('% Anggaran', 'pa'), uang('Realisasi s.d. Ini', 'sd'), pct('% Realisasi', 'pr'), uang('Sisa', 'sisa')],
    baris, ringkasan: [],
  }
}

function juknis(c) {
  const pagu = paguDari(c, jml(c.uraian, (u) => u.jumlah))
  const item = itemLunas(c.belanja).filter((i) => i.bulan <= c.sampai).map((i) => ({ ...i, komponen: String(i.kode_kegiatan).split('.')[1] }))
  const a = proporsiJuknis(c.uraian, pagu), p = proporsiJuknis(item, pagu)
  const status = (x) => (x.aman ? 'Sesuai' : x.jenis === 'min' ? 'Belum tercapai' : 'Melebihi batas')
  const baris = a.map((x, i) => ({ nama: x.judul, pasal: x.pasal, batas: `${x.jenis === 'min' ? 'Minimal' : 'Maksimal'} ${x.batas}%`, anggaran: x.nilai, pa: x.persen, sd: p[i].nilai, pr: p[i].persen, status: status(p[i]) }))
  return {
    judul: 'Grafik Batas Penggunaan Dana BOSP', subjudul: sdBulan(c), kosong: !jml(baris, (x) => x.anggaran + x.sd),
    gambar: [{ tipe: 'batang', satuan: 'persen', judul: 'Persentase terhadap alokasi dana setahun', seri: [ANGGARAN, REALISASI], label: baris.map((x) => x.nama), ket: baris.map((x) => `${x.batas} · ${x.status}`), nilai: [baris.map((x) => x.pa), baris.map((x) => x.pr)], batas: a.map((x) => x.batas) }],
    kolom: [{ judul: 'Ketentuan', nilai: (x) => x.nama }, { judul: 'Batas', nilai: (x) => x.batas, lebar: '2.6cm' }, uang('Anggaran', 'anggaran', TANPA_JUMLAH), pct('% Anggaran', 'pa'), uang('Realisasi s.d. Ini', 'sd', TANPA_JUMLAH), pct('% Realisasi', 'pr'), { judul: 'Keterangan', nilai: (x) => x.status, lebar: '2.4cm' }],
    baris, ringkasan: [['Alokasi dana setahun', pagu], ['Dasar', 'Permendikdasmen No. 8 Tahun 2026 Pasal 42']],
  }
}

function arus(c) {
  const b = NAMA_BULAN.map((nama, i) => ({ nama, ...ringkasanBulan(c.baris, i, c.tahun), tutup: c.ditutup?.(i) ? 'Ditutup' : 'Belum' }))
  return {
    judul: 'Grafik Arus Uang dan Saldo Kas', subjudul: `Buku Kas Umum Tahun Anggaran ${c.tahun}`, kosong: !b.some((x) => x.masuk || x.keluar),
    gambar: [
      { tipe: 'kolom', judul: 'Uang masuk dan keluar per bulan', seri: [seri('Masuk', BIRU), seri('Keluar', JINGGA, 'garis')], label: BULAN_PENDEK, nilai: [b.map((x) => x.masuk), b.map((x) => x.keluar)] },
      { tipe: 'garis', judul: 'Saldo akhir bulan (bank dan tunai)', seri: [seri('Saldo akhir', TOSCA)], label: BULAN_PENDEK, nilai: [sampaiKini(c, b.map((x) => x.saldo_akhir))] },
    ],
    kolom: [{ judul: 'Bulan', nilai: (r) => r.nama }, uang('Saldo Awal', 'saldo_awal', TANPA_JUMLAH), uang('Masuk', 'masuk'), uang('Keluar', 'keluar'), uang('Saldo Akhir', 'saldo_akhir', TANPA_JUMLAH), { judul: 'Tutup Buku', nilai: (r) => r.tutup, lebar: '1.8cm', rata: 'tengah' }],
    baris: b, ringkasan: [],
  }
}

function pajak(c) {
  const { kejadian } = kejadianPajak(c.kewajiban, { dari: `${c.tahun}-01-01`, sampai: `${c.tahun}-12-31` })
  const isi = (arah, f) => jml(kejadian.filter((k) => k.arah === arah && f(k)), (k) => k.nilai)
  const terima = NAMA_BULAN.map((_, i) => isi('terima', (k) => Number(String(k.tanggal).slice(5, 7)) === i + 1)), setor = NAMA_BULAN.map((_, i) => isi('setor', (k) => Number(String(k.tanggal).slice(5, 7)) === i + 1))
  const sisa = kumulatif(terima.map((n, i) => n - setor[i])), macam = [...new Set(kejadian.map((k) => k.jenis))].sort()
  const S = [seri('Dipungut', BIRU, 'garis'), seri('Disetor', TOSCA)]
  return {
    judul: 'Grafik Pajak Dipungut dan Disetor', subjudul: `Tahun Anggaran ${c.tahun}, termasuk pajak yang disetor mitra SIPLah`, kosong: !kejadian.length,
    gambar: [
      { tipe: 'kolom', judul: 'Pajak per bulan', seri: S, label: BULAN_PENDEK, nilai: [terima, setor] },
      { tipe: 'batang', judul: 'Pajak setahun menurut jenis', seri: S, label: macam, nilai: ['terima', 'setor'].map((a) => macam.map((m) => isi(a, (k) => k.jenis === m))) },
    ],
    kolom: [{ judul: 'Bulan', nilai: (r) => r.nama }, uang('Dipungut', 'terima'), uang('Disetor', 'setor'), uang('Belum Disetor s.d. Bulan Ini', 'sisa', TANPA_JUMLAH)],
    baris: NAMA_BULAN.map((nama, i) => ({ nama, terima: terima[i], setor: setor[i], sisa: sisa[i] })),
    ringkasan: [],
  }
}

function antarTahun(c) {
  if (!c.antarTahun?.length) return null
  const t = bandingkan(c.antarTahun, 'snp'), th = t.tahun, tiga = th.slice(-3), isi = tiga.filter((y) => t.total[y].p), ada = t.baris.filter((b) => tiga.some((y) => b.tahun[y]?.p || b.tahun[y]?.r))
  return {
    judul: 'Grafik Perbandingan Antar Tahun', subjudul: `Dana BOSP Reguler Tahun Anggaran ${th[0]}–${th.at(-1)}`, kosong: !th.some((y) => t.total[y].r || t.total[y].p),
    gambar: [
      { tipe: 'kolom', judul: 'Total rencana dan realisasi per tahun', seri: [{ ...ANGGARAN, nama: 'Rencana RKAS' }, REALISASI], label: th.map((y) => (t.total[y].serap ? `${y} (terserap ${persen(t.total[y].serap, 1)})` : String(y))), nilai: [th.map((y) => t.total[y].r || null), th.map((y) => t.total[y].p || null)] },
      { tipe: 'batang', judul: `Realisasi per SNP${isi.length === 1 ? ` tahun ${isi[0]}` : ''}`, seri: isi.map((y, i) => seri(String(y), RAMP[i + 3 - isi.length])), label: ada.map((b) => b.nama), nilai: isi.map((y) => ada.map((b) => b.tahun[y]?.p || 0)) },
    ],
    kolom: [{ judul: 'Standar Nasional Pendidikan', nilai: (r) => r.nama }, ...tiga.flatMap((y) => [{ judul: `Rencana ${y}`, nilai: (r) => r.tahun[y]?.r || 0 }, { judul: `Realisasi ${y}`, nilai: (r) => r.tahun[y]?.p || 0 }].map((k) => ({ ...k, uang: true, jumlah: true, lebar: tiga.length > 2 ? '2.1cm' : '2.5cm' })))],
    baris: ada.map((b) => ({ ...b, id: b.kode })), rapat: tiga.length > 2,
    ringkasan: [],
  }
}

const SUSUN = { bulanan, snp: (c) => perKelompok(c, 'snp', 'SNP'), komponen: (c) => perKelompok(c, 'komponen', 'Komponen'), jenis, juknis, arus, pajak, tahun: antarTahun }

/** Dokumen grafik → { judul, subjudul, gambar, kolom, baris, ringkasan, kosong, excel } | null (data antar tahun belum dimuat) */
export function susunGrafik(kunci, c) {
  const g = SUSUN[kunci]?.(c)
  if (!g) return null
  const angka = Object.fromEntries(g.kolom.filter((k) => k.angka).map((k) => [k.judul, { nilai: (r) => (r[k.angka] == null ? '' : Number(r[k.angka].toFixed(2))), lebar: 12 }]))
  return { ...g, excel: { judul: `${g.judul} — ${g.subjudul}`, kolom: lebarExcel(g.kolom, angka), baris: g.baris } }
}
