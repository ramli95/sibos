// Pra-Reviu SPJ: memeriksa seluruh transaksi SIBOS dan menyusun potensi temuan dengan format
// Kondisi – Kriteria – Akibat – Rekomendasi (seperti temuan pemeriksaan), beserta prioritas.
// Pemeriksaan: (1) batas penggunaan dana per komponen, (2) syarat penerima honor bulanan, (3) urutan & tanggal dokumen,
// (4) pajak & penyedia, (5) indikasi pemecahan nota/paket. Hanya penanda — tidak pernah memblokir apa pun.
import { AMBANG_AWAL, DASAR } from '@/config/praReviu'
import { periksaUrutanTanggal, kodeKegiatanTransaksi, tanggalRealisasi } from './belanja'
import { hitungPajak, jatuhTempo } from './pajak'
import { itemLunas } from './laporan'
import { rupiah, tanggalPanjang } from './format'

const jml = (a, f = (x) => x) => a.reduce((s, x) => s + (Number(f(x)) || 0), 0)
const persen = (n) => `${n.toFixed(1).replace('.', ',')}%`
const komponenDari = (kode) => String(kode || '').split('.')[1]?.padStart(2, '0') || ''
const hari = (iso) => { const d = new Date(`${iso}T00:00:00`); return isNaN(d) ? null : d }
const selisihHari = (a, b) => Math.round((hari(b) - hari(a)) / 86400000)
const tglTeks = (iso) => (iso ? tanggalPanjang(iso) : '-')
const namaTransaksi = (b) => b.nama_pekerjaan || b.uraian_pembayaran || 'Transaksi'
const tautan = (b) => ({ id: b.id, label: `${namaTransaksi(b)} (${tglTeks(tanggalRealisasi(b))}, ${rupiah(b.total || 0)})` })
const normal = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').replace(/\b(toko|cv|ud|pt|tb)\b/g, '').trim()

/* ---------------- 1) Batas penggunaan dana per komponen ---------------- */
function periksaBatas(d, A, out) {
  const pagu = d.pagu || jml(d.uraian, (u) => u.jumlah)
  if (!pagu) return
  const anggaran = (k) => jml(d.uraian.filter((u) => komponenDari(u.kode_kegiatan) === k), (u) => u.jumlah)
  const realisasi = (k) => jml(itemLunas(d.belanja).filter((i) => komponenDari(i.kode_kegiatan) === k), (i) => i.jumlah)
  const akhirTahun = d.hariIni.getFullYear() > d.tahun || d.hariIni.getMonth() >= 10
  const atas = [
    { k: '12', nama: 'pembayaran honor', p: A.honor_persen, kriteria: DASAR.honor(A.honor_persen) },
    { k: '08', nama: 'pemeliharaan sarana dan prasarana', p: A.pemeliharaan_persen, kriteria: DASAR.pemeliharaan(A.pemeliharaan_persen) },
  ]
  atas.forEach(({ k, nama, p, kriteria }) => {
    const batas = (pagu * p) / 100
    const ang = anggaran(k), real = realisasi(k)
    const lebihAng = ang > batas + 1, lebihReal = real > batas + 1
    if (!lebihAng && !lebihReal) return
    out.push({
      id: `batas:${k}`, kelompok: 'anggaran', prioritas: lebihReal ? 'tinggi' : 'sedang',
      judul: `Komponen ${nama} melewati batas ${p}%`,
      kondisi: `Alokasi Dana BOS Reguler ${rupiah(pagu)}; batas ${p}% = ${rupiah(batas)}. Anggaran RKAS komponen ${nama} ${rupiah(ang)} (${persen((ang / pagu) * 100)}), realisasi s.d. sekarang ${rupiah(real)} (${persen((real / pagu) * 100)}).`,
      kriteria,
      akibat: 'Kelebihan penggunaan di atas batas dapat dinilai tidak sesuai juknis dan berpotensi diminta dikembalikan atau dikoreksi saat pemeriksaan.',
      rekomendasi: [
        lebihAng ? `Geser anggaran komponen ${nama} di RKAS/ARKAS agar tidak melebihi ${rupiah(batas)} (menu Administrasi → Pergeseran/Perubahan). Dilakukan bendahara bersama kepala sekolah.` : `Hentikan atau tunda belanja baru pada komponen ${nama}. Dilakukan bendahara.`,
        'Bila kelebihan sudah terjadi, siapkan penjelasan tertulis bertanggal hari ini kepada kepala sekolah dan konsultasikan ke Tim BOS Kota. Dilakukan bendahara.',
      ],
    })
  })
  // Perpustakaan: paling sedikit 10%
  const batasBuku = (pagu * A.perpustakaan_persen) / 100
  const angBuku = anggaran('02'), realBuku = realisasi('02')
  // Sudah terpenuhi oleh realisasi → bukan temuan
  const kurangAng = angBuku + 1 < batasBuku && realBuku + 1 < batasBuku
  const kurangReal = akhirTahun && realBuku + 1 < batasBuku
  if (kurangAng || kurangReal) {
    out.push({
      id: 'batas:02', kelompok: 'anggaran', prioritas: kurangAng ? 'tinggi' : 'sedang',
      judul: `Pengembangan perpustakaan di bawah ${A.perpustakaan_persen}%`,
      kondisi: `Paling sedikit ${A.perpustakaan_persen}% dari ${rupiah(pagu)} = ${rupiah(batasBuku)}. Anggaran RKAS komponen pengembangan perpustakaan ${rupiah(angBuku)} (${persen((angBuku / pagu) * 100)}), realisasi ${rupiah(realBuku)} (${persen((realBuku / pagu) * 100)}). Catatan: angka ini mencakup seluruh komponen perpustakaan; porsi penyediaan buku perlu dipastikan sendiri.`,
      kriteria: DASAR.perpustakaan(A.perpustakaan_persen),
      akibat: 'Komponen wajib yang tidak terpenuhi dapat menjadi catatan monev atau pemeriksaan.',
      rekomendasi: [
        kurangAng ? `Tambah anggaran penyediaan buku di RKAS hingga paling sedikit ${rupiah(batasBuku)}. Dilakukan bendahara bersama kepala sekolah.` : `Percepat realisasi belanja buku yang sudah dianggarkan sebelum akhir tahun. Dilakukan bendahara dan pengelola perpustakaan.`,
      ],
    })
  }
}

/* ---------------- 2) Syarat penerima honor bulanan ---------------- */
function periksaHonor(d, out) {
  const peg = d.pegawai || []
  const cari = (p) => peg.find((x) => (p.id && x.id === p.id) || (p.nip && x.nip && String(x.nip) === String(p.nip))) ||
    peg.find((x) => normal(x.nama) && normal(x.nama) === normal(String(p.nama || '').split(',')[0]))
  const per = new Map()
  d.belanja.filter((b) => b.status === 'lunas' && (b.penerima || []).length && kodeKegiatanTransaksi(b).some((k) => komponenDari(k) === '12')).forEach((b) => {
    b.penerima.forEach((p) => {
      if (!p.nama) return
      const x = cari(p)
      const kunci = x?.id || p.nip || normal(p.nama)
      if (!per.has(kunci)) per.set(kunci, { p, x, transaksi: [] })
      per.get(kunci).transaksi.push(b)
    })
  })
  per.forEach(({ p, x, transaksi }, kunci) => {
    const s = `${x?.status_kepegawaian || p.status_kepegawaian || ''} ${x?.jenis_asn || ''}`
    const guru = /guru/i.test(x?.jabatan || p.jabatan || '')
    const masalah = [] // [singkat, rinci]
    let tinggi = false
    if (/\b(pns|cpns|pppk|p3k|asn)\b/i.test(s)) { masalah.push(['berstatus ASN', `berstatus ${s.trim()} (ASN)`]); tinggi = true }
    if (x?.terima_tpg) { masalah.push(['menerima TPG', 'tercatat menerima tunjangan profesi guru']); tinggi = true }
    if (!x) masalah.push(['tidak ada di Data Pegawai', 'tidak ditemukan di Data Pegawai, sehingga syaratnya tidak bisa diperiksa'])
    else if (guru) {
      if (!/terdaftar|tercatat|ya/i.test(String(x.status_dapodik || ''))) masalah.push(['status Dapodik', x.status_dapodik ? `status Dapodik "${x.status_dapodik}"` : 'status Dapodik belum dicatat'])
      if (!String(x.nuptk || '').trim()) masalah.push(['NUPTK kosong', 'NUPTK belum dicatat'])
    } else if (!String(x.sk_penugasan || '').trim()) masalah.push(['SK penugasan kosong', 'surat penugasan/SK kepala sekolah belum dicatat'])
    if (!masalah.length) return
    const total = jml(transaksi, (b) => jml((b.penerima || []).filter((q) => q === p || (q.nama === p.nama)), (q) => q.bruto ?? (q.besaran || 0) * (q.volume || 1)))
    out.push({
      id: `honor:${kunci}`, kelompok: 'honor', prioritas: tinggi ? 'tinggi' : 'sedang',
      judul: `Honor bulanan ${p.nama}: ${masalah.map((m) => m[0]).join(', ')}`,
      kondisi: `${p.nama} menerima pembayaran dari komponen pembayaran honor pada ${transaksi.length} transaksi (±${rupiah(total)}). Hasil pencocokan Data Pegawai: ${masalah.map((m) => m[1]).join('; ')}.`,
      kriteria: guru || !x ? DASAR.syarat_guru : DASAR.syarat_tendik,
      akibat: tinggi ? 'Honor kepada penerima yang tidak memenuhi syarat dapat dinilai tidak sah dan diminta dikembalikan ke kas BOS.' : 'Bila syarat tidak dapat dibuktikan, pembayaran honor dapat dipertanyakan saat pemeriksaan.',
      rekomendasi: tinggi
        ? ['Periksa kembali status kepegawaian dan tunjangan penerima. Bila memang tidak memenuhi syarat, hentikan pembayaran honor dari BOS mulai bulan berikutnya. Dilakukan bendahara bersama kepala sekolah.', 'Konsultasikan pembayaran yang sudah terjadi ke Tim BOS Kota sebelum SPJ diserahkan. Dilakukan kepala sekolah.']
        : [x ? 'Lengkapi data penerima di Master Data → Pegawai (status Dapodik, NUPTK, atau nomor SK penugasan) sesuai dokumen yang memang ada. Dilakukan bendahara/operator.' : 'Tambahkan penerima ke Data Pegawai beserta status dan dokumen penugasannya, lalu pilih ulang dari Data Pegawai di transaksi honor. Dilakukan bendahara.', 'Lampirkan salinan SK penugasan/bukti Dapodik pada arsip SPJ honor. Dilakukan bendahara.'],
      tautan: transaksi.map(tautan),
    })
  })
}

/* ---------------- 3) Urutan & tanggal dokumen ---------------- */
function periksaTanggal(d, out) {
  const minggu = []
  d.belanja.filter((b) => b.status === 'lunas' && b.jenis !== 'honor').forEach((b) => {
    const siplah = b.cara === 'siplah'
    if (b.tgl_terima && b.tgl_lunas && b.tgl_lunas < b.tgl_terima) {
      out.push({
        id: `tanggal:bayar:${b.id}`, kelompok: 'tanggal', prioritas: siplah ? 'sedang' : 'tinggi',
        judul: 'Dibayar sebelum barang/jasa diterima',
        kondisi: `${namaTransaksi(b)}: lunas dibayar ${tglTeks(b.tgl_lunas)}, sedangkan pemeriksaan & serah terima (BAST) ${tglTeks(b.tgl_terima)} — ${selisihHari(b.tgl_lunas, b.tgl_terima)} hari setelah bayar.`,
        kriteria: DASAR.bayar_setelah_terima,
        akibat: 'Urutan bukti menjadi tidak logis; pemeriksa dapat menilai pembayaran tidak didukung penerimaan barang pada saat bayar.',
        rekomendasi: ['Periksa apakah tanggal yang tercatat di SIBOS memang sesuai dokumen asli. Bila salah ketik, perbaiki di transaksi.', 'Bila memang terjadi, tulis kronologi jujur bertanggal hari ini kepada kepala sekolah — jangan mengubah tanggal dokumen asli. Dilakukan bendahara.', 'Untuk transaksi berikutnya, buat BAST pada hari barang diterima dan bayar sesudahnya. Dilakukan bendahara dan penerima barang.'],
        tautan: [tautan(b)],
      })
    }
    const lain = periksaUrutanTanggal(b).filter((g) => !(/lunas/i.test(g) && /BAST|serah terima/i.test(g)))
    if (lain.length) {
      out.push({
        id: `tanggal:urut:${b.id}`, kelompok: 'tanggal', prioritas: 'sedang',
        judul: 'Urutan tanggal dokumen tidak runtut',
        kondisi: `${namaTransaksi(b)}: ${lain.join(' ')}`,
        kriteria: DASAR.urutan,
        akibat: 'Dokumen yang tanggalnya tidak runtut mudah dipertanyakan keabsahannya.',
        rekomendasi: ['Cocokkan tanggal di SIBOS dengan dokumen asli; perbaiki bila salah ketik. Bila dokumen aslinya memang demikian, siapkan penjelasan tertulis. Dilakukan bendahara.'],
        tautan: [tautan(b)],
      })
    }
    const tglMinggu = [['tgl_pesanan', 'pesanan'], ['tgl_terima', 'BAST'], ['tgl_lunas', 'pembayaran']].filter(([k]) => b[k] && hari(b[k])?.getDay() === 0)
    if (tglMinggu.length) minggu.push({ b, ket: tglMinggu.map(([k, n]) => `${n} ${tglTeks(b[k])}`).join(', ') })
  })
  if (minggu.length) {
    out.push({
      id: 'tanggal:minggu', kelompok: 'tanggal', prioritas: 'rendah',
      judul: `${minggu.length} transaksi bertanggal hari Minggu`,
      kondisi: minggu.slice(0, 8).map((m) => `${namaTransaksi(m.b)} (${m.ket})`).join('; ') + (minggu.length > 8 ? `; dan ${minggu.length - 8} lainnya.` : '.'),
      kriteria: DASAR.urutan,
      akibat: 'Dokumen bertanggal hari libur sering ditanyakan pemeriksa karena tidak lazim untuk kegiatan sekolah.',
      rekomendasi: ['Pastikan tanggal sesuai kejadian sebenarnya (mis. kegiatan memang di hari Minggu) dan simpan bukti pendukungnya, seperti undangan atau foto kegiatan. Dilakukan bendahara.'],
      tautan: minggu.map((m) => tautan(m.b)),
    })
  }
}

/* ---------------- 4) Pajak & penyedia ---------------- */
function periksaPajak(d, out) {
  const peta = new Map(d.belanja.map((b) => [b.id, b]))
  const iso = (t) => `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`
  const kini = iso(d.hariIni)
  const perBelanja = (daftar) => { const m = new Map(); daftar.forEach((p) => { if (!m.has(p.id_belanja)) m.set(p.id_belanja, []); m.get(p.id_belanja).push(p) }); return m }
  const sendiri = (d.kewajiban || []).filter((p) => p.cara !== 'mitra' && p.cara !== 'luar' && p.nilai > 0)

  perBelanja(sendiri.filter((p) => p.status === 'terutang' && jatuhTempo(p) && jatuhTempo(p) < kini)).forEach((ps, id) => {
    const b = peta.get(id) || { id, nama_pekerjaan: ps[0].uraian }
    out.push({
      id: `pajak:telat:${id}`, kelompok: 'pajak', prioritas: 'tinggi',
      judul: `Pajak lewat batas setor belum disetor (${ps.map((p) => p.jenis).join(', ')})`,
      kondisi: `${namaTransaksi(b)}: ${ps.map((p) => `${p.jenis} ${rupiah(p.nilai)} dipungut/dipotong ${tglTeks(p.tgl_pungut)}, batas setor ${tglTeks(jatuhTempo(p))}`).join('; ')}. Belum ada setoran yang tercatat.`,
      kriteria: DASAR.setor,
      akibat: 'Keterlambatan setor dapat dikenai sanksi administrasi, dan uang pajak yang masih di kas sekolah menjadi temuan.',
      rekomendasi: ['Buat kode billing dan setor segera, lalu catat tanggal setor dan NTPN di menu Pajak. Dilakukan bendahara.', 'Bila sudah disetor tetapi belum dicatat, catat setorannya di SIBOS sesuai bukti penerimaan negara.'],
      tautan: [tautan(b)],
    })
  })
  perBelanja(sendiri.filter((p) => p.status === 'disetor' && p.tgl_setor && jatuhTempo(p) && p.tgl_setor > jatuhTempo(p))).forEach((ps, id) => {
    const b = peta.get(id) || { id, nama_pekerjaan: ps[0].uraian }
    out.push({
      id: `pajak:lambat:${id}`, kelompok: 'pajak', prioritas: 'sedang',
      judul: 'Pajak disetor melewati batas setor',
      kondisi: `${namaTransaksi(b)}: ${ps.map((p) => `${p.jenis} ${rupiah(p.nilai)} disetor ${tglTeks(p.tgl_setor)} (batas ${tglTeks(jatuhTempo(p))}, terlambat ${selisihHari(jatuhTempo(p), p.tgl_setor)} hari)`).join('; ')}.`,
      kriteria: DASAR.setor,
      akibat: 'Keterlambatan setor berpotensi dikenai sanksi administrasi dan dicatat pemeriksa.',
      rekomendasi: ['Simpan bukti setor dan siapkan penjelasan penyebab keterlambatan. Dilakukan bendahara.', 'Setor pajak paling lambat sesuai batas pada bulan-bulan berikutnya (pantau Dasbor → pajak terutang).'],
      tautan: [tautan(b)],
    })
  })
  const tanpaNtpn = sendiri.filter((p) => p.status === 'disetor' && !String(p.ntpn || '').trim())
  if (tanpaNtpn.length) {
    const ids = [...new Set(tanpaNtpn.map((p) => p.id_belanja))]
    out.push({
      id: 'pajak:ntpn', kelompok: 'pajak', prioritas: 'sedang',
      judul: `${tanpaNtpn.length} setoran pajak belum mencatat NTPN`,
      kondisi: `Total ${rupiah(jml(tanpaNtpn, (p) => p.nilai))} pada ${ids.length} transaksi sudah ditandai disetor, tetapi NTPN-nya kosong.`,
      kriteria: DASAR.ntpn,
      akibat: 'Tanpa NTPN, setoran sulit dibuktikan dan dicocokkan dengan data pajak.',
      rekomendasi: ['Lengkapi NTPN dari bukti penerimaan negara di menu Pajak → Setoran. Dilakukan bendahara.'],
      tautan: ids.map((id) => peta.get(id)).filter(Boolean).map(tautan),
    })
  }
  // Pajak yang menurut tabel aturan seharusnya ada, tetapi tidak dicatat / nilainya lebih kecil
  d.belanja.filter((b) => b.status === 'lunas' && b.sumber !== 'migrasi').forEach((b) => {
    let usul = []
    try { usul = hitungPajak(b) } catch { return }
    const catat = (jenis) => jml((b.pajak || []).filter((p) => p.jenis === jenis), (p) => p.nilai)
    const perJenis = new Map()
    usul.filter((p) => p.nilai > 0).forEach((p) => perJenis.set(p.jenis, (perJenis.get(p.jenis) || 0) + p.nilai))
    const kurang = [...perJenis].filter(([j, n]) => catat(j) < n - Math.max(1000, n * 0.05))
    if (!kurang.length) return
    const hilang = kurang.filter(([j]) => !catat(j))
    out.push({
      id: `pajak:aturan:${b.id}`, kelompok: 'pajak', prioritas: hilang.length ? 'sedang' : 'rendah',
      judul: hilang.length ? `Pajak sesuai aturan tidak dicatat (${hilang.map(([j]) => j).join(', ')})` : 'Nilai pajak lebih kecil dari hitungan aturan',
      kondisi: `${namaTransaksi(b)} (${b.rekanan?.nama_usaha || 'tanpa penyedia'}${b.rekanan?.status_pkp ? ', PKP' : ''}): ${kurang.map(([j, n]) => `${j} menurut aturan ${rupiah(n)}, tercatat ${rupiah(catat(j))}`).join('; ')}.`,
      kriteria: DASAR.pajak_aturan,
      akibat: 'Pajak yang kurang dipungut/dipotong menjadi kewajiban bendahara dan dapat menjadi temuan kurang setor.',
      rekomendasi: ['Periksa alasan pajak tidak dicentang atau nilainya diubah di transaksi. Bila memang tidak terutang (mis. penyedia memakai Suket PP 55, barang dibebaskan), catat alasannya. Dilakukan bendahara.', 'Bila memang terutang, pungut/potong dan setor kekurangannya, lalu catat di SIBOS.'],
      tautan: [tautan(b)],
    })
  })
  // Penyedia tanpa NPWP
  const tanpaNpwp = new Map()
  d.belanja.filter((b) => b.status === 'lunas' && b.jenis !== 'honor' && b.cara !== 'siplah' && b.rekanan?.nama_usaha && !String(b.rekanan.npwp || '').replace(/\D/g, '')).forEach((b) => {
    const k = normal(b.rekanan.nama_usaha)
    if (!tanpaNpwp.has(k)) tanpaNpwp.set(k, { nama: b.rekanan.nama_usaha, transaksi: [] })
    tanpaNpwp.get(k).transaksi.push(b)
  })
  tanpaNpwp.forEach(({ nama, transaksi }, k) => {
    out.push({
      id: `pajak:npwp:${k}`, kelompok: 'pajak', prioritas: 'sedang',
      judul: `Penyedia ${nama} belum ber-NPWP`,
      kondisi: `${transaksi.length} transaksi lunas senilai ${rupiah(jml(transaksi, (b) => b.total))} dengan ${nama} tanpa NPWP tercatat.`,
      kriteria: DASAR.npwp,
      akibat: 'Penyedia tanpa NPWP tidak memenuhi syarat penyedia, dan tarif PPh menjadi lebih tinggi.',
      rekomendasi: ['Minta NPWP penyedia (bisa NIK yang sudah dipadankan) dan lengkapi di Master Data → Rekanan. Dilakukan bendahara.', 'Untuk belanja berikutnya, utamakan penyedia yang memenuhi syarat.'],
      tautan: transaksi.map(tautan),
    })
  })
}

/* ---------------- 5) Indikasi pemecahan nota / paket ---------------- */
function rangkaian(daftar, jendela) {
  const urut = [...daftar].sort((a, b) => String(a.t).localeCompare(String(b.t)))
  const hasil = []
  let cur = []
  urut.forEach((x) => {
    if (cur.length && selisihHari(cur[cur.length - 1].t, x.t) > jendela) { hasil.push(cur); cur = [] }
    cur.push(x)
  })
  if (cur.length) hasil.push(cur)
  return hasil.filter((g) => g.length >= 2)
}
function periksaPecah(d, A, out) {
  const per = new Map()
  d.belanja.filter((b) => b.status === 'lunas' && b.jenis !== 'honor' && b.cara !== 'siplah' && b.rekanan?.nama_usaha && (b.tgl_pesanan || b.tgl_lunas)).forEach((b) => {
    const k = normal(b.rekanan.nama_usaha)
    if (!per.has(k)) per.set(k, [])
    per.get(k).push({ b, t: b.tgl_pesanan || b.tgl_lunas, n: Number(b.total) || 0 })
  })
  per.forEach((daftar, k) => {
    // a) Nota di bawah batas pemungutan PPN
    rangkaian(daftar.filter((x) => x.n > 0 && x.n <= A.batas_pecah), A.jendela_pecah_hari).forEach((g) => {
      const total = jml(g, (x) => x.n)
      if (total <= A.batas_pecah || Math.max(...g.map((x) => x.n)) < A.batas_pecah * 0.5) return
      const r = g[0].b.rekanan
      const samaHari = new Set(g.map((x) => x.t)).size === 1
      out.push({
        id: `pecah:pajak:${k}:${g[0].b.id}`, kelompok: 'pecah', prioritas: r.status_pkp || samaHari ? 'tinggi' : 'sedang',
        judul: `${g.length} nota ${r.nama_usaha} masing-masing ≤ ${rupiah(A.batas_pecah)}, jumlahnya ${rupiah(total)}`,
        kondisi: `${samaHari ? `Pada tanggal yang sama (${tglTeks(g[0].t)})` : `Dalam ${selisihHari(g[0].t, g[g.length - 1].t)} hari (${tglTeks(g[0].t)} – ${tglTeks(g[g.length - 1].t)})`} ada ${g.length} transaksi dengan ${r.nama_usaha}${r.status_pkp ? ' (PKP)' : ''}: ${g.map((x) => rupiah(x.n)).join(' + ')} = ${rupiah(total)}.`,
        kriteria: DASAR.pecah_pajak(rupiah(A.batas_pecah)),
        akibat: r.status_pkp ? 'Bila sebenarnya satu transaksi, PPN seharusnya dipungut atas nilai utuh dan pemecahan nota dapat dinilai sebagai upaya menghindari pajak.' : 'Pemecahan nota dapat dipertanyakan pemeriksa walaupun penyedia bukan PKP.',
        rekomendasi: ['Periksa apakah transaksi-transaksi ini memang kebutuhan terpisah (kegiatan, waktu pesan, atau barang berbeda). Bila ya, catat alasannya di sini. Dilakukan bendahara.', r.status_pkp ? 'Bila sebenarnya satu transaksi, hitung ulang PPN atas nilai utuh dan setor kekurangannya. Dilakukan bendahara.' : 'Untuk belanja berikutnya, satukan pembelian yang sejenis dalam satu pesanan.', 'Tulis penjelasan jujur bertanggal hari ini bila nota dipecah atas saran toko. Dilakukan bendahara kepada kepala sekolah.'],
        tautan: g.map((x) => tautan(x.b)),
      })
    })
    // b) Paket di bawah batas perbandingan harga
    rangkaian(daftar.filter((x) => x.n > 0 && x.n <= A.batas_pengadaan), A.jendela_pengadaan_hari).forEach((g) => {
      const total = jml(g, (x) => x.n)
      if (total <= A.batas_pengadaan) return
      const r = g[0].b.rekanan
      out.push({
        id: `pecah:paket:${k}:${g[0].b.id}`, kelompok: 'pecah', prioritas: 'sedang',
        judul: `Belanja ke ${r.nama_usaha} ${rupiah(total)} dalam ${g.length} paket berdekatan`,
        kondisi: `${tglTeks(g[0].t)} – ${tglTeks(g[g.length - 1].t)}: ${g.length} transaksi dengan ${r.nama_usaha}, masing-masing ≤ ${rupiah(A.batas_pengadaan)}, jumlah ${rupiah(total)}.`,
        kriteria: DASAR.pecah_pengadaan(rupiah(A.batas_pengadaan)),
        akibat: 'Bila sebenarnya satu kebutuhan, pemecahan paket dapat dinilai menghindari kewajiban perbandingan harga.',
        rekomendasi: ['Pastikan paket-paket ini memang kebutuhan yang berbeda dan catat alasannya. Dilakukan bendahara.', 'Bila satu kebutuhan, lampirkan bukti perbandingan harga/negosiasi yang memang ada. Untuk berikutnya lakukan perbandingan harga paling sedikit 2 penyedia.'],
        tautan: g.map((x) => tautan(x.b)),
      })
    })
  })
}

const URUT_PRIORITAS = { tinggi: 0, sedang: 1, rendah: 2 }

/**
 * d: { tahun, belanja, kewajiban, uraian, pagu, pegawai, ambang, hariIni }
 * Hasil: { temuan: [...], risiko: 'tinggi'|'sedang'|'rendah'|'aman', diperiksa: [{ kelompok, judul, jumlah }] }
 */
export function periksaSpj(d) {
  const A = { ...AMBANG_AWAL, ...(d.ambang || {}) }
  const data = { tahun: d.tahun, belanja: d.belanja || [], kewajiban: d.kewajiban || [], uraian: d.uraian || [], pagu: Number(d.pagu) || 0, pegawai: d.pegawai || [], hariIni: d.hariIni || new Date() }
  const temuan = []
  periksaBatas(data, A, temuan)
  periksaHonor(data, temuan)
  periksaTanggal(data, temuan)
  periksaPajak(data, temuan)
  periksaPecah(data, A, temuan)
  temuan.sort((a, b) => URUT_PRIORITAS[a.prioritas] - URUT_PRIORITAS[b.prioritas])
  const lunas = data.belanja.filter((b) => b.status === 'lunas')
  const risiko = temuan.some((t) => t.prioritas === 'tinggi') ? 'tinggi' : temuan.some((t) => t.prioritas === 'sedang') ? 'sedang' : temuan.length ? 'rendah' : 'aman'
  const diperiksa = [
    { kelompok: 'anggaran', judul: `Batas honor ${A.honor_persen}%, pemeliharaan ${A.pemeliharaan_persen}%, perpustakaan ≥ ${A.perpustakaan_persen}%`, jumlah: data.uraian.length ? 3 : 0 },
    { kelompok: 'honor', judul: 'Syarat penerima honor bulanan (ASN, TPG, Dapodik, NUPTK, SK)', jumlah: lunas.filter((b) => kodeKegiatanTransaksi(b).some((k) => komponenDari(k) === '12')).length },
    { kelompok: 'tanggal', judul: 'Bayar setelah BAST, urutan tanggal, hari Minggu', jumlah: lunas.filter((b) => b.jenis !== 'honor').length },
    { kelompok: 'pajak', judul: 'Batas setor, NTPN, pajak sesuai aturan, NPWP penyedia', jumlah: lunas.length },
    { kelompok: 'pecah', judul: `Nota ≤ ${rupiah(A.batas_pecah)} dan paket ≤ ${rupiah(A.batas_pengadaan)} dari penyedia sama`, jumlah: lunas.filter((b) => b.cara !== 'siplah' && b.jenis !== 'honor').length },
  ]
  return { temuan, risiko, diperiksa, ambang: A }
}
