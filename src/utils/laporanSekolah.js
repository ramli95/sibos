// Laporan sekolah berbentuk tabel (realisasi, sisa dana, pengadaan, rekap SIPLah, matriks, penutupan kas) untuk Pusat Cetak.
// Setiap fungsi memberi { judul, subjudul, identitas, kolom, baris, ringkasan, orientasi, kecil, nomor, excel }. Tab Laporan memakai
// fungsi yang sama untuk Excel, sehingga cetakan dan Excel selalu sama. Modul murni.
import { SUSUNAN_REALISASI } from '@/config/laporan'
import { STATUS, KATEGORI_LABEL } from '@/config/belanja'
import { KOMPONEN_ARKAS, NAMA_KODE_ARKAS } from '@/config/kodeArkas'
import { rekapRealisasi, ringkasTahap, hasilPengadaan, rekapSiplah, itemLunas, akhirBulanIso } from './laporan'
import { proporsiJuknis } from './rkasPohon'
import { tanggalRealisasi, bnuTransaksi, urutBarisTglBnu } from './belanja'
import { kolomExcel, ringkasanBulan, saldoSampai } from './bku'
import { rupiah, persen, tanggalPendek, tanggalPanjang, NAMA_BULAN } from './format'

const jml = (a, f) => a.reduce((s, x) => s + (Number(f(x)) || 0), 0)
export const lebarExcel = (kolom, ganti = {}) => kolomExcel(kolom).map((k) => ({ ...k, ...(ganti[k.judul] || {}) }))
const PERSEN = { '%': { lebar: 9, nilai: (r) => Number((r.persen || 0).toFixed(2)) } }

/** c: { belanja, uraian, nama, versi, tahun, dari, sampai, label } (dari–sampai = bulan 0–11) */
export function laporanRealisasi(c, susunan = 'snp') {
  const rekap = rekapRealisasi({ uraian: c.uraian, belanja: c.belanja, susunan, dari: c.dari, sampai: c.sampai, nama: c.nama })
  const pagu = c.versi?.pagu || rekap.total.anggaran, nama = SUSUNAN_REALISASI.find((s) => s.kunci === susunan)?.judul || ''
  const item = itemLunas(c.belanja).filter((i) => i.bulan <= c.sampai).map((i) => ({ ...i, komponen: String(i.kode_kegiatan).split('.')[1] }))
  const kolom = [
    { judul: 'Kode', nilai: (r) => r.kode, lebar: '2.6cm', kode: true },
    { judul: 'Uraian', nilai: (r) => r.nama },
    { judul: 'Anggaran', nilai: (r) => r.anggaran, lebar: '2.8cm', uang: true, jumlah: true },
    { judul: 'Realisasi s.d. Periode Lalu', nilai: (r) => r.lalu, lebar: '2.8cm', uang: true, jumlah: true },
    { judul: 'Realisasi Periode Ini', nilai: (r) => r.kini, lebar: '2.8cm', uang: true, jumlah: true },
    { judul: 'Realisasi s.d. Periode Ini', nilai: (r) => r.sd, lebar: '2.8cm', uang: true, jumlah: true },
    { judul: 'Sisa Anggaran', nilai: (r) => r.sisa, lebar: '2.8cm', uang: true, jumlah: true },
    { judul: '%', nilai: (r) => persen(r.persen, 2).replace('%', ''), lebar: '1.3cm', rata: 'kanan' },
  ]
  return {
    judul: `Laporan Realisasi ${nama}`, subjudul: c.label, kolom, baris: rekap.baris, orientasi: 'landscape',
    identitas: [['Sumber Dana', 'BOSP Reguler'], ['Versi RKAS', c.versi?.nama || '-'], ['Alokasi', rupiah(pagu)]],
    ringkasan: proporsiJuknis(item, pagu).map((p) => [`${p.judul} (${p.jenis === 'min' ? 'min' : 'maks'} ${p.batas}%)`, `${rupiah(p.nilai)} · ${persen(p.persen)}`]),
    excel: { judul: `Realisasi ${nama} — ${c.label}`, namaBerkas: `Realisasi ${nama} ${c.label}`, kolom: lebarExcel(kolom, PERSEN) },
  }
}

const juknis = (huruf) => ['Dasar', `Permendikdasmen No. 8 Tahun 2026 Pasal 57 huruf ${huruf}`]
const satuan = [['Nama Satuan Pendidikan', 'UPT SPF SMP Negeri 19 Makassar'], ['NPSN', '40307324']]
export function laporanPenggunaan(c) {
  const k = rekapRealisasi({ uraian: c.uraian, belanja: c.belanja, susunan: 'komponen', dari: 0, sampai: 11, nama: c.nama })
  const kolom = [
    { judul: 'Kode', nilai: (r) => r.kode, lebar: '1.4cm', rata: 'tengah' },
    { judul: 'Komponen Penggunaan Dana', nilai: (r) => r.nama },
    { judul: 'Anggaran', nilai: (r) => r.anggaran, lebar: '3cm', uang: true, jumlah: true },
    { judul: 'Realisasi', nilai: (r) => r.sd, lebar: '3cm', uang: true, jumlah: true },
    { judul: 'Sisa', nilai: (r) => r.sisa, lebar: '3cm', uang: true, jumlah: true },
    { judul: '%', nilai: (r) => r.persen.toFixed(2), lebar: '1.4cm', rata: 'kanan' },
  ]
  return {
    judul: 'Laporan Realisasi Penggunaan Dana BOSP Reguler', subjudul: `Tahun Anggaran ${c.tahun}`, kolom, baris: k.baris, orientasi: 'portrait', identitas: [...satuan, juknis('a')],
    ringkasan: [['Total anggaran', k.total.anggaran], ['Total realisasi', k.total.sd], ['Sisa anggaran', k.total.sisa]],
    excel: { judul: `Laporan Realisasi Penggunaan Dana BOSP per Komponen ${c.tahun}`, kolom: lebarExcel(kolom, { ...PERSEN, 'Komponen Penggunaan Dana': { lebar: 55 } }) },
  }
}

/** Sisa dana setahun dari baris BKU */
export function sisaDana(c) {
  const t = ringkasTahap({ belanja: c.belanja, kas: c.kas, tahun: c.tahun }), akhir = `${c.tahun}-12-31`
  const j = (jenis) => jml(c.baris.filter((r) => r.jenis === jenis), (r) => r.bank + r.tunai)
  const bank = saldoSampai(c.baris, akhir, 'bank'), tunai = saldoSampai(c.baris, akhir, 'tunai')
  return {
    bank, tunai, akhir: bank + tunai,
    baris: [
      { id: 1, uraian: 'Sisa dana tahun anggaran sebelumnya (saldo awal)', nilai: j('saldo_awal') },
      { id: 2, uraian: 'Penerimaan Dana BOSP Reguler Tahap I', nilai: t.terimaI },
      { id: 3, uraian: 'Penerimaan Dana BOSP Reguler Tahap II', nilai: t.terimaII },
      { id: 4, uraian: 'Jasa giro / bunga bank', nilai: j('bunga') },
      { id: 5, uraian: 'Pengembalian / koreksi masuk', nilai: j('pengembalian') },
      { id: 6, uraian: 'Realisasi belanja (Lunas)', nilai: j('belanja') },
      { id: 7, uraian: 'Pajak bunga bank', nilai: j('pajak_bunga') },
      { id: 8, uraian: 'Biaya bank & pengeluaran lain', nilai: j('biaya_bank') + j('lainnya_keluar') },
      { id: 9, uraian: 'Pajak dipungut/dipotong yang belum disetor', nilai: j('terima_pajak') + j('setor_pajak') },
    ],
  }
}
export function laporanSisa(c) {
  const s = sisaDana(c)
  const kolom = [{ judul: 'Uraian', nilai: (r) => r.uraian }, { judul: 'Jumlah (Rp)', nilai: (r) => r.nilai, lebar: '4cm', uang: true, jumlah: true }]
  return {
    judul: 'Laporan Sisa Dana BOSP Reguler', subjudul: `Per 31 Desember ${c.tahun}`, kolom, baris: s.baris, orientasi: 'portrait', identitas: [...satuan, juknis('b')],
    ringkasan: [['Saldo rekening bank', s.bank], ['Kas tunai', s.tunai], ['Sisa dana', s.akhir]],
    excel: { judul: `Laporan Sisa Dana BOSP ${c.tahun}`, kolom: lebarExcel(kolom) },
  }
}
export function laporanPengadaan(c) {
  const d = hasilPengadaan(c.belanja)
  const kolom = [
    { judul: 'Tanggal Lunas', nilai: (r) => tanggalPendek(r.tanggal), lebar: '2cm', rata: 'tengah' },
    { judul: 'Nama Pekerjaan', nilai: (r) => r.nama_pekerjaan },
    { judul: 'Penyedia', nilai: (r) => r.penyedia, lebar: '4cm' },
    { judul: 'Cara', nilai: (r) => r.cara, lebar: '2.6cm' },
    { judul: 'No. Surat Pesanan', nilai: (r) => r.nomor_sp, lebar: '4cm' },
    { judul: 'Tgl. BAST', nilai: (r) => tanggalPendek(r.tgl_bast), lebar: '2cm', rata: 'tengah' },
    { judul: 'Nilai', nilai: (r) => r.nilai, lebar: '2.8cm', uang: true, jumlah: true },
  ]
  return {
    judul: 'Laporan Hasil Penyelesaian Pengadaan Barang/Jasa', subjudul: `Tahun Anggaran ${c.tahun}`, kolom, baris: d, orientasi: 'landscape', kecil: true, identitas: [satuan[0], juknis('c')],
    ringkasan: [['Jumlah pekerjaan', `${d.length} pekerjaan`], ['Melalui SIPLah', `${d.filter((p) => p.cara.startsWith('SIPLah')).length} pekerjaan`]],
    excel: { judul: `Laporan Hasil Pengadaan Barang dan Jasa ${c.tahun}`, kolom: lebarExcel(kolom, { 'Nama Pekerjaan': { lebar: 55 }, Penyedia: { lebar: 28 } }) },
  }
}

export function laporanSiplah(c, { mitra = '', hanyaLunas = false } = {}) {
  const rekap = rekapSiplah(c.belanja, { dari: c.dari, sampai: c.sampai, hanyaLunas })
  const baris = rekap.baris.filter((r) => !mitra || r.mitra === mitra)
  const kolom = [
    { judul: 'Tanggal', nilai: (r) => tanggalPendek(r.tanggal), lebar: '2.1cm', rata: 'tengah' },
    { judul: 'BNU', nilai: (r) => r.bnu, lebar: '1.9cm', rata: 'tengah' },
    { judul: 'Mitra SIPLah', nilai: (r) => r.mitra, lebar: '2.6cm' },
    { judul: 'Penyedia', nilai: (r) => r.penyedia, lebar: '3.6cm' },
    { judul: 'Pekerjaan', nilai: (r) => r.pekerjaan },
    { judul: 'No. SP / BAST / Invoice', nilai: (r) => [r.nomor_sp, r.nomor_bast, r.nomor_invoice].filter(Boolean).join(' / '), lebar: '4.2cm' },
    { judul: 'Status', nilai: (r) => STATUS[r.status]?.label || '', lebar: '1.7cm', rata: 'tengah' },
    { judul: 'Pajak', nilai: (r) => r.pajak, lebar: '2.4cm', uang: true, jumlah: true },
    { judul: 'Nilai (Rp)', nilai: (r) => r.nilai, lebar: '2.8cm', uang: true, jumlah: true },
  ]
  const judul = `Rekapitulasi Belanja melalui SIPLah${mitra ? ` — ${mitra}` : ''}`
  return {
    judul, subjudul: c.label, kolom, baris, orientasi: 'landscape', kecil: true,
    ringkasan: rekap.perMitra.filter((m) => !mitra || m.mitra === mitra).map((m) => [`${m.mitra} (${m.transaksi} transaksi)`, m.nilai]),
    excel: {
      judul: `${judul} — ${c.label}`, namaBerkas: `Rekap SIPLah ${c.label}`,
      kolom: [
        { judul: 'Tanggal', lebar: 12, nilai: (r) => tanggalPendek(r.tanggal) }, { kunci: 'bnu', judul: 'BNU', lebar: 12 }, { kunci: 'mitra', judul: 'Mitra SIPLah', lebar: 18 }, { kunci: 'penyedia', judul: 'Penyedia', lebar: 28 },
        { kunci: 'npwp', judul: 'NPWP', lebar: 22 }, { kunci: 'pekerjaan', judul: 'Pekerjaan', lebar: 40 }, { kunci: 'nomor_sp', judul: 'No. SP/PO', lebar: 20 },
        { kunci: 'nomor_bast', judul: 'No. BAST', lebar: 20 }, { kunci: 'nomor_invoice', judul: 'No. Invoice', lebar: 20 },
        { judul: 'Kategori', lebar: 14, nilai: (r) => KATEGORI_LABEL[r.kategori] || '' }, { judul: 'Status', lebar: 10, nilai: (r) => STATUS[r.status]?.label || '' },
        { kunci: 'pajak', judul: 'Pajak', lebar: 14, jenis: 'uang' }, { kunci: 'nilai', judul: 'Nilai', lebar: 16, jenis: 'uang' },
      ],
    },
  }
}

export function laporanNonSiplah(c) {
  const dalam = (iso) => { const m = iso ? Number(iso.slice(5, 7)) - 1 : -1; return m >= c.dari && m <= c.sampai }
  const baris = c.belanja.filter((b) => b.jenis !== 'honor' && b.cara !== 'siplah' && dalam(tanggalRealisasi(b)))
    .map((b) => ({ id: b.id, tanggal: tanggalRealisasi(b), pekerjaan: b.nama_pekerjaan, penyedia: b.rekanan?.nama_usaha || '', npwp: b.rekanan?.npwp || '', sp: b.nomor?.surat_pesanan || '', bast: b.nomor?.bast || '',
      bnu: bnuTransaksi(b), status: b.status, nilai: b.total || 0, pajak: jml((b.pajak || []).filter((p) => p.cara !== 'luar'), (p) => p.nilai) })).sort(urutBarisTglBnu)
  const kolom = [
    { judul: 'Tanggal', nilai: (r) => tanggalPendek(r.tanggal), lebar: '2cm', rata: 'tengah' },
    { judul: 'BNU', nilai: (r) => r.bnu, lebar: '2cm', rata: 'tengah' },
    { judul: 'Nama Pekerjaan', nilai: (r) => r.pekerjaan },
    { judul: 'Penyedia', nilai: (r) => r.penyedia, lebar: '4cm' },
    { judul: 'NPWP', nilai: (r) => r.npwp, lebar: '3.4cm', kode: true },
    { judul: 'No. Surat Pesanan', nilai: (r) => r.sp, lebar: '3.6cm' },
    { judul: 'Status', nilai: (r) => STATUS[r.status]?.label || r.status, lebar: '1.7cm', rata: 'tengah' },
    { judul: 'Nilai', nilai: (r) => r.nilai, lebar: '2.8cm', uang: true, jumlah: true },
    { judul: 'Pajak', nilai: (r) => r.pajak, lebar: '2.4cm', uang: true, jumlah: true },
  ]
  return { judul: 'Daftar Transaksi Belanja Non-SIPLah', subjudul: `Dana BOSP Reguler — ${c.label}`, kolom, baris, orientasi: 'landscape', kecil: true, excel: { judul: `Daftar Transaksi Non-SIPLah ${c.label}`, namaBerkas: `Transaksi Non-SIPLah ${c.label}`, kolom: kolomExcel(kolom) } }
}

const KATEGORI = [['operasional', 'Belanja Barang dan Jasa (Operasional)'], ['alat_mesin', 'Belanja Modal Peralatan dan Mesin'], ['aset_lain', 'Belanja Modal Aset Tetap Lainnya']]
export function laporanKategori(c) {
  const r = Object.fromEntries(KATEGORI.map(([k, l]) => [k, { kategori: l, siplah: 0, non: 0, honor: 0, ns: new Set(), nn: new Set() }]))
  const peta = new Map(c.belanja.map((b) => [b.id, b]))
  itemLunas(c.belanja).filter((i) => i.bulan >= c.dari && i.bulan <= c.sampai).forEach((i) => {
    const b = peta.get(i.id_belanja), g = r[i.kategori] || r.operasional
    if (b.jenis === 'honor') g.honor += i.jumlah || 0
    else if (b.cara === 'siplah') { g.siplah += i.jumlah || 0; g.ns.add(b.id) } else { g.non += i.jumlah || 0; g.nn.add(b.id) }
  })
  const baris = Object.values(r).map((g, i) => ({ id: i, ...g, tx_siplah: g.ns.size, tx_non: g.nn.size, jumlah: g.siplah + g.non + g.honor }))
  const kolom = [
    { judul: 'Kategori Belanja', nilai: (x) => x.kategori },
    { judul: 'SIPLah', nilai: (x) => x.siplah, lebar: '3.2cm', uang: true, jumlah: true },
    { judul: 'Trx', nilai: (x) => x.tx_siplah, lebar: '1.2cm', rata: 'tengah' },
    { judul: 'Non-SIPLah', nilai: (x) => x.non, lebar: '3.2cm', uang: true, jumlah: true },
    { judul: 'Trx', nilai: (x) => x.tx_non, lebar: '1.2cm', rata: 'tengah' },
    { judul: 'Honor & Transpor', nilai: (x) => x.honor, lebar: '3.2cm', uang: true, jumlah: true },
    { judul: 'Jumlah', nilai: (x) => x.jumlah, lebar: '3.4cm', uang: true, jumlah: true },
  ]
  const total = Object.fromEntries(['siplah', 'non', 'honor', 'jumlah'].map((k) => [k, jml(baris, (x) => x[k])]))
  return {
    judul: 'Rekapitulasi Belanja per Kategori — SIPLah dan Non-SIPLah', subjudul: `Dana BOSP Reguler — ${c.label}`, kolom, baris, total, orientasi: 'landscape',
    ringkasan: [['Melalui SIPLah', total.siplah], ['Di luar SIPLah', total.non], ['Honor & transpor', total.honor], ['Jumlah realisasi', total.jumlah]],
    excel: { judul: `Rekap Kategori Belanja SIPLah & Non-SIPLah ${c.label}`, namaBerkas: `Rekap Kategori SIPLah ${c.label}`, kolom: kolomExcel(kolom) },
  }
}

export const KOMP = Object.keys(KOMPONEN_ARKAS)
export function laporanMatriks(c, isi = 'anggaran') {
  const m = {}, tambah = (snp, komp, n) => { m[snp] ??= {}; m[snp][komp] = (m[snp][komp] || 0) + n }
  if (isi === 'anggaran') c.uraian.forEach((u) => tambah(u.snp, u.komponen, u.jumlah || 0))
  else itemLunas(c.belanja).filter((i) => i.bulan >= c.dari && i.bulan <= c.sampai).forEach((i) => { const s = String(i.kode_kegiatan || '').split('.'); tambah(s[0] || '-', s[1] || '-', i.jumlah || 0) })
  const baris = Object.keys(m).sort().map((snp) => ({ id: snp, snp, nama: c.nama?.kegiatan?.(snp) || NAMA_KODE_ARKAS[snp] || `SNP ${snp}`, ...Object.fromEntries(KOMP.map((k) => [k, m[snp][k] || 0])), total: jml(KOMP, (k) => m[snp][k]) }))
  const total = Object.fromEntries(KOMP.map((k) => [k, jml(baris, (r) => r[k])]))
  const kolom = [
    { judul: 'SNP', nilai: (r) => `${r.snp} ${r.nama}`, lebar: '4.6cm' },
    ...KOMP.map((k) => ({ judul: `${KOMPONEN_ARKAS[k].huruf}`, nilai: (r) => r[k], lebar: '1.75cm', uang: true, jumlah: true })),
    { judul: 'Jumlah', nilai: (r) => r.total, lebar: '2.3cm', uang: true, jumlah: true },
  ]
  const ket = isi === 'anggaran' ? `TA ${c.tahun}` : c.label
  return {
    judul: `Matriks SNP × Komponen Penggunaan Dana (${isi === 'anggaran' ? 'Anggaran' : 'Realisasi'})`, subjudul: isi === 'anggaran' ? `RKAS ${c.versi?.nama || ''} TA ${c.tahun}` : c.label, kolom, baris, total, orientasi: 'landscape', kecil: true, nomor: false,
    ringkasan: KOMP.map((k) => [`${KOMPONEN_ARKAS[k].huruf}. ${KOMPONEN_ARKAS[k].nama}`, total[k]]),
    excel: { judul: `Matriks SNP x Komponen (${isi}) ${ket}`, namaBerkas: `Matriks SNP Komponen ${c.tahun}`,
      kolom: kolom.map((k, i) => ({ judul: i === 0 ? 'SNP' : i <= KOMP.length ? `${KOMPONEN_ARKAS[KOMP[i - 1]].huruf}. ${KOMPONEN_ARKAS[KOMP[i - 1]].nama}` : 'Jumlah', lebar: i === 0 ? 40 : 16, nilai: k.nilai, jenis: i === 0 ? 'teks' : 'uang' })) },
  }
}

/** Laporan Penutupan Kas satu bulan. c + { bku (baris BKU bersaldo), kewajiban, koran, isian (tutup buku) } */
export function laporanPenutupan(c) {
  const ym = `${c.tahun}-${String(c.sampai + 1).padStart(2, '0')}`, akhir = akhirBulanIso(c.tahun, c.sampai)
  const r = ringkasanBulan(c.baris, c.sampai, c.tahun)
  const terutang = jml((c.kewajiban || []).filter((p) => p.status === 'terutang' && p.cara !== 'mitra' && p.tgl_pungut <= akhir), (p) => p.nilai)
  const angka = (v) => (v === '' || v == null ? '—' : Number(v))
  const kolom = [
    { judul: 'Tanggal', nilai: (x) => tanggalPendek(x.tanggal), lebar: '2cm', rata: 'tengah' },
    { judul: 'Kode Kegiatan', nilai: (x) => x.kode_kegiatan, lebar: '2.1cm', kode: true },
    { judul: 'Kode Rekening', nilai: (x) => x.kode_rekening, lebar: '3.2cm', kode: true },
    { judul: 'No. Bukti', nilai: (x) => x.bnu, lebar: '2cm', kode: true },
    { judul: 'Uraian', nilai: (x) => x.uraian },
    { judul: 'Penerimaan', nilai: (x) => x.masuk, lebar: '2.8cm', uang: true, jumlah: true },
    { judul: 'Pengeluaran', nilai: (x) => x.keluar, lebar: '2.8cm', uang: true, jumlah: true },
    { judul: 'Saldo', nilai: (x) => x.saldo, lebar: '2.9cm', uang: true },
  ]
  const judul = `Laporan Penutupan Kas Bulan ${NAMA_BULAN[c.sampai]} ${c.tahun}`
  return {
    judul, subjudul: `Periode 1 – ${tanggalPanjang(akhir)}`, kolom, baris: (c.bku || []).filter((x) => String(x.tanggal).startsWith(ym)), orientasi: 'landscape', kecil: true,
    ringkasan: [['Saldo awal bulan', r.saldo_awal], ['Jumlah penerimaan', r.masuk], ['Jumlah pengeluaran', r.keluar], ['Saldo akhir bulan', r.saldo_akhir], ['— saldo di bank', r.saldo_bank], ['— saldo kas tunai', r.saldo_tunai], ['Pajak belum disetor', terutang],
      ['Saldo menurut ARKAS', angka(c.isian?.saldo_arkas)], ['Saldo menurut SIMAKDA', angka(c.isian?.saldo_simakda)], ['Saldo menurut rekening koran', c.koran ? c.koran.saldo_akhir : '—']],
    excel: { judul, kolom: kolomExcel(kolom) },
  }
}
