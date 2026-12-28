// Kalkulator Pajak (menu Pajak → Kalkulator): perhitungan cepat untuk menjawab pertanyaan atau memperkirakan pajak
// suatu transaksi. Memakai tarif dari Aturan Tarif SIBOS. Fungsi murni agar mudah diuji.
//
// Pembulatan rupiah penuh — PER-11/PJ/2025 Pasal 129 (era Coretax): desimal < 0,50 ke bawah, ≥ 0,50 ke atas.
// ARKAS & SIMAKDA membuang koma PPN (seperti aturan lama SE-22/PJ.24/1990); SIPLah/mitra bisa memakai cara
// berbeda, atau menghitung per barang lalu dijumlah → selisih Rp1–beberapa rupiah. Kalkulator menampilkan semua varian.

export const MODE_BULAT = {
  normal: { label: 'Bulat biasa (≥ 0,50 ke atas)', ket: 'faktur pajak Coretax' },
  bawah: { label: 'Selalu ke bawah', ket: 'ARKAS & SIMAKDA' },
  atas: { label: 'Selalu ke atas', ket: '' },
}

/** Bulatkan ke rupiah penuh. Sisa galat pecahan biner (mis. 0,49999999) dirapikan dulu. */
export function bulat(x, mode = 'normal') {
  const n = Number((Number(x) || 0).toFixed(6))
  if (mode === 'bawah') return Math.floor(n)
  if (mode === 'atas') return Math.ceil(n)
  return Math.floor(n + 0.5)
}

/**
 * PPN. nilai = harga (termasuk PPN bila termasuk = true) atau DPP (termasuk = false).
 * Metode: DPP dulu lalu PPN ("langsung"), PPN langsung dari harga × 11/111 ("dari_harga", bila harga termasuk PPN),
 * dan "12% × DPP nilai lain 11/12" (PMK 131/2024) — hasil sama secara matematis,
 * tetapi pembulatan bertahap bisa berbeda Rp1. items: nilai per barang (opsional) untuk melihat efek hitung per barang.
 * Hasil: { dpp, ppn, total, varian: [{ metode, mode, dpp, ppn, total }], perBarang: [{ mode, ppn }] | null }
 */
export function hitungPpn({ nilai, termasuk = true, tarif = 11, mode = 'normal', items = [] }) {
  const v = Math.max(0, Number(nilai) || 0)
  const satu = (x, metode, m) => {
    if (metode === 'dari_harga') { // PPN langsung = harga × 11/111, DPP = sisanya
      const ppn = bulat((x * tarif) / (100 + tarif), m)
      return { dpp: x - ppn, ppn, total: x }
    }
    if (metode === 'langsung') {
      const dpp = termasuk ? bulat((x * 100) / (100 + tarif), m) : x
      const ppn = termasuk ? x - dpp : bulat((dpp * tarif) / 100, m)
      return { dpp, ppn, total: dpp + ppn }
    }
    // 12% × DPP nilai lain (11/12 × harga jual) — hanya bermakna untuk tarif efektif 11%
    const jual = termasuk ? bulat((x * 100) / 111, m) : x
    const dppLain = bulat((jual * 11) / 12, m)
    const ppn = bulat((dppLain * 12) / 100, m)
    return { dpp: jual, ppn, total: jual + ppn, dpp_lain: dppLain }
  }
  const varian = []
  const metodeDipakai = [...(termasuk ? ['dari_harga'] : []), 'langsung', ...(tarif === 11 ? ['nilai_lain'] : [])]
  for (const metode of metodeDipakai) {
    for (const m of Object.keys(MODE_BULAT)) varian.push({ metode, mode: m, ...satu(v, metode, m) })
  }
  const pilih = varian.find((x) => x.metode === (termasuk ? 'dari_harga' : 'langsung') && x.mode === mode) // yang dibulatkan PPN-nya
  const daftar = (items || []).map(Number).filter((x) => x > 0)
  const perBarang = daftar.length > 1 ? Object.keys(MODE_BULAT).map((m) => ({ mode: m, ppn: daftar.reduce((s, x) => s + satu(x, 'langsung', m).ppn, 0), jumlah: daftar.reduce((s, x) => s + x, 0) })) : null
  return { dpp: pilih.dpp, ppn: pilih.ppn, total: pilih.total, varian, perBarang }
}

/** DPP tanpa PPN bila harga dari PKP sudah termasuk PPN */
export const dppDari = (nilai, { termasukPpn = false, tarifPpn = 11, mode = 'normal' } = {}) => (termasukPpn ? bulat((Number(nilai) * 100) / (100 + tarifPpn), mode) : Math.round(Number(nilai) || 0))

/** Pajak persentase sederhana (PPh 22, 23, 4(2), final UMKM) */
export function hitungPersen({ nilai, tarif, termasukPpn = false, tarifPpn = 11, mode = 'normal' }) {
  const dpp = dppDari(nilai, { termasukPpn, tarifPpn, mode })
  const pajak = bulat((dpp * Number(tarif || 0)) / 100, mode)
  return { dpp, tarif: Number(tarif || 0), pajak }
}

/** Nilai bruto agar penerimaan bersih = target (gross-up) untuk fungsi pajak f(bruto) → pajak; dicari bertahap */
export function grossUp(target, f, maks = 60) {
  const t = Math.max(0, Number(target) || 0)
  if (!t) return { bruto: 0, pajak: 0 }
  let lo = t, hi = t * 2 + 1000
  while (hi - f(hi) < t && maks-- > 0) hi *= 2
  for (let i = 0; i < 80 && hi - lo > 0.5; i++) {
    const mid = (lo + hi) / 2
    if (mid - f(mid) >= t) hi = mid; else lo = mid
  }
  let bruto = Math.ceil(hi)
  while (bruto > 0 && bruto - 1 - f(bruto - 1) >= t) bruto--
  return { bruto, pajak: f(bruto) }
}
