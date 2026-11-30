// Pengganti confirm() bawaan peramban (no. 49): dialog persetujuan di tengah layar dengan tombol Ya / Batal.
// Pemakaian: if (!(await konfirmasi('Hapus data ini?'))) return
//   opsi: { judul, ya: 'Hapus', tidak: 'Batal', nada: 'bahaya' | 'peringatan' | 'info' }
import { reactive } from 'vue'

export const dialog = reactive({ buka: false, judul: '', pesan: '', ya: 'Ya', tidak: 'Batal', nada: 'info', selesai: null })

const BAHAYA = /\b(hapus|buang|batalkan|cabut|kosongkan|ganti|timpa|reset|nonaktif)/i

export function konfirmasi(pesan, opsi = {}) {
  if (dialog.selesai) dialog.selesai(false)
  const nada = opsi.nada || (BAHAYA.test(pesan) ? 'bahaya' : 'peringatan')
  const kataPertama = (String(pesan).match(/^(\w+)/) || [])[1] || ''
  Object.assign(dialog, {
    buka: true,
    judul: opsi.judul || (nada === 'bahaya' ? 'Yakin melanjutkan?' : 'Konfirmasi'),
    pesan: String(pesan),
    ya: opsi.ya || (nada === 'bahaya' && /^(Hapus|Buang|Batalkan|Cabut|Kosongkan|Ganti|Reset)$/i.test(kataPertama) ? kataPertama.charAt(0).toUpperCase() + kataPertama.slice(1).toLowerCase() : 'Ya, lanjutkan'),
    tidak: opsi.tidak || 'Batal',
    nada,
  })
  return new Promise((jawab) => {
    dialog.selesai = (hasil) => { dialog.buka = false; dialog.selesai = null; jawab(hasil) }
  })
}
