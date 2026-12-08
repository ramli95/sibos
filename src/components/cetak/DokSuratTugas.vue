<script setup>
// Surat Tugas — format sekolah: kop, SURAT TUGAS (spasi lebar, bergaris bawah), Nomor, Berdasarkan, MENUGASKAN,
// Kepada (satu orang: Nama/NIP/Pangkat/Jabatan; beberapa orang: tabel NO-NAMA-NIP-JABATAN), Untuk, Hari/Tgl, Waktu, Tempat.
import { computed } from 'vue'
import KopSurat from './KopSurat.vue'
import { formatNip } from '@/utils/validasi'
import { tanggalPanjang } from '@/utils/format'
import { hariTanggal, namaGelar, besarNama } from '@/utils/suratDinas'

const props = defineProps({ profil: { type: Object, required: true }, st: { type: Object, required: true }, kepsek: Object })
const p = computed(() => props.st.peserta || [])
const tunggal = computed(() => p.value.length === 1)
const jabKs = computed(() => `Kepala ${(props.profil.nama_dokumen || 'UPT SPF SMP Negeri 19 Makassar').replace(/^UPT /, 'UPTD ')}`)
const pangkat = (x) => [x.pangkat, x.golongan].filter(Boolean).join(' / ') || '-'
</script>

<template>
  <div class="st">
    <KopSurat :profil="props.profil" />
    <div class="judul-st">SURAT TUGAS</div>
    <div class="tengah">Nomor : {{ props.st.nomor_st || '……………………………………' }}</div>

    <table class="isi" style="margin-top: 0.6cm">
      <tr><td class="k">Berdasarkan</td><td class="t">:</td>
        <td v-if="props.st.dasar?.jenis === 'surat'">
          {{ props.st.dasar.asal ? `Surat dari ${props.st.dasar.asal}` : 'Surat' }}
          <table class="sub">
            <tr v-if="props.st.dasar.nomor"><td class="sk">Nomor</td><td class="st2">:</td><td>{{ props.st.dasar.nomor }}</td></tr>
            <tr v-if="props.st.dasar.perihal"><td class="sk">Perihal</td><td class="st2">:</td><td>{{ props.st.dasar.perihal }}</td></tr>
            <tr v-if="props.st.dasar.tanggal"><td class="sk">Tanggal</td><td class="st2">:</td><td>{{ tanggalPanjang(props.st.dasar.tanggal) }}</td></tr>
          </table>
        </td>
        <td v-else>{{ props.st.dasar?.teks || 'Instruksi Kepala Sekolah' }}</td></tr>
    </table>

    <div class="menugaskan">MENUGASKAN</div>
    <div class="kepada">K e p a d a</div>

    <table v-if="tunggal" class="isi orang">
      <tr><td class="k2">Nama</td><td class="t">:</td><td class="tebal">{{ besarNama(p[0].nama) }}</td></tr>
      <tr><td class="k2">NIP</td><td class="t">:</td><td>{{ p[0].nip ? formatNip(p[0].nip) : '-' }}</td></tr>
      <tr><td class="k2">Pangkat/Gol</td><td class="t">:</td><td>{{ pangkat(p[0]) }}</td></tr>
      <tr><td class="k2">Jabatan</td><td class="t">:</td><td>{{ p[0].jabatan || '-' }}</td></tr>
    </table>
    <table v-else class="tbl-surat">
      <thead><tr><th style="width: 1.1cm">NO</th><th>NAMA</th><th style="width: 4.6cm">NIP</th><th style="width: 3.4cm">JABATAN</th></tr></thead>
      <tbody><tr v-for="(x, i) in p" :key="i"><td class="tengah">{{ i + 1 }}</td><td>{{ x.nama }}</td><td class="tengah">{{ x.nip ? formatNip(x.nip) : '-' }}</td><td class="tengah">{{ x.jabatan || '-' }}</td></tr></tbody>
    </table>

    <table class="isi orang" style="margin-top: 0.25cm">
      <tr><td class="k2">Untuk</td><td class="t">:</td><td>{{ props.st.untuk }}</td></tr>
      <tr><td class="k2">Hari / Tgl</td><td class="t">:</td><td>{{ hariTanggal(props.st.tanggal_mulai, props.st.tanggal_selesai) }}</td></tr>
      <tr><td class="k2">Waktu</td><td class="t">:</td><td>{{ props.st.waktu || 'terlampir' }}</td></tr>
      <tr><td class="k2">Tempat</td><td class="t">:</td><td>{{ props.st.tempat }}</td></tr>
    </table>

    <p style="margin-top: 0.5cm">Demikian surat tugas ini diberikan untuk digunakan seperlunya.</p>

    <table class="ttd"><tr><td />
      <td>{{ props.st.kota || 'Makassar' }}, {{ tanggalPanjang(props.st.tanggal) }}<br />{{ jabKs }},
        <div class="ruang" />
        <div class="tebal u">{{ besarNama(namaGelar(props.kepsek)) || '……………………………' }}</div>
        <div v-if="props.kepsek?.pangkat">Pangkat : {{ props.kepsek.pangkat }}</div>
        <div>NIP {{ props.kepsek?.nip ? formatNip(props.kepsek.nip) : '……………………' }}</div>
      </td></tr></table>
  </div>
</template>

<style scoped>
.st { color: #000; }
.tengah { text-align: center; } .tebal { font-weight: bold; } .u { text-decoration: underline; }
.judul-st { margin-top: 0.5cm; text-align: center; font-size: 22pt; font-weight: bold; letter-spacing: 0.35em; text-decoration: underline; text-underline-offset: 3px; }
.menugaskan { margin-top: 0.5cm; text-align: center; font-weight: bold; font-size: 13pt; letter-spacing: 0.25em; }
.kepada { margin: 0.1cm 0 0.25cm 0.4cm; font-size: 13pt; }
.isi { border-collapse: collapse; } .isi td { vertical-align: top; padding: 2px 3px; }
.isi .k { width: 2.8cm; } .isi .t { width: 0.4cm; }
.orang { margin-left: 1.4cm; } .orang .k2 { width: 3cm; }
.sub { border-collapse: collapse; margin-top: 1px; } .isi .sub td { padding: 0; vertical-align: top; text-align: left; }
.isi .sub .sk { width: 1.9cm; white-space: nowrap; } .isi .sub .st2 { width: 0.3cm; padding-right: 0.1cm; }
.tbl-surat { width: calc(100% - 1.4cm); margin-left: 1.4cm; border-collapse: collapse; }
.tbl-surat th, .tbl-surat td { border: 1px solid #000; padding: 5px 6px; }
.tbl-surat th { font-weight: normal; }
.ttd { width: 100%; margin-top: 0.6cm; border-collapse: collapse; page-break-inside: avoid; }
.ttd td { vertical-align: top; } .ttd td:first-child { width: 50%; } .ttd .u { white-space: nowrap; }
.ruang { height: 2.3cm; }
</style>
