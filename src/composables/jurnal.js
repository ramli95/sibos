// Status Jurnal spreadsheet yang dipakai bersama oleh SinkronJurnal (otomatis) dan PanelJurnal (Ekspor & Impor)
import { reactive, ref, computed, watch, onBeforeUnmount } from 'vue'
import { muatInfoJurnal } from '@/services/jurnal'
import { muatSatu } from '@/services/catatan'
import { padaPerubahan } from '@/services/basisdata'
import { modePratinjau } from '@/services/supabase'
import { useRingkasReviu } from './reviu'
import { useRekon } from '@/stores/rekon'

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

/**
 * Bahan lembar tambahan jurnal (Reviu SPJ, Rekonsiliasi, Monev) yang tidak ada di store kas/belanja/rkas.
 * siap = semua sudah termuat untuk tahun kas.tahun (jurnal baru dikirim setelah siap agar lembar tidak terkirim kosong).
 */
export function useTambahanJurnal({ kas, belanja, rkas }) {
  const reviu = useRingkasReviu({ kas, belanja, rkas })
  const rekon = useRekon()
  const monev = ref(null)
  const tahunMonev = ref(null)
  async function muatMonev() {
    const t = kas.tahun
    const [t1, t2] = await Promise.all([muatSatu('monev', `${t}-T1`).catch(() => null), muatSatu('monev', `${t}-T2`).catch(() => null)])
    monev.value = { t1, t2 }
    tahunMonev.value = t
  }
  async function muat() {
    if (!kas.tahun) return
    await Promise.all([reviu.muat().catch(() => {}), rekon.muat(kas.tahun).catch(() => {}), muatMonev()])
  }
  const siap = computed(() => reviu.siap.value && tahunMonev.value === kas.tahun && (modePratinjau || rekon.tahun === kas.tahun) && !rekon.memuat)
  const tambahan = computed(() => (siap.value ? {
    namaKegiatan: (k) => rkas.nama?.kegiatan?.(k) || '',
    reviu: { hasil: reviu.hasil.value, status: reviu.simpan.value?.status || {} },
    rekon: { hasil: rekon.hasilSemua, selesai: [...rekon.selesai], kecuali: rekon.atur?.kecuali || [] },
    monev: monev.value || {},
  } : null))
  // Perubahan dari perangkat ini (status reviu, monev) ikut terbawa ke jurnal
  const lepas = padaPerubahan((akar) => {
    if (akar.has('monev')) muatMonev()
    if (akar.has('sekolah')) reviu.muat().catch(() => {})
  })
  onBeforeUnmount(lepas)
  watch(() => kas.tahun, (t, l) => { if (t && l && t !== l) muat() })
  return { muat, siap, tambahan }
}
