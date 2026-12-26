<script setup>
import PilihBulan from '@/components/PilihBulan.vue'
import { konfirmasi } from '@/utils/konfirmasi'
// Pajak Terutang: kewajiban dari belanja Lunas, centang beberapa → satu kode billing/NTPN.
import { ref, computed, watch } from 'vue'
import { useKas } from '@/stores/kas'
import { useBelanja } from '@/stores/belanja'
import { useAuth } from '@/stores/auth'
import { useNotifikasi } from '@/stores/notifikasi'
import { simpanSetoran, hapusSetoran } from '@/services/kas'
import { pajakTerpilih, jatuhTempo } from '@/utils/pajak'
import { WARNA_PAJAK, CARA_PAJAK } from '@/config/pajak'
import { rupiah, rupiahRingkas, tanggalPendek, NAMA_BULAN, keIso, dariIso } from '@/utils/format'
import Ikon from '@/components/Ikon.vue'
import GridStat from '@/components/GridStat.vue'
import Laci from '@/components/Laci.vue'
import AsistenPajak from './AsistenPajak.vue'
import PratinjauDrive from '@/components/PratinjauDrive.vue'
import RekapBuktiPajak from '@/components/pajak/RekapBuktiPajak.vue'
import BacaBuktiPajak from '@/components/pajak/BacaBuktiPajak.vue'
import SalinNtpn from '@/components/pajak/SalinNtpn.vue'
import IsianNtpn from '@/components/pajak/IsianNtpn.vue'
import TombolSalin from '@/components/TombolSalin.vue'
import { bacaDokumenPajak } from '@/services/bacaDokumenPajak'
import { rapiNtpn } from '@/utils/bacaPajak'
import { unggahBerkas } from '@/services/penghubung'
import { ASAL_SETORAN, DOKUMEN_SETORAN, dokSetoran, asalDariCara } from '@/config/setoranPajak'

const kas = useKas()
const belanja = useBelanja()
const auth = useAuth()
const notif = useNotifikasi()

const status = ref('terutang')
const jenis = ref('')
const bulan = ref('')
const cari = ref('')
const hasil = computed(() => {
  const q = cari.value.trim().toLowerCase()
  return kas.kewajiban.filter((p) => (status.value === 'semua' || (status.value === 'mitra' ? p.cara === 'mitra' || p.cara === 'luar' : p.status === status.value && (status.value !== 'disetor' || p.cara !== 'mitra')))
    && (!jenis.value || p.jenis === jenis.value) && (bulan.value === '' || dariIso(p.tgl_pungut)?.getMonth() === Number(bulan.value))
    && (!q || [p.uraian, p.pihak, p.ntpn, p.kode_billing].some((v) => String(v || '').toLowerCase().includes(q))))
})
const jml = (a) => a.reduce((s, p) => s + p.nilai, 0)
const hariIni = keIso()

// Belanja lunas yang pajaknya berbeda dari aturan aktif (bukan manual/migrasi)
const perluPeriksa = computed(() => belanja.daftar.filter((b) => b.status === 'lunas' && !b.pajak_manual && b.sumber !== 'migrasi' && b.jenis !== 'honor'
  && JSON.stringify(pajakTerpilih(b).map((p) => [p.jenis, p.nilai])) !== JSON.stringify((b.pajak || []).filter((p) => p.nilai).map((p) => [p.jenis, p.nilai]))))
const tampilPeriksa = ref(false)

const statistik = computed(() => {
  const k = kas.kewajiban
  const disetor = k.filter((p) => p.status === 'disetor' && p.cara !== 'mitra')
  const mitra = k.filter((p) => p.cara === 'mitra' || p.cara === 'luar')
  return [
    { judul: 'Belum disetor', nilai: rupiahRingkas(kas.totalTerutang), ikon: 'TriangleAlert', nada: kas.terutang.length ? 'peringatan' : 'sukses', sub: `${kas.terutang.length} kewajiban`, ringkas: true, kunci: 'terutang' },
    { judul: 'Sudah disetor', nilai: rupiahRingkas(jml(disetor)), ikon: 'BadgeCheck', nada: 'primer', sub: `${kas.setoran.length} kode billing`, ringkas: true, kunci: 'disetor' },
    { judul: 'Mitra SIPLah / luar BOSP', nilai: rupiahRingkas(jml(mitra)), ikon: 'ShoppingBag', nada: 'primer', sub: `${mitra.length} kewajiban terima-setor`, ringkas: true, kunci: 'mitra' },
    { judul: 'Perlu diperiksa', nilai: perluPeriksa.value.length, ikon: 'Calculator', nada: perluPeriksa.value.length ? 'bahaya' : 'primer', sub: 'Pajak berbeda dari aturan', kunci: 'periksa' },
  ]
})
function klikStat(k) { if (k.kunci === 'periksa') tampilPeriksa.value = !tampilPeriksa.value; else { status.value = k.kunci; pilih.value = new Set() } }

/* ---------- Pilih & setor ---------- */
const pilih = ref(new Set())
const bisaPilih = (p) => auth.bisa('belanja') && p.status === 'terutang' && p.cara !== 'mitra'
function toggle(p) { const s = new Set(pilih.value); s.has(p.id) ? s.delete(p.id) : s.add(p.id); pilih.value = s }
const terpilih = computed(() => kas.kewajiban.filter((p) => pilih.value.has(p.id)))
function pilihSemua() { pilih.value = new Set(hasil.value.filter(bisaPilih).map((p) => p.id)) }

const form = ref(null)
function setorBaru() {
  const t = terpilih.value
  const akhir = t.map((p) => p.tgl_pungut).sort().at(-1)
  form.value = { tanggal: keIso() < akhir ? akhir : keIso(), kode_billing: '', ntpn: '', no_terima_simakda: '', bnu: '', masa: (akhir || keIso()).slice(0, 7), dari: new Set(t.map((p) => asalDariCara(p.cara_pajak))).size === 1 ? asalDariCara(t[0]?.cara_pajak) : 'bank', catatan: '', dokumen: {},
    butir: t.map((p) => ({ id_pajak: p.id, id_belanja: p.id_belanja, jenis: p.jenis, nilai: p.nilai, no_bupot: '', uraian: p.uraian })) }
}
function ubahSetoran(s) {
  form.value = { dari: 'bank', ...JSON.parse(JSON.stringify(s)), dokumen: dokSetoran(JSON.parse(JSON.stringify(s))), butir: (s.butir || []).map((x) => ({ ...x, uraian: kas.kewajiban.find((p) => p.id === x.id_pajak)?.uraian || x.id_pajak })) }
}
const menyimpan = ref(false)
const totalForm = computed(() => jml(form.value?.butir || []))
const jenisForm = computed(() => [...new Set((form.value?.butir || []).map((x) => x.jenis))])
async function simpan() {
  const f = form.value
  if (!f.tanggal) { notif.kabari('Isi tanggal setor.', 'galat'); return }
  if (f.ntpn && f.ntpn.replace(/\s/g, '').length !== 16) { if (!(await konfirmasi('NTPN biasanya 16 karakter. Tetap simpan?'))) return }
  if (f.kode_billing && f.kode_billing.replace(/\D/g, '').length !== 15) { if (!(await konfirmasi('Kode billing biasanya 15 digit. Tetap simpan?'))) return }
  if (infoNtpn.value?.ragu?.length && !ntpnCocok.value && rapiNtpn(f.ntpn) === infoNtpn.value.teks) { if (!(await konfirmasi('Huruf NTPN yang ditandai kuning belum dicocokkan dengan gambar. Tetap simpan?'))) return }
  menyimpan.value = true
  try {
    const { id, uraian: _u, bukti: _b, ...isi } = f
    isi.bukti = null // digantikan dokumen.bukti_bayar
    isi.butir = f.butir.map(({ uraian: _x, ...b }) => b)
    isi.ntpn = rapiNtpn(f.ntpn)
    isi.kode_billing = String(f.kode_billing || '').replace(/\D/g, '')
    await simpanSetoran(id || null, isi)
    notif.kabari(id ? 'Setoran diperbarui.' : `Setoran ${rupiah(totalForm.value)} tercatat.`)
    form.value = null
    pilih.value = new Set()
    await kas.segarkan()
  } catch (e) { notif.kabari(e.message, 'galat') } finally { menyimpan.value = false }
}
async function hapus() {
  if (!(await konfirmasi('Hapus setoran ini? Kewajibannya kembali berstatus terutang.'))) return
  try { await hapusSetoran(form.value); form.value = null; await kas.segarkan() } catch (e) { notif.kabari(e.message, 'galat') }
}

// Dokumen setoran (Coretax): Faktur Pajak, E-Billing, Bukti Bayar (NTPN), Bukti Potong — diunggah ke Drive
// Isinya dibaca di perangkat: kode billing, NTPN, tanggal & nomor bukti potong terisi sendiri bila masih kosong.
const mengunggah = ref('')
const infoNtpn = ref(null)
const ntpnCocok = ref(false)
const hasilBaca = ref('')
watch(form, (f, l) => { if (!f || f?.id !== l?.id) { infoNtpn.value = null; ntpnCocok.value = false; hasilBaca.value = '' } })
async function bacaIsi(file, d) {
  const f = form.value
  const semua = await bacaDokumenPajak(file, { kemajuan: (t) => { hasilBaca.value = t }, henti: () => form.value !== f })
  if (!semua.length || form.value !== f) { hasilBaca.value = ''; return [] }
  // PDF gabungan: ambil hanya halaman untuk setoran ini
  const hal = [...new Set(semua.map((x) => x.halaman))]
  const kode = String(f.kode_billing || '').replace(/\D/g, '')
  const pas = hal.length < 2 ? hal[0] : hal.find((n) => semua.some((x) => x.halaman === n && kode && x.h.kode_billing === kode)) || hal.find((n) => !kode && semua.some((x) => x.halaman === n && x.h.nominal === totalForm.value))
  if (!pas) { hasilBaca.value = `Berkas ini memuat ${hal.length} setoran. Pakai tombol "Baca e-billing/NTPN" agar terbagi sendiri.`; return [] }
  const isiHalaman = semua.filter((x) => x.halaman === pas)
  const terisi = [], beda = []
  const isi = (k, v, nama) => { if (!v) return; const kini = k === 'ntpn' ? rapiNtpn(f[k]) : String(f[k] || ''); if (!kini) { f[k] = v; terisi.push(nama) } else if (kini !== v) beda.push(nama) }
  for (const { h, ntpn } of isiHalaman) {
    if (['ebilling', 'bukti_bayar'].includes(h.jenis)) isi('kode_billing', h.kode_billing, 'kode billing')
    if (h.jenis === 'bukti_bayar') {
      if (h.ntpn && !rapiNtpn(f.ntpn)) { infoNtpn.value = ntpn; ntpnCocok.value = false }
      isi('ntpn', h.ntpn, 'NTPN')
      if (h.tanggal && h.tanggal !== f.tanggal && !f.id) { f.tanggal = h.tanggal; terisi.push('tanggal setor') } else if (h.tanggal && h.tanggal !== f.tanggal) beda.push('tanggal setor')
    }
    if (h.jenis === 'bupot' && h.no_bupot) { const x = f.butir.find((b) => !b.no_bupot && !['PPN', 'PPh 22'].includes(b.jenis) && (b.nilai === h.nominal || f.butir.length === 1)); if (x) { x.no_bupot = h.no_bupot; terisi.push('nomor bukti potong') } }
    if (h.nominal && ['ebilling', 'bukti_bayar'].includes(h.jenis) && h.nominal !== totalForm.value) beda.push(`nominal (${rupiah(h.nominal)})`)
  }
  hasilBaca.value = [terisi.length && `Terisi dari ${d.label}: ${[...new Set(terisi)].join(', ')}.`, beda.length && `Berbeda dengan isian: ${[...new Set(beda)].join(', ')}.`].filter(Boolean).join(' ')
  return isiHalaman
}
const lihatBukti = ref(null)
async function unggahDok(e, d) {
  const file = e.target.files?.[0]
  e.target.value = ''
  if (!file || !form.value) return
  mengunggah.value = d.kunci
  const terbaca = await bacaIsi(file, d).catch(() => { hasilBaca.value = ''; return [] }) // gagal baca tidak menghalangi unggah
  try {
    const th = String(form.value.tanggal || keIso()).slice(0, 4)
    const h = await unggahBerkas(file, [th, 'Pajak', d.folder], `${d.label} ${form.value.ntpn || form.value.kode_billing || ''} ${file.name}`.replace(/\s+/g, ' ').trim())
    const simpanan = { id_berkas_drive: h.id_berkas_drive, tautan: h.tautan, nama: h.nama || file.name }
    // e-billing dan bukti bayar dalam satu berkas: keduanya memakai berkas yang sama
    const ikut = terbaca.map((x) => x.h.jenis).filter((k) => k !== d.kunci && !dokSetoran(form.value)[k]?.tautan)
    form.value.dokumen = { ...(form.value.dokumen || {}), ...Object.fromEntries(ikut.map((k) => [k, simpanan])), [d.kunci]: simpanan }
    notif.kabari(`${d.label} terunggah. Tekan Simpan setoran.`)
  } catch (err) { notif.kabari(err.message, 'galat') } finally { mengunggah.value = '' }
}
function lepasDok(k) { const x = { ...(form.value.dokumen || {}) }; delete x[k]; form.value.dokumen = x }
const jumlahDok = (s) => Object.values(dokSetoran(s)).filter((x) => x?.tautan).length

const asisten = ref(null)
const buka = (p) => { asisten.value = belanja.daftar.find((b) => b.id === p.id_belanja) || null }
const semuaSetoran = ref(false)
const rekapBukti = ref(false)
const bacaBerkas = ref(false)
const salinNtpn = ref(false)
const setoranUrut = computed(() => [...kas.setoran].sort((a, b) => String(b.tanggal).localeCompare(String(a.tanggal))))
const setoranTampil = computed(() => (semuaSetoran.value ? setoranUrut.value : setoranUrut.value.slice(0, 9)))
</script>

<template>
  <div class="space-y-5">
    <GridStat :daftar="statistik" :memuat="kas.memuat" :aktif="(k) => k.kunci === status || (k.kunci === 'periksa' && tampilPeriksa)" @klik="klikStat" />

    <section v-if="tampilPeriksa" class="kartu p-4">
      <h2 class="judul-bagian mb-2"><span class="grid h-8 w-8 place-items-center rounded-lg ikon-chip-bahaya"><Ikon nama="Calculator" :ukuran="17" /></span> Pajak berbeda dari aturan tarif</h2>
      <p v-if="!perluPeriksa.length" class="text-sm text-slate-500">Semua transaksi sesuai aturan.</p>
      <button v-for="b in perluPeriksa" :key="b.id" class="flex w-full items-center gap-3 rounded-xl p-2.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800/40" @click="asisten = b">
        <Ikon nama="Wand2" :ukuran="17" class="text-[#22A08D]" /><span class="min-w-0 flex-1 truncate text-sm">{{ b.nama_pekerjaan }}</span><span class="angka text-sm">{{ rupiah(b.total) }}</span>
      </button>
    </section>

    <div class="kartu flex flex-wrap items-center gap-2 p-3">
      <div class="relative min-w-[12rem] flex-1"><Ikon nama="Search" :ukuran="17" class="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input v-model="cari" class="masukan pl-9" placeholder="Cari uraian, penyedia, NTPN…" /></div>
      <select v-model="status" class="masukan w-auto py-2.5" aria-label="Status"><option value="terutang">Terutang</option><option value="disetor">Sudah disetor</option><option value="mitra">Mitra SIPLah / luar BOSP</option><option value="semua">Semua</option></select>
      <select v-model="jenis" class="masukan w-auto py-2.5" aria-label="Jenis pajak"><option value="">Semua jenis</option><option v-for="j in ['PPN', 'PPh 21', 'PPh 22', 'PPh 23', 'PPh 4(2)']" :key="j">{{ j }}</option></select>
      <select v-model="bulan" class="masukan w-auto py-2.5" aria-label="Bulan"><option value="">Semua bulan</option><option v-for="(n, i) in NAMA_BULAN" :key="n" :value="i">{{ n }}</option></select>
      <button v-if="auth.bisa('belanja') && status === 'terutang' && hasil.some(bisaPilih)" class="tombol-garis" @click="pilihSemua"><Ikon nama="CopyCheck" :ukuran="17" class="text-biru" /> <span class="hidden sm:inline">Pilih semua</span></button>
      <div class="flex w-full flex-wrap gap-2 sm:ml-auto sm:w-auto">
        <button class="tombol-garis flex-1 px-3 sm:flex-none" @click="salinNtpn = true"><Ikon nama="Copy" :ukuran="17" class="text-[#22A08D]" /> Salin NTPN</button>
        <button v-if="auth.bisa('belanja')" class="tombol-utama flex-1 px-3 sm:flex-none" data-tur="pajak-baca" @click="bacaBerkas = true"><Ikon nama="ScanSearch" :ukuran="17" /> <span class="sm:hidden">Baca berkas</span><span class="hidden sm:inline">Baca e-billing/NTPN</span></button>
      </div>
    </div>

    <div v-if="kas.memuat" class="kartu p-10 text-center text-sm text-slate-500"><Ikon nama="RefreshCw" class="inline animate-spin" /> Memuat pajak…</div>
    <div v-else-if="!hasil.length" class="kartu flex flex-col items-center gap-3 p-10 text-center">
      <span class="grid h-14 w-14 place-items-center rounded-2xl ikon-chip-sukses"><Ikon nama="BadgeCheck" :ukuran="26" /></span>
      <p class="font-semibold">{{ status === 'terutang' ? 'Tidak ada pajak terutang.' : 'Tidak ada data yang cocok.' }}</p>
    </div>
    <div v-else class="kartu divide-y divide-slate-100 dark:divide-slate-800">
      <div v-for="p in hasil" :key="p.id" class="flex items-start gap-3 p-3.5">
        <button v-if="bisaPilih(p)" type="button" :aria-label="`Pilih ${p.jenis} ${p.uraian}`" @click="toggle(p)"
                :class="['mt-1 grid h-6 w-6 shrink-0 place-items-center rounded-md border-2 transition', pilih.has(p.id) ? 'border-biru bg-biru text-white' : 'border-slate-300 dark:border-slate-600']">
          <Ikon v-if="pilih.has(p.id)" nama="Check" :ukuran="14" />
        </button>
        <span v-else :class="['mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg', p.cara === 'mitra' ? 'ikon-chip-kuning' : 'ikon-chip-sukses']"><Ikon :nama="p.cara === 'mitra' ? 'ShoppingBag' : 'BadgeCheck'" :ukuran="15" /></span>
        <div role="button" tabindex="0" class="min-w-0 flex-1 cursor-pointer text-left" @click="buka(p)" @keydown.enter.self="buka(p)">
          <p class="flex flex-wrap items-center gap-1.5"><span :class="['lencana', WARNA_PAJAK[p.jenis]]">{{ p.jenis }}</span>
            <span class="text-xs text-slate-500">{{ CARA_PAJAK[p.cara]?.label }}<template v-if="p.tarif != null"> · {{ p.tarif }}%</template></span>
            <span v-if="p.sumber === 'migrasi'" class="lencana bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300">Migrasi</span></p>
          <p class="mt-0.5 line-clamp-2 text-sm font-semibold">{{ p.uraian }}</p>
          <p class="truncate text-xs text-slate-500">{{ tanggalPendek(p.tgl_pungut) }}<template v-if="p.pihak"> · {{ p.pihak }}</template>
            <template v-if="p.status === 'disetor' && p.cara !== 'mitra'"> · disetor {{ tanggalPendek(p.tgl_setor) }}</template>
            <template v-if="p.cara === 'mitra'"> · dibayar SIPLah {{ tanggalPendek(p.tgl_setor) }} · bukti: invoice</template></p>
          <p v-if="p.ntpn && p.cara !== 'mitra'" class="mt-0.5"><TombolSalin label="NTPN" :teks="p.ntpn" nama="NTPN" /></p>
          <p v-if="p.status === 'terutang'" :class="['text-xs font-semibold', jatuhTempo(p) < hariIni ? 'text-rose-600' : 'text-amber-600']"><Ikon nama="Clock" :ukuran="12" class="inline" /> Jatuh tempo {{ tanggalPendek(jatuhTempo(p)) }}{{ jatuhTempo(p) < hariIni ? ' — terlambat' : '' }}</p>
        </div>
        <div class="shrink-0 text-right">
          <p class="angka font-bold">{{ rupiah(p.nilai) }}</p>
          <span :class="['lencana', p.status === 'terutang' ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300' : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300']">{{ p.status === 'terutang' ? 'Terutang' : 'Disetor' }}</span>
        </div>
      </div>
    </div>

    <div v-if="pilih.size" class="sticky bottom-20 z-20 lg:bottom-4">
      <div class="bilah-melayang flex flex-wrap items-center gap-3 p-3">
        <span class="grid h-10 w-10 place-items-center rounded-xl ikon-chip"><Ikon nama="Landmark" :ukuran="19" /></span>
        <div class="min-w-0 flex-1"><p class="text-sm font-bold">{{ pilih.size }} kewajiban dipilih</p><p class="angka text-xs text-slate-500">{{ rupiah(jml(terpilih)) }} · satu kode billing</p></div>
        <button class="tombol-garis bg-white dark:bg-slate-900" @click="pilih = new Set()">Batal</button>
        <button class="tombol-utama" @click="setorBaru"><Ikon nama="Landmark" :ukuran="17" /> Catat setoran</button>
      </div>
    </div>

    <section class="kartu p-4 sm:p-5">
      <div class="mb-3 flex flex-wrap items-center gap-2">
        <h2 class="judul-bagian flex-1"><span class="grid h-8 w-8 place-items-center rounded-lg ikon-chip-tosca"><Ikon nama="Landmark" :ukuran="17" /></span> Riwayat setoran (kode billing & NTPN)</h2>
        <button v-if="setoranUrut.length" class="tombol-garis px-3 py-1.5 text-sm" @click="rekapBukti = true"><Ikon nama="Files" :ukuran="16" class="text-[#22A08D]" /> Rekap bukti setor (1 PDF)</button>
      </div>
      <p v-if="!setoranUrut.length" class="text-sm text-slate-500">Belum ada setoran. Centang kewajiban terutang lalu “Catat setoran”.</p>
      <div v-else class="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
        <div v-for="s in setoranTampil" :key="s.id" role="button" tabindex="0" class="cursor-pointer rounded-xl border border-slate-200 p-3 text-left transition hover:border-biru/40 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800/40" @click="auth.bisa('belanja') && ubahSetoran(s)" @keydown.enter.self="auth.bisa('belanja') && ubahSetoran(s)">
          <div class="flex items-center justify-between gap-2"><span class="text-xs text-slate-500">{{ tanggalPendek(s.tanggal) }} · masa {{ s.masa }}</span><b class="angka text-sm">{{ rupiah(s.total) }}</b></div>
          <p class="mt-1 flex items-center gap-1"><span :class="['kode truncate text-sm font-bold', !s.ntpn && 'text-amber-600']">{{ s.ntpn || 'NTPN belum diisi' }}</span><TombolSalin v-if="s.ntpn" ikon-saja :teks="s.ntpn" nama="NTPN" :ukuran="14" /></p>
          <p class="kode truncate text-xs text-slate-500">Billing {{ s.kode_billing || '-' }}<template v-if="s.bnu"> · {{ s.bnu }}</template></p>
          <p :class="['mt-1 flex items-center gap-1 text-xs font-semibold', jumlahDok(s) >= 3 ? 'text-emerald-600' : jumlahDok(s) ? 'text-sky-600' : 'text-amber-600']"><Ikon :nama="jumlahDok(s) ? 'FileCheck2' : 'FileX'" :ukuran="13" /> {{ jumlahDok(s) }}/4 dokumen · {{ ASAL_SETORAN.find((a) => a.nilai === (s.dari || 'bank'))?.label || 'Kas tunai' }}</p>
          <p class="mt-1 flex flex-wrap gap-1"><span v-for="j in [...new Set((s.butir || []).map((x) => x.jenis))]" :key="j" :class="['lencana', WARNA_PAJAK[j]]">{{ j }}</span><span class="text-xs text-slate-500">{{ (s.butir || []).length }} kewajiban</span></p>
        </div>
      </div>
      <button v-if="setoranUrut.length > 9" class="tombol-garis mt-3" @click="semuaSetoran = !semuaSetoran"><Ikon :nama="semuaSetoran ? 'ChevronsDownUp' : 'ChevronsUpDown'" :ukuran="16" class="text-biru" /> {{ semuaSetoran ? 'Ringkas' : `Tampilkan semua (${setoranUrut.length})` }}</button>
    </section>

    <Laci v-if="form" :judul="form.id ? 'Ubah setoran pajak' : 'Catat setoran pajak'" :subjudul="`${form.butir.length} kewajiban · ${rupiah(totalForm)}`" ikon="Landmark" @tutup="form = null">
      <div class="space-y-4 p-5">
        <div class="grid gap-3 sm:grid-cols-2">
          <div><label class="label" for="st-tgl">Tanggal setor</label><input id="st-tgl" v-model="form.tanggal" type="date" class="masukan" /></div>
          <div><label class="label" for="st-masa">Masa pajak</label><PilihBulan id="st-masa" v-model="form.masa" /></div>
          <div><label class="label" for="st-bil">Kode billing (15 digit)</label><input id="st-bil" v-model="form.kode_billing" inputmode="numeric" class="masukan kode" placeholder="0xxxxxxxxxxxxxx" /></div>
          <IsianNtpn id="st-ntpn" v-model="form.ntpn" v-model:cocok="ntpnCocok" :info="infoNtpn" />
          <div><label class="label" for="st-bnu">BNU ARKAS setor pajak</label><input id="st-bnu" v-model="form.bnu" class="masukan kode" placeholder="BNU …" />
            <p v-if="jenisForm.length > 1" class="mt-1 text-xs text-slate-500">Beberapa jenis pajak: BNU per jenis bisa diisi di bawah.</p></div>
          <div><label class="label" for="st-sim">No. Terima SIMAKDA (opsional)</label><input id="st-sim" v-model="form.no_terima_simakda" class="masukan kode" placeholder="00016-1.01.0.00.0.00.01.0047-2026" /></div>
        </div>
        <div>
          <p class="label">Dibayar dari</p>
          <div class="grid gap-2 sm:grid-cols-2">
            <label v-for="a in ASAL_SETORAN" :key="a.nilai" :class="['flex cursor-pointer gap-2.5 rounded-xl border p-2.5 text-sm transition', form.dari === a.nilai ? 'border-biru bg-blue-50 ring-1 ring-biru/40 dark:bg-blue-950/30' : 'border-slate-200 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800/40']">
              <input v-model="form.dari" type="radio" :value="a.nilai" class="sr-only" />
              <Ikon :nama="a.ikon" :ukuran="18" :class="['mt-0.5 shrink-0', a.warna]" />
              <span><b>{{ a.label }}</b><span class="block text-xs text-slate-500">{{ a.ket }}</span></span>
            </label>
          </div>
          <p v-if="form.dari === 'tunai'" class="mt-1 text-xs text-amber-600">Setoran lama ini tercatat “Kas tunai sekolah”. Pilih salah satu di atas untuk memperbaruinya.</p>
        </div>
        <div class="rounded-xl border border-dashed border-slate-300 p-3 dark:border-slate-600">
          <p class="mb-2 flex items-center gap-2 text-sm font-semibold"><Ikon nama="Paperclip" :ukuran="16" class="text-biru" /> Dokumen setoran (PDF atau JPG)</p>
          <div class="grid gap-2 sm:grid-cols-2">
            <div v-for="(d, i) in DOKUMEN_SETORAN" :key="d.kunci" :class="['rounded-xl border p-2.5', form.dokumen?.[d.kunci]?.tautan ? 'border-emerald-300 bg-emerald-50/60 dark:border-emerald-800 dark:bg-emerald-950/20' : 'border-slate-200 dark:border-slate-700']">
              <div class="flex items-start gap-2">
                <span :class="['grid h-7 w-7 shrink-0 place-items-center rounded-lg text-xs font-bold', form.dokumen?.[d.kunci]?.tautan ? 'ikon-chip-sukses' : 'ikon-chip']"><Ikon :nama="form.dokumen?.[d.kunci]?.tautan ? 'Check' : d.ikon" :ukuran="15" /></span>
                <div class="min-w-0 flex-1"><p class="text-sm font-semibold">{{ i + 1 }}. {{ d.label }}</p><p class="text-[11px] leading-snug text-slate-500">{{ d.ket }}</p></div>
              </div>
              <div class="mt-2 flex flex-wrap gap-1.5">
                <button v-if="form.dokumen?.[d.kunci]?.tautan" type="button" class="tombol-garis px-2 py-1 text-xs" @click="lihatBukti = { ...form.dokumen[d.kunci], judul: d.label }"><Ikon nama="ScanEye" :ukuran="14" class="text-biru" /> Preview</button>
                <label class="tombol-garis cursor-pointer px-2 py-1 text-xs"><Ikon :nama="mengunggah === d.kunci ? 'RefreshCw' : 'Upload'" :ukuran="14" :class="mengunggah === d.kunci && 'animate-spin'" /> {{ form.dokumen?.[d.kunci]?.tautan ? 'Ganti' : 'Unggah' }}
                  <input type="file" accept="application/pdf,image/*" class="sr-only" :disabled="!!mengunggah" @change="unggahDok($event, d)" /></label>
                <button v-if="form.dokumen?.[d.kunci]?.tautan" type="button" class="tombol px-2 py-1 text-xs text-rose-600" @click="lepasDok(d.kunci)"><Ikon nama="X" :ukuran="14" /> Lepas</button>
              </div>
            </div>
          </div>
          <p v-if="hasilBaca" class="mt-2 flex items-start gap-1.5 rounded-lg bg-blue-50 p-2 text-xs font-semibold text-blue-900 dark:bg-blue-950/40 dark:text-blue-200"><Ikon nama="ScanSearch" :ukuran="14" class="mt-px shrink-0" /> {{ hasilBaca }}</p>
          <p class="mt-2 text-xs text-slate-500">Alur Coretax: e-billing → bayar (terbit NTPN) → bukti potong. Semua dokumen ikut tampil di rincian transaksi yang pajaknya disetor.</p>
        </div>
        <div v-if="jenisForm.length > 1" class="grid gap-2 sm:grid-cols-2">
          <label v-for="j in jenisForm" :key="j" class="text-xs text-slate-500">BNU {{ j }}<input :value="form.bnu_jenis?.[j] || ''" class="masukan kode py-1.5" @input="form.bnu_jenis = { ...(form.bnu_jenis || {}), [j]: $event.target.value }" /></label>
        </div>
        <div>
          <p class="label">Kewajiban dalam setoran ini</p>
          <div class="divide-y divide-slate-100 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-700">
            <div v-for="(x, i) in form.butir" :key="x.id_pajak" class="space-y-1.5 p-2.5">
              <div class="flex items-center gap-2 text-sm"><span :class="['lencana', WARNA_PAJAK[x.jenis]]">{{ x.jenis }}</span><span class="min-w-0 flex-1 truncate">{{ x.uraian }}</span><b class="angka">{{ rupiah(x.nilai) }}</b>
                <button v-if="form.butir.length > 1" class="rounded p-1 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40" aria-label="Keluarkan" @click="form.butir.splice(i, 1)"><Ikon nama="X" :ukuran="15" /></button></div>
              <input v-if="x.jenis !== 'PPN' && x.jenis !== 'PPh 22'" v-model="x.no_bupot" class="masukan kode py-1.5 text-xs" placeholder="Nomor bukti potong e-Bupot (opsional)" />
            </div>
          </div>
        </div>
        <p class="rounded-xl bg-slate-50 p-3 text-xs text-slate-500 dark:bg-slate-800/50">Satu kode billing boleh untuk beberapa kewajiban dengan KAP/KJS dan masa yang sama. Setoran tercatat di Buku Pembantu Pajak dan BKU (pengeluaran).</p>
      </div>
      <template #kaki>
        <button class="tombol-utama" :disabled="menyimpan" @click="simpan"><Ikon :nama="menyimpan ? 'RefreshCw' : 'Save'" :ukuran="17" :class="menyimpan && 'animate-spin'" /> Simpan setoran</button>
        <button class="tombol-garis" @click="form = null">Batal</button>
        <button v-if="form.id" class="tombol ml-auto text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40" @click="hapus"><Ikon nama="Trash2" :ukuran="16" /> Hapus</button>
      </template>
    </Laci>

    <PratinjauDrive v-if="lihatBukti" :berkas="lihatBukti" :judul="lihatBukti.judul || 'Dokumen setoran pajak'" @tutup="lihatBukti = null" />
    <AsistenPajak v-if="asisten" :belanja="asisten" @tutup="asisten = null" />
    <BacaBuktiPajak v-if="bacaBerkas" @tutup="bacaBerkas = false" @tersimpan="pilih = new Set()" />
    <SalinNtpn v-if="salinNtpn" @tutup="salinNtpn = false" @baca="salinNtpn = false; bacaBerkas = true" />
    <RekapBuktiPajak v-if="rekapBukti" :setoran="kas.setoran" :tahun="kas.tahun" @tutup="rekapBukti = false" />
  </div>
</template>
