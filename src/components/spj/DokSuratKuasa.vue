<script setup>
// Surat Kuasa Perantara: Bendahara BOSP (pemberi kuasa) menguasakan kepada perantara untuk menerima transfer dana
// BOSP dan menyerahkannya kepada rekanan / para penerima, diketahui Kepala Sekolah. Alur: CMS bank → perantara → penerima.
import { computed } from 'vue'
import { rupiah, terbilang, tanggalPanjang } from '@/utils/format'
import { formatNip } from '@/utils/validasi'
import { biayaKirim } from '@/utils/belanja'
import KopSurat from '@/components/cetak/KopSurat.vue'
import TtdKolom from './TtdKolom.vue'
const props = defineProps({ b: Object, k: Object, profil: Object })
const tgl = computed(() => props.b.tgl_lunas || props.b.tgl_kwitansi || props.b.tgl_terima || props.b.tgl_pesanan)
// Isian popup "Atur Surat Kuasa" (b.surat_kuasa) menimpa data otomatis: pemberi = Bendahara, penerima = perantara
const sk = computed(() => props.b.surat_kuasa || {})
const isi = (o) => Object.fromEntries(Object.entries(o || {}).filter(([, v]) => v !== '' && v != null))
const bdh = computed(() => ({ ...props.k.bendahara(tgl.value), ...isi(sk.value.pemberi) }))
const pt = computed(() => ({ ...(props.k.perantara || {}), ...isi(sk.value.penerima) }))
const honor = computed(() => props.b.jenis === 'honor')
// Nilai yang ditransfer ke perantara: honor = jumlah diterima (setelah pajak); belanja = nilai transaksi + ongkir sekolah
const nilai = computed(() => honor.value ? (props.b.penerima || []).reduce((s, p) => s + (Number(p.diterima ?? p.bruto) || 0), 0) : (props.b.total || 0) + biayaKirim(props.b))
const kepada = computed(() => honor.value ? `para penerima sebagaimana tercantum dalam daftar penerimaan (${(props.b.penerima || []).length} orang)` : props.k.penyedia.usaha || props.k.penyedia.nama || 'penyedia barang/jasa')
</script>

<template>
  <KopSurat :profil="profil" />
  <div class="judul">Surat Kuasa</div>
  <div class="nomor">Nomor: {{ sk.nomor || b.nomor?.surat_kuasa || '……………' }}</div>
  <p style="margin-top: 0.3cm">Yang bertanda tangan di bawah ini:</p>
  <table class="isian" style="margin-left: 0.5cm">
    <tr><td class="lb" style="width: 3.4cm">Nama</td><td class="tt">:</td><td><b>{{ bdh.nama }}</b></td></tr>
    <tr v-if="bdh.nip"><td class="lb">NIP</td><td class="tt">:</td><td>{{ formatNip(bdh.nip) }}</td></tr>
    <tr><td class="lb">Jabatan</td><td class="tt">:</td><td>{{ bdh.jabatan || `Bendahara BOSP ${k.sekolah.nama}` }}</td></tr>
  </table>
  <p>selanjutnya disebut <b>PEMBERI KUASA</b>, dengan ini memberi kuasa kepada:</p>
  <table class="isian" style="margin-left: 0.5cm">
    <tr><td class="lb" style="width: 3.4cm">Nama</td><td class="tt">:</td><td><b>{{ pt.nama }}</b></td></tr>
    <tr v-if="pt.nip"><td class="lb">NIP</td><td class="tt">:</td><td>{{ formatNip(pt.nip) }}</td></tr>
    <tr><td class="lb">Jabatan</td><td class="tt">:</td><td>{{ pt.jabatan || '-' }}</td></tr>
    <tr v-if="pt.peran"><td class="lb">Selaku</td><td class="tt">:</td><td>{{ pt.peran }}</td></tr>
    <tr v-if="pt.no_rekening"><td class="lb">Rekening</td><td class="tt">:</td><td>{{ pt.bank }} {{ pt.no_rekening }}</td></tr>
  </table>
  <p>selanjutnya disebut <b>PENERIMA KUASA</b>.</p>
  <p class="rata" style="text-indent: 1cm; line-height: 1.5">
    Untuk menerima transfer dana BOSP sebesar <b>Rp {{ rupiah(nilai, { tanpaRp: true }) }},-</b> (<i>{{ terbilang(nilai) }}</i>)
    dan menyerahkan/membayarkannya kepada <b>{{ kepada }}</b> untuk pembayaran <b>{{ b.nama_pekerjaan }}</b>, serta meminta tanda tangan
    penerima pada bukti penerimaan dan menyerahkan bukti pembayaran asli kepada Pemberi Kuasa sebagai kelengkapan Surat Pertanggungjawaban (SPJ).
  </p>
  <p class="rata" style="text-indent: 1cm">Demikian surat kuasa ini dibuat untuk dipergunakan sebagaimana mestinya.</p>
  <TtdKolom :gambar="k.pakaiGambar" :kolom="[
    { atas: 'Penerima Kuasa,', jabatan: '', nama: pt.nama, nip: pt.nip },
    { tanggal: `${k.sekolah.kota}, ${tanggalPanjang(tgl)}`, atas: 'Pemberi Kuasa,', ...bdh, jabatan: '', meterai: true },
  ]" />
  <TtdKolom :gambar="k.pakaiGambar" style="margin-top: 0.3cm" :kolom="[{}, { atas: 'Mengetahui,', ...k.ks(tgl) }, {}]" />
</template>

<style scoped>
.rata { text-align: justify; }
</style>
