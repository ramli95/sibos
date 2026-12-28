// Rekonsiliasi pajak (modul murni): pungutan & setoran per bulan dan jenis pajak menurut
// BKU ARKAS, BKU SIMAKDA, catatan pajak SIBOS, serta setoran lewat bank (MPN) di rekening koran.
import { arusKoran, namaBulan } from './cocok'

const bulanDari = (iso) => String(iso || '').slice(0, 7)
const rp = (n) => 'Rp' + Math.round(Number(n) || 0).toLocaleString('id-ID')

/** Nama jenis pajak yang seragam dari teks uraian/akun ("Terima PPn (11 %)", "Setor PPh Pasal 23 (2%)", "PPh 21") */
export function jenisPajak(teks) {
  const u = String(teks || '').toUpperCase().replace(/\s+/g, ' ')
  if (/\bPPN\b/.test(u)) return 'PPN'
  if (/PPH\s*(PASAL\s*)?4\s*(\(2\)|AYAT\s*\(?2)/.test(u)) return 'PPh 4(2)'
  const m = u.match(/PPH\s*(PASAL\s*)?(21|22|23|26)\b/)
  if (m) return 'PPh ' + m[2]
  if (/DAERAH|PB ?1|RESTORAN|REKLAME/.test(u)) return 'Pajak Daerah'
  return 'Lainnya'
}
const URUT_JENIS = ['PPN', 'PPh 21', 'PPh 22', 'PPh 23', 'PPh 4(2)', 'PPh 26', 'Pajak Daerah', 'Lainnya']
export const SUMBER_PAJAK = {
  arkas: { label: 'BKU ARKAS', ikon: 'BookOpenText', warna: 'text-amber-700 dark:text-amber-300' },
  simakda: { label: 'BKU SIMAKDA', ikon: 'Building2', warna: 'text-emerald-700 dark:text-emerald-300' },
  sibos: { label: 'SIBOS', ikon: 'Receipt', warna: 'text-indigo-700 dark:text-indigo-300' },
  koran: { label: 'Rekening koran', ikon: 'Landmark', warna: 'text-sky-700 dark:text-sky-300' },
}

/** Berbeda dengan ARKAS di luar pembulatan PPN (Rp1 tiap pajak) */
export const bedaPajak = (x, A, a) => x[a] !== A[a] && x[a] - (x.bulat?.[a] || 0) !== A[a]

/**
 * dok: { arkas, simakda, koran } hasil pembaca; sibos: { kewajiban:[…daftarKewajiban], bulan:[yyyy-mm yang tercatat di SIBOS] } | null
 * Hasil: { bulan, jenis, sel:{ 'yyyy-mm|jenis': { arkas:{p,s}, simakda:{p,s}, sibos:{p,s} } }, mpn:[{ tanggal, nilai, cocok:{ arkas:[baris]|null, … } }],
 *          saldo:{ sumber: { bulan: belum disetor kumulatif } }, rincian:[…], temuan:[…], cakup }
 */
export function rekonPajak(dok, sibos = null) {
  const rincian = []
  const tambahR = (sumber, arah, tanggal, jenis, nilai, uraian, ket = '', arkas = nilai) => { if (nilai && tanggal) rincian.push({ sumber, arah, tanggal, bulan: bulanDari(tanggal), jenis, nilai, uraian, ket, bulat: nilai - arkas }) }
  const cakup = { arkas: new Set(), simakda: new Set(), sibos: new Set(sibos?.bulan || []), koran: new Set() }

  // ARKAS: baris Terima/Setor pajak (pajak bunga dipotong bank sendiri → tidak dihitung)
  if (dok.arkas) {
    ;(dok.arkas.baris || []).forEach((b) => {
      if (b.jenis === 'saldo' || !b.tanggal) return
      if (b.jenis !== 'dana') cakup.arkas.add(bulanDari(b.tanggal)) // penerimaan dana saja tidak menandakan BKU bulan itu sudah ada
      if (b.jenis === 'pajak_terima') tambahR('arkas', 'p', b.tanggal, jenisPajak(b.uraian), b.terima, b.uraian, b.bukti || '')
      if (b.jenis === 'pajak_setor') tambahR('arkas', 's', b.tanggal, jenisPajak(b.uraian), b.keluar, b.uraian, b.bukti || '')
    })
  }
  // SIMAKDA: akun "Terima …" / "Setor …" pada tiap nota
  if (dok.simakda) {
    ;(dok.simakda.nota || []).forEach((n) => {
      if (!n.tanggal) return
      if (n.jenis !== 'dana') cakup.simakda.add(bulanDari(n.tanggal))
      n.baris.forEach((x) => {
        if (/^terima/i.test(x.akun)) tambahR('simakda', 'p', n.tanggal, jenisPajak(x.akun), x.terima, n.uraian, `No. ${n.no}`)
        if (/^setor/i.test(x.akun)) tambahR('simakda', 's', n.tanggal, jenisPajak(x.akun), x.keluar, n.uraian, `No. ${n.no}`)
      })
    })
  }
  // SIBOS: kewajiban pajak dari belanja lunas (pungut = tanggal lunas, setor = tanggal setoran / invoice SIPLah)
  ;(sibos?.kewajiban || []).forEach((p) => {
    const jn = jenisPajak(p.jenis)
    tambahR('sibos', 'p', p.tgl_pungut, jn, p.nilai, p.uraian, p.bnu || '', p.nilai_arkas)
    if (p.status === 'disetor') tambahR('sibos', 's', p.tgl_setor || p.tgl_pungut, jn, p.nilai, p.uraian, p.cara === 'mitra' ? 'dipotong SIPLah' : p.ntpn ? `NTPN ${p.ntpn}` : '', p.nilai_arkas)
  })

  // Setoran lewat bank (billing/MPN di rekening koran) → dicari baris "Setor" senilai (±7 hari; boleh gabungan beberapa baris di tanggal sama)
  const mpn = []
  if (dok.koran) {
    arusKoran(dok.koran).forEach((k) => {
      cakup.koran.add(bulanDari(k.tanggal))
      if (k.jenis === 'pajak' && k.arah === 'D') mpn.push({ tanggal: k.tanggal, bulan: bulanDari(k.tanggal), nilai: k.nilai, uraian: k.uraian, cocok: {} })
    })
  }
  const hari = (a, b) => Math.abs(Math.round((Date.parse(a) - Date.parse(b)) / 86400000))
  for (const sumber of ['arkas', 'simakda', 'sibos']) {
    const pakai = new Set()
    const setor = rincian.filter((x) => x.sumber === sumber && x.arah === 's')
    mpn.forEach((m) => {
      if (!cakup[sumber].has(m.bulan)) return
      const satu = setor.filter((x) => !pakai.has(x) && Math.abs(x.nilai - m.nilai) <= (x.jenis === 'PPN' ? 1 : 0) && hari(x.tanggal, m.tanggal) <= 7).sort((x, y) => Math.abs(x.nilai - m.nilai) - Math.abs(y.nilai - m.nilai) || hari(x.tanggal, m.tanggal) - hari(y.tanggal, m.tanggal))[0]
      if (satu) { pakai.add(satu); m.cocok[sumber] = [satu]; return }
      const tgl = setor.filter((x) => !pakai.has(x) && hari(x.tanggal, m.tanggal) <= 3 && x.nilai < m.nilai).slice(0, 12)
      for (let mask = 1; mask < 1 << tgl.length; mask++) {
        const pilih = tgl.filter((_, i) => mask & (1 << i))
        if (pilih.length > 1 && pilih.length <= 6 && pilih.reduce((t, x) => t + x.nilai, 0) === m.nilai) { pilih.forEach((x) => pakai.add(x)); m.cocok[sumber] = pilih; return }
      }
      m.cocok[sumber] = null
    })
  }

  const bulan = [...new Set([...rincian.map((x) => x.bulan), ...mpn.map((m) => m.bulan)])].filter((b) => cakup.arkas.has(b) || cakup.simakda.has(b) || cakup.sibos.has(b)).sort()
  const jenis = URUT_JENIS.filter((j) => rincian.some((x) => x.jenis === j))
  const sel = {}
  rincian.forEach((x) => {
    const k = `${x.bulan}|${x.jenis}`
    sel[k] = sel[k] || {}
    const s = (sel[k][x.sumber] = sel[k][x.sumber] || { p: 0, s: 0 })
    s[x.arah] += x.nilai
    if (x.bulat) { s.bulat ||= { p: 0, s: 0 }; s.bulat[x.arah] += x.bulat } // selisih Rp1 per PPN karena ARKAS membuang koma
  })
  const ambil = (b, j, sumber) => sel[`${b}|${j}`]?.[sumber] || { p: 0, s: 0 }

  // saldo pajak belum disetor (kumulatif) per sumber per akhir bulan
  const saldo = {}
  for (const sumber of ['arkas', 'simakda', 'sibos']) {
    let t = 0
    saldo[sumber] = {}
    bulan.forEach((b) => { jenis.forEach((j) => { const v = ambil(b, j, sumber); t += v.p - v.s }); saldo[sumber][b] = cakup[sumber].has(b) ? t : null })
  }

  // temuan
  const temuan = []
  const T = (t) => temuan.push({ tingkat: 'periksa', ...t })
  const ada = (s, b) => cakup[s].has(b)
  bulan.forEach((b) => {
    jenis.forEach((j) => {
      const A = ambil(b, j, 'arkas'), S = ambil(b, j, 'simakda'), B = ambil(b, j, 'sibos')
      if (ada('arkas', b) && ada('simakda', b) && (A.p !== S.p || A.s !== S.s)) T({ tingkat: 'penting', bulan: b, jenis: j, banding: 'arkas-simakda', nilai: (S.p - S.s) - (A.p - A.s),
        pesan: `${j} ${namaBulan(b)}: ARKAS pungut ${rp(A.p)} / setor ${rp(A.s)}, SIMAKDA pungut ${rp(S.p)} / setor ${rp(S.s)}.`, saran: 'Samakan pencatatan pajak SIMAKDA dengan BKU ARKAS (jenis, nilai & tanggal).' })
      if (ada('sibos', b) && ada('arkas', b) && (bedaPajak(B, A, 'p') || bedaPajak(B, A, 's'))) T({ bulan: b, jenis: j, banding: 'arkas-sibos', nilai: (B.p - B.s) - (A.p - A.s),
        pesan: `${j} ${namaBulan(b)}: SIBOS pungut ${rp(B.p)} / setor ${rp(B.s)}, ARKAS pungut ${rp(A.p)} / setor ${rp(A.s)}.`, saran: B.p > A.p ? 'Ada pajak di SIBOS yang belum dicatat di ARKAS — cek bukti belanja bulan ini.' : 'Ada pajak di ARKAS yang belum dicatat di SIBOS — lengkapi data pajak pada belanja/setoran SIBOS.' })
    })
    for (const sumber of ['arkas', 'simakda']) {
      const lepas = mpn.filter((m) => m.bulan === b && m.cocok[sumber] === null)
      if (lepas.length) T({ tingkat: 'penting', bulan: b, jenis: 'Setor via bank', banding: `koran-${sumber}`, nilai: lepas.reduce((t, m) => t + m.nilai, 0),
        pesan: `${lepas.length} pembayaran pajak lewat bank (MPN) ${namaBulan(b)} tidak ditemukan "Setor" senilai di ${SUMBER_PAJAK[sumber].label}: ${lepas.map((m) => `${m.tanggal.slice(8, 10)}-${m.tanggal.slice(5, 7)} ${rp(m.nilai)}`).join(', ')}.`,
        saran: `Catat "Setor Pajak" (jenis & nilai sesuai bukti setor/NTPN) di ${SUMBER_PAJAK[sumber].label} pada tanggal bayar di bank.` })
    }
  })
  for (const s of ['arkas', 'simakda']) {
    const akhir = [...bulan].reverse().find((b) => saldo[s][b] != null)
    if (akhir && saldo[s][akhir] > 0) T({ tingkat: 'info', bulan: akhir, jenis: 'Saldo', banding: s, nilai: saldo[s][akhir], pesan: `${SUMBER_PAJAK[s].label}: pajak yang dipungut tetapi belum disetor s.d. ${namaBulan(akhir)} ${rp(saldo[s][akhir])}.`, saran: 'Pastikan sudah disetor sebelum jatuh tempo dan dicatat "Setor Pajak".' })
    if (akhir && saldo[s][akhir] < 0) T({ tingkat: 'penting', bulan: akhir, jenis: 'Saldo', banding: s, nilai: saldo[s][akhir], pesan: `${SUMBER_PAJAK[s].label}: setoran pajak lebih besar daripada pungutan s.d. ${namaBulan(akhir)} (${rp(saldo[s][akhir])}).`, saran: 'Periksa setoran ganda atau pungutan yang belum dicatat.' })
  }
  const urut = { penting: 0, periksa: 1, info: 2 }
  temuan.sort((a, b) => urut[a.tingkat] - urut[b.tingkat] || a.bulan.localeCompare(b.bulan))
  rincian.sort((a, b) => a.tanggal.localeCompare(b.tanggal))
  return { bulan, jenis, sel, mpn, saldo, rincian, temuan, cakup: Object.fromEntries(Object.entries(cakup).map(([k, v]) => [k, [...v].sort()])), ambil }
}
