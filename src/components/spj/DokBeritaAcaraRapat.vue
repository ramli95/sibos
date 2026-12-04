<script setup>
// Berita Acara Rapat — pelengkap SPJ rapat (konsumsi/uang rapat): waktu, tempat, agenda, pimpinan, hasil rapat.
import { computed } from 'vue'
import { tanggalPanjang, tanggalKata } from '@/utils/format'
import { htmlAman } from '@/utils/teksKaya'
import KopSurat from '@/components/cetak/KopSurat.vue'
import TtdKolom from './TtdKolom.vue'
const props = defineProps({ b: Object, k: Object, profil: Object })
const tgl = computed(() => props.b.tgl_kegiatan || props.b.tgl_terima || props.b.tgl_pesanan)
const ba = computed(() => props.b.ba_rapat || {})
const ks = computed(() => props.k.ks(tgl.value))
// Pimpinan rapat: pegawai/non pegawai yang ditunjuk (jabatan ikut tercetak); kosong = Kepala Sekolah
const pimpinan = computed(() => ba.value.pimpinan ? { nama: ba.value.pimpinan, jabatan: ba.value.pimpinan_jabatan || '', nip: ba.value.pimpinan_nip || '' } : { ...ks.value, jabatan: 'Kepala Sekolah' })
const pimpinanTeks = computed(() => pimpinan.value.nama + (pimpinan.value.jabatan ? ` (${pimpinan.value.jabatan})` : ''))
const hasil = computed(() => htmlAman(ba.value.hasil || props.b.notulen || ''))
</script>

<template>
  <KopSurat :profil="profil" />
  <div class="judul">Berita Acara Rapat</div>
  <div class="nomor">{{ ba.nomor ? `Nomor : ${ba.nomor}` : '&nbsp;' }}</div>
  <p class="rata" style="margin-top: 0.3cm; text-indent: 1cm; line-height: 1.5">
    Pada hari ini {{ tanggalKata(tgl) }}, bertempat di {{ b.tempat || k.sekolah.nama }}, telah dilaksanakan <b>{{ b.nama_pekerjaan }}</b>
    <template v-if="ba.waktu"> pukul {{ ba.waktu }}</template>, dipimpin oleh {{ pimpinanTeks }} dan dihadiri oleh peserta sebagaimana tercantum dalam daftar hadir terlampir.
  </p>
  <table v-if="ba.agenda" class="isian" style="margin-top: 0.2cm">
    <tr><td class="lb">Agenda rapat</td><td class="tt">:</td><td style="white-space: pre-line">{{ ba.agenda }}</td></tr>
  </table>
  <p class="tebal" style="margin-top: 0.3cm">Hasil rapat / kesepakatan:</p>
  <div class="kotak teks-kaya" style="min-height: 9cm" v-html="hasil" />
  <p class="rata" style="margin-top: 0.3cm">Demikian berita acara ini dibuat dengan sebenarnya untuk dipergunakan sebagaimana mestinya.</p>
  <TtdKolom :gambar="k.pakaiGambar" :kolom="[{ atas: 'Notulis,', jabatan: '', nama: ba.notulis || '', nip: ba.notulis_nip || '' }, { tanggal: `${k.sekolah.kota}, ${tanggalPanjang(tgl)}`, atas: 'Pimpinan Rapat,', ...(ba.pimpinan ? { jabatan: '', nama: pimpinan.nama, nip: pimpinan.nip } : ks) }]" />
</template>

<style scoped>
.rata { text-align: justify; } .tebal { font-weight: bold; }
</style>
