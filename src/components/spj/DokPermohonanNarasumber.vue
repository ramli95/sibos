<script setup>
// Surat Permohonan Narasumber dari Kepala Sekolah — bisa beberapa surat (satu per narasumber, prop s)
import { computed } from 'vue'
import { htmlAman } from '@/utils/teksKaya'
import { hariTanggal } from '@/utils/suratDinas'
import KopSurat from '@/components/cetak/KopSurat.vue'
import KepalaSuratDinas from './KepalaSuratDinas.vue'
import TtdKolom from './TtdKolom.vue'
const props = defineProps({ b: Object, k: Object, profil: Object, s: Object })
const s = computed(() => props.s || props.b.pendukung?.permohonan_narasumber || {})
const surat = computed(() => ({ ...s.value, perihal: `Permohonan sebagai ${s.value.peran || 'Narasumber'}`, kepada: [s.value.narasumber || 'Bapak/Ibu ……………', s.value.instansi, 'di-', 'Tempat'] }))
</script>

<template>
  <KopSurat :profil="profil" />
  <KepalaSuratDinas :s="surat" :kota="k.sekolah.kota" />
  <p>Dengan hormat,</p>
  <p style="text-align: justify; text-indent: 1cm">Dalam rangka pelaksanaan <b>{{ s.kegiatan || b.nama_pekerjaan }}</b> di {{ k.sekolah.nama }}, dengan ini kami memohon kesediaan Bapak/Ibu untuk menjadi <b>{{ s.peran || 'Narasumber' }}</b><template v-if="s.materi"> dengan materi <b>"{{ s.materi }}"</b></template> yang akan dilaksanakan pada:</p>
  <table class="isian" style="margin-left: 1cm">
    <tr><td class="lb" style="width: 3.2cm">Hari/Tanggal</td><td class="tt">:</td><td>{{ hariTanggal(s.tanggal_mulai, s.tanggal_selesai) }}</td></tr>
    <tr><td class="lb">Waktu</td><td class="tt">:</td><td>{{ s.waktu || '-' }}</td></tr>
    <tr><td class="lb">Tempat</td><td class="tt">:</td><td>{{ s.tempat || k.sekolah.nama }}</td></tr>
  </table>
  <div v-if="s.isi" class="teks-kaya" style="margin: 0.2cm 0; text-align: justify" v-html="htmlAman(s.isi)" />
  <div class="teks-kaya" style="text-align: justify; text-indent: 1cm" v-html="htmlAman(s.penutup || 'Demikian permohonan ini kami sampaikan. Atas perhatian dan kesediaan Bapak/Ibu, kami ucapkan terima kasih.')" />
  <TtdKolom :gambar="k.pakaiGambar" :kolom="[{}, { atas: '', ...k.ks(s.tanggal) }]" />
</template>
