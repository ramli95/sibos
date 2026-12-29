<script setup>
// Baca PDF SIPLah: pilih semua PDF satu pesanan (SP, BAST, SHP, proforma, invoice, kuitansi) →
// SIBOS mengenali mitra, nomor, tanggal, penyedia & rincian barang → isi formulir belanja.
import { ref, computed } from 'vue'
import { bacaBarisPdf } from '@/utils/bacaPdf'
import { uraikanSiplah } from '@/utils/siplahPdf'
import { riwayatKaitan, saranUraian, itemDokumen, RE_JASA } from '@/utils/saranRkas'
import { DOKUMEN_SIPLAH } from '@/config/belanja'
import { rupiah, tanggalPendek } from '@/utils/format'
import { hanyaAngka } from '@/utils/validasi'
import Ikon from '@/components/Ikon.vue'
import Laci from '@/components/Laci.vue'

const props = defineProps({
  rekanan: { type: Array, default: () => [] },
  uraian: { type: Array, default: () => [] },     // uraian RKAS (untuk saran kaitan item)
  namaKegiatan: { type: Function, default: (k) => k },
  transaksi: { type: Array, default: () => [] },  // transaksi tersimpan: kaitan yang pernah dipilih
  kecuali: { type: String, default: null },       // transaksi yang sedang diubah
  pekerjaan: { type: String, default: '' },
})
const emit = defineEmits(['tutup', 'terapkan'])

const berkas = ref([])   // [{ file, nama, halaman }]
const membaca = ref(false)
const galat = ref('')
const hasil = ref(null)
const unggah = ref(true)
const pakaiKait = ref({})

async function pilih(e) {
  const daftar = [...(e.target.files || [])].filter((f) => /pdf$/i.test(f.type) || /\.pdf$/i.test(f.name))
  e.target.value = ''
  if (!daftar.length) return
  membaca.value = true; galat.value = ''
  try {
    for (const file of daftar) {
      if (berkas.value.some((b) => b.nama === file.name && b.file.size === file.size)) continue
      berkas.value.push({ file, nama: file.name, halaman: await bacaBarisPdf(file) })
    }
    uraikan()
  } catch (err) { galat.value = `Gagal membaca PDF: ${err.message}` } finally { membaca.value = false }
}
function buang(i) { berkas.value.splice(i, 1); berkas.value.length ? uraikan() : (hasil.value = null) }

// Saran kaitan RKAS: nama & harga yang cocok dengan uraian RKAS; nama yang ada di beberapa kegiatan dipilih lewat daftar
const opsiSaran = computed(() => ({ riwayat: riwayatKaitan(props.transaksi, props.kecuali), pekerjaan: props.pekerjaan, namaKegiatan: props.namaKegiatan }))
const pilihKeg = ref({}) // urutan barang → urutan opsi kegiatan

function uraikan() {
  const h = uraikanSiplah(berkas.value.map((b) => ({ nama: b.nama, halaman: b.halaman })))
  h.item = h.item.map((it) => { const x = saranUraian(it.nama, it.harga, props.uraian, opsiSaran.value); return { ...it, rkas: x.u, opsi: x.opsi } })
  pilihKeg.value = {}
  pakaiKait.value = Object.fromEntries(h.item.map((it, i) => [i, !!it.rkas]))
  hasil.value = h
}

const cocokRekanan = computed(() => {
  const p = hasil.value?.penyedia
  if (!p) return null
  const npwp = hanyaAngka(p.npwp || '')
  const nama = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '')
  return props.rekanan.find((r) => npwp && hanyaAngka(r.npwp || '') === npwp) || props.rekanan.find((r) => nama(r.nama_usaha) && nama(r.nama_usaha) === nama(p.nama_usaha)) || null
})
const judulDok = (k) => DOKUMEN_SIPLAH.find((d) => d.kunci === k)?.judul || (k === 'riwayat' ? 'Riwayat pesanan' : 'Tidak dikenali')
const jumlahItem = computed(() => (hasil.value?.item || []).reduce((s, it) => s + it.volume * it.harga, 0))

function terapkan() {
  const h = hasil.value
  emit('terapkan', {
    hasil: h,
    rekanan: cocokRekanan.value,
    item: h.item.map((it, i) => itemDokumen(it, it.rkas ? (pakaiKait.value[i] ? it.rkas : null) : it.opsi?.[pilihKeg.value[i]] || null)),
    berkas: unggah.value ? berkas.value.map((b, i) => ({ file: b.file, jenis: h.berkas[i]?.semua?.length ? h.berkas[i].semua : [h.berkas[i]?.jenis].filter(Boolean) })).filter((b) => b.jenis.length) : [],
  })
}
</script>

<template>
  <Laci judul="Baca PDF SIPLah" subjudul="Pilih semua PDF dari satu pesanan — SIBOS mengisi formulir otomatis" ikon="FileSearch" lebar="max-w-3xl" @tutup="emit('tutup')">
    <div class="space-y-4 p-5">
      <label :class="['flex cursor-pointer flex-col items-center gap-2 rounded-2xl border-2 border-dashed p-5 text-center transition', membaca ? 'border-biru bg-blue-50 dark:bg-blue-950/30' : 'border-slate-300 hover:border-biru hover:bg-slate-50 dark:border-slate-600 dark:hover:bg-slate-800/40']">
        <span class="grid h-12 w-12 place-items-center rounded-2xl ikon-chip"><Ikon :nama="membaca ? 'RefreshCw' : 'FileUp'" :ukuran="22" :class="membaca && 'animate-spin'" /></span>
        <b class="text-sm">{{ membaca ? 'Membaca PDF…' : berkas.length ? 'Tambah PDF lain' : 'Pilih PDF pesanan SIPLah' }}</b>
        <span class="text-xs text-slate-500">Surat Pesanan, BAST, SHP, Proforma, Invoice, Kuitansi — boleh sekaligus atau bertahap (PDF berikutnya melengkapi data sebelumnya). Semua mitra SIPLah Kemendikdasmen (Blibli, Eureka, Gramedia, Intan Pariwara, Masmedia, Telkom, Temprina, Toko Ladang); PDF gabungan juga bisa.</span>
        <input type="file" accept="application/pdf" multiple class="sr-only" :disabled="membaca" @change="pilih" />
      </label>
      <p v-if="galat" class="rounded-xl bg-rose-50 p-3 text-sm text-rose-700 dark:bg-rose-950/30 dark:text-rose-300">{{ galat }}</p>

      <template v-if="hasil">
        <div class="flex flex-wrap gap-1.5">
          <span v-for="(b, i) in berkas" :key="b.nama" :class="['lencana gap-1', hasil.berkas[i]?.jenis ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300' : 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300']">
            <Ikon :nama="hasil.berkas[i]?.jenis ? 'FileCheck2' : 'FileX'" :ukuran="12" /> {{ (hasil.berkas[i]?.semua?.length ? hasil.berkas[i].semua : [hasil.berkas[i]?.jenis]).map(judulDok).join(' + ') }}
            <button class="ml-0.5 opacity-70 hover:opacity-100" :aria-label="`Buang ${b.nama}`" @click="buang(i)"><Ikon nama="X" :ukuran="11" /></button>
          </span>
        </div>

        <div class="grid gap-3 sm:grid-cols-2">
          <div class="rounded-xl border border-slate-200 p-3 text-sm dark:border-slate-700">
            <p class="mb-1.5 flex items-center gap-2 font-bold"><Ikon nama="ShoppingBag" :ukuran="16" class="text-biru" /> {{ hasil.mitra || 'Mitra tidak dikenali' }}</p>
            <dl class="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-xs">
              <dt class="text-slate-500">No. pesanan</dt><dd class="kode break-all">{{ hasil.nomor_order || '—' }}</dd>
              <dt class="text-slate-500">No. SP</dt><dd class="kode break-all">{{ hasil.nomor_sp || '—' }}</dd>
              <dt class="text-slate-500">No. BAST</dt><dd class="kode break-all">{{ hasil.nomor_bast || '—' }}</dd>
              <dt class="text-slate-500">No. invoice</dt><dd class="kode break-all">{{ hasil.nomor_invoice || '—' }}</dd>
              <dt class="text-slate-500">No. kuitansi</dt><dd class="kode break-all">{{ hasil.nomor_kwitansi || '—' }}</dd>
            </dl>
          </div>
          <div class="rounded-xl border border-slate-200 p-3 text-sm dark:border-slate-700">
            <p class="mb-1.5 flex items-center gap-2 font-bold"><Ikon nama="CalendarDays" :ukuran="16" class="text-[#22A08D]" /> Tanggal</p>
            <dl class="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-xs">
              <dt class="text-slate-500">Dipesan</dt><dd>{{ hasil.tgl_pesanan ? tanggalPendek(hasil.tgl_pesanan) : '—' }}</dd>
              <dt class="text-slate-500">Diterima (BAST)</dt><dd>{{ hasil.tgl_terima ? tanggalPendek(hasil.tgl_terima) : '—' }}</dd>
              <dt class="text-slate-500">Invoice</dt><dd>{{ hasil.tgl_invoice ? tanggalPendek(hasil.tgl_invoice) : '—' }}</dd>
              <dt class="text-slate-500">Lunas</dt><dd>{{ hasil.tgl_lunas ? tanggalPendek(hasil.tgl_lunas) : '—' }}</dd>
            </dl>
          </div>
        </div>

        <div class="rounded-xl border border-slate-200 p-3 text-sm dark:border-slate-700">
          <p class="flex items-center gap-2 font-bold"><Ikon nama="Store" :ukuran="16" class="text-[#E3A414]" /> {{ hasil.penyedia.nama_usaha || 'Penyedia tidak terbaca' }}</p>
          <p class="text-xs text-slate-500">NPWP <span class="kode">{{ hasil.penyedia.npwp || '—' }}</span> · {{ hasil.penyedia.pemilik || '—' }}{{ hasil.penyedia.jabatan ? ` (${hasil.penyedia.jabatan})` : '' }} · {{ hasil.penyedia.telepon || '—' }}</p>
          <p class="truncate text-xs text-slate-500">{{ hasil.penyedia.alamat }}</p>
          <p v-if="cocokRekanan" class="mt-1.5 flex items-center gap-1 text-xs font-semibold text-emerald-600"><Ikon nama="CircleCheck" :ukuran="13" /> Cocok dengan rekanan “{{ cocokRekanan.nama_usaha }}”</p>
          <p v-else class="mt-1.5 flex items-center gap-1 text-xs font-semibold text-sky-600"><Ikon nama="CirclePlus" :ukuran="13" /> Belum ada di Rekanan — akan ditambahkan otomatis.</p>
        </div>

        <div>
          <p class="label">Rincian barang/jasa ({{ hasil.item.length }}) — harga sudah termasuk PPN</p>
          <div class="max-h-72 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-700">
            <div v-for="(it, i) in hasil.item" :key="i" class="p-2.5 text-sm">
              <div class="flex items-start gap-2">
                <span class="min-w-0 flex-1"><b class="block">{{ it.nama }}</b>
                  <span class="text-xs text-slate-500"><span v-if="it.jasa || RE_JASA.test(it.nama)" class="mr-1 rounded bg-indigo-100 px-1 font-semibold text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300">jasa</span>{{ it.volume }} {{ it.satuan }} × {{ rupiah(it.harga) }}<template v-if="it.ppn"> (DPP {{ rupiah(it.harga_dpp) }} + PPN {{ rupiah(it.ppn) }})</template><template v-if="it.volume_pesan && it.volume_pesan !== it.volume"> · dipesan {{ it.volume_pesan }}</template></span></span>
                <b class="angka">{{ rupiah(it.volume * it.harga) }}</b>
              </div>
              <label v-if="it.rkas" class="mt-1 flex items-start gap-2 text-xs text-slate-600 dark:text-slate-300">
                <input v-model="pakaiKait[i]" type="checkbox" class="mt-0.5 h-3.5 w-3.5 accent-[#1A62E8]" />
                <span>Kaitkan ke RKAS: <b>{{ it.rkas.uraian }}</b> · {{ namaKegiatan(it.rkas.kode_kegiatan) }}</span>
              </label>
              <label v-else-if="it.opsi?.length" class="mt-1.5 block text-xs text-slate-600 dark:text-slate-300">
                <span class="mb-1 flex items-center gap-1 font-semibold text-amber-700 dark:text-amber-300"><Ikon nama="FolderKanban" :ukuran="13" /> {{ it.opsi[0].uraian }} ada di {{ it.opsi.length }} kegiatan</span>
                <select v-model="pilihKeg[i]" class="masukan py-1.5 text-xs" :aria-label="`Kegiatan untuk ${it.nama}`"><option :value="undefined">Pilih kegiatannya…</option><option v-for="(u, n) in it.opsi" :key="u.id" :value="n">{{ namaKegiatan(u.kode_kegiatan) }}</option></select>
              </label>
              <p v-else class="mt-1 text-xs text-amber-600">Kaitan RKAS dipilih manual di langkah Rincian belanja.</p>
            </div>
          </div>
          <div class="mt-2 flex flex-wrap justify-end gap-x-4 gap-y-1 text-xs">
            <span>Jumlah rincian <b class="angka">{{ rupiah(jumlahItem) }}</b></span>
            <span v-if="hasil.total">Total dokumen <b class="angka">{{ rupiah(hasil.total) }}</b></span>
            <span v-if="hasil.ppn" class="text-slate-500">PPN dipungut mitra {{ rupiah(hasil.ppn) }}</span>
            <span v-if="hasil.pph22" class="text-slate-500">PPh 22 {{ rupiah(hasil.pph22) }}</span>
          </div>
        </div>

        <ul v-if="hasil.peringatan.length" class="space-y-1 rounded-xl bg-amber-50 p-3 text-xs text-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
          <li v-for="p in hasil.peringatan" :key="p" class="flex gap-1.5"><Ikon nama="TriangleAlert" :ukuran="13" class="mt-0.5 shrink-0" /> {{ p }}</li>
        </ul>
        <label class="flex items-start gap-2 text-sm"><input v-model="unggah" type="checkbox" class="mt-0.5 h-4 w-4 accent-[#1A62E8]" />
          <span>Unggah PDF ke Drive sebagai dokumen mitra SIPLah<span class="block text-xs text-slate-500">Masuk ke folder SPJ transaksi ini, terpasang di daftar dokumen SIPLah.</span></span></label>
      </template>
    </div>
    <template #kaki>
      <button class="tombol-utama" :disabled="!hasil || membaca" @click="terapkan"><Ikon nama="Wand2" :ukuran="17" /> Isi formulir</button>
      <button class="tombol-garis" @click="emit('tutup')">Batal</button>
    </template>
  </Laci>
</template>
