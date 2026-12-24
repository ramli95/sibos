// Menyusun butir "Alasan Pergeseran/Perubahan" telaah RKAS secara otomatis dari selisih uraian sebelum ↔ sesudah.
// Dua format: per SNP (dirinci per komponen) atau per komponen (dirinci per kegiatan). Hasilnya teks biasa yang tetap bisa diedit.
import { NAMA_SNP, NAMA_KOMPONEN } from './belanja'
import { rupiah } from './format'

const dua = (x) => String(x || '').trim().padStart(2, '0')
const rp = (n) => `Rp${rupiah(Math.abs(n), { tanpaRp: true })},00`
const bertanda = (n) => `${n > 0 ? '+' : '−'}${rp(n)}`
const pendek = (t, n = 60) => { const s = String(t || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s }
const daftarKata = (arr) => (arr.length <= 1 ? arr.join('') : `${arr.slice(0, -1).join(', ')} dan ${arr[arr.length - 1]}`)

// Tujuan yang lazim per komponen BOSP (Juknis): dipakai untuk kalimat "dialokasikan untuk …"
export const TUJUAN_KOMPONEN = {
  '01': 'menunjang kelancaran penerimaan murid baru',
  '02': 'pemenuhan bahan bacaan dan pengembangan layanan perpustakaan',
  '03': 'mendukung pelaksanaan kegiatan pembelajaran dan ekstrakurikuler peserta didik',
  '04': 'menunjang kelancaran pelaksanaan asesmen dan evaluasi pembelajaran',
  '05': 'menunjang kelancaran administrasi kegiatan sekolah',
  '06': 'mendukung peningkatan kompetensi pendidik dan tenaga kependidikan',
  '07': 'menjamin kelancaran langganan daya dan jasa (listrik, internet, dan jasa pendukung) sekolah',
  '08': 'menjamin keamanan dan kenyamanan sarana dan prasarana belajar peserta didik',
  '09': 'pemenuhan alat multimedia pembelajaran',
  '10': 'mendukung peningkatan kompetensi keahlian peserta didik',
  '11': 'mendukung keterserapan lulusan',
  '12': 'pembayaran honor sesuai kebutuhan dan ketentuan yang berlaku',
}

/** Sebab perubahan satu uraian → frasa singkat */
function frasaItem(x) {
  const n = pendek((x.b || x.a).uraian)
  if (!x.a) return `penambahan ${n} (${bertanda(x.d)})`
  if (!x.b) return `${n} tidak lagi dianggarkan (${bertanda(x.d)})`
  if (x.a.harga === x.b.harga && x.a.volume !== x.b.volume) return `volume ${n} ${x.b.volume < x.a.volume ? 'berkurang' : 'bertambah'} dari ${x.a.volume} menjadi ${x.b.volume} ${x.b.satuan || ''}`.trim() + ` (${bertanda(x.d)})`
  if (x.a.harga !== x.b.harga) return `penyesuaian harga satuan ${n} (${bertanda(x.d)})`
  return `penyesuaian ${n} (${bertanda(x.d)})`
}

/**
 * pasangan: [{ a, b }] uraian sebelum/sesudah (a atau b boleh null)
 * opsi: { mode: 'snp' | 'komponen', jenis: 'pergeseran' | 'perubahan', namaKegiatan: (kode3) => string }
 */
export function susunAlasanOtomatis(pasangan, { mode = 'snp', jenis = 'pergeseran', namaKegiatan = () => '' } = {}) {
  const kata = jenis === 'perubahan' ? 'perubahan' : 'pergeseran'
  const item = pasangan.map((x) => ({ ...x, d: (x.b?.jumlah || 0) - (x.a?.jumlah || 0), kode: String((x.b || x.a)?.kode_kegiatan || '') })).filter((x) => x.d)
  const idxGrup = mode === 'komponen' ? 1 : 0
  const grup = new Map()
  item.forEach((x) => {
    const p = x.kode.split('.')
    const g = dua(p[idxGrup])
    const sub = mode === 'komponen' ? p.slice(0, 3).join('.') : dua(p[1])
    if (!grup.has(g)) grup.set(g, { kode: g, d: 0, sub: new Map(), item: [] })
    const G = grup.get(g)
    G.d += x.d
    G.item.push(x)
    const S = G.sub.get(sub) || { kode: sub, d: 0, item: [] }
    S.d += x.d; S.item.push(x)
    G.sub.set(sub, S)
  })
  const namaGrup = (g) => (mode === 'komponen' ? `komponen ${NAMA_KOMPONEN[g] || g}` : NAMA_SNP[g] || `SNP ${g}`)
  const namaSub = (s) => (mode === 'komponen' ? `kegiatan ${namaKegiatan(s.kode) || s.kode}` : `komponen ${NAMA_KOMPONEN[s.kode] || s.kode}`)
  const kompUtama = (G, tanda) => {
    // komponen yang paling besar bertambah (untuk kalimat tujuan)
    if (mode === 'komponen') return G.kode
    const s = [...G.sub.values()].filter((x) => Math.sign(x.d) === tanda).sort((p, q) => Math.abs(q.d) - Math.abs(p.d))[0]
    return s?.kode
  }
  const totalTetap = item.reduce((t, x) => t + x.d, 0) === 0
  const contoh = (arr, tanda, n = 2) => arr.filter((x) => Math.sign(x.d) === tanda).sort((p, q) => Math.abs(q.d) - Math.abs(p.d)).slice(0, n).map(frasaItem)

  const hasil = [...grup.values()].sort((p, q) => p.kode.localeCompare(q.kode)).map((G) => {
    const subs = [...G.sub.values()].filter((s) => s.d)
    const turun = subs.filter((s) => s.d < 0).sort((p, q) => p.d - q.d)
    const naik = subs.filter((s) => s.d > 0).sort((p, q) => q.d - p.d)
    const sebut = (arr) => daftarKata(arr.slice(0, 3).map((s) => `${namaSub(s)} (${bertanda(s.d)})`))
    if (G.d < 0) {
      const ex = contoh(G.item, -1)
      let t = `Pengurangan pada ${namaGrup(G.kode)} (${bertanda(G.d)}) merupakan hasil penyesuaian kebutuhan riil dan efisiensi${turun.length ? ` pada ${sebut(turun)}` : ''}`
      if (ex.length) t += `, antara lain ${daftarKata(ex)}`
      if (naik.length) { const k = kompUtama(G, 1); t += `, meskipun terdapat penambahan pada ${sebut(naik)}${k && TUJUAN_KOMPONEN[k] ? ` untuk ${TUJUAN_KOMPONEN[k]}` : ''}` }
      return t + (totalTetap ? '. Anggaran tersebut dialihkan untuk memenuhi kebutuhan lain yang lebih prioritas tanpa mengubah total pagu.' : '.')
    }
    if (G.d > 0) {
      const k = kompUtama(G, 1)
      const ex = contoh(G.item, 1)
      let t = `Penambahan pada ${namaGrup(G.kode)} (${bertanda(G.d)}) dialokasikan untuk ${TUJUAN_KOMPONEN[k] || 'memenuhi kebutuhan sekolah yang lebih prioritas'}${naik.length ? ` melalui ${sebut(naik)}` : ''}`
      if (ex.length) t += `, antara lain ${daftarKata(ex)}`
      if (turun.length) t += `, dengan penyesuaian pada ${sebut(turun)}`
      return t + '.'
    }
    // total grup tetap, tetapi ada realokasi di dalamnya
    return `Pada ${namaGrup(G.kode)} tidak terjadi perubahan total, namun dilakukan realokasi${naik.length ? ` dengan penambahan pada ${sebut(naik)}` : ''}${turun.length ? ` dan pengurangan pada ${sebut(turun)}` : ''} sesuai kebutuhan riil sekolah.`
  })
  if (!hasil.length) return [`${kata.charAt(0).toUpperCase() + kata.slice(1)} tidak mengubah anggaran per ${mode === 'komponen' ? 'komponen' : 'standar'}.`]
  return hasil
}
