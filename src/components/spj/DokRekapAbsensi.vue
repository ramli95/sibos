<script setup>
// Rekapitulasi Daftar Hadir / Absensi Bulanan GTT & PTT — hadir, sakit, izin, alpa per penerima honor
import { computed } from 'vue'
import { NAMA_BULAN, tanggalPanjang, keIso } from '@/utils/format'
import KopSurat from '@/components/cetak/KopSurat.vue'
import TtdKolom from './TtdKolom.vue'
const props = defineProps({ b: Object, k: Object, profil: Object })
const s = computed(() => props.b.pendukung?.rekap_absensi || {})
// Hari kerja sebulan (5 atau 6 hari per pekan)
const hariKerja = computed(() => {
  const th = Number(s.value.tahun), bl = Number(s.value.bulan)
  if (!th || Number.isNaN(bl)) return 0
  let n = 0
  for (let d = new Date(th, bl, 1); d.getMonth() === bl; d.setDate(d.getDate() + 1)) if (d.getDay() !== 0 && (s.value.hari_kerja === 6 || d.getDay() !== 6)) n++
  return n
})
const data = computed(() => (s.value.data?.length ? s.value.data : (props.b.penerima || []).map((p) => ({ nama: p.nama, jabatan: p.jabatan }))).filter((x) => x.nama))
const hadir = (x) => (x.h === '' || x.h == null ? Math.max(0, hariKerja.value - (Number(x.s) || 0) - (Number(x.i) || 0) - (Number(x.a) || 0)) : Number(x.h))
const tgl = computed(() => (s.value.tahun ? keIso(new Date(Number(s.value.tahun), Number(s.value.bulan) + 1, 0)) : props.b.tgl_kegiatan))
</script>

<template>
  <KopSurat :profil="profil" />
  <div class="judul polos">Rekapitulasi Daftar Hadir Bulanan</div>
  <div class="nomor">Bulan {{ NAMA_BULAN[s.bulan] }} {{ s.tahun }} · Hari kerja: {{ hariKerja }} hari ({{ s.hari_kerja || 6 }} hari sepekan)</div>
  <table class="tabel">
    <thead><tr><th rowspan="2" style="width: 0.9cm">No</th><th rowspan="2">Nama</th><th rowspan="2" style="width: 4cm">Jabatan</th><th colspan="4">Kehadiran (hari)</th><th rowspan="2" style="width: 1.8cm">% Hadir</th></tr>
      <tr><th style="width: 1.4cm">Hadir</th><th style="width: 1.3cm">Sakit</th><th style="width: 1.3cm">Izin</th><th style="width: 1.3cm">Alpa</th></tr></thead>
    <tbody>
      <tr v-for="(x, i) in data" :key="i"><td class="tengah">{{ i + 1 }}</td><td>{{ x.nama }}</td><td>{{ x.jabatan || '-' }}</td><td class="tengah">{{ hadir(x) }}</td><td class="tengah">{{ x.s || 0 }}</td><td class="tengah">{{ x.i || 0 }}</td><td class="tengah">{{ x.a || 0 }}</td>
        <td class="tengah">{{ hariKerja ? Math.round((hadir(x) / hariKerja) * 100) : 0 }}%</td></tr>
    </tbody>
  </table>
  <p class="kecil">Sumber: daftar hadir manual / fingerprint sekolah.</p>
  <TtdKolom :gambar="k.pakaiGambar" :kolom="[{ atas: 'Mengetahui,', ...k.ks(tgl) }, { tanggal: `${k.sekolah.kota}, ${tanggalPanjang(tgl)}`, atas: '', ...k.bendahara(tgl) }]" />
</template>
