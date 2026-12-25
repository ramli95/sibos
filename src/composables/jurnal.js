// Status Jurnal spreadsheet yang dipakai bersama oleh SinkronJurnal (otomatis) dan PanelJurnal (Ekspor & Impor)
import { reactive } from 'vue'
import { muatInfoJurnal } from '@/services/jurnal'

export const keadaanJurnal = reactive({ tahun: null, info: null, kirim: null, galat: '' })

export async function muatKeadaanJurnal(tahun) {
  keadaanJurnal.tahun = tahun
  let info = await muatInfoJurnal(tahun)
  // Tahun anggaran baru: bila jurnal tahun lalu diperbarui otomatis, jurnal tahun ini dibuat sendiri (spreadsheet baru)
  if (!info?.url) {
    const lalu = await muatInfoJurnal(Number(tahun) - 1)
    if (lalu?.url && lalu.otomatis) info = { ...(info || {}), tahun: Number(tahun), otomatis: true, lanjutan: true }
  }
  if (keadaanJurnal.tahun === tahun) keadaanJurnal.info = info
  return info
}
