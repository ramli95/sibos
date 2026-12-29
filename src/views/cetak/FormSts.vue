<script setup>
// Isian Surat Tanda Setoran (STS): setoran ke Kas Daerah (pengembalian, jasa giro, temuan). Dipakai Pusat Cetak → SIMAKDA.
import { useKas } from '@/stores/kas'
import { NAMA_BULAN } from '@/utils/format'
import InputAngka from '@/components/InputAngka.vue'
import Ikon from '@/components/Ikon.vue'

const props = defineProps({ sts: { type: Object, required: true }, per: { type: Object, required: true } })
const kas = useKas()
const f = props.sts // objek reaktif milik Pusat Cetak
function isiBunga() {
  const n = kas.baris.filter((r) => r.jenis === 'bunga' && r.tanggal >= props.per.dari && r.tanggal <= props.per.sampai).reduce((s, r) => s + r.bank + r.tunai, 0)
  f.baris = [{ kode: '', uraian: `Jasa giro rekening Dana BOSP ${props.per.label.replace(/^Bulan/, 'bulan')}`, nilai: n }]
}
</script>

<template>
  <div class="space-y-3 rounded-2xl bg-slate-50 p-3 dark:bg-slate-800/40" data-tur="cetak-sts">
    <div class="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
      <div><label class="label" for="sts-nomor">Nomor STS</label><input id="sts-nomor" v-model="f.nomor" class="masukan" /></div>
      <div><label class="label" for="sts-tgl">Tanggal setor</label><input id="sts-tgl" v-model="f.tanggal" type="date" class="masukan" /></div>
      <div><label class="label" for="sts-rek">No. rekening tujuan</label><input id="sts-rek" v-model="f.rekening" class="masukan kode" /></div>
      <div><label class="label" for="sts-bank">Disetor ke</label><input id="sts-bank" v-model="f.bank" class="masukan" /></div>
      <div class="sm:col-span-2"><label class="label" for="sts-ket">Keterangan</label><input id="sts-ket" v-model="f.keterangan" class="masukan" /></div>
    </div>
    <div v-for="(r, i) in f.baris" :key="i" class="flex flex-wrap gap-2">
      <input v-model="r.kode" class="masukan kode w-32" placeholder="Kode rek." :aria-label="`Kode rekening ${i + 1}`" />
      <input v-model="r.uraian" class="masukan min-w-[10rem] flex-1" placeholder="Uraian" :aria-label="`Uraian ${i + 1}`" />
      <InputAngka v-model="r.nilai" class="masukan angka w-36" :aria-label="`Jumlah ${i + 1}`" />
      <button type="button" class="grid h-10 w-10 place-items-center text-slate-400 hover:text-rose-600" :aria-label="`Hapus baris ${i + 1}`" @click="f.baris.splice(i, 1)"><Ikon nama="Trash2" :ukuran="16" /></button>
    </div>
    <div class="flex flex-wrap gap-2">
      <button type="button" class="tombol-garis px-3 py-1.5 text-sm" @click="f.baris.push({ kode: '', uraian: '', nilai: 0 })"><Ikon nama="Plus" :ukuran="15" class="text-biru" /> Baris</button>
      <button type="button" class="tombol-garis px-3 py-1.5 text-sm" @click="isiBunga"><Ikon nama="Percent" :ukuran="15" class="text-[#22A08D]" /> Isi jasa giro {{ per.bulanan ? NAMA_BULAN[per.bulanDari] : '' }}</button>
    </div>
  </div>
</template>
