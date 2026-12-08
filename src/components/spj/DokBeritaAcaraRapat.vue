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
// Agenda: beberapa agenda dinomori 1, 2, …; satu agenda tanpa nomor (data lama: teks per baris)
const agenda = computed(() => (Array.isArray(ba.value.agenda_daftar) ? ba.value.agenda_daftar : String(ba.value.agenda || '').split(/\r?\n/)).map((x) => String(x).trim()).filter(Boolean))
// Tanda tangan: Mengetahui Kepala Sekolah · Pimpinan Rapat · Notulis (pimpinan kosong = Kepala Sekolah memimpin)
const kolomTtd = computed(() => {
  const tanggal = `${props.k.sekolah.kota}, ${tanggalPanjang(tgl.value)}`
  const notulis = { atas: 'Notulis,', jabatan: '', nama: ba.value.notulis || '', nip: ba.value.notulis_nip || '' }
  if (!ba.value.pimpinan) return [{ atas: 'Pimpinan Rapat,', ...ks.value }, { tanggal, ...notulis }]
  return [{ atas: 'Mengetahui,', ...ks.value }, { atas: 'Pimpinan Rapat,', jabatan: pimpinan.value.jabatan, nama: pimpinan.value.nama, nip: pimpinan.value.nip }, { tanggal, ...notulis }]
})
</script>

<template>
  <KopSurat :profil="profil" />
  <div class="judul">Berita Acara Rapat</div>
  <div class="nomor">{{ ba.nomor ? `Nomor : ${ba.nomor}` : '&nbsp;' }}</div>
  <p class="rata" style="margin-top: 0.3cm; text-indent: 1cm; line-height: 1.5">
    Pada hari ini {{ tanggalKata(tgl) }}, bertempat di {{ b.tempat || k.sekolah.nama }}, telah dilaksanakan <b>{{ b.nama_pekerjaan }}</b>
    <template v-if="ba.waktu"> pukul {{ ba.waktu }}</template>, dipimpin oleh {{ pimpinanTeks }} dan dihadiri oleh peserta sebagaimana tercantum dalam daftar hadir terlampir.
  </p>
  <table v-if="agenda.length" class="isian" style="margin-top: 0.2cm">
    <tr><td class="lb">Agenda rapat</td><td class="tt">:</td>
      <td><template v-if="agenda.length === 1">{{ agenda[0] }}</template>
        <table v-else class="daftar-agenda"><tr v-for="(a, i) in agenda" :key="i"><td class="no">{{ i + 1 }}.</td><td>{{ a }}</td></tr></table></td></tr>
  </table>
  <p class="tebal" style="margin-top: 0.3cm">Hasil rapat / kesepakatan:</p>
  <div class="kotak teks-kaya" style="min-height: 9cm" v-html="hasil" />
  <p class="rata" style="margin-top: 0.3cm">Demikian berita acara ini dibuat dengan sebenarnya untuk dipergunakan sebagaimana mestinya.</p>
  <TtdKolom :gambar="k.pakaiGambar" :kolom="kolomTtd" />
</template>

<style scoped>
.rata { text-align: justify; } .tebal { font-weight: bold; }
.daftar-agenda { border-collapse: collapse; } .daftar-agenda td { padding: 0; vertical-align: top; } .daftar-agenda .no { width: 0.6cm; }
</style>
