// Pengurai dokumen pajak (modul murni, tanpa layanan AI): teks PDF atau hasil OCR gambar → data setoran.
//   e-Billing Coretax   → kode billing, nominal, KAP-KJS, masa, uraian
//   Bukti bayar/BPN     → NTPN, kode billing, tanggal bayar, nominal, NTB (aplikasi bank, CMS, Kantor Pos, BPN Coretax)
//   Bukti potong        → nomor bukti potong (BPPU/BP21/BPA…), masa, DPP, tarif, PPh, nama yang dipotong
//   Faktur pajak        → nomor seri faktur, DPP, PPN
// Lalu dicocokkan ke kewajiban pajak terutang di SIBOS.
const BULAN = { jan: 1, feb: 2, mar: 3, apr: 4, mei: 5, may: 5, jun: 6, jul: 7, agu: 8, ags: 8, agt: 8, aug: 8, sep: 9, okt: 10, oct: 10, nov: 11, nop: 11, des: 12, dec: 12 }
const pad = (n) => String(n).padStart(2, '0')
const tglSah = (y, m, d) => (y >= 2015 && y < 2100 && m >= 1 && m <= 12 && d >= 1 && d <= new Date(y, m, 0).getDate() ? `${y}-${pad(m)}-${pad(d)}` : null)

/** "Rp46.847,00" / "46.847" / "46,847.00" → 46847 */
export function uang(s) {
  let t = String(s ?? '').replace(/[^\d.,]/g, '').replace(/[.,]+$/, '')
  if (!t) return 0
  t = t.replace(/[.,]\d{2}$/, '')
  return Number(t.replace(/[.,]/g, '')) || 0
}

/** Semua tanggal di satu baris → ['yyyy-mm-dd'] */
function tanggalDi(baris) {
  const out = []
  const s = String(baris)
  for (const m of s.matchAll(/\b(\d{1,2})[\s/-]+([A-Za-z]{3,9})\.?[\s/-]+(\d{4})\b/g)) { const b = BULAN[m[2].slice(0, 3).toLowerCase()]; const t = b && tglSah(+m[3], b, +m[1]); if (t) out.push(t) }
  for (const m of s.matchAll(/\b(\d{4})[/-](\d{2})[/-](\d{2})\b/g)) { const t = tglSah(+m[1], +m[2], +m[3]); if (t) out.push(t) }
  for (const m of s.matchAll(/\b(\d{2})[/.-](\d{2})[/.-](\d{4})\b/g)) { const t = tglSah(+m[3], +m[2], +m[1]); if (t) out.push(t) }
  return out
}

/** KAP → jenis pajak di SIBOS. 411618 = deposit pajak (jenisnya ditentukan saat pemindahbukuan di Coretax) */
export const KAP_JENIS = { 411121: 'PPh 21', 411122: 'PPh 22', 411124: 'PPh 23', 411128: 'PPh 4(2)', 411211: 'PPN', 411618: 'Deposit' }

/** Masa di e-billing: MMMMYYYY = bulan awal, bulan akhir, tahun ("01122026" = Jan–Des 2026) */
function masaBilling(s) {
  const m = String(s).match(/^(\d{2})(\d{2})(20\d{2})$/)
  if (!m || +m[1] < 1 || +m[1] > 12 || +m[2] < 1 || +m[2] > 12) return null
  return { dari: `${m[3]}-${m[1]}`, sampai: `${m[3]}-${m[2]}` }
}

/** Kandidat NTPN: 16 huruf/angka; spasi/tanda hubung pengelompokan dibuang */
export const rapiNtpn = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '')
const sahNtpn = (s) => /^[A-Z0-9]{16}$/.test(s) && /\d/.test(s) && /[A-Z]/.test(s)

function cariNtpn(baris) {
  for (let i = 0; i < baris.length; i++) {
    const m = baris[i].match(/\bN\s?T\s?P\s?N\b\s*\)?\s*[:.=]?\s*(.*)$/i) || baris[i].match(/Nomor\s+Transaksi\s+Penerimaan\s+Negara\s*(?:\([^)]*\))?\s*[:.=]?\s*(.*)$/i)
    if (!m) continue
    for (const calon of [m[1], baris[i + 1] || '', baris[i + 2] || '']) {
      const tok = String(calon).split(/\s+/).map(rapiNtpn).filter(Boolean)
      const satu = tok.find(sahNtpn)
      if (satu) return satu
      // tercetak berkelompok: "3DB4 B685 0JRH U4TL"
      if (tok.length === 4 && tok.every((t) => t.length === 4) && sahNtpn(tok.join(''))) return tok.join('')
    }
  }
  return ''
}

/** Nilai di belakang label (baris yang sama atau berikutnya) */
function setelahLabel(baris, re, lolos) {
  for (let i = 0; i < baris.length; i++) {
    const m = baris[i].match(re)
    if (!m) continue
    const sisa = baris[i].slice(m.index + m[0].length).replace(/^\s*[:.=]\s*/, '').trim()
    for (const c of [sisa, (baris[i + 1] || '').trim()]) { const v = c && lolos(c); if (v) return v }
  }
  return null
}

/**
 * teks: string atau larik baris. Hasil:
 * { jenis: 'ebilling'|'bukti_bayar'|'bupot'|'faktur'|null, kode_billing, ntpn, ntb, tanggal, nominal, kap, kjs, jenis_pajak, masa, masa_sampai,
 *   uraian, npwp, nama, no_bupot, dpp, tarif, no_faktur, tanpaNtpn }
 */
export function uraiDokumenPajak(teks) {
  const baris = (Array.isArray(teks) ? teks : String(teks || '').split(/\r?\n/)).map((b) => b.replace(/\s*\|\s*/g, ' ').replace(/\s+/g, ' ').trim()).filter(Boolean)
  const semua = baris.join('\n')
  const rapat = semua.replace(/\s+/g, '').toUpperCase()
  const h = { jenis: null, kode_billing: '', ntpn: '', ntb: '', tanggal: '', nominal: 0, kap: '', kjs: '', jenis_pajak: '', masa: '', masa_sampai: '', uraian: '', npwp: '', nama: '', no_bupot: '', dpp: 0, tarif: null, no_faktur: '' }

  /* Bukti potong Coretax: BPPU, BP21, BP26, BPA1/BPA2, BPMP */
  if (/BUKTIPEMOTONGAN/.test(rapat)) {
    h.jenis = 'bupot'
    for (const b of baris) {
      const m = b.match(/^([A-Z0-9]{8,12})\s+(\d{2})-(20\d{2})\b/)
      if (m && /\d/.test(m[1])) { h.no_bupot = m[1]; h.masa = `${m[3]}-${m[2]}`; break }
    }
    const jp = semua.match(/Jenis PPh\s*:?\s*Pasal\s*([\d()\s]+?)(?:\n|$)/i)
    const ps = jp ? jp[1].replace(/\s/g, '') : /BP\s?21|PASAL\s?21/i.test(semua) ? '21' : ''
    h.jenis_pajak = ps.startsWith('4') ? 'PPh 4(2)' : ps ? `PPh ${ps.slice(0, 2)}` : ''
    for (const b of baris) {
      const m = b.match(/\b(\d{2}-\d{3}-\d{2})\b(.*)$/)
      if (!m) continue
      const angka = [...m[2].matchAll(/(?<![\d.,])\d{1,3}(?:\.\d{3})+(?:,\d+)?|(?<![\d.,])\d+(?:[.,]\d+)?(?![\d.,])/g)].map((x) => x[0])
      if (angka.length >= 3) { h.dpp = uang(angka.at(-3)); h.tarif = Number(angka.at(-2).replace(',', '.')); h.nominal = uang(angka.at(-1)) }
      break
    }
    h.nama = (semua.match(/A\.2\s+NAMA\s*:?\s*(.+)/i) || [])[1]?.trim() || ''
    h.npwp = (semua.match(/A\.1\s+NPWP\s*\/?\s*(?:NIK)?\s*:?\s*(\d{15,16})/i) || [])[1] || ''
    h.tanggal = setelahLabel(baris, /C\.4\s+TANGGAL/i, (c) => tanggalDi(c)[0]) || ''
    return h
  }

  /* Faktur pajak */
  if (/FAKTURPAJAK/.test(rapat) && /(NOMORSERIFAKTUR|KODEDANNOMORSERI)/.test(rapat)) {
    h.jenis = 'faktur'
    h.no_faktur = (semua.match(/Seri\s+Faktur\s+Pajak\s*:?\s*([\d.\- ]{16,22})/i) || [])[1]?.replace(/\D/g, '') || ''
    h.jenis_pajak = 'PPN'
    h.nominal = uang((semua.match(/(?:Jumlah|Total)\s+PPN[^\d\n]*([\d.,]+)/i) || [])[1])
    h.dpp = uang((semua.match(/Dasar\s+Pengenaan\s+Pajak[^\d\n]*([\d.,]+)/i) || [])[1])
    h.tanggal = baris.flatMap(tanggalDi).at(-1) || ''
    return h
  }

  /* e-Billing & bukti bayar */
  const digit15 = (c) => (c.replace(/[\s.-]/g, '').match(/(?<!\d)\d{15}(?!\d)/) || [])[0]
  h.kode_billing = setelahLabel(baris, /(?:Kode|ID|No\.?|Nomor)\s*Billing/i, digit15) || setelahLabel(baris, /MPN|Penerimaan\s+Negara/i, digit15) || ''
  h.ntpn = cariNtpn(baris)
  h.ntb = setelahLabel(baris, /\bNT[BP]\b(?!N)/i, (c) => (c.match(/^[A-Z0-9]{6,20}\b/i) || [])[0]) || ''
  h.npwp = setelahLabel(baris, /\bNPWP\b/i, (c) => (c.replace(/[.\s-]/g, '').match(/^\d{15,16}/) || [])[0]) || ''
  h.nama = setelahLabel(baris, /^NAMA\b(?!\s*(?:Wajib|WP))/i, (c) => c) || setelahLabel(baris, /Nama\s+(?:Wajib\s+Pajak|WP|Penyetor)/i, (c) => c) || ''
  const kk = semua.match(/(?<!\d)(411\d{3})\s*[-/ ]\s*(\d{3})(?!\d)(?:\s+(\d{8})(?!\d))?/)
  if (kk) { h.kap = kk[1]; h.kjs = kk[2]; h.jenis_pajak = KAP_JENIS[kk[1]] || ''; const ms = kk[3] && masaBilling(kk[3]); if (ms) { h.masa = ms.dari; h.masa_sampai = ms.sampai } } else {
    h.kap = setelahLabel(baris, /(?:Kode\s+Akun(?:\s+Pajak)?|KAP|MAP)\b/i, (c) => (c.match(/411\d{3}/) || [])[0]) || ''
    h.kjs = setelahLabel(baris, /(?:Kode\s+Jenis\s+Setoran|KJS)\b/i, (c) => (c.match(/(?<!\d)\d{3}(?!\d)/) || [])[0]) || ''
    h.jenis_pajak = KAP_JENIS[h.kap] || ''
  }
  const adaUang = (c) => { const m = c.match(/(?:Rp\.?|IDR)?\s*(\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{2})?|\d{3,})/i); return m ? uang(m[1]) : 0 }
  h.nominal = setelahLabel(baris, /(?:Jumlah\s+Setor(?:an)?|Nominal(?:\s+Setoran)?|Jumlah\s+(?:Bayar|Pembayaran|Tagihan)|Nilai\s+Setoran|Total\s+(?:Bayar|Pembayaran|Setoran))\b/i, adaUang)
    || setelahLabel(baris, /^Total\b|^Jumlah\b(?!\s*Det)/i, adaUang) || setelahLabel(baris, /\bRp\.?\s?(?=\d)/i, adaUang) || 0
  const cetakan = /(GUNAKANKODEBILLING|MASAAKTIF|DETAILBILLING)/.test(rapat) && !h.ntpn
  const berhasil = /(TRANSAKSIBERHASIL|PEMBAYARANBERHASIL|BUKTIPENERIMAANNEGARA|BUKTIPEMBAYARAN|BUKTISETOR|NTPN|NTB)/.test(rapat)
  if (cetakan) {
    h.jenis = 'ebilling'
    h.uraian = setelahLabel(baris, /^URAIAN\s*:?/i, (c) => (/GUNAKAN KODE/i.test(c) ? '' : c)) || ''
    return h
  }
  if (h.ntpn || (berhasil && h.kode_billing)) {
    h.jenis = 'bukti_bayar'
    // Tanggal bayar: berlabel lebih dulu, lalu tanggal pertama yang bukan "tanggal buku/jatuh tempo"
    const lewati = /buku|jatuh|cetak|kedaluwarsa|kadaluarsa|aktif|lahir/i
    h.tanggal = setelahLabel(baris, /(?:Tanggal|Tgl\.?|Waktu)\s*(?:&|dan)?\s*(?:Jam)?\s*(?:Bayar|Pembayaran|Transaksi|Setor)\b/i, (c) => tanggalDi(c)[0])
      || baris.filter((b) => !lewati.test(b)).flatMap(tanggalDi)[0] || baris.flatMap(tanggalDi)[0] || ''
    h.uraian = setelahLabel(baris, /^(?:Uraian|Keterangan|Berita)\s*:?/i, (c) => c) || ''
    h.tanpaNtpn = !h.ntpn
  }
  return h
}

/* ---------------- Pencocokan ke kewajiban pajak ---------------- */
const kata = (s) => new Set(String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').split(' ').filter((x) => x.length > 2 && !/^(biaya|jasa|untuk|dan|yang|pembelian|pembayaran|bayar|sekolah|bulan|dari|pada)$/.test(x)))
export function kemiripan(a, b) {
  const A = kata(a), B = kata(b)
  if (!A.size || !B.size) return 0
  let n = 0
  A.forEach((k) => { if (B.has(k)) n++ })
  return n / Math.min(A.size, B.size)
}

/** Himpunan kewajiban yang jumlahnya tepat `total` (paling banyak 8 butir, dari maks. 24 kandidat) */
function kombinasi(calon, total) {
  const d = calon.slice(0, 24)
  let hasil = null
  const jalan = (i, sisa, ambil) => {
    if (hasil) return
    if (sisa === 0 && ambil.length) { hasil = ambil; return }
    if (i >= d.length || sisa < 0 || ambil.length >= 8) return
    jalan(i + 1, sisa - d[i].nilai, [...ambil, d[i]])
    jalan(i + 1, sisa, ambil)
  }
  jalan(0, total, [])
  return hasil
}

/**
 * dokumen: [{ id, h: hasil uraiDokumenPajak }] · kewajiban: daftarKewajiban · setoran: setoran_pajak yang sudah ada
 * Hasil: [{ kunci, kode_billing, ntpn, tanggal, masa, nominal, jenis_pajak, uraian, dokumen:{ faktur, ebilling, bukti_bayar, bupot }(id), setoran|null,
 *           butir:[kewajiban], cara:'setoran'|'nilai'|'uraian'|'gabungan'|null, catatan:[], no_bupot:{} }]
 */
export function cocokkanDokumen(dokumen, kewajiban = [], setoran = []) {
  const grup = new Map()
  const ke = (k, h) => { if (!grup.has(k)) grup.set(k, { kunci: k, kode_billing: '', ntpn: '', tanggal: '', masa: '', nominal: 0, jenis_pajak: '', uraian: '', dokumen: {}, no_bupot: '', catatan: [] }); const g = grup.get(k); for (const f of ['kode_billing', 'ntpn', 'masa', 'uraian', 'jenis_pajak']) if (!g[f] && h[f]) g[f] = h[f]; return g }
  const utama = dokumen.filter((d) => ['ebilling', 'bukti_bayar'].includes(d.h?.jenis))
  // e-billing dulu agar bukti bayar menempel lewat kode billing yang sama
  // kode billing hasil OCR yang meleset 1–2 angka dari e-billing bernominal sama → pakai kode e-billing (PDF, pasti benar)
  const beda = (a, c) => (a.length === c.length ? [...a].filter((x, i) => x !== c[i]).length : 99)
  const eb = utama.filter((d) => d.h.jenis === 'ebilling')
  utama.filter((d) => d.h.jenis === 'bukti_bayar' && !eb.some((e) => e.h.kode_billing === d.h.kode_billing)).forEach((d) => {
    const e = eb.find((x) => x.h.nominal === d.h.nominal && (!d.h.kode_billing || beda(x.h.kode_billing, d.h.kode_billing) <= 2))
    if (e) d.h.kode_billing = e.h.kode_billing
  })
  ;[...utama].sort((a, b) => (a.h.jenis === 'ebilling' ? 0 : 1) - (b.h.jenis === 'ebilling' ? 0 : 1)).forEach((d) => {
    const g = ke(d.h.kode_billing || d.h.ntpn || d.id, d.h)
    if (g.dokumen[d.h.jenis]) g.catatan.push(`Ada dua ${d.h.jenis === 'ebilling' ? 'e-billing' : 'bukti bayar'} untuk kode billing yang sama; dipakai yang terakhir.`)
    g.dokumen[d.h.jenis] = d.id
    if (d.h.jenis === 'bukti_bayar') { g.tanggal = d.h.tanggal; if (d.h.masa_sampai && d.h.masa !== d.h.masa_sampai) g.masa = '' }
    if (g.nominal && d.h.nominal && g.nominal !== d.h.nominal) g.catatan.push('Nominal e-billing dan bukti bayar berbeda.')
    g.nominal = d.h.nominal || g.nominal
    if (d.h.jenis === 'ebilling' && (d.h.jenis_pajak === 'Deposit' || d.h.masa !== d.h.masa_sampai)) g.masa = ''
  })
  const terpakai = new Set()
  const bisa = kewajiban.filter((p) => p.cara !== 'mitra' && p.status === 'terutang')
  const hasil = [...grup.values()].map((g) => {
    const lama = setoran.find((s) => (g.kode_billing && s.kode_billing === g.kode_billing) || (g.ntpn && s.ntpn === g.ntpn)) || null
    const terkait = lama ? kewajiban.filter((p) => (lama.butir || []).some((x) => x.id_pajak === p.id)) : []
    if (lama && terkait.length) return { ...g, setoran: lama, butir: terkait, cara: 'setoran' }
    // setoran lama yang pajaknya sudah tidak ada (jenis pajak transaksinya berubah) → ditautkan ulang ke kewajiban yang sekarang
    if (lama) g.catatan.push('Setoran ini sudah tercatat, tetapi pajak transaksinya berubah sehingga tautannya lepas. Pilih pajaknya lagi.')
    const milikLama = new Set((lama?.butir || []).map((x) => x.id_belanja))
    const jenis = g.jenis_pajak && g.jenis_pajak !== 'Deposit' ? g.jenis_pajak : ''
    const calon = bisa.filter((p) => !terpakai.has(p.id) && (!jenis || p.jenis === jenis))
    const skor = (p) => (milikLama.has(p.id_belanja) ? 2 : 0) + kemiripan(g.uraian, `${p.uraian} ${p.pihak}`)
    const pas = calon.filter((p) => p.nilai === g.nominal).sort((a, b) => skor(b) - skor(a) || String(b.tgl_pungut).localeCompare(String(a.tgl_pungut)))
    let butir = [], cara = null
    if (pas.length === 1 || (pas.length > 1 && skor(pas[0]) > skor(pas[1]))) { butir = [pas[0]]; cara = 'nilai' } else if (pas.length > 1) { butir = [pas[0]]; cara = 'nilai'; g.catatan.push(`${pas.length} kewajiban bernilai sama — pastikan transaksinya benar.`) } else {
      // satu kode billing untuk beberapa kewajiban: jenis & bulan pungut sama
      for (const k of [...new Set(calon.map((p) => `${p.jenis}|${String(p.tgl_pungut).slice(0, 7)}`))].sort().reverse()) {
        const isi = kombinasi(calon.filter((p) => `${p.jenis}|${String(p.tgl_pungut).slice(0, 7)}` === k), g.nominal)
        if (isi) { butir = isi; cara = 'gabungan'; break }
      }
      if (!cara) {
        const mirip = calon.map((p) => ({ p, s: skor(p) })).filter((x) => x.s >= 0.5).sort((a, b) => b.s - a.s)[0]
        if (mirip) { butir = [mirip.p]; cara = 'uraian'; g.catatan.push('Uraian cocok, tetapi nominalnya berbeda dengan pajak di SIBOS.') }
      }
    }
    butir.forEach((p) => terpakai.add(p.id))
    return { ...g, setoran: lama, lepas: !!lama, butir, cara }
  })
  // Bukti potong & faktur: menempel ke kelompok yang nilai/jenisnya sama
  dokumen.filter((d) => ['bupot', 'faktur'].includes(d.h?.jenis)).forEach((d) => {
    const g = hasil.find((x) => !x.dokumen[d.h.jenis] && x.butir.some((p) => p.nilai === d.h.nominal && (!d.h.jenis_pajak || p.jenis === d.h.jenis_pajak)))
    if (g) { g.dokumen[d.h.jenis] = d.id; if (d.h.no_bupot) g.no_bupot = d.h.no_bupot; return }
    const p = kewajiban.find((x) => x.cara !== 'mitra' && x.nilai === d.h.nominal && (!d.h.jenis_pajak || x.jenis === d.h.jenis_pajak))
    const lama = p?.id_setoran ? setoran.find((s) => s.id === p.id_setoran) : null
    hasil.push({ kunci: d.id, kode_billing: lama?.kode_billing || '', ntpn: lama?.ntpn || '', tanggal: lama?.tanggal || '', masa: d.h.masa || lama?.masa || '', nominal: d.h.nominal, jenis_pajak: d.h.jenis_pajak, uraian: d.h.nama || '', dokumen: { [d.h.jenis]: d.id }, no_bupot: d.h.no_bupot || '', catatan: lama ? [] : ['Belum ada setoran untuk dokumen ini — tambahkan e-billing atau bukti bayarnya.'], setoran: lama, butir: p ? [p] : [], cara: lama ? 'setoran' : null })
  })
  return hasil
}
