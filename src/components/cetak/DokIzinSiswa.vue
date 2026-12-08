<script setup>
// Surat Izin Siswa — pemberitahuan/izin siswa mengikuti kegiatan di luar sekolah (lomba, kegiatan dinas, dsb.).
import KopSurat from './KopSurat.vue'
import TtdKepsek from './TtdKepsek.vue'
import { computed } from 'vue'
import { hariTanggal } from '@/utils/suratDinas'
import { formatNip } from '@/utils/validasi'

const props = defineProps({ profil: { type: Object, required: true }, s: { type: Object, required: true }, kepsek: Object })
// Peserta: siswa, pegawai, atau campuran (x.jenis; data lama = siswa)
const jenis = (x) => x.jenis || 'siswa'
const p = computed(() => (props.s.siswa || []).filter((x) => x.nama))
const semuaSiswa = computed(() => p.value.every((x) => jenis(x) === 'siswa'))
const semuaPegawai = computed(() => p.value.length > 0 && p.value.every((x) => jenis(x) !== 'siswa'))
const sebutan = computed(() => semuaSiswa.value ? 'siswa' : semuaPegawai.value ? (p.value.some((x) => jenis(x) === 'lain') ? '' : 'pegawai') : 'pegawai/siswa')
const idNo = (x) => jenis(x) !== 'siswa' ? (x.nip ? (String(x.nip).replace(/\s/g, '').length === 18 ? formatNip(x.nip) : x.nip) : '-') : x.nisn || '-'
const ket = (x) => jenis(x) !== 'siswa' ? [x.jabatan, x.instansi].filter(Boolean).join(', ') || '-' : x.kelas ? (semuaSiswa.value ? x.kelas : `Siswa Kelas ${x.kelas}`) : '-'
</script>

<template>
  <div class="izin">
    <KopSurat :profil="props.profil" />
    <div class="judul-surat">{{ props.s.judul || 'SURAT IZIN' }}</div>
    <div class="tengah">Nomor : {{ props.s.nomor || '……………………………………' }}</div>
    <p style="margin-top: 0.6cm">Kepada Yth.<br />{{ props.s.kepada }}<br />di-<br /><span style="margin-left: 1cm">Tempat</span></p>
    <p class="rata" style="margin-top: 0.4cm">Dengan hormat, Kepala {{ (props.profil.nama_dokumen || 'UPT SPF SMP Negeri 19 Makassar').replace(/^UPT /, 'UPTD ') }} memberikan izin kepada {{ sebutan ? sebutan + ' ' : '' }}yang namanya tersebut di bawah ini:</p>
    <table class="tbl-surat">
      <thead><tr><th style="width: 1.1cm">NO</th><th>{{ semuaSiswa ? 'NAMA SISWA' : 'NAMA' }}</th><th class="nw">{{ semuaSiswa ? 'NISN' : semuaPegawai ? 'NIP' : 'NIP / NISN' }}</th><th style="width: 3.4cm">{{ semuaSiswa ? 'KELAS' : semuaPegawai ? 'JABATAN' : 'KETERANGAN' }}</th></tr></thead>
      <tbody><tr v-for="(x, i) in p" :key="i"><td class="tengah">{{ i + 1 }}</td><td>{{ x.nama }}</td><td class="tengah nw">{{ idNo(x) }}</td><td class="tengah">{{ ket(x) }}</td></tr></tbody>
    </table>
    <p class="rata" style="margin-top: 0.35cm">untuk <b>{{ props.s.untuk }}</b>, yang akan dilaksanakan pada:</p>
    <table class="isi">
      <tr><td class="k">Hari / Tanggal</td><td class="t">:</td><td>{{ hariTanggal(props.s.tanggal_mulai, props.s.tanggal_selesai) }}</td></tr>
      <tr><td class="k">Waktu</td><td class="t">:</td><td>{{ props.s.waktu || '-' }}</td></tr>
      <tr><td class="k">Tempat</td><td class="t">:</td><td>{{ props.s.tempat || '-' }}</td></tr>
      <tr v-if="props.s.pendamping"><td class="k">Guru Pendamping</td><td class="t">:</td><td>{{ props.s.pendamping }}</td></tr>
    </table>
    <p class="rata" style="margin-top: 0.4cm">{{ props.s.penutup }}</p>
    <TtdKepsek :profil="props.profil" :kepsek="props.kepsek" :tanggal="props.s.tanggal" :kota="props.s.kota || 'Makassar'" />
  </div>
</template>

<style scoped>
.izin { color: #000; font-size: 12pt; line-height: 1.4; }
.tengah { text-align: center; } .rata { text-align: justify; }
.judul-surat { margin-top: 0.5cm; text-align: center; font-size: 14pt; font-weight: bold; text-decoration: underline; }
.isi { border-collapse: collapse; margin-left: 1cm; } .isi td { vertical-align: top; padding: 1px 3px; } .isi .k { width: 3.6cm; } .t { width: 0.4cm; }
.tbl-surat { width: 100%; border-collapse: collapse; margin-top: 0.2cm; } .tbl-surat th, .tbl-surat td { border: 1px solid #000; padding: 4px 6px; } .tbl-surat th { font-weight: normal; } .nw { white-space: nowrap; }
</style>
