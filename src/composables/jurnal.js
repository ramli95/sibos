// Status Jurnal spreadsheet yang dipakai bersama oleh SinkronJurnal (otomatis) dan PanelJurnal (Ekspor & Impor)
import { reactive } from 'vue'
import { muatInfoJurnal } from '@/services/jurnal'

export const keadaanJurnal = reactive({ tahun: null, info: null, kirim: null, galat: '' })

export async function muatKeadaanJurnal(tahun) {
  keadaanJurnal.tahun = tahun
  keadaanJurnal.info = await muatInfoJurnal(tahun)
  return keadaanJurnal.info
}
