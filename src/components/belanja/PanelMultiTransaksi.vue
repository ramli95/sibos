<script setup>
// Kartu langkah 4: berkas "Multi - Transaksi" CMS Bank Sulselbar untuk penerima honor/transpor (banyak penerima sekaligus).
// Data diambil otomatis dari penerima + Data Pegawai (rekening Bank Sulselbar, nomor WA); bisa diubah per orang lalu diunduh .xlsx.
import { computed, ref } from 'vue'
import Ikon from '@/components/Ikon.vue'
import Laci from '@/components/Laci.vue'
import { rupiah } from '@/utils/format'
import { salinTeks } from '@/utils/salin'
import { useNotifikasi } from '@/stores/notifikasi'
import { barisMulti, ingatanMulti, keteranganMulti, unduhMulti, KOLOM_MULTI } from '@/utils/multiTransaksi'

const props = defineProps({
  f: { type: Object, required: true },
  penerima: { type: Array, default: () => [] }, // hasil rapikanPenerima
  bahan: { type: Object, default: null },
  daftarBelanja: { type: Array, default: () => [] },
  idUbah: { type: String, default: null },
})
const f = props.f
const emit = defineEmits(['ubah']) // dipakai halaman rincian untuk menyimpan isian
const notif = useNotifikasi()
const buka = ref(false)
const mengunduh = ref(false)

const atur = () => (f.multi_transaksi ||= { nominal: '', nip_kosong: 'urut', data: {} })
const ingatan = computed(() => ingatanMulti(props.daftarBelanja, props.idUbah))
const baris = computed(() => barisMulti(props.penerima, f, props.bahan || {}, ingatan.value))
const total = computed(() => baris.value.reduce((s, b) => s + b.nominal, 0))
const bermasalah = computed(() => baris.value.filter((b) => b.cek.length))
const modeNominal = computed({
  get: () => f.multi_transaksi?.nominal || (f.cara_pajak === 'potong' || !f.cara_pajak ? 'bersih' : 'bruto'),
  set: (v) => { atur().nominal = v; emit('ubah') },
})
const nipKosong = computed({ get: () => f.multi_transaksi?.nip_kosong || 'urut', set: (v) => { atur().nip_kosong = v; emit('ubah') } })

function ubah(b, kolom, nilai) {
  const d = (atur().data ||= {})
  const x = { ...(d[b.kunci] || {}) }
  const v = String(nilai ?? '').trim()
  if (v) x[kolom] = v; else delete x[kolom]
  if (Object.keys(x).length) d[b.kunci] = x; else delete d[b.kunci]
  emit('ubah')
}
const diubah = (b, kolom) => !!f.multi_transaksi?.data?.[b.kunci]?.[kolom]

const namaBerkas = computed(() => `Multi-Transaksi ${String(f.nama_pekerjaan || 'Honor').slice(0, 60)}.xlsx`)
async function unduh() {
  if (!baris.value.length) return
  mengunduh.value = true
  try {
    await unduhMulti(baris.value, namaBerkas.value)
    notif.kabari(bermasalah.value.length ? `Berkas diunduh. ${bermasalah.value.length} penerima masih perlu diperiksa.` : 'Berkas Multi-Transaksi diunduh. Unggah di CMS Bank Sulselbar.')
  } catch (e) {
    notif.kabari('Gagal membuat berkas: ' + (e?.message || e), 'galat')
  } finally { mengunduh.value = false }
}
</script>

<template>
  <div class="rounded-xl border border-sky-200 bg-gradient-to-br from-sky-50 to-cyan-50 p-3 dark:border-sky-900 dark:from-sky-950/30 dark:to-cyan-950/20">
    <div class="flex flex-wrap items-center gap-3">
      <span class="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-sky-600 text-white shadow"><Ikon nama="Landmark" :ukuran="19" /></span>
      <div class="min-w-0 flex-1">
        <p class="text-sm font-bold text-sky-900 dark:text-sky-100">Upload Multi-Transaksi CMS Bank Sulselbar</p>
        <p class="text-xs text-sky-800/80 dark:text-sky-200/80">{{ baris.length }} penerima · <b class="angka">{{ rupiah(total) }}</b> ·
          <span v-if="bermasalah.length" class="font-semibold text-amber-700 dark:text-amber-300">{{ bermasalah.length }} perlu diperiksa</span>
          <span v-else class="font-semibold text-emerald-700 dark:text-emerald-300">data lengkap</span></p>
      </div>
      <button type="button" class="tombol-garis bg-white py-1.5 text-xs dark:bg-slate-900" @click="buka = true"><Ikon nama="ListChecks" :ukuran="14" /> Periksa</button>
      <button type="button" class="tombol bg-sky-600 py-1.5 text-xs text-white hover:bg-sky-700" :disabled="!baris.length || mengunduh" @click="unduh">
        <Ikon :nama="mengunduh ? 'RefreshCw' : 'FileSpreadsheet'" :ukuran="14" :class="mengunduh && 'animate-spin'" /> Unduh .xlsx</button>
    </div>
  </div>

  <Laci v-if="buka" judul="Multi-Transaksi Bank Sulselbar" subjudul="Daftar transaksi untuk diunggah di CMS (format BPD)" ikon="Landmark" lebar="max-w-4xl" @tutup="buka = false">
    <div class="space-y-4 p-5">
      <!-- Pengaturan -->
      <div class="grid gap-3 sm:grid-cols-2">
        <div class="rounded-xl border border-slate-200 p-3 dark:border-slate-700">
          <p class="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300"><Ikon nama="Banknote" :ukuran="14" class="text-emerald-600" /> Nominal yang ditransfer</p>
          <div class="flex gap-1.5">
            <label v-for="[v, l] in [['bersih', 'Diterima (setelah PPh 21)'], ['bruto', 'Bruto']]" :key="v" :class="['flex-1 cursor-pointer rounded-lg border px-2 py-1.5 text-center text-xs font-semibold', modeNominal === v ? 'border-emerald-500 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200' : 'border-slate-200 dark:border-slate-700']">
              <input v-model="modeNominal" type="radio" :value="v" class="sr-only" />{{ l }}</label>
          </div>
        </div>
        <div class="rounded-xl border border-slate-200 p-3 dark:border-slate-700">
          <p class="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300"><Ikon nama="IdCard" :ukuran="14" class="text-violet-600" /> Penerima tanpa NIP</p>
          <div class="flex gap-1.5">
            <label v-for="[v, l] in [['urut', 'Nomor urut 10001…'], ['kosong', 'Dikosongkan']]" :key="v" :class="['flex-1 cursor-pointer rounded-lg border px-2 py-1.5 text-center text-xs font-semibold', nipKosong === v ? 'border-violet-500 bg-violet-50 text-violet-800 dark:bg-violet-950/40 dark:text-violet-200' : 'border-slate-200 dark:border-slate-700']">
              <input v-model="nipKosong" type="radio" :value="v" class="sr-only" />{{ l }}</label>
          </div>
        </div>
      </div>

      <!-- Keterangan CMS -->
      <div class="flex items-center gap-2 rounded-xl bg-slate-50 p-2.5 text-sm dark:bg-slate-800/50">
        <Ikon nama="MessageSquareText" :ukuran="15" class="shrink-0 text-sky-600" />
        <span class="min-w-0 flex-1"><span class="block text-[11px] text-slate-500">Keterangan di CMS (maks. 100 karakter)</span><span class="block truncate font-medium">{{ keteranganMulti(f) }}</span></span>
        <button type="button" class="tombol-garis py-1 text-xs" @click="salinTeks(keteranganMulti(f), 'Keterangan disalin.')"><Ikon nama="Copy" :ukuran="13" /> Salin</button>
      </div>

      <!-- Daftar per penerima -->
      <div class="space-y-2">
        <div v-for="(b, i) in baris" :key="b.kunci" :class="['rounded-xl border p-3', b.cek.length ? 'border-amber-300 bg-amber-50/50 dark:border-amber-800 dark:bg-amber-950/20' : 'border-slate-200 dark:border-slate-700']">
          <div class="mb-2 flex items-center gap-2">
            <span class="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-sky-100 text-[11px] font-bold text-sky-700 dark:bg-sky-900/40 dark:text-sky-300">{{ i + 1 }}</span>
            <b class="min-w-0 flex-1 truncate text-sm">{{ b.nama }}</b>
            <span class="lencana bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"><Ikon :nama="b.sumber === 'luar' ? 'UserRound' : 'BadgeCheck'" :ukuran="12" /> {{ b.sumber === 'luar' ? 'Luar sekolah' : 'Pegawai' }}</span>
            <b class="angka text-sm text-emerald-700 dark:text-emerald-300">{{ rupiah(b.nominal) }}</b>
          </div>
          <div class="grid gap-2 sm:grid-cols-4">
            <label class="text-[11px] text-slate-500">NIP<span v-if="b.nipOtomatis && b.nip" class="ml-1 text-violet-600">(otomatis)</span>
              <input :value="diubah(b, 'nip') ? b.nip : (b.nipOtomatis ? '' : b.nip)" :placeholder="b.nipOtomatis ? b.nip || 'kosong' : ''" inputmode="numeric" class="masukan kode py-1.5 text-xs" @change="ubah(b, 'nip', $event.target.value)" /></label>
            <label class="text-[11px] text-slate-500">Nama di rekening
              <input :value="b.nama" class="masukan py-1.5 text-xs uppercase" @change="ubah(b, 'nama', $event.target.value.toUpperCase())" /></label>
            <label class="text-[11px] text-slate-500">No. HP
              <input :value="b.no_tlp" inputmode="tel" class="masukan kode py-1.5 text-xs" placeholder="08…" @change="ubah(b, 'no_tlp', $event.target.value)" /></label>
            <label class="text-[11px] text-slate-500">No. rekening<span v-if="b.bank" class="ml-1">({{ b.bank }})</span>
              <input :value="b.no_rek" inputmode="numeric" class="masukan kode py-1.5 text-xs" placeholder="13…" @change="ubah(b, 'no_rek', $event.target.value)" /></label>
          </div>
          <p v-if="b.cek.length" class="mt-1.5 flex flex-wrap gap-1.5">
            <span v-for="c in b.cek" :key="c" class="lencana bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200"><Ikon nama="TriangleAlert" :ukuran="12" /> {{ c }}</span></p>
        </div>
        <p v-if="!baris.length" class="rounded-xl bg-slate-50 p-4 text-center text-sm text-slate-500 dark:bg-slate-800/50">Belum ada penerima.</p>
      </div>

      <div class="flex items-center justify-between rounded-xl bg-navy p-3 text-white">
        <span class="text-sm">{{ baris.length }} transaksi</span><b class="angka text-lg">{{ rupiah(total) }}</b>
      </div>
      <p class="text-xs text-slate-500">Kolom berkas: {{ KOLOM_MULTI.join(' · ') }} (Sheet1, sesuai contoh BPD). Rekening & nomor HP diambil dari Data Pegawai (rekening Bank Sulselbar diutamakan); isian yang diubah di sini tersimpan bersama transaksi dan dipakai lagi untuk transaksi berikutnya. Di CMS: Transaksi Non Tunai → Multi - Transaksi → Upload File.</p>
    </div>
    <template #kaki>
      <button class="tombol bg-sky-600 text-white hover:bg-sky-700" :disabled="!baris.length || mengunduh" @click="unduh"><Ikon :nama="mengunduh ? 'RefreshCw' : 'Download'" :ukuran="17" :class="mengunduh && 'animate-spin'" /> Unduh .xlsx</button>
      <button class="tombol-garis" @click="buka = false">Selesai</button>
    </template>
  </Laci>
</template>
