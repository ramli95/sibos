// Pembaca dokumen rekonsiliasi (modul murni, bekerja pada item teks PDF: { s, x, y, w, h } per halaman).
// - BKU ARKAS (Buku Kas Umum Tahunan/Bulanan dari ARKAS)
// - BKU SIMAKDA (Buku Kas Umum SIMAKDA)
// - Jurnal / catatan manual bendahara (ekspor PDF Google Sheets: Lunas Bayar, Tanggal, Rekening, No. Bukti, …)
// Rekening koran memakai koran.js; RKAS memakai arkas.js.

const BULAN_ID = { januari: 1, februari: 2, maret: 3, april: 4, mei: 5, juni: 6, juli: 7, agustus: 8, september: 9, oktober: 10, november: 11, desember: 12 }
const pad = (n) => String(n).padStart(2, '0')

/** "1.234.567" / "1.234.567,00" / "Rp1.234.567,00" / "0" → 1234567 */
export function angkaId(s) {
  const t = String(s ?? '').replace(/Rp\s?/i, '').trim()
  if (!t) return 0
  const neg = /^-|^\(.*\)$/.test(t)
  const [bulat] = t.replace(/[()-]/g, '').split(',')
  return (neg ? -1 : 1) * (Number(bulat.replace(/\./g, '')) || 0)
}
const RE_UANG = /^-?(Rp\s?)?\d{1,3}(\.\d{3})*(,\d{2})?$/
const uangKah = (s) => RE_UANG.test(String(s).trim())

/** "21-01-2026" → "2026-01-21" */
const tglStrip = (s) => { const m = String(s).match(/^(\d{2})-(\d{2})-(\d{4})$/); return m ? `${m[3]}-${m[2]}-${m[1]}` : null }
/** "21 Januari 2026" → "2026-01-21" */
const tglKata = (s) => { const m = String(s).trim().match(/^(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})$/); const b = m && BULAN_ID[m[2].toLowerCase()]; return b ? `${m[3]}-${pad(b)}-${pad(m[1])}` : null }

/** Item teks berisi beberapa kata/angka dipecah per token dengan perkiraan posisi x */
function pecahItem(it) {
  const bagian = it.s.trim().split(/\s{1,}/)
  if (bagian.length === 1) return [{ ...it, s: it.s.trim(), x2: it.x + it.w }]
  const n = it.s.trim().length
  let pos = 0
  return bagian.map((k) => { const x = it.x + (pos / n) * it.w; pos += k.length + 1; const w = (k.length / n) * it.w; return { ...it, s: k, x, w, x2: x + w } })
}

/** Kelompokkan item menjadi baris (y sama), urut atas → bawah, kiri → kanan */
function barisDari(items, toleransi = 2) {
  const urut = [...items].filter((it) => it.s && it.s.trim()).sort((a, b) => b.y - a.y || a.x - b.x)
  const baris = []
  for (const it of urut) {
    const b = baris.find((r) => Math.abs(r.y - it.y) <= toleransi)
    if (b) b.isi.push(it); else baris.push({ y: it.y, isi: [it] })
  }
  baris.forEach((r) => { r.isi.sort((a, b) => a.x - b.x); r.teks = r.isi.map((i) => i.s.trim()).join(' ') })
  return baris.sort((a, b) => b.y - a.y)
}

/** Teks baris per halaman (untuk pembaca berbasis baris, mis. rekening koran) */
export const teksBaris = (halaman) => halaman.flatMap((h) => barisDari(h.items).map((r) => r.teks))

/* ====================================================================== */
/* BKU ARKAS                                                              */
/* ====================================================================== */
const RE_TGL_STRIP = /^\d{2}-\d{2}-\d{4}$/
const RE_KEG = /^\d{2}\.\d{2}\.\d{2}\.?$/
const RE_REK1 = /^\d\.\d\.\d{2}\.\d{2}\.\d{2}\.\d{2}$/
const RE_BUKTI = /^(BNU|BBU|BPU|BKU|BBK|BPN|BNK|BTU|BTK)\d+$/i
const RE_KAKI_ARKAS = /^(BKU\s+\S+\s+\d{4}\s*-\s*NPSN|BKU Tahun|BKU Bulan|Halaman\s+\d+|Kertas Kerja)|NPSN\s*:.*Halaman\s+\d+/i

/**
 * halaman: [{ w, h, items }]. Hasil: { jenis:'arkas', sumber_dana, periode, baris:[{ tanggal, kegiatan, rekening, bukti, uraian, terima, keluar, saldo, hal }],
 *   saldo_akhir, saldo_bank, saldo_tunai, total:{terima, keluar}, peringatan:[] }
 */
export function bacaBkuArkas(halaman) {
  const baris = []
  const peringatan = []
  const semuaTeks = halaman.map((h) => barisDari(h.items).map((r) => r.teks).join('\n')).join('\n')
  halaman.forEach((hal, ih) => {
    const items = hal.items.filter((it) => it.h <= 14 && it.s.trim()).flatMap(pecahItem)
    const lebar = hal.w || 842
    const jangkar = items.filter((it) => RE_TGL_STRIP.test(it.s) && it.x < lebar * 0.12).sort((a, b) => b.y - a.y)
    if (!jangkar.length) return
    // buang baris judul/nomor kolom/kaki halaman
    const garisBuang = barisDari(items).filter((r) => /URAIAN|PENERIMAAN|PENGELUARAN|KEGIATAN|REKENING/.test(r.teks) || /^1 2 3 4 5 6 7 8$/.test(r.teks) || RE_KAKI_ARKAS.test(r.teks) || /^Jumlah\b/.test(r.teks)).map((r) => r.y)
    const kelompok = jangkar.map((j) => ({ j, isi: [] }))
    for (const it of items) {
      if (jangkar.includes(it)) continue
      if (garisBuang.some((y) => Math.abs(y - it.y) <= 2)) continue
      let terdekat = null, jarak = Infinity
      for (const k of kelompok) { const d = Math.abs(k.j.y - it.y); if (d < jarak) { jarak = d; terdekat = k } }
      if (terdekat && jarak <= 22) terdekat.isi.push(it)
    }
    for (const { j, isi } of kelompok) {
      const sebaris = isi.filter((it) => Math.abs(it.y - j.y) <= 2)
      const uang = sebaris.filter((it) => uangKah(it.s) && it.x2 > lebar * 0.68).sort((a, b) => a.x - b.x)
      if (uang.length < 3) { peringatan.push(`Hal. ${ih + 1}: baris ${j.s} tidak terbaca lengkap (kolom uang).`); continue }
      const [terima, keluar, saldo] = uang.slice(-3).map((u) => angkaId(u.s))
      const pakai = new Set(uang.slice(-3))
      const keg = isi.find((it) => RE_KEG.test(it.s))
      const rek1 = isi.find((it) => RE_REK1.test(it.s))
      const rek2 = rek1 && isi.find((it) => /^\d{2,4}$/.test(it.s) && Math.abs(it.x - rek1.x) < 50 && it !== rek1 && !pakai.has(it))
      const bukti = isi.find((it) => RE_BUKTI.test(it.s))
      ;[keg, rek1, rek2, bukti].forEach((x) => x && pakai.add(x))
      const uraian = isi.filter((it) => !pakai.has(it) && it.x > (bukti ? bukti.x2 : lebar * 0.2) && it.x2 <= lebar * 0.7)
        .sort((a, b) => b.y - a.y || a.x - b.x).map((it) => it.s).join(' ').replace(/\s+/g, ' ').trim()
      baris.push({
        tanggal: tglStrip(j.s), kegiatan: keg ? keg.s.replace(/\.$/, '') : '', rekening: rek1 ? rek1.s + (rek2 ? rek2.s : '') : '',
        bukti: bukti ? bukti.s.toUpperCase() : '', uraian, terima, keluar, saldo, hal: ih + 1,
      })
    }
  })
  // Pemeriksaan saldo berjalan
  let prev = null
  baris.forEach((b, i) => {
    if (prev != null && prev + b.terima - b.keluar !== b.saldo) peringatan.push(`${b.tanggal} ${b.bukti || ''} "${b.uraian.slice(0, 40)}": saldo ${b.saldo.toLocaleString('id-ID')} ≠ saldo sebelumnya ${prev.toLocaleString('id-ID')} + ${b.terima.toLocaleString('id-ID')} − ${b.keluar.toLocaleString('id-ID')}.`)
    prev = b.saldo
    b.no = i + 1
    b.jenis = jenisBarisArkas(b)
  })
  const ambil = (re) => { const m = semuaTeks.match(re); return m ? angkaId(m[1]) : null }
  const mb = semuaTeks.match(/BULAN\s*:\s*([A-Za-z]+)\s+TAHUN\s*:\s*(\d{4})/i)
  return {
    jenis: 'arkas', baris, peringatan,
    bulan_cetak: mb && BULAN_ID[mb[1].toLowerCase()] ? `${mb[2]}-${pad(BULAN_ID[mb[1].toLowerCase()])}` : null,
    sumber_dana: (semuaTeks.match(/Sumber Dana\s*:\s*(.+)/) || [])[1]?.trim() || '',
    draft: /\bDraft\b/.test(halaman.map((h) => h.items.filter((i) => i.h > 14).map((i) => i.s).join(' ')).join(' ')),
    saldo_akhir: ambil(/Saldo Buku Kas Umum\s*:\s*Rp\.?\s*([\d.]+)/) ?? baris.at(-1)?.saldo ?? 0,
    saldo_bank: ambil(/-\s*Saldo Bank\s*:\s*Rp\.?\s*([\d.]+)/),
    saldo_tunai: ambil(/-\s*Saldo Kas Tunai\s*:\s*Rp\.?\s*([\d.]+)/),
    total: { terima: baris.reduce((s, b) => s + b.terima, 0), keluar: baris.reduce((s, b) => s + b.keluar, 0) },
    ttd: nipDari(semuaTeks),
  }
}

/** NIP yang tertulis di kolom tanda tangan (urutan kemunculan) */
function nipDari(teks) {
  return [...String(teks).matchAll(/NIP\.?\s*:?\s*(\d{18})/gi)].map((m) => m[1])
}

/** Jenis baris ARKAS: dana | belanja | admin | pajak_terima | pajak_setor | bunga | pajak_bunga | saldo | tunai */
export function jenisBarisArkas(b) {
  const u = b.uraian.toLowerCase()
  if (/^saldo (bank|tunai)/.test(u)) return 'saldo'
  if (/^terima dana|dana bos/.test(u) && b.terima) return 'dana'
  if (/^bunga bank/.test(u)) return 'bunga'
  if (/^pajak bunga/.test(u)) return 'pajak_bunga'
  if (/^terima (ppn|pph|pajak)/.test(u)) return 'pajak_terima'
  if (/^setor (ppn|pph|pajak)/.test(u)) return 'pajak_setor'
  if (/tarik tunai|pergeseran|setor tunai|ambil tunai/.test(u)) return 'tunai'
  if (/admin(istrasi)? (transfer )?bank/.test(u)) return 'admin'
  return b.terima && !b.keluar ? 'terima_lain' : 'belanja'
}

/* ====================================================================== */
/* BKU SIMAKDA                                                            */
/* ====================================================================== */
/**
 * Hasil: { jenis:'simakda', periode, nota:[{ no, tanggal, bukti, uraian, baris:[{ akun, terima, keluar, saldo }], terima, keluar }], saldo_akhir, peringatan }
 */
export function bacaBkuSimakda(halaman) {
  const nota = []
  const peringatan = []
  let prev = null
  let saldoAwal = null
  let selesai = false
  const semuaTeks = halaman.map((h) => barisDari(h.items).map((r) => r.teks).join('\n')).join('\n')
  halaman.forEach((hal, ih) => {
    const items = hal.items.flatMap(pecahItem)
    const lebar = hal.w || 595
    const rows = barisDari(items, 2.5)
    const kolT = rows.flatMap((r) => r.isi).find((i) => /^Penerimaan$/i.test(i.s))
    const kolK = rows.flatMap((r) => r.isi).find((i) => /^Pengeluaran$/i.test(i.s))
    let aktif = nota.at(-1) || null
    let akunTerakhir = null
    for (const r of rows) {
      if (selesai || /^Jumlah (Periode|Sampai|s\/d)|^Sisa Kas/i.test(r.teks)) { selesai = true; continue }
      if (/^(Nomor Tanggal|BUKU KAS UMUM|PERIODE|TAHUN ANGGARAN|Nama Sekolah|Kecamatan|Kota|Provinsi|Halaman)/i.test(r.teks) || /^1 2 3 4 5 6 7$/.test(r.teks)) continue
      if (/^Saldo Awal/i.test(r.teks)) continue
      if (/Saldo Bulan/i.test(r.teks) || /^Lalu$/.test(r.teks)) {
        const u = r.isi.filter((i) => uangKah(i.s)); if (u.length) { const v = angkaId(u.at(-1).s); if (prev == null) { prev = v; saldoAwal = v } }
        continue
      }
      const [a, b] = r.isi
      const mulaiNota = a && /^\d+$/.test(a.s) && a.x < lebar * 0.1 && b && RE_TGL_STRIP.test(b.s)
      if (mulaiNota) {
        aktif = { no: Number(a.s), tanggal: tglStrip(b.s), bukti: '', uraian: '', baris: [], hal: ih + 1 }
        nota.push(aktif)
        akunTerakhir = null
        r.isi = r.isi.slice(2)
      }
      if (!aktif) continue
      const uang = r.isi.filter((i) => uangKah(i.s) && i.x > lebar * 0.55)
      const teks = r.isi.filter((i) => !uang.includes(i)).map((i) => i.s).join(' ').trim()
      if (uang.length >= 2) {
        const saldo = angkaId(uang.at(-1).s)
        const nilai = angkaId(uang.at(-2).s)
        let terima = 0, keluar = 0
        if (prev != null && prev + nilai === saldo) terima = nilai
        else if (prev != null && prev - nilai === saldo) keluar = nilai
        else {
          // dari posisi kolom
          const x2 = uang.at(-2).x2
          if (kolT && kolK && Math.abs(x2 - (kolT.x + kolT.w)) < Math.abs(x2 - (kolK.x + kolK.w))) terima = nilai; else keluar = nilai
          if (prev != null) peringatan.push(`SIMAKDA ${aktif.tanggal} no. ${aktif.no}: saldo ${saldo.toLocaleString('id-ID')} tidak sesuai saldo sebelumnya ${prev.toLocaleString('id-ID')} ± ${nilai.toLocaleString('id-ID')}.`)
        }
        akunTerakhir = { akun: teks, terima, keluar, saldo }
        aktif.baris.push(akunTerakhir)
        prev = saldo
      } else if (teks) {
        if (akunTerakhir) akunTerakhir.akun = `${akunTerakhir.akun} ${teks}`.trim()
        else aktif.uraian = `${aktif.uraian} ${teks}`.trim()
      }
    }
  })
  nota.forEach((n) => {
    n.terima = n.baris.reduce((s, b) => s + b.terima, 0)
    n.keluar = n.baris.reduce((s, b) => s + b.keluar, 0)
    n.jenis = jenisNotaSimakda(n)
    n.saldo = n.baris.at(-1)?.saldo ?? null
  })
  const m = semuaTeks.match(/PERIODE\s*:\s*(.+)/i)
  const ambil = (re) => { const x = semuaTeks.match(re); return x ? angkaId(x[1]) : null }
  const bs = m && BULAN_ID[m[1].trim().toLowerCase()]
  const thn = (semuaTeks.match(/TAHUN ANGGARAN\s*(\d{4})/i) || [])[1] || nota[0]?.tanggal?.slice(0, 4)
  return {
    jenis: 'simakda', nota, saldo_awal: saldoAwal ?? 0, bulan_cetak: bs && thn ? `${thn}-${pad(bs)}` : null, saldo_akhir: nota.at(-1)?.saldo ?? saldoAwal ?? 0, periode: m ? m[1].trim() : '', peringatan,
    saldo_bank: ambil(/Saldo Bank\s+Rp\.?\s*([\d.]+,\d{2})/i), saldo_pajak: ambil(/Saldo Pajak\s+Rp\.?\s*([\d.]+,\d{2})/i), saldo_tunai: ambil(/Tunai\s+Rp\.?\s*([\d.]+,\d{2})/i),
    ttd: nipDari(semuaTeks),
  }
}

/** Jenis nota SIMAKDA: dana | belanja | pajak_setor | lain */
export function jenisNotaSimakda(n) {
  if (n.baris.every((b) => /^setor/i.test(b.akun))) return 'pajak_setor'
  if (n.terima && !n.keluar && /dana|bos|pendapatan/i.test(n.uraian + ' ' + n.baris.map((b) => b.akun).join(' '))) return 'dana'
  if (n.baris.some((b) => /^belanja/i.test(b.akun))) return 'belanja'
  return 'lain'
}
/** Bagian belanja (tanpa pajak) dari nota SIMAKDA */
export const belanjaNota = (n) => n.baris.filter((b) => /^belanja/i.test(b.akun)).reduce((s, b) => s + b.keluar, 0)

/* ====================================================================== */
/* Jurnal / catatan manual (Google Sheets)                                */
/* ====================================================================== */
const RE_TGL_KATA = /^\d{1,2}\s+(Januari|Februari|Maret|April|Mei|Juni|Juli|Agustus|September|Oktober|November|Desember)\s+\d{4}$/i
const KATEGORI = /^(Operasional|Aset Tetap|Alat Mesin|Alat dan Mesin|Modal|Barang Jasa)$/i

const TGL = '\\d{1,2}\\s+(?:Januari|Februari|Maret|April|Mei|Juni|Juli|Agustus|September|Oktober|November|Desember)\\s+\\d{4}'
const RE_SEL_DEPAN = new RegExp(`^(${TGL}|(?:BNU|BBU|BPU)\\d+|\\d{1,4}(?=\\s+${TGL})|(?:Operasional|Aset Tetap(?: Lain(?:nya)?)?|Alat(?: dan)? Mesin|Modal|Barang Jasa)(?=\\s+(?:BNU|BBU|BPU)\\d))(?=\\s|$)`, 'i')
/** Cetakan PDF lewat browser kadang menyatukan beberapa kolom menjadi satu teks ("BNU12 Biaya …", "9 September 2026 9 September 2026") → dipisah lagi */
function pisahKolom(it) {
  const s = it.s, bagian = []
  let sisa = s, pos = 0
  for (let m = sisa.match(RE_SEL_DEPAN); m; m = sisa.match(RE_SEL_DEPAN)) {
    bagian.push([m[1], pos])
    const lompat = m[1].length + (sisa.slice(m[1].length).match(/^\s*/)[0].length)
    pos += lompat; sisa = sisa.slice(lompat)
  }
  const uang = sisa.match(/(?:^|\s)(Rp[\d.]+(?:,\d{2})?(?:\s+Rp[\d.]+(?:,\d{2})?)+)(\s.*)?$/)
  const teks = uang ? sisa.slice(0, uang.index).trimEnd() : sisa
  if (teks) bagian.push([teks, pos])
  if (uang) {
    let p = pos + sisa.indexOf(uang[1], uang.index)
    uang[1].split(/(\s+)/).forEach((x) => { if (x.trim()) bagian.push([x, p]); p += x.length })
    if (uang[2]?.trim()) bagian.push([uang[2].trim(), s.length - uang[2].trimStart().length])
  }
  if (bagian.length < 2) return [it]
  return bagian.map(([t, p]) => { const x = it.x + (p / s.length) * it.w, w = (t.length / s.length) * it.w; return { ...it, s: t, x, w, x2: x + w } })
}

/**
 * Hasil: { jenis:'jurnal', baris:[{ no, lunas, tanggal, kategori, bukti, uraian, masuk, keluar, saldo, pajak:{ppn,pph21,pph23}, ket }], saldo_akhir, peringatan }
 */
export function bacaJurnal(halaman) {
  const baris = []
  const peringatan = []
  halaman.forEach((hal, ih) => {
    const items = hal.items.filter((it) => it.s.trim()).map((it) => ({ ...it, s: it.s.trim(), x2: it.x + it.w }))
    const isi = items.flatMap(pisahKolom)
    const rows = barisDari(isi, 1.5)
    const judul = rows.find((r) => /Pemasukan/.test(r.teks) && /Pengeluaran/.test(r.teks))
    const xKeg = judul?.isi.find((i) => /^Kegiatan$/.test(i.s))?.x ?? null
    const yJudul = judul ? judul.y : Infinity
    const jangkar = rows.filter((r) => r.y < yJudul - 8 && r.isi.filter((i) => /^Rp[\d.]+(,\d{2})?$/.test(i.s)).length >= 3)
    const sisa = rows.filter((r) => r.y < yJudul - 8 && !jangkar.includes(r))
    const kelompok = jangkar.map((j) => ({ j, lain: [] }))
    // uraian 2–3 baris: jarak antarbaris mengikuti besar huruf cetakannya
    const huruf = isi.map((i) => i.h || 0).sort((a, b) => a - b)[Math.floor(isi.length / 2)] || 0
    const batasBaris = Math.max(7, huruf * 2.6)
    for (const r of sisa) {
      let terdekat = null, jarak = Infinity
      for (const k of kelompok) { const d = Math.abs(k.j.y - r.y); if (d < jarak) { jarak = d; terdekat = k } }
      if (terdekat && jarak <= batasBaris) terdekat.lain.push(r)
    }
    for (const { j, lain } of kelompok) {
      const uang = j.isi.filter((i) => /^Rp[\d.]+(,\d{2})?$/.test(i.s))
      const [masuk, keluar, saldo] = uang.slice(0, 3).map((u) => angkaId(u.s))
      const tgl = j.isi.filter((i) => RE_TGL_KATA.test(i.s))
      const no = j.isi.find((i) => /^\d+$/.test(i.s) && (!tgl[0] || i.x < tgl[0].x))
      const kat = j.isi.find((i) => KATEGORI.test(i.s))
      const bukti = j.isi.find((i) => /^BNU\d+$|^BBU\d+$|^BPU\d+$/i.test(i.s))
      const batasKiri = (bukti || kat || tgl.at(-1))?.x2 ?? (xKeg != null ? xKeg - 140 : 280)
      const batasKanan = uang[0]?.x ?? 600
      const potong = [...lain, j].sort((a, b) => b.y - a.y).flatMap((r) => r.isi.filter((i) => i.x >= batasKiri - 1 && i.x < batasKanan - 1 && !uang.includes(i) && i !== bukti && !RE_TGL_KATA.test(i.s) && i !== kat))
      const uraian = potong.map((i) => i.s).join(' ').replace(/\s+/g, ' ').trim()
      const ekor = j.isi.filter((i) => i.x > (uang[2]?.x2 ?? 9999))
      baris.push({
        no: no ? Number(no.s) : null, lunas: tgl[0] ? tglKata(tgl[0].s) : null, tanggal: tgl[1] ? tglKata(tgl[1].s) : tgl[0] ? tglKata(tgl[0].s) : null,
        kategori: kat?.s || '', bukti: bukti ? bukti.s.toUpperCase() : '', uraian, masuk, keluar, saldo,
        ket: ekor.map((i) => i.s).join(' '), hal: ih + 1,
      })
    }
  })
  const tanpaTgl = baris.filter((b) => !b.lunas && !b.tanggal)
  if (tanpaTgl.length) peringatan.push(`${tanpaTgl.length} baris tanggalnya tidak terbaca, jadi belum ikut dicocokkan: ${tanpaTgl.slice(0, 5).map((b) => b.bukti || `no. ${b.no ?? '-'}`).join(', ')}${tanpaTgl.length > 5 ? ', …' : ''}.`)
  let prev = null
  baris.forEach((b) => {
    if (prev != null && prev + b.masuk - b.keluar !== b.saldo) peringatan.push(`Catatan ${b.lunas} ${b.bukti}: saldo ${b.saldo.toLocaleString('id-ID')} ≠ saldo sebelumnya ${prev.toLocaleString('id-ID')} + ${b.masuk.toLocaleString('id-ID')} − ${b.keluar.toLocaleString('id-ID')}.`)
    prev = b.saldo
  })
  return { jenis: 'jurnal', baris, saldo_akhir: baris.at(-1)?.saldo ?? 0, peringatan }
}

/** Nomor bukti dinormalkan: "BNU01" / "BNU1" / "bnu 001" → "BNU1" */
export const normalBukti = (s) => { const m = String(s || '').toUpperCase().replace(/\s+/g, '').match(/^([A-Z]+)0*(\d+)$/); return m ? m[1] + m[2] : String(s || '').toUpperCase() }

/* ====================================================================== */
/* Rekapitulasi Pembelian Barang Milik Daerah (BMD, SIMAKDA)              */
/* ====================================================================== */
/** "1,250,000.00" (format SIMAKDA) atau "1.250.000,00" → 1250000 */
export function angkaCampur(s) {
  const t = String(s ?? '').trim()
  if (/^\d{1,3}(,\d{3})*(\.\d{2})?$/.test(t)) return Math.round(Number(t.replace(/,/g, '')))
  return angkaId(t)
}
const RE_UANG_CAMPUR = /^\d{1,3}([.,]\d{3})*([.,]\d{2})?$/

/** Hasil: { jenis:'bmd', periode:{dari,sampai}, kelompok:[{ akun, total, barang:[{ no, nama, unit, harga, jumlah }] }], total } */
export function bacaBmd(halaman) {
  const kelompok = []
  let total = null
  let aktif = null
  const semuaTeks = halaman.map((h) => barisDari(h.items).map((r) => r.teks).join('\n')).join('\n')
  for (const hal of halaman) {
    for (const r of barisDari(hal.items.flatMap(pecahItem), 2)) {
      const tok = r.isi.map((i) => i.s)
      const uang = tok.filter((t) => RE_UANG_CAMPUR.test(t) && /[.,]\d{2}$/.test(t))
      if (/^Belanja\b/i.test(r.teks) && uang.length) { aktif = { akun: tok.filter((t) => !uang.includes(t)).join(' '), total: angkaCampur(uang.at(-1)), barang: [] }; kelompok.push(aktif); continue }
      if (/^Jumlah\b/i.test(r.teks) && uang.length) { total = angkaCampur(uang.at(-1)); continue }
      if (aktif && /^\d+$/.test(tok[0]) && uang.length >= 2) {
        const iUnit = tok.length - 3
        aktif.barang.push({ no: Number(tok[0]), nama: tok.slice(1, iUnit).join(' '), unit: Number(String(tok[iUnit]).replace(/[.,]/g, '')) || 0, harga: angkaCampur(tok.at(-2)), jumlah: angkaCampur(tok.at(-1)) })
      }
    }
  }
  const m = semuaTeks.match(/Periode\s*:\s*(\d{1,2}\s+\w+\s+\d{4})\s*S\.?D\.?\s*(\d{1,2}\s+\w+\s+\d{4})/i)
  const kap = (t) => t.replace(/\b(\w)(\w*)/g, (_, a, b) => a.toUpperCase() + b.toLowerCase())
  return { jenis: 'bmd', kelompok, total: total ?? kelompok.reduce((s, k) => s + k.total, 0), periode: m ? { dari: tglKata(kap(m[1])), sampai: tglKata(kap(m[2])) } : null }
}
