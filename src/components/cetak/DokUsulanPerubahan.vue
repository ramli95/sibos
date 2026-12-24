<script setup>
// Surat permohonan persetujuan perubahan/pergeseran anggaran BOS + Telaah (format final SMPN 19, Juli 2026).
// Rekap rincian per SNP atau per komponen BOS (dipilih). F4 tegak, Times New Roman.
import { computed } from 'vue'
import KopSurat from './KopSurat.vue'
import { tanggalPanjang, rupiah } from '@/utils/format'

const props = defineProps({
  profil: { type: Object, required: true },
  u: { type: Object, required: true },
  rekap: { type: Array, required: true }, // [{ kode, nama, sebelum, sesudah }]
  modeRekap: { type: String, default: 'snp' }, // snp | komponen
  jumlahBaris: { type: Number, default: 0 },
  kepsek: Object,
})
const rp = (n) => `${rupiah(n)},00`
const rpKurung = (n) => (n < 0 ? `(${rp(-n)})` : rp(n))
const tot = computed(() => ({ a: props.rekap.reduce((s, x) => s + x.sebelum, 0), b: props.rekap.reduce((s, x) => s + x.sesudah, 0) }))
const selisih = computed(() => tot.value.b - tot.value.a)
const Kata = computed(() => (props.u.jenis === 'perubahan' ? 'Perubahan' : 'Pergeseran'))
const kata = computed(() => Kata.value.toLowerCase())
const nmKepsek = computed(() => (props.kepsek ? [props.kepsek.gelar_depan, props.kepsek.nama].filter(Boolean).join(' ') + (props.kepsek.gelar ? ', ' + props.kepsek.gelar : '') : '……………………'))
const unit = computed(() => props.profil.nama_dokumen || 'UPT SPF SMP Negeri 19 Makassar')
const judulKolom = computed(() => (props.modeRekap === 'komponen' ? 'Komponen BOSP' : 'Standar Pembiayaan'))
const antar = computed(() => (props.modeRekap === 'komponen' ? 'antar-komponen' : 'antar-standar'))
</script>

<template>
  <div class="usul">
    <KopSurat :profil="props.profil" />
    <table class="kepala-surat">
      <tr><td class="l">Nomor</td><td class="t">:</td><td>{{ u.nomor || '……………………' }}</td><td class="kanan">{{ u.kota || 'Makassar' }}, {{ tanggalPanjang(u.tanggal) }}</td></tr>
      <tr><td class="l">Sifat</td><td class="t">:</td><td colspan="2">{{ u.sifat || 'Penting' }}</td></tr>
      <tr><td class="l">Lampiran</td><td class="t">:</td><td colspan="2">{{ u.lampiran || '1 (satu) berkas' }}</td></tr>
      <tr><td class="l">Perihal</td><td class="t">:</td><td colspan="2"><b class="perihal">{{ u.perihal }}</b></td></tr>
    </table>
    <div class="kepada">Yth.<br /><b>{{ u.tujuan }}</b><br />di — {{ u.tempat_tujuan || 'Makassar' }}</div>
    <p style="margin-top: 0.45cm">Dengan hormat,</p>
    <p class="par">{{ u.pembuka }}</p>
    <p class="par">{{ u.alasan_singkat }}<template v-if="selisih === 0"> {{ Kata }} ini bersifat realokasi {{ antar }} sehingga total pagu BOS Reguler tetap, yaitu <b>{{ rp(tot.b) }}.</b></template></p>
    <p class="par">Sebagai bahan pertimbangan, bersama ini kami lampirkan telaah beserta Matriks {{ Kata }} RKAS BOSP yang memuat alasan dan rincian {{ kata }} anggaran dimaksud.</p>
    <p class="par">Demikian permohonan ini kami sampaikan. Atas perhatian dan persetujuan {{ u.sapaan || 'Bapak/Ibu' }}, kami ucapkan terima kasih.</p>
    <table class="ttd"><tr><td /><td>{{ u.kota || 'Makassar' }}, {{ tanggalPanjang(u.tanggal) }}<br />Kepala Sekolah,<div class="ruang" /><b class="u nama-ttd">{{ nmKepsek }}</b><div v-if="kepsek?.nip">NIP. {{ kepsek.nip }}</div></td></tr></table>

    <!-- Lampiran: Telaah -->
    <div class="halaman-baru">
      <div class="tengah tebal besar">TELAAH {{ Kata.toUpperCase() }} ANGGARAN BOS</div>
      <div class="tengah tebal kecil">{{ unit.toUpperCase() }} — TAHUN ANGGARAN {{ u.tahun }}</div>
      <table class="id" style="margin-top: 0.35cm">
        <tr><td>Nomor</td><td>:</td><td>{{ u.nomor || '……………………' }}</td></tr>
        <tr><td>Tanggal</td><td>:</td><td>{{ tanggalPanjang(u.tanggal) }}</td></tr>
        <tr><td>Lampiran</td><td>:</td><td>Telaah dan Matriks {{ Kata }} Anggaran BOS</td></tr>
      </table>
      <ol type="A" class="bab">
        <li><b>Latar Belakang</b><p class="isi">{{ u.latar }}</p></li>
        <li><b>Maksud dan Tujuan</b><p class="isi">{{ u.maksud }}</p><p class="isi">{{ u.tujuan_telaah }}</p></li>
        <li><b>Uraian {{ Kata }} Anggaran</b>
          <p class="isi">Rekapitulasi {{ kata }} anggaran per {{ modeRekap === 'komponen' ? 'komponen BOSP' : 'Standar Pembiayaan' }} adalah sebagai berikut:</p>
          <table class="tabel">
            <thead><tr><th style="width: 0.9cm">No.</th><th>{{ judulKolom }}</th><th style="width: 3.4cm">Sebelum {{ Kata }}</th><th style="width: 3.4cm">Setelah {{ Kata }}</th><th style="width: 3.3cm">Bertambah / (Berkurang)</th></tr></thead>
            <tbody>
              <tr v-for="(x, i) in rekap" :key="x.kode" :class="modeRekap === 'komponen' ? 'baris-komp' : 'baris-snp'">
                <td class="tengah">{{ i + 1 }}</td><td class="kiri">{{ x.nama }}</td>
                <td class="kanan">{{ rp(x.sebelum) }}</td><td class="kanan">{{ rp(x.sesudah) }}</td><td class="kanan">{{ rpKurung(x.sesudah - x.sebelum) }}</td>
              </tr>
              <tr class="total"><td /><td class="kiri">Total Pagu BOS Reguler</td><td class="kanan">{{ rp(tot.a) }}</td><td class="kanan">{{ rp(tot.b) }}</td><td class="kanan">{{ rpKurung(selisih) }}</td></tr>
            </tbody>
          </table>
          <p v-if="selisih === 0" class="isi">Total anggaran sebelum dan setelah {{ kata }} tetap sama, yaitu <b>{{ rp(tot.b) }}</b>, sehingga selisih keseluruhan adalah <b>Rp0,00 (nihil / balance)</b>. Rincian {{ kata }} pada tingkat item selengkapnya tercantum dalam Matriks {{ Kata }} RKAS BOSP yang terlampir ({{ jumlahBaris }} baris item {{ kata }}).</p>
          <p v-else class="isi">Total anggaran berubah dari <b>{{ rp(tot.a) }}</b> menjadi <b>{{ rp(tot.b) }}</b> ({{ selisih > 0 ? 'bertambah' : 'berkurang' }} {{ rp(Math.abs(selisih)) }}). Rincian pada tingkat item tercantum dalam Matriks {{ Kata }} RKAS BOSP yang terlampir ({{ jumlahBaris }} baris item).</p>
        </li>
        <li><b>Alasan {{ Kata }}</b><ol class="sub"><li v-for="(a, i) in u.alasan" :key="i">{{ a }}</li></ol></li>
        <li><b>Dampak {{ Kata }}</b><p class="isi">{{ u.dampak }}</p></li>
        <li><b>Penutup</b><p class="isi">{{ u.penutup }}</p></li>
      </ol>
      <div class="ttd-kanan"><div>{{ u.kota || 'Makassar' }}, {{ tanggalPanjang(u.tanggal) }}<br />Kepala {{ unit }},<div class="ruang" /><b class="u nama-ttd">{{ nmKepsek }}</b><div v-if="kepsek?.nip">NIP. {{ kepsek.nip }}</div></div></div>
    </div>
  </div>
</template>

<style scoped>
ol { list-style: decimal; } ol[type='A' s] { list-style: upper-alpha; } ol > li { display: list-item; }
.usul { color: #000; text-align: justify; }
.tengah { text-align: center; } .tebal { font-weight: bold; } .besar { font-size: 1.1em; } .kecil { font-size: 0.9em; }
.kepala-surat { width: 100%; border-collapse: collapse; margin-top: 0.3cm; }
.kepala-surat td { padding: 0 4px 0 0; vertical-align: top; } .kepala-surat .l { width: 2.3cm; } .kepala-surat .t { width: 0.4cm; }
.kepala-surat .kanan { text-align: right; white-space: nowrap; }
.perihal { display: inline-block; max-width: 9.5cm; text-align: left; }
.kepada { margin: 0.5cm 0 0.2cm; }
.par { text-indent: 1cm; margin: 0.15cm 0; }
.ttd { width: 100%; margin-top: 0.5cm; border-collapse: collapse; page-break-inside: avoid; }
.ttd td { vertical-align: top; } .ttd td:first-child { width: 52%; }
/* blok menempel di kanan, baris kota/jabatan/nama/NIP mulai dari garis yang sama */
.ttd-kanan { margin-top: 0.5cm; text-align: right; page-break-inside: avoid; break-inside: avoid; }
.ttd-kanan > div { display: inline-block; text-align: left; }
.ruang { height: 2.2cm; } .u { text-decoration: underline; }
.halaman-baru { break-before: page; page-break-before: always; }
.id { border-collapse: collapse; } .id td { padding: 0 5px 0 0; vertical-align: top; } .id td:first-child { width: 2.4cm; }
.bab { padding-left: 0.6cm; margin-top: 0.3cm; } .bab > li { margin-bottom: 0.2cm; }
.isi { margin: 0.05cm 0 0.1cm; }
.sub { padding-left: 0.6cm; margin: 0.05cm 0; }
.tabel { width: 100%; border-collapse: collapse; margin: 0.15cm 0; font-size: 0.95em; }
.tabel th, .tabel td { border: 1px solid #000; padding: 2px 5px; vertical-align: top; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.tabel th { text-align: center; font-weight: bold; background: #f2f2f2; }
.kanan { text-align: right; white-space: nowrap; }
.kiri { text-align: left; }
.baris-snp td { background: #fff4f4; } .baris-komp td { background: #f3fff3; }
.total td { font-weight: bold; background: #e6ecf5; }
</style>
