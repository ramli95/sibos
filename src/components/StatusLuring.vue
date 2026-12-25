<script setup>
// Indikator mode luring: SIBOS tetap bisa dipakai tanpa jaringan (data dibaca dari salinan di perangkat,
// perubahan masuk antrean) dan otomatis tersinkron begitu online. Juga menyalin data ke perangkat secara berkala.
import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue'
import Ikon from './Ikon.vue'
import { keadaanLuring as k } from '@/services/luring'
import { hangatkan, sinkronAntrean, daftarGagalLuring, ulangGagal, buangGagal } from '@/services/basisdata'
import { modePratinjau } from '@/services/supabase'
import { useAuth } from '@/stores/auth'
import { useNotifikasi } from '@/stores/notifikasi'

const auth = useAuth()
const notif = useNotifikasi()
const bukaGagal = ref(false)
const gagal = ref([])
let tiap = null

const tampil = computed(() => !modePratinjau && auth.pengguna && (k.luring || k.antrean > 0 || k.menyinkron))

// Selesai menyinkronkan antrean → beri tahu
watch(() => k.antrean, (baru, lama) => {
  if (lama > 0 && baru === 0 && !k.luring) notif.kabari(`${lama} perubahan yang dibuat saat luring sudah tersinkron ke database.`)
})
watch(() => k.gagal, (n, l) => { if (n > (l || 0)) notif.kabari(`${n} perubahan luring ditolak database saat disinkronkan. Ketuk tanda peringatan di atas untuk melihatnya.`, 'galat') })

async function lihatGagal() { gagal.value = await daftarGagalLuring(); bukaGagal.value = true }
async function ulang(no) { await ulangGagal(no); gagal.value = await daftarGagalLuring(); if (!gagal.value.length) bukaGagal.value = false }
async function buang(no) { await buangGagal(no); gagal.value = await daftarGagalLuring(); if (!gagal.value.length) bukaGagal.value = false }
const ringkasOps = (e) => [...new Set(e.ops.map((o) => o.jalur.split('/')[0]))].join(', ')
const waktu = (t) => (t ? new Date(t).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' }) : '')

onMounted(() => {
  if (modePratinjau) return
  tiap = setInterval(() => { if (auth.pengguna) { sinkronAntrean().then(() => hangatkan()) } }, 10 * 60 * 1000)
})
onBeforeUnmount(() => clearInterval(tiap))
</script>

<template>
  <div v-if="tampil || (!modePratinjau && auth.pengguna && k.gagal)" class="tanpa-cetak fixed left-1/2 top-3 z-50 flex -translate-x-1/2 items-center gap-2" data-tur="status-luring">
    <div v-if="k.luring" class="flex items-center gap-2 rounded-full bg-arang px-4 py-2 text-sm font-medium text-white shadow-lg">
      <Ikon nama="WifiOff" :ukuran="16" class="text-amber-300" />
      <span v-if="k.siap">Luring — tetap bisa bekerja<template v-if="k.antrean">, <b class="angka">{{ k.antrean }}</b> perubahan menunggu sinkron</template></span>
      <span v-else>Luring — data belum disalin ke perangkat ini, sebagian halaman mungkin kosong</span>
    </div>
    <div v-else-if="k.antrean || k.menyinkron" class="flex items-center gap-2 rounded-full bg-biru px-4 py-2 text-sm font-medium text-white shadow-lg">
      <Ikon nama="RefreshCw" :ukuran="16" class="animate-spin" /> Menyinkronkan <b class="angka">{{ k.antrean }}</b> perubahan luring…
    </div>
    <button v-if="k.gagal" class="flex items-center gap-1.5 rounded-full bg-amber-500 px-3 py-2 text-sm font-semibold text-white shadow-lg hover:bg-amber-600" @click="lihatGagal">
      <Ikon nama="TriangleAlert" :ukuran="16" /> <span class="angka">{{ k.gagal }}</span> gagal sinkron
    </button>
  </div>

  <div v-if="bukaGagal" class="tanpa-cetak fixed inset-0 z-[60] grid place-items-center bg-black/40 p-4" @click.self="bukaGagal = false">
    <div class="max-h-[80vh] w-full max-w-lg overflow-auto rounded-2xl bg-white p-5 shadow-2xl dark:bg-slate-900">
      <div class="mb-3 flex items-center gap-2">
        <span class="grid h-9 w-9 place-items-center rounded-xl bg-amber-100 text-amber-600"><Ikon nama="CloudAlert" :ukuran="18" /></span>
        <div class="flex-1"><p class="font-semibold">Perubahan luring yang ditolak</p><p class="text-xs text-slate-500">Biasanya karena hak akses atau data sudah dihapus di perangkat lain.</p></div>
        <button class="grid h-8 w-8 place-items-center rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800" aria-label="Tutup" @click="bukaGagal = false"><Ikon nama="X" :ukuran="16" /></button>
      </div>
      <ul class="space-y-2">
        <li v-for="e in gagal" :key="e.no" class="rounded-xl border border-slate-200 p-3 text-sm dark:border-slate-700">
          <p class="font-medium">{{ ringkasOps(e) }} · <span class="angka">{{ e.ops.length }}</span> operasi</p>
          <p class="text-xs text-slate-500">Dibuat {{ waktu(e.waktu) }}</p>
          <p class="mt-1 text-xs text-merah">{{ e.galat }}</p>
          <div class="mt-2 flex gap-2">
            <button class="tombol-kedua !py-1 text-xs" @click="ulang(e.no)"><Ikon nama="RotateCw" :ukuran="14" /> Kirim lagi</button>
            <button class="tombol-kedua !py-1 text-xs text-merah" @click="buang(e.no)"><Ikon nama="Trash2" :ukuran="14" /> Buang</button>
          </div>
        </li>
      </ul>
    </div>
  </div>
</template>
