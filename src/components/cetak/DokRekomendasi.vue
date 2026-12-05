<script setup>
// Surat Rekomendasi — Kepala Sekolah merekomendasikan pegawai/siswa mengikuti suatu kegiatan.
import KopSurat from './KopSurat.vue'
import TtdKepsek from './TtdKepsek.vue'
import { computed } from 'vue'
import { formatNip } from '@/utils/validasi'
import { hariTanggal, namaGelar, besarNama } from '@/utils/suratDinas'
import { tanggalPanjang } from '@/utils/format'

const props = defineProps({ profil: { type: Object, required: true }, s: { type: Object, required: true }, kepsek: Object })
const unit = computed(() => (props.profil.nama_dokumen || 'UPT SPF SMP Negeri 19 Makassar').replace(/^UPT /, 'UPTD '))
// Peserta bisa campuran guru/pegawai dan siswa (x.jenis); data lama memakai s.subjek untuk semua
const jenis = (x) => x.jenis || props.s.subjek || 'pegawai'
const p = computed(() => (props.s.peserta || []).filter((x) => x.nama))
const siswa = computed(() => p.value.length > 0 && p.value.every((x) => jenis(x) === 'siswa'))
const campur = computed(() => !siswa.value && p.value.some((x) => jenis(x) === 'siswa'))
const idNo = (x) => jenis(x) === 'siswa' ? (x.nisn ? `NISN ${x.nisn}` : '-') : x.nip ? formatNip(x.nip) : '-'
const ket = (x) => jenis(x) === 'siswa' ? (x.kelas ? `Siswa Kelas ${x.kelas}` : 'Siswa') : x.jabatan || '-'
const dasar = computed(() => props.s.dasar?.ada ? props.s.dasar : null)
const pangkat = (x) => [x.pangkat, x.golongan].filter(Boolean).join(' / ') || '-'
</script>

<template>
  <div class="rek">
    <KopSurat :profil="props.profil" />
    <div class="judul-surat">SURAT REKOMENDASI</div>
    <div class="tengah">Nomor : {{ props.s.nomor || '……………………………………' }}</div>
    <p v-if="dasar" class="rata" style="margin-top: 0.6cm">Berdasarkan surat {{ dasar.asal ? `dari ${dasar.asal}` : '' }}<template v-if="dasar.nomor"> Nomor {{ dasar.nomor }}</template><template v-if="dasar.tanggal"> tanggal {{ tanggalPanjang(dasar.tanggal) }}</template><template v-if="dasar.perihal"> perihal {{ dasar.perihal }}</template>, yang bertanda tangan di bawah ini:</p>
    <p v-else style="margin-top: 0.6cm">Yang bertanda tangan di bawah ini:</p>
    <table class="isi">
      <tr><td class="k">Nama</td><td class="t">:</td><td class="tebal">{{ besarNama(namaGelar(props.kepsek)) || '……………………' }}</td></tr>
      <tr><td class="k">NIP</td><td class="t">:</td><td>{{ props.kepsek?.nip ? formatNip(props.kepsek.nip) : '-' }}</td></tr>
      <tr v-if="props.kepsek?.pangkat"><td class="k">Pangkat/Gol</td><td class="t">:</td><td>{{ props.kepsek.pangkat }}</td></tr>
      <tr><td class="k">Jabatan</td><td class="t">:</td><td>Kepala {{ unit }}</td></tr>
    </table>
    <p style="margin-top: 0.3cm">Dengan ini memberikan rekomendasi kepada:</p>
    <table v-if="p.length === 1 && jenis(p[0]) !== 'siswa'" class="isi">
      <tr><td class="k">Nama</td><td class="t">:</td><td class="tebal">{{ besarNama(p[0].nama) }}</td></tr>
      <tr><td class="k">NIP</td><td class="t">:</td><td>{{ p[0].nip ? formatNip(p[0].nip) : '-' }}</td></tr>
      <tr><td class="k">Pangkat/Gol</td><td class="t">:</td><td>{{ pangkat(p[0]) }}</td></tr>
      <tr><td class="k">Jabatan</td><td class="t">:</td><td>{{ p[0].jabatan || '-' }}</td></tr>
    </table>
    <table v-else class="tbl-surat">
      <thead><tr><th style="width: 1cm">NO</th><th>NAMA</th><th class="nw">{{ siswa ? 'NISN' : campur ? 'NIP / NISN' : 'NIP' }}</th><th style="width: 3.6cm">{{ siswa ? 'KELAS' : campur ? 'KETERANGAN' : 'JABATAN' }}</th></tr></thead>
      <tbody><tr v-for="(x, i) in p" :key="i"><td class="tengah">{{ i + 1 }}</td><td>{{ x.nama }}</td>
        <td class="tengah nw">{{ siswa ? x.nisn || '-' : idNo(x) }}</td><td class="tengah">{{ siswa ? x.kelas || '-' : ket(x) }}</td></tr></tbody>
    </table>
    <p class="rata" style="margin-top: 0.35cm">untuk <b>{{ props.s.untuk }}</b><template v-if="props.s.penyelenggara"> yang diselenggarakan oleh {{ props.s.penyelenggara }}</template>, pada:</p>
    <table class="isi">
      <tr><td class="k">Hari / Tanggal</td><td class="t">:</td><td>{{ hariTanggal(props.s.tanggal_mulai, props.s.tanggal_selesai) }}</td></tr>
      <tr><td class="k">Tempat</td><td class="t">:</td><td>{{ props.s.tempat || '-' }}</td></tr>
    </table>
    <p class="rata" style="margin-top: 0.4cm">{{ props.s.penutup }}</p>
    <TtdKepsek :profil="props.profil" :kepsek="props.kepsek" :tanggal="props.s.tanggal" :kota="props.s.kota || 'Makassar'" />
  </div>
</template>

<style scoped>
.rek { color: #000; font-size: 12pt; line-height: 1.4; }
.tengah { text-align: center; } .tebal { font-weight: bold; } .rata { text-align: justify; }
.judul-surat { margin-top: 0.5cm; text-align: center; font-size: 14pt; font-weight: bold; text-decoration: underline; }
.isi { border-collapse: collapse; margin-left: 1cm; } .isi td { vertical-align: top; padding: 1px 3px; } .isi .k { width: 3.2cm; } .t { width: 0.4cm; }
.tbl-surat { width: calc(100% - 1cm); margin-left: 1cm; border-collapse: collapse; } .tbl-surat th, .tbl-surat td { border: 1px solid #000; padding: 4px 6px; } .tbl-surat th { font-weight: normal; } .nw { white-space: nowrap; }
</style>
