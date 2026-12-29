<script setup>
import { konfirmasi } from '@/utils/konfirmasi'
// Pergeseran & Perubahan seperti ARKAS: draf salinan versi berlaku yang diedit per uraian lewat pop-up
// "Isi Detail Anggaran" (rencana per bulan). Draf dipakai untuk menyiapkan isian ARKAS; setelah disahkan
// di ARKAS, draf ditetapkan sebagai versi berlaku. Belanja "di luar RKAS" dan yang melebihi anggaran
// ditampilkan sebagai daftar yang perlu dimasukkan.
import { ref, computed, onMounted, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useRkas } from '@/stores/rkas'
import { useBelanja } from '@/stores/belanja'
import { useAuth } from '@/stores/auth'
import { useNotifikasi } from '@/stores/notifikasi'
import { modePratinjau } from '@/services/supabase'
import { buatDraf, simpanUraianDraf, tetapkanDraf, muatUraian, muatPergeseran, JENIS_VERSI } from '@/services/rkas'
import { kunciUraian, petaPagu, belanjaBaris, tanggalRealisasi } from '@/utils/belanja'
import { KATEGORI } from '@/utils/arkas'
import { keCetak } from '@/config/pusatCetak'
import { rupiah, NAMA_BULAN, formatWaktuRelatif, dariIso } from '@/utils/format'
import Ikon from '@/components/Ikon.vue'
import DetailAnggaran from './DetailAnggaran.vue'
import TabGrafik from './TabGrafik.vue'
import { muatDaftarRapor } from '@/services/raporPendidikan'

const rkas = useRkas()
const router = useRouter()
const belanja = useBelanja()
const auth = useAuth()
const notif = useNotifikasi()
onMounted(() => belanja.muat({ tahun: rkas.tahun }).catch(() => {}))

const draf = computed(() => (rkas.versi?.draf ? rkas.versi : null))
const drafLain = computed(() => rkas.daftarVersi.filter((v) => v.draf))
const sumber = ref([]) // uraian versi sumber draf (pembanding)
watch(() => draf.value?.id, async () => { sumber.value = draf.value?.id_sumber ? await muatUraian(draf.value.id_sumber).catch(() => []) : [] }, { immediate: true })

/* ---------- Mulai draf ---------- */
const jenisBaru = ref('pergeseran')
const namaBaru = ref('')
const membuat = ref(false)
const usulNama = computed(() => `${JENIS_VERSI[jenisBaru.value].nama} ${NAMA_BULAN[new Date().getMonth()]} ${rkas.tahun}`)
// Aturan ARKAS: Perubahan hanya sekali setahun; Pergeseran kapan saja tetapi hanya di dalam kategori anggaran yang sama
// (Operasional ↔ Operasional, Alat & Mesin ↔ Alat & Mesin, Aset Tetap Lainnya ↔ Aset Tetap Lainnya).
const perubahanAda = computed(() => rkas.daftarVersi.filter((v) => v.jenis === 'perubahan' && !v.draf))
async function mulai() {
  const asal = rkas.versiBerlaku
  if (!asal) return notif.kabari('Belum ada versi berlaku.', 'galat')
  if (jenisBaru.value === 'perubahan' && perubahanAda.value.length
    && !(await konfirmasi(`Perubahan RKAS hanya bisa dilakukan SATU KALI dalam setahun, dan tahun ${rkas.tahun} sudah ada "${perubahanAda.value.map((v) => v.nama).join(', ')}". Tetap buat draf perubahan (mis. untuk mencatat koreksi)?`))) return
  membuat.value = true
  try {
    const uraianAsal = await muatUraian(asal.id)
    const id = await buatDraf(asal, uraianAsal, { jenis: jenisBaru.value, nama: namaBaru.value.trim() || usulNama.value })
    await rkas.muatDaftar(); await rkas.pilihVersi(id)
    notif.kabari(modePratinjau ? 'Mode Pratinjau: draf hanya disimpan sementara (hilang saat dimuat ulang).' : 'Draf dibuat. Ubah uraian lewat tombol Edit atau Tambah Kegiatan.')
  } catch (e) { notif.kabari(e.message, 'galat') } finally { membuat.value = false }
}

/* ---------- Ringkasan seperti ARKAS ---------- */
const perKat = (daftar) => Object.fromEntries(Object.keys(KATEGORI).map((k) => [k, daftar.filter((u) => u.kategori === k).reduce((s, u) => s + u.jumlah, 0)]))
const katDraf = computed(() => perKat(rkas.uraian))
const katSumber = computed(() => perKat(sumber.value))
const total = computed(() => rkas.uraian.reduce((s, u) => s + u.jumlah, 0))
// Pergeseran: total tiap KATEGORI ANGGARAN (bukan tiap kode rekening) harus sama dengan versi sumber.
// Kode rekening boleh berbeda selama kategorinya sama (mis. 5.1.02.01.01.0012 → 5.1.02.01.01.0052, sama-sama operasional).
const langgar = computed(() => {
  if (draf.value?.jenis !== 'pergeseran' || !sumber.value.length) return { kategori: [], menyeberang: false }
  const kategori = Object.keys(KATEGORI).filter((k) => katDraf.value[k] !== katSumber.value[k]).map((k) => ({ kunci: k, nama: KATEGORI[k].nama, selisih: katDraf.value[k] - katSumber.value[k] }))
  // Menyeberang = ada kategori yang bertambah DAN kategori lain yang berkurang
  const menyeberang = kategori.some((k) => k.selisih > 0) && kategori.some((k) => k.selisih < 0)
  return { kategori, menyeberang }
})
const pagu = computed(() => draf.value?.pagu || total.value)
const sisa = computed(() => pagu.value - total.value)
// Syarat pengesahan: semua dana teralokasi (belum dianggarkan = 0) dan, untuk pergeseran, tidak berpindah kategori
const alasanTolak = computed(() => {
  const a = []
  if (sisa.value !== 0) a.push(sisa.value > 0 ? `Masih ada ${rupiah(sisa.value)} yang belum dianggarkan.` : `Anggaran melebihi pagu ${rupiah(-sisa.value)}.`)
  if (langgar.value.kategori.length) a.push('Total kategori anggaran berubah dari versi semula (pergeseran harus di dalam kategori yang sama).')
  return a
})
// Warna lembut kartu kategori
const WARNA_KAT = {
  operasional: { kartu: 'border-sky-200 bg-sky-50/70 dark:border-sky-400/25 dark:bg-sky-400/[0.07]', chip: 'bg-sky-100 text-sky-700 dark:bg-sky-400/15 dark:text-sky-300', angka: 'text-sky-700 dark:text-sky-300', kaki: 'bg-sky-100/70 dark:bg-sky-400/10' },
  alat_mesin: { kartu: 'border-emerald-200 bg-emerald-50/70 dark:border-emerald-400/25 dark:bg-emerald-400/[0.07]', chip: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300', angka: 'text-emerald-700 dark:text-emerald-300', kaki: 'bg-emerald-100/70 dark:bg-emerald-400/10' },
  aset_lain: { kartu: 'border-amber-200 bg-amber-50/70 dark:border-amber-400/25 dark:bg-amber-400/[0.07]', chip: 'bg-amber-100 text-amber-700 dark:bg-amber-400/15 dark:text-amber-300', angka: 'text-amber-700 dark:text-amber-300', kaki: 'bg-amber-100/70 dark:bg-amber-400/10' },
}

/* ---------- Review & cetak draf ---------- */
const review = ref(false)
const pilihCetak = ref(false)
const bulanCetak = ref(new Date().getMonth() + 1)
const bukaCetak = (dok, periode = 'tahun') => router.push(keCetak('rkas', dok, periode, { versi: rkas.idVersi })) // draf yang sedang dibuka
const tampilPerlu = ref(false) // daftar "Belanja yang perlu disesuaikan" (klik judul untuk tampil/sembunyi)

/* ---------- Tabel per bulan ---------- */
const bulanAktif = ref(-1) // -1 = semua bulan
const saringKat = ref('semua')
const cari = ref('')
const sumberPeta = computed(() => new Map(sumber.value.map((u) => [u.id, u])))
const status = (u) => { const s = sumberPeta.value.get(u.id); if (!s) return 'baru'; return s.jumlah !== u.jumlah || s.harga !== u.harga || JSON.stringify(s.bulan) !== JSON.stringify(u.bulan) || s.uraian !== u.uraian ? 'ubah' : '' }
const baris = computed(() => {
  const q = cari.value.trim().toLowerCase()
  return rkas.uraian.filter((u) => (saringKat.value === 'semua' || u.kategori === saringKat.value)
    && (bulanAktif.value < 0 || (u.bulan?.[bulanAktif.value] || 0) > 0)
    && (!q || [u.uraian, u.kode_kegiatan, u.kode_rekening, rkas.nama.kegiatan(u.kode_kegiatan)].some((x) => String(x || '').toLowerCase().includes(q))))
})
const volBln = (u) => (bulanAktif.value < 0 ? u.volume : Math.round(((u.bulan?.[bulanAktif.value] || 0) / (u.harga || 1)) * 100) / 100)
const nilaiBln = (u) => (bulanAktif.value < 0 ? u.jumlah : u.bulan?.[bulanAktif.value] || 0)

/* ---------- Pop-up detail ---------- */
const detail = ref(null) // { uraian, usulan }
const menyimpan = ref(false)
const paguUraian = computed(() => petaPagu(rkas.uraian))
const pakaiUraian = (u) => belanjaBaris(u, paguUraian.value, belanja.pemakaian)
async function simpanDetail(baru) {
  menyimpan.value = true
  try {
    const hasil = await simpanUraianDraf(draf.value, rkas.uraian, detail.value.uraian, baru)
    rkas.pasangUraian(hasil); await rkas.muatDaftar(); detail.value = null
    notif.kabari('Draf diperbarui.')
  } catch (e) { notif.kabari(e.message, 'galat') } finally { menyimpan.value = false }
}
async function hapusDetail() {
  if (!(await konfirmasi(`Hapus uraian "${detail.value.uraian.uraian}" dari draf?`))) return
  await simpanDetail(null)
}

/* ---------- Belanja di luar RKAS & melebihi anggaran ---------- */
const luarRkas = computed(() => {
  const ada = new Set(rkas.uraian.map(kunciUraian))
  const peta = new Map()
  belanja.daftar.forEach((b) => {
    const m = dariIso(tanggalRealisasi(b))?.getMonth()
    ;(b.item || []).forEach((it) => {
      if (!it.kode_rekening || ada.has(kunciUraian(it))) return
      const k = kunciUraian(it)
      if (!peta.has(k)) peta.set(k, { kunci: k, kode_kegiatan: it.kode_kegiatan, kode_rekening: it.kode_rekening, uraian: it.uraian_rkas || it.nama, satuan: it.satuan || (/^5\.1\.02\.02\.01/.test(it.kode_rekening) ? 'orang/bulan' : ''), harga: it.harga, bulan: Array(12).fill(0), jumlah: 0, transaksi: new Set(), luar: !!it.luar_rkas })
      const x = peta.get(k)
      x.jumlah += it.jumlah; if (m != null) x.bulan[m] += it.jumlah; x.transaksi.add(b.nama_pekerjaan)
    })
  })
  return [...peta.values()]
})
const lewat = computed(() => [...paguUraian.value].map(([k, g]) => {
  const p = belanja.pemakaian.get(k)
  const bln = (p?.bulanKomitmen || []).map((x, i) => Math.max(0, x - g.bulan[i]))
  return { u: g.u, pagu: g.jumlah, komitmen: p?.komitmen || 0, lebih: (p?.komitmen || 0) - g.jumlah, bulanLebih: bln.reduce((a, b) => a + b, 0) }
}).filter((x) => x.lebih > 0 || x.bulanLebih > 0))
function masukkanLuar(x) {
  const vol = (rp) => (x.harga ? rp / x.harga : 0)
  detail.value = { uraian: null, usulan: { kode_kegiatan: x.kode_kegiatan, kode_rekening: x.kode_rekening, uraian: x.uraian, satuan: x.satuan, harga: x.harga, bulan: x.bulan, volume: vol(x.jumlah) }, dibelanjakan: [...x.bulan] }
}

/* ---------- Usulan dari Rapor Pendidikan (Lembar Kerja ARKAS PBD) ---------- */
const usulanRapor = ref([])
const tampilRapor = ref(true)
onMounted(async () => {
  try {
    const daf = await muatDaftarRapor()
    usulanRapor.value = daf.filter((r) => [rkas.tahun, rkas.tahun - 1].includes(Number(r.tahun))).flatMap((r) => (r.arkas || []).map((b) => ({ ...b, tahun_rapor: r.tahun })))
  } catch { usulanRapor.value = [] }
})
const lengkapRapor = (b) => /^\d{2}\.\d{2}\.\d{2}$/.test(b.kode_kegiatan || '') && /^5\.\d\.\d{2}\.\d{2}\.\d{2}\.\d{4}$/.test(b.kode_rekening || '') && b.uraian && Number(b.harga) > 0 && Number(b.volume) > 0 && b.bulan?.length
const sudahDiDraf = (b) => rkas.uraian.some((u) => u.kode_kegiatan === b.kode_kegiatan && u.kode_rekening === b.kode_rekening && u.uraian.trim().toLowerCase() === String(b.uraian).trim().toLowerCase())
const usulanTerbuka = computed(() => usulanRapor.value.filter((b) => lengkapRapor(b) && !sudahDiDraf(b)))
function masukkanRapor(b) {
  const per = Array(12).fill(0)
  b.bulan.forEach((i) => { per[i] = Math.round(Number(b.volume) * Number(b.harga)) })
  detail.value = { uraian: null, usulan: { kode_kegiatan: b.kode_kegiatan, kode_rekening: b.kode_rekening, uraian: b.uraian, satuan: b.satuan, harga: Number(b.harga), bulan: per }, dibelanjakan: Array(12).fill(0) }
}

/* ---------- Perlu diinput di ARKAS (beda draf vs sumber) ---------- */
const beda = computed(() => {
  const ini = new Map(rkas.uraian.map((u) => [u.id, u]))
  const out = []
  rkas.uraian.forEach((u) => { const st = status(u); if (st) out.push({ jenis: st, u, lama: sumberPeta.value.get(u.id) }) })
  sumber.value.forEach((s) => { if (!ini.has(s.id)) out.push({ jenis: 'hapus', u: s, lama: s }) })
  return out
})
const bulanBeda = (a, b) => NAMA_BULAN.map((n, i) => ({ n: n.slice(0, 3), lama: a?.bulan?.[i] || 0, baru: b?.bulan?.[i] || 0 })).filter((x) => x.lama !== x.baru)

/* ---------- Tetapkan ---------- */
async function tetapkan() {
  if (alasanTolak.value.length) return notif.kabari('Belum bisa disahkan: ' + alasanTolak.value.join(' '), 'galat')
  if (!(await konfirmasi(`Draf "${draf.value.nama}" sudah disahkan di ARKAS? Draf akan menjadi RKAS berlaku dan dipakai belanja & laporan.`))) return
  try { await tetapkanDraf(draf.value, rkas.daftarVersi); await rkas.muat({ segar: true }); notif.kabari('Draf ditetapkan sebagai RKAS berlaku.'); await rkas.sinkronHarga() } catch (e) { notif.kabari(e.message, 'galat') }
}

// Riwayat pergeseran lama (sebelum mode draf)
const riwayat = ref([])
onMounted(async () => { if (rkas.versiBerlaku) riwayat.value = await muatPergeseran(rkas.versiBerlaku.id).catch(() => []) })
</script>

<template>
  <div class="space-y-4">
    <!-- Belum memilih draf -->
    <template v-if="!draf">
      <div v-if="drafLain.length" class="kartu flex flex-wrap items-center gap-3 border-l-4 border-l-amber-500 p-4">
        <Ikon nama="FilePen" :ukuran="20" class="text-amber-500" />
        <p class="min-w-0 flex-1 text-sm">Ada draf yang belum ditetapkan: <b>{{ drafLain.map((v) => v.nama).join(', ') }}</b></p>
        <button v-for="v in drafLain" :key="v.id" class="tombol-utama" @click="rkas.pilihVersi(v.id)"><Ikon nama="FolderOpen" :ukuran="16" /> Buka {{ v.nama }}</button>
      </div>
      <section v-if="auth.isAdmin" class="kartu space-y-4 p-5">
        <div class="flex items-center gap-3">
          <span class="grid h-11 w-11 place-items-center rounded-xl ikon-chip-kuning"><Ikon nama="ArrowRightLeft" :ukuran="20" /></span>
          <div><h3 class="judul-bagian">Mulai pergeseran / perubahan</h3><p class="text-xs text-slate-500">SIBOS menyalin versi berlaku ({{ rkas.versiBerlaku?.nama }}) menjadi draf. Ubah di sini dulu, lalu salin ke ARKAS.</p></div>
        </div>
        <div class="grid gap-3 sm:grid-cols-[auto_1fr_auto]">
          <div class="flex gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
            <button v-for="j in ['pergeseran', 'perubahan']" :key="j" :class="['flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold', jenisBaru === j ? 'bg-white text-biru shadow dark:bg-slate-700 dark:text-blue-300' : 'text-slate-500']" @click="jenisBaru = j">
              <Ikon :nama="JENIS_VERSI[j].ikon" :ukuran="15" /> {{ JENIS_VERSI[j].nama }}
            </button>
          </div>
          <input v-model="namaBaru" class="masukan" :placeholder="usulNama" aria-label="Nama draf" />
          <button class="tombol-utama" :disabled="membuat || !rkas.versiBerlaku" @click="mulai"><Ikon :nama="membuat ? 'RefreshCw' : 'CirclePlus'" :ukuran="17" :class="membuat && 'animate-spin'" /> Buat draf</button>
        </div>
        <div class="grid gap-2 text-xs sm:grid-cols-2">
          <div class="rounded-xl border border-amber-200 bg-amber-50/60 p-3 dark:border-amber-900 dark:bg-amber-950/20">
            <p class="mb-1 flex items-center gap-1.5 font-bold text-amber-700 dark:text-amber-300"><Ikon nama="ArrowRightLeft" :ukuran="14" /> Pergeseran — boleh kapan saja</p>
            <p class="text-slate-600 dark:text-slate-300">Hanya di dalam <b>kategori anggaran yang sama</b>: Operasional dengan Operasional, Alat &amp; Mesin dengan Alat &amp; Mesin, Aset Tetap Lainnya dengan Aset Tetap Lainnya. Kode rekening boleh berbeda. Contoh: printer batal dibeli, dananya dialihkan ke laptop (sama-sama alat &amp; mesin). Total tiap kategori tetap.</p>
          </div>
          <div class="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3 dark:border-emerald-900 dark:bg-emerald-950/20">
            <p class="mb-1 flex items-center gap-1.5 font-bold text-emerald-700 dark:text-emerald-300"><Ikon nama="FilePen" :ukuran="14" /> Perubahan — hanya <u>1 kali</u> setahun</p>
            <p class="text-slate-600 dark:text-slate-300">Bisa memindahkan dana antar tiga jenis belanja: <b>Operasional</b>, <b>Alat &amp; Mesin</b>, dan <b>Aset Tetap Lainnya</b> (mis. aset tetap lainnya yang tidak dibelanjakan dialihkan ke operasional), juga bila pagu bertambah/berkurang.
              <template v-if="perubahanAda.length"><br /><b class="text-rose-600">Tahun {{ rkas.tahun }} sudah memakai perubahan: {{ perubahanAda.map((v) => v.nama).join(', ') }}.</b></template></p>
          </div>
        </div>
      </section>
      <div v-if="luarRkas.length" class="kartu flex items-center gap-3 p-4 text-sm"><Ikon nama="ShoppingBag" :ukuran="18" class="text-amber-500" /> Ada {{ luarRkas.length }} item belanja di luar RKAS yang menunggu dimasukkan — buat draf untuk memasukkannya.</div>
      <section v-if="riwayat.length" class="kartu space-y-2 p-4">
        <h3 class="flex items-center gap-2 text-sm font-bold"><Ikon nama="History" :ukuran="16" class="text-biru" /> Riwayat pergeseran lama ({{ rkas.versiBerlaku?.nama }})</h3>
        <p v-for="r in riwayat" :key="r.id" class="text-xs text-slate-600 dark:text-slate-300">{{ formatWaktuRelatif(r.waktu?.toDate?.()) }} · {{ r.rincian?.length }} uraian · {{ rupiah(r.nilai) }}<template v-if="r.alasan"> — {{ r.alasan }}</template></p>
      </section>
    </template>

    <!-- Mode draf (seperti layar Pergeseran Kertas Kerja ARKAS) -->
    <template v-else>
      <div class="kartu flex flex-wrap items-center gap-2 p-4">
        <div class="min-w-0 flex-1">
          <p class="text-xs font-semibold uppercase tracking-wider text-amber-600">Draf {{ JENIS_VERSI[draf.jenis]?.nama }} · dari {{ draf.nama_sumber }}</p>
          <h3 class="text-xl font-extrabold">{{ draf.jenis === 'perubahan' ? 'Perubahan' : 'Pergeseran' }} Kertas Kerja</h3>
          <p class="text-xs text-slate-500">BOSP Reguler {{ rkas.tahun }} · {{ draf.nama }}</p>
        </div>
        <button v-if="auth.isAdmin" class="tombol-garis" @click="detail = { uraian: null, usulan: null, dibelanjakan: Array(12).fill(0) }"><Ikon nama="Plus" :ukuran="16" /> Tambah Kegiatan</button>
        <button class="tombol-garis" @click="review = true"><Ikon nama="ChartColumn" :ukuran="16" class="text-biru" /> Review</button>
        <button class="tombol-garis" @click="pilihCetak = true"><Ikon nama="Printer" :ukuran="16" class="text-biru" /> Cetak draf</button>
        <button v-if="auth.isAdmin" class="tombol-utama" :disabled="!!alasanTolak.length" :title="alasanTolak.join(' ')" @click="tetapkan"><Ikon nama="BadgeCheck" :ukuran="16" /> Sudah disahkan ARKAS</button>
        <p v-if="auth.isAdmin && alasanTolak.length" class="flex w-full items-start gap-1.5 text-xs text-rose-600 dark:text-rose-400"><Ikon nama="Lock" :ukuran="13" class="mt-0.5 shrink-0" /> Belum bisa disahkan: {{ alasanTolak.join(' ') }}</p>
      </div>

      <div class="grid gap-3 sm:grid-cols-3">
        <div v-for="(k, kk) in KATEGORI" :key="kk" :class="['overflow-hidden rounded-2xl border', WARNA_KAT[kk]?.kartu]">
          <div class="flex items-center gap-2 px-4 pt-3">
            <span :class="['grid h-8 w-8 place-items-center rounded-lg', WARNA_KAT[kk]?.chip]"><Ikon :nama="k.ikon" :ukuran="16" /></span>
            <p class="text-xs font-semibold text-slate-600 dark:text-slate-300">Total Anggaran {{ k.nama === 'Operasional' ? 'Dana Operasional' : k.nama === 'Alat & Mesin' ? 'Dana Alat dan Mesin' : 'Dana Aset' }}</p>
          </div>
          <div class="px-4 pb-3 text-right">
            <p :class="['angka text-2xl font-bold', WARNA_KAT[kk]?.angka]">{{ rupiah(katDraf[kk]) }}</p>
            <p :class="['angka text-sm', katDraf[kk] - katSumber[kk] === 0 ? 'text-slate-500' : katDraf[kk] > katSumber[kk] ? 'text-emerald-600' : 'text-rose-600']">({{ katDraf[kk] - katSumber[kk] > 0 ? '+' : '' }}{{ rupiah(katDraf[kk] - katSumber[kk], { tanpaRp: true }) }})</p>
          </div>
          <p :class="['angka flex justify-between px-4 py-2 text-sm font-semibold', WARNA_KAT[kk]?.kaki]"><span class="text-xs font-normal text-slate-500">Semula</span>{{ rupiah(katSumber[kk]) }}</p>
        </div>
      </div>

      <div class="grid gap-3 sm:grid-cols-2">
        <div class="kartu flex items-center justify-between gap-3 border border-biru/40 p-4"><span class="text-sm">Sudah Dianggarkan</span><b class="angka text-xl text-biru dark:text-blue-300">{{ rupiah(total) }}</b></div>
        <div :class="['kartu flex items-center justify-between gap-3 border p-4', pagu - total === 0 ? 'border-emerald-400 bg-emerald-50/60 dark:bg-emerald-400/10' : 'border-rose-400 bg-rose-50/60 dark:bg-rose-400/10']">
          <span class="text-sm">Belum Dianggarkan <span class="text-xs text-slate-500">(pagu {{ rupiah(pagu) }})</span></span>
          <b :class="['angka shrink-0 whitespace-nowrap text-xl', pagu - total === 0 ? 'text-emerald-600' : 'text-rose-600']">{{ rupiah(pagu - total) }}</b>
        </div>
      </div>

      <!-- Pemeriksaan aturan pergeseran (per kategori anggaran) -->
      <section v-if="draf.jenis === 'pergeseran' && langgar.kategori.length" :class="['kartu space-y-2 border-l-4 p-4', langgar.menyeberang ? 'border-l-rose-500' : 'border-l-amber-500']">
        <h3 :class="['flex items-center gap-2 font-bold', langgar.menyeberang ? 'text-rose-700 dark:text-rose-300' : 'text-amber-700 dark:text-amber-300']">
          <Ikon :nama="langgar.menyeberang ? 'ShieldAlert' : 'CircleAlert'" :ukuran="18" /> {{ langgar.menyeberang ? 'Pergeseran menyeberang kategori anggaran' : 'Dana kategori belum dialokasikan kembali' }}</h3>
        <p class="text-xs text-slate-600 dark:text-slate-300">
          <template v-if="langgar.menyeberang">Dana berpindah antar kategori. Pergeseran hanya boleh di dalam kategori yang sama (Operasional ↔ Operasional, Alat &amp; Mesin ↔ Alat &amp; Mesin, Aset ↔ Aset). Kembalikan selisihnya, atau gunakan <b>Perubahan</b> (1× setahun).</template>
          <template v-else>Ada dana yang dikurangi/dihapus tetapi belum dialihkan ke uraian lain di kategori yang sama. Tambahkan atau naikkan uraian di kategori tersebut sampai selisihnya nol.</template>
        </p>
        <div class="flex flex-wrap gap-1.5"><span v-for="k in langgar.kategori" :key="k.kunci" :class="['lencana', k.selisih > 0 ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300' : 'bg-rose-100 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300']">{{ k.nama }} {{ k.selisih > 0 ? '+' : '' }}{{ rupiah(k.selisih) }}</span></div>
      </section>
      <p v-else-if="draf.jenis === 'pergeseran' && sumber.length" class="flex items-center gap-2 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-300"><Ikon nama="ShieldCheck" :ukuran="17" /> Sesuai aturan pergeseran: total setiap kategori anggaran tetap.</p>

      <!-- Usulan Rapor Pendidikan -->
      <section v-if="usulanTerbuka.length" class="sorot nada-ungu space-y-2 p-4">
        <button type="button" class="flex w-full items-center gap-2 text-left" :aria-expanded="tampilRapor" @click="tampilRapor = !tampilRapor">
          <span class="judul-bagian flex-1"><Ikon nama="Gauge" :ukuran="18" class="text-violet-500" /> Usulan dari Rapor Pendidikan (PBD)
            <span class="lencana bg-violet-100 text-violet-700 dark:bg-violet-400/15 dark:text-violet-200">{{ usulanTerbuka.length }} uraian</span></span>
          <span class="text-xs text-slate-500">{{ tampilRapor ? 'Sembunyikan' : 'Tampilkan' }}</span>
          <Ikon nama="ChevronDown" :ukuran="17" :class="['text-slate-500 transition', tampilRapor && 'rotate-180']" />
        </button>
        <template v-if="tampilRapor">
          <div v-for="b in usulanTerbuka" :key="b.id" class="flex flex-wrap items-center gap-3 rounded-xl bg-white/80 p-3 dark:bg-slate-900/40">
            <div class="min-w-0 flex-1">
              <p class="font-semibold">{{ b.uraian }} <span class="text-xs font-normal text-slate-500">· {{ b.volume }} {{ b.satuan }} × {{ rupiah(Number(b.harga)) }} · {{ b.nama_bulan }}</span></p>
              <p class="text-xs text-slate-500"><span class="kode">{{ b.kode_kegiatan }}</span> {{ b.nama_kegiatan }} · <span class="kode">{{ b.kode_rekening }}</span> · benahi: {{ String(b.benahi).slice(0, 80) }}</p>
            </div>
            <b class="angka">{{ rupiah(Number(b.volume) * Number(b.harga) * b.bulan.length) }}</b>
            <button v-if="auth.isAdmin" class="tombol-lembut nada-ungu" @click="masukkanRapor(b)"><Ikon nama="Plus" :ukuran="15" /> Masukkan</button>
          </div>
        </template>
      </section>

      <!-- Perlu dimasukkan -->
      <section v-if="luarRkas.length || lewat.length" class="kartu space-y-3 border-l-4 border-l-amber-500 p-4">
        <button type="button" class="flex w-full items-center gap-2 text-left" :aria-expanded="tampilPerlu" @click="tampilPerlu = !tampilPerlu">
          <span class="judul-bagian flex-1"><Ikon nama="ShoppingBag" :ukuran="18" class="text-amber-500" /> Belanja yang perlu disesuaikan di anggaran
            <span class="lencana bg-amber-100 text-amber-800 dark:bg-amber-400/15 dark:text-amber-200">{{ luarRkas.length + lewat.length }} uraian</span></span>
          <span class="text-xs text-slate-500">{{ tampilPerlu ? 'Sembunyikan' : 'Tampilkan' }}</span>
          <Ikon nama="ChevronDown" :ukuran="17" :class="['text-slate-500 transition', tampilPerlu && 'rotate-180']" />
        </button>
        <template v-if="tampilPerlu">
        <div v-for="x in luarRkas" :key="x.kunci" class="flex flex-wrap items-center gap-3 rounded-xl bg-amber-50/70 p-3 text-sm dark:bg-amber-950/30">
          <span class="lencana bg-amber-200 text-amber-900 dark:bg-amber-900/60 dark:text-amber-100">{{ x.luar ? 'Di luar RKAS' : 'Uraian tidak ada' }}</span>
          <div class="min-w-0 flex-1"><p class="font-semibold">{{ x.uraian }}</p><p class="kode truncate text-xs text-slate-500">{{ x.kode_kegiatan }} · {{ x.kode_rekening }} · {{ [...x.transaksi].join('; ') }}</p>
            <p class="text-xs text-slate-500">{{ x.bulan.map((v, i) => (v ? `${NAMA_BULAN[i].slice(0, 3)} ${rupiah(v)}` : '')).filter(Boolean).join(' · ') }}</p></div>
          <b class="angka">{{ rupiah(x.jumlah) }}</b>
          <button v-if="auth.isAdmin" class="tombol-utama" @click="masukkanLuar(x)"><Ikon nama="Plus" :ukuran="15" /> Masukkan ke draf</button>
        </div>
        <div v-for="x in lewat" :key="x.u.id" class="flex flex-wrap items-center gap-3 rounded-xl bg-rose-50/70 p-3 text-sm dark:bg-rose-950/30">
          <span class="lencana bg-rose-200 text-rose-900 dark:bg-rose-900/60 dark:text-rose-100">{{ x.lebih > 0 ? 'Melebihi pagu' : 'Melebihi rencana bulan' }}</span>
          <div class="min-w-0 flex-1"><p class="font-semibold">{{ x.u.uraian }}</p><p class="text-xs text-slate-500">{{ x.u.kode_kegiatan }} · Anggaran {{ rupiah(x.pagu) }} · dibelanjakan {{ rupiah(x.komitmen) }}</p></div>
          <b class="angka text-rose-600">+{{ rupiah(Math.max(x.lebih, x.bulanLebih)) }}</b>
          <button v-if="auth.isAdmin" class="tombol-garis" @click="detail = { uraian: x.u, dibelanjakan: pakaiUraian(x.u) }"><Ikon nama="Pencil" :ukuran="15" /> Sesuaikan</button>
        </div>
        </template>
      </section>

      <!-- Tabel per bulan -->
      <div class="kartu space-y-3 p-3">
        <div class="flex flex-wrap items-center gap-2">
          <select v-model="saringKat" class="masukan w-auto" aria-label="Jenis belanja"><option value="semua">Semua Jenis Belanja</option><option v-for="(k, kk) in KATEGORI" :key="kk" :value="kk">{{ k.nama }}</option></select>
          <div class="relative min-w-[12rem] flex-1"><Ikon nama="Search" :ukuran="16" class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input v-model="cari" class="masukan pl-9" placeholder="Cari uraian, kegiatan, rekening…" aria-label="Cari" /></div>
        </div>
        <!-- Semua, Januari … Desember: rata penuh kiri–kanan -->
        <div class="overflow-x-auto tanpa-penggulir">
          <div class="grid min-w-[1000px] gap-1 rounded-xl bg-slate-100/80 p-1 dark:bg-slate-800/60" role="tablist" style="grid-template-columns: repeat(13, minmax(0, 1fr))">
            <button v-for="(n, i) in ['Semua', ...NAMA_BULAN]" :key="n" role="tab" :aria-selected="bulanAktif === i - 1" @click="bulanAktif = i - 1"
                    :class="['whitespace-nowrap rounded-lg px-1 py-2 text-center text-[13px] font-semibold transition', bulanAktif === i - 1 ? 'bg-biru text-white shadow-sm' : 'text-slate-600 hover:bg-white hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-700']">{{ n }}</button>
          </div>
        </div>
        <div class="overflow-x-auto">
          <table class="w-full min-w-[900px] text-sm">
            <thead><tr class="text-left text-xs font-semibold text-slate-500"><th class="p-2">No</th><th class="p-2">Kegiatan</th><th class="p-2">Rekening Belanja</th><th class="p-2">Uraian</th><th class="p-2 text-right">Jumlah</th><th class="p-2">Satuan</th><th class="p-2 text-right">Harga Satuan</th><th class="p-2 text-right">Total</th><th class="p-2 text-center">Aksi</th></tr></thead>
            <tbody>
              <tr v-for="(u, i) in baris" :key="u.id" class="border-t border-slate-100 dark:border-slate-800">
                <td class="p-2 text-slate-500">{{ i + 1 }}</td>
                <td class="max-w-[13rem] p-2" style="background: rgb(219 234 254 / .5)"><p class="truncate">{{ rkas.nama.kegiatan(u.kode_kegiatan) || u.kode_kegiatan }}</p><p class="kode text-[11px] text-slate-500">{{ u.kode_kegiatan }}</p></td>
                <td class="max-w-[12rem] p-2" style="background: rgb(220 252 231 / .5)"><p class="truncate">{{ rkas.nama.rekening(u.kode_rekening) || u.kode_rekening }}</p><p class="kode text-[11px] text-slate-500">{{ u.kode_rekening }}</p></td>
                <td class="max-w-[14rem] p-2" style="background: rgb(254 249 195 / .45)"><p class="truncate">{{ u.uraian }}</p>
                  <span v-if="status(u) === 'baru'" class="lencana bg-emerald-100 text-emerald-700">Baru</span><span v-else-if="status(u) === 'ubah'" class="lencana bg-amber-100 text-amber-800">Diubah</span></td>
                <td class="angka p-2 text-right">{{ volBln(u).toLocaleString('id-ID') }}</td>
                <td class="p-2 text-slate-600 dark:text-slate-300">{{ u.satuan }}</td>
                <td class="angka p-2 text-right">{{ rupiah(u.harga) }}</td>
                <td class="angka p-2 text-right font-semibold">{{ rupiah(nilaiBln(u)) }}</td>
                <td class="p-2 text-center"><button class="tombol-garis px-2.5 py-1.5" :aria-label="`Edit ${u.uraian}`" @click="detail = { uraian: u, dibelanjakan: pakaiUraian(u) }"><Ikon :nama="auth.isAdmin ? 'Pencil' : 'Eye'" :ukuran="15" /></button></td>
              </tr>
              <tr v-if="!baris.length"><td colspan="9" class="p-6 text-center text-slate-500">Tidak ada uraian.</td></tr>
            </tbody>
          </table>
        </div>
      </div>

      <!-- Ringkasan untuk ARKAS -->
      <section class="kartu space-y-2 p-4">
        <h3 class="judul-bagian"><Ikon nama="ClipboardCheck" :ukuran="18" class="text-[#22A08D]" /> Yang perlu diinput di ARKAS <span class="lencana bg-slate-100 text-slate-600 dark:bg-slate-800">{{ beda.length }}</span></h3>
        <p v-if="!beda.length" class="text-sm text-slate-500">Belum ada perubahan dari {{ draf.nama_sumber }}.</p>
        <div v-for="(x, i) in beda" :key="i" class="rounded-xl border border-slate-200 p-3 text-sm dark:border-slate-700">
          <div class="flex flex-wrap items-center gap-2">
            <span :class="['lencana', x.jenis === 'baru' ? 'bg-emerald-100 text-emerald-700' : x.jenis === 'hapus' ? 'bg-rose-100 text-rose-700' : 'bg-amber-100 text-amber-800']">{{ x.jenis === 'baru' ? 'Tambah uraian' : x.jenis === 'hapus' ? 'Hapus/nolkan' : 'Edit detail' }}</span>
            <b class="min-w-0 flex-1">{{ x.u.uraian }}</b>
            <span class="angka">{{ rupiah(x.lama?.jumlah || 0) }} → <b>{{ rupiah(x.jenis === 'hapus' ? 0 : x.u.jumlah) }}</b></span>
          </div>
          <p class="kode mt-0.5 text-xs text-slate-500">{{ x.u.kode_kegiatan }} · {{ x.u.kode_rekening }} · harga {{ rupiah(x.u.harga) }}/{{ x.u.satuan }}</p>
          <p v-if="x.jenis !== 'hapus'" class="mt-1 text-xs">{{ bulanBeda(x.jenis === 'baru' ? null : x.lama, x.u).map((b) => `${b.n}: ${rupiah(b.lama, { tanpaRp: true })} → ${rupiah(b.baru, { tanpaRp: true })}`).join(' · ') }}</p>
        </div>
      </section>
    </template>

    <!-- Review draf: grafik proporsi (batas Juknis, kategori, SNP, jenis belanja) dari isi draf -->
    <Teleport to="body">
      <div v-if="review" class="tanpa-cetak fixed inset-0 z-[55] flex items-end justify-center bg-slate-900/50 backdrop-blur-[2px] sm:items-center sm:p-6" @click.self="review = false">
        <section class="flex max-h-[94vh] w-full max-w-6xl flex-col overflow-hidden rounded-t-3xl bg-latar shadow-2xl sm:rounded-3xl dark:bg-[#0E131D]" role="dialog" aria-modal="true" aria-label="Review draf">
          <header class="flex items-center gap-3 border-b border-slate-200 bg-white px-5 py-4 dark:border-slate-700 dark:bg-[#161D2B]">
            <span class="grid h-10 w-10 place-items-center rounded-xl ikon-chip"><Ikon nama="ChartColumn" :ukuran="19" /></span>
            <div class="min-w-0 flex-1"><h2 class="text-lg font-bold">Review draf · {{ draf?.nama }}</h2><p class="text-xs text-slate-500">Periksa batas honor, pemeliharaan/rehab, dan buku sebelum diajukan ke ARKAS.</p></div>
            <button class="grid h-9 w-9 place-items-center rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800" aria-label="Tutup" @click="review = false"><Ikon nama="X" :ukuran="19" /></button>
          </header>
          <div class="min-h-0 flex-1 overflow-y-auto p-4"><TabGrafik /></div>
        </section>
      </div>
      <!-- Pilih format cetak draf -->
      <div v-if="pilihCetak" class="tanpa-cetak fixed inset-0 z-[55] flex items-end justify-center bg-slate-900/50 backdrop-blur-[2px] sm:items-center sm:p-6" @click.self="pilihCetak = false">
        <section class="w-full max-w-md rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl dark:bg-[#161D2B]" role="dialog" aria-modal="true" aria-label="Cetak draf">
          <div class="mb-4 flex items-center gap-3">
            <span class="grid h-10 w-10 place-items-center rounded-xl ikon-chip"><Ikon nama="Printer" :ukuran="19" /></span>
            <div class="min-w-0 flex-1"><h2 class="font-bold">Cetak draf rincian kertas kerja</h2><p class="text-xs text-slate-500">{{ draf?.nama }} · belum disahkan</p></div>
            <button class="grid h-9 w-9 place-items-center rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800" aria-label="Tutup" @click="pilihCetak = false"><Ikon nama="X" :ukuran="19" /></button>
          </div>
          <div class="space-y-2">
            <button class="tombol-garis w-full justify-start" @click="bukaCetak('tahap')"><Ikon nama="Layers" :ukuran="17" class="text-sky-600" /> Tahapan <span class="ml-auto text-xs font-normal text-slate-500">Tahap I & II</span></button>
            <button class="tombol-garis w-full justify-start" @click="bukaCetak('triwulan')"><Ikon nama="LayoutGrid" :ukuran="17" class="text-teal-600" /> Triwulan <span class="ml-auto text-xs font-normal text-slate-500">Triwulan I–IV</span></button>
            <button class="tombol-garis w-full justify-start" @click="bukaCetak('rekap')"><Ikon nama="Table2" :ukuran="17" class="text-violet-600" /> Bulanan (rekapitulasi) <span class="ml-auto text-xs font-normal text-slate-500">Januari–Desember</span></button>
            <div class="flex gap-2">
              <select v-model.number="bulanCetak" class="masukan flex-1" aria-label="Bulan"><option v-for="(n, i) in NAMA_BULAN" :key="i" :value="i + 1">{{ n }}</option></select>
              <button class="tombol-garis" @click="bukaCetak('bulan', `b${bulanCetak}`)"><Ikon nama="CalendarDays" :ukuran="17" class="text-amber-600" /> Per bulan</button>
            </div>
          </div>
        </section>
      </div>
    </Teleport>

    <DetailAnggaran v-if="detail" :uraian="detail.uraian" :usulan="detail.usulan" :dibelanjakan="detail.dibelanjakan" :boleh-ubah="!!draf && auth.isAdmin" :menyimpan="menyimpan"
                    @tutup="detail = null" @simpan="simpanDetail" @hapus="hapusDetail" />
  </div>
</template>
