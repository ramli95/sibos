<script setup>
import SkalaPratinjau from '@/components/cetak/SkalaPratinjau.vue'
// Jendela pratinjau Paket SPJ: semua dokumen satu transaksi dalam satu berkas F4 berurutan
// (tegak & mendatar bercampur), Times New Roman. Cetak langsung, unduh satu PDF, atau Excel.
// Fase 7: prop `massal` = [{ b, foto }] menggabungkan paket banyak transaksi menjadi satu berkas/PDF.
import { ref, computed, onMounted, onBeforeUnmount, nextTick } from 'vue'
import { muatCetak, CETAK_AWAL, buatPdfPaket, simpanPdfKeDrive } from '@/services/cetak'
import { namaFolder, unggahArsip } from '@/services/belanja'
import { useAuth } from '@/stores/auth'
import { useNotifikasi } from '@/stores/notifikasi'
import { konteks } from '@/utils/dokumenSpj'
import { eksporExcel } from '@/utils/excel'
import { rupiah } from '@/utils/format'
import { susunPaket, pilihanPaket } from './paket'
import { DOKUMEN_SIPLAH, ARSIP } from '@/config/belanja'
import { tautanPratinjau, tautanUnduh, cetakBerkasDrive, bersihkanCetak, idDrive } from '@/utils/berkasDrive'
import { gabungPdf, cetakPdf, bersihkanCetakGabung } from '@/utils/gabungPdf'
import { ambilBerkas } from '@/services/penghubung'
import { bnuTransaksi, bersihSpesifikasi } from '@/utils/belanja'
import { useKas } from '@/stores/kas'
import { dokPajakTransaksi, berkasSama, JENIS_DOK_PAJAK } from '@/utils/dokPajak'
import Ikon from '@/components/Ikon.vue'
import Halaman from './Halaman.vue'
import './gaya-spj.css'

const props = defineProps({
  b: { type: Object, default: null },
  massal: { type: Array, default: null }, // [{ b, foto }] — cetak massal
  bagian: { type: Object, default: null }, // { ke, dari } — cetak massal yang dibagi beberapa berkas
  judulMassal: { type: String, default: '' },
  bahan: { type: Object, required: true }, // { profil, pejabat, pegawai }
  foto: { type: Array, default: () => [] },
  semua: { type: Array, default: () => [] },
  lampiranDrive: { type: Array, default: () => [] }, // [{ berkas, judul }] mis. SK Honor penerima — ikut digeser & dicetak
  cetakSemuaOtomatis: { type: Boolean, default: false }, // dibuka dari tombol "Cetak Semua" di rincian
  namaKeg: { type: Function, default: () => '' },
  namaRek: { type: Function, default: () => '' },
  hanya: { type: Array, default: null }, // kunci dokumen tertentu (cetak satu dokumen)
})
const emit = defineEmits(['tutup', 'bagian'])
const notif = useNotifikasi()
const auth = useAuth()
const kas = useKas()

const cetak = ref(structuredClone(CETAK_AWAL))
const daftarB = computed(() => props.massal || [{ b: props.b, foto: props.foto }])
const pilihan = computed(() => {
  const peta = new Map()
  daftarB.value.forEach((x) => pilihanPaket(x.b, x.foto).forEach((p) => { if (!peta.has(p.kunci)) peta.set(p.kunci, p) }))
  return [...peta.values()]
})
const pilih = ref(new Set(props.hanya || pilihan.value.map((p) => p.kunci)))
const menuDok = ref(false)
const sibuk = ref('')
const wadah = ref(null)

const halaman = computed(() => daftarB.value.flatMap((x, n) => {
  const k = konteks(x.b, { ...props.bahan, cetak: cetak.value })
  return susunPaket(x.b, {
    k, profil: props.bahan.profil, foto: x.foto, semua: props.semua, pegawai: props.bahan.pegawai,
    namaKeg: props.namaKeg, namaRek: props.namaRek, pilih: pilih.value,
  }).map((h, i, arr) => ({ ...h, no: i + 1, dari: arr.length, id: `${n}-${h.id || h.kunci}`, judul: props.massal ? `${x.b.nama_pekerjaan} · ${h.judul}` : h.judul }))
}))
// Nomor halaman paket (1/n … n/n) — bisa dimatikan
const bacaLokal = (k) => { try { return localStorage.getItem(k) } catch { return null } } // penyimpanan bisa diblokir peramban
const nomorHalaman = ref(bacaLokal('sibos.noHalamanSpj') !== '0')
function alihNomor() { nomorHalaman.value = !nomorHalaman.value; try { localStorage.setItem('sibos.noHalamanSpj', nomorHalaman.value ? '1' : '0') } catch {} }
const judul = computed(() => (props.massal ? `Paket SPJ Massal (${props.massal.length} transaksi)` : props.hanya?.length === 1 ? pilihan.value.find((p) => p.kunci === props.hanya[0])?.judul || 'Dokumen' : 'Paket SPJ'))
const namaBerkas = computed(() => `${props.massal ? `Paket SPJ ${props.judulMassal}` : `${judul.value} - ${props.b.nama_pekerjaan}`}`.replace(/[\\/:*?"<>|]/g, '-').slice(0, 120))
// Tinggi isi satu lembar F4 tegak (cm) — sampul & kwitansi besar dipaksa muat satu lembar
const tinggiSatuHalaman = computed(() => 33 - (Number(cetak.value?.portrait?.atas) || 1.5) - (Number(cetak.value?.portrait?.bawah) || 1.5) - 0.8)

/* ---------- PDF yang diunggah (dokumen mitra SIPLah & arsip): telusuri dengan Sebelumnya/Berikutnya ---------- */
// Daftar PDF unggahan satu transaksi: dokumen mitra SIPLah, lampiran (mis. SK Honor), lalu arsip Drive
function unggahanDari(b, lampiran = []) {
  const hasil = []
  const peta = new Map()
  DOKUMEN_SIPLAH.forEach((d) => {
    const e = b.siplah?.berkas?.[d.kunci]
    if (!e?.tautan) return
    const k = e.id || e.tautan
    if (peta.has(k) && k !== 'contoh') { peta.get(k).judul += ` + ${d.judul}`; return }
    const x = { judul: d.judul, kelompok: 'SIPLah', berkas: e }
    peta.set(k, x); hasil.push(x)
  })
  lampiran.forEach((x) => { if (x.berkas?.tautan) hasil.push({ judul: x.judul, kelompok: 'Lampiran', berkas: x.berkas }) })
  ;[...ARSIP, ...(b.arsip_lain || [])].forEach((a) => (b.arsip?.[a.kunci] || []).forEach((e) => { if (e?.tautan) hasil.push({ judul: a.judul, kelompok: 'Arsip', kunci: a.kunci, berkas: e }) }))
  // Dokumen pajak yang diunggah lewat menu Pajak (Catat setoran) dan belum ada di atas
  Object.entries(dokPajakTransaksi(b, kas.setoran)).forEach(([j, d]) => d.filter((x) => x.sumber === 'setoran' && x.tautan && !hasil.some((h) => berkasSama(h.berkas, x))).forEach((x) => hasil.push({ judul: JENIS_DOK_PAJAK[j].label, kelompok: 'Setoran pajak', berkas: x })))
  return hasil
}
const berkasUnggah = computed(() => (props.massal || !props.b ? [] : unggahanDari(props.b, props.lampiranDrive)))
const adaUnggahan = computed(() => (props.massal ? props.massal.some((x) => unggahanDari(x.b).length) : berkasUnggah.value.length > 0))
const posisi = ref(-1) // -1 = Paket SIBOS, 0… = PDF unggahan
const terpilih = computed(() => (posisi.value >= 0 ? berkasUnggah.value[posisi.value] : null))
const geser = (arah) => { const n = berkasUnggah.value.length; if (n) posisi.value = Math.min(n - 1, Math.max(-1, posisi.value + arah)) }
const mencetakBerkas = ref(false)
async function cetakBerkas() {
  mencetakBerkas.value = true
  try { const pesan = await cetakBerkasDrive(terpilih.value.berkas); if (pesan) notif.kabari(pesan, 'peringatan') } finally { mencetakBerkas.value = false }
}

function alih(kunci) { const s = new Set(pilih.value); s.has(kunci) ? s.delete(kunci) : s.add(kunci); pilih.value = s }

let gayaHalaman = null
const esc = (e) => { if (e.key === 'Escape') emit('tutup'); else if (berkasUnggah.value.length && e.altKey && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) geser(e.key === 'ArrowRight' ? 1 : -1) }
onMounted(async () => {
  cetak.value = await muatCetak().catch(() => structuredClone(CETAK_AWAL))
  document.body.style.overflow = 'hidden'
  addEventListener('keydown', esc)
  if (props.cetakSemuaOtomatis) { await nextTick(); setTimeout(() => cetakSemua(), 600) }
})
onBeforeUnmount(() => { bersihkanCetak(); bersihkanCetakGabung(); gayaHalaman?.remove(); document.body.style.overflow = ''; document.body.classList.remove('sedang-cetak-paket'); removeEventListener('keydown', esc) })

const m = (o) => `${cetak.value[o].atas}cm ${cetak.value[o].kanan}cm ${cetak.value[o].bawah}cm ${cetak.value[o].kiri}cm`
const gayaWadah = computed(() => ({ '--mp': m('portrait'), '--ml': m('landscape'), '--ukuran': `${cetak.value.ukuran_huruf}pt`, '--spasi': cetak.value.spasi }))

const ukuranAsli = ref(false)
// Desktop: muat satu lembar penuh setinggi layar (fit to page), diingat di perangkat ini
const muatHalaman = ref(bacaLokal('sibos.muatHalaman') === '1')
function alihMuat() { muatHalaman.value = !muatHalaman.value; ukuranAsli.value = false; try { localStorage.setItem('sibos.muatHalaman', muatHalaman.value ? '1' : '0') } catch {} }
const skala = ref(null)
async function denganUkuranAsli(fn) { const lama = ukuranAsli.value; ukuranAsli.value = true; await nextTick(); skala.value?.rapikan(); try { return await fn() } finally { ukuranAsli.value = lama } }

// Cetak langsung lewat peramban (teks asli/vektor, cepat). Sampul & kwitansi besar sudah diperkecil agar satu lembar.
function cetakSekarang() {
  skala.value?.rapikan()
  gayaHalaman?.remove()
  gayaHalaman = document.createElement('style')
  gayaHalaman.textContent = `@page { size: 215mm 330mm; margin: ${m('portrait')}; } @page mendatar { size: 330mm 215mm; margin: ${m('landscape')}; }`
  document.head.appendChild(gayaHalaman)
  document.body.classList.add('sedang-cetak-paket')
  const pulih = putarMendatar()
  const selesai = () => { document.body.classList.remove('sedang-cetak-paket'); pulih(); removeEventListener('afterprint', selesai) }
  addEventListener('afterprint', selesai)
  window.print()
}

// Chrome menata semua lembar dengan lebar lembar pertama, sehingga halaman mendatar (landscape) yang bercampur dengan
// halaman tegak terpotong di kanan saat dicetak ke printer. Solusi: bila bercampur, semua lembar dicetak tegak (F4) dan
// isi halaman mendatar diputar 90° (atas dokumen di sisi kiri kertas), diperkecil bila terlalu panjang. Dikembalikan setelah cetak.
function putarMendatar() {
  const ada = (x) => halaman.value.some((h) => !!h.mendatar === x)
  if (!(ada(true) && ada(false))) return () => {}
  const cm = 96 / 2.54
  const P = cetak.value.portrait
  const lebar = (21.5 - P.kiri - P.kanan) * cm // lebar area isi lembar tegak
  const tinggi = (33 - P.atas - P.bawah) * cm - 2 // tinggi area isi lembar tegak
  const wadah = document.querySelector('.jendela-paket')
  const L = cetak.value.landscape || P
  const lebarDatar = Math.min(tinggi, (33 - L.kiri - L.kanan) * cm) // lebar isi halaman mendatar sesuai margin mendatar
  const daftar = [...document.querySelectorAll('.jendela-paket .halaman.mendatar')]
  daftar.forEach((sec) => {
    const isi = sec.querySelector('.isi-halaman')
    isi.style.width = `${lebarDatar}px`
    const h = Math.max(1, isi.scrollHeight, isi.getBoundingClientRect().height / ((skala.value?.skala ?? 1) || 1))
    // cadangan 4% agar tanda tangan/NIP di bagian bawah tidak terpotong bila hasil cetak sedikit lebih tinggi
    const s = Math.min(1, (lebar * 0.96) / h)
    // isi diletakkan di tengah lembar (margin kiri-kanan & atas-bawah seimbang)
    const dx = Math.max(0, (lebar - h * s) / 2)
    const dy = Math.max(0, (tinggi - lebarDatar * s) / 2)
    isi.style.setProperty('--putar', `translate(${dx}px, ${dy + lebarDatar * s}px) rotate(-90deg) scale(${s})`)
    sec.style.setProperty('--lebar-putar', `${lebar}px`)
    sec.style.setProperty('--tinggi-putar', `${tinggi}px`)
  })
  wadah?.classList.add('putar-mendatar')
  return () => {
    wadah?.classList.remove('putar-mendatar')
    daftar.forEach((sec) => { const isi = sec.querySelector('.isi-halaman'); isi.style.width = ''; isi.style.removeProperty('--putar'); sec.style.removeProperty('--lebar-putar'); sec.style.removeProperty('--tinggi-putar') })
  }
}

/* ---------- Cetak Semua: dokumen SIBOS + PDF SIPLah + lampiran + arsip Drive dalam satu kali cetak ---------- */
const kemajuanSemua = ref('')
// Paket SIBOS (belum/bertanda tangan) yang sudah diarsipkan tidak dicetak lagi — isinya sama dengan dokumen SIBOS
const LEWATI = ['paket_sibos', 'paket_ttd']
async function cetakSemua() {
  if (!halaman.value.length || sibuk.value) return
  sibuk.value = 'semua'
  posisi.value = -1
  try {
    kemajuanSemua.value = 'Menyusun dokumen SIBOS…'
    await nextTick()
    const elHalaman = [...wadah.value.querySelectorAll('.halaman')].map((s, i) => ({ el: s.querySelector('.isi-halaman'), orientasi: s.dataset.arah, grup: Number(String(halaman.value[i]?.id || '0-').split('-')[0]) }))
    const ambilDari = (x) => ({
      judul: x.judul,
      ambil: () => { const id = idDrive(x.berkas); if (!id) throw new Error('berkas contoh/tidak ada di Drive'); return ambilBerkas(id) },
    })
    const daftar = []
    // Per transaksi: dokumen SIBOS-nya, lalu PDF unggahannya (cetak massal tetap berurutan per transaksi)
    const grupB = props.massal ? props.massal.map((x) => ({ b: x.b, lampiran: [] })) : [{ b: props.b, lampiran: props.lampiranDrive }]
    for (const [n, g] of grupB.entries()) {
      const el = elHalaman.filter((h) => h.grup === n)
      if (el.length) {
        kemajuanSemua.value = props.massal ? `Menyusun dokumen SIBOS ${n + 1}/${grupB.length}…` : 'Menyusun dokumen SIBOS…'
        const blob = await denganUkuranAsli(() => buatPdfPaket(el, cetak.value, { namaBerkas: namaBerkas.value, kembalikan: true }))
        daftar.push({ judul: `Dokumen SIBOS ${g.b.nama_pekerjaan}`, blob })
      }
      unggahanDari(g.b, g.lampiran).filter((x) => !LEWATI.includes(x.kunci)).forEach((x) => daftar.push(ambilDari({ ...x, judul: props.massal ? `${g.b.nama_pekerjaan} · ${x.judul}` : x.judul })))
    }
    const { blob, gagal } = await gabungPdf(daftar, {
      kemajuan: (i, n, j) => { kemajuanSemua.value = i < n ? `Menggabungkan ${j} (${i + 1}/${n})…` : 'Menyiapkan cetak…' },
    })
    if (gagal.length) notif.kabari(`Dicetak tanpa: ${gagal.join('; ')}. ${gagal.some((g) => /Aksi tidak dikenal|versi lama/i.test(g)) ? 'Perbarui Penghubung Apps Script ke versi terbaru.' : ''}`, 'peringatan')
    await cetakPdf(blob)
  } catch (e) { notif.kabari('Cetak semua gagal: ' + e.message, 'galat') } finally { sibuk.value = ''; kemajuanSemua.value = '' }
}

async function unduhPdf() {
  sibuk.value = 'pdf'
  try {
    await denganUkuranAsli(async () => {
      const el = [...wadah.value.querySelectorAll('.halaman')].map((s) => ({ el: s.querySelector('.isi-halaman'), orientasi: s.dataset.arah }))
      await buatPdfPaket(el, cetak.value, { namaBerkas: namaBerkas.value })
    })
  } catch (e) { notif.kabari('PDF gagal dibuat: ' + e.message, 'galat') } finally { sibuk.value = '' }
}

// Fase 8: arsipkan PDF paket ke folder Drive transaksi (satu transaksi: ikut tercatat di arsip transaksi)
async function simpanDrive() {
  sibuk.value = 'drive'
  try {
    const blob = await denganUkuranAsli(() => {
      const el = [...wadah.value.querySelectorAll('.halaman')].map((s) => ({ el: s.querySelector('.isi-halaman'), orientasi: s.dataset.arah }))
      return buatPdfPaket(el, cetak.value, { namaBerkas: namaBerkas.value, kembalikan: true })
    })
    if (!props.massal) {
      await unggahArsip(props.b, 'arsip', 'paket_sibos', new File([blob], `${namaBerkas.value}.pdf`, { type: 'application/pdf' }))
      notif.kabari('Paket SPJ tersimpan di folder Drive transaksi dan tercatat di arsip.')
    } else {
      const b0 = props.massal[0].b
      const jalur = namaFolder(b0).slice(0, 3)
      const h = await simpanPdfKeDrive(blob, namaBerkas.value, jalur)
      notif.kabari(`Tersimpan di Drive: ${jalur.join(' / ')} / ${h.nama}`)
    }
  } catch (e) { notif.kabari('Gagal menyimpan ke Drive: ' + e.message, 'galat') } finally { sibuk.value = '' }
}

async function excel() {
  if (props.massal) {
    const kolom = [{ judul: 'Tanggal Lunas', lebar: 14, nilai: (x) => x.b.tgl_lunas || '' }, { judul: 'BNU', lebar: 14, nilai: (x) => bnuTransaksi(x.b) }, { judul: 'Pekerjaan', lebar: 44, nilai: (x) => x.b.nama_pekerjaan },
      { judul: 'Penyedia/Penerima', lebar: 30, nilai: (x) => (x.b.jenis === 'honor' ? `${(x.b.penerima || []).length} penerima` : x.b.rekanan?.nama_usaha || '') },
      { judul: 'Nilai', lebar: 16, jenis: 'uang', nilai: (x) => x.b.total || 0 }]
    try { await eksporExcel({ judul: judul.value, kolom, baris: props.massal, namaBerkas: namaBerkas.value }) } catch (e) { notif.kabari(e.message, 'galat') }
    return
  }
  const b = props.b
  const honor = b.jenis === 'honor'
  const kolom = honor
    ? [{ kunci: 'nama', judul: 'Nama', lebar: 30 }, { kunci: 'nip', judul: 'NIP', lebar: 20 }, { kunci: 'golongan', judul: 'Gol', lebar: 8 }, { kunci: 'jabatan', judul: 'Jabatan', lebar: 22 },
        { kunci: 'besaran', judul: 'Besaran', lebar: 14, jenis: 'uang' }, { kunci: 'volume', judul: 'Volume', lebar: 8, jenis: 'angka' }, { kunci: 'bruto', judul: 'Jumlah', lebar: 14, jenis: 'uang' },
        { kunci: 'pph21', judul: 'PPh 21', lebar: 12, jenis: 'uang' }, { kunci: 'diterima', judul: 'Diterima', lebar: 14, jenis: 'uang' }]
    : [{ kunci: 'nama', judul: 'Uraian Barang/Jasa', lebar: 36 }, { kunci: 'spesifikasi', judul: 'Spesifikasi', lebar: 26 }, { kunci: 'volume', judul: 'Volume', lebar: 8, jenis: 'angka' },
        { kunci: 'satuan', judul: 'Satuan', lebar: 10 }, { kunci: 'harga', judul: 'Harga Satuan', lebar: 14, jenis: 'uang' }, { kunci: 'jumlah', judul: 'Jumlah', lebar: 14, jenis: 'uang' },
        { kunci: 'kode_kegiatan', judul: 'Kode Kegiatan', lebar: 12 }, { kunci: 'kode_rekening', judul: 'Kode Rekening', lebar: 20 }, { judul: 'BNU', lebar: 12, nilai: (i) => b.bnu?.[`${i.kode_kegiatan} ${i.kode_rekening}`] || '' }]
  try { await eksporExcel({ judul: `${b.nama_pekerjaan} (${rupiah(b.total)})`, kolom, baris: honor ? b.penerima : b.item.map((i) => ({ ...i, spesifikasi: bersihSpesifikasi(i.spesifikasi) })), namaBerkas: namaBerkas.value }) } catch (e) { notif.kabari(e.message, 'galat') }
}
</script>

<template>
  <Teleport to="body">
    <div class="jendela-paket fixed inset-0 z-[60] flex flex-col bg-slate-900/55 backdrop-blur-[1.5px]" role="dialog" aria-modal="true" :aria-label="`Pratinjau ${judul}`">
      <div v-if="kemajuanSemua" class="pointer-events-none fixed inset-x-0 top-20 z-[70] flex justify-center px-4"><div class="flex items-center gap-2 rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white shadow-2xl"><Ikon nama="RefreshCw" :ukuran="16" class="animate-spin" /> {{ kemajuanSemua }}</div></div>
      <header class="bilah flex flex-wrap items-center gap-2 bg-[#2B2B2B] px-4 py-3 text-white shadow-lg sm:gap-3 sm:px-6">
        <div class="min-w-0 flex-1">
          <h2 class="truncate text-base font-bold sm:text-lg">{{ judul }}</h2>
        </div>
        <div v-if="props.massal && props.bagian?.dari > 1" class="order-last flex w-full items-center gap-1.5 rounded-xl bg-white/10 p-1 sm:order-none sm:w-auto">
          <button class="tb-ikon h-8 w-8" :disabled="!!sibuk || props.bagian.ke <= 1" title="Berkas sebelumnya" aria-label="Berkas sebelumnya" @click="emit('bagian', props.bagian.ke - 1)"><Ikon nama="ChevronLeft" :ukuran="17" /></button>
          <span class="min-w-0 flex-1 px-1 text-center text-xs leading-tight sm:w-44 sm:flex-none"><b class="block truncate">Berkas {{ props.bagian.ke }} dari {{ props.bagian.dari }}</b><span class="text-white/60">{{ props.massal.length }} transaksi · dicetak per berkas</span></span>
          <button class="tb-ikon h-8 w-8" :disabled="!!sibuk || props.bagian.ke >= props.bagian.dari" title="Berkas berikutnya" aria-label="Berkas berikutnya" @click="emit('bagian', props.bagian.ke + 1)"><Ikon nama="ChevronRight" :ukuran="17" /></button>
        </div>
        <!-- Telusuri Paket SIBOS ↔ PDF unggahan transaksi ini -->
        <div v-if="berkasUnggah.length && !props.hanya" class="order-last flex w-full items-center gap-1.5 rounded-xl bg-white/10 p-1 sm:order-none sm:w-auto">
          <button class="tb-ikon h-8 w-8" :disabled="posisi < 0" title="Sebelumnya (Alt+←)" aria-label="Dokumen sebelumnya" @click="geser(-1)"><Ikon nama="ChevronLeft" :ukuran="17" /></button>
          <span class="min-w-0 flex-1 px-1 text-center text-xs leading-tight sm:w-52 sm:flex-none">
            <b class="block truncate">{{ terpilih ? terpilih.judul : 'Paket SIBOS' }}</b>
            <span class="text-white/60">{{ terpilih ? `${terpilih.kelompok} · PDF ${posisi + 1}/${berkasUnggah.length}` : `${berkasUnggah.length} PDF unggahan →` }}</span>
          </span>
          <button class="tb-ikon h-8 w-8" :disabled="posisi >= berkasUnggah.length - 1" title="Berikutnya (Alt+→)" aria-label="Dokumen berikutnya" @click="geser(1)"><Ikon nama="ChevronRight" :ukuran="17" /></button>
        </div>
        <template v-if="terpilih">
          <a :href="tautanUnduh(terpilih.berkas)" target="_blank" rel="noopener" class="tb-ikon" title="Unduh PDF ini" aria-label="Unduh PDF ini"><Ikon nama="FileDown" :ukuran="18" /></a>
          <a :href="terpilih.berkas.tautan" target="_blank" rel="noopener" class="tb-ikon" title="Buka di Drive" aria-label="Buka di Drive"><Ikon nama="ExternalLink" :ukuran="18" /></a>
          <button class="tb-ikon bg-biru ring-biru shadow-lg shadow-biru/30 hover:bg-blue-700" :disabled="mencetakBerkas" :title="mencetakBerkas ? 'Menyiapkan…' : 'Cetak PDF ini'" aria-label="Cetak PDF ini" @click="cetakBerkas">
            <Ikon :nama="mencetakBerkas ? 'RefreshCw' : 'Printer'" :ukuran="18" :class="mencetakBerkas && 'animate-spin'" />
          </button>
        </template>
        <template v-else>
        <div v-if="!props.hanya" class="relative">
          <button :class="['tb-ikon', menuDok && 'tb-nyala']" :title="`Ceklis dokumen (${pilih.size}/${pilihan.length})`" aria-label="Ceklis dokumen" @click="menuDok = !menuDok"><Ikon nama="ListChecks" :ukuran="18" /><span class="absolute -right-1.5 -top-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-kuning px-1 text-[10px] font-bold text-slate-900">{{ pilih.size }}</span></button>
          <div v-if="menuDok" class="absolute right-0 top-12 z-10 w-72 rounded-2xl bg-white p-2 text-slate-800 shadow-2xl">
            <label v-for="p in pilihan" :key="p.kunci" class="flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm hover:bg-slate-100">
              <input type="checkbox" :checked="pilih.has(p.kunci)" class="h-4 w-4 accent-biru" @change="alih(p.kunci)" /><Ikon :nama="p.ikon" :ukuran="15" class="text-biru" /> {{ p.judul }}
            </label>
          </div>
        </div>
        <button :class="['tb-ikon', nomorHalaman && 'tb-nyala']" :aria-pressed="nomorHalaman" title="Nomor halaman 1/n di pojok kanan atas" aria-label="Nomor halaman" @click="alihNomor"><Ikon nama="Hash" :ukuran="18" /></button>
        <button :class="['tb-ikon max-lg:hidden', muatHalaman && 'tb-nyala']" :aria-pressed="muatHalaman" :title="muatHalaman ? 'Kembali ke lebar normal' : 'Muat satu halaman penuh di layar (fit to page)'" aria-label="Muat satu halaman penuh" @click="alihMuat">
          <Ikon :nama="muatHalaman ? 'StretchHorizontal' : 'Fullscreen'" :ukuran="17" />
        </button>
        <button class="tb-ikon lg:hidden" :title="ukuranAsli ? 'Muat selebar layar' : 'Ukuran asli 100%'" :aria-label="ukuranAsli ? 'Muat selebar layar' : 'Ukuran asli 100%'" @click="ukuranAsli = !ukuranAsli">
          <Ikon :nama="ukuranAsli ? 'Minimize2' : 'Maximize2'" :ukuran="17" />
        </button>
        <button class="tb-ikon bg-emerald-600 ring-emerald-500 hover:bg-emerald-700" title="Unduh Excel" aria-label="Unduh Excel" @click="excel"><Ikon nama="FileSpreadsheet" :ukuran="18" /></button>
        <button v-if="auth.bisa('belanja')" class="tb-ikon" :disabled="!!sibuk || !halaman.length" title="Simpan PDF ke Google Drive" aria-label="Simpan PDF ke Google Drive" @click="simpanDrive">
          <Ikon :nama="sibuk === 'drive' ? 'RefreshCw' : 'CloudUpload'" :ukuran="18" :class="sibuk === 'drive' && 'animate-spin'" />
        </button>
        <button class="tb-ikon" :disabled="!!sibuk || !halaman.length" :title="sibuk === 'pdf' ? 'Membuat PDF…' : 'Unduh PDF'" aria-label="Unduh PDF" @click="unduhPdf">
          <Ikon :nama="sibuk === 'pdf' ? 'RefreshCw' : 'FileDown'" :ukuran="18" :class="sibuk === 'pdf' && 'animate-spin'" />
        </button>
        <button class="tb-ikon bg-biru ring-biru shadow-lg shadow-biru/30 hover:bg-blue-700" :disabled="!halaman.length" title="Cetak" aria-label="Cetak" @click="cetakSekarang"><Ikon nama="Printer" :ukuran="18" /></button>
        <button v-if="adaUnggahan || props.massal" class="flex h-10 items-center gap-1.5 rounded-xl bg-emerald-600 px-3 text-sm font-semibold shadow-lg shadow-emerald-900/30 hover:bg-emerald-700 disabled:opacity-60" :disabled="!halaman.length || !!sibuk" title="Cetak dokumen SIBOS + semua PDF unggahan (SIPLah, lampiran, arsip) sekaligus" @click="cetakSemua">
          <Ikon :nama="sibuk === 'semua' ? 'RefreshCw' : 'PrinterCheck'" :ukuran="17" :class="sibuk === 'semua' && 'animate-spin'" /> <span class="hidden sm:inline">Cetak Semua</span>
        </button>
        </template>
        <button class="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-white/80 hover:bg-white/10 hover:text-white" title="Tutup" aria-label="Tutup" @click="emit('tutup')"><Ikon nama="X" :ukuran="22" /></button>
      </header>

      <div v-if="terpilih" class="flex flex-1 justify-center overflow-hidden p-2 sm:p-6">
        <iframe v-if="terpilih.berkas.tautan !== '#'" :key="terpilih.berkas.tautan" :src="tautanPratinjau(terpilih.berkas)" class="h-full w-full max-w-[860px] rounded-md bg-white shadow-2xl shadow-black/50" allow="autoplay" :title="terpilih.judul" />
        <div v-else class="grid w-full max-w-[860px] place-items-center rounded-md bg-white p-8 text-center text-slate-500 shadow-2xl"><div><Ikon nama="FileText" :ukuran="40" class="mx-auto mb-2 text-slate-300" /><b class="block text-slate-700">{{ terpilih.berkas.nama }}</b>Mode Pratinjau: berkas contoh tidak tersimpan di Drive.</div></div>
      </div>
      <div v-show="!terpilih" class="area gulir-halus flex-1 overflow-auto p-3 sm:p-8" @click="menuDok = false">
        <SkalaPratinjau ref="skala" :asli="ukuranAsli" :muat-halaman="muatHalaman">
          <div ref="wadah" class="paket" :style="gayaWadah">
            <Halaman v-for="(h, i) in halaman" :key="h.id + i" :mendatar="h.mendatar" :judul="h.judul" :no="nomorHalaman && h.dari > 1 ? h.no : 0" :dari="h.dari" :tinggi-maks="h.satuHalaman ? tinggiSatuHalaman : 0">
              <component :is="h.komponen" v-bind="h.props" />
            </Halaman>
            <p v-if="!halaman.length" class="py-20 text-center text-white/70">Tidak ada dokumen dipilih.</p>
          </div>
        </SkalaPratinjau>
      </div>
    </div>
  </Teleport>
</template>

<style>
.jendela-paket .halaman { background: #fff; color: #000; margin: 0 auto 1.5rem; box-shadow: 0 25px 50px -12px rgb(0 0 0 / 0.5); width: 215mm; min-height: 330mm; padding: var(--mp); box-sizing: border-box; font-family: 'Times New Roman', Times, serif; font-size: var(--ukuran); line-height: var(--spasi); }
.jendela-paket .halaman.mendatar { width: 330mm; min-height: 215mm; padding: var(--ml); }
@media print {
  body.sedang-cetak-paket > *:not(.jendela-paket) { display: none !important; }
  body.sedang-cetak-paket { background: #fff !important; }
  .jendela-paket { position: static !important; background: #fff !important; backdrop-filter: none !important; display: block !important; }
  .jendela-paket .bilah { display: none !important; }
  .jendela-paket .area { overflow: visible !important; padding: 0 !important; }
  .jendela-paket .halaman { box-shadow: none !important; padding: 0 !important; width: auto !important; min-height: 0 !important; margin: 0 !important; break-after: page; page-break-after: always; }
  .jendela-paket .halaman:last-child { break-after: auto; page-break-after: auto; }
  /* Chrome memotong isi tepat di batas margin kertas → garis tepi kanan tabel (border-collapse, separuh di luar kotak) hilang.
     Isi diberi jarak 1pt di kiri-kanan agar garis tepi tabel tetap tercetak. */
  .jendela-paket .halaman > .isi-halaman { padding-left: 1pt; padding-right: 1.5pt; }
  .jendela-paket .halaman.mendatar { page: mendatar; }
  /* Paket bercampur tegak & mendatar: halaman mendatar diputar di dalam lembar tegak (lihat putarMendatar) */
  .jendela-paket.putar-mendatar .halaman.mendatar { page: auto; position: relative; overflow: clip; contain: strict; width: var(--lebar-putar) !important; height: var(--tinggi-putar) !important; break-inside: avoid; }
  .jendela-paket.putar-mendatar .halaman.mendatar > .isi-halaman { position: absolute !important; top: 0; left: 0; transform-origin: 0 0; transform: var(--putar); }
}
</style>
