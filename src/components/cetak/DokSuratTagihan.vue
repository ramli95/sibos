<script setup>
import { kotaTtd } from '@/services/cetak'
// Surat Pemberitahuan Tagihan Iuran (Kas Lain & Iuran) — satu surat per orang, F4 tegak, Times New Roman.
// Memuat rincian tagihan yang belum lunas dari beberapa pos sekaligus, cara pembayaran, dan tanda tangan pengelola.
import KopSurat from './KopSurat.vue'
import { rupiah, tanggalPanjang, terbilang } from '@/utils/format'
import { formatNip } from '@/utils/validasi'

const props = defineProps({
  profil: { type: Object, required: true },
  s: { type: Object, required: true }, // { nomor, tanggal, kepada, rincian:[{pos, periode, tagihan, dibayar, sisa}], bayar:{tunai, rekening}, pengelola:{nama,nip,jabatan}, mengetahui }
  kepsek: Object,
})
const total = (k) => props.s.rincian.reduce((a, x) => a + (Number(x[k]) || 0), 0)
const nm = (p) => (p ? p.nama + (p.gelar ? ', ' + p.gelar : '') : '……………………………')
</script>

<template>
  <div class="st">
    <KopSurat :profil="props.profil" />
    <table class="kepala">
      <tr><td class="k">Nomor</td><td class="t">:</td><td>{{ props.s.nomor || '……………………' }}</td><td class="tg">{{ kotaTtd }}, {{ tanggalPanjang(props.s.tanggal) }}</td></tr>
      <tr><td class="k">Lampiran</td><td class="t">:</td><td>-</td><td /></tr>
      <tr><td class="k">Perihal</td><td class="t">:</td><td><b>Pemberitahuan Tagihan Iuran</b></td><td /></tr>
    </table>
    <div class="kepada">Kepada Yth.<br /><b>{{ props.s.kepada }}</b><br />di-<br /><span style="margin-left: 1cm">Tempat</span></div>
    <p>Dengan hormat,</p>
    <p class="rata menjorok">Bersama ini kami sampaikan rincian iuran/kewajiban Bapak/Ibu yang tercatat <b>belum lunas</b> sampai dengan tanggal {{ tanggalPanjang(props.s.tanggal) }}, sebagai berikut:</p>
    <table class="tbl">
      <thead><tr><th style="width: 0.9cm">No</th><th>Jenis Iuran</th><th style="width: 3.2cm">Periode</th><th style="width: 2.8cm">Tagihan (Rp)</th><th style="width: 2.8cm">Dibayar (Rp)</th><th style="width: 2.8cm">Sisa (Rp)</th></tr></thead>
      <tbody>
        <tr v-for="(x, i) in props.s.rincian" :key="i"><td class="c">{{ i + 1 }}</td><td>{{ x.pos }}</td><td class="c">{{ x.periode }}</td><td class="r">{{ rupiah(x.tagihan, { tanpaRp: true }) }}</td><td class="r">{{ rupiah(x.dibayar, { tanpaRp: true }) }}</td><td class="r">{{ rupiah(x.sisa, { tanpaRp: true }) }}</td></tr>
        <tr class="jml"><td colspan="3" class="c">JUMLAH</td><td class="r">{{ rupiah(total('tagihan'), { tanpaRp: true }) }}</td><td class="r">{{ rupiah(total('dibayar'), { tanpaRp: true }) }}</td><td class="r">{{ rupiah(total('sisa'), { tanpaRp: true }) }}</td></tr>
      </tbody>
    </table>
    <p class="terbilang">Terbilang: <i>{{ terbilang(total('sisa')) }}</i></p>
    <p class="rata menjorok">Pembayaran dapat dilakukan secara bertahap atau sekaligus<template v-if="props.s.bayar?.tunai">, secara tunai kepada {{ props.s.bayar.tunai }}</template><template v-if="props.s.bayar?.rekening">{{ props.s.bayar?.tunai ? ',' : '' }} atau melalui transfer ke rekening <b>{{ props.s.bayar.rekening }}</b></template>. Setiap pembayaran akan diberikan kwitansi. Apabila Bapak/Ibu telah melakukan pembayaran, mohon surat ini diabaikan.</p>
    <p class="rata menjorok">Demikian pemberitahuan ini kami sampaikan. Atas perhatian dan kerja sama Bapak/Ibu, kami ucapkan terima kasih.</p>
    <table class="ttd">
      <tr>
        <td><template v-if="props.s.mengetahui">Mengetahui,<br />Kepala Sekolah,<div class="ruang" /><b class="u">{{ nm(props.kepsek) }}</b><br />NIP. {{ props.kepsek?.nip ? formatNip(props.kepsek.nip) : '……………………' }}</template></td>
        <td>{{ props.s.pengelola?.jabatan || 'Pengelola Kas' }},<div class="ruang" /><b class="u">{{ nm(props.s.pengelola) }}</b><template v-if="props.s.pengelola?.nip"><br />NIP. {{ formatNip(props.s.pengelola.nip) }}</template></td>
      </tr>
    </table>
  </div>
</template>

<style scoped>
.st { color: #000; font-size: 12pt; line-height: 1.4; }
.kepala { width: 100%; margin-top: 0.4cm; border-collapse: collapse; } .kepala td { vertical-align: top; padding: 1px 3px; } .kepala .k { width: 2.2cm; } .t { width: 0.4cm; } .kepala .tg { text-align: right; white-space: nowrap; }
.kepada { margin: 0.4cm 0 0.3cm; }
.rata { text-align: justify; } .menjorok { text-indent: 1.25cm; margin: 0.2cm 0; }
.tbl { width: 100%; border-collapse: collapse; margin: 0.2cm 0; font-size: 11pt; } .tbl th, .tbl td { border: 1px solid #000; padding: 3px 5px; } .tbl th { font-weight: bold; text-align: center; }
.c { text-align: center; } .r { text-align: right; white-space: nowrap; } .jml td { font-weight: bold; }
.terbilang { font-size: 11pt; }
.ttd { width: 100%; margin-top: 0.5cm; border-collapse: collapse; page-break-inside: avoid; } .ttd td { width: 50%; vertical-align: top; padding-left: 1cm; }
.ruang { height: 2.2cm; } .u { text-decoration: underline; }
</style>
