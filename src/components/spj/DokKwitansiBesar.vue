<script setup>
// Kwitansi besar (sampul SPJ): memakai Nomor Buku Kas (BNU ARKAS), kode kegiatan & rekening.
// grup.baris: transaksi yang berbagi BNU yang sama (digabung dalam satu kwitansi).
import { computed } from 'vue'
import { rupiah, terbilang, tanggalPanjang } from '@/utils/format'
import TtdKolom from './TtdKolom.vue'
import { NAMA_KODE_ARKAS, KOMPONEN_ARKAS } from '@/config/kodeArkas'
import { teksSumberDana, penerimaKwitansi, namaSumberDana, tahapTransaksi, snpKomponen } from '@/utils/belanja'

const props = defineProps({
  b: { type: Object, required: true }, k: { type: Object, required: true },
  grup: { type: Object, required: true }, // { bnu, baris: [{ uraian, kode_kegiatan, kode_rekening, jumlah }], pajak: [] }
  namaKeg: { type: Function, default: () => '' }, namaRek: { type: Function, default: () => '' }, tahun: Number,
})
// Biaya admin transfer ikut dijumlah di kwitansi besar (terbayar sekali saat transfer CMS)
const admin = computed(() => props.grup.admin || 0)
const ongkir = computed(() => props.grup.ongkir || 0)
const total = computed(() => props.grup.baris.reduce((s, x) => s + x.jumlah, 0) + ongkir.value + admin.value)
// Satu transaksi = satu nama pekerjaan; BNU gabungan beberapa transaksi = daftar nama
const namaBayar = computed(() => [...new Set(props.grup.baris.map((x) => x.uraian).filter(Boolean))])
const kodeKeg = computed(() => [...new Set(props.grup.baris.map((x) => x.kode_kegiatan))].filter(Boolean))
const kodeRek = computed(() => [...new Set(props.grup.baris.map((x) => x.kode_rekening))].filter(Boolean))
const tgl = computed(() => props.b.tgl_kwitansi || props.b.tgl_lunas || props.b.tgl_terima || props.b.tgl_kegiatan)
const honor = computed(() => props.b.jenis === 'honor')
const penerima = computed(() => {
  if (props.k.perantara) return { jabatan: 'Yang menerima,', nama: props.k.perantara.nama, nip: props.k.perantara.nip, sub: props.k.perantara.nip ? '' : props.k.perantara.jabatan }
  if (!honor.value) return { jabatan: 'Yang menerima,', nama: props.k.penyedia.nama, sub: props.k.penyedia.usaha }
  const x = penerimaKwitansi(props.b)
  return { jabatan: 'Yang menerima,', nama: x.nama, nip: x.sub ? '' : x.nip, sub: x.sub }
})
const sk = computed(() => snpKomponen(props.b, kodeKeg.value.filter(Boolean).length ? kodeKeg.value : null))
const snpTeks = computed(() => sk.value.snp.split('; ').filter(Boolean))
const komponenTeks = computed(() => sk.value.komponen.split('; ').filter(Boolean))
const pajak = computed(() => (props.grup.pajak || []).filter((p) => p.nilai))
const r = (n) => rupiah(n, { tanpaRp: true })
</script>

<template>
  <div class="kwitansi">
    <table style="width: 100%; border-collapse: collapse">
      <tr>
        <td style="vertical-align: top; width: 52%" class="tebal kecil">
          PEMERINTAH KOTA MAKASSAR<br />DINAS PENDIDIKAN<br />{{ k.sekolah.nama.toUpperCase() }}
        </td>
        <td style="vertical-align: top">
          <table class="isian kecil" style="margin-left: auto">
            <tr><td class="lb">Tahun Anggaran</td><td class="tt">:</td><td>{{ tahun || b.tahun }}</td></tr>
            <tr><td class="lb">Nomor Buku Kas</td><td class="tt">:</td><td class="tebal">{{ grup.bnu || '……………' }}</td></tr>
            <tr><td class="lb">Kode Kegiatan</td><td class="tt">:</td><td><div v-for="x in kodeKeg" :key="x">{{ x }}</div></td></tr>
            <tr><td class="lb">Kode Rekening</td><td class="tt">:</td><td><div v-for="x in kodeRek" :key="x">{{ x }}</div></td></tr>
            <tr><td class="lb">Sumber Dana</td><td class="tt">:</td><td>{{ namaSumberDana(b.sumber_dana) }} · Tahap {{ tahapTransaksi(b) }}</td></tr>
          </table>
        </td>
      </tr>
    </table>
    <div class="judul polos" style="font-size: 1.6em; letter-spacing: 0.35em; margin: 0.35cm 0 0.3cm">KWITANSI</div>
    <table class="isian" style="width: 100%">
      <tr><td class="lb" style="width: 3.6cm">Sudah terima dari</td><td class="tt">:</td><td>Bendahara BOSP {{ k.sekolah.nama }}</td></tr>
      <tr><td class="lb">Uang sebanyak</td><td class="tt">:</td><td><div class="kotak-ganda tebal miring">{{ terbilang(total) }}</div></td></tr>
      <tr><td class="lb">Untuk pembayaran</td><td class="tt">:</td>
        <td>
          <template v-if="namaBayar.length > 1"><template v-for="(t, i) in namaBayar" :key="i">{{ i + 1 }}. {{ t }}<br /></template></template>
          <template v-else>{{ b.uraian_pembayaran || `Pembayaran ${b.nama_pekerjaan}` }}<template v-if="!honor && b.rekanan?.nama_usaha"> pada {{ b.rekanan.nama_usaha }}</template><template v-if="k.perantara"> (dibayarkan melalui {{ k.perantara.nama }})</template></template>
          <template v-if="ongkir"><br />Termasuk biaya pengiriman Rp {{ r(ongkir) }},-</template>
          <template v-if="admin"><br />Termasuk biaya admin transfer bank Rp {{ r(admin) }},-</template>
        </td>
      </tr>
      <!-- Beberapa kegiatan/rekening/SNP/komponen ditulis berbaris -->
      <tr><td class="lb">Kegiatan</td><td class="tt">:</td><td><div v-for="x in kodeKeg" :key="x">{{ `${x} ${namaKeg(x)}`.trim() }}</div></td></tr>
      <tr><td class="lb">Rekening Belanja</td><td class="tt">:</td><td><div v-for="x in kodeRek" :key="x">{{ `${x} ${namaRek(x)}`.trim() }}</div></td></tr>
      <tr><td class="lb">Standar (SNP)</td><td class="tt">:</td><td><div v-for="x in snpTeks" :key="x">{{ x }}</div><template v-if="!snpTeks.length">—</template></td></tr>
      <tr><td class="lb">Komponen BOSP</td><td class="tt">:</td><td><div v-for="x in komponenTeks" :key="x">{{ x }}</div><template v-if="!komponenTeks.length">—</template></td></tr>
      <tr><td class="lb">Sumber Dana</td><td class="tt">:</td><td>{{ teksSumberDana(b) }}</td></tr>
    </table>
    <table style="width: 100%; margin-top: 0.3cm; border-collapse: collapse">
      <tr>
        <td style="vertical-align: middle; width: 45%"><span class="kotak-ganda tebal" style="font-size: 1.25em; display: inline-block">Rp {{ r(total) }},-</span></td>
        <td style="vertical-align: top" class="kecil">
          <template v-if="pajak.length">
            <div class="tebal">Pajak:</div>
            <div v-for="p in pajak" :key="p.jenis">{{ p.jenis }}<template v-if="p.tarif"> ({{ String(p.tarif).replace('.', ',') }}%)</template> : Rp {{ r(p.nilai) }}</div>
          </template>
        </td>
      </tr>
    </table>
    <TtdKolom :gambar="k.pakaiGambar" :kolom="[
      { atas: 'Setuju dibayar,', ...k.ks(tgl) },
      { atas: `Lunas dibayar tgl. ${tanggalPanjang(b.tgl_lunas || tgl)}`, ...k.bendahara(tgl) },
      { tanggal: `${k.sekolah.kota}, ${tanggalPanjang(tgl)}`, atas: penerima.jabatan, jabatan: penerima.sub, nama: penerima.nama, nip: penerima.nip, meterai: !honor && total > 5000000 },
    ]" />
  </div>
</template>
