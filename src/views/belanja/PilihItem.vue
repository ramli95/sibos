<script setup>
// Memilih/mengubah satu item belanja: dari Standar Harga (harga sekolah, pembanding SSH) lalu dikaitkan ke uraian RKAS.
import InputAngka from '@/components/InputAngka.vue'
import { reactive, ref, computed } from 'vue'
import { volumeDariJumlah } from '@/utils/gabungSiplah'
import { rupiah, NAMA_BULAN } from '@/utils/format'
import { usulanUraian, uraianPersis, kunciUraian, petaPagu, rapikanNamaItem, bersihSpesifikasi, NAMA_SNP, NAMA_KOMPONEN } from '@/utils/belanja'
import { kategoriRekening, KATEGORI } from '@/utils/arkas'
import { kunciNama, tanpaKembar } from '@/utils/hargaRkas'
import { useBelanja } from '@/stores/belanja'
import Ikon from '@/components/Ikon.vue'
import Laci from '@/components/Laci.vue'
import { useRkas } from '@/stores/rkas'

const props = defineProps({
  item: Object, // null = item baru
  harga: { type: Array, default: () => [] },
  uraian: { type: Array, default: () => [] },
  pakai: { type: Function, required: true }, // (kunci) → { komitmen, bulanKomitmen[12] } tanpa item ini
  bulan: { type: Number, default: null }, // 0–11, bulan transaksi
  namaRekening: { type: Function, default: (k) => k },
  namaKegiatan: { type: Function, default: (k) => k },
})
const emit = defineEmits(['tutup', 'simpan'])

const JENIS = [['barang', 'Barang', 'Package'], ['jasa', 'Jasa', 'Wrench'], ['konsumsi', 'Konsumsi', 'UtensilsCrossed']]
const f = reactive({
  id_harga: null, nama: '', spesifikasi: '', jenis: 'barang', volume: 1, satuan: '', harga: 0, harga_ssh: 0,
  kode_kegiatan: '', kode_rekening: '', uraian_rkas: '', harga_rkas: 0, luar_rkas: false, kategori: '', ...(props.item || {}),
})
// Transaksi migrasi memakai tanda "-" untuk uraian yang belum dikaitkan
if (f.kode_rekening === '-') Object.assign(f, { kode_rekening: '', uraian_rkas: '', harga_rkas: 0, kategori: '' })
if (!f.kategori && f.kode_rekening) f.kategori = kategoriRekening(f.kode_rekening)

/* ---------- Rekening belanja (3 kategori ARKAS) + pagu & sisa per kategori (Perbaikan 5) ---------- */
const belanjaStore = useBelanja()
const KODE_KAT = { operasional: '5.1.02', alat_mesin: '5.2.02', aset_lain: '5.2.05' }
const ringkasKategori = computed(() => Object.keys(KODE_KAT).map((k) => {
  const pagu = props.uraian.filter((u) => (u.kategori || kategoriRekening(u.kode_rekening)) === k).reduce((s, u) => s + (Number(u.jumlah) || 0), 0)
  const pakai = (belanjaStore.daftar || []).flatMap((b) => b.item || []).filter((i) => (i.kategori || kategoriRekening(i.kode_rekening)) === k).reduce((s, i) => s + (Number(i.jumlah) || 0), 0)
  return { k, kode: KODE_KAT[k], nama: k === 'operasional' ? 'Barang & Jasa' : KATEGORI[k]?.nama || k, pagu, sisa: pagu - pakai }
}))
// Uraian disaring per rekening hanya bila rekeningnya sengaja dipilih: uraian bisa pindah rekening saat pergeseran RKAS
const saringKat = ref(false)
function pilihKategori(k) {
  f.kategori = f.kategori === k ? '' : k
  saringKat.value = !!f.kategori
  // Uraian/rekening yang sudah dipilih tetapi beda kategori dilepas
  if (f.kategori && f.kode_rekening && kategoriRekening(f.kode_rekening) !== f.kategori) Object.assign(f, { kode_kegiatan: f.luar_rkas ? f.kode_kegiatan : '', kode_rekening: '', uraian_rkas: f.luar_rkas ? f.uraian_rkas : '', harga_rkas: 0 })
}
// Warna lembut per rekening agar mudah dikenali: biru (barang & jasa), jingga (alat & mesin), tosca (aset tetap lainnya)
const WARNA_KAT = {
  operasional: { kartu: 'border-blue-200 bg-blue-50/70 dark:border-blue-900 dark:bg-blue-950/30', pilih: 'border-blue-500 ring-2 ring-blue-300 dark:ring-blue-700', teks: 'text-blue-700 dark:text-blue-300' },
  alat_mesin: { kartu: 'border-amber-200 bg-amber-50/70 dark:border-amber-900 dark:bg-amber-950/30', pilih: 'border-amber-500 ring-2 ring-amber-300 dark:ring-amber-700', teks: 'text-amber-700 dark:text-amber-300' },
  aset_lain: { kartu: 'border-teal-200 bg-teal-50/70 dark:border-teal-900 dark:bg-teal-950/30', pilih: 'border-teal-500 ring-2 ring-teal-300 dark:ring-teal-700', teks: 'text-teal-700 dark:text-teal-300' },
}
const cocokKat = (kode) => !saringKat.value || !f.kategori || kategoriRekening(kode) === f.kategori

/* ---------- Di luar RKAS: belanja dulu, uraiannya ditambahkan di ARKAS saat pergeseran/perubahan ---------- */
const rkasStore = useRkas()
const kegiatanLuar = computed(() => {
  const peta = new Map()
  rkasStore.refKegiatan.filter((k) => k.kode.split('.').length === 3).forEach((k) => peta.set(k.kode, k.nama))
  props.uraian.forEach((u) => { if (!peta.has(u.kode_kegiatan)) peta.set(u.kode_kegiatan, props.namaKegiatan(u.kode_kegiatan)) })
  return [...peta.entries()].sort((a, b) => a[0].localeCompare(b[0], 'id', { numeric: true }))
})
const rekeningLuar = computed(() => {
  const peta = new Map()
  rkasStore.refRekening.forEach((r) => peta.set(r.kode, r.nama))
  props.uraian.forEach((u) => { if (!peta.has(u.kode_rekening)) peta.set(u.kode_rekening, props.namaRekening(u.kode_rekening)) })
  return [...peta.entries()].filter(([k]) => /^5\./.test(k) && cocokKat(k)).sort((a, b) => a[0].localeCompare(b[0], 'id', { numeric: true }))
})
function alihLuar() {
  f.luar_rkas = !f.luar_rkas
  if (!f.luar_rkas) Object.assign(f, { kode_kegiatan: '', kode_rekening: '', uraian_rkas: '', harga_rkas: 0 })
}
const cariHarga = ref('')
const cariUraian = ref('')
const lihatSemuaUraian = ref(false)

const jenisDariHarga = (h) => (h.jenis === 'jasa' ? 'jasa' : h.jenis === 'konsumsi' ? 'konsumsi' : 'barang')
// Semua kata harus ada, urutannya bebas
const cocokKata = (q, ...isi) => { const t = isi.join(' ').toLowerCase(); return q.toLowerCase().split(/\s+/).filter(Boolean).every((k) => t.includes(k)) }
const diRkas = computed(() => new Set(props.uraian.map((u) => kunciNama(u.uraian, u.satuan))))
const hargaRkas = computed(() => new Set(props.uraian.map((u) => `${kunciNama(u.uraian, u.satuan)}|${u.harga}`)))
const adaDiRkas = (h) => hargaRkas.value.has(`${kunciNama(h.nama_item, h.satuan)}|${h.harga}`)
const ketRkas = (h) => (!props.uraian.length || adaDiRkas(h) ? '' : diRkas.value.has(kunciNama(h.nama_item, h.satuan)) ? ' · harga RKAS lama' : ' · tidak ada di RKAS')
const pilihanHarga = computed(() => tanpaKembar(props.harga, f.id_harga))
const BATAS_HARGA = 150
const cocokHarga = computed(() => {
  const d = pilihanHarga.value.filter((h) => h.aktif !== false && h.jenis !== 'honor' && h.jenis !== 'transpor' && cocokKata(cariHarga.value, h.nama_item, h.kelompok, h.kode_item, h.spesifikasi))
  return [...d.filter(adaDiRkas), ...d.filter((h) => !adaDiRkas(h))] // yang ada di RKAS berlaku tampil lebih dulu
})
const hasilHarga = computed(() => cocokHarga.value.slice(0, BATAS_HARGA))
const volumeIsi = ref('')
function pilihHarga(h) {
  const v = props.item ? volumeDariJumlah(f, h.harga) : null
  volumeIsi.value = v ? `Volume diisi ${v} ${h.satuan || ''} supaya jumlahnya tetap ${rupiah(v * h.harga)}. Ubah bila tidak sesuai.` : ''
  if (v) f.volume = v
  Object.assign(f, {
    id_harga: h.id, nama: rapikanNamaItem(h.nama_item, jenisDariHarga(h)), spesifikasi: bersihSpesifikasi(h.spesifikasi), jenis: jenisDariHarga(h), satuan: h.satuan,
    harga: h.harga, harga_ssh: h.harga_ssh || 0,
  })
  // Uraian RKAS otomatis hanya bila namanya sama dan tidak ada kembarannya di kegiatan lain
  const u = uraianPersis(h.nama_item, props.uraian, h.harga)
  if (u && (!f.kode_rekening || takAda.value)) pilihUraian(u)
  buka.value = 2 // lanjut ke Rincian item
}
const terpilihHarga = computed(() => props.harga.find((h) => h.id === f.id_harga))

const usulan = computed(() => usulanUraian(terpilihHarga.value?.nama_item || f.nama, terpilihHarga.value?.kode_rekening, props.uraian, { harga: f.harga }))
const daftarUraian = computed(() => {
  const q = cariUraian.value.trim()
  if (!q && !lihatSemuaUraian.value) return usulan.value.filter((u) => cocokKat(u.kode_rekening))
  return props.uraian.filter((u) => cocokKat(u.kode_rekening)).filter((u) => cocokKata(q, u.uraian, u.kode_kegiatan, u.kode_rekening, props.namaKegiatan(u.kode_kegiatan)))
})
function pilihUraian(u) {
  if (saringKat.value && kategoriRekening(u.kode_rekening) !== f.kategori) saringKat.value = false
  Object.assign(f, { kode_kegiatan: u.kode_kegiatan, kode_rekening: u.kode_rekening, uraian_rkas: u.uraian, harga_rkas: u.harga, kategori: u.kategori || kategoriRekening(u.kode_rekening) })
  f.kategori = f.kategori || kategoriRekening(u.kode_rekening)
  if (!f.satuan) f.satuan = u.satuan
  if (!f.harga) f.harga = u.harga
  if (!f.nama) f.nama = u.uraian
}
// Uraian dikelompokkan per kegiatan ARKAS (SNP.Komponen.Kegiatan, mis. 03.01.01) agar item yang sama di beberapa
// kegiatan (mis. konsumsi snack/nasi) tidak salah pilih — kegiatan menentukan isi kwitansi & sampul.
const kodeKeg3 = (k) => String(k || '').split('.').slice(0, 3).join('.')
const namaKeg3 = (k) => props.namaKegiatan(kodeKeg3(k)) || props.namaKegiatan(k) || ''
const kelompokUraian = computed(() => {
  const peta = new Map()
  daftarUraian.value.forEach((u) => { const k = kodeKeg3(u.kode_kegiatan); if (!peta.has(k)) { const [a, b] = k.split('.'); peta.set(k, { kode: k, nama: namaKeg3(u.kode_kegiatan), komponen: NAMA_KOMPONEN[String(b || '').padStart(2, '0')] || '', snp: NAMA_SNP[String(a || '').padStart(2, '0')] || '', isi: [] }) }; peta.get(k).isi.push(u) })
  return [...peta.values()]
})
const WARNA_KEG = ['bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-200', 'bg-violet-100 text-violet-800 dark:bg-violet-950/60 dark:text-violet-200', 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-200', 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200', 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-200']
const ringkas1 = computed(() => f.id_harga ? `Dipilih: ${f.nama}` : 'Belum dipilih (boleh diisi manual)')
const ringkas2 = computed(() => f.nama ? `${f.nama} · ${f.volume || 0} ${f.satuan || ''} × ${rupiah(f.harga)} = ${rupiah(jumlah.value)}` : 'Belum diisi')
const ringkas3 = computed(() => f.luar_rkas ? `Diluar ARKAS · ${f.kode_kegiatan || 'kegiatan belum dipilih'}` : f.kode_rekening ? `${f.kode_kegiatan} · ${f.kode_rekening} · ${f.uraian_rkas}` : 'Belum dikaitkan')
const uraianTerpilih = computed(() => props.uraian.find((u) => kunciUraian(u) === kunciUraian(f) && u.harga === f.harga_rkas) || props.uraian.find((u) => kunciUraian(u) === kunciUraian(f)))

// Tautan lama ke uraian yang sudah dihapus/diganti di RKAS berlaku
const takAda = computed(() => !!f.kode_rekening && !f.luar_rkas && props.uraian.length > 0 && !uraianTerpilih.value)
// Tiga bagian buka-tutup: hanya satu terbuka; mulai dari Standar Harga, atau langsung Kaitkan ARKAS bila itu yang perlu dibetulkan
const buka = ref(props.item && props.uraian.length && !f.luar_rkas && (!f.kode_rekening || takAda.value) ? 3 : 1)

const jumlah = computed(() => Math.round((Number(f.volume) || 0) * (Number(f.harga) || 0)))
const pagu = computed(() => petaPagu(props.uraian))
const paguUraian = (u) => pagu.value.get(kunciUraian(u))?.jumlah ?? u.jumlah
const info = computed(() => {
  const u = uraianTerpilih.value
  if (!u) return null
  const p = props.pakai(kunciUraian(u)), g = pagu.value.get(kunciUraian(u)) || u
  const sisa = g.jumlah - p.komitmen
  const m = props.bulan
  const rencanaBulan = m != null && u.bulan ? g.bulan[m] : null
  const sisaBulan = rencanaBulan != null ? rencanaBulan - p.bulanKomitmen[m] : null
  return { u, sisa, sisaBulan, rencanaBulan, lewat: jumlah.value > sisa, lewatBulan: sisaBulan != null && jumlah.value > sisaBulan }
})
const peringatan = computed(() => {
  const w = []
  if (f.luar_rkas) w.push({ nada: 'info', teks: 'Item di luar RKAS: jangan lupa tambahkan uraiannya di ARKAS saat pergeseran/perubahan (lihat RKAS → Pergeseran).' })
  if (takAda.value) w.push({ nada: 'peringatan', teks: `Uraian "${f.uraian_rkas}" (${f.kode_kegiatan}) tidak ada di RKAS ${rkasStore.versiBerlaku?.nama || 'berlaku'}. Pilih uraian penggantinya.` })
  if (info.value?.lewat) w.push({ nada: 'bahaya', teks: `Melebihi sisa pagu uraian (${rupiah(info.value.sisa)}). Perlu pergeseran di ARKAS.` })
  else if (info.value?.lewatBulan) w.push({ nada: 'peringatan', teks: `Melebihi sisa rencana ${NAMA_BULAN[props.bulan]} (${rupiah(info.value.sisaBulan)}).` })
  if (f.harga_ssh && f.harga > f.harga_ssh) w.push({ nada: 'peringatan', teks: `Harga di atas SSH (${rupiah(f.harga_ssh)}). Siapkan alasan/pembanding harga.` })
  if (volumeIsi.value) w.push({ nada: 'info', teks: volumeIsi.value })
  if (!f.id_harga && f.nama) w.push({ nada: 'info', teks: 'Item tidak diambil dari Standar Harga.' })
  return w
})
const sah = computed(() => f.nama.trim() && Number(f.volume) > 0 && f.satuan.trim() && Number(f.harga) > 0 && f.kode_rekening && (!f.luar_rkas || f.kode_kegiatan))
function simpan() {
  if (!sah.value) return
  const nama = rapikanNamaItem(f.nama, f.jenis)
  const luar = f.luar_rkas ? { uraian_rkas: f.uraian_rkas?.trim() || nama, harga_rkas: Math.round(Number(f.harga)), kategori: f.kode_rekening ? kategoriRekening(f.kode_rekening) : f.kategori || 'operasional' } : {}
  emit('simpan', { ...f, ...luar, nama, volume: Number(f.volume), harga: Math.round(Number(f.harga)) })
}
const NADA = { bahaya: 'bg-rose-50 text-rose-800 dark:bg-rose-950/40 dark:text-rose-200', peringatan: 'bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-200', info: 'bg-blue-50 text-blue-900 dark:bg-blue-950/40 dark:text-blue-200' }
</script>

<template>
  <Laci :judul="props.item ? 'Ubah item' : 'Tambah item'" subjudul="Standar Harga → uraian RKAS" ikon="Package" lebar="max-w-3xl" @tutup="emit('tutup')">
    <div class="space-y-6 p-5">
      <!-- 1. Standar harga -->
      <section class="space-y-3">
        <button type="button" class="flex w-full items-center gap-2 text-left text-sm font-bold" :aria-expanded="buka === 1" @click="buka = buka === 1 ? 0 : 1">
          <span class="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-sky-500 text-xs text-white">1</span><span class="shrink-0">Pilih dari Standar Harga</span>
          <span v-if="buka !== 1" class="min-w-0 flex-1 truncate text-xs font-normal text-slate-500">{{ ringkas1 }}</span><span v-else class="flex-1" />
          <Ikon :nama="buka === 1 ? 'ChevronUp' : 'ChevronDown'" :ukuran="17" class="shrink-0 text-slate-400" />
        </button>
        <div v-show="buka === 1" class="space-y-3">
        <div class="relative">
          <Ikon nama="Search" :ukuran="17" class="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input v-model="cariHarga" class="masukan pl-9" placeholder="Cari item: service AC, kertas, konsumsi…" />
        </div>
        <div class="gulir-halus max-h-[26rem] space-y-1.5 overflow-y-auto overscroll-contain pr-1">
          <button v-for="h in hasilHarga" :key="h.id" type="button" @click="pilihHarga(h)"
                  :class="['flex w-full items-center gap-3 rounded-xl border p-2.5 text-left text-sm transition', f.id_harga === h.id ? 'border-biru bg-biru/5 dark:bg-blue-950/30' : 'border-slate-200 hover:border-slate-300 dark:border-slate-700']">
            <span class="grid h-8 w-8 shrink-0 place-items-center rounded-lg ikon-chip"><Ikon :nama="h.jenis === 'jasa' ? 'Wrench' : h.jenis === 'konsumsi' ? 'UtensilsCrossed' : 'Package'" :ukuran="15" /></span>
            <span class="min-w-0 flex-1"><b class="block truncate">{{ h.nama_item }}</b><span class="text-xs text-slate-500">{{ h.kelompok }} · {{ h.satuan }}{{ ketRkas(h) }}</span></span>
            <span class="text-right"><b class="angka block">{{ rupiah(h.harga) }}</b><span v-if="h.harga_ssh" :class="['text-[11px]', h.harga > h.harga_ssh ? 'text-rose-600' : 'text-slate-500']">SSH {{ rupiah(h.harga_ssh) }}</span></span>
          </button>
          <p v-if="cocokHarga.length > BATAS_HARGA" class="p-2 text-center text-xs text-slate-500">{{ cocokHarga.length - BATAS_HARGA }} item lagi — ketik namanya untuk mencari.</p>
          <p v-if="!hasilHarga.length" class="rounded-xl bg-slate-50 p-3 text-center text-xs text-slate-500 dark:bg-slate-800/50">Tidak ditemukan. Isi item secara manual di bawah, atau tambahkan dulu ke Standar Harga.</p>
        </div>
        </div>
      </section>

      <!-- 2. Rincian item -->
      <section class="space-y-3 border-t border-slate-200 pt-4 dark:border-slate-700">
        <button type="button" class="flex w-full items-center gap-2 text-left text-sm font-bold" :aria-expanded="buka === 2" @click="buka = buka === 2 ? 0 : 2">
          <span class="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-violet-500 text-xs text-white">2</span><span class="shrink-0">Rincian item</span>
          <span v-if="buka !== 2" class="min-w-0 flex-1 truncate text-xs font-normal text-slate-500">{{ ringkas2 }}</span><span v-else class="flex-1" />
          <Ikon :nama="buka === 2 ? 'ChevronUp' : 'ChevronDown'" :ukuran="17" class="shrink-0 text-slate-400" />
        </button>
        <div v-show="buka === 2" class="space-y-3">
        <div class="grid grid-cols-3 gap-2">
          <label v-for="[v, l, ik] in JENIS" :key="v" :class="['flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border p-2.5 text-sm font-semibold', f.jenis === v ? 'border-biru bg-biru/5 text-biru dark:bg-blue-950/30 dark:text-blue-300' : 'border-slate-300 dark:border-slate-600']">
            <input v-model="f.jenis" type="radio" :value="v" class="sr-only" /><Ikon :nama="ik" :ukuran="15" /> {{ l }}
          </label>
        </div>
        <div>
          <p class="label">Rekening belanja</p>
          <div class="grid gap-2 sm:grid-cols-3">
            <button v-for="r in ringkasKategori" :key="r.k" type="button" @click="pilihKategori(r.k)"
                    :class="['relative rounded-xl border p-2.5 text-left text-sm transition', WARNA_KAT[r.k].kartu, f.kategori === r.k ? WARNA_KAT[r.k].pilih : 'opacity-90 hover:opacity-100']">
              <Ikon v-if="f.kategori === r.k" nama="CircleCheck" :ukuran="17" :class="['absolute right-2 top-2', WARNA_KAT[r.k].teks]" />
              <span :class="['flex items-center gap-1.5 font-bold', WARNA_KAT[r.k].teks]"><Ikon :nama="KATEGORI[r.k]?.ikon || 'Layers'" :ukuran="15" /> {{ r.nama }}</span>
              <span class="kode block text-[11px] text-slate-500">{{ r.kode }}</span>
              <span v-if="r.pagu" class="mt-1 block text-[11px] text-slate-500">Pagu ARKAS <b class="angka text-slate-700 dark:text-slate-200">{{ rupiah(r.pagu) }}</b><br />Sisa <b :class="['angka', r.sisa < 0 ? 'text-rose-600' : 'text-emerald-600 dark:text-emerald-400']">{{ rupiah(r.sisa) }}</b></span>
              <span v-else class="mt-1 block text-[11px] text-amber-600">Belum ada pagu di RKAS</span>
            </button>
          </div>
        </div>
        <div><label class="label" for="it-nama">Nama barang/jasa <span class="text-merah">*</span></label><input id="it-nama" v-model="f.nama" class="masukan" @blur="f.nama = rapikanNamaItem(f.nama, f.jenis)" />
          <p v-if="f.jenis === 'jasa'" class="mt-1 text-xs text-slate-500">Item jasa otomatis diawali kata “Jasa”.</p></div>
        <div><label class="label" for="it-spek">Spesifikasi / ruang lingkup</label><input id="it-spek" v-model="f.spesifikasi" class="masukan" placeholder="Merek, ukuran, lingkup pekerjaan…" /></div>
        <div class="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div><label class="label" for="it-vol">Volume <span class="text-merah">*</span></label><InputAngka id="it-vol" v-model="f.volume" class="masukan angka" /></div>
          <div><label class="label" for="it-sat">Satuan <span class="text-merah">*</span></label><input id="it-sat" v-model="f.satuan" class="masukan" /></div>
          <div class="col-span-2"><label class="label" for="it-hrg">Harga satuan (Rp) <span class="text-merah">*</span></label><InputAngka id="it-hrg" v-model="f.harga" class="masukan angka" /></div>
        </div>
        <p class="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-sm dark:bg-slate-800/50"><span class="text-slate-500">Jumlah</span><b class="angka">{{ rupiah(jumlah) }}</b></p>
        </div>
      </section>

      <!-- 3. Uraian RKAS -->
      <section class="space-y-3 border-t border-slate-200 pt-4 dark:border-slate-700">
        <button type="button" class="flex w-full items-center gap-2 text-left text-sm font-bold" :aria-expanded="buka === 3" @click="buka = buka === 3 ? 0 : 3">
          <span class="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-emerald-500 text-xs text-white">3</span><span class="shrink-0">Kaitkan ARKAS <span class="text-merah">*</span></span>
          <span v-if="buka !== 3" class="min-w-0 flex-1 truncate text-xs font-normal text-slate-500">{{ ringkas3 }}</span><span v-else class="flex-1" />
          <Ikon :nama="buka === 3 ? 'ChevronUp' : 'ChevronDown'" :ukuran="17" class="shrink-0 text-slate-400" />
        </button>
        <div v-show="buka === 3" class="space-y-3">
        <label class="flex cursor-pointer items-start gap-3 rounded-xl border border-amber-300 bg-amber-50/60 p-3 text-sm dark:border-amber-700 dark:bg-amber-950/30">
          <input type="checkbox" :checked="f.luar_rkas" class="mt-0.5 h-4 w-4 accent-[#E3A414]" @change="alihLuar" />
          <span><b class="block">Diluar ARKAS</b><span class="text-xs text-slate-600 dark:text-slate-300">Item akan ditambahkan di ARKAS saat pergeseran/perubahan.</span></span>
        </label>
        <div v-if="f.luar_rkas" class="grid gap-3 sm:grid-cols-2">
          <div><label class="label" for="it-keg">Kegiatan ARKAS <span class="text-merah">*</span></label>
            <select id="it-keg" v-model="f.kode_kegiatan" class="masukan"><option value="">— pilih kegiatan —</option><option v-for="[k, n] in kegiatanLuar" :key="k" :value="k">{{ k }} · {{ n }}</option></select></div>
          <div><label class="label" for="it-rek">Rekening belanja <span class="text-merah">*</span></label>
            <select id="it-rek" v-model="f.kode_rekening" class="masukan"><option value="">— pilih rekening —</option><option v-for="[k, n] in rekeningLuar" :key="k" :value="k">{{ k }} · {{ n }}</option></select></div>
          <div class="sm:col-span-2"><label class="label" for="it-urk">Uraian yang akan ditambahkan di ARKAS</label><input id="it-urk" v-model="f.uraian_rkas" class="masukan" :placeholder="f.nama || 'Sama dengan nama item'" /></div>
        </div>
        <div v-if="!f.luar_rkas" class="flex gap-2">
          <div class="relative flex-1">
            <Ikon nama="Search" :ukuran="17" class="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input v-model="cariUraian" class="masukan pl-9" placeholder="Cari uraian, kode kegiatan, kode rekening…" />
          </div>
          <button type="button" class="tombol-garis px-3" @click="lihatSemuaUraian = !lihatSemuaUraian"><Ikon :nama="lihatSemuaUraian ? 'Sparkles' : 'ListTree'" :ukuran="16" class="text-biru" /> {{ lihatSemuaUraian ? 'Usulan' : `Semua (${props.uraian.length})` }}</button>
        </div>
        <template v-if="!f.luar_rkas">
        <p class="flex flex-wrap items-center gap-x-1.5 text-xs text-slate-500"><Ikon nama="ClipboardList" :ukuran="13" class="text-emerald-600" /> RKAS <b class="text-slate-700 dark:text-slate-200">{{ rkasStore.versiBerlaku?.nama || '—' }}</b> · {{ !cariUraian && !lihatSemuaUraian ? 'usulan yang mirip nama item' : `${daftarUraian.length} uraian` }}
          <button v-if="saringKat && f.kategori" type="button" class="lencana bg-blue-50 text-blue-700 hover:bg-blue-100 dark:bg-blue-950/40 dark:text-blue-300" @click="saringKat = false">{{ ringkasKategori.find((r) => r.k === f.kategori)?.nama }} <Ikon nama="X" :ukuran="11" /></button></p>
        <p v-if="kelompokUraian.length > 1" class="text-xs font-semibold text-amber-700 dark:text-amber-300"><Ikon nama="TriangleAlert" :ukuran="13" class="inline" /> Uraian ini ada di {{ kelompokUraian.length }} kegiatan — pastikan memilih kegiatan yang benar (menentukan kwitansi & sampul).</p>
        <div class="gulir-halus max-h-[26rem] space-y-2 overflow-y-auto overscroll-contain rounded-xl pr-1">
          <div v-for="(g, gi) in kelompokUraian" :key="g.kode" class="space-y-1.5">
            <div :class="['sticky top-0 z-[1] flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-bold shadow-sm', WARNA_KEG[gi % WARNA_KEG.length]]">
              <Ikon nama="FolderKanban" :ukuran="14" class="shrink-0" /><span class="kode shrink-0">{{ g.kode || '—' }}</span><span class="min-w-0 flex-1">{{ g.nama || 'Kegiatan' }}<span v-if="g.komponen" class="block text-[11px] font-normal opacity-90"><Ikon nama="Layers" :ukuran="11" class="inline" /> {{ g.komponen }} · {{ g.snp }}</span></span><span class="shrink-0 font-normal opacity-75">{{ g.isi.length }} uraian</span>
            </div>
            <button v-for="u in g.isi" :key="u.id" type="button" @click="pilihUraian(u)"
                    :class="['w-full rounded-xl border p-2.5 text-left text-sm transition', uraianTerpilih?.id === u.id ? 'border-biru bg-biru/5 ring-1 ring-biru/40 dark:bg-blue-950/30' : 'border-slate-200 hover:border-slate-300 dark:border-slate-700']">
              <span class="flex items-start justify-between gap-2"><b class="min-w-0 flex-1">{{ u.uraian }}</b><b class="angka shrink-0">{{ rupiah(u.harga) }}</b></span>
              <span class="kode mt-0.5 block text-[11px] text-slate-500">{{ u.kode_kegiatan }} · {{ u.kode_rekening }} · {{ props.namaRekening(u.kode_rekening) }}</span>
              <span class="mt-0.5 block text-[11px] text-slate-500">Pagu {{ rupiah(paguUraian(u)) }} · sisa <b :class="paguUraian(u) - props.pakai(kunciUraian(u)).komitmen <= 0 ? 'text-rose-600' : 'text-emerald-600 dark:text-emerald-400'">{{ rupiah(paguUraian(u) - props.pakai(kunciUraian(u)).komitmen) }}</b></span>
            </button>
          </div>
          <p v-if="!daftarUraian.length" class="rounded-xl bg-slate-50 p-3 text-center text-xs text-slate-500 dark:bg-slate-800/50">Tidak ada usulan. Tekan “Semua” atau cari uraian RKAS.</p>
        </div>
        <div v-if="f.kode_kegiatan" class="flex items-start gap-2 rounded-xl border border-biru/30 bg-biru/5 p-2.5 text-sm dark:bg-blue-950/30"><Ikon nama="FolderKanban" :ukuran="16" class="mt-0.5 shrink-0 text-biru" />
          <span class="min-w-0"><span class="block text-[11px] text-slate-500">Kegiatan terpilih</span><b class="kode">{{ kodeKeg3(f.kode_kegiatan) }}</b> · <b>{{ namaKeg3(f.kode_kegiatan) || 'Kegiatan' }}</b></span></div>
        <div v-if="info" class="grid grid-cols-2 gap-2 text-sm sm:grid-cols-3">
          <div class="rounded-xl bg-slate-50 p-2.5 dark:bg-slate-800/50"><p class="text-[11px] text-slate-500">Rekening</p><p class="kode truncate text-xs font-semibold">{{ f.kode_rekening }}</p><p class="truncate text-[11px] text-slate-500">{{ props.namaRekening(f.kode_rekening) }}</p></div>
          <div class="rounded-xl bg-slate-50 p-2.5 dark:bg-slate-800/50"><p class="text-[11px] text-slate-500">Sisa pagu uraian</p><p :class="['angka font-bold', info.lewat ? 'text-rose-600' : 'text-emerald-600 dark:text-emerald-400']">{{ rupiah(info.sisa) }}</p></div>
          <div v-if="info.rencanaBulan != null" class="rounded-xl bg-slate-50 p-2.5 dark:bg-slate-800/50"><p class="text-[11px] text-slate-500">Sisa rencana {{ NAMA_BULAN[props.bulan] }}</p><p :class="['angka font-bold', info.lewatBulan ? 'text-amber-600' : '']">{{ rupiah(info.sisaBulan) }}</p></div>
        </div>
        </template>
        </div>
      </section>

      <div v-for="(w, i) in peringatan" :key="i" :class="['flex gap-2 rounded-xl p-3 text-sm', NADA[w.nada]]"><Ikon :nama="w.nada === 'info' ? 'Info' : 'TriangleAlert'" :ukuran="17" class="mt-0.5" /> {{ w.teks }}</div>
    </div>
    <template #kaki>
      <button class="tombol-utama" :disabled="!sah" @click="simpan"><Ikon nama="Save" :ukuran="17" /> {{ props.item ? 'Simpan item' : 'Tambahkan' }}</button>
      <button class="tombol-garis" @click="emit('tutup')">Batal</button>
      <span v-if="!sah" class="text-xs text-slate-500">Lengkapi nama, volume, satuan, harga & uraian RKAS{{ f.luar_rkas ? ' (kegiatan & rekening)' : '' }}.</span>
    </template>
  </Laci>
</template>
