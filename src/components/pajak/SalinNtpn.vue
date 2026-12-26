<script setup>
// Daftar NTPN siap salin untuk menutup BKU di ARKAS: per bulan, urut nomor bukti, satu ketukan = NTPN tersalin.
import { ref, computed } from 'vue'
import { useKas } from '@/stores/kas'
import { salinTeks } from '@/utils/salin'
import { WARNA_PAJAK } from '@/config/pajak'
import { rupiah, tanggalPendek, NAMA_BULAN } from '@/utils/format'
import Laci from '@/components/Laci.vue'
import Ikon from '@/components/Ikon.vue'

const emit = defineEmits(['tutup', 'baca'])
const kas = useKas()
const lewat = computed(() => kas.kewajiban.filter((p) => p.cara !== 'mitra'))
const bulanDi = (p) => [p.tgl_pungut, p.tgl_setor].map((t) => String(t || '').slice(0, 7)).filter((t) => t.startsWith(String(kas.tahun)))
const adaBulan = computed(() => new Set(lewat.value.flatMap(bulanDi)))
const bulan = ref([...new Set(lewat.value.filter((p) => p.ntpn).flatMap(bulanDi))].sort().at(-1) || `${kas.tahun}-${String(new Date().getMonth() + 1).padStart(2, '0')}`)
const urutBukti = (a, b) => String(a.bnu).localeCompare(String(b.bnu), 'id', { numeric: true }) || String(a.tgl_pungut).localeCompare(String(b.tgl_pungut))
const isi = computed(() => lewat.value.filter((p) => bulanDi(p).includes(bulan.value)).sort(urutBukti))
const siap = computed(() => isi.value.filter((p) => p.ntpn))
const belum = computed(() => isi.value.filter((p) => !p.ntpn))
const disalin = ref(new Set())
async function salin(p) { await salinTeks(p.ntpn, `NTPN ${p.ntpn} disalin.`); disalin.value = new Set([...disalin.value, p.id]) }
const salinSemua = () => salinTeks(['BNU\tTanggal Setor\tJenis\tNilai\tKode Billing\tNTPN\tUraian', ...siap.value.map((p) => [p.bnu, p.tgl_setor, p.jenis, p.nilai, `'${p.kode_billing}`, p.ntpn, p.uraian].join('\t'))].join('\n'), `${siap.value.length} NTPN disalin (bisa ditempel di Excel/Sheets).`)
</script>

<template>
  <Laci judul="Salin NTPN untuk ARKAS" :subjudul="`${siap.length} NTPN · ${NAMA_BULAN[Number(bulan.slice(5)) - 1]} ${kas.tahun}`" ikon="Copy" @tutup="emit('tutup')">
    <div class="space-y-4 p-4 sm:p-5">
      <div class="tanpa-penggulir flex gap-1 overflow-x-auto rounded-xl bg-slate-100 p-1 dark:bg-slate-800" role="group" aria-label="Bulan">
        <button v-for="(n, i) in NAMA_BULAN" :key="n" type="button" :disabled="!adaBulan.has(`${kas.tahun}-${String(i + 1).padStart(2, '0')}`)" @click="bulan = `${kas.tahun}-${String(i + 1).padStart(2, '0')}`"
                :class="['shrink-0 rounded-lg px-3 py-1.5 text-xs font-semibold disabled:opacity-35', bulan.endsWith(`-${String(i + 1).padStart(2, '0')}`) ? 'bg-white text-biru shadow dark:bg-slate-700 dark:text-blue-300' : 'text-slate-500']">{{ n.slice(0, 3) }}</button>
      </div>
      <button v-for="p in siap" :key="p.id" type="button" :class="['flex w-full items-center gap-3 rounded-xl border p-3 text-left transition hover:border-biru/50', disalin.has(p.id) ? 'border-emerald-300 bg-emerald-50/60 dark:border-emerald-800 dark:bg-emerald-950/20' : 'border-slate-200 dark:border-slate-700']" :aria-label="`Salin NTPN ${p.ntpn}`" @click="salin(p)">
        <span class="min-w-0 flex-1">
          <span class="flex flex-wrap items-center gap-1.5 text-xs"><b v-if="p.bnu" class="kode">{{ p.bnu }}</b><span :class="['lencana', WARNA_PAJAK[p.jenis]]">{{ p.jenis }}</span><span class="angka text-slate-500">{{ rupiah(p.nilai) }} · {{ tanggalPendek(p.tgl_setor) }}</span></span>
          <span class="kode mt-1 block truncate text-base font-bold tracking-wider">{{ p.ntpn }}</span>
          <span class="block truncate text-xs text-slate-500">{{ p.uraian }}</span>
        </span>
        <span :class="['grid h-10 w-10 shrink-0 place-items-center rounded-xl', disalin.has(p.id) ? 'bg-emerald-500 text-white' : 'ikon-chip']"><Ikon :nama="disalin.has(p.id) ? 'Check' : 'Copy'" :ukuran="18" /></span>
      </button>
      <p v-if="!siap.length" class="rounded-xl bg-slate-50 p-6 text-center text-sm text-slate-500 dark:bg-slate-800/50">Belum ada NTPN pada bulan ini.</p>
      <div v-if="belum.length" class="space-y-1.5 rounded-xl bg-amber-50 p-3 text-xs text-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
        <p class="flex items-center gap-1.5 font-semibold"><Ikon nama="TriangleAlert" :ukuran="14" /> {{ belum.length }} pajak belum punya NTPN</p>
        <p v-for="p in belum" :key="p.id" class="flex justify-between gap-2"><span class="min-w-0 truncate">{{ p.bnu ? p.bnu + ' · ' : '' }}{{ p.jenis }} — {{ p.uraian }}</span><span class="angka shrink-0">{{ rupiah(p.nilai) }}</span></p>
        <button type="button" class="font-semibold text-biru hover:underline" @click="emit('baca')">Baca NTPN dari berkas</button>
      </div>
    </div>
    <template v-if="siap.length > 1" #kaki><button class="tombol-garis" @click="salinSemua"><Ikon nama="ClipboardList" :ukuran="17" class="text-biru" /> Salin semua sebagai tabel</button></template>
  </Laci>
</template>
