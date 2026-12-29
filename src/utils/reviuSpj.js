// Reviu SPJ: memeriksa seluruh transaksi SIBOS dan menyusun potensi temuan dengan format
// Kondisi – Kriteria – Akibat – Rekomendasi (seperti temuan pemeriksaan), beserta prioritas.
// Pemeriksaan: (1) batas penggunaan dana per komponen, (2) syarat penerima honor bulanan, (3) urutan & tanggal dokumen,
// (4) pajak & penyedia, (5) indikasi pemecahan nota/paket. Hanya penanda — tidak pernah memblokir apa pun.
import { AMBANG_AWAL, DASAR } from '@/config/reviuSpj'
import { periksaUrutanTanggal, kodeKegiatanTransaksi, tanggalRealisasi, kunciUraian, petaPagu, kelengkapan } from './belanja'
import { JENIS_NOMOR } from '@/config/belanja'
import { hitungPajak, jatuhTempo } from './pajak'
import { itemLunas } from './laporan'
import { rupiah, tanggalPanjang, NAMA_BULAN } from './format'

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
      rekomendasi: ['Lengkapi NTPN dari bukti penerimaan negara di menu Pajak → Status Pajak. Dilakukan bendahara.'],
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
      kondisi: `${transaksi.length} transaksi senilai ${rupiah(jml(transaksi, (b) => b.total))} dengan ${nama} tanpa NPWP tercatat.`,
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

/* ---------------- 6) Realisasi melebihi pagu uraian RKAS / belanja di luar RKAS ---------------- */
function periksaPaguUraian(d, out) {
  if (!d.uraian.length) return
  const pakai = new Map()
  const transaksi = new Map()
  d.belanja.filter((b) => b.status !== 'draf').forEach((b) => (b.item || []).forEach((i) => {
    const k = kunciUraian(i)
    if (!pakai.has(k)) { pakai.set(k, { lunas: 0, komitmen: 0 }); transaksi.set(k, new Set()) }
    pakai.get(k).komitmen += Number(i.jumlah) || 0
    if (b.status === 'lunas') pakai.get(k).lunas += Number(i.jumlah) || 0
    transaksi.get(k).add(b)
  }))
  const lebih = [...petaPagu(d.uraian)].map(([k, x]) => ({ u: { ...x.u, jumlah: x.jumlah }, p: pakai.get(k) || { lunas: 0, komitmen: 0 } })).filter((x) => x.p.komitmen > (x.u.jumlah || 0) + 1)
  if (lebih.length) {
    const realLebih = lebih.filter((x) => x.p.lunas > (x.u.jumlah || 0) + 1)
    const teks = (x) => `${x.u.uraian || x.u.uraian_rkas || x.u.kode_rekening} (${x.u.kode_kegiatan}): pagu ${rupiah(x.u.jumlah || 0)}, ${x.p.lunas > (x.u.jumlah || 0) + 1 ? `realisasi ${rupiah(x.p.lunas)}` : `termasuk yang belum lunas ${rupiah(x.p.komitmen)}`}`
    out.push({
      id: 'anggaran:uraian', kelompok: 'anggaran', prioritas: realLebih.length ? 'tinggi' : 'sedang',
      judul: `${lebih.length} uraian RKAS terlampaui${realLebih.length ? ` (${realLebih.length} sudah terealisasi)` : ''}`,
      kondisi: lebih.slice(0, 8).map(teks).join('; ') + (lebih.length > 8 ? `; dan ${lebih.length - 8} uraian lainnya.` : '.'),
      kriteria: DASAR.ketersediaan,
      akibat: 'Belanja di atas pagu uraian tidak didukung ketersediaan anggaran dan akan ditolak/bermasalah saat input ARKAS.',
      rekomendasi: ['Lakukan pergeseran anggaran di ARKAS untuk uraian yang terlampaui (Administrasi → Pergeseran/Perubahan), lalu perbarui RKAS di SIBOS. Dilakukan bendahara bersama kepala sekolah.', 'Bila salah pilih uraian saat input belanja, pindahkan item ke uraian RKAS yang benar.'],
      tautan: [...new Set(lebih.flatMap((x) => [...(transaksi.get(kunciUraian(x.u)) || [])]))].filter((b) => b.id).map(tautan),
    })
  }
  // Item lunas yang kegiatannya tidak ada di RKAS berlaku (sedang), atau hanya pasangan kegiatan + rekeningnya yang tidak ada (rendah;
  // bisa karena RKAS sudah digeser setelah transaksi dibuat)
  const kegiatan = new Set(d.uraian.map((u) => u.kode_kegiatan))
  const pasangan = new Set(d.uraian.map((u) => `${u.kode_kegiatan}|${u.kode_rekening}`))
  const cek = (i) => i.kode_kegiatan && i.kode_rekening && i.kode_rekening !== '-' && !pasangan.has(`${i.kode_kegiatan}|${i.kode_rekening}`)
  const luar = d.belanja.filter((b) => b.status === 'lunas' && (b.item || []).some(cek))
  if (luar.length) {
    const tanpaKegiatan = luar.filter((b) => (b.item || []).some((i) => cek(i) && !kegiatan.has(i.kode_kegiatan)))
    out.push({
      id: 'anggaran:luar', kelompok: 'anggaran', prioritas: tanpaKegiatan.length ? 'sedang' : 'rendah',
      judul: tanpaKegiatan.length ? `${tanpaKegiatan.length} transaksi memakai kegiatan yang tidak ada di RKAS berlaku` : `${luar.length} transaksi memakai rekening yang tidak ada di RKAS berlaku`,
      kondisi: luar.slice(0, 8).map((b) => `${namaTransaksi(b)} (${[...new Set((b.item || []).filter(cek).map((i) => `${i.kode_kegiatan} · ${i.kode_rekening}`))].join(', ')})`).join('; ') + (luar.length > 8 ? `; dan ${luar.length - 8} lainnya.` : '.') + ' Bisa terjadi bila RKAS sudah digeser/diubah setelah transaksi dibuat.',
      kriteria: DASAR.ketersediaan,
      akibat: 'Belanja yang tidak tercantum di RKAS berlaku tidak memiliki dasar anggaran dan tidak dapat dicatat di ARKAS.',
      rekomendasi: ['Periksa apakah kode kegiatan/rekening transaksi sama dengan yang tercatat di ARKAS. Bila RKAS di SIBOS berbeda dengan ARKAS, impor ulang RKAS terbaru; bila transaksi salah kode, perbaiki itemnya. Dilakukan bendahara.'],
      tautan: luar.map(tautan),
    })
  }
}

/* ---------------- 7) Dominasi satu penyedia ---------------- */
function periksaDominasi(d, A, out) {
  const daftar = d.belanja.filter((b) => b.status === 'lunas' && b.jenis !== 'honor' && b.cara !== 'siplah' && b.rekanan?.nama_usaha)
  const total = jml(daftar, (b) => b.total)
  if (total < 10_000_000) return
  const per = new Map()
  daftar.forEach((b) => { const k = normal(b.rekanan.nama_usaha); if (!per.has(k)) per.set(k, { nama: b.rekanan.nama_usaha, transaksi: [] }); per.get(k).transaksi.push(b) })
  per.forEach(({ nama, transaksi }, k) => {
    const n = jml(transaksi, (b) => b.total)
    const porsi = (n / total) * 100
    if (porsi < A.dominasi_persen || transaksi.length < 3) return
    out.push({
      id: `pecah:dominasi:${k}`, kelompok: 'pecah', prioritas: 'rendah',
      judul: `${nama} menerima ${persen(porsi)} belanja non-SIPLah`,
      kondisi: `${transaksi.length} transaksi lunas senilai ${rupiah(n)} dari total belanja non-SIPLah ${rupiah(total)} diberikan kepada ${nama}.`,
      kriteria: DASAR.rekanan,
      akibat: 'Penyedia yang sangat dominan sering ditanyakan pemeriksa: apakah ada perbandingan harga dan apakah ada hubungan kepentingan.',
      rekomendasi: ['Simpan bukti perbandingan harga/negosiasi yang memang ada untuk belanja ke penyedia ini. Dilakukan bendahara.', 'Bila penyedia milik/keluarga pegawai sekolah, catat hal itu secara terbuka. Untuk berikutnya, bandingkan dengan penyedia lain atau gunakan SIPLah.'],
      tautan: transaksi.map(tautan),
    })
  })
}

/* ---------------- 8) Kas tunai & penutupan buku ---------------- */
function periksaKas(d, A, out) {
  const iso = (t) => `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`
  const baris = [...(d.baris || [])].filter((x) => x.tanggal && x.tunai).sort((a, b) => String(a.tanggal).localeCompare(String(b.tanggal)))
  let saldo = 0, minus = null, atasSejak = null, atasTerlama = null
  const perTanggal = new Map()
  baris.forEach((x) => perTanggal.set(x.tanggal, (perTanggal.get(x.tanggal) || 0) + (Number(x.tunai) || 0)))
  const kini = iso(d.hariIni)
  ;[...perTanggal].forEach(([t, v], i, arr) => {
    saldo += v
    if (saldo < -1 && !minus) minus = { t, saldo }
    if (saldo > A.saldo_tunai) { if (!atasSejak) atasSejak = t } else atasSejak = null
    const akhir = arr[i + 1]?.[0] || kini
    if (atasSejak && selisihHari(atasSejak, akhir) > A.saldo_tunai_hari && (!atasTerlama || selisihHari(atasSejak, akhir) > atasTerlama.hari)) atasTerlama = { dari: atasSejak, sampai: akhir, hari: selisihHari(atasSejak, akhir), saldo }
  })
  if (minus) {
    out.push({
      id: 'kas:minus', kelompok: 'kas', prioritas: 'tinggi',
      judul: 'Saldo kas tunai pernah minus',
      kondisi: `Menurut buku pembantu kas di SIBOS, saldo tunai menjadi ${rupiah(minus.saldo)} pada ${tglTeks(minus.t)} — pengeluaran tunai lebih besar dari uang tunai yang tercatat.`,
      kriteria: DASAR.bku,
      akibat: 'Pencatatan kas tidak logis: ada pembayaran tunai tanpa penarikan tunai yang tercatat, atau penarikan tercatat terlambat.',
      rekomendasi: ['Periksa penarikan tunai (Buku Kas → transaksi kas) di sekitar tanggal tersebut dan cocokkan dengan rekening koran. Catat penarikan yang terlewat sesuai tanggal sebenarnya. Dilakukan bendahara.', 'Periksa juga transaksi yang cara bayarnya salah ditandai tunai padahal transfer.'],
    })
  }
  if (atasTerlama) {
    out.push({
      id: 'kas:mengendap', kelompok: 'kas', prioritas: 'rendah',
      judul: `Saldo tunai di atas ${rupiah(A.saldo_tunai)} selama ${atasTerlama.hari} hari`,
      kondisi: `Saldo kas tunai berada di atas ${rupiah(A.saldo_tunai)} sejak ${tglTeks(atasTerlama.dari)} sampai ${tglTeks(atasTerlama.sampai)} (saldo ${rupiah(atasTerlama.saldo)}).`,
      kriteria: DASAR.saldo_tunai(rupiah(A.saldo_tunai), A.saldo_tunai_hari),
      akibat: 'Uang tunai yang besar dan lama di tangan bendahara berisiko hilang dan sering dipertanyakan pemeriksa.',
      rekomendasi: ['Tarik tunai sesuai kebutuhan belanja terdekat saja; setor kembali sisa tunai yang tidak segera dipakai ke rekening BOS. Dilakukan bendahara.'],
    })
  }
  // Penutupan buku bulanan
  const sampai = d.hariIni.getFullYear() > d.tahun ? 12 : d.hariIni.getMonth()
  const bulanAda = new Set(d.belanja.filter((b) => b.status === 'lunas' && String(b.tgl_lunas || '').startsWith(String(d.tahun))).map((b) => Number(String(b.tgl_lunas).slice(5, 7))))
  const belum = []
  for (let m = 1; m <= sampai; m++) {
    const id = `${d.tahun}-${String(m).padStart(2, '0')}`
    if (bulanAda.has(m) && !(d.tutup || []).some((t) => t.id === id && t.status === 'ditutup')) belum.push(m)
  }
  if (belum.length) {
    out.push({
      id: 'kas:tutup', kelompok: 'kas', prioritas: belum.length > 2 ? 'sedang' : 'rendah',
      judul: `${belum.length} bulan belum ditutup bukunya`,
      kondisi: `Bulan yang memiliki transaksi tetapi belum ditutup di SIBOS: ${belum.map((m) => NAMA_BULAN[m - 1]).join(', ')} ${d.tahun}.`,
      kriteria: DASAR.tutup_buku,
      akibat: 'Tanpa penutupan buku bulanan yang ditandatangani, saldo dan laporan bulanan belum dapat dipertanggungjawabkan.',
      rekomendasi: ['Lakukan tutup buku per bulan di Buku Kas → Tutup Buku setelah saldo cocok dengan rekening koran, lalu cetak dan tandatangani berita acara/registernya. Dilakukan bendahara dan kepala sekolah.'],
    })
  }
}

/* ---------------- 9) Kelengkapan bukti & nomor dokumen ganda ---------------- */
const ASPEK_BUKTI = {
  paket_ttd: ['Paket SPJ bertanda tangan belum diunggah', 'sedang'],
  nota_asli: ['Nota/kuitansi asli toko belum diunggah', 'sedang'],
  foto: ['Foto dokumentasi belum ada', 'sedang'],
  siplah: ['PDF dokumen mitra SIPLah belum lengkap', 'sedang'],
  bnu: ['Nomor buku kas (BNU ARKAS) belum diisi', 'rendah'],
  item: ['Belum dikaitkan ke uraian RKAS', 'sedang'],
  penyedia: ['Data penyedia kosong', 'rendah'],
}
function periksaBukti(d, out) {
  const awalBulan = `${d.hariIni.getFullYear()}-${String(d.hariIni.getMonth() + 1).padStart(2, '0')}-01`
  const lama = d.belanja.filter((b) => b.status === 'lunas' && b.tgl_lunas && b.tgl_lunas < awalBulan)
  const per = new Map()
  lama.forEach((b) => kelengkapan(b).forEach((c) => {
    if (c.ok || !ASPEK_BUKTI[c.kunci]) return
    if (!per.has(c.kunci)) per.set(c.kunci, [])
    per.get(c.kunci).push(b)
  }))
  per.forEach((daftar, k) => {
    const [judul, prioritas] = ASPEK_BUKTI[k]
    out.push({
      id: `dokumen:${k}`, kelompok: 'dokumen', prioritas,
      judul: `${judul} (${daftar.length} transaksi)`,
      kondisi: `${daftar.length} transaksi yang lunas sebelum bulan ini: ${daftar.slice(0, 6).map((b) => namaTransaksi(b)).join('; ')}${daftar.length > 6 ? `; dan ${daftar.length - 6} lainnya` : ''}.`,
      kriteria: DASAR.bukti_lengkap,
      akibat: 'Bukti yang tidak lengkap dapat ditolak saat pemeriksaan dan menunda penutupan buku.',
      rekomendasi: ['Lengkapi dari Belanja & Dokumen → Kelengkapan (unggah berkas atau isi data yang kurang) sesuai dokumen yang memang ada. Dilakukan bendahara.'],
      tautan: daftar.map(tautan),
    })
  })
  // Nomor dokumen yang sama dipakai lebih dari satu transaksi
  const nomor = new Map()
  d.belanja.forEach((b) => Object.entries(b.nomor || {}).forEach(([j, n]) => {
    const v = String(n || '').trim()
    if (!v || !JENIS_NOMOR[j]) return
    const k = `${j}|${v.toLowerCase()}`
    if (!nomor.has(k)) nomor.set(k, { j, v, transaksi: [] })
    nomor.get(k).transaksi.push(b)
  }))
  const ganda = [...nomor.values()].filter((x) => new Set(x.transaksi.map((b) => b.id)).size > 1)
  if (ganda.length) {
    out.push({
      id: 'dokumen:ganda', kelompok: 'dokumen', prioritas: 'sedang',
      judul: `${ganda.length} nomor dokumen dipakai lebih dari satu transaksi`,
      kondisi: ganda.slice(0, 8).map((x) => `${JENIS_NOMOR[x.j].singkat} ${x.v} (${x.transaksi.map(namaTransaksi).join(' & ')})`).join('; ') + (ganda.length > 8 ? `; dan ${ganda.length - 8} lainnya.` : '.'),
      kriteria: DASAR.bukti_lengkap,
      akibat: 'Dua bukti dengan nomor yang sama sulit dibedakan dan dapat dicurigai sebagai bukti ganda.',
      rekomendasi: ['Periksa nomor pada dokumen asli. Bila salah ketik di SIBOS, perbaiki nomornya; bila dokumen aslinya memang bernomor sama, siapkan penjelasan. Dilakukan bendahara.'],
      tautan: [...new Set(ganda.flatMap((x) => x.transaksi))].map(tautan),
    })
  }
}

/* ---------------- 10) Kewajaran harga: harga satuan vs SSH & perencanaan RKAS ---------------- */
function periksaHarga(d, A, out) {
  d.belanja.filter((b) => b.status === 'lunas' && b.jenis !== 'honor').forEach((b) => {
    const ssh = (b.item || []).filter((i) => Number(i.harga_ssh) > 0 && Number(i.harga) > Number(i.harga_ssh))
    if (ssh.length) {
      const persenLebih = (i) => ((Number(i.harga) - Number(i.harga_ssh)) / Number(i.harga_ssh)) * 100
      const maks = Math.max(...ssh.map(persenLebih))
      out.push({
        id: `harga:ssh:${b.id}`, kelompok: 'harga', prioritas: maks >= A.harga_ssh_tinggi_persen ? 'tinggi' : 'sedang',
        judul: `Harga satuan di atas SSH (${ssh.length} item, hingga ${persen(maks)})`,
        kondisi: `${namaTransaksi(b)}: ${ssh.slice(0, 5).map((i) => `${i.nama} ${rupiah(i.harga)}/${i.satuan || 'satuan'} (SSH ${rupiah(i.harga_ssh)}, +${persen(persenLebih(i))})`).join('; ')}${ssh.length > 5 ? `; dan ${ssh.length - 5} item lainnya` : ''}. Selisih total ${rupiah(jml(ssh, (i) => (Number(i.harga) - Number(i.harga_ssh)) * (Number(i.volume) || 1)))}.`,
        kriteria: DASAR.harga_ssh,
        akibat: 'Harga di atas standar dapat dinilai kemahalan, dan selisihnya berpotensi diminta dikembalikan ke kas BOS.',
        rekomendasi: ['Siapkan alasan harga lebih tinggi (spesifikasi berbeda, ongkos kirim, ketersediaan) beserta bukti perbandingan harga yang memang ada. Dilakukan bendahara.', 'Untuk belanja berikutnya, negosiasikan harga atau pilih penyedia dengan harga sesuai SSH.'],
        tautan: [tautan(b)],
      })
    }
    const rkas = (b.item || []).filter((i) => Number(i.harga_rkas) > 0 && Number(i.harga) > Number(i.harga_rkas) * (1 + A.harga_rkas_persen / 100))
    if (rkas.length) {
      out.push({
        id: `harga:rkas:${b.id}`, kelompok: 'harga', prioritas: 'rendah',
        judul: `Harga satuan di atas perencanaan RKAS (${rkas.length} item)`,
        kondisi: `${namaTransaksi(b)}: ${rkas.slice(0, 5).map((i) => `${i.nama} ${rupiah(i.harga)} (RKAS ${rupiah(i.harga_rkas)})`).join('; ')}${rkas.length > 5 ? `; dan ${rkas.length - 5} item lainnya` : ''}.`,
        kriteria: DASAR.harga_rkas,
        akibat: 'Harga di atas rencana menggerus pagu uraian lain dan perlu dijelaskan saat pergeseran anggaran.',
        rekomendasi: ['Pastikan volume dikurangi atau ada pergeseran anggaran yang menutup selisihnya; catat alasannya. Dilakukan bendahara.'],
        tautan: [tautan(b)],
      })
    }
  })
}

/* ---------------- 11) Keabsahan bukti: meterai kuitansi > Rp5 juta & tanda tangan/cap penyedia ---------------- */
// id berawalan 'bukti:' (bukan 'dokumen:') agar ikut tampil di Reviu formulir belanja sebelum disimpan
function periksaKeabsahan(d, A, out) {
  const calon = d.belanja.filter((b) => b.status === 'lunas' && b.jenis !== 'honor' && b.cara !== 'siplah')
  const meterai = calon.filter((b) => (Number(b.total) || 0) > A.batas_meterai && b.bermeterai !== true)
  if (meterai.length) {
    const tidak = meterai.filter((b) => b.bermeterai === false)
    out.push({
      id: 'bukti:meterai', kelompok: 'dokumen', prioritas: tidak.length ? 'sedang' : 'rendah',
      judul: `${meterai.length} kuitansi > ${rupiah(A.batas_meterai)} belum dipastikan bermeterai`,
      kondisi: `${meterai.slice(0, 6).map((b) => `${namaTransaksi(b)} (${rupiah(b.total)}${b.bermeterai === false ? ', ditandai tanpa meterai' : ''})`).join('; ')}${meterai.length > 6 ? `; dan ${meterai.length - 6} lainnya` : ''}. Centang "Kuitansi bermeterai" di formulir belanja (langkah 4) bila meterai memang sudah dibubuhkan.`,
      kriteria: DASAR.meterai(rupiah(A.batas_meterai)),
      akibat: 'Kuitansi tanpa meterai tetap sah sebagai bukti, tetapi bea meterainya terutang dan sering menjadi catatan pemeriksa; pemeteraian kemudian dikenai biaya.',
      rekomendasi: ['Periksa kuitansi asli. Bila belum bermeterai, minta penyedia membubuhkan meterai Rp10.000 (atau lakukan pemeteraian kemudian). Dilakukan bendahara.', 'Setelah dipastikan, centang "Kuitansi bermeterai" pada transaksi.'],
      tautan: meterai.map(tautan),
    })
  }
  const ttd = calon.filter((b) => b.ttd_penyedia === false && b.rekanan?.nama_usaha)
  if (ttd.length) {
    out.push({
      id: 'bukti:ttd', kelompok: 'dokumen', prioritas: 'sedang',
      judul: `${ttd.length} nota/kuitansi belum ditandatangani & dicap penyedia`,
      kondisi: ttd.slice(0, 6).map((b) => `${namaTransaksi(b)} (${b.rekanan.nama_usaha})`).join('; ') + (ttd.length > 6 ? `; dan ${ttd.length - 6} lainnya.` : '.'),
      kriteria: DASAR.ttd_penyedia,
      akibat: 'Nota tanpa tanda tangan dan cap penyedia mudah diragukan keasliannya dan dapat ditolak sebagai bukti belanja.',
      rekomendasi: ['Mintakan tanda tangan dan cap penyedia pada nota/kuitansi asli, lalu centang di formulir belanja. Dilakukan bendahara.'],
      tautan: ttd.map(tautan),
    })
  }
}

const URUT_PRIORITAS = { tinggi: 0, sedang: 1, rendah: 2 }

/**
 * d: { tahun, belanja, kewajiban, uraian, pagu, pegawai, baris (BKU), tutup, ambang, hariIni }
 * Hasil: { temuan: [...], risiko: 'tinggi'|'sedang'|'rendah'|'aman', diperiksa: [{ kelompok, judul, jumlah }] }
 */
export function periksaSpj(d) {
  const A = { ...AMBANG_AWAL, ...(d.ambang || {}) }
  const data = { tahun: d.tahun, belanja: d.belanja || [], kewajiban: d.kewajiban || [], uraian: d.uraian || [], pagu: Number(d.pagu) || 0, pegawai: d.pegawai || [], baris: d.baris || [], tutup: d.tutup || [], hariIni: d.hariIni || new Date() }
  const temuan = []
  periksaBatas(data, A, temuan)
  periksaHonor(data, temuan)
  periksaTanggal(data, temuan)
  periksaPajak(data, temuan)
  periksaPecah(data, A, temuan)
  periksaPaguUraian(data, temuan)
  periksaDominasi(data, A, temuan)
  periksaKas(data, A, temuan)
  periksaBukti(data, temuan)
  periksaHarga(data, A, temuan)
  periksaKeabsahan(data, A, temuan)
  temuan.sort((a, b) => URUT_PRIORITAS[a.prioritas] - URUT_PRIORITAS[b.prioritas])
  const lunas = data.belanja.filter((b) => b.status === 'lunas')
  const risiko = temuan.some((t) => t.prioritas === 'tinggi') ? 'tinggi' : temuan.some((t) => t.prioritas === 'sedang') ? 'sedang' : temuan.length ? 'rendah' : 'aman'
  const diperiksa = [
    { kelompok: 'anggaran', judul: `Batas honor ${A.honor_persen}%, pemeliharaan ${A.pemeliharaan_persen}%, perpustakaan ≥ ${A.perpustakaan_persen}%, pagu uraian RKAS`, jumlah: data.uraian.length, satuan: 'uraian RKAS' },
    { kelompok: 'honor', judul: 'Syarat penerima honor bulanan (ASN, TPG, Dapodik, NUPTK, SK)', jumlah: lunas.filter((b) => kodeKegiatanTransaksi(b).some((k) => komponenDari(k) === '12')).length },
    { kelompok: 'tanggal', judul: 'Bayar setelah BAST, urutan tanggal, hari Minggu', jumlah: lunas.filter((b) => b.jenis !== 'honor').length },
    { kelompok: 'pajak', judul: 'Batas setor, NTPN, pajak sesuai aturan, NPWP penyedia', jumlah: lunas.length },
    { kelompok: 'pecah', judul: `Nota ≤ ${rupiah(A.batas_pecah)}, paket ≤ ${rupiah(A.batas_pengadaan)} dari penyedia sama, penyedia ≥ ${A.dominasi_persen}%`, jumlah: lunas.filter((b) => b.cara !== 'siplah' && b.jenis !== 'honor').length },
    { kelompok: 'harga', judul: `Harga satuan di atas SSH dan di atas perencanaan RKAS > ${A.harga_rkas_persen}%`, jumlah: lunas.filter((b) => b.jenis !== 'honor').length },
    { kelompok: 'kas', judul: `Saldo tunai minus/mengendap > ${rupiah(A.saldo_tunai)}, penutupan buku bulanan`, jumlah: (data.baris || []).filter((x) => x.tunai).length, satuan: 'baris kas tunai' },
    { kelompok: 'dokumen', judul: `Paket bertanda tangan, nota asli, foto, PDF SIPLah, BNU, nomor ganda, meterai kuitansi > ${rupiah(A.batas_meterai)}, tanda tangan penyedia`, jumlah: lunas.length },
  ]
  return { temuan, risiko, diperiksa, ambang: A }
}

/* ---------------- Reviu satu transaksi (formulir belanja, sebelum disimpan) ---------------- */
// Pemeriksaan yang tidak relevan sebelum transaksi disimpan/disetor (kelengkapan arsip, kas, setoran pajak)
const LEWATI_FORMULIR = /^(dokumen:|kas:|pajak:telat|pajak:lambat|pajak:ntpn)/

/**
 * b: isi formulir (item, pajak terpilih, penerima, tanggal); konteks: { tahun, belanja (semua), uraian, pagu, pegawai, ambang, hariIni }
 * Hasil: temuan yang menyangkut transaksi ini, atau yang baru muncul karena transaksi ini (mis. batas honor terlampaui).
 */
export function reviuTransaksi(b, konteks) {
  const id = b.id || '__baru'
  const hariIni = konteks.hariIni || new Date()
  const isoHari = `${hariIni.getFullYear()}-${String(hariIni.getMonth() + 1).padStart(2, '0')}-${String(hariIni.getDate()).padStart(2, '0')}`
  const lainnya = (konteks.belanja || []).filter((x) => x.id !== id)
  const ini = {
    ...b, id, status: 'lunas',
    tgl_lunas: b.tgl_lunas || b.tgl_kwitansi || b.tgl_invoice || b.tgl_terima || b.tgl_kegiatan || b.tgl_pesanan || isoHari,
    total: Number(b.total) || jml(b.item || [], (i) => i.jumlah),
  }
  const dasar = periksaSpj({ ...konteks, hariIni, belanja: lainnya })
  const dengan = periksaSpj({ ...konteks, hariIni, belanja: [...lainnya, ini] })
  const sudahAda = new Set(dasar.temuan.map((t) => t.id))
  return dengan.temuan.filter((t) => !LEWATI_FORMULIR.test(t.id) && (t.tautan?.some((x) => x.id === id) || (!sudahAda.has(t.id) && !t.tautan?.length)))
}
