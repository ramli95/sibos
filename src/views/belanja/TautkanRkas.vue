<script setup>
// Belanja → Tautkan RKAS & BNU → Uraian RKAS: transaksi yang belum/keliru bertaut dicarikan uraian RKAS berlaku yang nilainya tepat sama.
// Usulan dihitung di perangkat (utils/tautRkas.js); yang tersimpan hanya yang disetujui, dan bisa dibatalkan.
import { ref, computed, watch, onMounted, onBeforeUnmount, shallowRef } from 'vue'
import { useBelanja } from '@/stores/belanja'
import { useRkas } from '@/stores/rkas'
import { useRekon } from '@/stores/rekon'
import { useNotifikasi } from '@/stores/notifikasi'
import { muatUraian } from '@/services/rkas'
import { simpanTautanRkas, batalkanTautanRkas } from '@/services/belanja'
import { terapkanTautan, barisUsulan } from '@/utils/tautRkas'
import { tanggalRealisasi, jumlahKeluar } from '@/utils/belanja'
import { rupiah, tanggalPendek, NAMA_BULAN } from '@/utils/format'
import { konfirmasi } from '@/utils/konfirmasi'
import Ikon from '@/components/Ikon.vue'
import GridStat from '@/components/GridStat.vue'
import UbahTautan from '@/components/belanja/UbahTautan.vue'

const belanja = useBelanja()
const rkas = useRkas()
const rekon = useRekon()
const notif = useNotifikasi()

const uraian = shallowRef([])
const hasil = shallowRef(null)
const memuat = ref(true)
const galat = ref('')
const sibuk = ref('')
const pilih = ref(new Set())
const ubahan = ref(new Map()) // id transaksi → usulan yang diubah pengguna
const buka = ref(new Set())
const editor = ref(null)
const namaKeg = (k) => rkas.nama.kegiatan?.(k) || k
let pekerja = null
let nomor = 0

async function hitung() {
  memuat.value = true; galat.value = ''
  const n = ++nomor
  try {
    await Promise.all([belanja.muat(), rkas.pastikanBerlaku()])
    await rekon.muat(belanja.tahun).catch(() => null)
    const v = rkas.versiBerlaku
    if (!v) throw new Error('RKAS tahun ini belum ada. Impor dulu di menu RKAS.')
    uraian.value = await muatUraian(v.id)
    if (n !== nomor) return
    const kode = [...new Set(uraian.value.map((u) => u.kode_kegiatan))]
    const bahan = JSON.parse(JSON.stringify({
      belanja: belanja.daftar.map(({ id, taut_rkas, nama_pekerjaan, uraian_pembayaran, jenis, jenis_honor, item, total, biaya_admin, status, tgl_lunas, tgl_kwitansi, tgl_kegiatan, tgl_terima, tgl_pesanan }) => ({ id, taut_rkas: !!taut_rkas?.waktu, nama_pekerjaan, uraian_pembayaran, jenis, jenis_honor, item, total, biaya_admin, status, tgl_lunas, tgl_kwitansi, tgl_kegiatan, tgl_terima, tgl_pesanan })),
      uraian: uraian.value, bku: rekon.dok?.arkas?.baris || [], nama: Object.fromEntries(kode.map((k) => [k, namaKeg(k)])),
    }))
    pekerja?.terminate()
    pekerja = new Worker(new URL('../../utils/tautRkas.worker.js', import.meta.url), { type: 'module' })
    const jawab = await new Promise((ya, tidak) => { pekerja.onmessage = (e) => (e.data.galat ? tidak(new Error(e.data.galat)) : ya(e.data.hasil)); pekerja.onerror = (e) => tidak(new Error(e.message || 'Perhitungan gagal.')); pekerja.postMessage(bahan) })
    if (n !== nomor) return
    const peta = new Map(belanja.daftar.map((b) => [b.id, b]))
    jawab.usulan.forEach((x) => { x.b = peta.get(x.id) || x.b })
    hasil.value = jawab
    pilih.value = new Set(usulan.value.filter((x) => x.yakin === 'tinggi').map((x) => x.id))
  } catch (e) { if (n === nomor) galat.value = e.message } finally { if (n === nomor) memuat.value = false }
}
onMounted(hitung)
onBeforeUnmount(() => { nomor++; pekerja?.terminate() })
watch(() => belanja.tahun, () => { ubahan.value = new Map(); hitung() })

const usulan = computed(() => (hasil.value?.usulan || []).filter((x) => x.bagian.length || x.admin || x.belum?.length).map((x) => ubahan.value.get(x.id) || x))
const golongan = (x) => (x.belum?.length || !x.yakin ? 'tanpa' : x.yakin === 'tinggi' ? 'siap' : 'pasti')
const nilaiX = (x) => x.nilai || x.admin?.nilai || 0
const jml = (d) => d.reduce((s, x) => s + nilaiX(x), 0)
const sisaRkas = computed(() => (hasil.value?.sisa || []).flatMap((x) => (x.bulan || []).map((n, m) => ({ u: x.u, m, n }))).filter((x) => x.n > 0 && !/admin.*(transfer|bank)/i.test(x.u.uraian)).sort((a, b) => a.m - b.m || a.u.kode_kegiatan.localeCompare(b.u.kode_kegiatan)))
const sudah = computed(() => belanja.daftar.filter((b) => b.taut_rkas?.waktu).sort((a, b) => String(b.taut_rkas.waktu).localeCompare(String(a.taut_rkas.waktu))))

const saring = ref('siap')
const bulan = ref(0)
const cari = ref('')
const cocok = (x) => {
  if (bulan.value && x.bulan + 1 !== bulan.value) return false
  const q = cari.value.trim().toLowerCase()
  return !q || [x.b.nama_pekerjaan, x.b.rekanan?.nama_usaha, ...x.bagian.flatMap((g) => g.baris.map((r) => `${r.u.uraian} ${r.u.kode_kegiatan}`))].join(' ').toLowerCase().includes(q)
}
const tampil = computed(() => usulan.value.filter((x) => (saring.value === 'semua' || golongan(x) === saring.value) && cocok(x)))
const batas = ref(40)
watch([saring, bulan, cari], () => { batas.value = 40 })
const per = (g) => usulan.value.filter((x) => golongan(x) === g)
const statistik = computed(() => [
  { judul: 'Siap disetujui', nilai: per('siap').length, sub: rupiah(jml(per('siap'))), ikon: 'BadgeCheck', nada: 'sukses', s: 'siap' },
  { judul: 'Perlu dipastikan', nilai: per('pasti').length, sub: rupiah(jml(per('pasti'))), ikon: 'CircleHelp', nada: 'peringatan', s: 'pasti' },
  { judul: 'Belum ada usulan', nilai: per('tanpa').length, sub: rupiah(jml(per('tanpa'))), ikon: 'Unlink', nada: 'mawar', s: 'tanpa' },
  { judul: 'Sisa rencana RKAS', nilai: rupiah(sisaRkas.value.reduce((s, x) => s + x.n, 0)), sub: `${sisaRkas.value.length} uraian belum ada belanjanya`, ikon: 'ClipboardList', nada: 'ungu', s: 'sisa', ringkas: true },
])
const SARING = computed(() => [['siap', 'Siap disetujui', 'BadgeCheck'], ['pasti', 'Perlu dipastikan', 'CircleHelp'], ['tanpa', 'Belum ada usulan', 'Unlink'], ['semua', 'Semua', 'Layers'], ['sisa', 'Sisa RKAS', 'ClipboardList'], ['sudah', `Sudah ditautkan (${sudah.value.length})`, 'History']])

const SEBAB = {
  kosong: ['Belum tertaut', 'Unlink', 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'],
  lepas: ['Uraian lama tidak ada di RKAS', 'CircleAlert', 'bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-200'],
  simpang: ['Melebihi rencana bulannya', 'ArrowRightLeft', 'bg-violet-100 text-violet-800 dark:bg-violet-950/50 dark:text-violet-200'],
  admin: ['Biaya admin', 'Landmark', 'bg-sky-100 text-sky-800 dark:bg-sky-950/50 dark:text-sky-200'],
}
const baris = (x) => x.bagian.flatMap((g) => g.baris)
/** Uraian yang dulu dipakai item yang diusulkan pindah */
const semula = (x) => { if (!['lepas', 'simpang'].includes(x.sebab)) return ''; const id = new Set(x.bagian.flatMap((g) => g.item)); const s = [...new Set((x.b.item || []).filter((i) => id.has(i.id)).map((i) => `${i.kode_kegiatan} ${i.uraian_rkas}`))]; return s.length > 2 ? `${s.slice(0, 2).join('; ')}; +${s.length - 2} lagi` : s.join('; ') }
const bisaDisetujui = (x) => golongan(x) !== 'tanpa'
const terpilih = computed(() => tampil.value.filter((x) => pilih.value.has(x.id) && bisaDisetujui(x)))
function alih(x) { const s = new Set(pilih.value); if (s.has(x.id)) s.delete(x.id); else s.add(x.id); pilih.value = s }
function pilihSemua() {
  const bisa = tampil.value.filter(bisaDisetujui), s = new Set(pilih.value), penuh = bisa.every((x) => s.has(x.id))
  bisa.forEach((x) => (penuh ? s.delete(x.id) : s.add(x.id)))
  pilih.value = s
}
function lipat(id) { const s = new Set(buka.value); if (s.has(id)) s.delete(id); else s.add(id); buka.value = s }
function pakaiUbahan(x) { ubahan.value = new Map(ubahan.value).set(x.id, x); pilih.value = new Set(pilih.value).add(x.id); editor.value = null }
/** Ganti kegiatan untuk uraian bernama sama (Transportasi di 04.06.05, 04.06.06, …) */
function gantiKegiatan(x, i) {
  const g = x.bagian[0], u = g.lain[i]
  if (!u) return
  pakaiUbahan({ ...x, diubah: true, catatan: [], bagian: [{ ...g, baris: [barisUsulan(u, g.baris[0].jumlah)], lain: [{ ...g.baris[0].u, jumlah: 1 }, ...g.lain.filter((_, k) => k !== i)] }, ...x.bagian.slice(1)] })
}

async function setujui() {
  const daftar = terpilih.value
  if (!daftar.length) return
  if (!(await konfirmasi(`Tautkan ${daftar.length} transaksi (${rupiah(jml(daftar))}) ke uraian RKAS? Nilai belanja dan pajaknya tidak berubah, dan bisa dibatalkan.`, { nada: 'info', ya: 'Tautkan', judul: 'Setujui usulan' }))) return
  sibuk.value = 'simpan'
  try {
    const siap = [], tolak = []
    daftar.forEach((x) => { const b = belanja.daftar.find((y) => y.id === x.id); const data = b && terapkanTautan(b, x); if (data && jumlahKeluar({ ...b, ...data }) === jumlahKeluar(b)) siap.push({ b, data }); else tolak.push(x) })
    const baru = await simpanTautanRkas(siap)
    baru.forEach((b) => belanja.ganti(b))
    ubahan.value = new Map([...ubahan.value].filter(([id]) => !baru.some((b) => b.id === id)))
    notif.kabari(`${baru.length} transaksi tertaut ke RKAS.${tolak.length ? ` ${tolak.length} dilewati karena jumlahnya tidak pas.` : ''}`, tolak.length ? 'peringatan' : undefined)
    await hitung()
  } catch (e) { notif.kabari(e.message, 'galat') } finally { sibuk.value = '' }
}
async function batalkan(b) {
  if (!(await konfirmasi(`Batalkan tautan "${b.nama_pekerjaan}" dan kembalikan item semula?`))) return
  sibuk.value = b.id
  try { belanja.ganti(await batalkanTautanRkas(b)); notif.kabari('Tautan dibatalkan.'); await hitung() } catch (e) { notif.kabari(e.message, 'galat') } finally { sibuk.value = '' }
}
</script>

<template>
  <div class="space-y-5">
    <div v-if="galat" class="kartu flex items-center gap-3 p-5 text-sm text-rose-600"><Ikon nama="CircleAlert" /> {{ galat }}</div>
    <template v-else>
      <GridStat :daftar="statistik" :memuat="memuat" :aktif="(s) => saring === s.s" @klik="(s) => (saring = s.s)" />

      <div class="kartu space-y-3 p-3" data-tur="tautkan-alat">
        <div class="flex flex-wrap items-center gap-2">
          <div class="relative min-w-[13rem] flex-1">
            <Ikon nama="Search" :ukuran="17" class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input v-model="cari" type="search" class="masukan pl-9" placeholder="Cari transaksi atau uraian…" aria-label="Cari transaksi" />
          </div>
          <select v-model.number="bulan" class="masukan w-auto py-2.5" aria-label="Bulan"><option :value="0">Semua bulan</option><option v-for="(n, i) in NAMA_BULAN" :key="i" :value="i + 1">{{ n }}</option></select>
          <template v-if="!['sisa', 'sudah', 'tanpa'].includes(saring)">
            <button type="button" class="tombol-garis" :disabled="memuat || !tampil.length" @click="pilihSemua"><Ikon nama="ListChecks" :ukuran="17" class="text-biru" /> Pilih semua</button>
            <button type="button" class="tombol-utama" :disabled="memuat || !!sibuk || !terpilih.length" @click="setujui"><Ikon :nama="sibuk === 'simpan' ? 'RefreshCw' : 'CheckCheck'" :ukuran="17" :class="sibuk === 'simpan' && 'animate-spin'" /> Setujui {{ terpilih.length || '' }}</button>
          </template>
        </div>
        <div class="tanpa-penggulir flex gap-1.5 overflow-x-auto">
          <button v-for="[k, l, ik] in SARING" :key="k" type="button" @click="saring = k"
                  :class="['flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition',
                           saring === k ? 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-400/15 dark:text-emerald-200' : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900 dark:border-slate-700 dark:bg-transparent dark:text-slate-300']"><Ikon :nama="ik" :ukuran="13" /> {{ l }}</button>
        </div>
      </div>

      <div v-if="memuat" class="kartu flex items-center justify-center gap-2 p-10 text-sm text-slate-500"><Ikon nama="RefreshCw" :ukuran="18" class="animate-spin text-biru" /> Mencocokkan belanja dengan RKAS…</div>

      <!-- Sisa rencana RKAS -->
      <div v-else-if="saring === 'sisa'" class="kartu overflow-hidden">
        <p class="flex items-start gap-2 border-b border-slate-200/70 p-4 text-sm text-slate-600 dark:border-slate-800 dark:text-slate-300"><Ikon nama="Info" :ukuran="16" class="mt-0.5 shrink-0 text-violet-600" /> Ada di RKAS, tetapi belanjanya belum tercatat di SIBOS (setelah semua usulan dipakai).</p>
        <ul class="divide-y divide-slate-100 dark:divide-slate-800">
          <li v-for="(x, i) in sisaRkas.filter((y) => (!bulan || y.m + 1 === bulan) && (!cari || `${y.u.uraian} ${y.u.kode_kegiatan}`.toLowerCase().includes(cari.toLowerCase())))" :key="i" class="flex items-center gap-3 px-4 py-2.5 text-sm">
            <span class="lencana w-24 shrink-0 justify-center bg-violet-50 text-violet-700 dark:bg-violet-950/40 dark:text-violet-300">{{ NAMA_BULAN[x.m] }}</span>
            <span class="min-w-0 flex-1"><span class="block truncate font-medium">{{ x.u.uraian }}</span><span class="block truncate text-[11px] text-slate-500"><span class="kode">{{ x.u.kode_kegiatan }}</span> {{ namaKeg(x.u.kode_kegiatan) }}</span></span>
            <b class="angka shrink-0">{{ rupiah(x.n) }}</b>
          </li>
        </ul>
      </div>

      <!-- Sudah ditautkan -->
      <div v-else-if="saring === 'sudah'" class="space-y-2">
        <p v-if="!sudah.length" class="kartu p-8 text-center text-sm text-slate-500">Belum ada tautan yang disetujui di sini.</p>
        <div v-for="b in sudah.slice(0, batas)" :key="b.id" class="kartu flex flex-wrap items-center gap-3 p-3.5 text-sm">
          <span class="grid h-9 w-9 place-items-center rounded-xl ikon-chip-sukses"><Ikon nama="Link2" :ukuran="17" /></span>
          <RouterLink :to="`/belanja/lihat/${b.id}`" class="min-w-0 flex-1 hover:text-biru"><span class="block truncate font-semibold">{{ b.nama_pekerjaan }}</span><span class="text-xs text-slate-500">{{ tanggalPendek(tanggalRealisasi(b)) }} · {{ (b.item || []).length }} item</span></RouterLink>
          <b class="angka">{{ rupiah(b.total) }}</b>
          <button type="button" class="tombol-garis px-3 py-1.5" :disabled="!!sibuk" @click="batalkan(b)"><Ikon nama="Undo2" :ukuran="15" class="text-amber-600" /> Batalkan</button>
        </div>
        <button v-if="sudah.length > batas" type="button" class="tombol-garis w-full justify-center" @click="batas += 60"><Ikon nama="ChevronDown" :ukuran="16" /> Tampilkan lagi</button>
      </div>

      <div v-else-if="!tampil.length" class="kartu flex flex-col items-center gap-3 p-10 text-center">
        <span class="grid h-14 w-14 place-items-center rounded-2xl ikon-chip-sukses"><Ikon nama="BadgeCheck" :ukuran="26" /></span>
        <p class="font-semibold">{{ usulan.length ? 'Tidak ada transaksi pada saringan ini.' : 'Semua belanja sudah tertaut ke RKAS berlaku.' }}</p>
      </div>

      <!-- Usulan -->
      <div v-else class="space-y-3" data-tur="tautkan-usulan">
        <article v-for="x in tampil.slice(0, batas)" :key="x.id" :class="['kartu p-3.5 sm:p-4', pilih.has(x.id) && bisaDisetujui(x) && 'ring-2 ring-emerald-400/60']">
          <div class="flex items-start gap-3">
            <input v-if="bisaDisetujui(x)" type="checkbox" class="mt-1 h-5 w-5 shrink-0 accent-emerald-600" :checked="pilih.has(x.id)" :aria-label="`Pilih ${x.b.nama_pekerjaan}`" @change="alih(x)" />
            <span v-else class="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-lg ikon-chip-peringatan"><Ikon nama="CircleHelp" :ukuran="14" /></span>
            <div class="min-w-0 flex-1">
              <div class="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
                <RouterLink :to="`/belanja/lihat/${x.id}`" class="min-w-0 flex-1 basis-60 font-semibold leading-snug hover:text-biru">{{ x.b.nama_pekerjaan }}</RouterLink>
                <b class="angka shrink-0">{{ rupiah(nilaiX(x)) }}</b>
              </div>
              <p class="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                <span>{{ tanggalPendek(tanggalRealisasi(x.b)) || NAMA_BULAN[x.bulan] }}</span>
                <span :class="['lencana', SEBAB[x.sebab][2]]"><Ikon :nama="SEBAB[x.sebab][1]" :ukuran="11" /> {{ SEBAB[x.sebab][0] }}</span>
                <span v-if="x.sumber === 'bku' && !x.diubah" class="lencana bg-sky-50 text-sky-700 dark:bg-sky-950/40 dark:text-sky-300"><Ikon nama="BookCheck" :ukuran="11" /> BKU ARKAS {{ x.nota }}</span>
                <span v-if="x.diubah" class="lencana bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300"><Ikon nama="Pencil" :ukuran="11" /> Diubah</span>
              </p>

              <p v-if="semula(x)" class="mt-1.5 text-xs text-slate-500">Semula: {{ semula(x) }}</p>
              <ul class="mt-2.5 space-y-1.5 border-l-2 border-emerald-300 pl-3 dark:border-emerald-700">
                <li v-for="(r, i) in buka.has(x.id) ? baris(x) : baris(x).slice(0, 4)" :key="i" class="flex items-start justify-between gap-3 text-sm">
                  <span class="min-w-0"><span class="block leading-snug">{{ r.u.uraian }}<span v-if="r.volume > 1" class="angka text-xs text-slate-500"> · {{ r.volume.toLocaleString('id-ID') }} × {{ rupiah(r.u.harga) }}</span></span><span class="block text-[11px] text-slate-500"><span class="kode">{{ r.u.kode_kegiatan }}</span> {{ namaKeg(r.u.kode_kegiatan) }}</span></span>
                  <span class="angka shrink-0">{{ rupiah(r.jumlah) }}</span>
                </li>
                <li v-if="x.admin" class="flex items-start justify-between gap-3 text-sm"><span class="min-w-0"><span class="block leading-snug">{{ x.admin.u.uraian }}</span><span class="block text-[11px] text-slate-500"><span class="kode">{{ x.admin.u.kode_kegiatan }}</span> {{ namaKeg(x.admin.u.kode_kegiatan) }}</span></span><span class="angka">{{ rupiah(x.admin.nilai) }}</span></li>
                <li v-for="(g, i) in x.belum || []" :key="`b${i}`" class="flex items-center gap-1.5 text-xs font-semibold text-amber-700 dark:text-amber-300"><Ikon nama="CircleAlert" :ukuran="14" /> {{ rupiah(g.nilai) }} belum ada padanannya</li>
              </ul>
              <button v-if="baris(x).length > 4" type="button" class="mt-1.5 flex items-center gap-1 pl-3.5 text-xs font-semibold text-biru dark:text-blue-300" @click="lipat(x.id)"><Ikon :nama="buka.has(x.id) ? 'ChevronUp' : 'ChevronDown'" :ukuran="14" /> {{ buka.has(x.id) ? 'Ringkas' : `Lihat ${baris(x).length} uraian` }}</button>

              <p v-for="c in x.catatan" :key="c" class="mt-1.5 flex items-start gap-1.5 text-xs text-amber-700 dark:text-amber-300"><Ikon nama="Info" :ukuran="13" class="mt-px shrink-0" /> {{ c }}</p>
              <div class="mt-2.5 flex flex-wrap items-center gap-2">
                <select v-if="x.bagian.length === 1 && x.bagian[0].baris.length === 1 && x.bagian[0].lain?.length" class="masukan w-full py-1.5 text-xs sm:w-auto sm:max-w-md" aria-label="Ganti uraian" @change="gantiKegiatan(x, Number($event.target.value)); $event.target.value = ''">
                  <option value="">Ganti ke…</option>
                  <option v-for="(u, i) in x.bagian[0].lain" :key="i" :value="i">{{ u.kode_kegiatan }} {{ namaKeg(u.kode_kegiatan) }} — {{ u.uraian }}</option>
                </select>
                <button v-if="x.sebab !== 'admin'" type="button" class="tombol-garis px-3 py-1.5 text-xs" @click="editor = x"><Ikon nama="Pencil" :ukuran="14" class="text-biru" /> Ubah</button>
              </div>
            </div>
          </div>
        </article>
        <button v-if="tampil.length > batas" type="button" class="tombol-garis w-full justify-center" @click="batas += 60"><Ikon nama="ChevronDown" :ukuran="16" /> Tampilkan {{ Math.min(60, tampil.length - batas) }} lagi dari {{ tampil.length - batas }}</button>
      </div>
    </template>

    <UbahTautan v-if="editor" :usul="editor" :uraian="uraian" :sisa="hasil?.sisa || []" :nama-kegiatan="namaKeg" @tutup="editor = null" @simpan="pakaiUbahan" />
  </div>
</template>
