// Dokumen pajak satu transaksi: e-billing, bukti bayar (NTPN), faktur pajak, bukti potong.
// Bisa diunggah dari tiga tempat — Arsip ke Drive, Dokumen mitra SIPLah, atau Catat setoran pajak — dan cukup SEKALI:
// ketiganya dibaca bersama di sini, tanpa menggandakan catatan maupun berkas Drive.
import { dokSetoran } from '@/config/setoranPajak'

export const JENIS_DOK_PAJAK = {
  ebilling: { label: 'E-Billing', arsip: 'e_billing', siplah: null, judul: /e-?\s*billing|kode\s*billing/i },
  bukti_bayar: { label: 'Bukti Bayar', arsip: 'bukti_setor', siplah: 'bukti_pajak', judul: /bukti\s*(setor|bayar)\s*pajak|setoran\s*pajak|ntpn/i },
  faktur: { label: 'Faktur Pajak', arsip: 'faktur_pajak', siplah: 'faktur_pajak', judul: /faktur\s*pajak/i },
  bupot: { label: 'Bukti Potong', arsip: 'bukti_potong', siplah: null, judul: /bukti\s*potong|bupot/i },
}
/** Baris Dokumen mitra SIPLah → jenis dokumen pajak yang ditampilkan di situ */
export const PAJAK_DI_SIPLAH = { faktur_pajak: ['faktur'], bukti_pajak: ['bukti_bayar', 'bupot'] }

export const idBerkas = (x) => x?.id_berkas_drive || (x?.id && x.id !== 'contoh' ? x.id : '') || (String(x?.tautan || '').match(/\/d\/([^/]+)/) || [])[1] || ''
/** Berkas Drive yang sama? (waktu tidak dipakai: di layar berupa objek, di salinan berupa teks) */
export function berkasSama(a, b) {
  if (!a || !b) return false
  const x = idBerkas(a), y = idBerkas(b)
  if (x || y ? x === y : a.nama === b.nama && (a.tautan || '') === (b.tautan || '')) return true
  return salinan(a.nama, b.nama) || salinan(b.nama, a.nama)
}
// Dulu berkas yang sama terunggah dua kali: menu Pajak menamainya "Bukti Bayar <NTPN> <nama asli>"
const salinan = (panjang, asli) => String(asli || '').length > 8 && /^(E-Billing|Bukti Bayar|Bukti Potong|Faktur Pajak)\b/.test(panjang || '') && String(panjang).endsWith(` ${asli}`)
const waktu = (x) => { const w = x?.waktu; return w ? Number(new Date(typeof w.toDate === 'function' ? w.toDate() : w)) || 0 : 0 }

/** Jenis dokumen pajak dari kunci arsip (termasuk jenis buatan sendiri, mis. "e-Billing"); null = bukan dokumen pajak */
export function jenisArsipPajak(b, kunci) {
  for (const [j, d] of Object.entries(JENIS_DOK_PAJAK)) if (d.arsip === kunci) return j
  const judul = (b?.arsip_lain || []).find((x) => x.kunci === kunci)?.judul || ''
  return judul ? Object.entries(JENIS_DOK_PAJAK).find(([, d]) => d.judul.test(judul))?.[0] || null : null
}

/**
 * Semua dokumen pajak satu transaksi dari ketiga tempat.
 * Hasil: { ebilling: [berkas…], bukti_bayar, faktur, bupot } — berkas = { …isi asli, id, sumber:'arsip'|'siplah'|'setoran', kunci, id_setoran }
 * Berkas yang sama di beberapa tempat muncul sekali; terbaru di akhir.
 */
export function dokPajakTransaksi(b, setoran = []) {
  const hasil = Object.fromEntries(Object.keys(JENIS_DOK_PAJAK).map((j) => [j, []]))
  const tambah = (j, x, ket) => {
    if (!x || (!x.tautan && !idBerkas(x))) return
    if (hasil[j].some((y) => berkasSama(x, y))) return
    const baru = { ...x, id: idBerkas(x) || x.id, ...ket }
    const i = hasil[j].findIndex((y) => x.nama && y.nama === x.nama) // nama sama = dokumen yang sama diunggah ulang → yang terbaru
    if (i < 0) hasil[j].push(baru); else if (waktu(x) > waktu(hasil[j][i])) hasil[j][i] = baru
  }
  if (!b) return hasil
  Object.entries(b.arsip || {}).forEach(([k, daftar]) => { const j = jenisArsipPajak(b, k); if (j) (Array.isArray(daftar) ? daftar : []).forEach((x) => tambah(j, x, { sumber: 'arsip', kunci: k })) })
  Object.entries(JENIS_DOK_PAJAK).forEach(([j, d]) => { if (d.siplah) tambah(j, b.siplah?.berkas?.[d.siplah], { sumber: 'siplah', kunci: d.siplah }) })
  setoran.filter((s) => (s.butir || []).some((x) => x.id_belanja === b.id)).forEach((s) => Object.entries(dokSetoran(s)).forEach(([j, x]) => { if (hasil[j]) tambah(j, x, { sumber: 'setoran', kunci: j, id_setoran: s.id }) }))
  Object.values(hasil).forEach((d) => d.sort((x, y) => (x.sumber === 'setoran') - (y.sumber === 'setoran') || waktu(x) - waktu(y)))
  return hasil
}
export const LABEL_SUMBER = { arsip: 'Arsip Drive', siplah: 'Dokumen SIPLah', setoran: 'Setoran pajak' }

/** Berkas dari tempat lain yang ikut ditampilkan pada satu jenis Arsip ke Drive */
export function arsipTertaut(b, kunci, setoran = []) {
  const j = Object.keys(JENIS_DOK_PAJAK).find((x) => JENIS_DOK_PAJAK[x].arsip === kunci)
  return j ? dokPajakTransaksi(b, setoran)[j].filter((x) => x.sumber !== 'arsip') : []
}
/** Berkas dari tempat lain untuk baris Dokumen mitra SIPLah (Faktur Pajak, Bukti Potong/Setor Pajak) */
export function siplahTertaut(b, kunci, setoran = []) {
  const jenis = PAJAK_DI_SIPLAH[kunci]
  if (!jenis || b?.siplah?.berkas?.[kunci]) return []
  const d = dokPajakTransaksi(b, setoran)
  return jenis.flatMap((j) => d[j]).filter((x) => x.sumber !== 'siplah')
}

/** Lepas satu berkas pajak dari semua tempatnya. Hasil: { arsip, siplah, setoran:[{ id, dokumen, bukti }], tempat:[teks] } (belum disimpan) */
export function lepasBerkasPajak(b, berkas, setoran = []) {
  const tempat = []
  const arsip = { ...(b.arsip || {}) }
  Object.keys(arsip).forEach((k) => {
    if (!jenisArsipPajak(b, k)) return
    const sisa = (arsip[k] || []).filter((x) => !berkasSama(x, berkas))
    if (sisa.length !== (arsip[k] || []).length) { arsip[k] = sisa; tempat.push('Arsip ke Drive') }
  })
  let siplah = b.siplah
  Object.keys(PAJAK_DI_SIPLAH).forEach((k) => {
    if (!siplah?.berkas?.[k] || !berkasSama(siplah.berkas[k], berkas)) return
    const { [k]: _x, ...sisa } = siplah.berkas
    siplah = { ...siplah, berkas: sisa }; tempat.push('Dokumen SIPLah')
  })
  const ubah = setoran.map((s) => {
    const d = dokSetoran(s), kena = Object.keys(d).filter((k) => berkasSama(d[k], berkas))
    if (!kena.length) return null
    tempat.push('Setoran pajak')
    return { id: s.id, bukti: null, dokumen: Object.fromEntries(Object.entries(d).filter(([k]) => !kena.includes(k))) }
  }).filter(Boolean)
  return { arsip, siplah, setoran: ubah, tempat: [...new Set(tempat)] }
}

/**
 * Berkas pajak di arsip transaksi yang bisa dipakai satu setoran, tanpa mengunggah lagi.
 * Hasil: { ebilling:[…], … } — berkas yang sudah dipakai setoran lain tidak ikut.
 */
export function dokUntukSetoran(butir, belanja, setoran = [], idSetoran = null) {
  const idBelanja = new Set((butir || []).map((x) => x.id_belanja))
  const lain = setoran.filter((s) => s.id !== idSetoran).flatMap((s) => Object.values(dokSetoran(s)))
  const hasil = Object.fromEntries(Object.keys(JENIS_DOK_PAJAK).map((j) => [j, []]))
  belanja.filter((b) => idBelanja.has(b.id)).forEach((b) => Object.entries(dokPajakTransaksi(b)).forEach(([j, d]) => d.forEach((x) => {
    if (!lain.some((y) => berkasSama(x, y)) && !hasil[j].some((y) => berkasSama(x, y))) hasil[j].push({ ...x, id_belanja: b.id, transaksi: b.nama_pekerjaan })
  })))
  return hasil
}
/** Dokumen satu setoran: yang tercatat di setorannya, dilengkapi berkas dari arsip transaksinya */
export function dokSetoranLengkap(s, belanja, setoran = []) {
  const d = dokSetoran(s), arsip = dokUntukSetoran(s.butir, belanja, setoran, s.id)
  // Transaksi dengan beberapa setoran: berkas arsip tidak ditebak miliknya siapa
  const sendiri = (s.butir || []).every((x) => setoran.filter((y) => (y.butir || []).some((z) => z.id_belanja === x.id_belanja)).length < 2)
  return Object.fromEntries(Object.keys(JENIS_DOK_PAJAK).map((j) => [j, d[j]?.tautan ? d[j] : (sendiri || j === 'faktur') ? arsip[j].at(-1) || null : null]).filter(([, x]) => x))
}
/** Bentuk berkas untuk disimpan di setoran */
export const berkasSetoran = (x) => ({ id_berkas_drive: idBerkas(x), tautan: x.tautan || '', nama: x.nama || '' })

/**
 * Riwayat pajak yang sudah dibayar, terbaru dulu: setoran sendiri (kode billing/NTPN) dan pajak yang dipotong SIPLah
 * (per transaksi; bukti bayarnya invoice). Hasil: [{ id, kelompok, tanggal, masa, total, jenis:[…], ntpn, kode_billing, nomor,
 * transaksi:[{ id, nama, pihak, bnu }], dokumen:{ ebilling, bukti_bayar, faktur, bupot }, setoran }]
 */
export function riwayatSetoran(setoran, kewajiban, belanja) {
  const peta = new Map(belanja.map((b) => [b.id, b]))
  const trx = (id) => { const b = peta.get(id); return b ? { id, nama: b.nama_pekerjaan, pihak: b.jenis === 'honor' ? `${(b.penerima || []).length} penerima` : b.rekanan?.nama_usaha || '', bnu: Object.values(b.bnu || {})[0] || '' } : null }
  const punya = setoran.map((s) => {
    const dokumen = dokSetoranLengkap(s, belanja, setoran)
    return {
      id: s.id, kelompok: s.ntpn || dokSetoran(s).bukti_bayar?.tautan ? 'lunas' : 'tanpa_bukti', tanggal: s.tanggal || '', masa: s.masa || '', total: Number(s.total) || (s.butir || []).reduce((n, x) => n + (Number(x.nilai) || 0), 0),
      jenis: [...new Set((s.butir || []).map((x) => x.jenis))], ntpn: s.ntpn || '', kode_billing: s.kode_billing || '', nomor: '',
      transaksi: [...new Set((s.butir || []).map((x) => x.id_belanja))].map(trx).filter(Boolean), dokumen, setoran: s,
    }
  })
  const mitra = new Map()
  kewajiban.filter((p) => p.cara === 'mitra').forEach((p) => {
    const b = peta.get(p.id_belanja)
    const r = mitra.get(p.id_belanja) || { id: `siplah-${p.id_belanja}`, kelompok: 'siplah', tanggal: p.tgl_setor || '', masa: String(p.tgl_setor || '').slice(0, 7), total: 0, jenis: [], ntpn: '', kode_billing: '', nomor: b?.siplah?.nomor_invoice || '', transaksi: [trx(p.id_belanja)].filter(Boolean), dokumen: {}, setoran: null }
    r.total += p.nilai
    if (!r.jenis.includes(p.jenis)) r.jenis.push(p.jenis)
    if (p.bukti_mitra) r.dokumen.bukti_bayar = p.bukti_mitra
    const f = dokPajakTransaksi(b).faktur.at(-1)
    if (f) r.dokumen.faktur = f
    mitra.set(p.id_belanja, r)
  })
  return [...punya, ...mitra.values()].sort((a, b) => String(b.tanggal).localeCompare(String(a.tanggal)))
}
