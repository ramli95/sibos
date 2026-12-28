// Menyusun isi Paket SPJ satu transaksi menjadi daftar halaman berurutan:
// 1 Kwitansi Besar · 2 Kwitansi Kecil · 3 Pemesanan (perencanaan, pembandingan, negosiasi, SP) · 4 Proforma & Invoice
// 5 SHP & BAST · 6 Lampiran Foto · 7 Daftar penerimaan/hadir (penerimaan honor & transpor mendatar)
import { DOKUMEN } from '@/config/belanja'
import { dokumenTransaksi, kelompokRekening, itemPesanan, daftarPembayaran, biayaAdmin, biayaKirim } from '@/utils/belanja'
import { namaOrang } from '@/utils/dokumenSpj'
import { urutFormal } from '@/utils/pegawai'
import { KUNCI_PENDUKUNG, daftarSurat } from '@/utils/dokPendukung'
import DokKwitansiBesar from './DokKwitansiBesar.vue'
import DokSampul from './DokSampul.vue'
import DokKwitansiKecil from './DokKwitansiKecil.vue'
import DokSuratKuasa from './DokSuratKuasa.vue'
import DokPerencanaan from './DokPerencanaan.vue'
import DokPembandingan from './DokPembandingan.vue'
import DokNegosiasi from './DokNegosiasi.vue'
import DokSuratPesanan from './DokSuratPesanan.vue'
import DokTagihan from './DokTagihan.vue'
import DokShp from './DokShp.vue'
import DokBast from './DokBast.vue'
import DokFoto from './DokFoto.vue'
import DokDaftarHadir from './DokDaftarHadir.vue'
import DokPenerimaKonsumsi from './DokPenerimaKonsumsi.vue'
import DokPenerimaanHonor from './DokPenerimaanHonor.vue'
import DokNotulen from './DokNotulen.vue'
import DokBeritaAcaraRapat from './DokBeritaAcaraRapat.vue'
import DokHadirPekanan from './DokHadirPekanan.vue'
import DokBiodata from './DokBiodata.vue'
import DokTandaTerima from './DokTandaTerima.vue'
import DokTandaTerimaBarang from './DokTandaTerimaBarang.vue'
import DokSuratTugas from '@/components/cetak/DokSuratTugas.vue'
import DokSppd from '@/components/cetak/DokSppd.vue'
import DokUndangan from '@/components/cetak/DokUndangan.vue'
import DokRekomendasi from '@/components/cetak/DokRekomendasi.vue'
import DokIzinSiswa from '@/components/cetak/DokIzinSiswa.vue'
import DokSuratTandaTerima from '@/components/cetak/DokSuratTandaTerima.vue'
import DokSuratPermohonan from './DokSuratPermohonan.vue'
import DokPermohonanNarasumber from './DokPermohonanNarasumber.vue'
import DokTor from './DokTor.vue'
import DokRab from './DokRab.vue'
import DokPerjanjianKerja from './DokPerjanjianKerja.vue'
import DokPerjanjianSewa from './DokPerjanjianSewa.vue'
import DokBaPemeriksaan from './DokBaPemeriksaan.vue'
import DokRekapAbsensi from './DokRekapAbsensi.vue'
import DokBaKegiatan from './DokBaKegiatan.vue'
import DokLaporanKegiatan from './DokLaporanKegiatan.vue'
import { uraiBnu } from '@/utils/bnu'

const fotoNota = (foto = []) => foto.filter((f) => f.kelompok === 'nota')
const fotoDok = (foto = []) => foto.filter((f) => f.kelompok !== 'nota')

/** Kwitansi besar per BNU: transaksi lain dengan BNU sama ikut digabung */
export function grupKwitansiBesar(b, semua = []) {
  const grup = new Map()
  kelompokRekening(b.item || []).forEach((g) => {
    const bnu = String(b.bnu?.[g.kunci] || '').trim()
    // Satu transaksi = satu BNU = satu sampul/kwitansi (beberapa rekening ditulis berbaris)
    const kunci = bnu ? `bnu:${bnu.toLowerCase()}` : 'transaksi'
    if (!grup.has(kunci)) grup.set(kunci, { bnu, baris: [], dari: new Set(), pajak: [] })
    if (!bnu) grup.get(kunci).baris.push({ uraian: b.nama_pekerjaan, kode_kegiatan: g.kode_kegiatan, kode_rekening: g.kode_rekening, jumlah: g.jumlah })
  })
  grup.forEach((x) => {
    if (!x.bnu) { x.dari.add(b.id); return }
    // BNU berupa beberapa nomor (gaji per orang, koran per media) = kwitansi transaksi ini sendiri; hanya satu nomor yang sama yang digabung
    const daftar = [b, ...(uraiBnu(x.bnu).length > 1 ? [] : semua.filter((y) => y.id !== b.id))]
    daftar.forEach((y) => kelompokRekening(y.item || []).forEach((g) => {
      if (String(y.bnu?.[g.kunci] || '').trim().toLowerCase() !== x.bnu.toLowerCase()) return
      x.baris.push({ uraian: y.nama_pekerjaan, kode_kegiatan: g.kode_kegiatan, kode_rekening: g.kode_rekening, jumlah: g.jumlah })
      x.dari.add(y.id)
    }))
  })
  // Pajak: dari transaksi yang tergabung (dijumlah per jenis)
  grup.forEach((x) => {
    const per = new Map()
    ;[b, ...semua].filter((y, i, a) => x.dari.has(y.id) && a.findIndex((z) => z.id === y.id) === i).forEach((y) => (y.pajak || []).forEach((p) => {
      const lama = per.get(p.jenis) || { jenis: p.jenis, tarif: p.tarif, nilai: 0 }
      lama.nilai += p.nilai || 0
      per.set(p.jenis, lama)
    }))
    // Bila kwitansi hanya sebagian rekening transaksi, pajak ditampilkan proporsional
    const totalB = b.total || 1
    const porsi = x.dari.size === 1 ? x.baris.reduce((s, r) => s + r.jumlah, 0) / totalB : 1
    x.pajak = [...per.values()].map((p) => ({ ...p, nilai: Math.round(p.nilai * porsi) }))
    // Biaya admin transfer: dibayar sekali saat transfer CMS — hanya tampil & dijumlah di sampul dan kwitansi besar
    const asal = [b, ...semua].filter((y, i, a) => x.dari.has(y.id) && a.findIndex((z) => z.id === y.id) === i)
    x.admin = asal.reduce((s, y) => s + biayaAdmin(y), 0)
    // Biaya pengiriman ditanggung sekolah ikut dibayar → tercantum & dijumlah di sampul dan kwitansi
    x.ongkir = asal.reduce((s, y) => s + biayaKirim(y), 0)
  })
  return [...grup.values()]
}

// Surat dasar kegiatan yang diatur di Dokumen Pendukung (b.pendukung): Surat Tugas + SPPD per orang, Undangan,
// Rekomendasi, Izin Siswa — memakai format surat dinas sekolah
function halamanSuratDinas(b, o, ada) {
  const h = []
  const P = b.pendukung || {}
  const dasar = (s) => ({ profil: o.profil, kepsek: o.k?.ks ? o.k.ks(s.tanggal) : null })
  // Undangan, permohonan & permohonan narasumber bisa lebih dari satu surat (tujuan/pihak berbeda)
  const ganda = (kunci, judul, buat) => { if (ada(kunci) && P[kunci]) daftarSurat(P[kunci]).forEach((x, i, d) => h.push({ kunci, judul: d.length > 1 ? `${judul} ${i + 1}` : judul, ...buat(x), id: `${kunci}-${i}` })) }
  ganda('undangan', 'Surat Undangan', (x) => ({ komponen: DokUndangan, props: { ...dasar(x), s: x } }))
  ganda('surat_permohonan', 'Surat Permohonan', (x) => ({ komponen: DokSuratPermohonan, props: { b, k: o.k, profil: o.profil, s: x } }))
  ganda('permohonan_narasumber', 'Permohonan Narasumber', (x) => ({ komponen: DokPermohonanNarasumber, props: { b, k: o.k, profil: o.profil, s: x } }))
  if (ada('tor') && P.tor) h.push({ kunci: 'tor', judul: 'Jadwal Kegiatan (TOR)', komponen: DokTor, props: { b, k: o.k, profil: o.profil } })
  if (ada('rekomendasi') && P.rekomendasi) h.push({ kunci: 'rekomendasi', judul: 'Surat Rekomendasi', komponen: DokRekomendasi, props: { ...dasar(P.rekomendasi), s: P.rekomendasi } })
  const st = P.surat_tugas
  if (ada('surat_tugas') && st) {
    h.push({ kunci: 'surat_tugas', judul: 'Surat Tugas', komponen: DokSuratTugas, props: { ...dasar(st), st } })
    const orang = (st.peserta || []).filter((x) => x.nama)
    // Mode pengikut: satu SPPD atas nama orang pertama, yang lain tercantum sebagai pengikut
    const sppd = st.sppd?.mode === 'pengikut' ? orang.slice(0, 1).map((x) => ({ x, st: { ...st, peserta: orang } })) : orang.map((x) => ({ x, st: { ...st, peserta: [x] } }))
    if (st.sppd?.buat) sppd.forEach(({ x, st: y }, i) => ['depan', 'belakang'].forEach((sisi) =>
      h.push({ kunci: 'surat_tugas', judul: `SPPD ${x.nama.split(',')[0]}${y.peserta.length > 1 ? ' + pengikut' : ''} (${sisi})`, komponen: DokSppd, props: { ...dasar(st), st: y, sisi }, id: `sp-${i}-${sisi}` })))
  }
  if (ada('izin_siswa') && P.izin_siswa) h.push({ kunci: 'izin_siswa', judul: 'Surat Izin Mengikuti Kegiatan', komponen: DokIzinSiswa, props: { ...dasar(P.izin_siswa), s: P.izin_siswa } })
  if (ada('rab') && P.rab) h.push({ kunci: 'rab', judul: 'RAB Pekerjaan', komponen: DokRab, props: { b, k: o.k, profil: o.profil } })
  return h
}

/** Daftar dokumen yang bisa dipilih di jendela paket (kunci + judul + ikon) */
export function pilihanPaket(b, foto = []) {
  return [...dokumenTransaksi(b).filter((k) => DOKUMEN[k] && (!KUNCI_PENDUKUNG.includes(k) || b.pendukung?.[k]) && (k !== 'foto' || fotoDok(foto).length) && (k !== 'lampiran_nota' || fotoNota(foto).length) && (k !== 'tanda_terima_orang' || (b.lampiran?.sopir || []).some((x) => x.nama)) && (k !== 'tanda_terima_barang' || (b.lampiran?.terima_barang || []).some((x) => x.nama)))
    .sort((a, c) => DOKUMEN[a].urutan - DOKUMEN[c].urutan)
    .map((k) => ({ kunci: k, judul: k === 'tanda_terima_transpor' && b.jenis_honor === 'transpor' ? 'Tanda Terima Transpor' : DOKUMEN[k].judul, ikon: DOKUMEN[k].ikon }))]
}

/**
 * Halaman paket. opsi: { k (konteks), profil, foto, semua (belanja setahun), pegawai, namaKeg, namaRek, pilih: Set kunci }
 * Hasil: [{ kunci, judul, mendatar, komponen, props }]
 */
// Tanggal kegiatan beberapa hari (daftar hadir & penerima konsumsi dibuat per hari). Kosong → satu lembar, tanggal bawaan.
const hariKegiatan = (b) => { const d = (b.lampiran?.hari_kegiatan || []).filter(Boolean); return d.length ? d : [''] }

export function susunPaket(b, o) {
  const pilih = o.pilih
  const ada = (k) => pilih.has(k)
  const dasar = { b, k: o.k, profil: o.profil }
  // Surat pesanan, perencanaan & negosiasi memakai jumlah dipesan (bisa beda dari BAST)
  const bPesan = (b.item || []).some((i) => i.volume_pesan != null) ? { ...b, item: itemPesanan(b.item), total: itemPesanan(b.item).reduce((s, i) => s + i.jumlah, 0) } : b
  const pesan = { ...dasar, b: bPesan }
  const h = []
  const grup = grupKwitansiBesar(b, o.semua)
  if (ada('sampul')) grup.forEach((g, i) =>
    h.push({ kunci: 'sampul', judul: `Sampul${g.bnu ? ' ' + g.bnu : ''}`, komponen: DokSampul, props: { b, k: o.k, grup: g, namaKeg: o.namaKeg }, id: `s${i}`, satuHalaman: true }))
  if (ada('kwitansi_besar')) grup.forEach((g, i) =>
    h.push({ kunci: 'kwitansi_besar', judul: `Kwitansi Besar${g.bnu ? ' ' + g.bnu : ''}`, satuHalaman: true, komponen: DokKwitansiBesar, props: { b, k: o.k, grup: g, namaKeg: o.namaKeg, namaRek: o.namaRek }, id: `kb${i}` }))
  if (ada('kwitansi_kecil')) {
    if (b.pembayaran?.bertahap) daftarPembayaran(b).forEach((x) => h.push({ kunci: 'kwitansi_kecil', judul: `Kwitansi ${x.ke === 1 ? 'Panjar' : 'Pelunasan'}`, komponen: DokKwitansiKecil, props: { b, k: o.k, bayar: x }, id: `kk${x.ke}` }))
    else h.push({ kunci: 'kwitansi_kecil', judul: 'Kwitansi Kecil', komponen: DokKwitansiKecil, props: { b, k: o.k } })
  }
  if (ada('surat_kuasa') && b.perantara?.ada && b.perantara.nama) h.push({ kunci: 'surat_kuasa', judul: 'Surat Kuasa Perantara', komponen: DokSuratKuasa, props: dasar })
  if (ada('lampiran_nota')) {
    const nota = fotoNota(o.foto)
    const per = b.lampiran?.nota_per_halaman || 2
    const n = Math.ceil(nota.length / per)
    for (let i = 0; i < n; i++) h.push({ kunci: 'lampiran_nota', judul: `Lampiran Nota ${n > 1 ? i + 1 : ''}`.trim(), komponen: DokFoto, props: { b, k: o.k, foto: nota.slice(i * per, (i + 1) * per), perHalaman: per, ke: i + 1, dari: n, judul: 'Lampiran Nota/Kuitansi Pembelian' }, id: `n${i}` })
  }
  // Surat dasar kegiatan (Dokumen Pendukung): undangan, permohonan, TOR, rekomendasi, surat tugas & SPPD, izin, RAB
  halamanSuratDinas(b, o, ada).forEach((x) => h.push(x))
  if (ada('perencanaan')) h.push({ kunci: 'perencanaan', judul: 'Dokumen Perencanaan', komponen: DokPerencanaan, props: { ...pesan, namaRek: o.namaRek } })
  if (ada('pembandingan')) h.push({ kunci: 'pembandingan', judul: 'Hasil Pembandingan', komponen: DokPembandingan, props: pesan })
  if (ada('negosiasi')) h.push({ kunci: 'negosiasi', judul: 'Hasil Negosiasi', komponen: DokNegosiasi, props: pesan })
  if (ada('surat_pesanan')) h.push({ kunci: 'surat_pesanan', judul: 'Surat Pesanan', komponen: DokSuratPesanan, props: pesan })
  if (ada('perjanjian_kerja') && b.pendukung?.perjanjian_kerja) h.push({ kunci: 'perjanjian_kerja', judul: 'Surat Perjanjian Kerja', komponen: DokPerjanjianKerja, props: dasar })
  if (ada('perjanjian_sewa') && b.pendukung?.perjanjian_sewa) h.push({ kunci: 'perjanjian_sewa', judul: 'Surat Perjanjian Sewa', komponen: DokPerjanjianSewa, props: dasar })
  if (ada('proforma')) h.push({ kunci: 'proforma', judul: 'Proforma Invoice', komponen: DokTagihan, props: { b, k: o.k, jenis: 'proforma' } })
  if (ada('invoice')) h.push({ kunci: 'invoice', judul: 'Invoice', komponen: DokTagihan, props: { b, k: o.k, jenis: 'invoice' } })
  if (ada('shp')) h.push({ kunci: 'shp', judul: 'Surat Hasil Pemeriksaan', komponen: DokShp, props: dasar })
  if (ada('bast')) h.push({ kunci: 'bast', judul: 'Berita Acara Serah Terima', komponen: DokBast, props: dasar })
  if (ada('ba_pemeriksaan') && b.pendukung?.ba_pemeriksaan) h.push({ kunci: 'ba_pemeriksaan', judul: 'BA Pemeriksaan & Serah Terima', komponen: DokBaPemeriksaan, props: dasar })
  const dok = fotoDok(o.foto)
  if (ada('foto') && dok.length) {
    const per = b.lampiran?.foto_per_halaman || 4
    const n = Math.ceil(dok.length / per)
    for (let i = 0; i < n; i++) h.push({ kunci: 'foto', judul: `Lampiran Foto ${n > 1 ? i + 1 : ''}`.trim(), komponen: DokFoto, props: { b, k: o.k, foto: dok.slice(i * per, (i + 1) * per), perHalaman: per, ke: i + 1, dari: n }, id: `f${i}` })
  }
  if (ada('notulen')) h.push({ kunci: 'notulen', judul: 'Notulen', komponen: DokNotulen, props: dasar })
  if (ada('berita_acara_rapat')) h.push({ kunci: 'berita_acara_rapat', judul: 'Berita Acara Rapat', komponen: DokBeritaAcaraRapat, props: dasar })
  if (ada('penerimaan_honor')) h.push({ kunci: 'penerimaan_honor', judul: 'Daftar Penerimaan Honor', mendatar: true, komponen: DokPenerimaanHonor, props: dasar })
  if (ada('biodata')) (b.penerima || []).filter((x) => x.sumber === 'luar' || !x.nip).forEach((x, i) => h.push({ kunci: 'biodata', judul: `Biodata ${x.nama}`, komponen: DokBiodata, props: { ...dasar, p: x }, id: `bio${i}` }))
  if (ada('tanda_terima_transpor')) h.push({ kunci: 'tanda_terima_transpor', judul: 'Tanda Terima Transpor', mendatar: true, komponen: DokPenerimaanHonor, props: { ...dasar, transpor: true } })
  // Gelombang 3 (no. 41): tanda terima individu untuk tiap penerima honor/transpor
  if ((b.penerima || []).length && b.lampiran?.mode_terima === 'individu' && (ada('tanda_terima_transpor') || ada('penerimaan_honor'))) {
    ;(b.penerima || []).forEach((x, i) => h.push({ kunci: ada('tanda_terima_transpor') ? 'tanda_terima_transpor' : 'penerimaan_honor', judul: `Tanda Terima ${x.nama}`, komponen: DokTandaTerima,
      props: { ...dasar, individu: true, orang: [{ nama: x.nama, peran: x.jabatan || '', nilai: x.diterima ?? x.bruto, uraian: `${b.jenis_honor === 'transpor' ? 'Uang transpor' : 'Honorarium'} ${b.nama_pekerjaan}` }] }, id: `ti${i}` }))
  }
  const semuaPegawai = () => urutFormal((o.pegawai || []).filter((p) => p.aktif !== false)).map((p) => ({ nama: namaOrang(p), jabatan: p.jabatan }))
  // Nama terpilih diurutkan formal memakai data pegawai; orang luar tetap di bawah sesuai urutan input
  const urutPeserta = (daftar) => {
    const peta = new Map((o.pegawai || []).map((p) => [p.id, p]))
    const pg = daftar.filter((x) => x.id && peta.has(x.id))
    const luar = daftar.filter((x) => !x.id || !peta.has(x.id))
    const ksLuar = luar.filter((x) => /kepala\s*(sekolah|upt)/i.test(x.jabatan || ''))
    return [...ksLuar, ...urutFormal(pg.map((x) => ({ ...peta.get(x.id), _x: x }))).map((p) => p._x), ...luar.filter((x) => !ksLuar.includes(x))]
  }
  if (ada('daftar_hadir')) {
    // Pilih nama → baris sebanyak nama dipilih; tanpa nama → baris kosong sebanyak yang diminta
    const L = b.lampiran || {}
    // Honor: bawaan mengikuti nama penerima (bukan semua pegawai)
    const peserta = L.hadir_mode === 'nama' ? urutPeserta(L.hadir_nama || []) : L.hadir_mode === 'kosong' ? [] : b.jenis === 'honor' ? b.penerima : L.peserta_pegawai ? semuaPegawai() : []
    // Kegiatan beberapa hari → satu lembar per hari
    hariKegiatan(b).forEach((t, i, d) => h.push({ kunci: 'daftar_hadir', judul: `Daftar Hadir${d.length > 1 ? ' Hari ' + (i + 1) : ''}`, komponen: DokDaftarHadir, props: { ...dasar, peserta, baris: L.baris_hadir || 30, tanggal: t, hariKe: d.length > 1 ? i + 1 : 0 }, id: `dh${i}` }))
  }
  if (ada('hadir_pekanan')) {
    const n = Math.max(1, Number(b.lampiran?.jumlah_pekan) || 1)
    const pekerja = (b.penerima || []).length ? b.penerima : (b.lampiran?.sopir || []).filter((x) => x.nama)
    // Baris sebanyak nama tukang/penerima; baris kosong hanya bila belum ada nama
    for (let i = 1; i <= n; i++) h.push({ kunci: 'hadir_pekanan', judul: `Daftar Hadir Tukang${n > 1 ? ' Pekan ' + i : ''}`, mendatar: true, komponen: DokHadirPekanan, props: { ...dasar, pekan: i, dari: n, pekerja, baris: pekerja.length ? 0 : b.lampiran?.baris_tukang || 10 }, id: `hp${i}` })
  }
  if (ada('penerima_konsumsi')) {
    // Nama otomatis dari data pegawai, atau baris kosong (diisi tangan)
    const L = b.lampiran || {}
    const peserta = L.konsumsi_mode === 'nama' ? urutPeserta(L.konsumsi_nama || []) : L.konsumsi_mode === 'kosong' ? [] : L.konsumsi_pegawai ? semuaPegawai() : []
    hariKegiatan(b).forEach((t, i, d) => h.push({ kunci: 'penerima_konsumsi', judul: `Penerima Konsumsi${d.length > 1 ? ' Hari ' + (i + 1) : ''}`, komponen: DokPenerimaKonsumsi, props: { ...dasar, peserta, baris: b.lampiran?.baris_konsumsi || 50, tanggal: t, hariKe: d.length > 1 ? i + 1 : 0 }, id: `pk${i}` }))
  }
  if (ada('tanda_terima_orang')) {
    const orang = (b.lampiran?.sopir || []).filter((x) => x.nama)
    if (b.lampiran?.mode_terima === 'individu') orang.forEach((x, i) => h.push({ kunci: 'tanda_terima_orang', judul: `Tanda Terima ${x.nama}`, komponen: DokTandaTerima, props: { ...dasar, orang: [x], individu: true }, id: `tt${i}` }))
    else if (orang.length) h.push({ kunci: 'tanda_terima_orang', judul: 'Daftar Tanda Terima', mendatar: true, komponen: DokTandaTerima, props: { ...dasar, orang } })
  }
  if (ada('tanda_terima_barang')) {
    const orang = (b.lampiran?.terima_barang || []).filter((x) => x.nama)
    if (b.lampiran?.mode_terima_barang === 'individu') orang.forEach((x, i) => h.push({ kunci: 'tanda_terima_barang', judul: `Tanda Terima Barang ${x.nama}`, komponen: DokTandaTerimaBarang, props: { ...dasar, orang: [x], individu: true }, id: `tb${i}` }))
    else if (orang.length) h.push({ kunci: 'tanda_terima_barang', judul: 'Tanda Terima Barang', komponen: DokTandaTerimaBarang, props: { ...dasar, orang } })
  }
  const P = b.pendukung || {}
  if (ada('hadir_honor') && P.hadir_honor) {
    const n = Math.max(1, Number(P.hadir_honor.jumlah_pekan) || 1)
    const orang = (P.hadir_honor.orang || []).filter((x) => x.nama)
    const pekerja = orang.length ? orang : (b.penerima || []).filter((x) => x.nama)
    for (let i = 1; i <= n; i++) h.push({ kunci: 'hadir_honor', judul: `${P.hadir_honor.judul || 'Daftar Hadir Penerima Honor'}${n > 1 ? ' Pekan ' + i : ''}`, mendatar: true, komponen: DokHadirPekanan, props: { ...dasar, pekan: i, dari: n, pekerja, baris: pekerja.length ? 0 : 10, honor: P.hadir_honor }, id: `hh${i}` })
  }
  if (ada('rekap_absensi') && P.rekap_absensi) h.push({ kunci: 'rekap_absensi', judul: 'Rekap Absensi Bulanan', komponen: DokRekapAbsensi, props: dasar })
  if (ada('ba_kegiatan') && P.ba_kegiatan) h.push({ kunci: 'ba_kegiatan', judul: 'Berita Acara Kegiatan', komponen: DokBaKegiatan, props: dasar })
  if (ada('laporan_kegiatan') && P.laporan_kegiatan) h.push({ kunci: 'laporan_kegiatan', judul: P.laporan_kegiatan.jenis || 'Laporan Kegiatan', komponen: DokLaporanKegiatan, props: dasar })
  if (ada('tanda_terima_berkas') && P.tanda_terima_berkas) h.push({ kunci: 'tanda_terima_berkas', judul: 'Tanda Terima Berkas', komponen: DokSuratTandaTerima, props: { profil: o.profil, tt: P.tanda_terima_berkas } })
  return h
}
