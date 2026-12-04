<script setup>
// Daftar hadir tukang/pekerja per pekan (F4 mendatar): satu lembar per pekan, kolom tanda tangan per hari.
import { computed } from 'vue'
import { tanggalPanjang, NAMA_HARI, dariIso, keIso } from '@/utils/format'
import KopSurat from '@/components/cetak/KopSurat.vue'
import TtdKolom from './TtdKolom.vue'
const props = defineProps({ b: Object, k: Object, profil: Object, pekan: { type: Number, default: 1 }, dari: { type: Number, default: 1 }, pekerja: { type: Array, default: () => [] }, baris: { type: Number, default: 10 } })
const mulai = computed(() => props.b.lampiran?.pekan_mulai || props.b.tgl_kegiatan || props.b.tgl_pesanan)
const hari = computed(() => {
  const d0 = dariIso(mulai.value)
  if (!d0) return []
  const libur = props.b.lampiran?.hari_kerja === 6 ? [0] : []
  return Array.from({ length: 7 }, (_, i) => { const d = new Date(d0); d.setDate(d.getDate() + (props.pekan - 1) * 7 + i); return d }).filter((d) => !libur.includes(d.getDay()))
})
const akhir = computed(() => hari.value.length ? keIso(hari.value[hari.value.length - 1]) : '')
const isi = computed(() => { const n = props.pekerja.length || props.baris || 10; return Array.from({ length: n }, (_, i) => props.pekerja[i] || null) })
</script>

<template>
  <KopSurat :profil="profil" />
  <div class="judul">Daftar Hadir Tukang / Pekerja</div>
  <table class="isian">
    <tr><td class="lb">Pekerjaan</td><td class="tt">:</td><td>{{ b.nama_pekerjaan }}</td></tr>
    <tr><td class="lb">Pekan ke-</td><td class="tt">:</td><td>{{ pekan }}<template v-if="dari > 1"> dari {{ dari }}</template> ({{ tanggalPanjang(keIso(hari[0] || new Date())) }} s.d. {{ tanggalPanjang(akhir) }})</td></tr>
    <tr><td class="lb">Lokasi</td><td class="tt">:</td><td>{{ b.tempat || k.sekolah.nama }}</td></tr>
  </table>
  <table class="tabel">
    <thead>
      <tr><th rowspan="2" style="width: 0.8cm">No</th><th rowspan="2">Nama</th><th rowspan="2" style="width: 3cm">Keahlian</th>
        <th v-for="(d, i) in hari" :key="i">{{ NAMA_HARI[d.getDay()] }}</th><th rowspan="2" style="width: 1.4cm">Jml Hari</th></tr>
      <tr><th v-for="(d, i) in hari" :key="i" style="font-weight: normal">{{ d.getDate() }}/{{ d.getMonth() + 1 }}</th></tr>
    </thead>
    <tbody>
      <tr v-for="(p, i) in isi" :key="i" style="height: 0.95cm">
        <td class="tengah">{{ i + 1 }}</td><td>{{ p?.nama || '' }}</td><td>{{ p?.jabatan || '' }}</td>
        <td v-for="(d, j) in hari" :key="j" />
        <td />
      </tr>
    </tbody>
  </table>
  <TtdKolom :gambar="k.pakaiGambar" :kolom="[{ atas: 'Mengetahui,', ...k.ks(akhir) }, { tanggal: `${k.sekolah.kota}, ${tanggalPanjang(akhir)}`, atas: 'Pengawas Pekerjaan,', jabatan: b.lampiran?.pengawas_jabatan || '', nama: b.lampiran?.pengawas || '', nip: b.lampiran?.pengawas_nip || '' }]" />
</template>
