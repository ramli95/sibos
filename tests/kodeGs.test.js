import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'

// Kode.gs dijalankan dengan layanan Google & Supabase tiruan
const SUMBER = readFileSync(new URL('../apps-script/Kode.gs', import.meta.url), 'utf8')
function siapkan({ dokumen, batasByte = Infinity, gagalAwal = 0 }) {
  const isi = new Map(dokumen.map((d) => [d.jalur, d])), minta = [], tidur = []
  let sisaGagal = gagalAwal
  const balas = (kode, o) => ({ getResponseCode: () => kode, getContentText: () => (o === undefined ? '' : JSON.stringify(o)) })
  const UrlFetchApp = {
    fetch(url, o) {
      const u = new URL(url)
      if (u.pathname.endsWith('/rpc/sibos_tulis_layanan')) {
        const { p_jalur, p_data } = JSON.parse(o.payload)
        isi.set(p_jalur, { jalur: p_jalur, koleksi: p_jalur.replace(/\/[^/]+$/, ''), data: { ...(isi.get(p_jalur)?.data || {}), ...p_data } })
        return balas(200)
      }
      if (u.pathname.endsWith('/rpc/sibos_hapus_log_lama')) return balas(200, 0)
      const q = u.searchParams
      let r = [...isi.values()].sort((a, b) => (a.jalur < b.jalur ? -1 : 1))
      const kol = q.get('koleksi'), jal = q.get('jalur'), cs = q.get('data')
      if (kol === 'not.like.*/foto') r = r.filter((x) => !x.koleksi.endsWith('/foto'))
      else if (kol === 'like.*/foto') r = r.filter((x) => x.koleksi.endsWith('/foto'))
      else if (kol) r = r.filter((x) => `eq.${x.koleksi}` === kol)
      if (jal) r = r.filter((x) => (jal.startsWith('gt.') ? x.jalur > jal.slice(3) : `eq.${x.jalur}` === jal))
      if (cs) { const c = JSON.parse(cs.slice(3)); r = r.filter((x) => Object.entries(c).every(([k, v]) => (Array.isArray(v) ? v.every((y) => (x.data[k] || []).includes(y)) : x.data[k] === v))) }
      if (q.get('limit')) r = r.slice(0, Number(q.get('limit')))
      const hasil = r.map((x) => Object.fromEntries(q.get('select').split(',').map((s) => { const [nama, asal] = s.split(':'); return [nama, asal ? x.data[asal.replace('data->', '')] ?? null : x[nama] ?? (nama === 'id' ? x.jalur.split('/').at(-1) : null)] })))
      minta.push(u.search)
      if (q.get('limit') && (sisaGagal-- > 0 || JSON.stringify(hasil).length > batasByte)) return balas(500, { code: '57014', message: 'canceling statement due to statement timeout' })
      return balas(200, hasil)
    },
  }
  const lembar = {}, berkasJson = []
  const jangkauan = new Proxy({}, { get: () => () => jangkauan })
  const sh = (nama) => (lembar[nama] ||= { getName: () => nama, clear() {}, setFrozenRows() {}, getLastRow: () => 1, getRange: () => ({ ...{ setValues(v) { (lembar[nama].isi ||= []).push(...v); return jangkauan } }, setNumberFormat() { return this }, setValue: () => jangkauan, setFontWeight: () => jangkauan }) })
  const ss = { getSheetByName: (n) => lembar[n] || null, insertSheet: sh, getSheets: () => Object.values(lembar), getUrl: () => 'https://sheet', getId: () => 'ss', deleteSheet() {} }
  const folder = { getFoldersByName: () => ({ hasNext: () => true, next: () => folder }), getFilesByName: () => ({ hasNext: () => true, next: () => ({ getId: () => 'ss' }) }), createFile: (n, t) => { berkasJson.push(JSON.parse(t)); return { getUrl: () => `https://json/${n}` } }, getFiles: () => ({ hasNext: () => false }) }
  const Utilities = { formatDate: (d, z, f) => (f === 'u' ? '3' : f === 'yyyy' ? '2026' : new Date(d).toISOString()), sleep: (n) => tidur.push(n), getUuid: () => `${Math.random()}`.repeat(3) }
  const surat = []
  const buat = new Function('UrlFetchApp', 'PropertiesService', 'DriveApp', 'SpreadsheetApp', 'Utilities', 'Logger', 'MailApp', 'Session', `${SUMBER}\nreturn { ambilSemuaDokumen, cadangkan, cadanganHarian, VERSI }`)
  const kode = buat(UrlFetchApp, { getScriptProperties: () => ({ getProperty: () => 'kunci-uji' }) }, { getFolderById: () => folder }, { openById: () => ss }, Utilities, { log() {} }, { sendEmail: (...a) => surat.push(a) }, { getEffectiveUser: () => ({ getEmail: () => 'uji@contoh.id' }) })
  return { kode, isi, minta, tidur, lembar, berkasJson, surat }
}
const dok = (jalur, data) => ({ jalur, koleksi: jalur.replace(/\/[^/]+$/, ''), data, diperbarui: '2026-12-28T00:00:00Z' })
const GAMBAR = `data:image/jpeg;base64,${'A'.repeat(5000)}`
const contoh = () => [
  dok('pengguna/u1', { peran: ['bendahara'], aktif: true }),
  dok('sistem/cadangan', { status: 'gagal' }),
  dok('notifikasi/lama', { uid: 'u1', judul: 'Cadangan SIBOS gagal', dibaca: false }),
  dok('notifikasi/lain', { uid: 'u1', judul: 'Buku September belum ditutup', dibaca: false }),
  dok('catatan_pribadi/x', { rahasia: 1 }),
  ...Array.from({ length: 700 }, (_, i) => dok(`belanja/b${String(i).padStart(4, '0')}`, { nama: `Belanja ${i}` })),
  ...Array.from({ length: 95 }, (_, i) => dok(`belanja/b0001/foto/f${String(i).padStart(3, '0')}`, { data: GAMBAR, tautan: `https://drive/${i}`, urutan: i, keterangan: '', id_drive: i === 94 ? null : `d${i}` })),
]

describe('cadangan Kode.gs', () => {
  it('semua dokumen terambil sekali, foto tanpa isi gambar', () => {
    const { kode, minta } = siapkan({ dokumen: contoh() })
    const d = kode.ambilSemuaDokumen()
    expect(new Set(d.map((x) => x.jalur)).size).toBe(d.length)
    expect(d).toHaveLength(contoh().length)
    const foto = d.filter((x) => x.jalur.includes('/foto/'))
    expect(foto).toHaveLength(95)
    expect(foto[7].data).toEqual({ tautan: 'https://drive/7', urutan: 7, keterangan: '', id_drive: 'd7' })
    expect(foto.filter((x) => x.data.data).map((x) => x.data.urutan)).toEqual([94]) // hanya yang belum ada di Drive
    expect(minta.some((x) => x.includes('offset='))).toBe(false)
  })
  it('server lambat: diulang dengan jumlah lebih kecil sampai berhasil', () => {
    const { kode, tidur } = siapkan({ dokumen: contoh(), batasByte: 12_000 })
    expect(kode.ambilSemuaDokumen()).toHaveLength(contoh().length)
    expect(tidur.length).toBeGreaterThan(0)
  })
  it('berhasil: notifikasi gagal lama padam, notifikasi lain tetap, JSON yang terlewat dibuat', () => {
    const { kode, isi, lembar, berkasJson } = siapkan({ dokumen: contoh() })
    kode.cadanganHarian()
    expect(isi.get('sistem/cadangan').data).toMatchObject({ status: 'berhasil', jumlah_dokumen: contoh().length - 1 })
    expect(isi.get('sistem/cadangan').data.terakhir_json).toBeTruthy()
    expect(isi.get('notifikasi/lama').data.dibaca).toBe(true)
    expect(isi.get('notifikasi/lain').data.dibaca).toBe(false)
    expect(berkasJson).toHaveLength(1)
    expect(berkasJson[0].data.catatan_pribadi).toBeUndefined()
    expect(JSON.stringify(berkasJson[0]).match(/base64/g)).toHaveLength(1)
    expect(lembar.belanja_foto.isi).toHaveLength(96)
    expect(JSON.stringify(lembar.belanja_foto.isi)).not.toContain('base64,')
  })
  it('JSON baru saja dibuat: malam biasa hanya memperbarui spreadsheet, tautan JSON lama dipertahankan', () => {
    const d = contoh(); d[1].data = { status: 'berhasil', terakhir_json: new Date().toISOString(), tautan_json: 'https://json/lama' }
    const { kode, isi, berkasJson } = siapkan({ dokumen: d })
    kode.cadanganHarian()
    expect(berkasJson).toHaveLength(0)
    expect(isi.get('sistem/cadangan').data.tautan_json).toBe('https://json/lama')
  })
  it('gagal berhari-hari: tetap satu notifikasi dengan kalimat yang jelas', () => {
    const { kode, isi, surat } = siapkan({ dokumen: contoh(), gagalAwal: 999 })
    expect(() => kode.cadanganHarian()).toThrow()
    expect(() => kode.cadanganHarian()).toThrow()
    const n = [...isi.values()].filter((x) => x.koleksi === 'notifikasi' && x.jalur !== 'notifikasi/lama' && x.data.judul === 'Cadangan SIBOS gagal')
    expect(n).toHaveLength(1)
    expect(n[0].data.isi).toMatch(/^Database terlalu lama menjawab/)
    expect(surat).toHaveLength(2)
  })
})
