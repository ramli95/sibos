<script setup>
// Surat Undangan — mengikuti format sekolah (Nomor/Lamp/Perihal, Kepada Yth, salam, Hari-Tanggal/Waktu/Tempat/Agenda).
import KopSurat from './KopSurat.vue'
import TtdKepsek from './TtdKepsek.vue'
import { hariTanggal } from '@/utils/suratDinas'
import { htmlAman } from '@/utils/teksKaya'
import { SALAM_UNDANGAN as SU } from '@/utils/dokPendukung'

const props = defineProps({ profil: { type: Object, required: true }, s: { type: Object, required: true }, kepsek: Object })
</script>

<template>
  <div class="und">
    <KopSurat :profil="props.profil" />
    <table class="kepala">
      <tr><td class="k">Nomor</td><td class="t">:</td><td>{{ props.s.nomor || '421/      /UPT.SPF.SMPN.19/…/' + String(props.s.tanggal || '').slice(0, 4) }}</td></tr>
      <tr><td class="k">Lamp</td><td class="t">:</td><td>{{ props.s.lampiran || '-' }}</td></tr>
      <tr><td class="k">Perihal</td><td class="t">:</td><td class="tebal">{{ props.s.perihal }}</td></tr>
    </table>
    <div class="kepada">
      <div>Kepada Yth:</div>
      <div v-for="(k, i) in props.s.kepada" :key="i">{{ k }}</div>
      <div>Di-</div>
      <div class="tempat">Tempat</div>
    </div>
    <p v-if="props.s.salam && (props.s.salam_pembuka ?? SU.salam_pembuka)" class="salam">{{ props.s.salam_pembuka ?? SU.salam_pembuka }}</p>
    <p class="rata menjorok">
      <template v-if="props.s.salam && (props.s.kalimat_pembuka ?? SU.kalimat_pembuka)">{{ (props.s.kalimat_pembuka ?? SU.kalimat_pembuka) + ' ' }}</template>
      <template v-if="props.s.rangka">Dalam rangka {{ props.s.rangka }}, k</template><template v-else>K</template>ami mengundang Bapak/Ibu untuk menghadiri <b>{{ props.s.acara }}</b>, yang Insya Allah akan dilaksanakan pada:
    </p>
    <table class="rinci">
      <tr><td class="k">Hari, Tanggal</td><td class="t">:</td><td>{{ hariTanggal(props.s.tanggal_mulai, props.s.tanggal_selesai) }}</td></tr>
      <tr><td class="k">Waktu</td><td class="t">:</td><td>{{ props.s.waktu || '-' }}</td></tr>
      <tr><td class="k">Tempat</td><td class="t">:</td><td>{{ props.s.tempat || '-' }}</td></tr>
      <tr v-if="(props.s.agenda || []).filter(Boolean).length"><td class="k">Agenda</td><td class="t">:</td>
        <td><template v-if="props.s.agenda.filter(Boolean).length === 1">{{ props.s.agenda.filter(Boolean)[0] }}</template>
          <ol v-else class="daftar"><li v-for="(a, i) in props.s.agenda.filter(Boolean)" :key="i">{{ a }}</li></ol></td></tr>
    </table>
    <div v-if="props.s.catatan" class="catatan"><b>Catatan:</b><div class="teks-kaya" v-html="htmlAman(props.s.catatan)" /></div>
    <p class="rata menjorok">{{ props.s.kalimat_penutup ?? SU.kalimat_penutup }}</p>
    <p v-if="props.s.salam && (props.s.salam_penutup ?? SU.salam_penutup)" class="salam">{{ props.s.salam_penutup ?? SU.salam_penutup }}</p>
    <TtdKepsek :profil="props.profil" :kepsek="props.kepsek" :tanggal="props.s.tanggal" :kota="props.s.kota || 'Makassar'" jabatan="Kepala Sekolah" />
  </div>
</template>

<style scoped>
.und { color: #000; font-size: 12pt; line-height: 1.4; }
.tebal { font-weight: bold; } .rata { text-align: justify; } .menjorok { text-indent: 1.25cm; margin: 0.25cm 0; }
.kepala { margin-top: 0.5cm; border-collapse: collapse; } .kepala td, .rinci td { vertical-align: top; padding: 1px 3px; }
.kepala .k { width: 2cm; } .t { width: 0.4cm; }
.kepada { margin: 0.5cm 0 0.4cm; } .tempat { margin-left: 1cm; text-decoration: underline; }
.salam { text-align: center; font-style: italic; margin: 0.3cm 0; }
.rinci { margin-left: 1.25cm; border-collapse: collapse; } .rinci .k { width: 3.4cm; }
.daftar { margin: 0; padding-left: 1.1em; list-style: decimal; }
.catatan { margin: 0.25cm 0 0 1.25cm; font-size: 11pt; }
</style>
