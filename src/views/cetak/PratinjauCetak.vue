<script setup>
// Pratinjau dokumen Pusat Cetak menyatu di halaman (bukan pop-up): satu atau beberapa dokumen di lembar F4.
// Satu dokumen dicetak langsung lewat peramban (tajam); satu paket dijadikan PDF dulu karena arah kertasnya bercampur.
import { ref, computed, nextTick, onBeforeUnmount } from 'vue'
import { pasangHalamanCetak, buatPdf, buatPdfPaket, simpanPdfKeDrive } from '@/services/cetak'
import { cetakPdf, bersihkanCetakGabung } from '@/utils/gabungPdf'
import { unduhSvgPng } from '@/utils/grafik'
import SkalaPratinjau from '@/components/cetak/SkalaPratinjau.vue'
import Lembar from '@/components/cetak/Lembar.vue'
import Ikon from '@/components/Ikon.vue'

const props = defineProps({ dokumen: { type: Array, required: true }, cetak: { type: Object, required: true }, namaPaket: { type: String, default: 'Paket Laporan' } })
// Elemen & jumlah lembar per dokumen (id): urutan mengikuti props.dokumen, bukan urutan pemasangan
const el = new Map()
const pasang = (id) => (x) => { if (x) el.set(id, x); else el.delete(id) }
const hitung = ref({})
const skala = ref(null)
const ukuranAsli = ref(false)
const mencetak = ref(false)
const jumlah = computed(() => props.dokumen.reduce((s, d) => s + (hitung.value[d.id] || 1), 0))
const nama = () => (props.dokumen.length === 1 ? props.dokumen[0].namaBerkas : props.namaPaket)

// PDF dibuat dari ukuran asli (tanpa perkecilan layar)
async function denganUkuranAsli(fn) { const lama = ukuranAsli.value; ukuranAsli.value = true; await nextTick(); skala.value?.rapikan(); try { return await fn() } finally { ukuranAsli.value = lama } }
const susunPdf = (kembalikan) => denganUkuranAsli(() => {
  const d = props.dokumen, opsi = { namaBerkas: nama(), kembalikan }
  if (d.length === 1) return buatPdf(el.get(d[0].id).isi, { orientasi: d[0].orientasi, margin: props.cetak[d[0].orientasi], kaki: d[0].kaki, ...opsi })
  return buatPdfPaket(d.map((x) => ({ el: el.get(x.id).isi, orientasi: x.orientasi, kaki: x.kaki })), props.cetak, opsi)
})

let lepas = () => {}
async function cetakSekarang() {
  if (props.dokumen.length !== 1) return cetakPdf(await susunPdf(true))
  const d = props.dokumen[0], gulir = window.scrollY, judul = document.title
  mencetak.value = true // lembar dipindah ke <body> supaya hanya dokumen yang tercetak
  await nextTick()
  skala.value?.rapikan()
  lepas = pasangHalamanCetak(props.cetak, d.orientasi, d.kaki)
  document.body.classList.add('sedang-cetak')
  document.title = d.namaBerkas // nama berkas bila memilih "Simpan sebagai PDF"
  await new Promise((selesai) => {
    const usai = () => { removeEventListener('afterprint', usai); document.body.classList.remove('sedang-cetak'); document.title = judul; lepas(); lepas = () => {}; mencetak.value = false; nextTick(() => window.scrollTo(0, gulir)); selesai() }
    addEventListener('afterprint', usai)
    window.print()
  })
}
const unduh = () => susunPdf(false)
const keDrive = async (jalur) => simpanPdfKeDrive(await susunPdf(true), nama(), jalur)
/** Setiap grafik di pratinjau diunduh sebagai gambar PNG berlatar putih */
async function gambar() {
  for (const d of props.dokumen) for (const svg of el.get(d.id).isi.querySelectorAll('svg.grafik')) await unduhSvgPng(svg, `${d.namaBerkas} - ${svg.getAttribute('aria-label')}`, { latar: '#ffffff', tepi: 14 })
}
onBeforeUnmount(() => { lepas(); bersihkanCetakGabung(); document.body.classList.remove('sedang-cetak') })
defineExpose({ cetak: cetakSekarang, unduh, keDrive, gambar, jumlah })
</script>

<template>
  <div>
    <Teleport to="body" :disabled="!mencetak">
      <div class="jendela-cetak pratinjau-pusat relative">
        <div class="area gulir-halus overflow-x-auto rounded-2xl bg-slate-200/80 p-3 sm:p-6 dark:bg-slate-800/70">
          <SkalaPratinjau ref="skala" :asli="ukuranAsli">
            <div class="flex flex-col items-center gap-6">
              <Lembar v-for="d in dokumen" :key="d.id" :ref="pasang(d.id)" :cetak="cetak" :arah="d.orientasi" @lembar="(n) => (hitung[d.id] = n)"><component :is="d.komponen" v-bind="d.props" /></Lembar>
            </div>
          </SkalaPratinjau>
        </div>
      </div>
    </Teleport>
    <div class="mt-2 flex items-center justify-between text-xs text-slate-500">
      <span class="flex items-center gap-1"><Ikon nama="FileText" :ukuran="13" /> ± {{ jumlah }} lembar F4</span>
      <button type="button" class="flex items-center gap-1 font-semibold hover:text-biru lg:hidden" @click="ukuranAsli = !ukuranAsli"><Ikon :nama="ukuranAsli ? 'Minimize2' : 'Maximize2'" :ukuran="14" /> {{ ukuranAsli ? 'Muat selebar layar' : 'Ukuran asli' }}</button>
    </div>
  </div>
</template>
