// Asisten Pajak: menentukan pajak per transaksi dari tabel aturan (referensi/aturan_pajak).
// Aturan aktif disimpan di modul ini (pasangAturan) agar perhitungan belanja di mana pun memakai tarif terbaru.
//
// Ringkasan dasar hukum (rincian per baris ada di config/pajak.js):
//  • PPN: dipungut bendahara instansi pemerintah atas penyerahan PKP > Rp2 juta (PMK 81/2024), efektif 11% (PMK 131/2024).
//    Makanan/minuman restoran & jasa boga bukan objek PPN (objek pajak daerah). Buku pelajaran & kitab suci dibebaskan.
//  • PPh 22: pembelian barang dengan Dana BOS dikecualikan (PMK 81/2024 Pasal 219 ayat 1 huruf e; dulu PMK 34/2017).
//  • SIPLah: PPN & PPh 22 (0,5%) dipungut mitra (PMK 58/2022). PPh 21/23/4(2) atas jasa tetap kewajiban bendahara —
//    pengecualian PPh 23 dalam PMK 81/2024 hanya untuk mekanisme Uang Persediaan.
//  • PPh 23: sewa harta & jasa (PMK 141/2015) kepada badan; jasa oleh orang pribadi → PPh 21 bukan pegawai.
//  • PPh 21: PNS final PP 80/2010; pegawai/ tidak tetap TER; bukan pegawai 50% × Ps 17; peserta 100% × Ps 17 (PMK 168/2023).
//  • PPh 4(2): sewa tanah/bangunan, jasa konstruksi (final). Penyedia ber-Suket PP 55/2022: PPh final 0,5%.
import { ATURAN_PAJAK_AWAL, KATEGORI_TER, PASAL_17 } from '@/config/pajak'
import { dokSetoran } from '@/config/setoranPajak'

let aktif = ATURAN_PAJAK_AWAL
export const salinAturan = (a) => JSON.parse(JSON.stringify(a))

/** Gabungkan aturan tersimpan dengan bawaan (baris baru di bawaan tetap muncul). Versi 1 (lama) diganti versi 2. */
export function rapikanAturan(a) {
  const awal = salinAturan(ATURAN_PAJAK_AWAL)
  if (!a || !a.ter_bulanan) return { ...awal, versi: Math.max(Number(a?.versi) || 0, awal.versi) } // skema lama (v1) → bawaan baru
  const tarif = awal.tarif.map((t) => ({ ...t, ...((a.tarif || []).find((x) => x.kunci === t.kunci) || {}), dasar: t.dasar }))
  ;(a.tarif || []).forEach((x) => { if (!tarif.some((t) => t.kunci === x.kunci)) tarif.push(x) })
  return { ...awal, ...a, batas: { ...awal.batas, ...(a.batas || {}) }, tarif, ter_bulanan: a.ter_bulanan || awal.ter_bulanan, pasal17: a.pasal17 || awal.pasal17 }
}
export function pasangAturan(a) { aktif = rapikanAturan(a) }
export const aturan = () => aktif
export const baris = (kunci, A = aktif) => A.tarif.find((t) => t.kunci === kunci && t.aktif !== false) || null

const kataKunci = (t) => String(t?.kata_kunci || '').toLowerCase().split(',').map((s) => s.trim()).filter(Boolean)
const cocok = (nama, t) => { const n = String(nama || '').toLowerCase(); return kataKunci(t).some((k) => n.includes(k)) }
const jumlah = (arr, f) => arr.reduce((s, x) => s + (Number(f(x)) || 0), 0)
const rp = (n) => `Rp${Number(n).toLocaleString('id-ID')}`

/* ---------------- Tarif dasar PPh 21 ---------------- */

/** Pajak progresif Pasal 17 atas DPP (tanpa disetahunkan, sesuai PMK 168/2023 untuk bukan pegawai/peserta) */
export function pasal17(dpp, A = aktif) {
  const lapis = (A.pasal17 || PASAL_17).map((x) => ({ sampai: x.sampai == null ? Infinity : x.sampai, tarif: x.tarif }))
  let sisa = Math.max(0, dpp), bawah = 0, pajak = 0
  for (const l of lapis) {
    const lebar = Math.min(sisa, l.sampai - bawah)
    if (lebar <= 0) break
    pajak += lebar * l.tarif / 100
    sisa -= lebar
    bawah = l.sampai
  }
  return Math.floor(pajak)
}

/** Tarif TER bulanan (%) untuk bruto sebulan & status PTKP; null bila di atas tabel */
function tarifTer(bruto, ptkp = 'TK/0', A = aktif) {
  const kat = KATEGORI_TER[ptkp] || 'A'
  const tabel = A.ter_bulanan?.[kat] || []
  const b = tabel.find((x) => bruto <= x.batas)
  return b ? b.tarif : null
}

function golonganPns(gol) {
  const g = String(gol || '').toUpperCase().replace(/[^IVX/]/g, ' ').trim()
  if (/^IV/.test(g)) return 4
  if (/^III/.test(g)) return 3
  if (/^(I|II)\b/.test(g)) return 1
  return null
}
const asn = (p) => String(p.status_kepegawaian || '').toUpperCase()

/** Status PTKP dari data rahasia pegawai (status kawin & jumlah anak, maks. 3) */
export function ptkpDari(p) {
  if (p.ptkp) return p.ptkp
  const kawin = /^(k|kawin|menikah|nikah)/i.test(String(p.status_kawin || '').trim()) && !/belum/i.test(String(p.status_kawin || ''))
  const anak = Math.min(3, Number(p.anak) || 0)
  return `${kawin ? 'K' : 'TK'}/${anak}`
}

/** Kategori PPh 21 bawaan untuk seorang penerima pada jenis honor tertentu */
function kategoriBawaan(p, jenisHonor) {
  if (jenisHonor === 'transpor') return 'bukan_objek'
  if (jenisHonor === 'uang_saku') return 'peserta_kegiatan'
  const st = asn(p)
  if (st === 'PNS' && golonganPns(p.golongan)) return 'pns_final'
  if (st === 'PNS') return 'pns_final'
  if (p.sumber === 'luar') return 'bukan_pegawai'
  if (st === 'PPPK') return 'pegawai_tetap'
  if (jenisHonor === 'honor_bulanan' || jenisHonor === 'honor') return 'tidak_tetap_bulanan'
  if (jenisHonor === 'narasumber') return 'bukan_pegawai'
  return 'tidak_tetap_harian'
}

/**
 * PPh 21 seorang penerima → { kategori, nilai, tarif (efektif %), alasan }
 * p.kategori_pph21 (pilihan manual) mengalahkan kategori bawaan.
 */
export function pph21Penerima(p, jenisHonor, bruto, A = aktif) {
  const kategori = p.kategori_pph21 || kategoriBawaan(p, jenisHonor)
  const npwp = !!(p.npwp || p.nik_npwp)
  const faktor = npwp ? 1 : (A.batas.faktor_tanpa_npwp_21 || 120) / 100
  const ptkp = ptkpDari(p)
  const hasil = (nilai, alasan) => ({ kategori, nilai: Math.round(nilai), tarif: bruto ? Math.round((nilai / bruto) * 10000) / 100 : 0, alasan })
  const tanpa = npwp ? '' : ' (tanpa NPWP/NIK valid: 120%)'

  if (!bruto) return hasil(0, 'Tanpa nilai')
  switch (kategori) {
    case 'bukan_objek': return hasil(0, 'Penggantian biaya transport/perjalanan — bukan objek PPh 21')
    case 'pns_final': {
      const g = golonganPns(p.golongan)
      const t = baris(g === 4 ? 'pph21_pns_gol4' : g === 3 ? 'pph21_pns_gol3' : 'pph21_pns_gol12', A)
      if (!g) return hasil(bruto * (baris('pph21_pns_gol3', A)?.tarif ?? 5) / 100, 'PNS tanpa golongan — dianggap gol. III, lengkapi golongan')
      return hasil(bruto * (t?.tarif ?? 0) / 100, `PNS gol. ${p.golongan}: final ${t?.tarif ?? 0}% (PP 80/2010)`)
    }
    case 'pegawai_tetap':
    case 'tidak_tetap_bulanan': {
      const gaji = Math.max(0, Number(p.gaji_bruto) || 0)
      const total = bruto + (kategori === 'pegawai_tetap' ? gaji : 0)
      const t = tarifTer(total, ptkp, A)
      if (t == null) return hasil(bruto * 0.05 * faktor, `Di atas tabel TER yang tersimpan — periksa manual`)
      let nilai = total * t / 100
      if (gaji) { const tg = tarifTer(gaji, ptkp, A) ?? t; nilai -= gaji * tg / 100 }
      return hasil(Math.max(0, nilai) * faktor, `TER kategori ${KATEGORI_TER[ptkp] || 'A'} (${ptkp}) ${t}% atas ${gaji ? 'gaji + honor' : 'bruto sebulan'} ${rp(total)}${tanpa}`)
    }
    case 'tidak_tetap_harian': {
      const hari = Math.max(1, Number(p.hari) || 1)
      const perHari = bruto / hari
      if (perHari <= A.batas.ter_harian_nol) return hasil(0, `Bruto sehari ${rp(Math.round(perHari))} ≤ ${rp(A.batas.ter_harian_nol)}: 0%`)
      if (perHari <= A.batas.ter_harian_atas) return hasil(bruto * (A.batas.tarif_ter_harian ?? 0.5) / 100 * faktor, `Bruto sehari ≤ ${rp(A.batas.ter_harian_atas)}: TER harian ${A.batas.tarif_ter_harian ?? 0.5}%${tanpa}`)
      return hasil(pasal17(bruto * 0.5, A) * faktor, `Bruto sehari > ${rp(A.batas.ter_harian_atas)}: 50% × Pasal 17${tanpa}`)
    }
    case 'peserta_kegiatan': {
      const t = baris('pph21_peserta', A)
      return hasil(pasal17(bruto * (t?.tarif ?? 100) / 100, A) * faktor, `Peserta kegiatan: ${t?.tarif ?? 100}% bruto × Pasal 17${tanpa}`)
    }
    case 'bukan_pegawai':
    default: {
      const t = baris('pph21_bukan_pegawai', A)
      return hasil(pasal17(bruto * (t?.tarif ?? 50) / 100, A) * faktor, `Bukan pegawai: ${t?.tarif ?? 50}% bruto × Pasal 17${tanpa}`)
    }
  }
}

/* ---------------- Pajak per transaksi ---------------- */

function butir(t, dasar, nilai, ket, extra = {}) {
  return { kunci: t.kunci, jenis: t.jenis, cara: t.cara, dasar: Math.round(dasar), tarif: extra.tarif ?? null, nilai: Math.round(nilai), kap: t.kap || '', kjs: t.kjs || '', ket, dasar_hukum: t.dasar || '' }
}
function persen(t, dasar, npwp, ket) {
  const tarif = npwp ? Number(t.tarif) : Number(t.tarif_tanpa_npwp ?? t.tarif)
  return butir(t, dasar, (dasar * tarif) / 100, ket, { tarif })
}

/** PPN di dalam harga (kotor sudah termasuk PPN) menurut dua cara pembulatan: ARKAS & SIMAKDA membuang koma, faktur pajak Coretax 0,50 ke atas naik */
export function ppnDalam(kotor, tarif = 11) {
  const n = Math.round(Number(kotor) || 0), x = (n * tarif) / (100 + tarif)
  return { kotor: n, arkas: Math.floor(x + 1e-6), faktur: n - Math.round((n * 100) / (100 + tarif)) }
}
/** Dua versi nilai satu pajak PPN yang disetor bendahara → { arkas, faktur, kotor } atau null (bukan PPN, atau dipungut SIPLah) */
export function versiPpn(p) {
  if (p?.jenis !== 'PPN' || p.cara === 'mitra' || !p.dasar) return null
  const usulan = p.nilai_usulan ?? p.nilai, v = ppnDalam(p.kotor || p.dasar + usulan, p.tarif || 11)
  return Math.abs(v.arkas - usulan) <= 1 ? v : null // nilainya memang ditetapkan lain → tidak dibandingkan
}
/** Selisih pembulatan PPN (paling banyak Rp1) antara angka ini dan pajak p */
export const bedaBulat = (p, nilai) => { const v = versiPpn(p); return !!v && nilai !== p.nilai && Math.abs(nilai - p.nilai) <= 1 && [v.arkas, v.faktur].includes(Number(nilai)) }
/** PPN di surat pesanan/invoice cetak: sama dengan yang tercatat di transaksi, kalau belum ada mengikuti Aturan Tarif */
export function ppnCetak(b, kotor) {
  const v = ppnDalam(kotor), ada = (b?.pajak || []).find((p) => p.jenis === 'PPN' && [v.arkas, v.faktur].includes(p.nilai))
  return ada ? ada.nilai : b?.cara === 'siplah' || aktif.batas.bulat_ppn === 'faktur' ? v.faktur : v.arkas
}
/** Surat pesanan & invoice memuat baris DPP/PPN: PPN dicentang, atau belanja kecil dari PKP yang memungut PPN-nya sendiri */
export function adaPpnCetak(b, A = aktif) {
  if (!b?.rekanan?.status_pkp) return false
  if ((b.pajak || []).some((p) => p.jenis === 'PPN' && p.nilai)) return true
  return b.pajak_pilih?.ppn !== false && itemPpn(b, A).length > 0 && !usulPpn(b, A)
}
/** PPN dipungut bendahara. PPN yang sudah tersimpan tidak bergeser Rp1 sendiri (mungkin sudah disetor) selama nilai belanjanya sama. */
function butirPpn(t, kotor, tarif, ket, b, A) {
  const v = ppnDalam(kotor, tarif)
  const lama = (b.pajak || []).find((p) => p.jenis === 'PPN' && p.nilai && p.cara !== 'mitra'), vl = lama && versiPpn(lama)
  const tetap = vl && Math.abs(vl.kotor - v.kotor) <= 1 && [v.arkas, v.faktur].includes(lama.nilai) ? lama.nilai : null
  return { ...butir(t, (v.kotor * 100) / (100 + tarif), tetap ?? (A.batas.bulat_ppn === 'faktur' ? v.faktur : v.arkas), ket, { tarif }), kotor: v.kotor }
}

/** Item yang menjadi objek PPN bendahara: bukan konsumsi (pajak daerah) dan bukan yang dikecualikan/dibebaskan */
function itemPpn(b, A) {
  const t = baris('ppn', A), bebas = baris('ppn_dibebaskan', A)
  return (b.item || []).filter((i) => i.jenis !== 'konsumsi' && !cocok(i.nama, t) && !cocok(i.nama, bebas))
}
const usulPpn = (b, A) => !!b.rekanan?.status_pkp && !!baris('ppn', A) && Math.round((jumlah(itemPpn(b, A), (i) => i.jumlah) * 100) / (100 + Number(baris('ppn', A).tarif))) > A.batas.ppn_instansi
/** Dasar PPh sekelompok item belanja non-SIPLah: harga tanpa PPN hanya bila PPN memang dikenakan pada transaksi ini.
 *  Yang menentukan centang PPN-nya, bukan status PKP rekanan; tanpa PPN, PPh dihitung dari harga penuh.
 *  b.termasuk_ppn: harga memuat PPN yang dipungut rekanan sendiri (dipakai Kalkulator Pajak). */
function pembagiDpp(b, A) {
  const tarif = Number(baris('ppn', A)?.tarif ?? 11)
  const kena = b.pajak_pilih?.ppn ?? (usulPpn(b, A) || !!b.termasuk_ppn)
  const objek = itemPpn(b, A), termasuk = new Set(objek.length ? objek : b.item || [])
  const dpp = (items) => {
    const n = jumlah(items, (i) => i.jumlah), p = kena ? jumlah(items.filter((i) => termasuk.has(i)), (i) => i.jumlah) : 0
    return n - p + Math.round((p * 100) / (100 + tarif))
  }
  dpp.kena = kena
  return dpp
}

/** PPh yang dipotong bendahara atas jasa/sewa/konstruksi/konsumsi (dipakai non-SIPLah & SIPLah). dpp(items) = dasar PPh kelompok item */
function pphSekolah(item, r, A, dpp, { siplah = false } = {}) {
  const hasil = []
  const npwp = !!r.npwp
  const badan = r.bentuk_usaha === 'badan'
  const umkm = !!r.suket_umkm && baris('pph_final_umkm', A)
  const restoran = r.jenis_usaha === 'rumah_makan'
  const tSewa42 = baris('pph42_sewa', A)
  const tKons = baris('pph42_konstruksi', A)
  const tKonsul = baris('pph42_konsultansi', A)
  const tSewa23 = baris('pph23_sewa', A)
  const tJasa23 = baris('pph23_jasa', A)
  const t22 = siplah ? null : baris('pph22', A)
  // Klasifikasi item
  const kel = { sewa42: [], konsultansi: [], konstruksi: [], sewa23: [], jasa: [], konsumsi: [], barang: [] }
  item.forEach((i) => {
    if (tSewa42 && cocok(i.nama, tSewa42)) kel.sewa42.push(i)
    else if (tKonsul && i.jenis === 'jasa' && cocok(i.nama, tKonsul)) kel.konsultansi.push(i)
    else if (tKons && i.jenis === 'jasa' && cocok(i.nama, tKons)) kel.konstruksi.push(i)
    else if (tSewa23 && cocok(i.nama, tSewa23)) kel.sewa23.push(i)
    else if (i.jenis === 'jasa') kel.jasa.push(i)
    else if (i.jenis === 'konsumsi') kel.konsumsi.push(i)
    else kel.barang.push(i)
  })
  const n = Object.fromEntries(Object.entries(kel).map(([k, v]) => [k, jumlah(v, (i) => i.jumlah)]))

  // PPh final UMKM menggantikan PPh 21 jasa OP / 22 / 23
  if (umkm) {
    const dasar = dpp([...kel.jasa, ...kel.sewa23, ...(restoran ? [] : kel.konsumsi), ...(t22 ? kel.barang : [])])
    if (dasar > 0) hasil.push(persen(umkm, dasar, true, 'Penyedia ber-Suket PP 55/2022 — PPh final 0,5%'))
  } else {
    if (t22 && n.barang > A.batas.ppn_instansi) hasil.push(persen(t22, dpp(kel.barang), npwp, 'Pembelian barang (sumber dana non-BOS)'))
    if (n.sewa23 && tSewa23) hasil.push(persen(tSewa23, dpp(kel.sewa23), npwp, 'Sewa harta selain tanah/bangunan'))
    const jasaLain = [...kel.jasa, ...(restoran ? [] : kel.konsumsi)]
    if (dpp(jasaLain) > 0) {
      const ketJasa = n.konsumsi && !restoran ? 'Jasa & katering/jasa boga' : 'Jasa'
      if (badan && tJasa23) hasil.push(persen(tJasa23, dpp(jasaLain), npwp, `${ketJasa} oleh badan usaha (PMK 141/2015)`))
      else if (!badan) {
        const t = baris('pph21_bukan_pegawai', A)
        if (t) {
          const dasar = dpp(jasaLain)
          const faktor = npwp ? 1 : (A.batas.faktor_tanpa_npwp_21 || 120) / 100
          const nilai = pasal17(dasar * (t.tarif ?? 50) / 100, A) * faktor
          hasil.push(butir(t, dasar, nilai, `${ketJasa} oleh orang pribadi — PPh 21 bukan pegawai (50% × Ps 17)`, { tarif: dasar ? Math.round((nilai / dasar) * 10000) / 100 : null }))
        }
      }
    }
  }
  if (n.sewa42 && tSewa42) hasil.push(persen(tSewa42, dpp(kel.sewa42), true, 'Sewa tanah/bangunan (final)'))
  if (n.konsultansi && tKonsul) hasil.push(persen(tKonsul, dpp(kel.konsultansi), true, 'Jasa konsultansi konstruksi (final)'))
  if (n.konstruksi && tKons) hasil.push(persen(tKons, dpp(kel.konstruksi), true, 'Jasa konstruksi (final)'))
  return dpp.kena ? hasil.map((h) => ({ ...h, ket: `${h.ket} — atas DPP (tanpa PPN)` })) : hasil
}

/**
 * Hasil: [{ kunci, jenis, cara, dasar, tarif, nilai, kap, kjs, ket, dasar_hukum }]
 * Bila PPN dikenakan, harga dianggap sudah termasuk PPN (DPP = harga × 100/111) dan PPh dihitung dari DPP.
 * Item.jenis: barang | jasa | konsumsi | honor. Rekanan: bentuk_usaha, status_pkp, npwp, suket_umkm, jenis_usaha.
 */
/** PPh 21 dari daftar penerima honor/transpor (b.penerima) — dipakai transaksi Honor & juga Belanja yang memuat
 *  Daftar Penerimaan Honor / Tanda Terima Transpor, sehingga pajak di transaksi selalu sama dengan dokumennya. */
function pph21PenerimaHonor(b) {
  const nilai = jumlah(b.penerima || [], (p) => p.pph21)
  if (!nilai) return []
  // dikelompokkan per perlakuan: final PNS (KJS 402) vs lainnya (KJS 100)
  const final = jumlah((b.penerima || []).filter((p) => p.kategori_pph21_hasil === 'pns_final'), (p) => p.pph21)
  const hasil = []
  if (final) hasil.push({ kunci: 'pph21_final', jenis: 'PPh 21', cara: 'potong', dasar: jumlah((b.penerima || []).filter((p) => p.kategori_pph21_hasil === 'pns_final' && p.pph21), (p) => p.bruto), tarif: null, nilai: final, kap: '411121', kjs: '402', ket: 'PPh 21 final PNS (PP 80/2010)', dasar_hukum: 'PP 80/2010' })
  if (nilai - final) hasil.push({ kunci: 'pph21', jenis: 'PPh 21', cara: 'potong', dasar: jumlah((b.penerima || []).filter((p) => p.kategori_pph21_hasil !== 'pns_final' && p.pph21), (p) => p.bruto), tarif: null, nilai: nilai - final, kap: '411121', kjs: '100', ket: 'PPh 21 dipotong dari penerima', dasar_hukum: 'PMK 168/2023' })
  return hasil
}

export function hitungPajak(b, A = aktif) {
  if (b.jenis === 'honor') return pph21PenerimaHonor(b)
  const item = b.item || []
  const r = b.rekanan || {}
  const tPpn = baris(b.cara === 'siplah' ? 'ppn_siplah' : 'ppn', A)
  const tarifPpn = tPpn ? Number(tPpn.tarif) : 11
  const hasil = []

  const tBebas = baris('ppn_dibebaskan', A)
  const bebasPpn = (i) => !!tBebas && cocok(i.nama, tBebas)

  if (b.cara === 'siplah') {
    // PPN & PPh 22 dipungut mitra SIPLah — pakai angka dokumen mitra bila terbaca dari PDF
    const total = jumlah(item, (i) => i.jumlah)
    const kena = jumlah(item.filter((i) => !bebasPpn(i)), (i) => i.jumlah)
    const dppSiplah = (n) => Math.round((n * 100) / (100 + tarifPpn))
    const sp = b.siplah || {}
    if (tPpn) {
      const nilai = sp.ppn != null && sp.ppn !== '' ? Number(sp.ppn) : kena - dppSiplah(kena)
      if (nilai > 0) hasil.push(butir(tPpn, sp.ppn != null && sp.ppn !== '' ? total - nilai : dppSiplah(kena), nilai, 'Dipungut & disetor mitra SIPLah', { tarif: tarifPpn }))
    }
    // PPN 0 di invoice (mis. konsumsi) atau tidak dicentang: PPh 22 & PPh jasa dihitung dari harga penuh
    const ppnSiplah = (b.pajak_pilih?.ppn_siplah ?? true) ? hasil.find((h) => h.jenis === 'PPN')?.nilai || 0 : 0
    const t22 = baris('pph22_siplah', A)
    if (t22) {
      const dasar = total - ppnSiplah
      hasil.push(sp.pph22 != null && sp.pph22 !== '' ? butir(t22, dasar, Number(sp.pph22), 'Dipungut mitra SIPLah (sesuai invoice)', { tarif: t22.tarif }) : persen(t22, dasar, true, 'Dipungut mitra SIPLah'))
    }
    // Jasa/sewa/konstruksi lewat SIPLah: PPh 21/23/4(2) tetap dipotong & disetor bendahara di luar SIPLah
    const dppJasa = (items) => { const n = jumlah(items, (i) => i.jumlah); return ppnSiplah ? dppSiplah(n) : n }
    pphSekolah(item.filter((i) => i.jenis !== 'barang' || cocok(i.nama, baris('pph23_sewa', A)) || cocok(i.nama, baris('pph42_sewa', A))), r, A, dppJasa, { siplah: true })
      .forEach((h) => hasil.push({ ...h, ket: `${h.ket} — di luar SIPLah, disetor bendahara` }))
    pph21PenerimaHonor(b).forEach((h) => hasil.push({ ...h, ket: `${h.ket} (Daftar Penerimaan Honor)` }))
    return hasil.filter((h) => h.nilai > 0)
  }

  // PPN: bukan untuk konsumsi (pajak daerah) & item yang dikecualikan kata kunci
  if (usulPpn(b, A)) hasil.push(butirPpn(tPpn, jumlah(itemPpn(b, A), (i) => i.jumlah), tarifPpn, `PKP, pembayaran > ${rp(A.batas.ppn_instansi)} (PMK 81/2024)`, b, A))
  pphSekolah(item, r, A, pembagiDpp(b, A)).forEach((h) => hasil.push(h))
  // Belanja yang memuat Daftar Penerimaan Honor / Tanda Terima Transpor: PPh 21 per penerima ikut dihitung
  pph21PenerimaHonor(b).forEach((h) => hasil.push({ ...h, ket: `${h.ket} (Daftar Penerimaan Honor)` }))
  return hasil.filter((h) => h.nilai > 0)
}

/**
 * Gelombang 3 (no. 31): pajak dipilih dengan centang. Semua jenis pajak yang mungkin untuk belanja barang/jasa
 * ditampilkan; yang sesuai aturan tarif tercentang otomatis (usulan), Bendahara bisa mencentang/menghapus centang.
 * b.pajak_pilih = { [kunci]: true | false } menimpa usulan.
 */
export function kandidatPajak(b, A = aktif) {
  // b.pajak_nilai = { [kunci]: rupiah } — nilai pajak diubah manual oleh Bendahara (mis. menyesuaikan invoice/bukti potong)
  const ubah = b.pajak_nilai || {}
  const timpa = (p) => {
    if (ubah[p.kunci] == null || ubah[p.kunci] === '') return p
    const nilai = Math.round(Number(ubah[p.kunci]) || 0)
    return nilai === p.nilai || bedaBulat(p, nilai) ? { ...p, nilai } : { ...p, nilai, nilai_usulan: p.nilai, diubah: true } // beda Rp1 karena pembulatan bukan perubahan manual
  }
  // Urutan tampil: PPN, PPh 21, PPh 22, PPh 23, PPh 4(2), PPh Final UMKM
  return kandidatAsli(b, A).map(timpa).map((p, i) => [p, i]).sort((x, y) => urutJenisPajak(x[0].jenis) - urutJenisPajak(y[0].jenis) || x[1] - y[1]).map(([p]) => p)
}
const URUT_JENIS_PAJAK = ['PPN', 'PPh 21', 'PPh 22', 'PPh 23', 'PPh 4(2)', 'PPh Final UMKM']
const urutJenisPajak = (j) => { const i = URUT_JENIS_PAJAK.indexOf(j); return i < 0 ? 99 : i }
function kandidatAsli(b, A) {
  const pilih = b.pajak_pilih || {}
  const usul = hitungPajak(b, A)
  if (b.jenis === 'honor') return usul.map((p) => ({ ...p, usulan: true, aktif: pilih[p.kunci] ?? true }))
  const item = b.item || []
  const r = b.rekanan || {}
  const tPpn = baris('ppn', A)
  const tarifPpn = tPpn ? Number(tPpn.tarif) : 11
  const siplah = b.cara === 'siplah'
  // SIPLah: PPN SIPLah (usulan, dipungut mitra) juga membuat PPh dihitung dari DPP — rasio DPP mengikuti invoice
  const ppnMitra = siplah ? usul.find((p) => p.jenis === 'PPN' && p.cara === 'mitra') : null
  const ppnMitraAktif = !!ppnMitra && (pilih[ppnMitra.kunci] ?? true) && ppnMitra.nilai > 0
  const rasioMitra = ppnMitraAktif && ppnMitra.dasar ? ppnMitra.dasar / (ppnMitra.dasar + ppnMitra.nilai) : 100 / (100 + tarifPpn)
  const dpp = siplah ? (items) => { const n = jumlah(items, (i) => i.jumlah); return ppnMitraAktif ? Math.round(n * rasioMitra) : n } : pembagiDpp(b, A)
  const jenis = (...j) => item.filter((i) => j.includes(i.jenis === 'jasa' || i.jenis === 'konsumsi' ? i.jenis : 'barang'))
  const dasarUntuk = { ppn: jenis('barang', 'jasa'), pph22: jenis('barang'), pph23_jasa: jenis('jasa', 'konsumsi'), pph23_sewa: jenis('jasa'), pph21_bukan_pegawai: jenis('jasa', 'konsumsi'), pph42_sewa: jenis('jasa'), pph42_konstruksi: jenis('jasa'), pph_final_umkm: item }
  const npwp = !!r.npwp
  const hasil = []
  Object.keys(dasarUntuk).forEach((k) => {
    const t = baris(k, A)
    if (!t) return
    // SIPLah: PPN & PPh 22 cukup versi SIPLah (dipungut mitra) — versi manual disembunyikan agar tidak ganda
    if (siplah && ((k === 'ppn' && ppnMitra) || (k === 'pph22' && usul.some((p) => p.jenis === 'PPh 22' && p.cara === 'mitra')))) return
    const u = usul.find((p) => p.kunci === k)
    let p = u
    if (!p) {
      const isi = dasarUntuk[k].length ? dasarUntuk[k] : item
      if (k === 'ppn') p = butirPpn(t, jumlah(isi, (i) => i.jumlah), tarifPpn, 'Dipilih manual', b, A)
      else if (k === 'pph21_bukan_pegawai') {
        const d = dpp(isi); const faktor = npwp ? 1 : (A.batas.faktor_tanpa_npwp_21 || 120) / 100
        const nilai = pasal17(d * (t.tarif ?? 50) / 100, A) * faktor
        p = butir(t, d, nilai, 'Dipilih manual — PPh 21 bukan pegawai (50% × Ps 17)', { tarif: d ? Math.round((nilai / d) * 10000) / 100 : null })
      } else p = persen(t, dpp(isi), k.startsWith('pph42') || k === 'pph_final_umkm' ? true : npwp, 'Dipilih manual')
    }
    hasil.push({ ...p, usulan: !!u, aktif: pilih[k] ?? !!u })
  })
  // Pajak usulan lain yang tidak ada di daftar (mis. aturan tambahan) tetap ikut
  usul.filter((p) => !hasil.some((h) => h.kunci === p.kunci)).forEach((p) => hasil.push({ ...p, usulan: true, aktif: pilih[p.kunci] ?? true }))
  return hasil
}
/** Pajak yang dipakai transaksi (tercentang) */
export const pajakTerpilih = (b, A = aktif) => kandidatPajak(b, A).filter((p) => p.aktif && p.nilai > 0).map(({ usulan, aktif: _a, ...p }) => p)

/** Catatan peringatan Asisten Pajak */
export function peringatanPajak(b, A = aktif) {
  const p = []
  if (b.jenis === 'honor') {
    ;(b.penerima || []).forEach((x) => {
      if (asn(x) === 'PNS' && !golonganPns(x.golongan)) p.push(`${x.nama}: golongan PNS belum diisi.`)
      if (x.kategori_pph21_hasil === 'pegawai_tetap' && !x.gaji_bruto) p.push(`${x.nama}: pegawai tetap (PPPK) — isi gaji bruto bulan ini agar TER dihitung atas gaji + honor, atau konfirmasi ke KPP.`)
    })
    return p
  }
  const r = b.rekanan || {}
  const total = jumlah(b.item || [], (i) => i.jumlah)
  if (b.cara !== 'siplah' && !r.status_pkp && total > A.batas.ppn_instansi && (b.item || []).some((i) => i.jenis !== 'konsumsi')) p.push(`Penyedia bukan PKP untuk belanja > ${rp(A.batas.ppn_instansi)} — PPN tidak dipungut; pastikan status PKP benar.`)
  if (!r.npwp && b.cara !== 'siplah') p.push('Penyedia belum ber-NPWP/NIK terdaftar: tarif PPh 23 +100%, PPh 21 +20%.')
  if ((b.item || []).some((i) => i.jenis === 'konsumsi') && !r.jenis_usaha) p.push('Konsumsi: tandai rekanan sebagai katering (PPh 23/21) atau rumah makan (pajak daerah) di data rekanan.')
  return p
}

/* ---------------- Kewajiban (dari belanja.pajak) ---------------- */

const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '')
/** Id kewajiban deterministik: tidak berubah bila belanja disimpan ulang */
export const idPajak = (idBelanja, p) => `${idBelanja}_${slug(p.kunci || p.jenis)}`
/** Kewajiban yang tidak lewat rekening BOSP (SIPLah, atau ditanggung/disetor dari luar) */
export const luarBku = (p) => p.cara === 'mitra' || p.cara === 'luar'

/** Daftar kewajiban pajak tahun berjalan dari belanja Lunas + data setoran.
 *  Setoran dicocokkan lewat id pajak; bila jenis/aturan pajak di transaksinya diubah (id berganti), dicocokkan lewat
 *  transaksi yang sama dengan jenis atau nilai yang sama, supaya pajak yang sudah dibayar tidak kembali terutang. */
export function daftarKewajiban(belanja, setoran) {
  const peta = new Map()
  // Satu pajak tercatat di dua setoran: yang ber-NTPN dipakai
  setoran.forEach((s) => (s.butir || []).forEach((x) => { const l = peta.get(x.id_pajak); if (!l || s.ntpn || !l.setoran.ntpn) peta.set(x.id_pajak, { ...x, setoran: s }) }))
  const hasil = []
  belanja.forEach((b) => {
    if (b.status !== 'lunas') return
    ;(b.pajak || []).forEach((p) => {
      if (!p.nilai) return
      const id = idPajak(b.id, p)
      const cara = p.cara === 'luar' ? 'luar' : (p.cara === 'mitra' || (b.cara === 'siplah' && !p.cara)) ? 'mitra' : p.cara || (/PPN|PPh 22/.test(p.jenis) ? 'pungut' : 'potong')
      const mitra = cara === 'mitra'
      const k = {
        id, id_belanja: b.id, jenis: p.jenis, kunci: p.kunci || slug(p.jenis), cara,
        dasar: p.dasar || 0, tarif: p.tarif, nilai: p.nilai, kotor: p.kotor, nilai_usulan: p.nilai_usulan, nilai_arkas: versiPpn({ ...p, cara })?.arkas ?? p.nilai, kap: p.kap || '', kjs: p.kjs || '', ket: p.ket || '', dasar_hukum: p.dasar_hukum || '',
        tgl_pungut: b.tgl_lunas, bnu: Object.values(b.bnu || {})[0] || '', bnu_terima: p.bnu_terima || '',
        uraian: b.nama_pekerjaan, pihak: b.jenis === 'honor' ? `${(b.penerima || []).length} penerima` : b.rekanan?.nama_usaha || '',
        npwp: b.rekanan?.npwp || '', sumber: b.sumber || 'sibos', cara_pajak: b.cara_pajak || 'potong',
        kode_kegiatan: (b.item || [])[0]?.kode_kegiatan || b.uraian_honor?.kode_kegiatan || '', siplah: b.cara === 'siplah', uraian_pembayaran: b.uraian_pembayaran || '',
        // SIPLah: PPN & PPh 22 dipotong sistem saat pembayaran invoice → tanggal setor = tanggal invoice, bukti = invoice
        bukti_mitra: mitra ? buktiMitra(b) : null, tgl_mitra: mitra ? b.tgl_invoice || b.tgl_lunas : '',
      }
      hasil.push(pasangSetoran(k, peta.get(id)))
    })
  })
  const ada = new Set(hasil.map((p) => p.id))
  const lepas = [...peta.values()].filter((x) => !ada.has(x.id_pajak)).sort((a, b) => !!b.setoran.ntpn - !!a.setoran.ntpn)
  for (const cocok of [(x, p) => x.jenis === p.jenis, (x, p) => Number(x.nilai) === p.nilai]) {
    lepas.forEach((x) => {
      if (x.terpasang) return
      const p = hasil.find((k) => k.id_belanja === x.id_belanja && k.cara !== 'mitra' && !k.id_setoran && cocok(x, k))
      if (p) { pasangSetoran(p, x); x.terpasang = true }
    })
  }
  return hasil.sort((a, b) => String(a.tgl_pungut).localeCompare(String(b.tgl_pungut)))
}
/** Bukti bayar pajak yang dipotong SIPLah: invoice, kuitansi, atau tanda bukti pembayaran mitra */
export const buktiMitra = (b) => ['invoice', 'kwitansi', 'bukti_bayar'].map((k) => b.siplah?.berkas?.[k]).find((x) => x?.tautan || x?.id) || null
/** Lengkapi kewajiban dengan setorannya (x = butir setoran + .setoran) */
function pasangSetoran(k, x) {
  const s = x?.setoran, mitra = k.cara === 'mitra'
  return Object.assign(k, {
    status: mitra || s ? 'disetor' : 'terutang', tgl_setor: mitra ? k.tgl_mitra : s?.tanggal || '', ntpn: s?.ntpn || '', kode_billing: s?.kode_billing || '',
    id_setoran: s?.id || null, id_butir: x?.id_pajak || null, nilai_setor: s ? Number(x.nilai) || 0 : null, berbukti: mitra ? !!k.bukti_mitra : !!(s && (s.ntpn || dokSetoran(s).bukti_bayar?.tautan)),
    no_terima_simakda: s?.no_terima_simakda || '', bnu_setor: s?.bnu_jenis?.[k.jenis] || s?.bnu || '', no_bupot: x?.no_bupot || '',
  })
}
/** Kelompok tampil: belum (belum dibayar) · tanpa_bukti (tercatat disetor, belum ada NTPN/bukti) · lunas · siplah */
export const kelompokPajak = (p) => (p.cara === 'mitra' ? 'siplah' : p.status === 'terutang' ? 'belum' : p.berbukti ? 'lunas' : 'tanpa_bukti')
/** Butir setoran yang pajaknya tidak ada lagi di transaksi mana pun (pajak dihapus dari belanja, atau setoran ganda) */
export function setoranLepas(kewajiban, setoran) {
  const pakai = new Set(kewajiban.filter((p) => p.id_setoran).map((p) => `${p.id_setoran}|${p.id_butir}`))
  return setoran.flatMap((s) => (s.butir || []).filter((x) => !pakai.has(`${s.id}|${x.id_pajak}`)).map((x) => ({
    setoran: s, butir: x, ganda: kewajiban.find((p) => p.id_belanja === x.id_belanja && p.id_setoran && p.id_setoran !== s.id && (p.jenis === x.jenis || p.nilai === Number(x.nilai))) || null,
  })))
}
const tandaPajak = (d) => JSON.stringify((d || []).filter((p) => p.nilai > 0).map((p) => [p.jenis, Math.round(p.nilai)]).sort())
/** Transaksi yang centang pajaknya di Belanja berbeda dengan pajak yang tersimpan (jadi tidak tampil di menu Pajak) */
export const pajakBelumSama = (belanja) => belanja.filter((b) => {
  if (b.pajak_manual) return false
  const dicentang = Object.keys(b.pajak_pilih || {}).length > 0 || Object.keys(b.pajak_nilai || {}).length > 0
  if (!dicentang && (b.sumber === 'migrasi' || b.jenis === 'honor' || b.status !== 'lunas')) return false
  return tandaPajak(pajakTerpilih(b)) !== tandaPajak(b.pajak)
})
/** Pajak hasil centang; BNU penerimaan pajak (Buku Kas) dipertahankan */
export const susunPajak = (b, lama = b.pajak || []) => pajakTerpilih(b).map((p) => { const l = lama.find((x) => (x.kunci || x.jenis) === (p.kunci || p.jenis)); return l?.bnu_terima ? { ...p, bnu_terima: l.bnu_terima } : p })
/** Pajak hasil migrasi/penyesuaian manual → centang + nilai, supaya Belanja dan menu Pajak memakai catatan yang sama.
 *  sisa: pajak yang tidak punya pasangan di daftar centang (tetap disimpan apa adanya). */
export function centangDariManual(f) {
  const k = kandidatPajak({ ...f, item: f.item || [], pajak_pilih: {}, pajak_nilai: {} })
  const pilih = Object.fromEntries(k.map((c) => [c.kunci, false]))
  const nilai = {}, dipakai = new Set(), sisa = []
  ;(f.pajak || []).filter((p) => p.nilai > 0).forEach((p) => {
    const c = k.find((x) => x.kunci === p.kunci && !dipakai.has(x.kunci)) || k.find((x) => x.jenis === p.jenis && !dipakai.has(x.kunci))
    if (!c) { sisa.push(p); return }
    dipakai.add(c.kunci); pilih[c.kunci] = true
    if (Math.round(p.nilai) !== Math.round(c.nilai)) nilai[c.kunci] = Math.round(p.nilai)
  })
  return { pajak_pilih: pilih, pajak_nilai: nilai, sisa }
}

/** Tanggal jatuh tempo setor (PMK 81/2024): PPh tanggal 15 bulan berikutnya; PPN pungut akhir bulan berikutnya */
export function jatuhTempo(p) {
  const d = new Date(`${p.tgl_pungut}T00:00:00`)
  if (isNaN(d)) return ''
  const ppn = p.jenis === 'PPN'
  const t = ppn ? new Date(d.getFullYear(), d.getMonth() + 2, 0) : new Date(d.getFullYear(), d.getMonth() + 1, 15)
  return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`
}
