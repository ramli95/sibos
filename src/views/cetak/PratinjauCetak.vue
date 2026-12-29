<script setup>
// Popup pratinjau untuk satu atau beberapa dokumen sekaligus (Pusat Cetak & bundel bulanan), tampilannya sama dengan JendelaCetak.
// dokumen: [{ id, judul, namaBerkas, orientasi, komponen, props, kaki }] atau berkas asli dari Drive [{ id, judul, ambil: () => Promise<Blob> }].
// Satu dokumen dicetak langsung lewat peramban (tajam); beberapa dokumen dijadikan satu PDF dulu karena arah kertasnya bercampur.
import { ref, computed, nextTick, onMounted, onBeforeUnmount, watch } from 'vue'
import { pasangHalamanCetak, buatPdf, buatPdfPaket, simpanPdfKeDrive } from '@/services/cetak'
import { cetakPdf, bersihkanCetakGabung, gabungPdf } from '@/utils/gabungPdf'
import { unduhSvgPng } from '@/utils/grafik'
import { eksporExcel } from '@/utils/excel'
import { useAuth } from '@/stores/auth'
import { useNotifikasi } from '@/stores/notifikasi'
import SkalaPratinjau from '@/components/cetak/SkalaPratinjau.vue'
import Lembar from '@/components/cetak/Lembar.vue'
import LampiranAsli from './LampiranAsli.vue'
import Ikon from '@/components/Ikon.vue'

const props = defineProps({
  dokumen: { type: Array, required: true }, cetak: { type: Object, required: true }, judul: { type: String, required: true }, namaPaket: { type: String, default: 'Paket Laporan' },
  jalurDrive: { type: Array, required: true }, memuat: Boolean, pesanKosong: { type: String, default: 'Pilih dokumen yang ingin dicetak.' },
})
const emit = defineEmits(['tutup', 'hitung', 'tersimpan'])
const auth = useAuth()
const notif = useNotifikasi()

// Elemen & jumlah lembar per dokumen (id): urutan mengikuti props.dokumen, bukan urutan pemasangan
const el = new Map()
const pasang = (id) => (x) => { if (x) el.set(id, x); else el.delete(id) }
const hitung = ref({})
function catat(id, n) { hitung.value = { ...hitung.value, [id]: n }; emit('hitung', hitung.value) }
const skala = ref(null)
const area = ref(null)
const ukuranAsli = ref(false)
const jumlah = computed(() => props.dokumen.reduce((s, d) => s + (hitung.value[d.id] || 1), 0))
const satu = computed(() => (props.dokumen.length === 1 ? props.dokumen[0] : null))
const nama = () => satu.value?.namaBerkas || props.namaPaket
const adaGrafik = computed(() => props.dokumen.some((d) => String(d.id).startsWith('grafik-')))
watch(() => props.dokumen.map((d) => d.id).join(), () => area.value?.scrollTo({ top: 0 }))

/* ---------- PDF ---------- */
// Dibuat dari ukuran asli (tanpa perkecilan layar)
async function denganUkuranAsli(fn) { const lama = ukuranAsli.value; ukuranAsli.value = true; await nextTick(); skala.value?.rapikan(); try { return await fn() } finally { ukuranAsli.value = lama } }
const halaman = (d) => ({ el: el.get(d.id).isi, orientasi: d.orientasi, kaki: d.kaki })
const tahap = ref('')
/** Seluruh dokumen → satu Blob PDF. Berkas asli dari Drive digabung apa adanya di urutannya. */
const susunPdf = () => denganUkuranAsli(async () => {
  const d = props.dokumen
  if (satu.value && !satu.value.ambil) return buatPdf(el.get(d[0].id).isi, { orientasi: d[0].orientasi, margin: props.cetak[d[0].orientasi], kaki: d[0].kaki, namaBerkas: nama(), kembalikan: true })
  if (d.every((x) => !x.ambil) && d.length <= 3) return buatPdfPaket(d.map(halaman), props.cetak, { namaBerkas: nama(), kembalikan: true })
  const bagian = []
  for (const [i, x] of d.entries()) {
    tahap.value = `${i + 1}/${d.length} ${x.judul}`
    bagian.push({ judul: x.judul, blob: x.ambil ? await x.ambil() : await buatPdfPaket([halaman(x)], props.cetak, { namaBerkas: x.judul, kembalikan: true }) })
  }
  const { blob, gagal } = await gabungPdf(bagian)
  if (gagal.length) notif.kabari(`Tidak ikut tergabung: ${gagal.join('; ')}`, 'peringatan')
  return blob
})
function unduhBlob(blob) {
  const a = document.createElement('a'), url = URL.createObjectURL(blob)
  a.href = url; a.download = `${nama().replace(/[\\/:*?"<>|]/g, '-')}.pdf`; a.click()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

/* ---------- Cetak ---------- */
let lepas = () => {}
async function cetakSekarang() {
  if (!satu.value || satu.value.ambil) return cetakPdf(await susunPdf())
  const d = satu.value, judul = document.title
  skala.value?.rapikan()
  lepas = pasangHalamanCetak(props.cetak, d.orientasi, d.kaki)
  document.body.classList.add('sedang-cetak')
  document.title = d.namaBerkas || d.judul // nama berkas bila memilih "Simpan sebagai PDF"
  await new Promise((selesai) => {
    const usai = () => { removeEventListener('afterprint', usai); document.body.classList.remove('sedang-cetak'); document.title = judul; lepas(); lepas = () => {}; selesai() }
    addEventListener('afterprint', usai)
    window.print()
  })
}

/* ---------- Tombol ---------- */
const sibuk = ref('')
async function jalankan(kunci, fn, gagal) {
  if (sibuk.value) return
  sibuk.value = kunci
  try { await fn() } catch (e) { notif.kabari(`${gagal}: ${e.message}`, 'galat') } finally { sibuk.value = ''; tahap.value = '' }
}
const TOMBOL = computed(() => [
  satu.value?.excel && { kunci: 'excel', judul: 'Unduh Excel', ikon: 'FileSpreadsheet', kelas: 'bg-emerald-600 ring-emerald-500 hover:bg-emerald-700', jalan: () => eksporExcel(satu.value.excel), gagal: 'Excel gagal dibuat' },
  adaGrafik.value && { kunci: 'gambar', judul: 'Unduh grafik sebagai gambar', ikon: 'ImageDown', jalan: unduhGambar, gagal: 'Gambar gagal dibuat' },
  auth.bisa('belanja') && { kunci: 'drive', judul: 'Simpan PDF ke Google Drive sekolah', ikon: 'CloudUpload', jalan: keDrive, gagal: 'Gagal menyimpan ke Drive' },
  { kunci: 'pdf', judul: 'Unduh PDF', ikon: 'FileDown', jalan: async () => unduhBlob(await susunPdf()), gagal: 'PDF gagal dibuat' },
  { kunci: 'cetak', judul: 'Cetak', ikon: 'Printer', kelas: 'bg-biru ring-biru shadow-lg shadow-biru/30 hover:bg-blue-700', jalan: cetakSekarang, gagal: 'Gagal mencetak' },
].filter(Boolean))
async function keDrive() {
  const h = await simpanPdfKeDrive(await susunPdf(), nama(), props.jalurDrive)
  notif.kabari(`Tersimpan di Drive: ${props.jalurDrive.join(' / ')} / ${h.nama}`)
  emit('tersimpan', h)
}
/** Setiap grafik di pratinjau diunduh sebagai gambar PNG berlatar putih */
async function unduhGambar() {
  for (const d of props.dokumen) for (const svg of el.get(d.id)?.isi?.querySelectorAll('svg.grafik') || []) await unduhSvgPng(svg, `${d.namaBerkas} - ${svg.getAttribute('aria-label')}`, { latar: '#ffffff', tepi: 14 })
}

const esc = (e) => { if (e.key === 'Escape' && !sibuk.value) emit('tutup') }
onMounted(() => { document.body.style.overflow = 'hidden'; addEventListener('keydown', esc) })
onBeforeUnmount(() => { lepas(); bersihkanCetakGabung(); document.body.style.overflow = ''; document.body.classList.remove('sedang-cetak'); removeEventListener('keydown', esc) })
</script>

<template>
  <Teleport to="body">
    <div class="jendela-cetak fixed inset-0 z-[75] flex flex-col bg-slate-900/55 backdrop-blur-[1.5px]" role="dialog" aria-modal="true" :aria-label="`Pratinjau ${judul}`">
      <header class="bilah flex flex-wrap items-center gap-2 bg-[#2B2B2B] px-3 py-2.5 text-white shadow-lg sm:gap-3 sm:px-6 sm:py-3" data-tur="cetak-tombol">
        <div class="min-w-0 flex-1 basis-40 max-sm:basis-full">
          <h2 class="truncate text-base font-bold sm:text-lg">{{ judul }}</h2>
          <p class="truncate text-xs text-white/65">{{ sibuk && tahap ? `Menyusun ${tahap}…` : `± ${jumlah} lembar F4` }}</p>
        </div>
        <slot name="alat" />
        <div class="flex items-center gap-2 max-sm:w-full max-sm:justify-end">
          <button type="button" class="tb-ikon lg:hidden" :title="ukuranAsli ? 'Muat selebar layar' : 'Ukuran asli 100%'" :aria-label="ukuranAsli ? 'Muat selebar layar' : 'Ukuran asli 100%'" @click="ukuranAsli = !ukuranAsli"><Ikon :nama="ukuranAsli ? 'Minimize2' : 'Maximize2'" :ukuran="17" /></button>
          <button v-for="t in TOMBOL" :key="t.kunci" type="button" :class="['tb-ikon', t.kelas]" :disabled="!!sibuk || memuat || !dokumen.length" :title="t.judul" :aria-label="t.judul" @click="jalankan(t.kunci, t.jalan, t.gagal)">
            <Ikon :nama="sibuk === t.kunci ? 'RefreshCw' : t.ikon" :ukuran="18" :class="sibuk === t.kunci && 'animate-spin'" /></button>
          <button type="button" class="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-white/80 hover:bg-white/10 hover:text-white" title="Tutup" aria-label="Tutup" @click="emit('tutup')"><Ikon nama="X" :ukuran="22" /></button>
        </div>
      </header>
      <div ref="area" class="area gulir-halus flex-1 overflow-auto p-3 sm:p-8" data-tur="cetak-pratinjau">
        <p v-if="memuat || !dokumen.length" class="mx-auto mt-16 flex w-fit items-center gap-2 rounded-2xl bg-white px-5 py-4 text-sm text-slate-600 shadow-xl dark:bg-slate-900 dark:text-slate-300"><Ikon :nama="memuat ? 'RefreshCw' : 'Files'" :ukuran="17" :class="memuat && 'animate-spin'" /> {{ memuat ? 'Menyiapkan laporan…' : pesanKosong }}</p>
        <SkalaPratinjau v-else ref="skala" :asli="ukuranAsli">
          <div class="flex flex-col items-center gap-6">
            <template v-for="d in dokumen" :key="d.id">
              <LampiranAsli v-if="d.ambil" :judul="d.judul" :ambil="d.ambil" @lembar="(n) => catat(d.id, n)" />
              <Lembar v-else :ref="pasang(d.id)" :cetak="cetak" :arah="d.orientasi" @lembar="(n) => catat(d.id, n)"><component :is="d.komponen" v-bind="d.props" /></Lembar>
            </template>
          </div>
        </SkalaPratinjau>
      </div>
    </div>
  </Teleport>
</template>
