<script setup>
// Ekspor & Impor → Jurnal Dana BOS (Google Sheets): satu spreadsheet per tahun anggaran di folder Drive SIBOS/Jurnal,
// berisi lembar "🏆 SIMAKDA" dan "📈 TAX" seperti Jurnal Dana BOS lama. Dibuat/diperbarui lewat Penghubung (v15);
// bila "Perbarui otomatis" aktif, setiap perubahan transaksi di SIBOS ikut terkirim (lihat SinkronJurnal).
import { ref, computed, onMounted, watch } from 'vue'
import { useAuth } from '@/stores/auth'
import { useKas } from '@/stores/kas'
import { useBelanja } from '@/stores/belanja'
import { useRkas } from '@/stores/rkas'
import { useNotifikasi } from '@/stores/notifikasi'
import { modePratinjau } from '@/services/supabase'
import { jurnalDariStore, kirimJurnal, simpanInfoJurnal } from '@/services/jurnal'
import { keadaanJurnal, muatKeadaanJurnal } from '@/composables/jurnal'
import { formatWaktuRelatif } from '@/utils/format'
import Ikon from '@/components/Ikon.vue'

const auth = useAuth()
const kas = useKas()
const belanja = useBelanja()
const rkas = useRkas()
const notif = useNotifikasi()
const memuat = ref(true)
const sibuk = ref(false)

async function siapkan() {
  memuat.value = true
  try {
    await kas.muat()
    if (rkas.tahun !== kas.tahun || !rkas.sudahDimuat()) await rkas.gantiTahun(kas.tahun)
    if (!modePratinjau) await muatKeadaanJurnal(kas.tahun)
  } finally { memuat.value = false }
}
onMounted(siapkan)
watch(() => kas.tahun, (t, l) => { if (l && t !== l) siapkan() })

const info = computed(() => (keadaanJurnal.tahun === kas.tahun ? keadaanJurnal.info : null))
const isi = computed(() => (memuat.value ? null : jurnalDariStore({ kas, belanja, rkas })))
const sinkron = computed(() => !!info.value?.sidik && info.value.sidik === isi.value?.sidik)

async function perbarui() {
  if (modePratinjau) { notif.kabari('Mode Pratinjau: jurnal spreadsheet hanya bisa dibuat di SIBOS asli.', 'galat'); return }
  sibuk.value = true
  try {
    keadaanJurnal.info = await kirimJurnal(kas.tahun, isi.value.j, isi.value.sidik, info.value || { otomatis: true })
    keadaanJurnal.tahun = kas.tahun
    keadaanJurnal.galat = ''
    notif.kabari(`Jurnal ${kas.tahun} diperbarui: ${isi.value.j.jumlah.simakda} baris SIMAKDA, ${isi.value.j.jumlah.tax} baris TAX.`)
  } catch (e) { notif.kabari(e.message, 'galat') } finally { sibuk.value = false }
}
async function alihOtomatis() {
  if (!info.value) return
  const baru = { ...info.value, otomatis: !info.value.otomatis }
  try {
    await simpanInfoJurnal(kas.tahun, baru, `Jurnal spreadsheet ${kas.tahun}: perbarui otomatis ${baru.otomatis ? 'aktif' : 'nonaktif'}`)
    keadaanJurnal.info = baru
  } catch (e) { notif.kabari(e.message, 'galat') }
}
</script>

<template>
  <section class="kartu space-y-4 p-5" data-tur="data-jurnal">
    <div class="flex flex-wrap items-start gap-3">
      <span class="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300"><Ikon nama="Sheet" :ukuran="22" /></span>
      <div class="min-w-[14rem] flex-1">
        <h3 class="judul-bagian">Jurnal Dana BOS {{ kas.tahun }} (Google Sheets)</h3>
        <p class="text-xs text-slate-500">Lembar <b>🏆 SIMAKDA</b> (BKU per BNU, saldo, tanda pajak), <b>📈 TAX</b> (pajak per transaksi), <b>📈 Ototax</b> (rekap pajak otomatis berupa rumus) <b>📖 Ketentuan</b>, <b>🏪 Rekanan</b> (database penyedia + riwayat transaksinya), <b>📦 Transaksi Rekanan</b> dan <b>🛒 SIPLah</b> (penyedia, NPWP, pesanan s.d. BAST, nilai), diperbarui dari SIBOS. Satu spreadsheet per tahun anggaran di folder Drive SIBOS → Jurnal. Kolom yang Bapak tambahkan di kanan kolom <i>ID SIBOS</i> tidak ditimpa.</p>
      </div>
    </div>

    <div v-if="memuat" class="text-sm text-slate-500"><Ikon nama="RefreshCw" class="inline animate-spin" :ukuran="15" /> Menyiapkan data…</div>
    <template v-else>
      <div class="grid gap-2 sm:grid-cols-3">
        <div class="rounded-xl border border-slate-200 p-3 dark:border-slate-700">
          <p class="text-[11px] text-slate-500">Status</p>
          <p class="flex items-center gap-1.5 font-semibold">
            <Ikon :nama="!info ? 'CircleHelp' : sinkron ? 'CircleCheck' : 'RefreshCcw'" :ukuran="16" :class="!info ? 'text-slate-400' : sinkron ? 'text-emerald-500' : 'text-amber-500'" />
            {{ !info ? 'Belum dibuat' : sinkron ? 'Sudah sama dengan SIBOS' : 'Ada perubahan belum terkirim' }}
          </p>
          <p v-if="info?.waktu" class="text-[11px] text-slate-500">Terakhir {{ formatWaktuRelatif(info.waktu) }}</p>
        </div>
        <div class="rounded-xl border border-slate-200 p-3 dark:border-slate-700">
          <p class="text-[11px] text-slate-500">Isi saat ini</p>
          <p class="font-semibold"><span class="angka">{{ isi?.j.jumlah.simakda || 0 }}</span> baris SIMAKDA · <span class="angka">{{ isi?.j.jumlah.tax || 0 }}</span> baris TAX · <span class="angka">{{ isi?.j.jumlah.rekanan || 0 }}</span> rekanan · <span class="angka">{{ isi?.j.jumlah.siplah || 0 }}</span> SIPLah</p>
        </div>
        <button class="rounded-xl border border-slate-200 p-3 text-left dark:border-slate-700" :disabled="!info || !auth.isAdmin" @click="alihOtomatis">
          <p class="text-[11px] text-slate-500">Perbarui otomatis</p>
          <p class="flex items-center gap-2 font-semibold"><span :class="['relative inline-block h-5 w-9 rounded-full transition', info?.otomatis ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-600']"><span :class="['absolute top-0.5 h-4 w-4 rounded-full bg-white transition', info?.otomatis ? 'left-[1.1rem]' : 'left-0.5']" /></span> {{ info?.otomatis ? 'Aktif' : 'Nonaktif' }}</p>
          <p class="text-[11px] text-slate-500">Terkirim ±15 detik setelah ada perubahan</p>
        </button>
      </div>
      <p v-if="info && (info.versi_penghubung || 15) < 17" class="flex gap-2 rounded-xl bg-amber-50 p-3 text-xs text-amber-800 dark:bg-amber-950/40 dark:text-amber-200"><Ikon nama="Info" :ukuran="15" class="shrink-0" /> Lembar 🏪 Rekanan, 📦 Transaksi Rekanan dan 🛒 SIPLah memerlukan Kode.gs versi 17. Perbarui Kode.gs, Terapkan → Kelola deployment → Versi baru, lalu tekan Perbarui sekarang.</p>
      <p v-if="keadaanJurnal.galat" class="flex gap-2 rounded-xl bg-rose-50 p-3 text-xs text-rose-700 dark:bg-rose-950/40 dark:text-rose-300"><Ikon nama="TriangleAlert" :ukuran="15" class="shrink-0" /> {{ keadaanJurnal.galat }}</p>
      <div class="flex flex-wrap gap-2">
        <button v-if="auth.isAdmin" class="tombol-utama" :disabled="sibuk" @click="perbarui"><Ikon :nama="sibuk ? 'RefreshCw' : info ? 'RefreshCcw' : 'FilePlus2'" :ukuran="17" :class="sibuk && 'animate-spin'" /> {{ info ? 'Perbarui sekarang' : 'Buat jurnal' }}</button>
        <a v-if="info?.url" :href="info.url" target="_blank" rel="noopener" class="tombol-garis"><Ikon nama="ExternalLink" :ukuran="17" class="text-emerald-600" /> Buka jurnal</a>
      </div>
      <p class="text-[11px] text-slate-500">Memerlukan Penghubung Apps Script versi 17 (Pengaturan → Drive &amp; Cadangan). Jurnal lama Bapak tidak diubah — SIBOS membuat spreadsheet baru "📈 Jurnal SIBOS {{ kas.tahun }}".</p>
    </template>
  </section>
</template>
