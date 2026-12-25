// Ringkasan Reviu SPJ untuk Dasbor & Tutup Buku: menjalankan pemeriksaan yang sama dengan Laporan → Reviu SPJ
// (ambang & status tindak lanjut dari sekolah/pra_reviu_<tahun>), lalu menghitung temuan yang masih "perlu tindakan".
import { ref, computed, watch } from 'vue'
import { periksaSpj } from '@/utils/reviuSpj'
import { AMBANG_AWAL } from '@/config/reviuSpj'
import { modePratinjau } from '@/services/supabase'
import { muatPegawai } from '@/services/master'
import { muatProfilSekolah } from '@/services/cetak'
import { muatSatu } from '@/services/catatan'

export function useRingkasReviu({ kas, belanja, rkas }) {
  const pegawai = ref(null)
  const profil = ref({})
  const simpan = ref({})
  const siap = ref(false)
  async function muat() {
    const [pg, pr] = await Promise.all([
      pegawai.value ? pegawai.value : modePratinjau ? import('@/services/contohBelanja').then((m) => m.PEGAWAI) : muatPegawai({ denganRahasia: false }).catch(() => []),
      muatProfilSekolah().catch(() => ({})),
    ])
    pegawai.value = pg; profil.value = pr || {}
    simpan.value = (await muatSatu('sekolah', `pra_reviu_${kas.tahun}`).catch(() => null)) || {}
    siap.value = true
  }
  watch(() => kas.tahun, () => { if (siap.value) muat() })
  const ambang = computed(() => ({ ...AMBANG_AWAL, honor_persen: Number(profil.value.batas_honor_persen) || (/swasta/i.test(profil.value.status || '') ? 40 : 20), ...(simpan.value.ambang || {}) }))
  const hasil = computed(() => (siap.value ? periksaSpj({ tahun: kas.tahun, belanja: belanja.daftar, kewajiban: kas.kewajiban, uraian: rkas.uraian, pagu: Number(rkas.versiBerlaku?.pagu) || 0, pegawai: pegawai.value || [], baris: kas.baris, tutup: kas.tutup, ambang: ambang.value }) : null))
  const terbuka = computed(() => (hasil.value?.temuan || []).filter((t) => (simpan.value.status?.[t.id]?.status || 'perlu') === 'perlu'))
  const hitung = computed(() => ({ tinggi: terbuka.value.filter((t) => t.prioritas === 'tinggi').length, sedang: terbuka.value.filter((t) => t.prioritas === 'sedang').length, rendah: terbuka.value.filter((t) => t.prioritas === 'rendah').length }))
  return { muat, siap, hasil, terbuka, hitung, simpan }
}
