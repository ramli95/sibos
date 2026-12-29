<script setup>
// Rekonsiliasi → Anggaran & BMD: realisasi BKU ARKAS dibanding pagu RKAS, rekap barang ARKAS (BHM/BHP),
// cek barang modal tiga arah (ARKAS ↔ SIMAKDA ↔ SIBOS), dan rekap pembelian Barang Milik Daerah.
import { computed } from 'vue'
import { useRekon } from '@/stores/rekon'
import { namaBulan, tglPendek } from '@/utils/rekon/cocok'
import { STATUS } from '@/utils/rekon/tampil'
import { rupiah } from '@/utils/format'
import Ikon from '@/components/Ikon.vue'

const r = useRekon()
const B = computed(() => r.hasil.barang)
const JENIS = [{ k: 'bhm', judul: 'Barang Modal (BHM)', ikon: 'Boxes', warna: 'text-indigo-600' }, { k: 'bhp', judul: 'Barang Habis Pakai (BHP)', ikon: 'PackageSearch', warna: 'text-lime-600' }]
const jenisAda = computed(() => JENIS.filter((j) => B.value?.[j.k]))
const bulanSingkat = (b) => namaBulan(b).slice(0, 3)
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

      <!-- Rekap barang ARKAS: BHM & BHP ↔ BKU ARKAS -->
      <section v-if="B" class="grid gap-3 lg:grid-cols-2">
        <div v-for="j in jenisAda" :key="j.k" class="kartu overflow-hidden p-0">
          <div class="flex flex-wrap items-center gap-2 p-3 text-sm"><Ikon :nama="j.ikon" :ukuran="17" :class="j.warna" /> <b>{{ j.judul }}</b><span class="text-xs text-slate-500">{{ B[j.k].n }} baris · {{ rupiah(B[j.k].total) }}</span></div>
          <table v-if="B[j.k].perBulan?.length" class="w-full text-sm">
            <thead class="bg-slate-50 text-xs text-slate-500 dark:bg-slate-800/60"><tr><th class="p-2.5 text-left">Bulan</th><th class="p-2.5 text-right">{{ j.k.toUpperCase() }}</th><th class="p-2.5 text-right">BKU ARKAS</th></tr></thead>
            <tbody>
              <tr v-for="b in B[j.k].perBulan" :key="b.bulan" class="border-t border-slate-100 dark:border-slate-800">
                <td class="p-2.5 font-semibold">{{ namaBulan(b.bulan) }}</td><td class="angka p-2.5 text-right">{{ rupiah(b.rekap) }}</td>
                <td class="angka p-2.5 text-right">{{ rupiah(b.bku) }}<span :class="['block text-[11px] font-semibold', b.rekap === b.bku ? 'text-emerald-600' : 'text-rose-600']">{{ b.rekap === b.bku ? '✓ sama' : 'selisih ' + rupiah(Math.abs(b.rekap - b.bku)) }}</span><span v-if="b.konsumsi" class="flex items-center justify-end gap-1 text-[11px] text-slate-500" title="ARKAS tidak mencetak konsumsi di laporan habis pakai"><Ikon nama="UtensilsCrossed" :ukuran="11" /> konsumsi {{ rupiah(b.konsumsi) }} terpisah</span></td>
              </tr>
            </tbody>
          </table>
          <p v-if="B[j.k].bulanTanpaBku?.length || !B[j.k].perBulan" class="flex items-center gap-1.5 border-t border-slate-100 p-3 text-xs text-amber-700 dark:border-slate-800 dark:text-amber-300"><Ikon nama="FileUp" :ukuran="13" /> BKU ARKAS {{ (B[j.k].bulanTanpaBku || B[j.k].bulan).map(bulanSingkat).join(', ') }} belum diunggah.</p>
          <ul v-if="B[j.k].beda?.length" class="divide-y divide-slate-100 border-t border-slate-100 text-xs dark:divide-slate-800 dark:border-slate-800">
            <li v-for="(g, i) in B[j.k].beda" :key="i" class="flex items-start gap-2 bg-rose-50/60 p-2.5 dark:bg-rose-950/20">
              <span class="lencana kode shrink-0 bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">{{ g.bukti || '—' }}</span>
              <span class="min-w-0 flex-1"><b class="block truncate font-semibold">{{ g.isiRekap[0]?.uraian || g.isiBku[0]?.uraian }}<template v-if="Math.max(g.isiRekap.length, g.isiBku.length) > 1"> +{{ Math.max(g.isiRekap.length, g.isiBku.length) - 1 }}</template></b><span class="text-slate-500">{{ tglPendek(g.tanggal) }} · <span class="kode">{{ g.rekening }}</span></span></span>
              <span class="angka shrink-0 text-right">{{ g.rekap ? rupiah(g.rekap) : `tidak ada di ${j.k.toUpperCase()}` }}<span class="block text-slate-500">BKU {{ g.bku ? rupiah(g.bku) : 'tidak ada' }}</span></span>
            </li>
          </ul>
        </div>
      </section>

      <!-- Buku pembantu rincian objek ↔ BKU ARKAS -->
      <section v-if="r.hasil.objek" class="kartu overflow-hidden p-0">
        <div class="flex flex-wrap items-center gap-2 p-3 text-sm"><Ikon nama="NotebookTabs" :ukuran="17" class="text-fuchsia-600" /> <b>Rincian Objek Belanja</b><span class="text-xs text-slate-500">{{ r.hasil.objek.n }} baris · {{ rupiah(r.hasil.objek.total) }}</span>
          <RouterLink to="/belanja/tautkan?bagian=bnu" class="ml-auto flex items-center gap-1 text-xs font-semibold text-biru dark:text-blue-300"><Ikon nama="Hash" :ukuran="13" /> Samakan BNU</RouterLink></div>
        <div class="grid grid-cols-2 gap-px bg-slate-100 dark:bg-slate-800 sm:grid-cols-3 lg:grid-cols-6">
          <div v-for="b in r.hasil.objek.perBulan" :key="b.bulan" class="bg-white p-3 text-sm dark:bg-slate-900">
            <p class="text-xs font-semibold text-slate-500">{{ namaBulan(b.bulan) }}</p><p class="angka font-bold">{{ rupiah(b.objek) }}</p>
            <p v-if="b.bku == null" class="text-[11px] text-slate-400">BKU belum diunggah</p>
            <p v-else :class="['flex items-center gap-1 text-[11px] font-semibold', b.bku === b.objek && !b.beda.length ? 'text-emerald-600' : 'text-rose-600']"><Ikon :nama="b.bku === b.objek && !b.beda.length ? 'Check' : 'CircleAlert'" :ukuran="12" /> {{ b.bku === b.objek ? (b.beda.length ? `${b.beda.length} bukti beda` : 'sama dengan BKU') : `BKU ${rupiah(b.bku)}` }}</p>
          </div>
        </div>
      </section>

      <!-- Barang modal tiga arah -->
      <section v-if="B?.modal" class="kartu overflow-hidden p-0">
        <div class="flex flex-wrap items-center gap-2 p-3 text-sm"><Ikon nama="Scale" :ukuran="17" class="text-indigo-600" /> <b>Barang modal: ARKAS ↔ SIMAKDA ↔ SIBOS</b>
          <span class="lencana bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300"><Ikon nama="CircleCheck" :ukuran="12" /> {{ B.modal.ringkas.cocok }} cocok</span>
          <span v-if="B.modal.ringkas.periksa" class="lencana bg-rose-100 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300"><Ikon nama="TriangleAlert" :ukuran="12" /> {{ B.modal.ringkas.periksa }} diperiksa</span>
          <span v-if="B.modal.ringkas.menunggu" class="lencana bg-sky-100 text-sky-700 dark:bg-sky-950/50 dark:text-sky-300"><Ikon nama="Hourglass" :ukuran="12" /> {{ B.modal.ringkas.menunggu }} {{ `menunggu BHM ${B.modal.bulanMenunggu.map(bulanSingkat).join(', ')}` }}</span></div>
        <div class="overflow-x-auto">
          <table class="w-full min-w-[42rem] text-sm">
            <thead class="bg-slate-50 text-xs text-slate-500 dark:bg-slate-800/60"><tr><th class="p-2.5 text-left">Barang</th><th class="p-2.5 text-right">Unit × harga</th><th class="p-2.5 text-right">Jumlah</th><th class="p-2.5 text-center">ARKAS</th><th class="p-2.5 text-center">SIMAKDA</th><th class="p-2.5 text-center">SIBOS</th></tr></thead>
            <tbody>
              <tr v-for="(b, i) in [...B.modal.baris, ...B.modal.menunggu]" :key="i" :class="['border-t border-slate-100 dark:border-slate-800', b.status === 'periksa' && 'bg-rose-50/60 dark:bg-rose-950/20', b.status === 'menunggu' && 'text-slate-500']">
                <td class="p-2.5"><span class="block font-semibold">{{ b.nama }}</span><span class="text-[11px] text-slate-500">{{ [b.tanggal && tglPendek(b.tanggal), b.bukti, b.rekening].filter(Boolean).join(' · ') }}</span>
                  <span v-if="b.salahRekening" class="block text-[11px] font-semibold text-rose-600">Di SIBOS memakai rekening {{ b.sibos.rekening || 'kosong' }}</span>
                  <span v-if="b.gabungan" class="block text-[11px] font-semibold text-amber-700 dark:text-amber-300">Di SIBOS masih gabungan, belum dirinci</span>
                  <span v-if="b.rincianBeda" class="block text-[11px] font-semibold text-amber-700 dark:text-amber-300">Rincian di SIBOS berbeda{{ b.isiSibos.length ? `: ${b.isiSibos.map((s) => `${s.nama} ${s.unit} × ${rupiah(s.harga)}`).join('; ')}` : '' }}</span></td>
                <td class="angka whitespace-nowrap p-2.5 text-right text-xs">{{ b.unit }} × {{ rupiah(b.harga) }}</td><td class="angka p-2.5 text-right">{{ rupiah(b.jumlah) }}</td>
                <td class="p-2.5 text-center"><Ikon :nama="b.bhm ? 'CircleCheck' : b.status === 'menunggu' ? 'Hourglass' : 'CircleX'" :ukuran="17" :class="['inline', b.bhm ? 'text-emerald-600' : b.status === 'menunggu' ? 'text-sky-500' : 'text-rose-600']" /></td>
                <td class="p-2.5 text-center"><span v-if="!B.modal.adaBmd" class="text-slate-300">—</span><Ikon v-else :nama="b.bmd ? 'CircleCheck' : b.bmdMenunggu ? 'Hourglass' : 'CircleX'" :ukuran="17" :title="b.bmdMenunggu ? 'Rekap BMD periode ini belum diunggah' : ''" :class="['inline', b.bmd ? 'text-emerald-600' : b.bmdMenunggu ? 'text-sky-500' : 'text-rose-600']" /></td>
                <td class="p-2.5 text-center"><span v-if="!B.modal.adaSibos" class="text-slate-300">—</span><RouterLink v-else-if="b.sibos" :to="`/belanja/lihat/${b.sibos.id_belanja}`" :title="b.sibos.pekerjaan" :aria-label="`Buka transaksi ${b.sibos.pekerjaan}`"><Ikon :nama="b.salahRekening || b.gabungan || b.rincianBeda ? 'TriangleAlert' : 'CircleCheck'" :ukuran="17" :class="['inline', b.salahRekening || b.gabungan || b.rincianBeda ? 'text-amber-600' : 'text-emerald-600']" /></RouterLink><Ikon v-else nama="CircleX" :ukuran="17" :class="['inline', b.status === 'menunggu' ? 'text-slate-300' : 'text-rose-600']" /></td>
              </tr>
            </tbody>
          </table>
        </div>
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

    <p v-if="!r.hasil.rkas && !r.hasil.bmd && !B" class="kartu flex items-center gap-2 p-5 text-sm text-slate-500"><Ikon nama="Info" :ukuran="17" /> Unggah BKU ARKAS bersama RKAS (atau pakai RKAS di SIBOS) rekap barang ARKAS (BHM/BHP), dan/atau Rekap Pembelian BMD.</p>
  </div>
</template>
