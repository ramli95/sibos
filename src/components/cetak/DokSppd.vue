<script setup>
// SPPD (Surat Perintah Perjalanan Dinas) — mode per orang (satu lembar per pegawai) atau mode pengikut (satu SPPD atas
// nama orang pertama, berikutnya tercantum sebagai pengikut). Halaman depan (tabel 10 butir)
// dan halaman belakang (berangkat/tiba, pengesahan penyelenggara, pemeriksaan) + catatan "Perhatian".
import { computed } from 'vue'
import KopSurat from './KopSurat.vue'
import { formatNip } from '@/utils/validasi'
import { tanggalPanjang } from '@/utils/format'
import { lamaHari, namaGelar, besarNama } from '@/utils/suratDinas'
import { PERHATIAN_SPPD } from '@/config/suratDinas'

const props = defineProps({ profil: { type: Object, required: true }, st: { type: Object, required: true }, kepsek: Object, sisi: { type: String, default: '' } }) // sisi: '' | 'depan' | 'belakang'
const s = computed(() => props.st.sppd || {})
const unit = computed(() => (props.profil.nama_dokumen || 'UPT SPF SMP Negeri 19 Makassar').replace(/SMP Negeri/i, 'SMPN'))
const jabKs = computed(() => `Kepala ${unit.value.replace(/^UPT /, 'UPTD ')}`)
const lama = computed(() => lamaHari(props.st.tanggal_mulai, props.st.tanggal_selesai))
const kembali = computed(() => props.st.tanggal_selesai || props.st.tanggal_mulai)
const pangkat = (x) => [x.pangkat, x.golongan].filter(Boolean).join(' / ') || '-'
const tujuan = computed(() => s.value.tujuan || props.st.tempat)
const modePengikut = computed(() => s.value.mode === 'pengikut')
const daftar = computed(() => (props.st.peserta || []).filter((x) => x.nama).slice(0, modePengikut.value ? 1 : undefined))
const pengikut = computed(() => modePengikut.value ? (props.st.peserta || []).filter((x) => x.nama).slice(1) : [])
</script>

<template>
  <template v-for="(x, i) in daftar" :key="i">
    <div v-if="props.sisi !== 'belakang'" :class="['sppd', i && 'baru']">
      <KopSurat :profil="props.profil" />
      <div class="judul-sppd">SURAT PERINTAH PERJALANAN DINAS (SPPD)</div>
      <div class="tengah kecil">Nomor : {{ s.nomor || props.st.nomor_st || '……………………………………' }}</div>
      <table class="tbl-surat">
        <colgroup><col style="width: 0.9cm" /><col style="width: 8cm" /><col /></colgroup>
        <tr><td>1</td><td>Pejabat berwenang yang memberi perintah</td><td>{{ jabKs }}</td></tr>
        <tr><td>2</td><td>Nama/NIP Pegawai yang diperintahkan</td><td>{{ x.nama }}<br />{{ x.nip ? formatNip(x.nip) : '-' }}</td></tr>
        <tr><td>3</td><td>a. Pangkat dan golongan ruang menurut PP No.15 tahun 2019<br />b. Jabatan<br />c. Instansi</td><td>1. {{ pangkat(x) }}<br /><br />2. {{ x.jabatan || '-' }}<br />3. {{ unit.replace(/^UPT /, 'UPTD ') }}</td></tr>
        <tr><td>4</td><td>Maksud perjalanan dinas</td><td><i>{{ props.st.untuk }}</i></td></tr>
        <tr><td>5</td><td>Alat angkutan yang dipergunakan</td><td>{{ s.angkutan }}</td></tr>
        <tr><td>6</td><td>a. Tempat berangkat<br />b. Tempat Tujuan</td><td>a. {{ s.berangkat }}<br />b. {{ tujuan }}</td></tr>
        <tr><td>7</td><td>a. Lamanya perjalanan<br />b. Tanggal berangkat<br />c. Tanggal harus kembali</td><td>{{ lama }} Hari<br />{{ tanggalPanjang(props.st.tanggal_mulai) }}<br />{{ tanggalPanjang(kembali) }}</td></tr>
        <tr><td>8</td><td>Pengikut :<template v-if="pengikut.length"><br /><span class="kecil">Nama / NIP / Jabatan</span></template></td>
          <td><template v-if="pengikut.length"><div v-for="(y, j) in pengikut" :key="j" class="pengikut"><span>{{ j + 1 }}.</span><span>{{ y.nama }}<template v-if="y.nip"> / {{ formatNip(y.nip) }}</template><template v-if="y.jabatan"> / {{ y.jabatan }}</template></span></div></template>
            <template v-else>{{ s.pengikut || '-' }}</template></td></tr>
        <tr><td>9</td><td>Pembebanan anggaran :<br />a. Instansi<br />b. Fungsi/Subfungsi/Program/Kegiatan</td><td>{{ s.anggaran }}<br />{{ s.instansi_anggaran }}<br />{{ s.mak }}</td></tr>
        <tr><td>10</td><td>Keterangan lain-lain</td><td>{{ s.keterangan }}</td></tr>
      </table>
      <table class="ttd"><tr><td />
        <td>
          <table class="tetap"><tr><td>Dikeluarkan di</td><td>: {{ props.st.kota || 'Makassar' }}</td></tr><tr><td>Pada tanggal</td><td>: {{ tanggalPanjang(props.st.tanggal) }}</td></tr></table>
          <div>{{ jabKs }}</div>
          <div class="ruang" />
          <div class="tebal u">{{ besarNama(namaGelar(props.kepsek)) || '……………………………' }}</div>
          <div v-if="props.kepsek?.pangkat">Pangkat : {{ props.kepsek.pangkat }}</div>
          <div>NIP {{ props.kepsek?.nip ? formatNip(props.kepsek.nip) : '……………………' }}</div>
        </td></tr></table>
    </div>

    <div v-if="props.sisi !== 'depan'" :class="['sppd', props.sisi !== 'belakang' && 'baru']">
      <table class="tbl-surat bel">
        <colgroup><col style="width: 50%" /><col /></colgroup>
        <tr>
          <td />
          <td><div class="sel">
            <div class="atas a3">
              <table class="tetap"><tr><td>Berangkat dari</td><td>: {{ s.berangkat }}</td></tr><tr><td>Ke</td><td>: {{ tujuan }}</td></tr><tr><td>Pada Tanggal</td><td>: {{ tanggalPanjang(props.st.tanggal_mulai) }}</td></tr></table>
              <i>Pihak yang bersangkutan</i></div>
            <div class="ruang-k" /><div class="tebal u">{{ x.nama }}</div><div>NIP {{ x.nip ? formatNip(x.nip) : '-' }}</div>
          </div></td>
        </tr>
        <tr>
          <td><div class="sel">
            <div class="atas a2">
              <table class="tetap"><tr><td>Tiba di</td><td>: {{ s.tiba_di || tujuan }}</td></tr><tr><td>Pada Tanggal</td><td>: {{ tanggalPanjang(props.st.tanggal_mulai) }}</td></tr></table>
              <i>Pihak Penyelenggara</i></div>
            <div class="ruang-k" /><div class="garis" /><div>NIP.</div>
          </div></td>
          <td><div class="sel">
            <div class="atas a2">
              <table class="tetap"><tr><td>Berangkat dari</td><td>: {{ s.tiba_di || tujuan }}</td></tr><tr><td>Pada tanggal</td><td>: {{ tanggalPanjang(kembali) }}</td></tr></table>
              <i>Pihak Penyelenggara</i></div>
            <div class="ruang-k" /><div class="garis" /><div>NIP.</div>
          </div></td>
        </tr>
        <tr>
          <td><div class="sel">
            <div class="atas a4">
              <table class="tetap"><tr><td>Tiba di</td><td>: {{ s.berangkat }}</td></tr><tr><td>Pada Tanggal</td><td>: {{ tanggalPanjang(kembali) }}</td></tr></table>
              <i>Pihak yang bersangkutan</i></div>
            <div class="ruang-k" /><div class="tebal u">{{ x.nama }}</div><div>NIP {{ x.nip ? formatNip(x.nip) : '-' }}</div>
          </div></td>
          <td><div class="sel">
            <div class="atas a4">
              <p class="rata">Telah diperiksa dengan keterangan bahwa perjalanan tersebut diatas benar dilakukan atas perintahnya dan semata-mata untuk kepentingan jabatan dalam waktu yang sesingkat-singkatnya.</p>
              <div>{{ jabKs }}</div></div>
            <div class="ruang-k" />
            <div class="tebal u">{{ besarNama(namaGelar(props.kepsek)) || '……………………………' }}</div>
            <div>NIP {{ props.kepsek?.nip ? formatNip(props.kepsek.nip) : '……………………' }}</div>
          </div></td>
        </tr>
      </table>
      <p class="rata perhatian">Perhatian : {{ PERHATIAN_SPPD }}</p>
    </div>
  </template>
</template>

<style scoped>
.sppd { color: #000; font-size: 11pt; }
.baru { break-before: page; page-break-before: always; padding-top: 0.3cm; }
.tengah { text-align: center; } .tebal { font-weight: bold; } .u { text-decoration: underline; } .kecil { font-size: 9.5pt; }
.judul-sppd { margin-top: 0.4cm; text-align: center; font-weight: bold; text-decoration: underline; }
.tbl-surat { width: 100%; border-collapse: collapse; margin-top: 0.3cm; }
.tbl-surat td { border: 1px solid #000; padding: 5px 6px; vertical-align: top; line-height: 1.35; }
.tbl-surat td:first-child { text-align: left; }
.bel > tr > td, .bel > tbody > tr > td { height: 4.6cm; }
/* Nama & NIP tanda tangan sejajar dalam satu baris: bagian atas tiap sel dibuat sama tinggi */
.sel { display: flex; flex-direction: column; } .atas.a2 { min-height: 1.75cm; } .atas.a3 { min-height: 2.25cm; } .atas.a4 { min-height: 3.3cm; }
.atas .rata { margin: 0 0 0.1cm; }
.pengikut { display: flex; gap: 0.2cm; } .pengikut span:first-child { width: 0.5cm; flex-shrink: 0; }
.tetap { border-collapse: collapse; } .tetap td { border: none !important; padding: 0 4px 0 0; height: auto !important; }
.ttd { width: 100%; margin-top: 0.4cm; border-collapse: collapse; page-break-inside: avoid; }
.ttd > tr > td, .ttd > tbody > tr > td { vertical-align: top; } .ttd td:first-child { width: 52%; }
.ruang { height: 2.2cm; } .ruang-k { height: 1.5cm; }
.garis { width: 5cm; border-bottom: 1px solid #000; }
.rata { text-align: justify; }
.perhatian { margin-top: 0.3cm; }
</style>
