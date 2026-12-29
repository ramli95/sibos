<script setup>
import { ref, computed, onMounted, watch } from 'vue'
import { useAuth } from '@/stores/auth'
import { sapaan, tanggalPanjang, rupiah, rupiahRingkas, persen as fPersen } from '@/utils/format'
import { useRkas } from '@/stores/rkas'
import { useBelanja } from '@/stores/belanja'
import { useKas } from '@/stores/kas'
import { useGaji, namaLengkap } from '@/stores/gaji'
import { ringkasan, proporsiJuknis } from '@/utils/rkasPohon'
import Ikon from '@/components/Ikon.vue'
import GridStat from '@/components/GridStat.vue'
import { daftarPengingat } from '@/utils/pengingat'
import { useRingkasReviu } from '@/composables/reviu'
import { kirimPengingatHarian, rapikanPengingat } from '@/services/catatan'
import { useNotifikasi } from '@/stores/notifikasi'
import { cekVersiPenghubung, VERSI_PENGHUBUNG } from '@/services/penghubung'
import { modePratinjau } from '@/services/supabase'

const auth = useAuth()
const namaDepan = computed(() => (auth.pengguna?.nama || '').split(',')[0])

// Ringkasan RKAS versi berlaku
const rkas = useRkas()
const belanja = useBelanja()
const kas = useKas()
const gaji = useGaji()
const siapPengingat = ref(false)
onMounted(async () => {
  if (auth.isAdmin) gaji.muat().catch(() => {})
  if (auth.isAdmin && !modePratinjau) cekVersiPenghubung().then((v) => { versiGs.value = v }).catch(() => {})
  await Promise.all([rkas.pastikanBerlaku().catch(() => {}), kas.muat().catch(() => {})]) // pagu selalu dibandingkan dengan RKAS yang berlaku
  if (auth.punyaPeran('bendahara', 'bendahara_pembantu', 'kepala_sekolah', 'tim_bos')) await reviu.muat().catch(() => {})
  siapPengingat.value = true
  if (auth.isAdmin) await kirimPengingatHarian(pengingat.value).catch(() => {})
})
// Pusat pengingat (Fase 8): pajak, tenggat, tutup buku, input ARKAS/SIMAKDA, pagu uraian, SPJ, rencana bulan ini
// Reviu SPJ: potensi temuan yang masih perlu tindakan
const reviu = useRingkasReviu({ kas, belanja, rkas })
const pengingatReviu = computed(() => {
  const h = reviu.hitung.value
  if (!reviu.siap.value || !(h.tinggi || h.sedang)) return []
  return [{ kunci: 'reviu', nada: h.tinggi ? 'bahaya' : 'peringatan', ikon: 'ScanSearch', judul: h.tinggi ? `${h.tinggi} potensi temuan prioritas tinggi` : `${h.sedang} potensi temuan perlu dilengkapi`,
    isi: `Reviu SPJ: tinggi ${h.tinggi} · sedang ${h.sedang} · rendah ${h.rendah}. Tindak lanjuti sebelum SPJ diserahkan.`, ke: '/laporan/reviu' }]
})
// Kode.gs (Penghubung Google Drive) belum versi terbaru → fitur Drive/Jurnal baru tidak jalan
const versiGs = ref(null)
const pengingatGs = computed(() => (versiGs.value != null && versiGs.value < VERSI_PENGHUBUNG
  ? [{ kunci: 'kode-gs', nada: 'peringatan', ikon: 'Code', judul: `Perbarui Kode.gs ke versi ${VERSI_PENGHUBUNG}`, isi: `Terpasang versi ${versiGs.value}. Tempel Kode.gs terbaru di Apps Script, lalu Terapkan → Kelola deployment → Versi baru.`, ke: '/pengaturan/drive' }] : []))
const pengingat = computed(() => (siapPengingat.value ? [...pengingatGs.value, ...pengingatReviu.value, ...daftarPengingat({ belanja: belanja.daftar, kewajiban: kas.kewajiban, tutup: kas.tutup, uraian: rkas.uraian, pemakaian: belanja.pemakaian, tahun: kas.tahun })] : []))
const semuaPengingat = ref(false)
// Lonceng mengikuti hitungan ini: yang sudah dikoreksi tidak tersisa sebagai catatan lama. Hanya bila semua datanya termuat
const notif = useNotifikasi()
let jedaLonceng = null
watch([pengingat, () => notif.mentah.length], () => {
  if (!siapPengingat.value || !auth.isAdmin || !rkas.uraian.length || !belanja.daftar.length || rkas.galat || kas.galat || belanja.galat) return
  notif.pengingatKini = pengingat.value
  clearTimeout(jedaLonceng)
  jedaLonceng = setTimeout(() => rapikanPengingat(pengingat.value, notif.mentah).catch(() => {}), 1500)
}, { immediate: true })
const NADA_P = {
  bahaya: { chip: 'bg-rose-100 text-rose-600 dark:bg-rose-900/40 dark:text-rose-300', garis: 'border-l-rose-500' },
  peringatan: { chip: 'ikon-chip-peringatan', garis: 'border-l-amber-500' },
  info: { chip: 'ikon-chip', garis: 'border-l-biru' },
}
const belumLengkap = computed(() => belanja.daftar.filter((b) => (b.persen_lengkap || 0) < 100).length)
const rk = computed(() => ringkasan(rkas.uraian))
const proporsi = computed(() => proporsiJuknis(rkas.uraian, rkas.versi?.pagu || rk.value.jumlah))
const kartuRkas = computed(() => [
  { judul: 'Pagu RKAS', nilai: rupiahRingkas(rk.value.jumlah), ikon: 'ClipboardList', nada: 'gelap', sub: rupiah(rk.value.jumlah) },
  { judul: 'Tahap I', nilai: rupiahRingkas(rk.value.tahap1), ikon: 'Flag', nada: 'primer', sub: 'Januari – Juni' },
  { judul: 'Tahap II', nilai: rupiahRingkas(rk.value.tahap2), ikon: 'Target', nada: 'primer', sub: 'Juli – Desember' },
  { judul: 'Dibelanjakan', nilai: rupiahRingkas(belanja.totalRealisasi), ikon: 'ShoppingCart', nada: 'sukses', sub: `${fPersen(rk.value.jumlah ? (belanja.totalRealisasi / rk.value.jumlah) * 100 : 0, 1)} dari RKAS · ${belanja.lunas.length} lunas`, persen: rk.value.jumlah ? (belanja.totalRealisasi / rk.value.jumlah) * 100 : 0, ke: '/belanja/semua' },
])

const pintasBelanja = computed(() => [
  ...(auth.isAdmin ? [{ judul: 'Belanja baru', ket: 'Paket dokumen SPJ otomatis', ikon: 'CirclePlus', chip: 'ikon-chip', ke: '/belanja/baru' }] : []),
  { judul: 'Belum lengkap', ket: belumLengkap.value ? `${belumLengkap.value} transaksi perlu arsip/foto/BNU` : 'Semua transaksi lengkap', ikon: 'ListChecks', chip: belumLengkap.value ? 'ikon-chip-peringatan' : 'ikon-chip-sukses', ke: '/belanja/arsip' },
  { judul: 'Pajak belum disetor', ket: kas.terutang.length ? `${rupiah(kas.totalTerutang)} · ${kas.terutang.length} kewajiban` : 'Semua pajak sudah disetor', ikon: 'ReceiptText', chip: kas.terutang.length ? 'ikon-chip-peringatan' : 'ikon-chip-sukses', ke: '/pajak/terutang' },
  { judul: 'Buku Kas', ket: `Saldo bank ${rupiah(kas.saldoBank)}`, ikon: 'BookOpenText', chip: 'ikon-chip-tosca', ke: '/buku-kas/bku' },
  { judul: 'Agenda surat', ket: 'Nomor surat & kwitansi', ikon: 'Mailbox', chip: 'ikon-chip-kuning', ke: '/agenda-surat/daftar' },
])

</script>

<template>
  <div class="space-y-6">
    <!-- Sapaan -->
    <section class="relative overflow-hidden rounded-3xl bg-navy text-white shadow-md shadow-navy/15">
      <div class="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgb(26_98_232/0.55),transparent_60%)]" aria-hidden="true" />
      <div class="pointer-events-none absolute -bottom-16 -right-10 h-48 w-48 rounded-full border-[28px] border-white/[0.05]" aria-hidden="true" />
      <div class="relative flex flex-wrap items-end justify-between gap-5 p-5 sm:p-7">
        <div class="min-w-0 max-w-xl">
          <p class="flex items-center gap-2 text-[13px] font-medium text-blue-100/90"><Ikon nama="CalendarDays" :ukuran="15" /> {{ tanggalPanjang(new Date()) }}</p>
          <h2 class="mt-1.5 text-2xl font-extrabold tracking-tight sm:text-[1.9rem]">{{ sapaan() }}, {{ namaDepan }}</h2>
          <p class="mt-1 text-sm text-blue-100/85">Catat sekali — dokumen SPJ, buku kas, laporan, inventaris, hingga daftar gaji &amp; SKPG terisi otomatis.</p>
        </div>
        <div v-if="auth.isAdmin" class="flex flex-wrap gap-2">
          <RouterLink to="/belanja/baru" class="tombol bg-white text-navy shadow-tombol hover:bg-blue-50"><Ikon nama="CirclePlus" :ukuran="17" /> Belanja baru</RouterLink>
          <RouterLink to="/buku-kas/bku" class="tombol bg-white/10 text-white ring-1 ring-white/20 hover:bg-white/15"><Ikon nama="BookOpenText" :ukuran="17" /> Buku Kas</RouterLink>
        </div>
      </div>
      <!-- Garis ciri ARKAS: kuning · tosca · biru -->
      <div class="relative flex h-1" aria-hidden="true"><span class="flex-1 bg-kuning" /><span class="flex-1 bg-tosca" /><span class="flex-1 bg-biru" /></div>
    </section>

    <!-- Pengingat KGB H-30 (hanya Bendahara) -->
    <RouterLink v-if="auth.isAdmin && gaji.kgbH30.length" to="/gaji/kgb" data-tur="dasbor-kgb"
                class="kartu flex flex-wrap items-center gap-4 border-l-4 border-l-amber-500 p-4 transition hover:shadow-angkat">
      <span class="grid h-11 w-11 place-items-center rounded-xl ikon-chip-peringatan"><Ikon nama="BellRing" :ukuran="20" /></span>
      <div class="min-w-[12rem] flex-1">
        <p class="font-bold">KGB jatuh tempo ≤ 30 hari · {{ gaji.kgbH30.length }} pegawai</p>
        <p class="text-xs text-slate-500">Siapkan surat pengantar usulan KGB ke Dinas Pendidikan.</p>
      </div>
      <div class="flex flex-wrap gap-1.5">
        <span v-for="x in gaji.kgbH30.slice(0, 4)" :key="x.p.id" :class="['lencana', x.st.lencana]">{{ namaLengkap(x.p).split(',')[0] }} · {{ x.st.label }}</span>
        <span v-if="gaji.kgbH30.length > 4" class="lencana bg-slate-100 text-slate-600 dark:bg-slate-800">+{{ gaji.kgbH30.length - 4 }}</span>
      </div>
      <Ikon nama="ChevronRight" class="text-slate-400" />
    </RouterLink>

    <!-- Perlu perhatian (Fase 8) -->
    <section v-if="auth.isAdmin && pengingat.length" class="space-y-2" data-tur="dasbor-pengingat">
      <div class="flex items-center justify-between gap-2">
        <h3 class="judul-bagian"><span class="grid h-7 w-7 place-items-center rounded-lg ikon-chip-peringatan"><Ikon nama="BellRing" :ukuran="15" /></span> Perlu perhatian <span class="lencana bg-amber-100 text-amber-800 dark:bg-amber-400/15 dark:text-amber-200">{{ pengingat.length }}</span></h3>
        <button v-if="pengingat.length > 4" class="text-xs font-semibold text-biru hover:underline dark:text-blue-300" @click="semuaPengingat = !semuaPengingat">{{ semuaPengingat ? 'Ringkas' : `Lihat semua (${pengingat.length})` }}</button>
      </div>
      <div class="grid gap-2 md:grid-cols-2">
        <RouterLink v-for="p in (semuaPengingat ? pengingat : pengingat.slice(0, 4))" :key="p.kunci" :to="p.ke"
                    :class="['kartu flex min-w-0 items-center gap-3 border-l-4 p-3 transition hover:shadow-angkat', NADA_P[p.nada].garis]">
          <span :class="['grid h-10 w-10 shrink-0 place-items-center rounded-xl', NADA_P[p.nada].chip]"><Ikon :nama="p.ikon" :ukuran="18" /></span>
          <div class="min-w-0 flex-1"><p class="text-sm font-bold">{{ p.judul }}</p><p class="truncate text-xs text-slate-500">{{ p.isi }}</p></div>
          <Ikon nama="ChevronRight" class="text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-slate-500" />
        </RouterLink>
      </div>
    </section>

    <!-- RKAS -->
    <section v-if="rkas.versi" class="space-y-4">
      <h3 class="judul-bagian"><span class="grid h-7 w-7 place-items-center rounded-lg ikon-chip"><Ikon nama="ChartPie" :ukuran="15" /></span> Anggaran {{ rkas.tahun }} <span class="text-xs font-medium text-slate-500 dark:text-slate-400">· {{ rkas.versi.nama }}</span></h3>
      <GridStat :daftar="kartuRkas" ringkas :bisa-klik="false" />
      <h3 class="judul-bagian pt-2"><span class="grid h-7 w-7 place-items-center rounded-lg ikon-chip-tosca"><Ikon nama="Zap" :ukuran="15" /></span> Pintasan</h3>
      <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <RouterLink v-for="x in pintasBelanja" :key="x.ke" :to="x.ke" class="kartu group flex items-center gap-3 p-4 transition hover:-translate-y-0.5 hover:shadow-angkat">
          <span :class="['grid h-10 w-10 place-items-center rounded-xl', x.chip]"><Ikon :nama="x.ikon" :ukuran="19" /></span>
          <div class="min-w-0 flex-1"><p class="font-bold">{{ x.judul }}</p><p class="truncate text-xs text-slate-500">{{ x.ket }}</p></div>
          <Ikon nama="ChevronRight" class="text-slate-400" />
        </RouterLink>
      </div>
      <RouterLink to="/rkas/ringkasan" class="kartu flex flex-wrap items-center gap-4 p-4 transition hover:shadow-angkat">
        <span class="grid h-10 w-10 place-items-center rounded-xl ikon-chip"><Ikon nama="Scale" :ukuran="19" /></span>
        <div class="min-w-[10rem] flex-1"><p class="font-bold">Proporsi juknis</p><p class="text-xs text-slate-500">{{ rkas.versi.nama }} · Pasal 42</p></div>
        <span v-for="p in proporsi" :key="p.kunci" :class="['flex items-center gap-2 rounded-xl px-3 py-2 text-sm', p.aman ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200' : 'bg-rose-50 text-rose-800 dark:bg-rose-950/40 dark:text-rose-200']">
          <Ikon :nama="p.aman ? 'CircleCheck' : 'TriangleAlert'" :ukuran="15" /> {{ p.judul }} <b class="angka">{{ fPersen(p.persen) }}</b>
          <span class="text-xs opacity-75">({{ p.jenis === 'min' ? '≥' : '≤' }}{{ p.batas }}%)</span>
        </span>
        <Ikon nama="ChevronRight" class="text-slate-400" />
      </RouterLink>
    </section>

  </div>
</template>
