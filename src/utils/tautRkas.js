// Penaut belanja → uraian RKAS berlaku (modul murni, tanpa layanan AI).
// Dasarnya: setelah pergeseran final, rencana per bulan di RKAS sama dengan belanja per bulan. Setiap transaksi yang belum
// tertaut dicarikan uraian yang rencana bulan itu belum terpakai, jumlahnya TEPAT sama, dan namanya paling cocok.
// Satu transaksi boleh terdiri atas beberapa uraian; biaya admin bank dipisahkan ke uraian biaya admin.
// Hasilnya hanya usulan: tidak ada yang tersimpan sebelum Bendahara menyetujuinya.
import { kunciUraian, tanggalRealisasi, kategoriBelanja } from './belanja'
import { kategoriRekening } from './arkas'

const BATAS_KEADAAN = 100_000 // jumlah maksimum langkah nilai pada pencarian gabungan
const pbb = (a, b) => { while (b) [a, b] = [b, a % b]; return a }
const LANGGANAN = /langganan|tagihan|surat kabar|majalah|media berita/i
const kosongKode = (s) => !String(s || '').replace(/[-\s.]/g, '')

/* ---------------- Kecocokan teks ---------------- */
const UMUM = new Set(('biaya bayar pembayaran pembelian pengadaan untuk dan di ke dari yang dalam rangka oleh pada bagi serta kebutuhan keperluan mendukung kegiatan sekolah tahun bulan '
  + 'kota makassar smp negeri jenjang unit buah paket set satu dua tiga empat lima januari februari maret april mei juni juli agustus september oktober november desember '
  + 'pelaksanaan pengerjaan pekerjaan lainnya periode ajaran anggaran isi uk ukuran kelas pcs orang bahan ruang ruangan tingkat provinsi sulawesi selatan tahap').split(' '))
const LEMAH = new Set('jasa sewa alat perlengkapan guru siswa bahan buku besar kecil sedang kantor peserta pendaftaran langganan perbaikan pemeliharaan jam hari tenaga'.split(' '))
// Istilah di nota → istilah di RKAS ARKAS
const PADANAN = [
  [/listrik.*(idpel|langganan)|langganan listrik|tagihan listrik/i, 'tagihan listrik golongan tarif'],
  [/telkom|indihome/i, 'langganan internet 200 mbps dedicated'],
  [/wifi|internet|iconn/i, 'langganan internet dedicated'],
  [/iconn/i, '30 mbps'],
  [/angkut sampah|retribusi sampah/i, 'retribusi sampah'],
  [/surat kabar|majalah|media online|berita/i, 'majalah surat kabar media berita online'],
  [/tukang|upah/i, 'tenaga tukang pekerja kepala tukang jam hari'],
  [/air conditioner|\bac\b/i, 'ac split freon pendingin spare part pergantian'],
  [/laptop|notebook/i, 'personal computer notebook'],
  [/proktor|teknisi|panitia/i, 'honorarium panitia anggota'],
  [/pengawas/i, 'honorarium pengawas ujian'],
  [/\batk\b|alat tulis/i, 'kertas hvs pulpen bolpoin spidol map stabilo amplop penggaris gunting lem lakban agenda baterai tinta printer sticky notes stapler staples isi penghapus whiteboard absen nilai plastik mika photo foto linen odner serutan pensil stopmap folio nota kwitansi clip binder tip kalkulator cutter'],
  [/kebersihan|pembersih/i, 'sapu pel sekop sikat ember gentong serbet kanebo tissu tissue sabun pewangi karbol obat nyamuk kloset keset lap pembersih tempat sampah kemoceng'],
  [/konsumsi|makan|minum|snack/i, 'konsumsi makan minum snack kudapan air gelas dos'],
  [/transportasi peserta|transpor siswa|transpor guru dan siswa|sewa mobil|transportasi/i, 'jasa sewa mobil mini bus'],
  [/transpor/i, 'transportasi dalam daerah'],
  [/(pelatihan|workshop|bimtek|seminar|penguatan|integrasi|kombel|mgmp|kkg)/i, 'registrasi transpor pelatihan mgmp kkg kombel'],
  [/pemateri|narasumber/i, 'honorarium narasumber'],
  [/fasilitator|penyuluh/i, 'honorarium penyuluh pendamping narasumber'],
  [/uang saku|uang harian/i, 'uang harian saku perjalanan dinas'],
  [/parkir|atap|kanopi/i, 'spandek kanal baut dinabol besi hollow atap'],
  [/paving|jalan/i, 'semen pasir paving'],
  [/tenis meja/i, 'bola pingpong bat tenis meja net'],
  [/umbul|bambu/i, 'bambu umbul'],
  [/komputer/i, 'pc aio desktop core'],
  [/laptop/i, 'laptop notebook omnibook core'],
  [/roll banner/i, 'roll banner'],
  [/spanduk|baliho/i, 'spanduk meteran'],
  [/id card|lanyard/i, 'id card lanyard'],
  [/materai|meterai/i, 'materai'],
  [/(buku|pjok|ipa|ips|inggris|jasmani)/i, 'smp mts deep learning'],
  [/pjok|jasmani/i, 'pend jasmani orkes'],
  [/\bipa\b|pengetahuan alam/i, 'ipa ilmu pengetahuan alam'],
  [/partisi|sekat/i, 'partisi'],
  [/plafon/i, 'triplek gypsum skrup kompon plafon hollow'],
  [/\bcat\b|pengecatan/i, 'cat kuas roll'],
  [/gaji|ptt/i, 'satpam pramubersih pustakawan tenaga keamanan kebersihan'],
  [/pipa|kabel|instalasi/i, 'pipa listrik kabel'],
  [/matras/i, 'matras kerucut'],
  [/(perbaikan|service|servis).*(laptop|komputer)|(laptop|komputer).*(perbaikan|service|servis)/i, 'sparepart hardisk ram layar lcd keyboard jasa pasang part'],
  [/pertukangan|hand tools/i, 'kunci tang obeng meteran gembok palu gergaji bor linggis'],
  [/lantai|cor\b|timbunan/i, 'semen pasir tanah timbunan paving keramik'],
  [/gorden|tirai/i, 'gorden tirai rel gorden'],
  [/kesehatan|obat|\buks\b/i, 'obat kasa plester tensimeter kelengkapan uks'],
]
// Isi nota → kegiatan ARKAS yang semestinya (hanya untuk menilai kecocokan kegiatan)
const PADANAN_KEGIATAN = [
  [/kepala sekolah|\bmkks\b|\bk3s\b/i, 'kompetensi kepala'],
  [/operator|\btu\b|tata usaha|bendahara|pengurus barang|admin|kepegawaian|gaji|\bbmd\b|\bspt\b|pppk|aplikasi|\bbos\b|\bbosp\b|pustakawan|\buks\b|sptjm|arsip/i, 'tenaga pelaksana tu laboratorium perpustakaan uks'],
  [/guru|wali kelas|kurikulum|pembelajaran|workshop|literasi|numerasi|karakter|home visit|deep learning|perundungan|narkoba/i, 'kompetensi guru'],
  [/pramuka|scout|garuda/i, 'ekstrakurikuler kepramukaan'],
  [/lomba|o2sn|\bgsi\b|gala siswa|fls|\bosn\b|futsal|festival|talenta|olimpiade/i, 'lomba'],
  [/\bhut\b|hardiknas|maulid|perayaan|paskibra|semarak|penamatan/i, 'perayaan hari besar nasional agama'],
  [/spmb|ppdb|\bpmb\b|murid baru/i, 'pendaftaran murid baru pmb'],
  [/mpls|pengenalan lingkungan/i, 'orientasi siswa pengenalan lingkungan'],
  [/kombel|komunitas belajar|diseminasi/i, 'komunitas belajar satuan pendidikan'],
  [/rapat|tamu|monitoring|supervisi|sulinjar|survei|lepas sambut|penilaian kinerja|pembagian tugas/i, 'konsumsi rapat kedinasan tamu'],
  [/\btka\b|asesmen|ujian|proktor|teknisi/i, 'asesmen ujian'],
]
export function kataKunci(teks, denganPadanan = false) {
  let t = String(teks || '')
  if (denganPadanan) (denganPadanan === 'kegiatan' ? PADANAN_KEGIATAN : PADANAN).forEach(([re, tambah]) => { if (re.test(t)) t += ` ${tambah}` })
  return new Set(t.toLowerCase().replace(/[^a-z0-9]+/g, ' ').split(' ').filter((k) => (k.length > 1 || /\d/.test(k)) && !UMUM.has(k)))
}
const samaKata = (a, b) => a === b || (a.length > 4 && b.length > 4 && (a.startsWith(b.slice(0, 6)) || b.startsWith(a.slice(0, 6))))
/** Bagian nama uraian yang disebut di teks transaksi (0–1), kata umum berbobot kecil */
function cakupan(kataT, kataU, rinci = null) {
  let ada = 0, semua = 0
  const hitung = (kata, kali) => kata.forEach((k) => { const w = (/^\d/.test(k) ? 0.2 : LEMAH.has(k) ? 0.35 : 1) * kali; semua += w; if (kataT.has(k)) ada += w; else if ([...kataT].some((x) => samaKata(x, k))) ada += w * 0.9 })
  hitung(kataU, 1)
  if (rinci) hitung(rinci, 0.12) // keterangan sesudah tanda hubung ("Meja Kerja-Dimensi 120×60…") hampir tidak menentukan
  return semua ? ada / semua : 0
}

/* ---------------- Persediaan pagu per bulan ---------------- */
function namaUraian(teks) {
  const [pokok, ...sisa] = String(teks || '').split(/\s*[-–]\s*(?=[A-Z0-9])/)
  const kata = kataKunci(pokok)
  const utama = [...kata].find((k) => !LEMAH.has(k) && !/^\d/.test(k)) || ''
  return kata.size && sisa.length ? { kata, utama, rinci: kataKunci(sisa.join(' ')) } : { kata: kataKunci(teks), utama, rinci: null }
}
function siapkanUraian(uraian) {
  return (uraian || []).filter((u) => Number(u.jumlah) > 0).map((u, i) => ({
    i, u, harga: Math.round(Number(u.harga) || 0) || Number(u.jumlah), kunci: kunciUraian(u), ...namaUraian(u.uraian),
    bulan: Array.isArray(u.bulan) && u.bulan.length === 12 ? u.bulan.map((x) => Number(x) || 0) : null, sisa: Number(u.jumlah) || 0,
    admin: /admin.*(transfer|bank)|administrasi bank/i.test(u.uraian),
    honorBulanan: String(u.kode_rekening || '').endsWith('.0013') && String(u.kode_kegiatan || '').startsWith('07.12'),
  }))
}
const urutBulan = (m, lebar) => [m, ...Array.from({ length: lebar * 2 }, (_, i) => m + (i % 2 ? -1 : 1) * (Math.floor(i / 2) + 1))].filter((k) => k >= 0 && k < 12)
const sisaJendela = (p, m, lebar) => (p.bulan ? urutBulan(m, lebar).reduce((s, k) => s + Math.max(0, p.bulan[k]), 0) : p.sisa)
function ambilJendela(p, m, n, lebar) {
  for (const k of urutBulan(m, lebar)) { const x = Math.min(n, Math.max(0, sisaBulan(p, k))); if (x > 0) { ambil(p, k, x); n -= x } if (n <= 0) return }
}
const sisaBulan = (p, m) => (p.bulan ? p.bulan[m] : p.sisa)
function ambil(p, m, n) { p.sisa -= n; if (p.bulan) p.bulan[m] -= n }
/**
 * Pagu untuk item yang sudah tertaut: bulan notanya, bulan sebelahnya, atau bulan lain yang rencananya tepat sama.
 * false = tautannya melebihi rencana RKAS (biasanya terkait ke uraian yang keliru sebelum pergeseran final).
 */
function ambilTertaut(daftar, m, n, harga) {
  const urut = [...daftar].sort((a, b) => (b.harga === harga) - (a.harga === harga))
  if (!urut[0].bulan) { urut[0].sisa -= n; return true }
  for (const k of urutBulan(m, 1)) { const p = urut.find((x) => sisaBulan(x, k) >= n); if (p) { ambil(p, k, n); return true } }
  for (const k of urutBulan(m, 11)) { const p = urut.find((x) => sisaBulan(x, k) === n); if (p) { ambil(p, k, n); return true } }
  // satu item boleh memakai dua varian harga uraian yang sama di bulan itu
  if (urut.length > 1 && urut.reduce((s, x) => s + Math.max(0, sisaBulan(x, m)), 0) >= n) { urut.forEach((x) => { const y = Math.min(n, Math.max(0, sisaBulan(x, m))); if (y) { ambil(x, m, y); n -= y } }); return true }
  return false
}

/** Item transaksi yang belum bertaut ke RKAS berlaku → [{ sebab, item:[…], nilai }] */
export function belumTertaut(b, kunciRkas) {
  const kosong = [], lepas = []
  ;(b.item || []).forEach((i) => { if (!(Number(i.jumlah) > 0)) return; if (kosongKode(i.kode_rekening) || kosongKode(i.kode_kegiatan)) kosong.push(i); else if (!kunciRkas.has(kunciUraian(i))) lepas.push(i) })
  return { kosong, lepas }
}

/* ---------------- Nilai kecocokan satu tugas terhadap satu uraian ---------------- */
function nilaiCocok(t, p, namaKegiatan) {
  const { u } = p
  if (p.admin) return -1
  const honorBulanan = t.honorBulanan
  if (honorBulanan !== p.honorBulanan) return honorBulanan || p.honorBulanan ? -1 : 0
  let s = cakupan(t.kata, p.kata, p.rinci)
  if (s < 0.8 && p.utama && !p.umum && t.kata.has(p.utama)) s += 0.2 // kata pokoknya disebut di nota
  if (honorBulanan) s = 0.75 + s * 0.25
  const makanan = /konsumsi|air (gelas|dos)|snack|makan|kue|galon/i.test(u.uraian)
  if (/konsumsi/i.test(t.teks) && !/transpor|pendaftaran|perlengkapan/i.test(t.teks) && !makanan) return -1
  if (makanan && /transpor/i.test(t.teks) && !/konsumsi/i.test(t.teks)) return -1
  const keg = cakupan(t.kataKeg, namaKegiatan(u.kode_kegiatan))
  s += keg * 0.4
  // nama uraian yang dipakai di banyak kegiatan (Transportasi, Konsumsi): kegiatannya yang menentukan
  if (p.umum && (!t.petunjuk || t.salah)) s -= keg ? 0 : 0.3
  const transpor = /transpor/i.test(u.uraian) && !/sewa/i.test(u.uraian)
  if (t.transpor) s += transpor ? 0.35 : -0.35
  else if (transpor && !/transpor/i.test(t.teks)) s -= 0.4
  if (/konsumsi/i.test(u.uraian) && !/konsumsi|makan|snack|minum/i.test(t.teks)) s -= 0.6
  if (/narasumber/i.test(u.uraian) && !/narasumber|pemateri|honor/i.test(t.teks)) s -= 0.5
  if (/pendaftaran/i.test(t.teks) && !/transpor/i.test(t.teks) && /sewa mobil/i.test(u.uraian)) s -= 0.4
  if (t.petunjuk) { // item yang dulu bertaut, atau baris BKU ARKAS
    if (t.petunjuk.kode_rekening === u.kode_rekening) s += t.salah ? 0.1 : 0.25
    if (t.petunjuk.kode_kegiatan === u.kode_kegiatan) s += t.salah ? 0.1 : 0.25
    if (t.salah && t.kataItem && cakupan(t.kataItem, p.kata, p.rinci) >= 0.6) s += 0.35
  }
  return s
}

/** Gabungan uraian berjumlah tepat `nilai` dengan kecocokan tertinggi (ransel terbatas). calon: [{ p, s, maks }] */
function gabunganTepat(semua, nilai) {
  for (const g0 of [500, 100, 20]) { // hampir semua harga kelipatan 500; langkah kecil hanya bila perlu
    if (nilai % g0) continue
    const calon = semua.filter((c) => c.maks % g0 === 0 && c.p.harga % g0 === 0)
    if (!calon.length) continue
    const h = ransel(calon, nilai)
    if (h) return h
  }
  return null
}
function ransel(calon, nilai) {
  let g = nilai
  calon.forEach((c) => { g = pbb(g, c.p.harga); g = pbb(g, c.maks) })
  if (!g || nilai / g > BATAS_KEADAAN) return null
  const N = Math.round(nilai / g)
  const skor = new Float64Array(N + 1).fill(-Infinity), simpul = new Int32Array(N + 1).fill(-1)
  skor[0] = 0
  const sebelum = [], opsi = []
  calon.forEach((c, k) => {
    // pilihan: seluruh rencana bulan itu, atau sebagian (kelipatan harga satuan) lewat pembagian biner
    const penuh = c.maks <= nilai ? [c.maks] : []
    const satuan = Math.floor(c.maks / c.p.harga)
    const bagian = []
    if (!c.utuh && satuan > 1 && c.maks % c.p.harga === 0) { let sisa = satuan, x = 1; while (sisa > 0) { const a = Math.min(x, sisa); bagian.push(a * c.p.harga); sisa -= a; x *= 2 } }
    const pakai = (jml, nil, tanda) => {
      const w = Math.round(jml / g)
      for (let s = N; s >= w; s--) {
        if (skor[s - w] === -Infinity) continue
        const v = skor[s - w] + nil
        if (v > skor[s] + 1e-9) { sebelum.push(simpul[s - w]); opsi.push([k, jml, tanda]); skor[s] = v; simpul[s] = sebelum.length - 1 }
      }
    }
    if (bagian.length) {
      const awal = skor.slice(), awalSimpul = simpul.slice()
      bagian.forEach((jml, n) => pakai(jml, (c.s * jml) / nilai - (n ? 0.01 : 0.05), 'b'))
      if (penuh.length) { // bandingkan dengan memakai seluruhnya (diutamakan)
        const w = Math.round(c.maks / g)
        for (let s = N; s >= w; s--) if (awal[s - w] > -Infinity) { const v = awal[s - w] + (c.s * c.maks) / nilai + 0.01; if (v > skor[s] + 1e-9) { sebelum.push(awalSimpul[s - w]); opsi.push([k, c.maks, 'p']); skor[s] = v; simpul[s] = sebelum.length - 1 } }
      }
    } else penuh.forEach((jml) => pakai(jml, (c.s * jml) / nilai - 0.012, 'p'))
  })
  if (skor[N] === -Infinity) return null
  const per = new Map()
  for (let n = simpul[N]; n >= 0; n = sebelum[n]) { const [k, jml] = opsi[n]; const c = calon[k]; const y = per.get(c.p) || { p: c.p, jumlah: 0, s: c.s, lain: 0 }; y.jumlah += jml; if (c.lain) y.lain += jml; per.set(c.p, y) }
  return { skor: skor[N], isi: [...per.values()] }
}

/* ---------------- Usulan ---------------- */
/**
 * belanja: transaksi satu tahun · uraian: RKAS berlaku · bku: baris BKU ARKAS (opsional) · namaKegiatan(kode) → teks
 * Hasil: { usulan: [{ id, b, bulan, sebab:'kosong'|'lepas'|'admin', nilai, bagian:[{ item:[id], nilai, baris:[{ u, jumlah, volume }] }], admin:{ u, nilai }|null,
 *          yakin:'tinggi'|'sedang'|'rendah'|'', catatan:[] }], jumlah, sisa: Map(kunci → [sisa per bulan]) }
 */
export function usulkanTautan({ belanja = [], uraian = [], bku = [], namaKegiatan = () => '' }) {
  const P = siapkanUraian(uraian)
  const perKunci = new Map()
  P.forEach((p) => perKunci.set(p.kunci, [...(perKunci.get(p.kunci) || []), p]))
  const kegiatanPerNama = new Map()
  P.forEach((p) => { const k = String(p.u.uraian).toLowerCase(); if (!kegiatanPerNama.has(k)) kegiatanPerNama.set(k, new Set()); kegiatanPerNama.get(k).add(p.u.kode_kegiatan) })
  P.forEach((p) => { p.awal = p.bulan ? [...p.bulan] : null; p.nama = String(p.u.uraian).toLowerCase(); p.umum = kegiatanPerNama.get(String(p.u.uraian).toLowerCase()).size > 2 })
  const kataKeg = new Map()
  const kegiatan = (k) => { if (!kataKeg.has(k)) kataKeg.set(k, kataKunci(namaKegiatan(k))); return kataKeg.get(k) }
  // belum bertanggal (mis. masih dipesan): bulan yang disebut di nama pekerjaan
  const bulanB = (b) => { const m = Number(String(tanggalRealisasi(b)).slice(5, 7)); if (m >= 1 && m <= 12) return m - 1; const i = NAMA_BULAN.findIndex((n) => new RegExp(`\\b${n}\\b`, 'i').test(b.nama_pekerjaan || '')); return i >= 0 ? i : null }

  // 1. Pagu yang sudah dipakai item yang tautannya sah; yang melebihi rencana diperiksa ulang ("simpang")
  const simpang = new Map() // id transaksi → Set(id item)
  const tertaut = []
  belanja.forEach((b) => {
    const m = bulanB(b)
    if (m == null) return
    const kk = kataKunci(b.nama_pekerjaan, 'kegiatan')
    ;(b.item || []).forEach((i) => {
      const daftar = perKunci.get(kunciUraian(i))
      if (daftar && Number(i.jumlah) > 0) tertaut.push({ b, i, m, daftar, urut: daftar[0].umum ? cakupan(kk, kegiatan(i.kode_kegiatan)) : 9 })
    })
    if (b.biaya_admin?.ada && b.biaya_admin.uraian) { const p = perKunci.get(kunciUraian(b.biaya_admin.uraian))?.[0]; if (p) ambil(p, m, Number(b.biaya_admin.nilai) || 0) }
  })
  tertaut.sort((x, y) => y.urut - x.urut || x.m - y.m).forEach(({ b, i, m, daftar }) => {
    if (ambilTertaut(daftar, m, Number(i.jumlah), Number(i.harga_rkas || i.harga))) return
    if (b.taut_rkas) { ambil(daftar[0], m, Number(i.jumlah)); return } // sudah disetujui di sini: tidak dipertanyakan lagi
    simpang.set(b.id, (simpang.get(b.id) || new Set()).add(i.id))
  })

  // 2. Tugas: kumpulan item yang perlu tautan
  const tugas = [], kelompok = [], usulan = []
  belanja.forEach((b) => {
    const m = bulanB(b)
    if (m == null) return
    const { kosong, lepas: putus } = belumTertaut(b, perKunci)
    const keliru = (b.item || []).filter((i) => simpang.get(b.id)?.has(i.id))
    const lepas = [...putus, ...keliru]
    const adminLepas = b.biaya_admin?.ada && Number(b.biaya_admin.nilai) > 0 && !b.biaya_admin.uraian
    if (!kosong.length && !lepas.length && !adminLepas) return
    const x = { id: b.id, b, bulan: m, sebab: kosong.length ? 'kosong' : putus.length ? 'lepas' : keliru.length ? 'simpang' : 'admin', nilai: [...kosong, ...lepas].reduce((s, i) => s + Number(i.jumlah), 0), bagian: [], admin: null, yakin: '', catatan: [] }
    usulan.push(x)
    const teksB = `${b.nama_pekerjaan || ''} ${b.uraian_pembayaran && b.uraian_pembayaran !== b.nama_pekerjaan ? b.uraian_pembayaran : ''}`
    const dasar = { x, m, transpor: b.jenis === 'honor' && b.jenis_honor === 'transpor', honorBulanan: b.jenis === 'honor' && !/transpor/i.test(teksB) && /gaji|honorarium bulanan|\bptt\b/i.test(teksB) }
    if (kosong.length) {
      const teks = `${teksB} ${kosong.map((i) => i.nama).filter((n) => n !== b.nama_pekerjaan).join(' ')}`
      tugas.push({ ...dasar, item: kosong, nilai: kosong.reduce((s, i) => s + Number(i.jumlah), 0), teks, kata: kataKunci(teks, true), kataKeg: kataKunci(teks, 'kegiatan'), petunjuk: null, bisaAdmin: !b.biaya_admin?.ada })
    }
    // rincian barang di satu nota sering menjadi satu uraian di RKAS final ("Instalasi Listrik di Kelas")
    if (lepas.length > 1 || (lepas.length && (lepas[0].luar_rkas || keliru.length))) {
      const teks = `${teksB} ${lepas.map((i) => i.uraian_rkas).join(' ')}`
      const rek = [...new Set(lepas.map((i) => i.kode_rekening))]
      kelompok.push({ ...dasar, item: lepas, nilai: x.nilai - kosong.reduce((s, i) => s + Number(i.jumlah), 0), teks, kata: kataKunci(teksB, true), kataKeg: kataKunci(teks, 'kegiatan'), honorBulanan: lepas.every((i) => String(i.kode_rekening).endsWith('.0013')), petunjuk: { kode_kegiatan: lepas[0].kode_kegiatan, kode_rekening: rek.length === 1 ? rek[0] : '' }, bisaAdmin: false })
    }
    lepas.forEach((i) => {
      const salah = simpang.get(b.id)?.has(i.id)
      const teks = salah ? `${i.nama || ''} ${teksB}` : `${i.uraian_rkas || ''} ${i.nama || ''}`
      tugas.push({ ...dasar, salah, item: [i], nilai: Number(i.jumlah), teks, kata: kataKunci(teks, true), kataItem: kataKunci(i.nama), kataKeg: kataKunci(`${salah ? '' : i.uraian_rkas || ''} ${i.nama} ${teksB}`, 'kegiatan'), petunjuk: i, honorBulanan: String(i.kode_rekening).endsWith('.0013') && String(i.kode_kegiatan).startsWith('07.12'), transpor: /transpor/i.test(teks) && !/sewa/i.test(teks), bisaAdmin: false })
    })
  })

  // Biaya admin yang sudah dipisahkan pengguna → uraian admin yang harganya sama
  const adminUntuk = (nilai, m) => P.filter((p) => p.admin && p.harga === nilai && sisaBulan(p, m) >= nilai)[0] || P.filter((p) => p.admin && p.harga === nilai && p.sisa >= nilai)[0] || null
  usulan.forEach((x) => {
    const a = x.b.biaya_admin
    if (!a?.ada || a.uraian || !(Number(a.nilai) > 0)) return
    const p = adminUntuk(Number(a.nilai), x.bulan)
    if (p) { ambil(p, x.bulan, Number(a.nilai)); x.admin = { u: p.u, nilai: Number(a.nilai), pisah: false } }
  })

  // 3. Petunjuk dari BKU ARKAS: nota bertanggal dekat yang jumlahnya sama → rekening & kegiatan tiap baris
  const nota = new Map()
  bku.filter((r) => ['belanja', 'admin'].includes(r.jenis) && r.bukti).forEach((r) => { const k = `${r.bukti}|${r.tanggal}`; if (!nota.has(k)) nota.set(k, { tanggal: r.tanggal, belanja: 0, admin: 0, baris: [] }); const n = nota.get(k); if (r.jenis === 'admin') n.admin += r.keluar; else { n.belanja += r.keluar; n.baris.push(r) } })
  const notaPakai = new Set()
  const hari = (a, b) => Math.abs(new Date(a) - new Date(b)) / 864e5
  tugas.filter((t) => t.x.sebab === 'kosong' && !t.petunjuk).forEach((t) => {
    const tgl = tanggalRealisasi(t.x.b)
    const cocok = [...nota].filter(([k, n]) => !notaPakai.has(k) && (n.belanja === t.nilai || n.belanja + n.admin === t.nilai || P.some((p) => p.admin && n.belanja + p.harga === t.nilai)) && hari(n.tanggal, tgl) <= 45)
      .map(([k, n]) => ({ k, n, s: Math.max(...n.baris.map((r) => cakupan(t.kata, kataKunci(r.uraian)))) - hari(n.tanggal, tgl) / 100 })).sort((a, b) => b.s - a.s)[0]
    if (cocok && cocok.s > 0.15) { notaPakai.add(cocok.k); t.nota = cocok.n; t.x.nota = cocok.k.split('|')[0] }
  })

  // Nama uraian yang sama di kegiatan lain dengan rencana yang cukup: mesin tak bisa memastikan kegiatannya, Bendahara yang menentukan
  const kegiatanLain = (p, m, n) => (p.umum ? P.filter((q) => q !== p && q.nama === p.nama && q.u.kode_kegiatan !== p.u.kode_kegiatan && (q.awal ? q.awal[m] >= n : q.sisa >= n)) : [])
  const PASTIKAN = 'Uraian ini ada di beberapa kegiatan — pastikan kegiatannya.'

  // 4. Penyelesaian
  const nilaiMemo = new Map()
  const cocokT = (t, p) => { const k = `${t.no}|${p.i}`; if (!nilaiMemo.has(k)) {
    let s = nilaiCocok(t, p, kegiatan)
    if (s > -1 && t.nota) { const kena = t.nota.baris.filter((r) => r.rekening === p.u.kode_rekening && (r.kegiatan === p.u.kode_kegiatan || cakupan(kataKunci(r.uraian), p.kata) > 0.5)); if (kena.length) s += 0.25 }
    nilaiMemo.set(k, s) } return nilaiMemo.get(k) }
  ;[...tugas, ...kelompok].forEach((t, i) => { t.no = i })
  // biaya admin tetap dipisahkan walaupun rencana admin bulan itu sudah habis (nilainya kecil)
  const denganAdmin = (t, m) => (t.bisaAdmin ? [null, ...P.filter((p) => p.admin && p.harga < 10000).sort((a, b) => (sisaBulan(b, m) >= b.harga) - (sisaBulan(a, m) >= a.harga))] : [null])

  // item yang sudah dirinci pengguna tidak dipecah; satu item borongan boleh
  const bolehPecah = (t) => !t.petunjuk || t.honorBulanan || (!t.salah && (t.x.b.item || []).length === 1)
  /** Satu uraian yang jumlahnya tepat */
  function tunggal(t, m, sebagian = false) {
    const out = []
    denganAdmin(t, m).forEach((a) => {
      const n = t.nilai - (a ? a.harga : 0)
      if (n <= 0) return
      P.forEach((p) => {
        const sisa = sisaBulan(p, m)
        if (p.admin || sisa < n) return
        const s = cocokT(t, p)
        if (s <= 0 || (t.petunjuk && cakupan(t.kata, p.kata, p.rinci) < 0.3)) return
        const penuh = sisa === n, kelipatan = n % p.harga === 0
        if (!penuh && !kelipatan && !(sebagian && Number(p.u.volume) === 1 && s >= 0.5)) return
        out.push({ isi: [{ p, jumlah: n, s }], admin: a, skor: s + (penuh ? 0.18 : 0) - (a ? 0.04 : 0) - (kelipatan || penuh ? 0 : 0.2) })
      })
    })
    return out.sort((x, y) => y.skor - x.skor)
  }
  /** opsi.jendela: sisa beberapa bulan di sekitarnya ikut dihitung · opsi.utuh: hanya uraian yang rencana bulannya terpakai seluruhnya */
  function gabungan(t, m, { jendela = 0, utuh = false } = {}) {
    if (!bolehPecah(t)) return null
    let terbaik = null
    const semua = P.map((p) => ({ p, s: cocokT(t, p), maks: sisaBulan(p, m), utuh }))
      .flatMap((c) => (jendela ? [c, { ...c, s: c.s > -0.9 ? c.s - 0.15 : c.s, maks: sisaJendela(c.p, m, jendela) - Math.max(0, c.maks), lain: true }] : [c])).filter((c) => !c.p.admin && c.maks > 0 && c.s > -0.9)
    // uraian lain di kegiatan yang sama ikut dipertimbangkan (mis. butir ATK yang namanya tak disebut di nota)
    const kuat = new Map(), komponen = new Set()
    semua.forEach((c) => { if (c.s > 0.5) { kuat.set(c.p.u.kode_kegiatan, (kuat.get(c.p.u.kode_kegiatan) || 0) + 1); komponen.add(String(c.p.u.kode_kegiatan).slice(0, 5)) } })
    const calon = semua.map((c) => ({ ...c, s: c.s + (kuat.has(c.p.u.kode_kegiatan) ? Math.min(0.3, 0.1 * kuat.get(c.p.u.kode_kegiatan)) : 0) })).sort((a, b) => b.s - a.s)
    const lapis = [calon.filter((c) => c.s > 0.12), calon.filter((c) => c.s > 0.12 || (c.s > -0.2 && !c.p.umum && komponen.has(String(c.p.u.kode_kegiatan).slice(0, 5))))]
    if (utuh && !jendela && t.nilai >= 1_000_000) lapis.push(calon.filter((c) => c.s > -0.35 && !c.p.umum && !c.p.honorBulanan && !LANGGANAN.test(c.p.u.uraian)))
    for (const d of lapis) {
      denganAdmin(t, m).forEach((a) => {
        const n = t.nilai - (a ? a.harga : 0)
        const daftar = d.slice(0, 90).filter((c) => c.p.harga <= n || c.maks <= n)
        const r = daftar.length ? gabunganTepat(daftar, n) : null
        if (!r) return
        // yang bercampur-campur kegiatan atau banyak bagian tak berhubungan bukan usulan yang layak
        const banyakKeg = new Set(r.isi.map((y) => y.p.u.kode_kegiatan)).size
        const asing = r.isi.reduce((j, y) => j + (cocokT(t, y.p) < 0.25 ? y.jumlah : 0), 0) / n
        if (!utuh && (banyakKeg > 2 || asing > 0.15)) return
        if (utuh && banyakKeg > 4) return
        // rencana bulan lain hanya pelengkap, bukan sebagian besar isinya
        if (jendela && r.isi.reduce((j, y) => j + y.lain, 0) > n * 0.35 && !r.isi.every((y) => cocokT(t, y.p) > 0.6)) return
        const skor = r.skor - (a ? 0.04 : 0) - 0.05 * (banyakKeg - 1)
        if (!terbaik || skor > terbaik.skor) terbaik = { isi: r.isi, admin: a, skor, jendela }
      })
      if (terbaik && terbaik.skor > 0.1) break
    }
    return terbaik && terbaik.skor > 0.1 ? terbaik : null
  }
  const pasang = (t, h, m, yakin, catatan, lain = []) => {
    h.isi.forEach((y) => (h.jendela ? ambilJendela(y.p, m, y.jumlah, h.jendela) : ambil(y.p, m, y.jumlah)))
    if (h.admin) { ambil(h.admin, m, h.admin.harga); t.x.admin = { u: h.admin.u, nilai: h.admin.harga, pisah: true } }
    t.selesai = true
    t.x.bagian.push({ item: t.item.map((i) => i.id), nilai: t.nilai - (h.admin ? h.admin.harga : 0), yakin, lain, baris: h.isi.map(({ p, jumlah }) => barisUsulan(p.u, jumlah)) })
    if (catatan && !t.x.catatan.includes(catatan)) t.x.catatan.push(catatan)
  }

  /** Seluruh sisa rencana satu kegiatan (atau kegiatan + rekening) di bulan itu tepat sama dengan nilai transaksi */
  function kelompokPenuh(t, m, longgar = false) {
    if (!bolehPecah(t)) return null
    const grup = new Map()
    P.forEach((p) => { if (p.admin || p.honorBulanan !== t.honorBulanan || !(sisaBulan(p, m) > 0)) return; for (const k of [p.u.kode_kegiatan, `${p.u.kode_kegiatan}|${p.u.kode_rekening}`]) grup.set(k, [...(grup.get(k) || []), p]) })
    let terbaik = null
    for (const isi of grup.values()) {
      if (isi.length < 2) continue
      const jumlah = isi.reduce((s, p) => s + sisaBulan(p, m), 0)
      const a = denganAdmin(t, m).find((x) => jumlah + (x ? x.harga : 0) === t.nilai)
      if (a === undefined) continue
      const skor = isi.reduce((s, p) => s + Math.max(0, cocokT(t, p)) * sisaBulan(p, m), 0) / jumlah
      const keg = cakupan(t.kataKeg, kegiatan(isi[0].u.kode_kegiatan))
      if ((skor >= (longgar ? 0.12 : 0.45) || keg >= (longgar ? 0.1 : 0.2)) && (!terbaik || skor > terbaik.skor)) terbaik = { isi: isi.map((p) => ({ p, jumlah: sisaBulan(p, m), s: skor })), admin: a, skor }
    }
    return terbaik
  }

  const catatanBulan = (m) => `Rencananya di RKAS bulan ${NAMA_BULAN[m]}.`
  function yakinGabungan(t, h, m) {
    const penuh = h.isi.reduce((s, y) => s + (sisaBulan(y.p, m) === y.jumlah ? y.jumlah : 0), 0) / t.nilai
    const lemah = h.isi.some((y) => cocokT(t, y.p) < 0.3)
    if (h.skor >= 0.6 && penuh > 0.95 && !lemah) return 'tinggi'
    const isi = new Set(h.isi.map((y) => y.p))
    const tutup = penuh === 1 && !P.some((p) => !isi.has(p) && !p.admin && !p.honorBulanan && !LANGGANAN.test(p.u.uraian) && sisaBulan(p, m) > 0) // tepat seluruh sisa rencana bulan itu
    return h.skor >= 0.35 || tutup ? 'sedang' : 'rendah'
  }
  /** Beberapa urutan dicoba di atas salinan pagu; dipakai urutan yang menyelesaikan paling banyak transaksi */
  function selesaikanGabungan(sisa, m) {
    if (!sisa.length) return
    const cari = (t) => gabungan(t, m, { utuh: true }) || gabungan(t, m)
    const awal = sisa.map((t) => ({ t, h: cari(t) }))
    const bisa = awal.filter((x) => x.h)
    if (!bisa.length) return
    const urutan = bisa.length <= 4 ? permutasi(bisa.map((x) => x.t)) : [[...bisa].sort((a, b) => b.h.skor - a.h.skor), [...bisa].sort((a, b) => a.t.nilai - b.t.nilai), [...bisa].sort((a, b) => b.t.nilai - a.t.nilai), [...bisa].sort((a, b) => a.h.isi.length - b.h.isi.length)].map((d) => d.map((x) => x.t))
    let terbaik = null
    urutan.forEach((daftar) => {
      const pulih = P.map((p) => [p.sisa, p.bulan && p.bulan[m]])
      const jadi = []
      daftar.forEach((t) => { const h = cari(t); if (!h) return; const y = yakinGabungan(t, h, m); h.isi.forEach((x) => ambil(x.p, m, x.jumlah)); if (h.admin) ambil(h.admin, m, h.admin.harga); jadi.push({ t, h, y }) })
      P.forEach((p, i) => { p.sisa = pulih[i][0]; if (p.bulan) p.bulan[m] = pulih[i][1] })
      const nilai = jadi.reduce((s, x) => s + 1 + x.h.skor, 0)
      if (!terbaik || nilai > terbaik.nilai) terbaik = { nilai, jadi }
    })
    terbaik.jadi.forEach(({ t, h, y }) => pasang(t, h, m, y, ''))
  }

  const tertulis = (d) => d.filter(Boolean).join(' ')
  function tutupKelompok(t, c, yakin, catatan) {
    pasang(t, { isi: [{ p: c.p, jumlah: t.nilai, s: c.s }], admin: null }, c.m, yakin, tertulis([c.m !== t.m ? catatanBulan(c.m) : '', catatan]))
    tugas.filter((y) => y.x === t.x && t.item.includes(y.item[0])).forEach((y) => { y.selesai = true })
  }
  // a0. rincian satu nota ↔ satu uraian RKAS yang nilainya tepat sama
  for (const lebar of [0, 1, 2, 11]) kelompok.filter((t) => !t.selesai).forEach((t) => {
    if (t.honorBulanan || (t.item.length === 1 && t.item[0] && !t.item[0].luar_rkas)) return
    const c = P.flatMap((p) => Array.from({ length: 12 }, (_, m) => m).filter((m) => Math.abs(m - t.m) <= (p.umum ? Math.min(1, lebar) : lebar) && !p.admin && sisaBulan(p, m) === t.nilai).map((m) => ({ p, m, s: cocokT(t, p) - Math.abs(m - t.m) * 0.02 }))).filter((x) => x.s >= (lebar > 2 ? 0.7 : 0.45)).sort((a, b) => b.s - a.s)[0]
    if (c) tutupKelompok(t, c, c.s >= 0.6 ? 'tinggi' : 'sedang', '')
  })
  // … atau sebagian dari uraian borongan (volume 1) yang namanya cocok
  const rinciBisa = (i, m) => { const n = Number(i.jumlah), ki = kataKunci(`${i.uraian_rkas} ${i.nama}`); return P.some((p) => { if (p.admin || n % p.harga) return false; const c = cakupan(ki, p.kata, p.rinci); return (c >= 0.6 && urutBulan(m, 1).some((k) => sisaBulan(p, k) >= n)) || (c >= 0.45 && ki.has(p.utama) && urutBulan(m, 4).some((k) => sisaBulan(p, k) === n)) }) }
  kelompok.filter((t) => !t.selesai && !t.honorBulanan && !t.item.every((i) => rinciBisa(i, t.m))).forEach((t) => {
    const c = P.flatMap((p) => Array.from({ length: 12 }, (_, m) => m).filter((m) => !p.admin && Number(p.u.volume) === 1 && sisaBulan(p, m) > t.nilai && Math.abs(m - t.m) <= 2).map((m) => ({ p, m, s: cocokT(t, p) - Math.abs(m - t.m) * 0.02 }))).filter((x) => x.s >= 0.6).sort((a, b) => b.s - a.s)[0]
    if (c) tutupKelompok(t, c, 'sedang', 'Memakai sebagian nilai uraian ini.')
  })

  // a1. nilai besar yang tepat sama dengan rencana bulan sebelah (SPMB Juni dibayar Juli) sebelum pagunya terambil yang lain
  tugas.filter((t) => !t.selesai && t.nilai >= 1_000_000).sort((a, b) => b.nilai - a.nilai).forEach((t) => {
    if (kelompokPenuh(t, t.m) || tunggal(t, t.m).some((x) => sisaBulan(x.isi[0].p, t.m) === x.isi[0].jumlah && x.skor > 0.5) || gabungan(t, t.m, { utuh: true })) return
    for (const m of urutBulan(t.m, 1).slice(1)) {
      const k = kelompokPenuh(t, m)
      if (k && cakupan(t.kataKeg, kegiatan(k.isi[0].p.u.kode_kegiatan)) >= 0.25) { pasang(t, k, m, 'tinggi', catatanBulan(m)); return }
      const d = tunggal(t, m).find((x) => sisaBulan(x.isi[0].p, m) === x.isi[0].jumlah && x.skor >= 0.9 && (!x.isi[0].p.umum || cakupan(t.kataKeg, kegiatan(x.isi[0].p.u.kode_kegiatan)) >= 0.25))
      if (d) { pasang(t, d, m, 'tinggi', catatanBulan(m)); return }
    }
  })

  // a2. nota BKU ARKAS yang sama: tiap barisnya dicari padanannya di RKAS berlaku
  tugas.filter((t) => !t.selesai && t.nota).forEach((t) => {
    for (const m of urutBulan(t.m, 1)) {
      const pakai = new Map(), isi = []
      for (const b of [...t.nota.baris].sort((a, c) => c.keluar - a.keluar)) {
        const kb = kataKunci(b.uraian)
        const c = P.filter((p) => !p.admin && sisaBulan(p, m) - (pakai.get(p) || 0) >= b.keluar).map((p) => {
          const tepat = p.kunci === kunciUraian(b), nama = cakupan(kb, p.kata, p.rinci) * 0.6 + cakupan(p.kata, kb) * 0.4
          return { p, s: tepat ? 2 : nama + (p.u.kode_rekening === b.rekening ? 0.2 : 0) + (p.u.kode_kegiatan === b.kegiatan ? 0.2 : 0) + cakupan(t.kataKeg, kegiatan(p.u.kode_kegiatan)) * 0.2 + (sisaBulan(p, m) === b.keluar ? 0.15 : 0), nama: tepat ? 1 : nama }
        }).filter((x) => x.nama >= 0.45).sort((x, y) => y.s - x.s)[0]
        if (!c) break
        pakai.set(c.p, (pakai.get(c.p) || 0) + b.keluar)
        const ada = isi.find((y) => y.p === c.p)
        if (ada) ada.jumlah += b.keluar; else isi.push({ p: c.p, jumlah: b.keluar, s: c.s, tepat: c.nama === 1 })
      }
      const jml = isi.reduce((s, y) => s + y.jumlah, 0)
      if (jml !== t.nota.belanja) continue
      const a = denganAdmin(t, m).find((x) => jml + (x ? x.harga : 0) === t.nilai)
      if (a === undefined) continue
      if (isi.some((y) => y.p.umum && !cakupan(t.kataKeg, kegiatan(y.p.u.kode_kegiatan)))) break // kegiatannya belum pasti: diselesaikan bersama yang lain
      const lain = isi.flatMap((y) => kegiatanLain(y.p, m, y.jumlah))
      pasang(t, { isi, admin: a }, m, lain.length ? 'sedang' : 'tinggi', [m !== t.m ? catatanBulan(m) : '', lain.length ? PASTIKAN : ''].filter(Boolean).join(' '), isi.length === 1 ? lain.slice(0, 5).map((p) => p.u) : [])
      t.x.sumber = 'bku'
      break
    }
  })
  for (let m = 0; m < 12; m++) {
    const isi = tugas.filter((t) => t.m === m)
    const penuhkan = () => isi.filter((t) => !t.selesai).forEach((t) => { const h = kelompokPenuh(t, m); if (h) pasang(t, h, m, 'tinggi', '') })
    penuhkan()
    // a. satu uraian: pasangan dengan selisih kecocokan terbesar lebih dulu, supaya yang jelas tidak direbut yang ragu
    for (;;) {
      const antre = isi.filter((t) => !t.selesai && !t.butuhGabungan).map((t) => { const d = tunggal(t, m); return { t, d, jarak: d.length ? d[0].skor - (d.find((x) => x.isi[0].p.kunci !== d[0].isi[0].p.kunci)?.skor ?? 0) : -1 } }).filter((x) => x.d.length && x.d[0].skor >= 0.34)
      if (!antre.length) break
      antre.sort((a, b) => (b.d[0].skor + b.jarak) - (a.d[0].skor + a.jarak))
      const { t, d, jarak } = antre[0]
      // memakai sebagian dari satu uraian kalah oleh gabungan yang menghabiskan rencananya
      const u0 = d[0].isi[0]
      const g = sisaBulan(u0.p, m) !== u0.jumlah && !(t.transpor && u0.jumlah <= 200_000) ? gabungan(t, m, { utuh: true }) : d[0].skor < 0.7 ? gabungan(t, m) : null
      if (g && g.isi.length > 1 && g.skor > d[0].skor + (sisaBulan(u0.p, m) !== u0.jumlah ? -0.12 : 0.15)) { t.butuhGabungan = true; continue }
      const lain = kegiatanLain(u0.p, m, u0.jumlah)
      const samar = (jarak < 0.06 && d.length > 1) || lain.length > 0
      pasang(t, d[0], m, d[0].skor >= 0.5 && !samar && (d[0].skor >= 0.8 || jarak >= 0.12) ? 'tinggi' : 'sedang', samar ? PASTIKAN : '', [...new Set([...lain, ...d.slice(1).filter((x) => x.isi[0].p.kunci !== u0.p.kunci && x.skor > d[0].skor - 0.3).map((x) => x.isi[0].p)])].slice(0, 5).map((p) => p.u))
    }
    penuhkan()
    // b. gabungan beberapa uraian
    selesaikanGabungan(isi.filter((t) => !t.selesai), m)
    isi.filter((t) => !t.selesai).forEach((t) => { const h = kelompokPenuh(t, m, true); if (h) pasang(t, h, m, 'sedang', '') })
  }
  // c. bulan lain: tanggal nota dan bulan di RKAS tidak selalu sama (SPJ Juni sering dibayar Juli)
  const antre = () => tugas.filter((t) => !t.selesai)
  const geseran = (t, lebar) => urutBulan(t.m, lebar).slice(1)
  function geserTunggal(lebar, hanyaUtuh, sebagian) {
    for (;;) {
      let pilih = null
      antre().forEach((t) => (sebagian ? urutBulan(t.m, lebar) : geseran(t, lebar)).forEach((m) => {
        const d = tunggal(t, m, sebagian).filter((x) => !hanyaUtuh || sisaBulan(x.isi[0].p, m) === x.isi[0].jumlah)
        if (d.length && d[0].skor >= 0.5) { const s = d[0].skor - Math.abs(m - t.m) * 0.04 + t.nilai / 1e9; if (!pilih || s > pilih.s) pilih = { t, m, h: d[0], s, d } }
      }))
      if (!pilih) return
      const { t, m, h, d } = pilih
      const p0 = h.isi[0].p, utuh = sisaBulan(p0, m) === h.isi[0].jumlah
      const samar = d.some((x) => x.isi[0].p.kunci !== p0.kunci && x.skor > h.skor - 0.06) || kegiatanLain(p0, m, h.isi[0].jumlah).length > 0
      const habis = h.isi[0].jumlah % p0.harga === 0 || utuh
      pasang(t, h, m, utuh && h.skor >= 0.9 && !samar ? 'tinggi' : 'sedang', [m !== t.m ? catatanBulan(m) : '', habis ? '' : 'Memakai sebagian nilai uraian ini.', samar ? PASTIKAN : ''].filter(Boolean).join(' '), [...new Set([...kegiatanLain(p0, m, h.isi[0].jumlah), ...d.filter((x) => x.isi[0].p !== p0).map((x) => x.isi[0].p)])].slice(0, 5).map((p) => p.u))
    }
  }
  for (const lebar of [1, 2, 4]) {
    antre().sort((a, b) => b.nilai - a.nilai).forEach((t) => { for (const m of geseran(t, lebar)) { const h = kelompokPenuh(t, m); if (h) { pasang(t, h, m, 'tinggi', catatanBulan(m)); break } } })
    geserTunggal(lebar, true, false)
    ;[true, false].forEach((utuh) => {
      const c = antre().flatMap((t) => geseran(t, lebar).map((m) => ({ t, m, h: gabungan(t, m, { utuh }) }))).filter((x) => x.h && x.h.skor >= (utuh ? 0.35 : 0.6)).sort((a, b) => b.h.skor - a.h.skor)
      c.forEach(({ t, m }) => { if (t.selesai) return; const h = gabungan(t, m, { utuh }); if (h && h.skor >= (utuh ? 0.35 : 0.6)) pasang(t, h, m, yakinGabungan(t, h, m) === 'tinggi' ? 'tinggi' : 'sedang', catatanBulan(m)) })
    })
    // rencana dua–tiga bulan berdekatan digabung
    antre().map((t) => ({ t, h: gabungan(t, t.m, { jendela: lebar, utuh: true }) || gabungan(t, t.m, { jendela: lebar }) })).filter((x) => x.h && x.h.skor >= 0.35).sort((a, b) => b.h.skor - a.h.skor)
      .forEach(({ t }) => { const h = gabungan(t, t.m, { jendela: lebar, utuh: true }) || gabungan(t, t.m, { jendela: lebar }); if (h && h.skor >= 0.35) pasang(t, h, t.m, 'sedang', 'Diambil dari rencana beberapa bulan yang berdekatan.') })
  }
  geserTunggal(4, false, false)
  geserTunggal(4, false, true)

  const URUT = { tinggi: 3, sedang: 2, rendah: 1 }
  usulan.forEach((x) => {
    const perlu = tugas.filter((t) => t.x === x)
    // tautan lama yang melebihi rencana tetapi tak ada padanan lebih baik: dibiarkan, hanya diberi tahu
    x.biarkan = perlu.filter((t) => !t.selesai && t.salah).map((t) => t.item[0].id)
    const lengkap = perlu.every((t) => t.selesai || t.salah) && (!perlu.length || perlu.some((t) => t.selesai))
    x.yakin = !lengkap ? '' : perlu.length ? x.bagian.map((y) => y.yakin).sort((a, b) => URUT[a] - URUT[b])[0] : x.admin ? 'tinggi' : ''
    x.belum = perlu.filter((t) => !t.selesai && !t.salah).map((t) => ({ item: t.item.map((i) => i.id), nilai: t.nilai, saran: P.map((p) => ({ u: p.u, s: cocokT(t, p) })).filter((y) => y.s > 0.3).sort((a, b) => b.s - a.s).slice(0, 5).map((y) => y.u) }))
  })
  usulan.sort((a, b) => String(tanggalRealisasi(a.b)).localeCompare(String(tanggalRealisasi(b.b))) || String(a.id).localeCompare(String(b.id), 'id', { numeric: true }))
  return { usulan, sisa: P.map((p) => ({ u: p.u, sisa: p.sisa, bulan: p.bulan })) }
}
const permutasi = (d) => (d.length < 2 ? [d] : d.flatMap((x, i) => permutasi([...d.slice(0, i), ...d.slice(i + 1)]).map((y) => [x, ...y])))
const NAMA_BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember']

/** Satu baris usulan: volume dihitung dari harga satuan RKAS bila habis dibagi */
export function barisUsulan(u, jumlah) {
  const harga = Math.round(Number(u.harga) || 0)
  const vol = harga && jumlah % harga === 0 ? jumlah / harga : 0
  return { u: { kode_kegiatan: u.kode_kegiatan, kode_rekening: u.kode_rekening, uraian: u.uraian, satuan: u.satuan || '', harga }, jumlah, volume: vol || 1 }
}

/* ---------------- Menerapkan usulan yang disetujui ---------------- */
const TAUT = (u) => ({ kode_kegiatan: u.kode_kegiatan, kode_rekening: u.kode_rekening, uraian_rkas: u.uraian, harga_rkas: Number(u.harga) || 0, kategori: kategoriRekening(u.kode_rekening), luar_rkas: false })
const acak = () => Math.random().toString(36).slice(2, 9)

/**
 * Data transaksi setelah ditautkan: hanya item, kategori, total, biaya admin, BNU per rekening, dan uraian honor yang berubah.
 * Uang yang keluar dari rekening tidak berubah; pajak, dokumen, dan nomor tidak disentuh.
 */
export function terapkanTautan(b, usul) {
  const item = []
  const bnu = { ...(b.bnu || {}) }
  const ganti = new Map() // id item → bagian usulan
  usul.bagian.forEach((g) => g.item.forEach((id, n) => ganti.set(id, n === 0 || g.baris.length === 1 ? g : null)))
  const penerima = (b.penerima || []).map((p) => ({ ...p }))
  ;(b.item || []).forEach((i) => {
    if (!ganti.has(i.id)) { item.push(i); return }
    const g = ganti.get(i.id)
    if (g?.baris.length === 1 && g.item.length > 1) { item.push({ ...i, ...TAUT(g.baris[0].u) }); return }
    if (!g) return // item yang digabung ke bagian pertama
    if (g.baris.length === 1) {
      const u = g.baris[0].u
      // nilai per satuan disesuaikan hanya bila biaya admin dipisahkan
      const jumlah = g.baris[0].jumlah
      item.push({ ...i, ...TAUT(u), ...(jumlah !== i.jumlah ? { volume: 1, harga: jumlah, harga_penawaran: jumlah, jumlah } : {}) })
    } else {
      g.baris.forEach((r) => item.push({
        ...i, id: acak(), id_harga: null, ...TAUT(r.u), nama: r.u.uraian, satuan: r.volume > 1 || r.u.harga === r.jumlah ? r.u.satuan || i.satuan : i.satuan,
        volume: r.volume, harga: Math.round(r.jumlah / r.volume), harga_penawaran: Math.round(r.jumlah / r.volume), jumlah: r.jumlah, volume_pesan: null, spesifikasi: '',
      }))
    }
  })
  // BNU disimpan per kegiatan+rekening: pindahkan ke kunci yang baru
  const lama = [...new Set(Object.values(bnu).filter((v) => String(v || '').trim()))]
  const kunci = new Set(item.map((i) => `${i.kode_kegiatan} ${i.kode_rekening}`.trim()))
  const bnuBaru = {}
  kunci.forEach((k) => { if (bnu[k]) bnuBaru[k] = bnu[k]; else if (lama.length === 1) bnuBaru[k] = lama[0] })
  const data = { item, total: item.reduce((s, i) => s + (Number(i.jumlah) || 0), 0), bnu: bnuBaru }
  data.kategori = kategoriBelanja(item)
  if (usul.admin) data.biaya_admin = { ...(b.biaya_admin || {}), ada: true, nilai: usul.admin.nilai, uraian: { kode_kegiatan: usul.admin.u.kode_kegiatan, kode_rekening: usul.admin.u.kode_rekening, uraian_rkas: usul.admin.u.uraian, harga_rkas: Number(usul.admin.u.harga) || 0 } }
  if (b.jenis === 'honor') {
    const baris = usul.bagian.flatMap((g) => g.baris)
    if (baris.length) {
      const U = (u) => ({ ...TAUT(u) })
      if (kosongKode(b.uraian_honor?.kode_rekening) || !item.some((i) => kunciUraian(i) === kunciUraian(b.uraian_honor))) data.uraian_honor = U(baris[0].u)
      if (baris.length > 1 && penerima.length) {
        // penerima → uraian yang nilainya sama & namanya disebut
        const sisa = baris.map((r) => ({ r, n: r.jumlah }))
        const urut = penerima.map((p, k) => ({ p, k })).sort((x, y) => y.p.bruto - x.p.bruto)
        urut.forEach(({ p }) => {
          const kt = kataKunci(`${p.nama} ${p.jabatan || ''}`)
          const c = sisa.filter((y) => y.n >= p.bruto).map((y) => ({ y, s: cakupan(kt, kataKunci(y.r.u.uraian)) + (y.n === p.bruto ? 0.3 : 0) })).sort((x, y) => y.s - x.s)[0]
          if (c) { c.y.n -= p.bruto; p.uraian = U(c.y.r.u) }
        })
        data.penerima = penerima
      } else if (baris.length === 1 && penerima.some((p) => p.uraian)) data.penerima = penerima.map((p) => ({ ...p, uraian: null }))
    }
  }
  return data
}

/** Data sebelum ditautkan, disimpan bersama transaksi agar bisa dibatalkan */
export const cadanganTautan = (b) => JSON.parse(JSON.stringify({ item: b.item || [], total: b.total || 0, kategori: b.kategori || '', bnu: b.bnu || {}, biaya_admin: b.biaya_admin || null, ...(b.jenis === 'honor' ? { uraian_honor: b.uraian_honor || null, penerima: b.penerima || [] } : {}) }))
