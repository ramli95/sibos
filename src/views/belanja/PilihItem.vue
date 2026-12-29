<script setup>
// Memilih/mengubah satu item belanja: dari Standar Harga (harga sekolah, pembanding SSH) lalu dikaitkan ke uraian RKAS.
import InputAngka from '@/components/InputAngka.vue'
import { reactive, ref, computed } from 'vue'
import { volumeDariJumlah } from '@/utils/gabungSiplah'
import { rupiah, NAMA_BULAN } from '@/utils/format'
import { usulanUraian, uraianPersis, kunciUraian, petaPagu, rapikanNamaItem, bersihSpesifikasi, NAMA_SNP } from '@/utils/belanja'
import { urutSaran } from '@/utils/saranRkas'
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
  const pakai = (belanjaStore.daftar || []).filter((b) => !['draf', 'batal'].includes(b.status)).flatMap((b) => b.item || []).filter((i) => (i.kategori || kategoriRekening(i.kode_rekening)) === k).reduce((s, i) => s + (Number(i.jumlah) || 0), 0)
  return { k, nama: k === 'operasional' ? 'Barang & Jasa' : KATEGORI[k]?.nama || k, pagu, sisa: pagu - pakai }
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
  const d = [...peta.entries()]
  return d.map(([k, n]) => [k, bedakan(n || 'Kegiatan', k, d.filter((x) => x[1] === n).length)]).sort((a, b) => a[1].localeCompare(b[1], 'id'))
})
const rekeningLuar = computed(() => {
  const peta = new Map()
  rkasStore.refRekening.forEach((r) => peta.set(r.kode, r.nama))
  props.uraian.forEach((u) => { if (!peta.has(u.kode_rekening)) peta.set(u.kode_rekening, props.namaRekening(u.kode_rekening)) })
  return [...peta.entries()].filter(([k]) => /^5\./.test(k) && cocokKat(k)).sort((a, b) => String(a[1]).localeCompare(String(b[1]), 'id'))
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

const usulan = computed(() => {
  const nama = terpilihHarga.value?.nama_item || f.nama
  const d = [...urutSaran(nama, f.harga, props.uraian).slice(0, 12).map((x) => x.u), ...usulanUraian(nama, terpilihHarga.value?.kode_rekening, props.uraian, { harga: f.harga })]
  return [...new Set(d)].slice(0, 16)
})
const kegiatanKembar = computed(() => new Set(usulan.value.filter((u) => u.uraian === usulan.value[0].uraian).map((u) => u.kode_kegiatan)).size)
const daftarUraian = computed(() => {
  const q = cariUraian.value.trim()
  if (!q && !lihatSemuaUraian.value) return usulan.value.filter((u) => cocokKat(u.kode_rekening))
  return props.uraian.filter((u) => cocokKat(u.kode_rekening)).filter((u) => cocokKata(q, u.uraian, u.kode_kegiatan, u.kode_rekening, props.namaKegiatan(u.kode_kegiatan), props.namaRekening(u.kode_rekening)))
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
  daftarUraian.value.forEach((u) => { const k = kodeKeg3(u.kode_kegiatan); if (!peta.has(k)) peta.set(k, { kode: k, nama: namaKeg3(u.kode_kegiatan) || 'Kegiatan', isi: [] }); peta.get(k).isi.push(u) })
  const d = [...peta.values()]
  // Dua kegiatan bernama sama dibedakan dengan nama standarnya
  return d.map((g) => ({ ...g, nama: bedakan(g.nama, g.kode, d.filter((x) => x.nama === g.nama).length) }))
})
const bedakan = (nama, kode, n) => (n > 1 ? `${nama} (${NAMA_SNP[String(kode).split('.')[0].padStart(2, '0')] || kode})` : nama)
const WARNA_KEG = ['bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-200', 'bg-violet-100 text-violet-800 dark:bg-violet-950/60 dark:text-violet-200', 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-200', 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200', 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-200']
const uraianTerpilih = computed(() => props.uraian.find((u) => kunciUraian(u) === kunciUraian(f) && u.harga === f.harga_rkas) || props.uraian.find((u) => kunciUraian(u) === kunciUraian(f)))

// Tautan lama ke uraian yang sudah dihapus/diganti di RKAS berlaku
const takAda = computed(() => !!f.kode_rekening && !f.luar_rkas && props.uraian.length > 0 && !uraianTerpilih.value)
// Tiga tab bergiliran: hanya satu yang terbuka. Yang terbuka lebih dulu adalah yang perlu diisi atau dibetulkan
const BAGIAN = [[1, 'Standar Harga', 'Tags'], [2, 'Rincian Item', 'Package'], [3, 'Kaitkan ARKAS', 'Link']]
const WARNA_BAGIAN = { 1: ['bg-sky-600', 'text-sky-600 dark:text-sky-400'], 2: ['bg-violet-600', 'text-violet-600 dark:text-violet-400'], 3: ['bg-emerald-600', 'text-emerald-600 dark:text-emerald-400'] }
const buka = ref(!props.item ? 1 : props.uraian.length && !f.luar_rkas && (!f.kode_rekening || takAda.value) ? 3 : 2)
// Isi singkat tiap tab supaya pilihan pada tab yang tertutup tetap terlihat
const ringkas = computed(() => ({
  1: f.id_harga ? terpilihHarga.value?.nama_item || 'Sudah dipilih' : 'Boleh dilewati',
  2: f.nama && Number(f.harga) ? `${f.volume || 0} ${f.satuan || ''} × ${rupiah(f.harga)}` : 'Belum diisi',
  3: f.luar_rkas ? 'Diluar ARKAS' : uraianTerpilih.value?.uraian || 'Belum dikaitkan',
}))
const beres = computed(() => ({ 1: !!f.id_harga, 2: !!f.nama.trim() && Number(f.volume) > 0 && !!f.satuan.trim() && Number(f.harga) > 0, 3: !!f.kode_rekening && !takAda.value && (!f.luar_rkas || !!f.kode_kegiatan) }))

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
  if (takAda.value) w.push({ nada: 'peringatan', teks: `"${f.uraian_rkas}" tidak ada di RKAS ${rkasStore.versiBerlaku?.nama || 'berlaku'}. Pilih penggantinya di Kaitkan ARKAS.` })
  if (info.value?.lewat) w.push({ nada: 'bahaya', teks: `Melebihi sisa pagu uraian (${rupiah(info.value.sisa)}). Perlu pergeseran di ARKAS.` })
  else if (info.value?.lewatBulan) w.push({ nada: 'peringatan', teks: `Melebihi sisa rencana ${NAMA_BULAN[props.bulan]} (${rupiah(info.value.sisaBulan)}).` })
  if (f.harga_ssh && f.harga > f.harga_ssh) w.push({ nada: 'peringatan', teks: `Harga di atas SSH (${rupiah(f.harga_ssh)}). Siapkan alasan/pembanding harga.` })
  if (volumeIsi.value) w.push({ nada: 'info', teks: volumeIsi.value })
  return w
})
const sah = computed(() => f.nama.trim() && Number(f.volume) > 0 && f.satuan.trim() && Number(f.harga) > 0 && f.kode_rekening && (!f.luar_rkas || f.kode_kegiatan))
const kurang = computed(() => [!f.nama.trim() && 'nama', !(Number(f.volume) > 0) && 'volume', !f.satuan.trim() && 'satuan', !(Number(f.harga) > 0) && 'harga', !f.luar_rkas && !f.kode_rekening && 'kaitan ARKAS', f.luar_rkas && !f.kode_kegiatan && 'kegiatan', f.luar_rkas && !f.kode_rekening && 'jenis belanja'].filter(Boolean))
function simpan() {
  if (!sah.value) return
  const nama = rapikanNamaItem(f.nama, f.jenis)
  const luar = f.luar_rkas ? { uraian_rkas: f.uraian_rkas?.trim() || nama, harga_rkas: Math.round(Number(f.harga)), kategori: f.kode_rekening ? kategoriRekening(f.kode_rekening) : f.kategori || 'operasional' } : {}
  emit('simpan', { ...f, ...luar, nama, volume: Number(f.volume), harga: Math.round(Number(f.harga)) })
}
const NADA = { bahaya: 'bg-rose-50 text-rose-800 dark:bg-rose-950/40 dark:text-rose-200', peringatan: 'bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-200', info: 'bg-blue-50 text-blue-900 dark:bg-blue-950/40 dark:text-blue-200' }
</script>

<template>
  <Laci :judul="props.item ? 'Ubah item' : 'Tambah item'" :subjudul="f.nama || 'Pilih dari Standar Harga atau isi sendiri'" ikon="Package" lebar="max-w-3xl" @tutup="emit('tutup')">
    <nav class="sticky top-0 z-10 grid grid-cols-3 gap-1.5 bg-white p-3 sm:gap-2 sm:px-4 dark:bg-[#161D2B]" role="tablist" aria-label="Bagian item">
      <button v-for="[n, l, ik] in BAGIAN" :key="n" type="button" role="tab" :aria-selected="buka === n" @click="buka = n"
              :class="['flex min-w-0 flex-col items-center gap-1 rounded-xl px-1.5 py-2 text-center transition sm:flex-row sm:gap-2.5 sm:px-3 sm:text-left', buka === n ? [WARNA_BAGIAN[n][0], 'text-white shadow-md'] : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700']">
        <Ikon :nama="buka !== n && beres[n] ? 'CircleCheck' : ik" :ukuran="18" :class="['shrink-0', buka !== n && WARNA_BAGIAN[n][1]]" />
        <span class="min-w-0 sm:flex-1"><b class="block text-xs sm:text-sm">{{ l }}</b><span :class="['hidden truncate text-[11px] sm:block', buka === n ? 'text-white/90' : 'text-slate-500 dark:text-slate-400']">{{ ringkas[n] }}</span></span>
      </button>
    </nav>

    <div class="px-3 pb-3 sm:min-h-0 sm:flex-1 sm:px-4 sm:pb-4">
      <!-- 1. Standar Harga -->
      <section v-show="buka === 1" class="flex flex-col gap-2.5 sm:h-full" role="tabpanel" aria-label="Standar Harga">
          <div class="relative">
            <Ikon nama="Search" :ukuran="17" class="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input v-model="cariHarga" class="masukan pl-9" placeholder="Cari nama barang…" aria-label="Cari Standar Harga" />
          </div>
          <div class="gulir-halus space-y-1.5 sm:min-h-0 sm:flex-1 sm:overflow-y-auto sm:overscroll-contain sm:pr-1">
            <button v-for="h in hasilHarga" :key="h.id" type="button" @click="pilihHarga(h)"
                    :class="['flex w-full items-center gap-2.5 rounded-xl border p-2.5 text-left text-sm transition', f.id_harga === h.id ? 'border-sky-500 bg-sky-50 ring-1 ring-sky-400 dark:bg-sky-950/40' : 'border-slate-200 hover:border-sky-300 dark:border-slate-700']">
              <span class="grid h-8 w-8 shrink-0 place-items-center rounded-lg ikon-chip"><Ikon :nama="h.jenis === 'jasa' ? 'Wrench' : h.jenis === 'konsumsi' ? 'UtensilsCrossed' : 'Package'" :ukuran="15" /></span>
              <span class="min-w-0 flex-1"><b class="block leading-snug">{{ h.nama_item }}</b><span class="text-xs text-slate-500">{{ h.satuan }}{{ ketRkas(h) }}</span></span>
              <span class="shrink-0 text-right"><b class="angka block">{{ rupiah(h.harga) }}</b><span v-if="h.harga_ssh" :class="['text-[11px]', h.harga > h.harga_ssh ? 'text-rose-600' : 'text-slate-500']">SSH {{ rupiah(h.harga_ssh) }}</span></span>
            </button>
            <p v-if="cocokHarga.length > BATAS_HARGA" class="p-2 text-center text-xs text-slate-500">{{ cocokHarga.length - BATAS_HARGA }} item lagi — ketik namanya untuk mencari.</p>
            <p v-if="!hasilHarga.length" class="rounded-xl bg-slate-50 p-3 text-center text-xs text-slate-500 dark:bg-slate-800/50">Tidak ditemukan. Isi sendiri di Rincian Item, atau tambahkan dulu ke Standar Harga.</p>
          </div>
      </section>

      <!-- 2. Rincian item -->
      <section v-show="buka === 2" class="gulir-halus space-y-3.5 sm:h-full sm:overflow-y-auto sm:pr-1" role="tabpanel" aria-label="Rincian Item">
          <div><label class="label" for="it-nama">Nama barang/jasa <span class="text-merah">*</span></label><input id="it-nama" v-model="f.nama" class="masukan" @blur="f.nama = rapikanNamaItem(f.nama, f.jenis)" />
            <p v-if="f.jenis === 'jasa'" class="mt-1 text-xs text-slate-500">Item jasa otomatis diawali kata “Jasa”.</p></div>
          <div class="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div><label class="label" for="it-vol">Volume <span class="text-merah">*</span></label><InputAngka id="it-vol" v-model="f.volume" class="masukan angka" /></div>
            <div><label class="label" for="it-sat">Satuan <span class="text-merah">*</span></label><input id="it-sat" v-model="f.satuan" class="masukan" /></div>
            <div class="col-span-2"><label class="label" for="it-hrg">Harga satuan (Rp) <span class="text-merah">*</span></label><InputAngka id="it-hrg" v-model="f.harga" class="masukan angka" /></div>
          </div>
          <p class="flex items-center justify-between rounded-xl bg-violet-50 px-3 py-2.5 text-sm dark:bg-violet-950/40"><span class="text-slate-600 dark:text-slate-300">Jumlah</span><b class="angka text-base text-violet-800 dark:text-violet-200">{{ rupiah(jumlah) }}</b></p>
          <div><label class="label" for="it-spek">Spesifikasi / ruang lingkup</label><input id="it-spek" v-model="f.spesifikasi" class="masukan" placeholder="Merek, ukuran, lingkup pekerjaan…" /></div>
          <div>
            <p class="label">Jenis</p>
            <div class="grid grid-cols-3 gap-2">
              <label v-for="[v, l, ik] in JENIS" :key="v" :class="['flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-1 py-2 text-sm font-semibold', f.jenis === v ? 'border-violet-500 bg-violet-50 text-violet-700 dark:bg-violet-950/40 dark:text-violet-200' : 'border-slate-300 dark:border-slate-600']">
                <input v-model="f.jenis" type="radio" :value="v" class="sr-only" /><Ikon :nama="ik" :ukuran="15" /> {{ l }}
              </label>
            </div>
          </div>
          <div>
            <p class="label">Kelompok belanja</p>
            <div class="grid gap-1.5 sm:grid-cols-3 sm:gap-2">
              <button v-for="r in ringkasKategori" :key="r.k" type="button" :aria-pressed="f.kategori === r.k" @click="pilihKategori(r.k)"
                      :class="['flex w-full items-center gap-2 rounded-xl border px-3 py-2 text-left text-sm transition', WARNA_KAT[r.k].kartu, f.kategori === r.k ? WARNA_KAT[r.k].pilih : 'hover:shadow-sm']">
                <Ikon :nama="KATEGORI[r.k]?.ikon || 'Layers'" :ukuran="16" :class="['shrink-0', WARNA_KAT[r.k].teks]" />
                <b :class="['min-w-0 flex-1', WARNA_KAT[r.k].teks]">{{ r.nama }}</b>
                <span v-if="r.pagu" class="shrink-0 text-right text-[11px] text-slate-500">Sisa pagu<b :class="['angka block', r.sisa < 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-700 dark:text-emerald-400']">{{ rupiah(r.sisa) }}</b></span>
                <span v-else class="shrink-0 text-[11px] text-amber-600">Belum ada pagu</span>
                <Ikon v-if="f.kategori === r.k" nama="CircleCheck" :ukuran="17" :class="['shrink-0', WARNA_KAT[r.k].teks]" />
              </button>
            </div>
          </div>
      </section>

      <!-- 3. Kaitkan ARKAS -->
      <section v-show="buka === 3" class="flex flex-col gap-2.5 sm:h-full" role="tabpanel" aria-label="Kaitkan ARKAS">
          <div v-if="info && !f.luar_rkas" class="rounded-xl border border-emerald-300 bg-emerald-50 p-2.5 text-sm dark:border-emerald-800 dark:bg-emerald-950/40">
            <p class="flex items-start gap-2"><Ikon nama="CircleCheck" :ukuran="17" class="mt-0.5 shrink-0 text-emerald-600 dark:text-emerald-400" /><span class="min-w-0"><b>{{ info.u.uraian }}</b> <span class="text-slate-600 dark:text-slate-300">({{ props.namaRekening(info.u.kode_rekening) }})</span><span class="block text-xs text-slate-600 dark:text-slate-300">{{ namaKeg3(info.u.kode_kegiatan) }}</span></span></p>
            <p class="mt-1.5 flex flex-wrap gap-x-4 gap-y-0.5 pl-[25px] text-xs text-slate-600 dark:text-slate-300">
              <span>Sisa pagu <b :class="['angka', info.lewat ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-700 dark:text-emerald-300']">{{ rupiah(info.sisa) }}</b></span>
              <span v-if="info.rencanaBulan != null">Sisa rencana {{ NAMA_BULAN[props.bulan] }} <b :class="['angka', info.lewatBulan ? 'text-amber-700 dark:text-amber-300' : '']">{{ rupiah(info.sisaBulan) }}</b></span>
            </p>
          </div>

          <div v-if="!f.luar_rkas" class="flex gap-2">
            <div class="relative min-w-0 flex-1">
              <Ikon nama="Search" :ukuran="17" class="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input v-model="cariUraian" class="masukan pl-9" placeholder="Cari nama barang atau kegiatan…" aria-label="Cari uraian RKAS" />
            </div>
            <button type="button" class="tombol-garis shrink-0 px-3" @click="lihatSemuaUraian = !lihatSemuaUraian"><Ikon :nama="lihatSemuaUraian ? 'Sparkles' : 'ListTree'" :ukuran="16" class="text-emerald-600" /> {{ lihatSemuaUraian ? 'Usulan' : 'Semua' }}</button>
          </div>

          <label class="flex cursor-pointer items-center gap-2 text-xs text-slate-600 dark:text-slate-300" title="Uraiannya ditambahkan di ARKAS saat pergeseran/perubahan">
            <input type="checkbox" :checked="f.luar_rkas" class="h-4 w-4 shrink-0 accent-[#E3A414]" @change="alihLuar" />
            <span><b>Diluar ARKAS</b> — ditambahkan saat pergeseran/perubahan</span>
          </label>

          <div v-if="f.luar_rkas" class="gulir-halus space-y-3 sm:min-h-0 sm:flex-1 sm:overflow-y-auto">
            <div><label class="label" for="it-keg">Kegiatan <span class="text-merah">*</span></label>
              <select id="it-keg" v-model="f.kode_kegiatan" class="masukan"><option value="">— pilih kegiatan —</option><option v-for="[k, n] in kegiatanLuar" :key="k" :value="k">{{ n }}</option></select></div>
            <div><label class="label" for="it-rek">Jenis belanja <span class="text-merah">*</span></label>
              <select id="it-rek" v-model="f.kode_rekening" class="masukan"><option value="">— pilih jenis belanja —</option><option v-for="[k, n] in rekeningLuar" :key="k" :value="k">{{ n }}</option></select></div>
            <div><label class="label" for="it-urk">Uraian yang akan ditambahkan di ARKAS</label><input id="it-urk" v-model="f.uraian_rkas" class="masukan" :placeholder="f.nama || 'Sama dengan nama item'" /></div>
          </div>

          <template v-else>
            <p v-if="saringKat && f.kategori" class="text-xs text-slate-500">Hanya <button type="button" class="lencana bg-blue-50 text-blue-700 hover:bg-blue-100 dark:bg-blue-950/40 dark:text-blue-300" title="Hapus saringan" @click="saringKat = false">{{ ringkasKategori.find((r) => r.k === f.kategori)?.nama }} <Ikon nama="X" :ukuran="11" /></button></p>
            <p v-if="kegiatanKembar > 1 && !cariUraian && !lihatSemuaUraian && !info" class="text-xs font-semibold text-amber-700 dark:text-amber-300"><Ikon nama="TriangleAlert" :ukuran="13" class="inline" /> “{{ usulan[0].uraian }}” ada di {{ kegiatanKembar }} kegiatan — pilih kegiatan yang benar (menentukan kwitansi & sampul).</p>
            <div class="gulir-halus space-y-2 sm:min-h-0 sm:flex-1 sm:overflow-y-auto sm:overscroll-contain sm:pr-1">
              <div v-for="(g, gi) in kelompokUraian" :key="g.kode" class="space-y-1.5">
                <p :class="['z-[1] flex items-start gap-2 rounded-lg px-2.5 py-1.5 text-xs font-bold leading-snug sm:sticky sm:top-0 sm:shadow-sm', WARNA_KEG[gi % WARNA_KEG.length]]"><Ikon nama="FolderKanban" :ukuran="14" class="mt-px shrink-0" /><span class="min-w-0 flex-1">{{ g.nama }}</span></p>
                <button v-for="u in g.isi" :key="u.id" type="button" @click="pilihUraian(u)"
                        :class="['w-full rounded-xl border p-2.5 text-left text-sm transition', uraianTerpilih?.id === u.id ? 'border-emerald-500 bg-emerald-50 ring-1 ring-emerald-400 dark:bg-emerald-950/40' : 'border-slate-200 hover:border-emerald-300 dark:border-slate-700']">
                  <span class="flex items-start justify-between gap-2"><span class="min-w-0 flex-1 leading-snug"><b>{{ u.uraian }}</b> <span class="text-slate-500 dark:text-slate-400">({{ props.namaRekening(u.kode_rekening) || 'Belanja' }})</span></span><b class="angka shrink-0">{{ rupiah(u.harga) }}</b></span>
                  <span class="mt-1 block text-xs text-slate-500 dark:text-slate-400">Pagu <span class="angka">{{ rupiah(paguUraian(u)) }}</span> · sisa <b :class="['angka', paguUraian(u) - props.pakai(kunciUraian(u)).komitmen <= 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-700 dark:text-emerald-400']">{{ rupiah(paguUraian(u) - props.pakai(kunciUraian(u)).komitmen) }}</b></span>
                </button>
              </div>
              <p v-if="!daftarUraian.length" class="rounded-xl bg-slate-50 p-3 text-center text-xs text-slate-500 dark:bg-slate-800/50">Tidak ada yang mirip. Tekan “Semua” atau cari namanya.</p>
            </div>
          </template>
      </section>
    </div>

    <template #kaki>
      <div v-if="peringatan.length" class="flex w-full flex-wrap gap-2">
        <p v-for="(w, i) in peringatan" :key="i" :class="['flex items-start gap-2 rounded-xl px-3 py-2 text-xs sm:text-sm', NADA[w.nada]]"><Ikon :nama="w.nada === 'info' ? 'Info' : 'TriangleAlert'" :ukuran="16" class="mt-0.5 shrink-0" /> {{ w.teks }}</p>
      </div>
      <button v-if="buka > 1" type="button" class="tombol-garis px-3" aria-label="Kembali ke tab sebelumnya" @click="buka--"><Ikon nama="ChevronLeft" :ukuran="17" /><span class="hidden sm:inline">Kembali</span></button>
      <button v-if="buka < 3" type="button" :class="['tombol text-white', WARNA_BAGIAN[buka + 1][0]]" @click="buka++"><span class="sm:hidden">Lanjut</span><span class="hidden sm:inline">{{ BAGIAN[buka][1] }}</span> <Ikon nama="ChevronRight" :ukuran="17" /></button>
      <span v-if="sah" class="ml-auto" /><span v-else class="order-first w-full text-xs text-slate-500 sm:order-none sm:ml-auto sm:w-auto sm:text-right">Belum lengkap: {{ kurang.join(', ') }}</span>
      <button type="button" class="tombol-garis max-sm:hidden" @click="emit('tutup')">Batal</button>
      <button type="button" class="tombol-utama max-sm:ml-auto" :disabled="!sah" @click="simpan"><Ikon nama="Save" :ukuran="17" /> {{ props.item ? 'Simpan item' : 'Tambahkan' }}</button>
    </template>
  </Laci>
</template>
