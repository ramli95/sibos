<script setup>
// Rincian transaksi → tautan ke Paket Kegiatan (Administrasi/TU). Menampilkan surat masuk, surat dari SIBOS dan
// status berkas bertanda tangan; bendahara bisa mengunggah versi bertanda tangan langsung dari sini.
// Surat paket dikirim ke induk (emit 'surat') agar ikut tercetak di Paket SPJ.
import { ref, computed, watch } from 'vue'
import { useAuth } from '@/stores/auth'
import { useNotifikasi } from '@/stores/notifikasi'
import { muatPaket, muatSuratPaket, dokumenPaket, ringkasTtd, simpanTtd, tautkanBelanja } from '@/services/paketKegiatan'
import { hariTanggal } from '@/utils/suratDinas'
import { konfirmasi } from '@/utils/konfirmasi'
import Ikon from '@/components/Ikon.vue'

const props = defineProps({ b: { type: Object, required: true } })
const emit = defineEmits(['ubah', 'surat', 'lihat'])
const auth = useAuth()
const notif = useNotifikasi()
const daftar = ref([])
const surat = ref([])
const pilih = ref('')
const sibuk = ref('')
const tahun = computed(() => Number(props.b.tahun || String(props.b.tanggal || '').slice(0, 4)) || new Date().getFullYear())

async function muat() {
  daftar.value = await muatPaket(tahun.value).catch(() => [])
  surat.value = props.b.id_paket ? await muatSuratPaket(props.b.id_paket).catch(() => []) : []
  emit('surat', surat.value)
}
watch(() => [props.b.id, props.b.id_paket], muat, { immediate: true })

const paket = computed(() => daftar.value.find((p) => p.id === props.b.id_paket) || null)
const dok = computed(() => (paket.value ? dokumenPaket(paket.value, surat.value) : []))
const ttd = computed(() => (paket.value ? ringkasTtd(paket.value, surat.value) : { ada: 0, semua: 0 }))
// Kegiatan BOSP dulu, yang belum punya transaksi paling atas
const calon = computed(() => [...daftar.value].sort((a, c) => (c.biaya_bos - a.biaya_bos) || ((a.belanja || []).length - (c.belanja || []).length) || String(c.tanggal_mulai).localeCompare(String(a.tanggal_mulai))))

async function tautkan() {
  const p = daftar.value.find((x) => x.id === pilih.value)
  if (!p) return
  sibuk.value = 'tautan'
  try { await tautkanBelanja(props.b, p, paket.value); emit('ubah', p.id); pilih.value = ''; notif.kabari(`Ditautkan ke paket "${p.nama}". Surat paket ikut di Paket SPJ.`) } catch (e) { notif.kabari(e.message, 'galat') } finally { sibuk.value = '' }
}
async function lepas() {
  if (!(await konfirmasi('Lepas tautan transaksi ini dari paket kegiatan?'))) return
  try { await tautkanBelanja(props.b, null, paket.value); emit('ubah', null) } catch (e) { notif.kabari(e.message, 'galat') }
}

const input = ref(null)
const target = ref(null)
const pilihBerkas = (d) => { target.value = d; input.value.value = ''; input.value.click() }
async function unggah(e) {
  const file = e.target.files?.[0], d = target.value
  if (!file || !d) return
  sibuk.value = d.kunci
  try { await simpanTtd(paket.value, d.kunci, `${d.judul} - ${paket.value.nama}`, file, auth.pengguna?.nama || ''); await muat(); notif.kabari(`"${d.judul}" bertanda tangan tersimpan.`) } catch (er) { notif.kabari(er.message, 'galat') } finally { sibuk.value = '' }
}
const lihat = (x, judul) => emit('lihat', { berkas: { id_berkas_drive: x.id, tautan: x.tautan, nama: x.nama }, judul })
const bisaUnggah = computed(() => auth.bisa('belanja') || auth.bisa('surat'))
</script>

<template>
  <section class="kartu p-4 sm:p-5">
    <h2 class="mb-1 flex items-center gap-2 font-bold"><span class="grid h-8 w-8 place-items-center rounded-lg bg-violet-100 text-violet-600 dark:bg-violet-950/40"><Ikon nama="FolderKanban" :ukuran="17" /></span> Paket Kegiatan</h2>
    <template v-if="paket">
      <RouterLink :to="`/agenda-surat/paket?paket=${paket.id}`" class="mt-2 block rounded-xl border border-violet-200 bg-violet-50/50 p-3 dark:border-violet-900 dark:bg-violet-950/20">
        <p class="text-sm font-bold">{{ paket.nama }}</p>
        <p class="text-xs text-slate-500">{{ hariTanggal(paket.tanggal_mulai, paket.tanggal_selesai) }} · {{ paket.tempat || '-' }}</p>
        <p :class="['mt-1 flex items-center gap-1 text-xs font-semibold', ttd.ada >= ttd.semua && ttd.semua ? 'text-emerald-600' : 'text-amber-600']"><Ikon :nama="ttd.ada >= ttd.semua && ttd.semua ? 'CircleCheck' : 'CircleAlert'" :ukuran="13" /> Bertanda tangan {{ ttd.ada }}/{{ ttd.semua }} · {{ surat.length }} surat ikut di Paket SPJ</p>
      </RouterLink>
      <input ref="input" type="file" accept="application/pdf,image/*" class="sr-only" @change="unggah" />
      <ul class="mt-2 space-y-1.5">
        <li v-for="d in dok" :key="d.kunci" class="flex items-center gap-2 text-xs">
          <Ikon :nama="d.ttd ? 'CircleCheck' : d.ikon" :ukuran="15" :class="['shrink-0', d.ttd ? 'text-emerald-500' : 'text-slate-400']" />
          <span class="min-w-0 flex-1 truncate font-semibold">{{ d.judul }}</span>
          <button v-if="d.ttd" class="tombol px-1.5 py-0.5 text-biru" :aria-label="`Lihat ${d.judul}`" @click="lihat(d.ttd, d.judul)"><Ikon nama="Eye" :ukuran="14" /></button>
          <button v-if="!d.masuk && bisaUnggah" class="tombol-garis px-2 py-0.5 text-[11px]" :disabled="sibuk === d.kunci" @click="pilihBerkas(d)"><Ikon :nama="sibuk === d.kunci ? 'RefreshCw' : 'Upload'" :ukuran="12" :class="sibuk === d.kunci && 'animate-spin'" /> {{ d.ttd ? 'Ganti' : 'TTD' }}</button>
        </li>
      </ul>
      <button v-if="auth.bisa('belanja')" class="mt-3 text-xs font-semibold text-rose-500" @click="lepas"><Ikon nama="Unlink" :ukuran="13" class="inline" /> Lepas tautan</button>
    </template>
    <template v-else>
      <p class="mb-2 text-xs text-slate-500">Tautkan ke kegiatan dari Tata Usaha agar Surat Tugas, SPPD, undangan &amp; surat lain otomatis masuk ke LPJ.</p>
      <div v-if="auth.bisa('belanja')" class="flex gap-2">
        <select v-model="pilih" class="masukan flex-1 py-1.5 text-sm" aria-label="Pilih paket kegiatan">
          <option value="">{{ daftar.length ? 'Pilih paket kegiatan…' : 'Belum ada paket kegiatan' }}</option>
          <option v-for="p in calon" :key="p.id" :value="p.id">{{ p.biaya_bos && !(p.belanja || []).length ? '● ' : '' }}{{ p.nama }} ({{ p.tanggal_mulai }})</option>
        </select>
        <button class="tombol-utama px-3 py-1.5 text-xs" :disabled="!pilih || sibuk === 'tautan'" @click="tautkan"><Ikon nama="Link" :ukuran="14" /> Tautkan</button>
      </div>
      <p v-if="daftar.some((p) => p.biaya_bos && !(p.belanja || []).length)" class="mt-1.5 text-[11px] text-slate-500">● = dibiayai BOSP &amp; belum punya transaksi</p>
    </template>
  </section>
</template>
