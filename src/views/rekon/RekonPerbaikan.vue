<script setup>
// Rekonsiliasi → Perbaikan ARKAS: langkah per bulan agar BKU ARKAS sama dengan rekening koran, bisa dicentang,
// dicetak sebagai daftar kerja, dan Berita Acara Rekonsiliasi Bank bulanan.
import { ref, computed, watch } from 'vue'
import { useRekon } from '@/stores/rekon'
import { panduanArkas, bahanBaRekon, namaBulan, tglPendek, akhirBulan } from '@/utils/rekon/cocok'
import { rupiah } from '@/utils/format'
import Ikon from '@/components/Ikon.vue'
import CetakSurat from '@/components/cetak/CetakSurat.vue'
import DokPerbaikanArkas from '@/components/cetak/DokPerbaikanArkas.vue'
import DokBaRekonsiliasi from '@/components/cetak/DokBaRekonsiliasi.vue'

const r = useRekon()
const bulanAda = computed(() => (r.hasilSemua?.cakup.arkas || []).filter((b) => r.hasilSemua.cakup.koran.includes(b)))
const bulan = ref('')
const pilihAwal = () => { if (!bulanAda.value.includes(bulan.value)) bulan.value = bulanAda.value.find((b) => (panduanArkas(r.hasilSemua, b)?.ringkas.ubah || 0) > 0) || bulanAda.value[0] || '' }
watch(bulanAda, pilihAwal, { immediate: true })
const p = computed(() => (bulan.value ? panduanArkas(r.hasilSemua, bulan.value) : null))
const ba = computed(() => (bulan.value ? bahanBaRekon(r.hasilSemua, bulan.value) : null))
const semua = ref(false)
const baris = computed(() => (p.value?.baris || []).filter((x) => semua.value || x.aksi !== 'ok'))
const beres = computed(() => (p.value?.baris || []).filter((x) => x.aksi !== 'ok' && r.selesai.has(x.kunci)).length)

const AKSI = {
  ok: { label: 'Sesuai', ikon: 'CircleCheck', kelas: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300' },
  tanggal: { label: 'Ubah tanggal', ikon: 'CalendarDays', kelas: 'bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300' },
  admin: { label: 'Tambah admin', ikon: 'Plus', kelas: 'bg-sky-100 text-sky-700 dark:bg-sky-950/50 dark:text-sky-300' },
  nilai: { label: 'Ubah nilai', ikon: 'Scale', kelas: 'bg-rose-100 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300' },
  tambah: { label: 'Input baru', ikon: 'CirclePlus', kelas: 'bg-violet-100 text-violet-700 dark:bg-violet-950/50 dark:text-violet-300' },
  hapus: { label: 'Periksa/hapus', ikon: 'Trash2', kelas: 'bg-rose-100 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300' },
  pindah: { label: 'Pindah bulan', ikon: 'ArrowRightLeft', kelas: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300' },
}
const hitungAksi = computed(() => Object.keys(AKSI).filter((k) => k !== 'ok').map((k) => [k, (p.value?.baris || []).filter((x) => x.aksi === k).length]).filter(([, n]) => n))

// transaksi SIBOS terkait: lewat nomor BNU di BKU ARKAS, atau nilai & tanggal transaksi bank
const sibosBaris = (x) => r.tautan({ pesan: x.arkas.map((a) => a.bukti).join(' '), tanggal: x.tglBank, nilai: x.nilaiBank, ref: x.arkas.length ? null : { nilai: x.nilaiBank } })
const cetak = ref('')
const nomorBa = ref('')
const rekening = computed(() => r.dok.koran?.no_rekening || '')
</script>

<template>
  <section class="space-y-3">
    <div class="kartu flex flex-wrap items-center gap-1.5 p-2.5">
      <span class="mr-1 flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300"><Ikon nama="CalendarRange" :ukuran="15" class="text-indigo-600" /> Bulan BKU</span>
      <button v-for="b in bulanAda" :key="b" type="button" :class="['rounded-lg px-2.5 py-1 text-xs font-semibold', bulan === b ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300']" @click="bulan = b">{{ namaBulan(b).slice(0, 3) }}</button>
    </div>
    <p v-if="!p" class="kartu p-5 text-sm text-slate-500">Butuh rekening koran dan BKU ARKAS pada bulan yang sama.</p>
    <template v-else>
      <div class="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div class="kartu p-3"><p class="text-xs text-slate-500">Saldo rekening koran</p><b class="angka text-lg">{{ p.saldoBank != null ? rupiah(p.saldoBank) : '—' }}</b></div>
        <div class="kartu p-3"><p class="text-xs text-slate-500">Saldo BKU ARKAS</p><b class="angka text-lg">{{ p.saldoArkas != null ? rupiah(p.saldoArkas) : '—' }}</b></div>
        <div :class="['kartu p-3', ba.selisih ? 'ring-1 ring-rose-200 dark:ring-rose-900' : 'ring-1 ring-emerald-200 dark:ring-emerald-900']"><p class="text-xs text-slate-500">Selisih (ARKAS − bank)</p><b :class="['angka text-lg', ba.selisih ? 'text-rose-600' : 'text-emerald-600']">{{ ba.selisih != null ? rupiah(ba.selisih) : '—' }}</b>
          <p v-if="ba.selisih" class="text-[11px] text-slate-500">{{ ba.sisa ? `${rupiah(ba.sisa)} belum terjelaskan` : 'semua penyebab ditemukan' }}</p></div>
        <div class="kartu p-3"><p class="text-xs text-slate-500">Langkah selesai</p><b class="angka text-lg">{{ beres }}<span class="text-sm font-normal text-slate-400">/{{ p.ringkas.ubah }}</span></b>
          <div class="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"><div class="h-full rounded-full bg-emerald-500" :style="{ width: (p.ringkas.ubah ? beres / p.ringkas.ubah * 100 : 100) + '%' }" /></div></div>
      </div>

      <div class="kartu flex flex-wrap items-center gap-2 p-3">
        <span v-for="[k, n] in hitungAksi" :key="k" :class="['lencana', AKSI[k].kelas]"><Ikon :nama="AKSI[k].ikon" :ukuran="11" /> {{ AKSI[k].label }} {{ n }}</span>
        <label class="ml-auto flex items-center gap-1.5 text-xs"><input v-model="semua" type="checkbox" class="h-4 w-4 accent-indigo-600" /> Tampilkan yang sudah sesuai ({{ p.ringkas.ok }})</label>
        <button type="button" class="tombol-garis py-1.5 text-xs" @click="cetak = 'daftar'"><Ikon nama="Printer" :ukuran="14" /> Cetak daftar</button>
        <button type="button" class="tombol py-1.5 text-xs bg-indigo-600 text-white hover:bg-indigo-700" @click="cetak = 'ba'"><Ikon nama="FileSignature" :ukuran="14" /> Berita Acara</button>
      </div>

      <p v-if="!baris.length" class="kartu flex items-center gap-2 p-5 text-sm text-emerald-700 dark:text-emerald-300"><Ikon nama="CircleCheck" :ukuran="18" /> BKU ARKAS {{ namaBulan(bulan) }} sudah sesuai rekening koran.</p>
      <article v-for="x in baris" :key="x.kunci" :class="['kartu flex items-start gap-3 p-3', r.selesai.has(x.kunci) && 'opacity-60']">
        <button v-if="x.aksi !== 'ok'" type="button" class="mt-0.5 shrink-0 text-slate-400 hover:text-emerald-600" :aria-label="r.selesai.has(x.kunci) ? 'Tandai belum' : 'Tandai sudah diperbaiki di ARKAS'" @click="r.alihSelesai(x)">
          <Ikon :nama="r.selesai.has(x.kunci) ? 'SquareCheckBig' : 'Square'" :ukuran="19" :class="r.selesai.has(x.kunci) && 'text-emerald-600'" /></button>
        <Ikon v-else nama="CircleCheck" :ukuran="19" class="mt-0.5 shrink-0 text-emerald-500" />
        <div class="min-w-0 flex-1 space-y-1.5">
          <div class="flex flex-wrap items-center gap-1.5 text-xs">
            <span :class="['lencana', AKSI[x.aksi].kelas]"><Ikon :nama="AKSI[x.aksi].ikon" :ukuran="11" /> {{ AKSI[x.aksi].label }}</span>
            <b v-if="x.tglBank" class="text-slate-700 dark:text-slate-200">{{ tglPendek(x.tglBank) }}</b>
            <b v-if="x.nilaiBank != null" class="angka ml-auto">{{ rupiah(x.nilaiBank) }}</b>
          </div>
          <div class="grid gap-2 text-xs sm:grid-cols-2">
            <div class="rounded-lg bg-sky-50 p-2 dark:bg-sky-950/30"><p class="mb-0.5 flex items-center gap-1 font-semibold text-sky-800 dark:text-sky-200"><Ikon nama="Landmark" :ukuran="12" /> Rekening koran</p>
              <p v-if="x.uraianBank">{{ x.uraianBank }}<span v-if="x.nBank > 1" class="text-slate-400"> ({{ x.nBank }} transfer)</span></p><p v-else class="text-slate-400">Tidak ada</p></div>
            <div class="rounded-lg bg-amber-50 p-2 dark:bg-amber-950/30"><p class="mb-0.5 flex items-center gap-1 font-semibold text-amber-800 dark:text-amber-200"><Ikon nama="BookOpenText" :ukuran="12" /> BKU ARKAS sekarang</p>
              <p v-for="(a, i) in x.arkas" :key="i"><b>{{ a.bukti }}</b> {{ tglPendek(a.tanggal) }} · {{ rupiah(a.nilai) }} · {{ a.uraian }}</p><p v-if="!x.arkas.length" class="text-slate-400">Belum dicatat</p></div>
          </div>
          <p class="flex gap-1.5 text-sm"><Ikon nama="Wrench" :ukuran="14" class="mt-0.5 shrink-0 text-indigo-600" /> {{ x.langkah.join(' ') }}</p>
          <div v-if="sibosBaris(x).length" class="flex flex-wrap items-center gap-1.5 text-[11px]">
            <span class="flex items-center gap-1 font-semibold text-slate-500"><Ikon nama="Link2" :ukuran="12" /> Di SIBOS:</span>
            <RouterLink v-for="y in sibosBaris(x)" :key="y.id" :to="`/belanja/lihat/${y.id}`" class="flex max-w-[18rem] items-center gap-1 rounded-lg bg-indigo-50 px-2 py-0.5 font-semibold text-indigo-700 hover:bg-indigo-100 dark:bg-indigo-950/40 dark:text-indigo-300">
              <Ikon nama="ShoppingCart" :ukuran="11" class="shrink-0" /><span class="truncate">{{ y.nama }}</span><span class="angka shrink-0 text-indigo-500">· {{ rupiah(y.bruto) }}</span></RouterLink>
          </div>
        </div>
      </article>
      <p class="text-[11px] text-slate-500">Setelah memperbaiki ARKAS, unggah ulang BKU bulan ini di menu Dokumen — SIBOS akan menunjukkan temuan yang sudah teratasi dan yang baru.</p>
    </template>

    <CetakSurat v-if="cetak === 'daftar' && p" :judul="`Daftar Perbaikan BKU ARKAS ${namaBulan(bulan)}`" orientasi="landscape" @tutup="cetak = ''">
      <template #default="{ profil }"><DokPerbaikanArkas :profil="profil" :panduan="p" :selesai="r.selesai" /></template>
    </CetakSurat>
    <CetakSurat v-if="cetak === 'ba' && ba" :judul="`Berita Acara Rekonsiliasi Bank ${namaBulan(bulan)}`" @tutup="cetak = ''">
      <template #alat><input v-model="nomorBa" class="masukan w-56 py-1 text-xs text-slate-800" placeholder="Nomor berita acara (opsional)" aria-label="Nomor berita acara" /></template>
      <template #default="{ profil, pejabat }">
        <DokBaRekonsiliasi :profil="profil" :ba="ba" :tanggal="akhirBulan(bulan)" :nomor="nomorBa" :rekening="rekening" :kepsek="pejabat('kepala_sekolah', akhirBulan(bulan))" :bendahara="pejabat('bendahara_bosp', akhirBulan(bulan))" />
      </template>
    </CetakSurat>
  </section>
</template>
