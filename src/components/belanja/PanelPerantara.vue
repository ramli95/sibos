<script setup>
// Dibayar melalui perantara: dana BOSP ditransfer ke pegawai/orang lain yang membayarkan ke rekanan atau penerima
// (mis. listrik lewat PLN Mobile, tukang tanpa rekening lewat Wakasek Sarpras, pendaftaran lomba lewat guru).
// Alur: CMS bank → perantara → rekanan/penerima. Kwitansi kecil: "Sudah terima dari" perantara (selaku …), perantara &
// penerima sama-sama bertanda tangan. Bisa dilengkapi Surat Kuasa dari Bendahara kepada perantara, diketahui Kepala Sekolah.
import { watch } from 'vue'
import Ikon from '@/components/Ikon.vue'
import PilihOrang from '@/components/PilihOrang.vue'
import { namaOrang } from '@/utils/dokumenSpj'

const props = defineProps({ f: { type: Object, required: true }, pegawai: { type: Array, default: () => [] }, honor: Boolean })
const f = props.f
if (!f.perantara) f.perantara = { ada: false, id_pegawai: null, nama: '', nip: '', jabatan: '', bank: '', no_rekening: '' }
// Pegawai dipilih → jabatan, NIP & rekening terisi otomatis; nama orang luar diketik bebas
function pilih(p) { Object.assign(f.perantara, { id_pegawai: p.id, nama: namaOrang(p), nip: p.nip || '', jabatan: p.jabatan || '', bank: p.bank || p.rekening_lain?.[0]?.bank || '', no_rekening: p.no_rekening || p.rekening_lain?.[0]?.no_rekening || '' }) }
function ketik(v) { f.perantara.nama = v; if (f.perantara.id_pegawai) Object.assign(f.perantara, { id_pegawai: null, nip: '', jabatan: '', bank: '', no_rekening: '' }) }
watch(() => f.perantara.ada, (v, lama) => { if (v && lama === false && !props.honor && f.dokumen) f.dokumen.lampiran_nota = true })
f.dokumen ||= {}
</script>

<template>
  <div class="rounded-xl border border-slate-200 p-3 dark:border-slate-700">
    <label class="flex cursor-pointer items-start gap-3"><input v-model="f.perantara.ada" type="checkbox" class="mt-0.5 h-5 w-5 accent-biru" />
      <span><b class="flex items-center gap-1.5 text-sm"><Ikon nama="HandCoins" :ukuran="15" class="text-amber-600" /> Dibayar melalui perantara</b>
        <span class="text-xs text-slate-500">Transfer BOSP ke perantara; perantara menandatangani Sampul, Kwitansi besar & kecil.</span></span></label>
    <div v-if="f.perantara.ada" class="mt-3 grid gap-2 sm:grid-cols-2">
      <div class="sm:col-span-2"><label class="label text-xs" for="pr-nama">Nama perantara (penerima dana)</label>
        <PilihOrang id="pr-nama" :model-value="f.perantara.nama" :pegawai="pegawai" @update:model-value="ketik" @pilih="pilih" />
        <p v-if="f.perantara.nama && !f.perantara.id_pegawai" class="mt-0.5 text-[11px] text-amber-600">Bukan dari data pegawai — lengkapi jabatan & rekening secara manual.</p></div>
      <div><label class="label text-xs" for="pr-jab">Jabatan</label><input id="pr-jab" v-model="f.perantara.jabatan" class="masukan py-2" placeholder="Guru Mata Pelajaran" /></div>
      <div><label class="label text-xs" for="pr-nip">NIP (bila ada)</label><input id="pr-nip" v-model="f.perantara.nip" class="masukan kode py-2" /></div>
      <div class="sm:col-span-2"><label class="label text-xs" for="pr-peran">Selaku (tercetak di kwitansi & surat kuasa)</label><input id="pr-peran" v-model="f.perantara.peran" class="masukan py-2" placeholder="mis. Penanggung jawab Lomba O2SN · kosong = perwakilan Bendahara BOSP" /></div>
      <div><label class="label text-xs" for="pr-bank">Bank</label><input id="pr-bank" v-model="f.perantara.bank" class="masukan py-2" placeholder="Bank Sulselbar" /></div>
      <div><label class="label text-xs" for="pr-rek">Nomor rekening tujuan</label><input id="pr-rek" v-model="f.perantara.no_rekening" inputmode="numeric" class="masukan kode py-2" /></div>
      <label class="flex cursor-pointer items-start gap-2 rounded-lg border border-violet-200 bg-violet-50/60 p-2.5 sm:col-span-2 dark:border-violet-900 dark:bg-violet-950/20">
        <input v-model="f.dokumen.surat_kuasa" type="checkbox" class="mt-0.5 h-4 w-4 accent-violet-600" />
        <span class="text-sm"><b class="flex items-center gap-1.5"><Ikon nama="FileKey" :ukuran="14" class="text-violet-600" /> Buat Surat Kuasa</b>
          <span class="text-xs text-slate-500">Bendahara BOSP memberi kuasa kepada perantara untuk menerima dana dan menyerahkannya ke {{ honor ? 'para penerima' : 'rekanan' }}, diketahui Kepala Sekolah.</span></span></label>
      <p class="rounded-lg bg-amber-50 p-2 text-xs text-amber-900 sm:col-span-2 dark:bg-amber-950/30 dark:text-amber-200"><Ikon nama="Info" :ukuran="13" class="inline" />
        <template v-if="honor"> Penerima honor tetap tercatat di daftar penerimaan; perantara menerima transfer dan menyerahkan kepada penerima.</template>
        <template v-else> Kwitansi kecil: "Sudah terima dari" perantara; perantara (yang menyerahkan) dan rekanan (yang menerima) sama-sama bertanda tangan. Rekanan tetap tercatat sebagai penyedia. Lampirkan struk/nota asli dari rekanan. Dokumen yang harus ditandatangani rekanan sebaiknya tidak dicentang bila rekanan tidak bisa menandatangani.</template></p>
    </div>
  </div>
</template>
