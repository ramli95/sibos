// Menyamakan Standar Harga sekolah dengan uraian RKAS berlaku (fungsi murni).
// Satu item per nama + satuan + harga; nama sama dengan harga berbeda = varian (item terpisah).
import { bersihSpesifikasi } from './belanja'

export const rapiNama = (s) => String(s || '').trim().toLowerCase().replace(/\s+/g, ' ')
export const kunciNama = (nama, satuan) => `${rapiNama(nama)}|${rapiNama(satuan)}`
const kunci = (nama, satuan, harga) => `${kunciNama(nama, satuan)}|${Number(harga) || 0}`

export function kodeHargaBaru(isi) {
  const n = Math.max(0, ...isi.map((h) => Number(String(h.kode_item || '').replace(/\D/g, '')) || 0)) + 1
  return `SH-${String(n).padStart(4, '0')}`
}

const URUT = { baru: 0, berubah: 1, sama: 2 }
/**
 * uraian RKAS × standar harga yang ada → [{ status: 'baru'|'berubah'|'sama', pilih, lama, nama_item, satuan, harga, kode_rekening, kategori, kelompok, jenis, pajak_bawaan, varian, kegiatan }]
 * berubah = harga atau kode rekeningnya berbeda dari RKAS. tebak(u) → { kelompok, jenis, pajak_bawaan }
 */
export function susunUsulanHarga(uraian, daftar, { tebak, namaKegiatan = (k) => k }) {
  const peta = new Map(), varian = new Map(), ada = new Map(), adaNama = new Map()
  for (const u of uraian) {
    const k = kunci(u.uraian, u.satuan, u.harga)
    if (!peta.has(k)) { peta.set(k, { ...u, kegiatan: new Set(), rekening: new Set() }); const n = kunciNama(u.uraian, u.satuan); varian.set(n, (varian.get(n) || 0) + 1) }
    peta.get(k).kegiatan.add(namaKegiatan(u.kode_kegiatan) || u.kode_kegiatan)
    peta.get(k).rekening.add(u.kode_rekening)
  }
  daftar.forEach((h) => { ada.set(kunci(h.nama_item, h.satuan, h.harga), h); const n = kunciNama(h.nama_item, h.satuan); adaNama.set(n, [...(adaNama.get(n) || []), h]) })
  return [...peta.values()].map((x) => {
    const n = kunciNama(x.uraian, x.satuan)
    const persis = ada.get(kunci(x.uraian, x.satuan, x.harga))
    const lama = persis ? (persis.kode_rekening && !x.rekening.has(persis.kode_rekening) ? persis : null) : varian.get(n) === 1 && adaNama.get(n)?.length === 1 ? adaNama.get(n)[0] : null
    const status = lama ? 'berubah' : persis ? 'sama' : 'baru'
    return {
      pilih: status !== 'sama', status, lama, nama_item: x.uraian, satuan: x.satuan, harga: x.harga, kode_rekening: x.kode_rekening, kategori: x.kategori,
      ...tebak(x), varian: varian.get(n) > 1, kegiatan: [...x.kegiatan].slice(0, 3).join('; '),
    }
  }).sort((a, b) => URUT[a.status] - URUT[b.status] || a.kelompok.localeCompare(b.kelompok) || a.nama_item.localeCompare(b.nama_item))
}

/** Usulan terpilih → bahan simpanHargaMassal: [{ id|null, sebelum, data }] */
export function itemDariUsulan(baris, daftar, versi) {
  const kumpulan = [...daftar]
  return baris.map((b) => {
    const s = b.lama
    const kode = s?.kode_item || kodeHargaBaru(kumpulan)
    if (!s) kumpulan.push({ kode_item: kode })
    return {
      id: s?.id || null, sebelum: s || undefined,
      data: {
        ...(s || {}), kode_item: kode, kelompok: s?.kelompok || b.kelompok, nama_item: b.nama_item, spesifikasi: bersihSpesifikasi(s?.spesifikasi),
        satuan: b.satuan, harga: b.harga, jenis: s?.jenis || b.jenis, kode_rekening: b.kode_rekening, kategori: b.kategori, pajak_bawaan: s?.pajak_bawaan ?? b.pajak_bawaan,
        tahun: versi.tahun, aktif: true, sumber: `RKAS ${versi.tahun} ${versi.nama}`,
      },
    }
  })
}

/** Usulan yang dipilih dihitung ulang terhadap isi Standar Harga terbaru, supaya item yang baru saja masuk tidak dibuat dua kali */
export function segarkanUsulan(pilih, uraian, daftarTerbaru, opsi) {
  const k = (b) => kunci(b.nama_item, b.satuan, b.harga), dipilih = new Map(pilih.map((b) => [k(b), b]))
  return susunUsulanHarga(uraian, daftarTerbaru, opsi).filter((b) => b.status !== 'sama' && dipilih.has(k(b))).map((b) => ({ ...b, kelompok: dipilih.get(k(b)).kelompok }))
}

const kunciKembar = (h) => `${kunci(h.nama_item, h.satuan, h.harga)}|${h.kode_rekening || ''}|${rapiNama(h.spesifikasi)}`
/**
 * Item yang benar-benar kembar (nama, satuan, harga, rekening, dan spesifikasi sama) → { hapus: [item berlebih], grup }.
 * Yang dipertahankan: yang dipakai transaksi (dipakai = Set id), lalu yang punya data SSH, lalu kode terkecil. Nama sama dengan harga berbeda bukan kembar.
 */
export function cariKembar(daftar, dipakai = new Set()) {
  const peta = new Map()
  daftar.forEach((h) => peta.set(kunciKembar(h), [...(peta.get(kunciKembar(h)) || []), h]))
  const grup = [...peta.values()].filter((d) => d.length > 1)
  const nilai = (h) => (dipakai.has(h.id) ? 4 : 0) + (h.kode_ssh || h.harga_ssh ? 2 : 0) + (h.aktif !== false ? 1 : 0)
  const hapus = grup.flatMap((d) => [...d].sort((a, b) => nilai(b) - nilai(a) || String(a.kode_item || '').localeCompare(String(b.kode_item || ''))).slice(1).filter((h) => !dipakai.has(h.id)))
  return { hapus, grup: grup.length }
}
/** Daftar tanpa item kembar, untuk pilihan di formulir; id yang sedang dipakai dipertahankan */
export function tanpaKembar(daftar, idTerpilih) {
  const buang = new Set(cariKembar(daftar, new Set(idTerpilih ? [idTerpilih] : [])).hapus.map((h) => h.id))
  return buang.size ? daftar.filter((h) => !buang.has(h.id)) : daftar
}
