<script setup>
// Satu pajak di Status Pajak: jenis, nilai, status (merah belum, hijau sudah, biru SIPLah), tanggal, dan NTPN.
import { computed } from 'vue'
import { WARNA_PAJAK } from '@/config/pajak'
import { bedaBulat, jatuhTempo } from '@/utils/pajak'
import { rupiah, tanggalPendek, keIso } from '@/utils/format'
import Ikon from '@/components/Ikon.vue'
import TombolSalin from '@/components/TombolSalin.vue'
import { STATUS_PAJAK } from '@/utils/statusPajak'

// bersama = banyaknya transaksi di kode billing yang sama
const props = defineProps({ p: { type: Object, required: true }, bisaPilih: Boolean, dipilih: Boolean, bersama: { type: Number, default: 1 } })
defineEmits(['pilih', 'seberkas'])
const s = computed(() => STATUS_PAJAK[props.p.st])
const lewat = computed(() => props.p.st === 'belum' && jatuhTempo(props.p) < keIso())
</script>

<template>
  <div class="flex items-start gap-2">
    <button v-if="bisaPilih" type="button" :aria-label="`Pilih ${p.jenis} ${p.uraian}`" :aria-pressed="dipilih" @click="$emit('pilih')"
            :class="['mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-md border-2 bg-white transition dark:bg-slate-900', dipilih ? 'border-biru !bg-biru text-white' : 'border-slate-300 dark:border-slate-600']"><Ikon v-if="dipilih" nama="Check" :ukuran="12" /></button>
    <span :class="['lencana mt-0.5 min-w-[3.75rem] shrink-0 justify-center whitespace-nowrap', WARNA_PAJAK[p.jenis]]" :title="p.tarif != null ? `Tarif ${String(p.tarif).replace('.', ',')}%` : ''">{{ p.jenis }}</span>
    <span class="min-w-0"><b :class="['angka text-sm', s.teks]">{{ rupiah(p.nilai) }}</b>
      <span class="flex flex-wrap items-center gap-x-1 text-xs"><Ikon :nama="s.ikon" :ukuran="13" :class="s.teks" /><span :class="['font-semibold', s.teks]">{{ s.label }}</span>
        <span v-if="p.st === 'belum'" :class="lewat ? 'font-semibold text-rose-600 dark:text-rose-400' : 'text-slate-500'">paling lambat {{ tanggalPendek(jatuhTempo(p)) }}{{ lewat ? ' (terlambat)' : '' }}</span>
        <span v-else class="text-slate-500">{{ tanggalPendek(p.tgl_setor) }}</span>
        <span v-if="p.st === 'sudah' && !p.berbukti" class="font-semibold text-amber-700 dark:text-amber-300">· belum ada bukti</span></span>
      <span v-if="p.ntpn || bersama > 1" class="flex flex-wrap items-center gap-x-2 text-xs"><TombolSalin v-if="p.ntpn" :teks="p.ntpn" nama="NTPN" />
        <button v-if="bersama > 1" type="button" class="flex items-center gap-1 font-semibold text-biru hover:underline" title="Lihat semua transaksi di kode billing ini" @click="$emit('seberkas')"><Ikon nama="Link2" :ukuran="12" /> 1 billing · {{ bersama }} transaksi</button></span>
      <span v-if="p.nilai_setor != null && p.nilai_setor !== p.nilai" class="block text-xs font-semibold text-amber-700 dark:text-amber-300">Disetor {{ rupiah(p.nilai_setor) }}</span>
      <span v-else-if="p.st !== 'siplah' && bedaBulat(p, p.nilai_arkas)" class="block text-xs text-slate-500">Di ARKAS {{ rupiah(p.nilai_arkas) }}</span></span>
  </div>
</template>
