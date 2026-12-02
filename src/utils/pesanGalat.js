// Pesan galat ramah: kegagalan jaringan ("Failed to fetch", "NetworkError", "Load failed") → pesan singkat berbahasa Indonesia
export const PESAN_LURING = 'Tidak ada koneksi internet. Periksa jaringan Anda dan coba lagi.'
const POLA_JARINGAN = /failed to fetch|networkerror|network request failed|load failed|fetch failed|err_internet_disconnected|err_network|net::|typeerror: fetch/i
export const galatJaringan = (pesan = '') => POLA_JARINGAN.test(String(pesan)) || (typeof navigator !== 'undefined' && navigator.onLine === false && /fetch|network|jaringan/i.test(String(pesan)))
export const pesanRamah = (pesan = '') => (galatJaringan(pesan) ? PESAN_LURING : String(pesan))
