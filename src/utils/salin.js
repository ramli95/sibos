// Salin teks ke papan klip (no. 17: nama pekerjaan untuk transaksi CMS bank)
import { useNotifikasi } from '@/stores/notifikasi'

export async function salinTeks(teks, pesan = 'Disalin ke papan klip.') {
  const notif = useNotifikasi()
  const t = String(teks || '').trim()
  if (!t) return
  try {
    await navigator.clipboard.writeText(t)
  } catch {
    // cadangan untuk peramban lama / tanpa izin papan klip
    const ta = document.createElement('textarea')
    ta.value = t
    ta.style.position = 'fixed'
    ta.style.opacity = '0'
    document.body.appendChild(ta)
    ta.select()
    document.execCommand('copy')
    ta.remove()
  }
  notif.kabari(pesan)
}
