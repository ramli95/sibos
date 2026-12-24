<script setup>
// Usulan Bendahara Dana BOS (format Dinas Pendidikan Kota Makassar, SD - SMP): kop surat sekolah dari pengaturan SIBOS,
// judul, tabel 10 kolom (unit kerja, bendahara, NIP, pangkat/gol, jabatan, KPA/Kepala Sekolah, NIP, pangkat/gol, jabatan)
// dengan No HP di bawah nama, lalu tanda tangan Kepala Sekolah di kanan. F4 mendatar, Times New Roman.
import { computed } from 'vue'
import { tanggalPanjang } from '@/utils/format'
import KopSurat from './KopSurat.vue'

const props = defineProps({
  profil: { type: Object, required: true },
  u: { type: Object, required: true },
})
const b = computed(() => props.u.bendahara || {})
const ks = computed(() => props.u.kepsek || {})
const nip = (n) => (n ? String(n).replace(/\D/g, '') : '-') // NIP tanpa spasi agar tidak terpotong di kolom
</script>

<template>
  <div class="usulan-bend">
    <KopSurat :profil="props.profil" />

    <div class="tengah tebal judul">USULAN BENDAHARA DANA BANTUAN OPERASIONAL SEKOLAH ( BOS )<br />TAHUN ANGGARAN {{ props.u.ta }}</div>

    <table class="tabel">
      <colgroup>
        <col style="width: 3%" /><col style="width: 11%" /><col style="width: 14.4%" /><col style="width: 11%" /><col style="width: 8.6%" />
        <col style="width: 6.9%" /><col style="width: 16.2%" /><col style="width: 11%" /><col style="width: 8.7%" /><col style="width: 9.2%" />
      </colgroup>
      <thead><tr>
        <th>NO</th><th>UNIT KERJA</th><th>BENDAHARA DANA BOS</th><th>NIP</th><th>PANGKAT/ GOL</th><th>JABATAN</th>
        <th>KUASA PENGGUNA ANGGARAN<br />( KEPALA SEKOLAH )</th><th>NIP</th><th>PANGKAT/ GOL</th><th>JABATAN</th>
      </tr></thead>
      <tbody>
        <tr class="isi">
          <td rowspan="2">1</td><td rowspan="2">{{ props.u.unit_kerja }}</td>
          <td class="tanpa-bawah">{{ b.nama || '…………………………' }}</td>
          <td rowspan="2" class="nip">{{ nip(b.nip) }}</td><td rowspan="2">{{ b.pangkat || '-' }}</td><td rowspan="2">{{ b.jenjang || '-' }}</td>
          <td class="tanpa-bawah">{{ ks.nama || '…………………………' }}</td>
          <td rowspan="2" class="nip">{{ nip(ks.nip) }}</td><td rowspan="2">{{ ks.pangkat || '-' }}</td><td rowspan="2">{{ ks.jenjang || '-' }}</td>
        </tr>
        <tr class="hp"><td class="tanpa-atas">NO HP : {{ b.hp || '…………………' }}</td><td class="tanpa-atas">NO HP : {{ ks.hp || '…………………' }}</td></tr>
      </tbody>
    </table>

    <div class="ttd-kanan"><div>
      {{ props.u.kota || 'Makassar' }}, {{ props.u.tanggal ? tanggalPanjang(props.u.tanggal) : '………………' }}<br />
      Kepala {{ props.u.unit_kerja }}
      <div class="ruang" />
      <b class="u nama-ttd">{{ ks.nama || '……………………………' }}</b>
      <div>NIP. {{ nip(ks.nip) }}</div>
    </div></div>
  </div>
</template>

<style scoped>
.usulan-bend { color: #000; }
.tengah { text-align: center; } .tebal { font-weight: bold; } .u { text-decoration: underline; }
.judul { font-size: 13pt; margin: 0.5cm 0 0.45cm; line-height: 1.35; }
.tabel { width: 100%; border-collapse: collapse; table-layout: fixed; font-size: 9.5pt; border: 1.5px solid #000; }
.tabel th, .tabel td { border: 1px solid #000; padding: 3px 4px; text-align: center; vertical-align: middle; font-weight: bold; word-wrap: break-word; }
.tabel th { background: #f6b183; height: 1.25cm; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.tabel tr.isi td { height: 1.35cm; }
.tabel td.nip { white-space: nowrap; font-size: 9pt; }
.tabel td.tanpa-bawah { border-bottom: none; }
.tabel td.tanpa-atas { border-top: none; text-align: left; font-style: italic; font-size: 9pt; height: 0.6cm; }
.ttd-kanan { margin-top: 0.7cm; padding-left: 57%; page-break-inside: avoid; break-inside: avoid; font-size: 11.5pt; }
.ttd-kanan > div { display: inline-block; text-align: left; }
.ruang { height: 2.1cm; }
</style>
