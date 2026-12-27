<script setup>
// Ubah pajak satu transaksi dari menu Pajak/Buku Kas. Centangnya sama dengan "Pajak yang dikenakan" di formulir Belanja,
// jadi mengubah di salah satu tempat langsung berlaku di tempat lain.
import { ref, reactive, computed } from 'vue'
import { useBelanja } from '@/stores/belanja'
import { useKas } from '@/stores/kas'
import { useAuth } from '@/stores/auth'
import { useNotifikasi } from '@/stores/notifikasi'
import { ubahBelanjaKas } from '@/services/kas'
import { kandidatPajak, pajakTerpilih, peringatanPajak, susunPajak, centangDariManual } from '@/utils/pajak'
import { konfirmasi } from '@/utils/konfirmasi'
import { salin } from '@/utils/belanja'
import { WARNA_PAJAK } from '@/config/pajak'
import { rupiah, tanggalPanjang } from '@/utils/format'
import Laci from '@/components/Laci.vue'
import Ikon from '@/components/Ikon.vue'
import CentangPajak from '@/components/pajak/CentangPajak.vue'

const props = defineProps({ belanja: { type: Object, required: true } })
const emit = defineEmits(['tutup', 'berubah'])
const belanjaStore = useBelanja()
const kas = useKas()
const auth = useAuth()
const notif = useNotifikasi()

const b = computed(() => props.belanja)
const f = reactive({ pajak_pilih: { ...(b.value.pajak_pilih || {}) }, pajak_nilai: { ...(b.value.pajak_nilai || {}) } })
// Pajak manual/migrasi dibaca menjadi centang; yang tidak punya pasangan di daftar tetap disimpan apa adanya
const sisa = ref([])
if (b.value.pajak_manual || ((b.value.pajak || []).length && !Object.keys(f.pajak_pilih).length && b.value.sumber === 'migrasi')) {
  const h = centangDariManual(salin(b.value))
  f.pajak_pilih = h.pajak_pilih; f.pajak_nilai = h.pajak_nilai; sisa.value = h.sisa
}
const isi = computed(() => ({ ...b.value, ...f }))
const kandidat = computed(() => kandidatPajak(isi.value))
const terpilih = computed(() => pajakTerpilih(isi.value))
const total = computed(() => [...terpilih.value, ...sisa.value].reduce((s, p) => s + p.nilai, 0))
const diubah = computed(() => Object.keys(f.pajak_pilih).length > 0 || Object.keys(f.pajak_nilai).length > 0)
const peringatan = computed(() => peringatanPajak(b.value))
const setoran = computed(() => kas.kewajiban.filter((p) => p.id_belanja === b.value.id && p.id_setoran))
const bisa = computed(() => auth.bisa('belanja'))
const menyimpan = ref(false)

async function simpan() {
  const pajak = [...susunPajak(isi.value, b.value.pajak || []), ...sisa.value]
  const hilang = setoran.value.filter((p) => !pajak.some((x) => x.jenis === p.jenis && Math.round(x.nilai) === Math.round(p.nilai)))
  if (hilang.length && !(await konfirmasi(`${hilang.map((p) => `${p.jenis} ${rupiah(p.nilai)}`).join(', ')} sudah tercatat disetor${hilang[0].ntpn ? ` (NTPN ${hilang[0].ntpn})` : ''}. Tetap ubah pajaknya?`, { nada: 'peringatan' }))) return
  menyimpan.value = true
  try {
    const ubah = { pajak, pajak_pilih: f.pajak_pilih, pajak_nilai: f.pajak_nilai, pajak_manual: sisa.value.length > 0 }
    await ubahBelanjaKas(b.value, ubah, `Mengubah pajak menjadi ${pajak.length ? pajak.map((p) => `${p.jenis} ${rupiah(p.nilai)}`).join(', ') : 'tanpa pajak'}`)
    belanjaStore.ganti({ ...b.value, ...ubah })
    notif.kabari('Pajak transaksi tersimpan, sama di menu Belanja.')
    emit('berubah')
    emit('tutup')
  } catch (e) { notif.kabari(e.message, 'galat') } finally { menyimpan.value = false }
}
</script>

<template>
  <Laci judul="Pajak transaksi" :subjudul="b.nama_pekerjaan" ikon="Percent" lebar="max-w-2xl" @tutup="emit('tutup')">
    <div class="space-y-5 p-4 sm:p-5">
      <div class="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
        <div class="rounded-xl bg-blue-50 p-2.5 dark:bg-blue-950/30"><p class="text-[11px] text-slate-500">Nilai</p><p class="angka font-bold">{{ rupiah(b.total) }}</p></div>
        <div class="rounded-xl bg-teal-50 p-2.5 dark:bg-teal-950/30"><p class="text-[11px] text-slate-500">Cara</p><p class="font-bold">{{ b.jenis === 'honor' ? 'Honor/transpor' : b.cara === 'siplah' ? 'SIPLah' : 'Non-SIPLah' }}</p></div>
        <div class="rounded-xl bg-amber-50 p-2.5 dark:bg-amber-950/30"><p class="text-[11px] text-slate-500">Penyedia</p><p class="truncate font-bold">{{ b.jenis === 'honor' ? `${(b.penerima || []).length} orang` : b.rekanan?.nama_usaha || '-' }}</p></div>
        <div class="rounded-xl bg-violet-50 p-2.5 dark:bg-violet-950/30"><p class="text-[11px] text-slate-500">Status penyedia</p>
          <p class="text-xs font-bold">{{ b.jenis === 'honor' ? '—' : `${b.rekanan?.status_pkp ? 'PKP' : 'Non-PKP'} · ${b.rekanan?.npwp ? 'ber-NPWP' : 'tanpa NPWP'}` }}</p></div>
      </div>

      <div v-for="w in peringatan" :key="w" class="flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-950/40 dark:text-amber-300"><Ikon nama="TriangleAlert" :ukuran="17" class="mt-0.5 shrink-0" /> {{ w }}</div>

      <section :class="['space-y-3', !bisa && 'pointer-events-none opacity-80']">
        <h3 class="judul-bagian"><span class="grid h-7 w-7 place-items-center rounded-lg ikon-chip-kuning"><Ikon nama="Percent" :ukuran="15" /></span> <span class="flex-1">Pajak yang dikenakan</span>
          <button v-if="diubah && bisa" type="button" class="tombol-garis py-1.5 text-xs" @click="f.pajak_pilih = {}; f.pajak_nilai = {}"><Ikon nama="RotateCcw" :ukuran="14" /> Kembalikan usulan</button></h3>
        <CentangPajak v-model:pilih="f.pajak_pilih" v-model:nilai="f.pajak_nilai" :kandidat="kandidat" kosong="Tidak ada pajak untuk transaksi ini." />
        <div v-for="(p, i) in sisa" :key="i" class="flex items-center gap-3 rounded-xl border border-biru bg-biru/5 p-3 text-sm dark:bg-blue-950/30">
          <span :class="['lencana shrink-0', WARNA_PAJAK[p.jenis]]">{{ p.jenis }}</span><span class="min-w-0 flex-1 truncate text-xs text-slate-500">{{ p.ket || 'Catatan lama' }}</span><b class="angka">{{ rupiah(p.nilai) }}</b>
          <button type="button" class="grid h-7 w-7 place-items-center rounded-lg text-rose-600 hover:bg-rose-50" :aria-label="`Hapus ${p.jenis}`" @click="sisa.splice(i, 1)"><Ikon nama="X" :ukuran="15" /></button>
        </div>
        <p class="flex justify-between border-t border-slate-200 pt-2 text-sm font-semibold dark:border-slate-700"><span>Total pajak</span><span class="angka">{{ rupiah(total) }}</span></p>
      </section>

      <div v-if="b.jenis === 'honor' && (b.penerima || []).length" class="space-y-1 rounded-xl bg-slate-50 p-3 text-xs dark:bg-slate-800/50">
        <p v-for="(p, i) in b.penerima" :key="i" class="flex justify-between gap-2"><span class="truncate">{{ p.nama }} — {{ p.alasan_pph21 || `tarif ${p.tarif_pph21}%` }}</span><span class="angka shrink-0">{{ rupiah(p.bruto) }} → {{ rupiah(p.pph21) }}</span></p>
      </div>
      <p class="text-xs text-slate-500">Lunas {{ tanggalPanjang(b.tgl_lunas) }}.</p>
    </div>
    <template #kaki>
      <button v-if="bisa" class="tombol-utama" :disabled="menyimpan" @click="simpan"><Ikon :nama="menyimpan ? 'RefreshCw' : 'Save'" :ukuran="17" :class="menyimpan && 'animate-spin'" /> Simpan pajak</button>
      <RouterLink :to="`/belanja/lihat/${b.id}`" class="tombol ml-auto text-biru"><Ikon nama="ExternalLink" :ukuran="16" /> Transaksi</RouterLink>
    </template>
  </Laci>
</template>
