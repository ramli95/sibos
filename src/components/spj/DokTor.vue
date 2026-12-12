<script setup>
// Jadwal Kegiatan / Kerangka Acuan Kegiatan (TOR) — latar belakang berformat, tujuan berpoin bernomor,
// jadwal dengan penanggung jawab; anggaran diambil otomatis dari rincian transaksi
import { computed } from 'vue'
import { diskonItem, labelDiskon } from '@/utils/belanja'
import { htmlAman } from '@/utils/teksKaya'
import { hariTanggal } from '@/utils/suratDinas'
import { rupiah, tanggalPanjang } from '@/utils/format'
import KopSurat from '@/components/cetak/KopSurat.vue'
import TtdKolom from './TtdKolom.vue'
const props = defineProps({ b: Object, k: Object, profil: Object })
const s = computed(() => props.b.pendukung?.tor || {})
const honor = computed(() => props.b.jenis === 'honor')
const rincian = computed(() => honor.value
  ? (props.b.penerima || []).map((p) => ({ nama: `${props.b.jenis_honor === 'transpor' ? 'Transpor' : 'Honor'} ${p.nama}`, vol: `${p.volume || 1} ${p.satuan || 'OK'}`, harga: p.besaran || p.bruto, jumlah: p.bruto ?? (Number(p.besaran) || 0) * (Number(p.volume) || 1) }))
  : (props.b.item || []).map((i) => ({ nama: i.nama, vol: `${i.volume ?? i.volume_pesan ?? ''} ${i.satuan || ''}`, harga: i.harga, jumlah: i.jumlah_kotor ?? i.jumlah ?? (Number(i.volume) || 0) * (Number(i.harga) || 0) })))
const potongan = computed(() => (props.b.jenis === 'honor' ? 0 : diskonItem(props.b.item || [])))
const kotor = computed(() => rincian.value.reduce((t, x) => t + (Number(x.jumlah) || 0), 0))
const total = computed(() => kotor.value - potongan.value)
const tgl = computed(() => props.b.tgl_pesanan || s.value.tanggal_mulai)
// Tujuan: daftar poin (data lama berupa teks tetap didukung)
const tujuan = computed(() => (s.value.tujuan_poin || []).filter((x) => String(x).trim()))
const tujuanHtml = computed(() => tujuan.value.length ? `<ol>${tujuan.value.map((x) => `<li>${String(x).replace(/[<>&]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' })[c])}</li>`).join('')}</ol>` : s.value.tujuan)
const bagian = computed(() => [['Latar Belakang', s.value.latar], ['Tujuan', tujuanHtml.value], ['Sasaran / Peserta', s.value.sasaran]].filter((x) => x[1]))
</script>

<template>
  <KopSurat :profil="profil" />
  <div class="judul polos">Kerangka Acuan Kegiatan (TOR)</div>
  <div class="nomor tebal">{{ b.nama_pekerjaan }}</div>
  <template v-for="(x, i) in bagian" :key="x[0]">
    <p class="tebal" style="margin-top: 0.2cm">{{ 'ABCDEFG'[i] }}. {{ x[0] }}</p>
    <div class="teks-kaya" style="margin-left: 0.6cm; text-align: justify" v-html="htmlAman(x[1])" />
  </template>
  <p class="tebal" style="margin-top: 0.2cm">{{ 'ABCDEFG'[bagian.length] }}. Waktu dan Tempat</p>
  <table class="isian" style="margin-left: 0.6cm">
    <tr><td class="lb" style="width: 3cm">Hari/Tanggal</td><td class="tt">:</td><td>{{ hariTanggal(s.tanggal_mulai, s.tanggal_selesai) }}</td></tr>
    <tr><td class="lb">Tempat</td><td class="tt">:</td><td>{{ s.tempat || k.sekolah.nama }}</td></tr>
  </table>
  <template v-if="(s.jadwal || []).some((j) => j.kegiatan)">
    <p class="tebal" style="margin-top: 0.2cm">{{ 'ABCDEFG'[bagian.length + 1] }}. Jadwal Kegiatan</p>
    <table class="tabel">
      <thead><tr><th style="width: 0.9cm">No</th><th style="width: 3.4cm">Waktu</th><th>Kegiatan / Materi</th><th style="width: 4.5cm">Penanggung Jawab</th></tr></thead>
      <tbody><tr v-for="(j, i) in s.jadwal.filter((x) => x.kegiatan)" :key="i"><td class="tengah">{{ i + 1 }}</td><td>{{ j.waktu }}</td><td>{{ j.kegiatan }}</td><td>{{ j.pj }}</td></tr></tbody>
    </table>
  </template>
  <p class="tebal" style="margin-top: 0.2cm">{{ 'ABCDEFG'[bagian.length + ((s.jadwal || []).some((j) => j.kegiatan) ? 2 : 1)] }}. Rencana Anggaran Biaya (Dana BOSP)</p>
  <table class="tabel">
    <thead><tr><th style="width: 0.9cm">No</th><th>Uraian</th><th style="width: 2.6cm">Volume</th><th style="width: 3cm">Harga (Rp)</th><th style="width: 3.2cm">Jumlah (Rp)</th></tr></thead>
    <tbody>
      <tr v-for="(x, i) in rincian" :key="i"><td class="tengah">{{ i + 1 }}</td><td>{{ x.nama }}</td><td class="tengah">{{ x.vol }}</td><td class="kanan">{{ rupiah(x.harga, { tanpaRp: true }) }}</td><td class="kanan">{{ rupiah(x.jumlah, { tanpaRp: true }) }}</td></tr>
      <template v-if="potongan"><tr><td colspan="4" class="kanan">Jumlah</td><td class="kanan">{{ rupiah(kotor, { tanpaRp: true }) }}</td></tr>
        <tr><td colspan="4" class="kanan">{{ labelDiskon(b.diskon) }}</td><td class="kanan">({{ rupiah(potongan, { tanpaRp: true }) }})</td></tr></template>
      <tr class="tebal"><td colspan="4" class="tengah">JUMLAH</td><td class="kanan">{{ rupiah(total, { tanpaRp: true }) }}</td></tr>
    </tbody>
  </table>
  <p style="text-align: justify; text-indent: 1cm; margin-top: 0.2cm">{{ s.penutup }}</p>
  <TtdKolom :gambar="k.pakaiGambar" :kolom="[{ atas: 'Mengetahui,', ...k.ks(tgl) }, { tanggal: `${k.sekolah.kota}, ${tanggalPanjang(tgl)}`, atas: 'Penanggung Jawab Kegiatan,', jabatan: s.pj_jabatan || '', nama: s.pj || '', nip: s.pj_nip || '' }]" />
</template>
