<script setup>
// Penerima honor/transpor di Belanja Baru/Ubah Belanja — dipakai Daftar Penerimaan Honor, Tanda Terima Transpor,
// dan Biodata Narasumber. PPh 21 dihitung otomatis per penerima (aturan sama dengan menu Honor & Transpor) dan
// langsung ikut ke "Pajak yang dikenakan" transaksi ini, sehingga dokumen dan pajak selalu sinkron.
import { computed, ref } from 'vue'
import Ikon from '@/components/Ikon.vue'
import InputAngka from '@/components/InputAngka.vue'
import { JENIS_HONOR } from '@/config/belanja'
import { rapikanPenerima } from '@/utils/belanja'
import { ptkpDari } from '@/utils/pajak'
import { namaGelar } from '@/services/bahanBelanja'
import { rupiah } from '@/utils/format'

const props = defineProps({ f: { type: Object, required: true }, bahan: { type: Object, default: null }, total: { type: Number, default: 0 } })
const f = props.f
f.penerima ||= []
f.jenis_honor ||= 'honor'
const pegawai = computed(() => (props.bahan?.pegawai || []).filter((p) => p.aktif !== false))
const satuanAwal = () => (f.jenis_honor === 'narasumber' ? 'jam' : f.jenis_honor === 'transpor' ? 'hari' : 'OK')
const buka = ref(-1)
function tambahPegawai(id) {
  const p = pegawai.value.find((x) => x.id === id)
  if (!p || f.penerima.some((x) => x.sumber === 'pegawai' && x.id === p.id)) return
  f.penerima.push({ sumber: 'pegawai', id: p.id, nama: namaGelar(p), nip: p.nip || '', golongan: p.golongan || '', jabatan: p.jabatan || '', status_kepegawaian: p.status_kepegawaian || '', npwp: p.npwp || '', ptkp: ptkpDari(p), besaran: 0, volume: 1, satuan: satuanAwal(), tarif_pph21: '' })
  buka.value = f.penerima.length - 1
}
function tambahLuar() {
  f.penerima.push({ sumber: 'luar', id: null, nama: '', nip: '', golongan: '', jabatan: '', instansi: '', status_kepegawaian: '', npwp: '', besaran: 0, volume: 1, satuan: satuanAwal(), tarif_pph21: '' })
  buka.value = f.penerima.length - 1
}
const rapi = computed(() => f.penerima.map((p) => rapikanPenerima(p, f.jenis_honor)))
const jumlah = (k) => rapi.value.reduce((s, p) => s + (p[k] || 0), 0)
const r = (n) => rupiah(n, { tanpaRp: true })
</script>

<template>
  <section class="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50/40 p-3 dark:border-emerald-900 dark:bg-emerald-950/20">
    <div class="flex items-center gap-2 text-sm font-bold text-emerald-800 dark:text-emerald-200"><Ikon nama="UsersRound" :ukuran="17" /> Penerima honor / transpor <span class="font-normal text-slate-500">({{ f.penerima.length }} orang)</span></div>
    <div>
      <p class="label text-xs">Jenis pembayaran (menentukan aturan PPh 21)</p>
      <div class="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
        <label v-for="(j, k) in JENIS_HONOR" :key="k" :class="['flex cursor-pointer items-center gap-1.5 rounded-lg border px-2 py-1.5 text-xs font-semibold', f.jenis_honor === k ? 'border-emerald-600 bg-emerald-600 text-white' : 'border-slate-300 bg-white dark:border-slate-600 dark:bg-slate-900']">
          <input v-model="f.jenis_honor" type="radio" :value="k" class="sr-only" /><Ikon :nama="j.ikon" :ukuran="14" /> {{ j.label }}</label>
      </div>
    </div>
    <div class="flex flex-wrap gap-2">
      <select class="masukan min-w-[12rem] flex-1 py-2" aria-label="Tambah penerima dari data pegawai" @change="tambahPegawai($event.target.value); $event.target.value = ''"><option value="">+ Pegawai…</option><option v-for="p in pegawai" :key="p.id" :value="p.id">{{ namaGelar(p) }}{{ p.jabatan ? ' — ' + p.jabatan : '' }}</option></select>
      <button type="button" class="tombol-garis bg-white py-1.5 text-xs dark:bg-slate-900" @click="tambahLuar"><Ikon nama="UserPlus" :ukuran="14" /> Orang luar / narasumber</button>
    </div>

    <div v-for="(p, i) in f.penerima" :key="i" :class="['overflow-hidden rounded-lg bg-white ring-1 dark:bg-slate-900', buka === i ? 'ring-emerald-400' : 'ring-slate-200 dark:ring-slate-700']">
      <div class="flex items-center gap-2 p-2">
        <button type="button" class="flex min-w-0 flex-1 items-center gap-2 text-left" :aria-expanded="buka === i" @click="buka = buka === i ? -1 : i">
          <span :class="['grid h-7 w-7 shrink-0 place-items-center rounded-lg text-xs font-bold', p.sumber === 'luar' ? 'bg-amber-100 text-amber-700' : 'bg-emerald-100 text-emerald-700']">{{ i + 1 }}</span>
          <span class="min-w-0 flex-1"><b class="block truncate text-sm">{{ p.nama || 'Nama belum diisi' }}</b>
            <span class="block truncate text-xs text-slate-500">{{ r(rapi[i].besaran) }} × {{ rapi[i].volume }} {{ p.satuan }} = {{ r(rapi[i].bruto) }} · PPh 21 {{ r(rapi[i].pph21) }} ({{ String(rapi[i].tarif_efektif).replace('.', ',') }}%)</span></span>
          <Ikon :nama="buka === i ? 'ChevronUp' : 'ChevronDown'" :ukuran="16" class="shrink-0 text-slate-400" />
        </button>
        <button type="button" class="grid h-8 w-8 place-items-center rounded-lg text-rose-600 hover:bg-rose-50" :aria-label="`Hapus penerima ${i + 1}`" @click="f.penerima.splice(i, 1); buka = -1"><Ikon nama="Trash2" :ukuran="15" /></button>
      </div>
      <div v-if="buka === i" class="space-y-2 border-t border-slate-100 p-2 dark:border-slate-800">
        <input v-model="p.nama" class="masukan py-1.5 text-sm font-semibold" placeholder="Nama & gelar" :aria-label="`Nama penerima ${i + 1}`" />
        <div class="grid gap-1.5 sm:grid-cols-3">
          <input v-model="p.nip" class="masukan kode py-1.5 text-sm" placeholder="NIP (bila ada)" :aria-label="`NIP ${i + 1}`" />
          <input v-model="p.golongan" class="masukan py-1.5 text-sm" placeholder="Gol." :aria-label="`Golongan ${i + 1}`" />
          <select v-model="p.status_kepegawaian" class="masukan py-1.5 text-sm" :aria-label="`Status ${i + 1}`"><option value="">Status: non-ASN</option><option>PNS</option><option>PPPK</option></select>
          <input v-model="p.jabatan" class="masukan py-1.5 text-sm" placeholder="Jabatan" :aria-label="`Jabatan ${i + 1}`" />
          <input v-model="p.instansi" class="masukan py-1.5 text-sm" placeholder="Instansi" :aria-label="`Instansi ${i + 1}`" />
          <input v-model="p.npwp" class="masukan kode py-1.5 text-sm" placeholder="NPWP/NIK" :aria-label="`NPWP ${i + 1}`" />
        </div>
        <div class="grid grid-cols-3 gap-1.5">
          <div><label class="label text-[11px]" :for="`ph-b${i}`">Besaran (Rp)</label><InputAngka :id="`ph-b${i}`" v-model="p.besaran" class="masukan angka py-1.5 text-sm" /></div>
          <div><label class="label text-[11px]" :for="`ph-v${i}`">Volume</label><input :id="`ph-v${i}`" v-model.number="p.volume" type="number" min="0" step="any" class="masukan angka py-1.5 text-sm" /></div>
          <div><label class="label text-[11px]" :for="`ph-s${i}`">Satuan</label><input :id="`ph-s${i}`" v-model="p.satuan" class="masukan py-1.5 text-sm" /></div>
        </div>
        <label class="flex items-center gap-2 text-xs"><input v-model="p.pph21_manual" type="checkbox" class="h-4 w-4" /> Tarif PPh 21 diisi manual
          <input v-if="p.pph21_manual" v-model="p.tarif_pph21" type="number" min="0" step="any" class="masukan angka w-20 py-1 text-xs" aria-label="Tarif PPh 21 (%)" /><span v-if="p.pph21_manual">%</span></label>
        <p class="text-[11px] text-slate-500">{{ rapi[i].alasan_pph21 }}</p>
      </div>
    </div>

    <div v-if="f.penerima.length" class="grid grid-cols-3 gap-2 rounded-lg bg-white p-2 text-center text-xs dark:bg-slate-900">
      <div><p class="text-slate-500">Jumlah</p><b class="angka">{{ r(jumlah('bruto')) }}</b></div>
      <div><p class="text-slate-500">PPh 21</p><b class="angka text-rose-600">{{ r(jumlah('pph21')) }}</b></div>
      <div><p class="text-slate-500">Diterima</p><b class="angka text-emerald-700">{{ r(jumlah('diterima')) }}</b></div>
    </div>
    <p v-if="f.penerima.length && total && jumlah('bruto') !== total" class="rounded-lg bg-amber-50 p-2 text-xs text-amber-900 dark:bg-amber-950/30 dark:text-amber-200"><Ikon nama="TriangleAlert" :ukuran="13" class="inline" /> Jumlah penerima ({{ r(jumlah('bruto')) }}) berbeda dengan total belanja ({{ r(total) }}). Samakan agar dokumen & kwitansi cocok.</p>
    <p class="text-[11px] text-slate-600 dark:text-slate-300"><Ikon nama="RefreshCw" :ukuran="12" class="inline" /> PPh 21 penerima otomatis masuk ke <b>Pajak yang dikenakan</b> transaksi ini. Bila belanja jasa ini sudah dikenai PPh 21 bukan pegawai, hapus centang yang dobel.</p>
  </section>
</template>
