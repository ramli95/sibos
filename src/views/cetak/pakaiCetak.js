// Data bersama untuk menyusun dokumen cetak (Pusat Cetak & bundel bulanan Tutup Buku): profil, pejabat, pengaturan kertas, dan isi buku.
import { ref, computed, shallowRef, onMounted } from 'vue'
import { useKas } from '@/stores/kas'
import { useBelanja } from '@/stores/belanja'
import { useRkas } from '@/stores/rkas'
import { modePratinjau } from '@/services/supabase'
import { muatCetak, muatProfilSekolah, CETAK_AWAL } from '@/services/cetak'
import { muatPejabat, pejabatPada } from '@/services/pejabat'
import { muatReferensi } from '@/services/referensi'
import { PEJABAT_CONTOH } from '@/config/sekolahAwal'
import { KODE_PAJAK_SIMAKDA } from '@/utils/simakda'
import { sumberDanaArkas } from '@/utils/laporanArkas'

export function pakaiCetak() {
  const kas = useKas(), belanja = useBelanja(), rkas = useRkas()
  const profil = ref(null)
  const daftarPejabat = shallowRef([])
  const cetak = ref(structuredClone(CETAK_AWAL))
  const kodePajak = ref({ ...KODE_PAJAK_SIMAKDA })
  const siap = computed(() => !kas.memuat && !rkas.memuat && !belanja.memuat && !!profil.value)

  /** Buku kas, belanja, dan RKAS berlaku untuk tahun terpilih */
  async function muatData(tahun) {
    await kas.muat(tahun ? { tahun } : {})
    if (rkas.tahun !== kas.tahun) await rkas.gantiTahun(kas.tahun); else await rkas.muat()
    await rkas.pastikanBerlaku()
  }
  onMounted(async () => {
    cetak.value = await muatCetak().catch(() => structuredClone(CETAK_AWAL))
    daftarPejabat.value = modePratinjau ? PEJABAT_CONTOH : await muatPejabat().catch(() => [])
    profil.value = await muatProfilSekolah()
    try { // kode akun pajak SIMAKDA dari Referensi → Kode Pajak
      const r = await muatReferensi('pajak'), peta = { PPN: 'PPN', PPh21: 'PPh 21', PPh22: 'PPh 22', PPh23: 'PPh 23', 'PPh4(2)': 'PPh 4(2)' }
      r.butir.forEach((b) => { if (peta[b.kode] && b.kode_simakda) kodePajak.value[peta[b.kode]] = b.kode_simakda })
    } catch { /* pakai bawaan */ }
  })

  /** Penandatangan mengikuti Pengaturan → Pejabat pada tanggal dokumen */
  const pejabat = (jabatan, tanggal) => pejabatPada(daftarPejabat.value, jabatan, tanggal)
  const kini = new Date()
  /** Konteks untuk susunDokumen() pada tanggal tanda tangan tertentu */
  const konteks = (tanggal) => ({
    data: { belanja: belanja.daftar, kewajiban: kas.kewajiban, setoran: kas.setoran, baris: kas.baris, kas: kas.kas, bku: kas.bku, uraian: rkas.uraian || [], namaKegiatan: (k) => rkas.nama.kegiatan(k) },
    profil: profil.value, pejabat, tanggal, sumberDana: sumberDanaArkas(rkas.daftarVersi), nama: rkas.nama, versi: rkas.versiBerlaku, tahun: kas.tahun, kodePajak: kodePajak.value,
    bulanKini: kas.tahun === kini.getFullYear() ? kini.getMonth() : 11,
    tutup: (m) => { const id = `${kas.tahun}-${String(m + 1).padStart(2, '0')}`; return { isian: kas.tutupBulan(id), koran: kas.koran.find((k) => k.id === id) || null } },
  })
  return { profil, cetak, siap, muatData, pejabat, konteks }
}
