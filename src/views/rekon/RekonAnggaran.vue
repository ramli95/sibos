<script setup>
// Rekonsiliasi → Anggaran & BMD: realisasi BKU ARKAS dibanding pagu RKAS, dan rekap pembelian Barang Milik Daerah.
import { useRekon } from '@/stores/rekon'
import { tglPendek } from '@/utils/rekon/cocok'
import { STATUS } from '@/utils/rekon/tampil'
import { rupiah } from '@/utils/format'
import Ikon from '@/components/Ikon.vue'

const r = useRekon()
</script>

<template>
  <div class="space-y-4">
      <!-- RKAS -->
      <section v-if="r.hasil.rkas" class="kartu overflow-x-auto p-0">
        <div class="flex flex-wrap items-center gap-2 p-3 text-sm"><Ikon nama="ClipboardList" :ukuran="17" class="text-violet-600" /> Realisasi BKU ARKAS dibanding anggaran RKAS <b>tahap {{ r.hasil.rkas.tahap }}</b> per kegiatan &amp; kode rekening.</div>
        <table class="w-full min-w-[44rem] text-sm">
          <thead class="bg-slate-50 text-xs text-slate-500 dark:bg-slate-800/60"><tr><th class="p-2.5 text-left">Kegiatan / rekening</th><th class="p-2.5 text-right">Anggaran</th><th class="p-2.5 text-right">Realisasi</th><th class="p-2.5 text-right">Sisa</th><th class="w-32 p-2.5"></th></tr></thead>
          <tbody>
            <tr v-for="r in r.hasil.rkas.baris" :key="r.kegiatan + r.rekening" :class="['border-t border-slate-100 dark:border-slate-800', r.status !== 'aman' && 'bg-rose-50/60 dark:bg-rose-950/20']">
              <td class="p-2.5"><span class="kode text-xs text-slate-500">{{ r.kegiatan }} · {{ r.rekening }}</span><span class="block">{{ r.uraian_rkas || r.uraian }}</span>
                <span v-if="r.status === 'tidak_ada'" class="lencana mt-0.5 bg-rose-100 text-rose-700">Tidak ada di RKAS</span><span v-else-if="r.status === 'lebih'" class="lencana mt-0.5 bg-rose-100 text-rose-700">Melebihi anggaran</span></td>
              <td class="angka p-2.5 text-right">{{ rupiah(r.batas) }}</td><td class="angka p-2.5 text-right">{{ rupiah(r.nilai) }}</td>
              <td :class="['angka p-2.5 text-right', r.sisa < 0 && 'font-bold text-rose-600']">{{ rupiah(r.sisa) }}</td>
              <td class="p-2.5"><div class="h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"><div :class="['h-full rounded-full', r.status === 'aman' ? 'bg-violet-500' : 'bg-rose-500']" :style="{ width: Math.min(100, r.batas ? r.nilai / r.batas * 100 : 100) + '%' }" /></div></td>
            </tr>
          </tbody>
        </table>
      </section>

      <!-- Barang milik daerah -->
      <section v-if="r.hasil.bmd" class="space-y-3">
        <div class="kartu overflow-x-auto p-0">
          <div class="flex flex-wrap items-center gap-2 p-3 text-sm"><Ikon nama="Package" :ukuran="17" class="text-teal-600" /> Rekap pembelian BMD {{ tglPendek(r.hasil.bmd.periode.dari) }} – {{ tglPendek(r.hasil.bmd.periode.sampai) }} dibanding belanja modal (kode 5.2.xx) di ARKAS dan akun modal di SIMAKDA.</div>
          <table class="w-full min-w-[36rem] text-sm">
            <thead class="bg-slate-50 text-xs text-slate-500 dark:bg-slate-800/60"><tr><th class="p-2.5 text-left">Jenis belanja modal</th><th class="p-2.5 text-right">Rekap BMD</th><th class="p-2.5 text-right">BKU ARKAS</th><th class="p-2.5 text-right">BKU SIMAKDA</th></tr></thead>
            <tbody>
              <tr v-for="k in r.hasil.bmd.kategori" :key="k.nama" class="border-t border-slate-100 dark:border-slate-800">
                <td class="p-2.5 font-semibold">{{ k.nama }}</td><td class="angka p-2.5 text-right">{{ rupiah(k.bmd) }}</td>
                <td v-for="x in [k.arkas, k.simakda]" :key="String(x)" class="angka p-2.5 text-right"><template v-if="x != null">{{ rupiah(x) }}<span :class="['block text-[11px] font-semibold', x === k.bmd ? 'text-emerald-600' : 'text-rose-600']">{{ x === k.bmd ? '✓ sama' : 'selisih ' + rupiah(x - k.bmd) }}</span></template><span v-else class="text-slate-300">—</span></td>
              </tr>
            </tbody>
          </table>
        </div>
        <div class="kartu overflow-x-auto p-0">
          <table class="w-full min-w-[44rem] text-sm">
            <thead class="bg-slate-50 text-xs text-slate-500 dark:bg-slate-800/60"><tr><th class="p-2.5 text-left">Barang (rekap BMD)</th><th class="p-2.5 text-right">Unit × harga</th><th class="p-2.5 text-right">Jumlah</th><th class="p-2.5 text-left">Di ARKAS</th></tr></thead>
            <tbody>
              <tr v-for="(b, i) in r.hasil.bmd.barang" :key="i" :class="['border-t border-slate-100 dark:border-slate-800', b.status !== 'cocok' && 'bg-rose-50/60 dark:bg-rose-950/20']">
                <td class="p-2.5"><span class="block">{{ b.nama }}</span><span class="text-[11px] text-slate-500">{{ b.kat }}</span></td>
                <td class="angka whitespace-nowrap p-2.5 text-right text-xs">{{ b.unit }} × {{ rupiah(b.harga) }}</td><td class="angka p-2.5 text-right">{{ rupiah(b.jumlah) }}</td>
                <td class="p-2.5 text-xs"><template v-if="b.arkas"><span :class="['lencana', b.status === 'cocok' ? STATUS.cocok.kelas : STATUS.beda_nominal.kelas]"><Ikon :nama="b.status === 'cocok' ? 'CircleCheck' : 'Scale'" :ukuran="11" /> {{ b.status === 'cocok' ? 'Cocok' : 'Beda akun' }}</span> {{ tglPendek(b.arkas.tanggal) }} {{ b.arkas.bukti }} · {{ b.arkas.uraian }}</template><span v-else :class="['lencana', STATUS.hanya_a.kelas]"><Ikon nama="CircleX" :ukuran="11" /> Tidak ditemukan</span></td>
              </tr>
              <tr v-for="(b, i) in r.hasil.bmd.sisaArkas" :key="'s' + i" class="border-t border-slate-100 bg-amber-50/60 dark:border-slate-800 dark:bg-amber-950/20">
                <td class="p-2.5" colspan="2"><span class="lencana bg-amber-100 text-amber-800">Belum di rekap BMD</span> {{ b.uraian }}</td><td class="angka p-2.5 text-right">{{ rupiah(b.keluar) }}</td><td class="p-2.5 text-xs">{{ tglPendek(b.tanggal) }} {{ b.bukti }} · {{ b.rekening }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

    <p v-if="!r.hasil.rkas && !r.hasil.bmd" class="kartu flex items-center gap-2 p-5 text-sm text-slate-500"><Ikon nama="Info" :ukuran="17" /> Unggah BKU ARKAS bersama RKAS (atau pakai RKAS di SIBOS) dan/atau Rekap Pembelian BMD.</p>
  </div>
</template>
