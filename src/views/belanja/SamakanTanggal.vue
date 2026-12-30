<script setup>
// Belanja → Tautan → Tanggal Bank: SIBOS sebagai penghubung rekening koran (rujukan pertama), BKU ARKAS, dan jurnal bendahara.
// Setiap transaksi dipasangkan ke transfernya (utils/samakanTanggal.js); tanggal lunas yang berbeda bisa disamakan sekaligus dan dikembalikan.
import { ref, computed, watch, onMounted, shallowRef } from 'vue'
import { useRouter } from 'vue-router'
import { useBelanja } from '@/stores/belanja'
import { useRekon } from '@/stores/rekon'
import { useAuth } from '@/stores/auth'
import { useNotifikasi } from '@/stores/notifikasi'
import { simpanTanggalBank, kembalikanTanggal } from '@/services/belanja'
import { usulanTanggal, dataTanggal, totalSumber } from '@/utils/samakanTanggal'
import { bnuTransaksi } from '@/utils/belanja'
import { rupiah, tanggalPendek, NAMA_BULAN } from '@/utils/format'
import { eksporExcel } from '@/utils/excel'
import { konfirmasi } from '@/utils/konfirmasi'
import Ikon from '@/components/Ikon.vue'

const router = useRouter()
const belanja = useBelanja()
const r = useRekon()
const auth = useAuth()
const notif = useNotifikasi()

const hasil = shallowRef(null)
const memuat = ref(true)
const sibuk = ref('')
const pilih = ref(new Set())
const bolehUbah = computed(() => auth.bisa('belanja'))

async function hitung() {
  memuat.value = true
  try {
    await belanja.muat()
    await r.muat(belanja.tahun)
    if (!r.dok.koran) { hasil.value = null; return }
    await new Promise((ya) => setTimeout(ya, 20)) // beri waktu layar menampilkan tanda memuat
    hasil.value = usulanTanggal(belanja.daftar, r.dok)
    pilih.value = new Set(hasil.value.usulan.filter((u) => golongan(u) === 'beda').map((u) => u.id))
  } catch (e) { notif.kabari(e.message, 'galat') } finally { memuat.value = false }
}
onMounted(hitung)
watch(() => belanja.tahun, hitung)

/* ---------- Jumlah setahun menurut empat sumber ---------- */
const total = computed(() => (memuat.value ? null : totalSumber(belanja.daftar, r.dok)))
const SUMBER = [
  ['koran', 'Rekening koran', 'Landmark', 'from-cyan-500 to-sky-600'], ['arkas', 'BKU ARKAS', 'BookOpenText', 'from-amber-400 to-orange-500'],
  ['jurnal', 'Jurnal', 'NotebookPen', 'from-violet-500 to-fuchsia-600'], ['sibos', 'SIBOS', 'Link2', 'from-emerald-500 to-teal-600'],
]
const selisih = (k) => (k === 'koran' || total.value?.koran == null || total.value[k] == null ? null : total.value[k] - total.value.koran)

/* ---------- Daftar ---------- */
const golongan = (u) => (u.status === 'sama' ? 'sama' : u.yakin === 'tinggi' ? 'beda' : 'pasti')
const per = (g) => (hasil.value?.usulan || []).filter((u) => golongan(u) === g)
const riwayat = computed(() => belanja.daftar.filter((b) => b.tgl_bank?.waktu && b.tgl_bank.sebelum?.tgl_lunas !== b.tgl_lunas).sort((a, b) => String(b.tgl_bank.waktu).localeCompare(String(a.tgl_bank.waktu))))
const saring = ref('beda')
const bulan = ref(0)
const cari = ref('')
const batas = ref(60)
watch([saring, bulan, cari], () => { batas.value = 60 })
const SARING = computed(() => [
  ['beda', 'Berbeda', 'CalendarClock', per('beda').length], ['pasti', 'Perlu dipastikan', 'CircleHelp', per('pasti').length],
  ['sibos', 'Hanya di bank', 'Landmark', hasil.value?.tanpaSibos.length || 0], ['bank', 'Hanya di SIBOS', 'Unlink', hasil.value?.tanpaBank.length || 0],
  ['sama', 'Sudah sama', 'CheckCheck', per('sama').length], ['riwayat', 'Riwayat', 'History', riwayat.value.length],
])
const cocok = (teks, tgl) => (!bulan.value || Number(String(tgl).slice(5, 7)) === bulan.value) && (!cari.value.trim() || teks.toLowerCase().includes(cari.value.trim().toLowerCase()))
const tampil = computed(() => (saring.value === 'bank' ? hasil.value?.tanpaBank || [] : per(saring.value)).filter((x) => cocok([x.b.nama_pekerjaan, x.total, bnuTransaksi(x.b), ...(x.bank || []).map((k) => k.label)].join(' '), x.tanggal)))
const tampilBank = computed(() => (hasil.value?.tanpaSibos || []).filter((k) => cocok(`${k.label} ${k.nilai}`, k.tanggal)))
const terpilih = computed(() => (['beda', 'pasti'].includes(saring.value) ? tampil.value.filter((x) => pilih.value.has(x.id)) : []))
function alih(x) { const s = new Set(pilih.value); if (s.has(x.id)) s.delete(x.id); else s.add(x.id); pilih.value = s }
function pilihSemua() {
  const s = new Set(pilih.value), penuh = tampil.value.every((x) => s.has(x.id))
  tampil.value.forEach((x) => (penuh ? s.delete(x.id) : s.add(x.id)))
  pilih.value = s
}

async function samakan() {
  const d = terpilih.value
  if (!d.length) return
  const pindah = d.filter((x) => x.lunas.slice(0, 7) !== x.tanggal.slice(0, 7)).length
  if (!(await konfirmasi(`Samakan tanggal lunas ${d.length} transaksi dengan rekening koran?${pindah ? ` ${pindah} di antaranya berpindah bulan.` : ''} Tanggal kwitansi ikut, jadi kwitansi yang sudah dicetak perlu dicetak ulang. Nilainya tidak berubah, dan bisa dikembalikan.`, { nada: 'info', ya: 'Samakan', judul: 'Samakan tanggal lunas' }))) return
  sibuk.value = 'simpan'
  try {
    const siap = d.map((x) => ({ b: belanja.daftar.find((y) => y.id === x.id), x })).filter((y) => y.b).map(({ b, x }) => ({ b, data: dataTanggal(b, x.tanggal) }))
    const baru = await simpanTanggalBank(siap)
    baru.forEach((b) => belanja.ganti(b))
    notif.kabari(`Tanggal lunas ${baru.length} transaksi sudah sama dengan rekening koran.`)
    await hitung()
  } catch (e) { notif.kabari(e.message, 'galat') } finally { sibuk.value = '' }
}
const terakhir = computed(() => riwayat.value.filter((b) => b.tgl_bank.waktu === riwayat.value[0]?.tgl_bank.waktu))
async function kembalikan(d) {
  if (!d.length || !(await konfirmasi(d.length > 1 ? `Kembalikan tanggal lunas ${d.length} transaksi yang terakhir disamakan?` : `Kembalikan tanggal lunas "${d[0].nama_pekerjaan}"?`, { judul: 'Kembalikan tanggal', ya: 'Kembalikan', nada: 'peringatan' }))) return
  sibuk.value = 'kembali'
  try { (await kembalikanTanggal(d)).forEach((b) => belanja.ganti(b)); notif.kabari(`Tanggal ${d.length} transaksi dikembalikan.`); await hitung() } catch (e) { notif.kabari(e.message, 'galat') } finally { sibuk.value = '' }
}
const bayar = (x) => x.bank.map((k) => `${tanggalPendek(k.tanggal)} ${rupiah(k.nilai)}`).join('; ')
async function unduh() {
  const tgl = (judul, f) => ({ judul, lebar: 13, nilai: f, jenis: 'tanggal' })
  const kolom = [{ judul: 'Transaksi', lebar: 62, nilai: (x) => x.b.nama_pekerjaan }, { judul: 'Jumlah', lebar: 16, nilai: (x) => x.total, jenis: 'uang' }, tgl('Bank', (x) => (x.bank ? x.tanggal : '')), tgl('ARKAS', (x) => x.arkas), tgl('Jurnal', (x) => x.jurnal), tgl('SIBOS', (x) => x.lunas),
    { judul: 'BNU', lebar: 14, nilai: (x) => bnuTransaksi(x.b) }, { judul: 'Pembayaran di bank', lebar: 48, nilai: (x) => (x.bank ? bayar(x) : 'tidak ditemukan') }]
  try { await eksporExcel({ judul: `Banding bank ARKAS jurnal SIBOS ${r.tahun}`, namaBerkas: `Banding bank ARKAS jurnal SIBOS ${r.tahun}.xlsx`, kolom, baris: [...hasil.value.usulan, ...hasil.value.tanpaBank].sort((a, b) => a.tanggal.localeCompare(b.tanggal)) }) } catch (e) { notif.kabari(e.message, 'galat') }
}
const TANDA = { arkas: ['ARKAS', 'text-[#B7820A]'], jurnal: ['Jurnal', 'text-violet-600 dark:text-violet-300'] }
</script>

<template>
  <div class="space-y-4">
    <div v-if="!memuat && !hasil" class="kartu flex flex-col items-center gap-3 p-8 text-center text-sm text-slate-500">
      <Ikon nama="Landmark" :ukuran="34" class="text-cyan-600" /> Unggah rekening koran untuk membandingkan tanggal lunas.
      <button class="tombol-utama" @click="router.push('/rekonsiliasi/dokumen')"><Ikon nama="Upload" :ukuran="17" /> Unggah dokumen</button>
    </div>
    <template v-else>
      <section class="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label="Uang keluar setahun menurut empat sumber" data-tur="bank-total">
        <div v-for="[k, l, ik, w] in SUMBER" :key="k" class="kartu p-3.5">
          <p class="flex items-center gap-2 text-xs text-slate-500"><span :class="['grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-gradient-to-br text-white', w]"><Ikon :nama="ik" :ukuran="16" /></span>{{ l }}</p>
          <p class="angka mt-2 whitespace-nowrap text-sm font-bold sm:text-base">{{ total?.[k] == null ? '—' : rupiah(total[k]) }}</p>
          <p v-if="k === 'koran'" class="text-[11px] text-slate-500">rujukan</p>
          <p v-else-if="selisih(k) != null" :class="['angka text-[11px] font-semibold', selisih(k) ? 'text-rose-600' : 'text-emerald-600']">{{ selisih(k) ? `selisih ${rupiah(selisih(k))}` : 'sama dengan bank' }}</p>
        </div>
      </section>

      <div class="kartu space-y-3 p-3">
        <div class="flex flex-wrap items-center gap-2">
          <div class="relative min-w-[13rem] flex-1">
            <Ikon nama="Search" :ukuran="17" class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input v-model="cari" type="search" class="masukan pl-9" placeholder="Cari transaksi, penerima, jumlah…" aria-label="Cari transaksi" />
          </div>
          <select v-model.number="bulan" class="masukan w-auto py-2.5" aria-label="Bulan"><option :value="0">Semua bulan</option><option v-for="(n, i) in NAMA_BULAN" :key="i" :value="i + 1">{{ n }}</option></select>
          <button type="button" class="tombol-garis" :disabled="!hasil" @click="unduh"><Ikon nama="FileSpreadsheet" :ukuran="17" class="text-emerald-600" /> Excel</button>
          <template v-if="bolehUbah && ['beda', 'pasti'].includes(saring)">
            <button type="button" class="tombol-garis" :disabled="memuat || !tampil.length" @click="pilihSemua"><Ikon nama="ListChecks" :ukuran="17" class="text-biru" /> Pilih semua</button>
            <button type="button" class="tombol-utama" :disabled="memuat || !!sibuk || !terpilih.length" @click="samakan"><Ikon :nama="sibuk === 'simpan' ? 'RefreshCw' : 'CheckCheck'" :ukuran="17" :class="sibuk === 'simpan' && 'animate-spin'" /> Samakan {{ terpilih.length || '' }}</button>
          </template>
          <button v-else-if="saring === 'riwayat' && bolehUbah && terakhir.length > 1" type="button" class="tombol-garis" :disabled="!!sibuk" @click="kembalikan(terakhir)"><Ikon nama="Undo2" :ukuran="17" class="text-amber-600" /> Kembalikan {{ terakhir.length }} terakhir</button>
        </div>
        <div class="tanpa-penggulir flex gap-1.5 overflow-x-auto">
          <button v-for="[k, l, ik, n] in SARING" :key="k" type="button" @click="saring = k"
                  :class="['flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition',
                           saring === k ? 'border-cyan-300 bg-cyan-50 text-cyan-800 dark:border-cyan-500/40 dark:bg-cyan-400/15 dark:text-cyan-200' : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900 dark:border-slate-700 dark:bg-transparent dark:text-slate-300']"><Ikon :nama="ik" :ukuran="14" /> {{ l }} <span class="angka opacity-70">{{ n }}</span></button>
        </div>
      </div>

      <div v-if="memuat" class="kartu flex items-center justify-center gap-2 p-10 text-sm text-slate-500"><Ikon nama="RefreshCw" :ukuran="18" class="animate-spin" /> Mencocokkan dengan rekening koran…</div>

      <!-- Transfer bank tanpa transaksi SIBOS -->
      <div v-else-if="saring === 'sibos' && tampilBank.length" class="kartu overflow-hidden">
        <ul class="divide-y divide-slate-100 dark:divide-slate-800">
          <li v-for="k in tampilBank.slice(0, batas)" :key="k.id" class="flex items-start gap-3 px-4 py-2.5 text-sm">
            <span class="w-20 shrink-0 text-xs text-slate-500">{{ tanggalPendek(k.tanggal) }}</span><span class="min-w-0 flex-1 leading-snug">{{ k.label }}</span><b class="angka shrink-0">{{ rupiah(k.nilai) }}</b>
          </li>
        </ul>
      </div>

      <!-- Riwayat -->
      <div v-else-if="saring === 'riwayat' && riwayat.length" class="kartu overflow-hidden">
        <ul class="divide-y divide-slate-100 dark:divide-slate-800">
          <li v-for="b in riwayat.slice(0, batas)" :key="b.id" class="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5 text-sm">
            <RouterLink :to="`/belanja/lihat/${b.id}`" class="min-w-0 flex-1 basis-52 font-medium leading-snug hover:text-biru">{{ b.nama_pekerjaan }}</RouterLink>
            <span class="flex items-center gap-1.5 text-xs"><span class="text-slate-400">{{ tanggalPendek(b.tgl_bank.sebelum?.tgl_lunas) || 'kosong' }}</span><Ikon nama="ArrowRight" :ukuran="13" class="text-slate-400" /><b>{{ tanggalPendek(b.tgl_lunas) }}</b></span>
            <button v-if="bolehUbah" type="button" class="tombol-garis px-2.5 py-1 text-xs" :disabled="!!sibuk" @click="kembalikan([b])"><Ikon nama="Undo2" :ukuran="14" class="text-amber-600" /> Kembalikan</button>
          </li>
        </ul>
      </div>

      <div v-else-if="['sibos', 'riwayat'].includes(saring) || !tampil.length" class="kartu flex flex-col items-center gap-3 p-10 text-center">
        <span class="grid h-14 w-14 place-items-center rounded-2xl ikon-chip-sukses"><Ikon nama="BadgeCheck" :ukuran="26" /></span>
        <p class="font-semibold">Tidak ada transaksi pada saringan ini.</p>
      </div>

      <!-- Transaksi -->
      <div v-else class="kartu overflow-hidden" data-tur="bank-usulan">
        <ul class="divide-y divide-slate-100 dark:divide-slate-800">
          <li v-for="x in tampil.slice(0, batas)" :key="x.id" :class="['flex items-start gap-3 px-3 py-3 sm:px-4', ['beda', 'pasti'].includes(saring) && pilih.has(x.id) && 'bg-cyan-50/50 dark:bg-cyan-950/15']">
            <input v-if="bolehUbah && ['beda', 'pasti'].includes(saring)" type="checkbox" class="mt-0.5 h-5 w-5 shrink-0 accent-cyan-600" :checked="pilih.has(x.id)" :aria-label="`Pilih ${x.b.nama_pekerjaan}`" @change="alih(x)" />
            <div class="min-w-0 flex-1 sm:grid sm:grid-cols-[minmax(0,1fr)_13rem_7.5rem] sm:items-start sm:gap-4">
              <div class="min-w-0">
                <RouterLink :to="`/belanja/lihat/${x.id}`" class="block text-sm font-semibold leading-snug hover:text-biru">{{ x.b.nama_pekerjaan }}</RouterLink>
                <p v-if="x.bank" class="mt-0.5 text-xs text-slate-500"><template v-if="x.bank.length > 1">{{ x.bank.length }} pembayaran: {{ bayar(x) }}</template><template v-else>{{ x.bank[0].label }}</template></p>
                <p v-if="x.pasti" class="mt-1 flex items-start gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300"><Ikon nama="BadgeCheck" :ukuran="13" class="mt-0.5 shrink-0" /> Dipastikan bendahara: {{ x.pasti }}</p>
                <p v-else-if="x.langgar?.length" class="mt-1 flex items-center gap-1 text-xs font-semibold text-amber-700 dark:text-amber-300"><Ikon nama="TriangleAlert" :ukuran="13" /> {{ x.langgar.join(', ') }} di SIBOS jatuh sesudah tanggal bank</p>
                <p v-else-if="x.lemah" class="mt-1 flex items-center gap-1 text-xs text-amber-700 dark:text-amber-300"><Ikon nama="CircleHelp" :ukuran="13" /> Uraian di bank berbeda, hanya nilainya yang sama</p>
              </div>
              <div class="mt-1.5 text-sm sm:mt-0">
                <p class="flex items-center gap-1.5"><b v-if="x.pasti">{{ tanggalPendek(x.lunas) }}</b><template v-else><template v-if="x.lunas !== x.tanggal || !x.bank"><span class="text-xs text-slate-400">{{ tanggalPendek(x.lunas) }}</span><Ikon v-if="x.bank" nama="ArrowRight" :ukuran="14" class="shrink-0 text-slate-400" /></template><b v-if="x.bank">{{ tanggalPendek(x.tanggal) }}</b></template></p>
                <p class="mt-0.5 flex flex-wrap gap-x-3 text-[11px]"><template v-for="(t, k) in TANDA" :key="k"><span v-if="x[k]" :class="x[k] === x.tanggal ? 'text-slate-500' : 'font-semibold ' + t[1]">{{ t[0] }} {{ tanggalPendek(x[k]) }}</span></template></p>
              </div>
              <b class="angka mt-1 block text-sm sm:mt-0 sm:text-right">{{ rupiah(x.total) }}</b>
            </div>
          </li>
        </ul>
        <button v-if="tampil.length > batas" type="button" class="flex w-full items-center justify-center gap-1.5 border-t border-slate-100 p-3 text-xs font-semibold text-biru dark:border-slate-800" @click="batas += 80"><Ikon nama="ChevronDown" :ukuran="15" /> Tampilkan {{ Math.min(80, tampil.length - batas) }} lagi dari {{ tampil.length - batas }}</button>
      </div>
    </template>
  </div>
</template>
