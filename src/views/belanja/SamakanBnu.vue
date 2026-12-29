<script setup>
// Belanja → Tautkan RKAS & BNU → BNU ARKAS: nomor bukti ARKAS dipasangkan ke transaksi SIBOS (utils/samakanBnu.js), ditinjau, lalu disimpan sekaligus.
// Sumber nomor: Buku Pembantu Rincian Objek Belanja; bulan yang belum ada bukunya memakai BKU ARKAS. Bisa dikembalikan.
import { ref, computed, watch, onMounted, shallowRef } from 'vue'
import { useRouter } from 'vue-router'
import { useBelanja } from '@/stores/belanja'
import { useRekon } from '@/stores/rekon'
import { useRkas } from '@/stores/rkas'
import { useAuth } from '@/stores/auth'
import { useNotifikasi } from '@/stores/notifikasi'
import { simpanBnuArkas, kembalikanBnu } from '@/services/belanja'
import { usulanBnu, dataBnu, nomorDariTeks } from '@/utils/samakanBnu'
import { teksBnu, angkaBnu } from '@/utils/bnu'
import { bnuTransaksi } from '@/utils/belanja'
import { rupiah, tanggalPendek, NAMA_BULAN } from '@/utils/format'
import { eksporExcel } from '@/utils/excel'
import { konfirmasi } from '@/utils/konfirmasi'
import Ikon from '@/components/Ikon.vue'
import GridStat from '@/components/GridStat.vue'

const router = useRouter()
const keDokumen = () => router.push('/rekonsiliasi/dokumen')
const belanja = useBelanja()
const r = useRekon()
const rkas = useRkas()
const auth = useAuth()
const notif = useNotifikasi()

const hasil = shallowRef(null)
const memuat = ref(true)
const sibuk = ref('')
const pilih = ref(new Set())
const ubahan = ref(new Map()) // id transaksi → [nomor] pilihan pengguna
const mengetik = ref('')
const bolehUbah = computed(() => auth.bisa('belanja'))
const adaSumber = computed(() => !!(r.dok.objek || r.dok.arkas))

async function hitung() {
  memuat.value = true
  try {
    await Promise.all([belanja.muat(), rkas.pastikanBerlaku().catch(() => null)])
    await r.muat(belanja.tahun)
    if (!adaSumber.value) { hasil.value = null; return }
    await new Promise((ya) => setTimeout(ya, 20)) // beri waktu layar menampilkan tanda memuat
    hasil.value = usulanBnu(belanja.daftar, r.dok)
    pilih.value = new Set(hasil.value.usulan.filter((u) => u.status !== 'sama' && u.yakin === 'tinggi').map((u) => u.id))
  } catch (e) { notif.kabari(e.message, 'galat') } finally { memuat.value = false }
}
onMounted(hitung)
watch(() => belanja.tahun, () => { ubahan.value = new Map(); hitung() })

const semua = computed(() => [
  ...(hasil.value?.usulan || []).map((u) => ({ ...u, total: u.b.total })),
  ...(hasil.value?.tanpaArkas || []).map((x) => ({ ...x, nomor: [], nota: [], status: 'arkas', yakin: '', lain: [] })),
])
const nomorPakai = (x) => ubahan.value.get(x.id) || x.nomor
const golongan = (x) => (x.status === 'arkas' ? 'arkas' : x.status === 'sama' && !ubahan.value.has(x.id) ? 'sama' : x.yakin === 'tinggi' ? 'siap' : 'pasti')
const per = (g) => semua.value.filter((x) => golongan(x) === g)
const jml = (d) => d.reduce((s, x) => s + (Number(x.total) || 0), 0)
const belumSibos = computed(() => hasil.value?.tanpaSibos || [])
const disamakan = computed(() => belanja.daftar.filter((b) => b.bnu_arkas?.waktu).sort((a, b) => String(b.bnu_arkas.waktu).localeCompare(String(a.bnu_arkas.waktu))))
const notaNomor = computed(() => new Map((hasil.value?.nota || []).map((n) => [n.n, n])))

const saring = ref('siap')
const bulan = ref(0)
const cari = ref('')
const cocok = (teks, tgl) => (!bulan.value || Number(String(tgl).slice(5, 7)) === bulan.value) && (!cari.value.trim() || teks.toLowerCase().includes(cari.value.trim().toLowerCase()))
const tampil = computed(() => per(saring.value).filter((x) => cocok([x.b.nama_pekerjaan, teksBnu(nomorPakai(x)), bnuTransaksi(x.b), x.total, ...(x.nota || []).flatMap((n) => n.baris.map((l) => l.uraian))].join(' '), x.tanggal)))
const tampilNota = computed(() => belumSibos.value.filter((n) => cocok(`BNU ${n.n} ${n.total} ${n.baris.map((l) => l.uraian).join(' ')}`, n.tanggal)))
const batas = ref(60)
watch([saring, bulan, cari], () => { batas.value = 60 })
const statistik = computed(() => [
  { judul: 'Siap disamakan', nilai: per('siap').length, sub: `${per('siap').filter((x) => x.status === 'ganti').length} diganti · ${per('siap').filter((x) => x.status === 'isi').length} diisi`, ikon: 'BadgeCheck', nada: 'sukses', s: 'siap' },
  { judul: 'Perlu dipastikan', nilai: per('pasti').length, sub: 'Ada nomor lain yang serupa', ikon: 'CircleHelp', nada: 'peringatan', s: 'pasti' },
  { judul: 'Belum ada di SIBOS', nilai: belumSibos.value.length, sub: rupiah(jml(belumSibos.value)), ikon: 'FileUp', nada: 'mawar', s: 'sibos' },
  { judul: 'Belum ada di ARKAS', nilai: per('arkas').length, sub: rupiah(jml(per('arkas'))), ikon: 'Unlink', nada: 'ungu', s: 'arkas' },
])
const SARING = computed(() => [['siap', 'Siap disamakan', 'BadgeCheck'], ['pasti', 'Perlu dipastikan', 'CircleHelp'], ['sibos', 'Belum ada di SIBOS', 'FileUp'], ['arkas', 'Belum ada di ARKAS', 'Unlink'], ['sama', `Sudah sama (${per('sama').length})`, 'CheckCheck'], ['riwayat', `Riwayat (${disamakan.value.length})`, 'History']])

// Bulan yang nomornya diambil dari BKU, atau belum punya sumber sama sekali
const singkat = (b) => NAMA_BULAN[Number(b.slice(5, 7)) - 1].slice(0, 3)
const rentangBulan = (d) => (d.length > 2 ? `${singkat(d[0])}–${singkat(d.at(-1))}` : d.map(singkat).join(', '))
const sumber = computed(() => {
  const objek = [...(r.dok.objek?.bulan || [])].sort(), bku = [...new Set((r.dok.arkas?.baris || []).map((b) => b.tanggal.slice(0, 7)))].sort()
  const perlu = [...new Set(semua.value.map((x) => String(x.tanggal).slice(0, 7)))].sort()
  return { objek, hanyaBku: bku.filter((b) => !objek.includes(b)), kosong: perlu.filter((b) => !objek.includes(b) && !bku.includes(b)), tanpaBku: objek.filter((b) => !bku.includes(b)) }
})

const terpilih = computed(() => semua.value.filter((x) => ['siap', 'pasti', 'arkas'].includes(golongan(x)) && pilih.value.has(x.id) && nomorPakai(x).length && teksBnu(nomorPakai(x)) !== teksBnu(x.lama || [])))
const terpilihTampil = computed(() => { const s = new Set(tampil.value.map((x) => x.id)); return terpilih.value.filter((x) => s.has(x.id)) })
function alih(x) { const s = new Set(pilih.value); if (s.has(x.id)) s.delete(x.id); else s.add(x.id); pilih.value = s }
function pilihSemua() {
  const bisa = tampil.value.filter((x) => nomorPakai(x).length), s = new Set(pilih.value), penuh = bisa.every((x) => s.has(x.id))
  bisa.forEach((x) => (penuh ? s.delete(x.id) : s.add(x.id)))
  pilih.value = s
}
/** Ganti nomor; bila nomor itu sedang diusulkan untuk transaksi lain, keduanya bertukar */
function pakaiNomor(x, nomor) {
  const baru = [...new Set(nomor)].sort((a, b) => a - b)
  if (!baru.length) return
  const m = new Map(ubahan.value), semula = nomorPakai(x)
  if (baru.length === 1 && semula.length === 1) { const lawan = semua.value.find((y) => y.id !== x.id && nomorPakai(y).length === 1 && nomorPakai(y)[0] === baru[0]); if (lawan) m.set(lawan.id, semula) }
  m.set(x.id, baru)
  ubahan.value = m
  pilih.value = new Set(pilih.value).add(x.id)
}
function selesaiKetik(x, teks) { mengetik.value = ''; const n = nomorDariTeks(teks); if (n.length && teksBnu(n) !== teksBnu(nomorPakai(x))) pakaiNomor(x, n) }
const asing = (x) => nomorPakai(x).filter((n) => !notaNomor.value.has(n))
/** Nomor yang sama terpakai di transaksi lain */
const ganda = computed(() => {
  const m = new Map()
  semua.value.forEach((x) => { const n = nomorPakai(x); if (n.length === 1) m.set(n[0], (m.get(n[0]) || 0) + 1) })
  return m
})
const uraianNota = (n) => [...new Set(n.baris.map((l) => l.uraian))].join('; ')
const kegiatan = (n) => { const k = [...new Set(n.baris.map((l) => l.kegiatan).filter(Boolean))]; return k.map((x) => rkas.nama.kegiatan?.(x) || x).join('; ') }
const labelNota = (no) => { const n = notaNomor.value.get(no); return n ? `BNU ${no} · ${tanggalPendek(n.tanggal)} · ${kegiatan(n) || uraianNota(n)}` : `BNU ${no}` }

async function samakan() {
  const d = terpilihTampil.value
  if (!d.length) return
  const ganti = d.filter((x) => x.lama?.length).length
  if (!(await konfirmasi(`Samakan BNU ${d.length} transaksi dengan ARKAS?${ganti ? ` ${ganti} di antaranya menggantikan nomor lama; kwitansi besar dan sampul yang sudah dicetak perlu dicetak ulang.` : ''} Nilai dan pajaknya tidak berubah, dan bisa dikembalikan.`, { nada: 'info', ya: 'Samakan', judul: 'Samakan BNU' }))) return
  sibuk.value = 'simpan'
  try {
    const siap = d.map((x) => ({ b: belanja.daftar.find((y) => y.id === x.id), x })).filter((y) => y.b).map(({ b, x }) => ({ b, data: dataBnu(b, nomorPakai(x)) }))
    const baru = await simpanBnuArkas(siap)
    baru.forEach((b) => belanja.ganti(b))
    ubahan.value = new Map([...ubahan.value].filter(([id]) => !baru.some((b) => b.id === id)))
    notif.kabari(`BNU ${baru.length} transaksi sudah sama dengan ARKAS.`)
    await hitung()
  } catch (e) { notif.kabari(e.message, 'galat') } finally { sibuk.value = '' }
}
const terakhir = computed(() => disamakan.value.filter((b) => b.bnu_arkas.waktu === disamakan.value[0]?.bnu_arkas.waktu))
async function kembalikan(d) {
  if (!d.length || !(await konfirmasi(d.length > 1 ? `Kembalikan BNU ${d.length} transaksi yang terakhir disamakan?` : `Kembalikan BNU "${d[0].nama_pekerjaan}"?`, { judul: 'Kembalikan BNU', ya: 'Kembalikan', nada: 'peringatan' }))) return
  sibuk.value = 'kembali'
  try { (await kembalikanBnu(d)).forEach((b) => belanja.ganti(b)); notif.kabari(`BNU ${d.length} transaksi dikembalikan.`); await hitung() } catch (e) { notif.kabari(e.message, 'galat') } finally { sibuk.value = '' }
}
async function unduhBelum() {
  const kolom = [{ judul: 'BNU', lebar: 11, nilai: (x) => `BNU ${x.n}` }, { judul: 'Tanggal ARKAS', lebar: 14, nilai: (x) => x.tanggal, jenis: 'tanggal' }, { judul: 'Kegiatan', lebar: 34, nilai: (x) => rkas.nama.kegiatan?.(x.l.kegiatan) || x.l.kegiatan }, { judul: 'Uraian', lebar: 52, nilai: (x) => x.l.uraian }, { judul: 'Jumlah', lebar: 16, nilai: (x) => x.l.jumlah, jenis: 'uang' }]
  try { await eksporExcel({ judul: `Belanja ARKAS belum ada di SIBOS ${r.tahun}`, namaBerkas: `Belum ada di SIBOS ${r.tahun}.xlsx`, kolom, baris: tampilNota.value.flatMap((n) => n.baris.map((l) => ({ ...n, l }))) }) } catch (e) { notif.kabari(e.message, 'galat') }
}
</script>

<template>
  <div class="space-y-4">
    <div v-if="!memuat && !adaSumber" class="kartu flex flex-col items-center gap-3 p-8 text-center text-sm text-slate-500">
      <Ikon nama="Hash" :ukuran="34" class="text-fuchsia-500" /> Unggah Buku Pembantu Rincian Objek Belanja dari ARKAS untuk mengambil nomor BNU.
      <button class="tombol-utama" @click="keDokumen()"><Ikon nama="Upload" :ukuran="17" /> Unggah dokumen</button>
    </div>
    <template v-else>
      <GridStat :daftar="statistik" :memuat="memuat" :aktif="(s) => saring === s.s" @klik="(s) => (saring = s.s)" />

      <div class="kartu space-y-3 p-3" data-tur="bnu-alat">
        <div class="flex flex-wrap items-center gap-2">
          <div class="relative min-w-[13rem] flex-1">
            <Ikon nama="Search" :ukuran="17" class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input v-model="cari" type="search" class="masukan pl-9" placeholder="Cari transaksi, BNU, uraian ARKAS…" aria-label="Cari transaksi" />
          </div>
          <select v-model.number="bulan" class="masukan w-auto py-2.5" aria-label="Bulan"><option :value="0">Semua bulan</option><option v-for="(n, i) in NAMA_BULAN" :key="i" :value="i + 1">{{ n }}</option></select>
          <template v-if="bolehUbah && ['siap', 'pasti', 'arkas'].includes(saring)">
            <button v-if="saring !== 'arkas'" type="button" class="tombol-garis" :disabled="memuat || !tampil.length" @click="pilihSemua"><Ikon nama="ListChecks" :ukuran="17" class="text-biru" /> Pilih semua</button>
            <button type="button" class="tombol-utama" :disabled="memuat || !!sibuk || !terpilihTampil.length" @click="samakan"><Ikon :nama="sibuk === 'simpan' ? 'RefreshCw' : 'CheckCheck'" :ukuran="17" :class="sibuk === 'simpan' && 'animate-spin'" /> Samakan {{ terpilihTampil.length || '' }}</button>
          </template>
          <button v-else-if="saring === 'sibos'" type="button" class="tombol-garis" :disabled="!tampilNota.length" @click="unduhBelum"><Ikon nama="FileSpreadsheet" :ukuran="17" class="text-emerald-600" /> Excel</button>
          <button v-else-if="saring === 'riwayat' && bolehUbah && terakhir.length > 1" type="button" class="tombol-garis" :disabled="!!sibuk" @click="kembalikan(terakhir)"><Ikon nama="Undo2" :ukuran="17" class="text-amber-600" /> Kembalikan {{ terakhir.length }} terakhir</button>
        </div>
        <div class="tanpa-penggulir flex gap-1.5 overflow-x-auto">
          <button v-for="[k, l, ik] in SARING" :key="k" type="button" @click="saring = k"
                  :class="['flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition',
                           saring === k ? 'border-fuchsia-300 bg-fuchsia-50 text-fuchsia-800 dark:border-fuchsia-500/40 dark:bg-fuchsia-400/15 dark:text-fuchsia-200' : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900 dark:border-slate-700 dark:bg-transparent dark:text-slate-300']"><Ikon :nama="ik" :ukuran="13" /> {{ l }}</button>
        </div>
        <p v-if="hasil" class="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
          <span v-if="sumber.objek.length" class="lencana bg-fuchsia-50 text-fuchsia-700 dark:bg-fuchsia-950/40 dark:text-fuchsia-300"><Ikon nama="NotebookTabs" :ukuran="12" /> Rincian objek {{ rentangBulan(sumber.objek) }}</span>
          <span v-if="sumber.hanyaBku.length" class="lencana bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-200"><Ikon nama="BookOpenText" :ukuran="12" /> BKU ARKAS {{ rentangBulan(sumber.hanyaBku) }}</span>
          <span>{{ hasil.nota.length }} nomor bukti</span>
          <button v-if="sumber.kosong.length" type="button" class="lencana bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300" @click="keDokumen()"><Ikon nama="FileUp" :ukuran="12" /> {{ rentangBulan(sumber.kosong) }} belum diunggah</button>
        </p>
      </div>

      <div v-if="memuat" class="kartu flex items-center justify-center gap-2 p-10 text-sm text-slate-500"><Ikon nama="RefreshCw" :ukuran="18" class="animate-spin text-biru" /> Memasangkan transaksi dengan nomor bukti ARKAS…</div>

      <!-- Ada di ARKAS, belum ada di SIBOS -->
      <div v-else-if="saring === 'sibos'" class="kartu overflow-hidden">
        <p v-if="!tampilNota.length" class="p-8 text-center text-sm text-slate-500">Semua belanja ARKAS sudah ada di SIBOS.</p>
        <ul class="divide-y divide-slate-100 dark:divide-slate-800">
          <li v-for="n in tampilNota.slice(0, batas)" :key="`${n.n}${n.tanggal}`" class="flex items-start gap-3 px-4 py-2.5 text-sm">
            <span class="lencana kode mt-0.5 w-20 shrink-0 justify-center bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300">BNU {{ n.n }}</span>
            <span class="min-w-0 flex-1"><span v-for="(l, i) in n.baris" :key="i" class="flex justify-between gap-3"><span class="min-w-0 leading-snug">{{ l.uraian }}</span><span v-if="n.baris.length > 1" class="angka shrink-0 text-xs text-slate-500">{{ rupiah(l.jumlah) }}</span></span>
              <span class="text-[11px] text-slate-500">{{ tanggalPendek(n.tanggal) }}<template v-if="kegiatan(n)"> · {{ kegiatan(n) }}</template><template v-if="n.sebagian"> · sebagian isi nota</template></span></span>
            <b class="angka shrink-0">{{ rupiah(n.total) }}</b>
          </li>
        </ul>
        <button v-if="tampilNota.length > batas" type="button" class="flex w-full items-center justify-center gap-1.5 border-t border-slate-100 p-3 text-xs font-semibold text-biru dark:border-slate-800" @click="batas += 80"><Ikon nama="ChevronDown" :ukuran="15" /> Tampilkan lagi</button>
      </div>

      <!-- Riwayat -->
      <div v-else-if="saring === 'riwayat'" class="kartu overflow-hidden">
        <p v-if="!disamakan.length" class="p-8 text-center text-sm text-slate-500">Belum ada BNU yang disamakan.</p>
        <ul class="divide-y divide-slate-100 dark:divide-slate-800">
          <li v-for="b in disamakan.slice(0, batas)" :key="b.id" class="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5 text-sm">
            <RouterLink :to="`/belanja/lihat/${b.id}`" class="min-w-0 flex-1 basis-52 truncate font-medium hover:text-biru">{{ b.nama_pekerjaan }}</RouterLink>
            <span class="kode flex items-center gap-1.5 text-xs"><span class="text-slate-400">{{ angkaBnu(Object.values(b.bnu_arkas.sebelum || {}).find(Boolean)) || 'kosong' }}</span><Ikon nama="ArrowRight" :ukuran="13" class="text-slate-400" /><b>{{ bnuTransaksi(b) }}</b></span>
            <button v-if="bolehUbah" type="button" class="tombol-garis px-2.5 py-1 text-xs" :disabled="!!sibuk" @click="kembalikan([b])"><Ikon nama="Undo2" :ukuran="14" class="text-amber-600" /> Kembalikan</button>
          </li>
        </ul>
        <button v-if="disamakan.length > batas" type="button" class="flex w-full items-center justify-center gap-1.5 border-t border-slate-100 p-3 text-xs font-semibold text-biru dark:border-slate-800" @click="batas += 80"><Ikon nama="ChevronDown" :ukuran="15" /> Tampilkan lagi</button>
      </div>

      <div v-else-if="!tampil.length" class="kartu flex flex-col items-center gap-3 p-10 text-center">
        <span class="grid h-14 w-14 place-items-center rounded-2xl ikon-chip-sukses"><Ikon nama="BadgeCheck" :ukuran="26" /></span>
        <p class="font-semibold">Tidak ada transaksi pada saringan ini.</p>
      </div>

      <!-- Usulan -->
      <div v-else class="kartu overflow-hidden" data-tur="bnu-usulan">
        <p v-if="saring === 'pasti'" class="flex items-start gap-2 border-b border-slate-100 p-3 text-xs text-slate-600 dark:border-slate-800 dark:text-slate-300"><Ikon nama="Info" :ukuran="15" class="mt-px shrink-0 text-amber-600" /> <span>ARKAS menulis semua transpor dengan nama yang sama. Pilih nomor yang kegiatannya cocok; nomor yang bertukar disesuaikan otomatis.<template v-if="sumber.tanpaBku.length"> Unggah BKU ARKAS {{ rentangBulan(sumber.tanpaBku) }} supaya nama kegiatannya tampil.</template></span></p>
        <ul class="divide-y divide-slate-100 dark:divide-slate-800">
          <li v-for="x in tampil.slice(0, batas)" :key="x.id" :class="['flex items-start gap-3 px-3 py-3 sm:px-4', pilih.has(x.id) && golongan(x) !== 'sama' && nomorPakai(x).length && 'bg-emerald-50/50 dark:bg-emerald-950/15']">
            <input v-if="bolehUbah && golongan(x) !== 'sama'" type="checkbox" class="mt-0.5 h-5 w-5 shrink-0 accent-emerald-600" :checked="pilih.has(x.id) && !!nomorPakai(x).length" :disabled="!nomorPakai(x).length" :aria-label="`Pilih ${x.b.nama_pekerjaan}`" @change="alih(x)" />
            <div class="min-w-0 flex-1 sm:grid sm:grid-cols-[minmax(0,1fr)_15rem_7.5rem] sm:items-start sm:gap-4">
              <div class="min-w-0">
                <RouterLink :to="`/belanja/lihat/${x.id}`" class="block text-sm font-semibold leading-snug hover:text-biru">{{ x.b.nama_pekerjaan }}</RouterLink>
                <p class="mt-0.5 text-xs text-slate-500">{{ tanggalPendek(x.tanggal) }}<template v-if="x.nota.length && !ubahan.has(x.id)"> · ARKAS {{ tanggalPendek(x.nota[0].tanggal) }}: {{ [...new Set(x.nota.map(uraianNota))].join('; ').slice(0, 110) }}</template></p>
                <RouterLink v-if="x.salahTahun" :to="`/belanja/${x.b.jenis === 'honor' ? 'honor/' : ''}ubah/${x.id}`" class="mt-1 flex items-center gap-1 text-xs font-semibold text-rose-600"><Ikon nama="CalendarRange" :ukuran="13" /> Tanggal lunas {{ tanggalPendek(x.lunas) }} di luar tahun {{ x.b.tahun }}. Perbaiki</RouterLink>
                <p v-if="x.mirip && !ubahan.has(x.id)" class="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-amber-700 dark:text-amber-300"><span class="flex items-center gap-1"><Ikon nama="CircleHelp" :ukuran="13" /> Mungkin BNU {{ x.mirip.n }}, tetapi nilainya {{ rupiah(x.mirip.total) }}</span>
                  <button v-if="bolehUbah" type="button" class="font-semibold underline" @click="pakaiNomor(x, [x.mirip.n])">Pakai nomor ini</button></p>
                <select v-if="bolehUbah && golongan(x) === 'pasti' && x.lain.length" class="masukan mt-1.5 w-full py-1.5 text-xs sm:max-w-md" :aria-label="`Nomor lain untuk ${x.b.nama_pekerjaan}`" :value="nomorPakai(x)[0]" @change="pakaiNomor(x, [Number($event.target.value)])">
                  <option v-for="no in [...new Set([...x.nomor, ...nomorPakai(x), ...x.lain])].sort((a, b) => a - b)" :key="no" :value="no">{{ labelNota(no) }}</option>
                </select>
                <p v-if="ubahan.has(x.id) && asing(x).length" class="mt-1 flex items-center gap-1 text-xs font-semibold text-rose-600"><Ikon nama="CircleAlert" :ukuran="13" /> BNU {{ asing(x).join(', ') }} tidak ada di ARKAS</p>
                <p v-else-if="nomorPakai(x).length === 1 && ganda.get(nomorPakai(x)[0]) > 1" class="mt-1 flex items-center gap-1 text-xs text-sky-700 dark:text-sky-300"><Ikon nama="Link" :ukuran="13" /> Nomor ini dipakai {{ ganda.get(nomorPakai(x)[0]) }} transaksi; kwitansi besarnya digabung</p>
              </div>
              <div class="mt-1.5 flex items-center gap-2 text-sm sm:mt-0">
                <input v-if="mengetik === x.id" class="masukan kode w-32 py-1 text-sm" :value="angkaBnu(teksBnu(nomorPakai(x)))" placeholder="mis. 16-20" aria-label="Nomor BNU" @vue:mounted="({ el }) => el.focus()" @keydown.enter="$event.target.blur()" @blur="selesaiKetik(x, $event.target.value)" />
                <template v-else>
                  <span v-if="golongan(x) !== 'sama'" class="kode text-xs text-slate-400">{{ x.lama?.length ? angkaBnu(teksBnu(x.lama)) : 'kosong' }}</span>
                  <Ikon v-if="golongan(x) !== 'sama'" nama="ArrowRight" :ukuran="14" class="shrink-0 text-slate-400" />
                  <b v-if="nomorPakai(x).length" class="kode">{{ teksBnu(nomorPakai(x)) }}</b><span v-else class="text-xs text-slate-400">belum ada</span>
                  <button v-if="bolehUbah && golongan(x) !== 'sama'" type="button" class="grid h-7 w-7 shrink-0 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-biru dark:hover:bg-slate-800" title="Ketik nomor" :aria-label="`Ketik BNU ${x.b.nama_pekerjaan}`" @click="mengetik = x.id"><Ikon nama="Pencil" :ukuran="14" /></button>
                </template>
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
