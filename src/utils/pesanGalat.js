// Pesan galat ramah: kegagalan jaringan ("Failed to fetch", "NetworkError", "Load failed") → pesan singkat berbahasa Indonesia
const PESAN_LURING = 'Tidak ada koneksi internet. Periksa jaringan Anda dan coba lagi.'
const POLA_JARINGAN = /failed to fetch|networkerror|network request failed|load failed|fetch failed|err_internet_disconnected|err_network|net::|typeerror: fetch/i
const galatJaringan = (pesan = '') => POLA_JARINGAN.test(String(pesan)) || (typeof navigator !== 'undefined' && navigator.onLine === false && /fetch|network|jaringan/i.test(String(pesan)))
// Database menjawab tetapi sedang kewalahan (batas waktu kueri, sambungan penuh): sementara, bukan kesalahan data
const PESAN_SIBUK = 'Database sedang sibuk. Tunggu sebentar lalu coba lagi.'
const POLA_SIBUK = /statement timeout|lock timeout|timed out|too many (clients|connections)|connection pool|upstream|bad gateway|service unavailable/i
export const galatSibuk = (e) => ['57014', '55P03', '53300', '53400', 'PGRST000', 'PGRST001', 'PGRST002', 'PGRST003'].includes(String(e?.code || '')) || POLA_SIBUK.test(String(e?.message || e || ''))
export const pesanRamah = (pesan = '') => (galatJaringan(pesan) ? PESAN_LURING : galatSibuk({ message: pesan }) ? PESAN_SIBUK : String(pesan))
