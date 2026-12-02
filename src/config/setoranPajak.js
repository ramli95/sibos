// Setoran pajak: asal pembayaran & dokumen pendukung (Coretax).
// Nilai 'dari' lama dipertahankan agar data yang sudah ada tetap terbaca.
export const ASAL_SETORAN = [
  { nilai: 'bank', label: 'Dipotong melalui bank', ket: 'Dibayar dari rekening BOSP lewat CMS bank — keluar dari kas bank (BKU).', ikon: 'Landmark', warna: 'text-biru' },
  { nilai: 'siplah', label: 'Dipotong SIPLah', ket: 'Dipungut & disetor oleh platform SIPLah — tidak lewat kas sekolah.', ikon: 'ShoppingBag', warna: 'text-[#22A08D]' },
  { nilai: 'titip', label: 'Dibayar Rekanan', ket: 'Rekanan menitipkan uang pajak; dibayar di Kantor Pos/mobile banking — bendahara hanya perantara, tidak masuk kas.', ikon: 'HandCoins', warna: 'text-[#E3A414]' },
  { nilai: 'luar', label: 'Ditanggung Sekolah', ket: 'Dibayar di luar rekening BOSP (ditanggung sekolah) — tidak lewat kas BOSP.', ikon: 'School', warna: 'text-violet-600' },
]
// Cara pembayaran pajak di formulir belanja — sama dengan pilihan "Dibayar dari" di Ubah setoran pajak.
// Nilai belanja.cara_pajak: potong (bank) · siplah · titip (rekanan) · luar (ditanggung sekolah)
export const CARA_PAJAK_BELANJA = ASAL_SETORAN.map((a) => ({ ...a, nilai: a.nilai === 'bank' ? 'potong' : a.nilai }))
/** cara_pajak belanja → asal setoran (Pajak Terutang) */
export const asalDariCara = (c) => (!c || c === 'potong' ? 'bank' : c)
/** Pajak dipotong dari pembayaran ke rekanan & lewat rekening BOSP? (selain itu: belanja dibayar penuh) */
export const pajakLewatKas = (c) => !c || c === 'potong'
export const labelAsal = (v) => ASAL_SETORAN.find((x) => x.nilai === v)?.label || (v === 'tunai' ? 'Kas tunai sekolah' : v || '-')

// Urutan alur Coretax: faktur → e-billing → bayar (NTPN) → bukti potong
export const DOKUMEN_SETORAN = [
  { kunci: 'faktur', label: 'Faktur Pajak', ket: 'Untuk PPN — e-Faktur dari Coretax/rekanan.', ikon: 'Receipt', folder: 'Faktur Pajak' },
  { kunci: 'ebilling', label: 'E-Billing', ket: 'Dibuat di Coretax; memuat kode billing 15 digit.', ikon: 'FileBadge', folder: 'E-Billing' },
  { kunci: 'bukti_bayar', label: 'Bukti Bayar', ket: 'Bukti pembayaran dengan kode billing — memuat NTPN.', ikon: 'BadgeCheck', folder: 'Bukti Bayar' },
  { kunci: 'bupot', label: 'Bukti Potong', ket: 'Dibuat di Coretax setelah pajak dibayar (PPh 21/23/4(2)).', ikon: 'FileCheck2', folder: 'Bukti Potong' },
]
/** Dokumen setoran (dukungan data lama: s.bukti = bukti bayar) */
export const dokSetoran = (s) => ({ ...(s?.bukti?.tautan ? { bukti_bayar: s.bukti } : {}), ...(s?.dokumen || {}) })
