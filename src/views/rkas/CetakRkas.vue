<script setup>
// Cetak RKAS bergaya Kertas Kerja ARKAS: per tahap, per bulan, rekap 12 bulan per kegiatan,
// atau kolom bulan (3 bulan/triwulan atau 6 bulan/tahap) seperti kertas kerja di Jurnal Dana BOS.
// Bisa disaring per kategori (Operasional / Alat & Mesin / Aset Tetap Lainnya).
// F4 mendatar, Times New Roman, kop sekolah, tanda tangan Kepala Sekolah · Komite · Bendahara.
import { ref, computed, onMounted } from 'vue'
import { modePratinjau } from '@/services/supabase'
import { muatProfilSekolah } from '@/services/cetak'
import { muatPejabat, pejabatPada } from '@/services/pejabat'
import { PEJABAT_AWAL } from '@/config/sekolahAwal'
import { useRkas } from '@/stores/rkas'
import { bangunPohon, barisDatar } from '@/utils/rkasPohon'
import { rupiah, NAMA_BULAN } from '@/utils/format'
import { KATEGORI } from '@/utils/arkas'
import JendelaCetak from '@/components/cetak/JendelaCetak.vue'
import KopSurat from '@/components/cetak/KopSurat.vue'
import BlokTandaTangan from '@/components/cetak/BlokTandaTangan.vue'
import Ikon from '@/components/Ikon.vue'

const props = defineProps({
  mode: { type: String, default: 'tahap' }, // tahap | triwulan | bulan | rekap | kolom
  kategori: { type: String, default: 'semua' },
  bulanDari: { type: Number, default: 1 }, // mode kolom: bulan pertama (1–12)
  jumlahBulan: { type: Number, default: 6 }, // mode kolom: 3 atau 6
  bulan: { type: Number, default: 1 },
  tahap: { type: Number, default: 0 }, // 0 = Tahap I & II
})
const emit = defineEmits(['tutup', 'excel'])
const rkas = useRkas()
const profil = ref(null)
const pejabat = ref([])
// Kertas kerja per tahap/triwulan/bulan memakai susunan ARKAS (tanpa kop, identitas sekolah, A. Penerimaan, B. Belanja)
const gayaArkas = ['tahap', 'triwulan', 'bulan'].includes(props.mode)
const pakaiKop = ref(!gayaArkas)
const pakaiTtd = ref(true)

onMounted(async () => {
  profil.value = await muatProfilSekolah()
  pejabat.value = modePratinjau ? PEJABAT_AWAL : await muatPejabat().catch(() => [])
})

const v = computed(() => rkas.versi)
const n = (x) => rupiah(x, { tanpaRp: true })
const ikutKategori = (u) => props.kategori === 'semua' || u.kategori === props.kategori
const bulanKolom = computed(() => Array.from({ length: props.jumlahBulan }, (_, i) => props.bulanDari - 1 + i).filter((i) => i < 12))
const nilaiKolom = (b) => bulanKolom.value.reduce((s, i) => s + (b.bulan?.[i] || 0), 0)
const nilai = (u) => (props.mode === 'kolom' ? nilaiKolom(u) : props.mode === 'bulan' ? (u.bulan?.[props.bulan - 1] || 0) : props.mode === 'triwulan' ? u.jumlah : props.tahap === 1 ? u.tahap1 : props.tahap === 2 ? u.tahap2 : u.jumlah)
const pohon = computed(() => bangunPohon(rkas.uraian, rkas.nama, { saring: (u) => ikutKategori(u) && (((props.mode === 'tahap' && !props.tahap) || props.mode === 'triwulan') ? u.jumlah > 0 : nilai(u) > 0) }))
const baris = computed(() => barisDatar(pohon.value))
const nilaiInduk = (b) => (props.mode === 'kolom' ? nilaiKolom(b) : props.mode === 'bulan' ? b.bulan[props.bulan - 1] : props.mode === 'triwulan' ? b.jumlah : props.tahap === 1 ? b.tahap1 : props.tahap === 2 ? b.tahap2 : b.jumlah)
const total = computed(() => pohon.value.reduce((s, x) => s + nilaiInduk(x), 0))
// Kolom periode di tabel rincian: Tahap 1–2 (mode tahap, semua tahap) atau Triwulan I–IV (mode triwulan)
const twNilai = (x, q) => (x.bulan || []).slice(q * 3, q * 3 + 3).reduce((a, c) => a + (c || 0), 0)
const kolomP = computed(() => props.mode === 'triwulan' ? ['1', '2', '3', '4'].map((r, q) => ({ j: r, f: (x) => twNilai(x, q) }))
  : props.mode === 'tahap' && !props.tahap ? [{ j: '1', f: (x) => x.tahap1 }, { j: '2', f: (x) => x.tahap2 }] : [])
const totalP = (f) => pohon.value.reduce((s, x) => s + f(x), 0)
const volumeBulan = (u) => { const x = nilai(u) / (u.harga || 1); return Number.isInteger(x) ? x : x.toLocaleString('id-ID', { maximumFractionDigits: 2 }) }

const volBulan = (u, i) => { const x = (u.bulan?.[i] || 0) / (u.harga || 1); return x ? (Number.isInteger(x) ? x : x.toLocaleString('id-ID', { maximumFractionDigits: 2 })) : '' }
const labelKat = computed(() => (props.kategori === 'semua' ? '' : ` — ${KATEGORI[props.kategori]?.panjang || props.kategori}`))
const judul = computed(() => props.mode === 'kolom' ? 'Kertas Kerja RKAS per Bulan' : props.mode === 'bulan' ? 'Rincian Kertas Kerja RKAS per Bulan'
  : props.mode === 'rekap' ? 'Rekapitulasi Rencana Bulanan RKAS' : props.mode === 'triwulan' ? 'Kertas Kerja RKAS per Triwulan' : 'Kertas Kerja RKAS per Tahap')
const sub = computed(() => (props.mode === 'kolom' ? `${NAMA_BULAN[bulanKolom.value[0]]} – ${NAMA_BULAN[bulanKolom.value[bulanKolom.value.length - 1]]} ${rkas.tahun}` : props.mode === 'bulan' ? `${NAMA_BULAN[props.bulan - 1]} ${rkas.tahun}`
  : props.mode === 'rekap' ? `Januari – Desember ${rkas.tahun}` : props.mode === 'triwulan' ? 'Triwulan I – IV' : props.tahap ? `Tahap ${props.tahap === 1 ? 'I (Januari – Juni)' : 'II (Juli – Desember)'}` : 'Tahap I dan II') + labelKat.value)
// Rekap: satu baris per kegiatan (tingkat 3) dengan subtotal SNP
const rekap = computed(() => {
  const out = []
  for (const s of pohon.value) {
    out.push({ jenis: 'snp', kode: s.kode, nama: s.nama, bulan: s.bulan, jumlah: s.jumlah })
    s.anak.forEach((k) => k.anak.forEach((g) => out.push({ jenis: 'keg', kode: g.kode, nama: g.nama, bulan: g.bulan, jumlah: g.jumlah })))
  }
  return out
})
const totalBulan = computed(() => pohon.value.reduce((a, s) => a.map((x, i) => x + s.bulan[i]), Array(12).fill(0)))
const tglDok = computed(() => v.value?.tanggal_dokumen_iso || new Date().toISOString().slice(0, 10))
const ttd = computed(() => (gayaArkas ? {
  // Urutan ARKAS: Komite Sekolah · Kepala Sekolah · Bendahara Sekolah
  kiri: { label: 'Komite Sekolah', pejabat: pejabatPada(pejabat.value, 'ketua_komite', tglDok.value) },
  tengah: { label: 'Kepala Sekolah', pejabat: pejabatPada(pejabat.value, 'kepala_sekolah', tglDok.value) },
  kanan: { label: 'Bendahara Sekolah', pejabat: pejabatPada(pejabat.value, 'bendahara_bosp', tglDok.value) },
} : {
  kiri: { label: 'Kepala Sekolah', pejabat: pejabatPada(pejabat.value, 'kepala_sekolah', tglDok.value) },
  tengah: { label: 'Komite Sekolah', pejabat: pejabatPada(pejabat.value, 'ketua_komite', tglDok.value) },
  kanan: { label: 'Bendahara Sekolah', pejabat: pejabatPada(pejabat.value, 'bendahara_bosp', tglDok.value) },
}))
const judulArkas = computed(() => props.mode === 'bulan' ? 'RINCIAN KERTAS KERJA PERBULAN'
  : `KERTAS KERJA RENCANA KEGIATAN DAN ANGGARAN SEKOLAH (RKAS) PER ${props.mode === 'triwulan' ? 'TRIWULAN' : 'TAHAP'}`)
const periodeArkas = computed(() => props.mode === 'bulan' ? ['Bulan', `${NAMA_BULAN[props.bulan - 1]} ${rkas.tahun}`]
  : props.mode === 'triwulan' ? ['Triwulan', 'I,II,III dan IV'] : ['Tahap', props.tahap ? (props.tahap === 1 ? 'I' : 'II') : 'I dan II'])
const alamatArkas = computed(() => (profil.value?.alamat_arkas || 'Jl Tamangapa Raya 3 No. 35 Makassar, Kec. Manggala'))
const namaBerkas = computed(() => `RKAS ${rkas.tahun} ${v.value?.nama || ''} - ${judul.value} ${sub.value}`.replace(/\s+/g, ' '))
</script>

<template>
  <JendelaCetak :judul="`${judul} · ${sub}`" :nama-berkas="namaBerkas" orientasi="landscape" excel @tutup="emit('tutup')" @excel="emit('excel')">
    <template #alat>
      <button type="button" :class="['tb-ikon', pakaiKop && 'tb-nyala']" :aria-pressed="pakaiKop" :title="pakaiKop ? 'Kop ditampilkan (klik untuk sembunyikan)' : 'Tampilkan kop'" aria-label="Kop surat" @click="pakaiKop = !pakaiKop"><Ikon nama="School" :ukuran="18" /></button>
      <button type="button" :class="['tb-ikon', pakaiTtd && 'tb-nyala']" :aria-pressed="pakaiTtd" :title="pakaiTtd ? 'Tanda tangan ditampilkan (klik untuk sembunyikan)' : 'Tampilkan tanda tangan'" aria-label="Tanda tangan" @click="pakaiTtd = !pakaiTtd"><Ikon nama="PenLine" :ukuran="18" /></button>
    </template>
    <div v-if="profil" class="dok-rkas">
      <KopSurat v-if="pakaiKop" :profil="profil" />
      <!-- Susunan ARKAS -->
      <template v-if="gayaArkas">
        <div class="judul arkas">{{ judulArkas }}</div>
        <div class="sub arkas">TAHUN ANGGARAN : {{ rkas.tahun }}<template v-if="kategori !== 'semua'"> · {{ labelKat.replace(' — ', '') }}</template></div>
        <table class="identitas arkas">
          <tr><td>NPSN</td><td>:</td><td>{{ profil.npsn || '40307324' }}</td></tr>
          <tr><td>Nama Sekolah</td><td>:</td><td>{{ profil.nama_arkas || 'UPT SPF SMP NEGERI 19 MAKASSAR' }}</td></tr>
          <tr><td>Alamat</td><td>:</td><td>{{ alamatArkas }}</td></tr>
          <tr><td>Kabupaten</td><td>:</td><td>Kota {{ profil.kota || 'Makassar' }}</td></tr>
          <tr><td>Provinsi</td><td>:</td><td>Prov. {{ profil.provinsi || 'Sulawesi Selatan' }}</td></tr>
          <tr><td>{{ periodeArkas[0] }}</td><td>:</td><td>{{ periodeArkas[1] }}</td></tr>
          <tr><td>Sumber Dana</td><td>:</td><td>BOSP Reguler</td></tr>
        </table>
        <p class="bagian">A. PENERIMAAN</p>
        <p class="bagian-sub">Sumber Dana :</p>
        <table class="tabel penerimaan">
          <thead><tr><th style="width:2.2cm">No. Kode</th><th>Penerimaan</th><th style="width:4cm">Jumlah</th></tr></thead>
          <tbody>
            <tr><td class="tengah">4.3.1.01.</td><td>BOSP Reguler</td><td class="kanan">{{ n(v?.pagu || 0) }}</td></tr>
            <tr class="tebal"><td colspan="2">Total Penerimaan</td><td class="kanan">{{ n(v?.pagu || 0) }}</td></tr>
          </tbody>
        </table>
        <p class="bagian">B. BELANJA</p>
      </template>
      <template v-else>
      <div class="judul">{{ judul }}</div>
      <div class="sub">Tahun Anggaran {{ rkas.tahun }} · {{ sub }}</div>
      <table class="identitas">
        <tr><td>Nama Sekolah</td><td>:</td><td>{{ profil.nama_arkas || 'UPT SPF SMP NEGERI 19 MAKASSAR' }}</td><td class="kanan">NPSN : {{ profil.npsn || '40307324' }}</td></tr>
        <tr><td>Versi RKAS</td><td>:</td><td>{{ v?.nama }}<template v-if="v?.tanggal_dokumen"> ({{ v.tanggal_dokumen }})</template></td><td class="kanan">Sumber Dana : BOSP Reguler</td></tr>
        <tr><td>Penerimaan</td><td>:</td><td>4.3.1.01. BOSP Reguler — Rp {{ n(v?.pagu || 0) }}</td><td></td></tr>
      </table>
      </template>

      <!-- Kolom bulan (3/6 bulan) -->
      <table v-if="mode === 'kolom'" class="tabel" :class="jumlahBulan > 3 && 'kecil'">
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
            <th rowspan="2" style="width:0.9cm">No.</th>
            <th rowspan="2" style="width:2.6cm">Kode Rekening</th>
            <th rowspan="2" style="width:1.7cm">Kode Program</th>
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
              <td class="kanan">{{ n(nilaiInduk(b)) }}</td>
              <td v-for="p in kolomP" :key="p.j" class="kanan">{{ p.f(b) ? n(p.f(b)) : '-' }}</td>
            </template>
            <template v-else>
              <td>{{ b.kode_rekening }}</td><td>{{ b.kode_kegiatan }}.</td><td>{{ b.uraian }}</td>
              <td class="tengah">{{ kolomP.length ? b.volume.toLocaleString('id-ID') : volumeBulan(b) }}</td>
              <td>{{ b.satuan }}</td><td class="kanan">{{ n(b.harga) }}</td>
              <td class="kanan">{{ n(nilai(b)) }}</td>
              <td v-for="p in kolomP" :key="p.j" class="kanan">{{ p.f(b) ? n(p.f(b)) : '-' }}</td>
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
      <BlokTandaTangan v-if="pakaiTtd" v-bind="ttd" :tanggal="tglDok" tempat="Kec. Manggala" />
    </div>
  </JendelaCetak>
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
.tebal td { font-weight: bold; }
/* Warna baris ala Kertas Kerja ARKAS */
.t1 td { background: #ffd7d7; } .t2 td { background: #d5ffd5; } .t3 td { background: #ffffe1; }
.t1 td, .t2 td, .t3 td { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.tengah { text-align: center; }
.kanan { text-align: right; white-space: nowrap; }
@media print { .tabel th { background: #eee !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; } }
</style>
