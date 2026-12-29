<script setup>
// Kertas Kerja RKAS dengan susunan cetakan ARKAS (F4 mendatar, Times New Roman):
// kk = semua sumber dana (Belanja Operasi/Modal), tahap, triwulan, bulan. Bentuk tambahan SIBOS: rekap (12 bulan per kegiatan) dan kolom (3/6 bulan per uraian).
import { computed } from 'vue'
import { bangunPohon, barisDatar, barisKertasKerja } from '@/utils/rkasPohon'
import { kecamatanArkas } from '@/utils/identitasArkas'
import { rupiah, tanggalPanjang, NAMA_BULAN } from '@/utils/format'
import { KATEGORI } from '@/utils/arkas'
import KopSurat from './KopSurat.vue'
import BlokTandaTangan from './BlokTandaTangan.vue'

const props = defineProps({
  mode: { type: String, default: 'tahap' }, // kk | tahap | triwulan | bulan | rekap | kolom
  uraian: { type: Array, required: true },
  nama: { type: Object, required: true }, // pencari nama kegiatan & rekening
  versi: { type: Object, default: null },
  tahun: { type: Number, required: true },
  profil: { type: Object, required: true },
  kategori: { type: String, default: 'semua' },
  bulan: { type: Number, default: 1 }, // mode bulan: 1–12
  tahap: { type: Number, default: 0 }, // mode tahap: 0 = Tahap I & II
  bulanDari: { type: Number, default: 1 }, // mode kolom: bulan pertama (1–12)
  jumlahBulan: { type: Number, default: 6 }, // mode kolom: 3 atau 6
  tanggal: String,
  ks: Object, komite: Object, bendahara: Object,
})
// Susunan ARKAS: tanpa kop, dengan identitas sekolah, A. Penerimaan, dan B. Belanja
const gayaArkas = computed(() => ['kk', 'tahap', 'triwulan', 'bulan'].includes(props.mode))
const n = (x) => rupiah(x || 0, { tanpaRp: true })
const ikutKategori = (u) => props.kategori === 'semua' || u.kategori === props.kategori
const bulanKolom = computed(() => Array.from({ length: props.jumlahBulan }, (_, i) => props.bulanDari - 1 + i).filter((i) => i < 12))
const nilaiKolom = (b) => bulanKolom.value.reduce((s, i) => s + (b.bulan?.[i] || 0), 0)
// Nilai satu baris pada periode cetakan (uraian maupun induknya)
const nilai = (b) => (props.mode === 'kolom' ? nilaiKolom(b) : props.mode === 'bulan' ? (b.bulan?.[props.bulan - 1] || 0) : props.mode === 'tahap' && props.tahap ? (props.tahap === 1 ? b.tahap1 : b.tahap2) : b.jumlah)
const pohon = computed(() => bangunPohon(props.uraian, props.nama, { saring: (u) => ikutKategori(u) && nilai(u) > 0 }))
const baris = computed(() => barisDatar(pohon.value))
const total = computed(() => pohon.value.reduce((s, x) => s + nilai(x), 0))
// Kolom periode di tabel rincian: Tahap 1–2 atau Triwulan 1–4
const twNilai = (x, q) => (x.bulan || []).slice(q * 3, q * 3 + 3).reduce((a, c) => a + (c || 0), 0)
const kolomP = computed(() => props.mode === 'triwulan' ? ['1', '2', '3', '4'].map((r, q) => ({ j: r, f: (x) => twNilai(x, q) }))
  : props.mode === 'tahap' && !props.tahap ? [{ j: '1', f: (x) => x.tahap1 }, { j: '2', f: (x) => x.tahap2 }] : [])
const totalP = (f) => pohon.value.reduce((s, x) => s + f(x), 0)
const angka = (x) => (Number.isInteger(x) ? x.toLocaleString('id-ID') : x.toLocaleString('id-ID', { maximumFractionDigits: 2 }))
const volumeBulan = (u) => angka(nilai(u) / (u.harga || 1))
const volBulan = (u, i) => { const x = (u.bulan?.[i] || 0) / (u.harga || 1); return x ? angka(x) : '' }

/* ---------- kk: Kertas Kerja semua sumber dana, sampai rekening & uraian bernomor ---------- */
const DANA = ['BOSP REGULER', 'BOSP DAERAH', 'AFIRMASI', 'KINERJA', 'SiLPA', 'BOSP LAINNYA']
const PENERIMAAN = [['4.3.1.00.', 'SiLPA BOSP Reguler  **'], ['4.3.1.01.', 'BOSP Reguler'], ['4.3.1.03.', 'BOSP Daerah  **'], ['4.3.1.12.', 'BOSP Kinerja  **'], ['4.3.1.34.', 'SiLPA BOSP Afirmasi  **'], ['4.3.1.35.', 'SiLPA BOSP Kinerja  **'], ['4.3.1.99.', 'Lainnya  **']]
const penerimaan = computed(() => (props.mode === 'kk' ? PENERIMAAN : [PENERIMAAN[1]]))
const pagu = computed(() => props.versi?.pagu || props.uraian.reduce((s, u) => s + u.jumlah, 0))
const barisKk = computed(() => (props.mode === 'kk' ? barisKertasKerja(props.uraian, props.nama, props.kategori) : []))
const totalModal = computed(() => barisKk.value.filter((b) => b.t === 1).reduce((s, b) => s + b.modal, 0))

/* ---------- Kepala ---------- */
const labelKat = computed(() => (props.kategori === 'semua' ? '' : KATEGORI[props.kategori]?.panjang || props.kategori))
const judulArkas = computed(() => (props.mode === 'bulan' ? 'RINCIAN KERTAS KERJA PERBULAN'
  : `KERTAS KERJA RENCANA KEGIATAN DAN ANGGARAN SEKOLAH (RKAS)${props.mode === 'triwulan' ? ' PER TRIWULAN' : props.mode === 'tahap' ? ' PER TAHAP' : ''}`))
const identitas = computed(() => [
  ['NPSN', props.profil.npsn || '40307324'], ['Nama Sekolah', props.profil.nama_arkas || 'UPT SPF SMP NEGERI 19 MAKASSAR'], ['Alamat', props.profil.alamat_arkas || `Jl Tamangapa Raya 3 No. 35 Makassar, ${kecamatanArkas(props.profil)}`],
  ['Kabupaten', `Kota ${props.profil.kota || 'Makassar'}`], ['Provinsi', `Prov. ${props.profil.provinsi || 'Sulawesi Selatan'}`],
  ...(props.mode === 'bulan' ? [['Bulan', `${NAMA_BULAN[props.bulan - 1]} ${props.tahun}`], ['Sumber Dana', 'BOSP Reguler']] : props.mode === 'triwulan' ? [['Triwulan', 'I,II,III dan IV']] : props.mode === 'tahap' ? [['Tahap', ['I dan II', 'I', 'II'][props.tahap]]] : []),
])
const judul = computed(() => (props.mode === 'kolom' ? 'Kertas Kerja RKAS per Bulan' : 'Rekapitulasi Rencana Bulanan RKAS'))
const sub = computed(() => `${NAMA_BULAN[props.mode === 'kolom' ? bulanKolom.value[0] : 0]} – ${NAMA_BULAN[props.mode === 'kolom' ? bulanKolom.value.at(-1) : 11]} ${props.tahun}${labelKat.value ? ` — ${labelKat.value}` : ''}`)
// Rekap: satu baris per kegiatan dengan jumlah per SNP
const rekap = computed(() => pohon.value.flatMap((s) => [{ jenis: 'snp', kode: s.kode, nama: s.nama, bulan: s.bulan, jumlah: s.jumlah }, ...s.anak.flatMap((k) => k.anak.map((g) => ({ jenis: 'keg', kode: g.kode, nama: g.nama, bulan: g.bulan, jumlah: g.jumlah })))]))
const totalBulan = computed(() => pohon.value.reduce((a, s) => a.map((x, i) => x + s.bulan[i]), Array(12).fill(0)))
const nm = (p) => (p ? [p.gelar_depan, p.nama].filter(Boolean).join(' ') + (p.gelar ? ', ' + p.gelar : '') : '……………………')
const PARAF = computed(() => [['Komite Sekolah', props.komite], ['Kepala Sekolah', props.ks], ['Bendahara Sekolah', props.bendahara]])
const ttd = computed(() => ({ kiri: { label: 'Kepala Sekolah', pejabat: props.ks }, tengah: { label: 'Komite Sekolah', pejabat: props.komite }, kanan: { label: 'Bendahara Sekolah', pejabat: props.bendahara } }))
</script>

<template>
  <div :class="['dok-rkas', gayaArkas && 'ark']">
    <!-- Kepala susunan ARKAS -->
    <template v-if="gayaArkas">
      <div class="judul arkas">{{ judulArkas }}</div>
      <div class="sub arkas">TAHUN ANGGARAN : {{ tahun }}<template v-if="labelKat"> · {{ labelKat }}</template></div>
      <table class="identitas arkas"><tr v-for="[l, v] in identitas" :key="l"><td>{{ l }}</td><td>:</td><td>{{ v }}</td></tr></table>
      <p class="bagian">A. PENERIMAAN</p>
      <p class="bagian-sub">Sumber Dana :</p>
      <table class="tabel penerimaan">
        <thead><tr><th style="width:2.2cm">No. Kode</th><th>Penerimaan</th><th style="width:4cm">Jumlah</th></tr></thead>
        <tbody>
          <tr v-for="[k, t] in penerimaan" :key="k"><td class="tengah">{{ k }}</td><td>{{ t }}</td><td class="kanan">{{ n(k === '4.3.1.01.' ? pagu : 0) }}</td></tr>
          <tr class="tebal"><td colspan="2">Total Penerimaan</td><td class="kanan">{{ n(pagu) }}</td></tr>
        </tbody>
      </table>
      <p v-if="mode === 'kk'" class="catatan">* belum pengesahan, ** belum aktivasi anggaran, ~ penerimaan dan belanja tidak sesuai</p>
      <p class="bagian">B. BELANJA</p>
    </template>
    <!-- Kepala bentuk SIBOS -->
    <template v-else>
      <KopSurat :profil="profil" />
      <div class="judul">{{ judul }}</div>
      <div class="sub">Tahun Anggaran {{ tahun }} · {{ sub }}</div>
      <table class="identitas">
        <tr><td>Versi RKAS</td><td>:</td><td>{{ versi?.nama }}<template v-if="versi?.tanggal_dokumen"> ({{ versi.tanggal_dokumen }})</template></td><td class="kanan">Sumber Dana : BOSP Reguler</td></tr>
        <tr><td>Penerimaan</td><td>:</td><td>4.3.1.01. BOSP Reguler — Rp {{ n(pagu) }}</td><td></td></tr>
      </table>
    </template>

    <!-- Kertas Kerja semua sumber dana -->
    <table v-if="mode === 'kk'" class="tabel kk">
      <colgroup><col v-for="(w, i) in ['0.85cm', '2.45cm', '1.35cm', 'auto', '1.95cm', '1.95cm', '1.75cm', ...Array(10).fill('1.15cm')]" :key="i" :style="{ width: w }" /></colgroup>
      <thead>
        <tr><th rowspan="3">No.<br />Urut</th><th rowspan="3">Kode Rekening</th><th rowspan="3">Kode<br />Kegiatan</th><th rowspan="3">Uraian Kegiatan</th><th rowspan="3">Jumlah</th><th colspan="12">Sumber Dana dan Alokasi Anggaran</th></tr>
        <tr><th v-for="d in DANA" :key="d" colspan="2">{{ d }}</th></tr>
        <tr><template v-for="d in DANA" :key="d"><th>Belanja<br />Operasi</th><th>Belanja<br />Modal</th></template></tr>
      </thead>
      <tbody>
        <tr v-for="(b, i) in barisKk" :key="i" :class="b.t < 4 ? ['tebal', `t${b.t}`] : b.t === 4 && 'miring'">
          <td class="tengah">{{ i + 1 }}</td><td class="rapat">{{ b.rek }}</td><td class="rapat">{{ b.kode }}.</td><td :class="b.t === 5 && 'masuk'">{{ b.teks }}</td>
          <td class="kanan">{{ n(b.jumlah) }}</td><td class="kanan">{{ n(b.jumlah - b.modal) }}</td><td class="kanan">{{ n(b.modal) }}</td><td v-for="x in 10" :key="x" class="kanan">0</td>
        </tr>
        <tr class="tebal"><td colspan="4" class="tengah">Jumlah</td><td class="kanan">{{ n(total) }}</td><td class="kanan">{{ n(total - totalModal) }}</td><td class="kanan">{{ n(totalModal) }}</td><td v-for="x in 10" :key="x" class="kanan">0</td></tr>
      </tbody>
    </table>

    <!-- Kolom bulan (3/6 bulan) -->
    <table v-else-if="mode === 'kolom'" class="tabel" :class="jumlahBulan > 3 && 'kecil'">
      <thead>
        <tr>
          <th rowspan="2" style="width:1.3cm">Kode</th><th rowspan="2">Uraian</th>
          <th rowspan="2" style="width:1.1cm">Vol</th><th rowspan="2" style="width:1.5cm">Satuan</th><th rowspan="2" style="width:2cm">Harga</th><th rowspan="2" style="width:2.2cm">Jumlah Setahun</th>
          <th v-for="i in bulanKolom" :key="i" colspan="2">{{ NAMA_BULAN[i] }}</th>
        </tr>
        <tr><template v-for="i in bulanKolom" :key="i"><th style="width:0.9cm">Vol</th><th :style="{ width: jumlahBulan > 3 ? '1.9cm' : '2.3cm' }">Jumlah</th></template></tr>
      </thead>
      <tbody>
        <tr v-for="(b, k) in baris" :key="k" :class="b.induk && ['tebal', `t${b.tingkat}`]">
          <template v-if="b.induk">
            <td>{{ b.kode }}</td><td colspan="4">{{ b.nama }}</td><td class="kanan">{{ n(b.jumlah) }}</td>
            <template v-for="i in bulanKolom" :key="i"><td /><td class="kanan">{{ b.bulan[i] ? n(b.bulan[i]) : '-' }}</td></template>
          </template>
          <template v-else>
            <td class="tengah">-</td><td>{{ b.uraian }}</td><td class="tengah">{{ b.volume.toLocaleString('id-ID') }}</td><td>{{ b.satuan }}</td><td class="kanan">{{ n(b.harga) }}</td><td class="kanan">{{ n(b.jumlah) }}</td>
            <template v-for="i in bulanKolom" :key="i"><td class="tengah">{{ volBulan(b, i) }}</td><td class="kanan">{{ b.bulan?.[i] ? n(b.bulan[i]) : '-' }}</td></template>
          </template>
        </tr>
        <tr class="tebal">
          <td colspan="5" class="tengah">Jumlah</td><td class="kanan">{{ n(pohon.reduce((s, x) => s + x.jumlah, 0)) }}</td>
          <template v-for="i in bulanKolom" :key="i"><td /><td class="kanan">{{ n(pohon.reduce((s, x) => s + x.bulan[i], 0)) }}</td></template>
        </tr>
      </tbody>
    </table>

    <!-- Rekap 12 bulan -->
    <table v-else-if="mode === 'rekap'" class="tabel kecil">
      <thead>
        <tr><th style="width:1.3cm">Kode</th><th>Kegiatan</th><th v-for="b in NAMA_BULAN" :key="b">{{ b.slice(0, 3) }}</th><th>Jumlah</th></tr>
      </thead>
      <tbody>
        <tr v-for="(b, i) in rekap" :key="i" :class="b.jenis === 'snp' && 'tebal t1'">
          <td class="tengah">{{ b.kode }}</td><td>{{ b.nama }}</td>
          <td v-for="(x, m) in b.bulan" :key="m" class="kanan">{{ x ? n(x) : '-' }}</td>
          <td class="kanan">{{ n(b.jumlah) }}</td>
        </tr>
        <tr class="tebal"><td colspan="2" class="tengah">Jumlah</td><td v-for="(x, m) in totalBulan" :key="m" class="kanan">{{ n(x) }}</td><td class="kanan">{{ n(totalBulan.reduce((a, c) => a + c, 0)) }}</td></tr>
      </tbody>
    </table>

    <!-- Per tahap / per bulan -->
    <table v-else class="tabel" :class="kolomP.length > 2 && 'kecil'">
      <thead>
        <tr>
          <th rowspan="2" style="width:1cm">No.<br />Urut</th>
          <th rowspan="2" style="width:2.7cm">Kode<br />Rekening</th>
          <th rowspan="2" style="width:1.6cm">Kode<br />Program</th>
          <th rowspan="2">Uraian</th>
          <th colspan="3">Rincian Perhitungan</th>
          <th rowspan="2" style="width:2.4cm">Jumlah</th>
          <th v-if="kolomP.length" :colspan="kolomP.length">{{ mode === 'triwulan' ? 'Triwulan' : 'Tahap' }}</th>
        </tr>
        <tr>
          <th style="width:1.4cm">Volume</th><th style="width:2cm">Satuan</th><th style="width:2.2cm">Tarif Harga</th>
          <th v-for="p in kolomP" :key="p.j" :style="{ width: kolomP.length > 2 ? '2.1cm' : '2.3cm' }">{{ p.j }}</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="(b, i) in baris" :key="i" :class="b.induk && ['tebal', `t${b.tingkat}`]">
          <td class="tengah">{{ i + 1 }}.</td>
          <template v-if="b.induk">
            <td></td><td>{{ b.kode }}.</td><td>{{ b.nama }}</td><td></td><td></td><td></td>
            <td class="kanan">{{ n(nilai(b)) }}</td>
            <td v-for="p in kolomP" :key="p.j" class="kanan">{{ n(p.f(b)) }}</td>
          </template>
          <template v-else>
            <td>{{ b.kode_rekening }}</td><td>{{ b.kode_kegiatan }}.</td><td>{{ b.uraian }}</td>
            <td class="tengah">{{ kolomP.length ? b.volume.toLocaleString('id-ID') : volumeBulan(b) }}</td>
            <td>{{ b.satuan }}</td><td class="kanan">{{ n(b.harga) }}</td>
            <td class="kanan">{{ n(nilai(b)) }}</td>
            <td v-for="p in kolomP" :key="p.j" class="kanan">{{ n(p.f(b)) }}</td>
          </template>
        </tr>
        <tr v-if="!baris.length"><td :colspan="8 + kolomP.length" class="tengah">Tidak ada rencana pada periode ini.</td></tr>
        <tr class="tebal">
          <td colspan="7" class="tengah">Jumlah</td>
          <td class="kanan">{{ n(total) }}</td>
          <td v-for="p in kolomP" :key="p.j" class="kanan">{{ n(totalP(p.f)) }}</td>
        </tr>
      </tbody>
    </table>

    <table v-if="gayaArkas" class="paraf jangan-potong">
      <tr><td /><td /><td>{{ kecamatanArkas(profil) }}, {{ tanggalPanjang(tanggal) }}</td></tr>
      <tr class="tebal"><td v-for="[l] in PARAF" :key="l">{{ l }}</td></tr>
      <tr><td v-for="[l] in PARAF" :key="l"><div class="ruang" /></td></tr>
      <tr class="tebal"><td v-for="[l, p] in PARAF" :key="l"><span class="nama nama-ttd">{{ nm(p) }}</span></td></tr>
      <tr><td v-for="[l, p] in PARAF" :key="l">{{ p?.nip ? `NIP: ${String(p.nip).replace(/\s/g, '')}` : '' }}</td></tr>
    </table>
    <BlokTandaTangan v-else v-bind="ttd" :tanggal="tanggal" />
  </div>
</template>

<style scoped>
.dok-rkas { color: #000; }
.judul { margin-top: 0.35cm; text-align: center; font-weight: bold; font-size: 1.1em; text-transform: uppercase; }
.sub { text-align: center; margin-bottom: 0.25cm; }
.judul.arkas { margin-top: 0; font-size: 1.05em; }
.sub.arkas { font-weight: bold; font-size: 0.85em; margin-bottom: 0.45cm; }
.identitas.arkas { width: auto; margin-left: 0.4cm; margin-bottom: 0.35cm; }
.identitas.arkas td:first-child { width: 2.6cm; }
.bagian { font-weight: bold; margin: 0.25cm 0 0.15cm; font-size: 0.9em; }
.bagian-sub { font-weight: bold; margin: 0 0 0.15cm; font-size: 0.85em; }
.tabel.penerimaan { width: 60%; margin-bottom: 0.2cm; }
.catatan { font-size: 0.75em; font-style: italic; margin: -0.15cm 0 0.2cm; }
.identitas { margin-bottom: 0.2cm; font-size: 0.9em; width: 100%; }
.identitas td { padding: 0 4px 0 0; vertical-align: top; }
.identitas td:first-child { width: 3cm; }
.identitas td:nth-child(2) { width: 0.3cm; }
.tabel { width: 100%; border-collapse: collapse; font-size: 0.78em; }
.tabel.kecil { font-size: 0.66em; }
.tabel th, .tabel td { border: 1px solid #000; padding: 1.5px 3px; vertical-align: top; }
.tabel th { background: #eee; text-align: center; font-weight: bold; vertical-align: middle; }
.tabel thead { display: table-header-group; }
.tabel tr { page-break-inside: avoid; break-inside: avoid; }
.tabel.kk { font-size: 0.64em; table-layout: fixed; }
.tabel.kk th { padding: 2px 1px; line-height: 1.15; }
.rapat { white-space: nowrap; letter-spacing: -0.02em; } .masuk { padding-left: 9px !important; }
.miring td:nth-child(4) { font-style: italic; }
.tebal td { font-weight: bold; }
/* Warna baris ala Kertas Kerja ARKAS; kolom kode rekening tetap putih */
.t1 td { background: #ffd7d7; } .t2 td { background: #d5ffd5; } .t3 td { background: #ffffe1; }
.ark .t1 td:nth-child(2), .ark .t2 td:nth-child(2), .ark .t3 td:nth-child(2) { background: #fff; }
.t1 td, .t2 td, .t3 td { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.tengah { text-align: center; }
.kanan { text-align: right; white-space: nowrap; }
.paraf { width: 100%; border-collapse: collapse; margin-top: 0.4cm; page-break-inside: avoid; break-inside: avoid; }
.paraf td { width: 33.33%; text-align: center; padding: 0 0.6cm; } .paraf .ruang { height: 1.35cm; }
.paraf .nama { display: inline-block; min-width: 5.6cm; border-bottom: 1px solid #000; white-space: nowrap; }
@media print { .tabel th { background: #eee !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; } }
</style>
