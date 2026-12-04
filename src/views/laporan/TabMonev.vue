<script setup>
// Laporan → Monev: Instrumen Monitoring & Evaluasi Dana BOSP (gabungan format Disdik Kota Makassar 2024, 2025 &
// Kertas Kerja Pemeriksaan Lapangan 2026). Angka dihitung otomatis dari SIBOS; jawaban daftar periksa diusulkan
// otomatis lalu bisa diubah. Disimpan per tahap, dicetak F4 untuk ditandatangani dan diserahkan ke tim monev.
import { ref, reactive, computed, watch, onMounted, nextTick } from 'vue'
import { useKas } from '@/stores/kas'
import { useBelanja } from '@/stores/belanja'
import { useRkas } from '@/stores/rkas'
import { useAset } from '@/stores/aset'
import { useNotifikasi } from '@/stores/notifikasi'
import { muatBahan } from '@/services/bahanBelanja'
import { muatSatu, simpanSatu } from '@/services/catatan'
import { PILIHAN_TAHAP, KATEGORI_PTK, STATUS_PTK, SARPRAS, KELENGKAPAN, PERIKSA, CATATAN } from '@/config/monev'
import { hitungMonev } from '@/utils/monev'
import { rupiah, keIso, NAMA_BULAN, tanggalPanjang } from '@/utils/format'
import Ikon from '@/components/Ikon.vue'
import InputAngka from '@/components/InputAngka.vue'
import CetakSurat from '@/components/cetak/CetakSurat.vue'
import DokMonev from '@/components/cetak/DokMonev.vue'
import DokBapMonev from '@/components/cetak/DokBapMonev.vue'

const kas = useKas()
const belanja = useBelanja()
const rkas = useRkas()
const aset = useAset()
const notif = useNotifikasi()

const bahan = ref(null)
const tahap = ref(new Date().getMonth() >= 6 ? 2 : 1)
const f = reactive(kosong())
const memuat = ref(false)
const menyimpan = ref(false)
const berubah = ref(false)
const cetak = ref('') // '' | 'instrumen' | 'bap'
const buka = reactive({ profil: false, data: false, uang: false, lengkap: true, catatan: false, bap: false, ...Object.fromEntries(PERIKSA.map((g) => [g.kunci, true])) })

function kosong() {
  return {
    tahun: kas.tahun, tahap: tahap.value, tanggal: keIso(), surat_tugas: '', aspek: { reguler: true, kinerja: false }, kinerja_nilai: 0,
    bank: '', no_rekening: '', saldo_koran: '', ket_selisih: '', utang_lalu: 0,
    profil: { ks_status: 'PNS', ks_hp: '', ks_tmt: '', ks_tmt_sekolah: '', sertifikat_tanah: '', luas_tanah: '', luas_bangunan: '', lantai: '', status_tanah: 'Milik Pemda', akreditasi: '', rehab: 'Tidak ada', tahun_rehab: '', izin_nomor: '', izin_berlaku: '', kurikulum: 'Kurikulum Merdeka (Kelas VII, VIII, IX)', regrouping: 'tidak' },
    rombel: { vii: 0, viii: 0, ix: 0 }, siswa: { vii: { l: 0, p: 0 }, viii: { l: 0, p: 0 }, ix: { l: 0, p: 0 } },
    sarpras_ubah: {}, jawab: {}, catatan: {}, bap: { tgl_surat_tugas: '', admin: '', fisik: '', dokumen: '', rekomendasi: '', batas: '' }, tim: [{ nama: '', peran: 'Koordinator' }, { nama: '', peran: 'Ketua Tim' }, { nama: '', peran: 'Anggota' }, { nama: '', peran: 'Anggota' }],
  }
}
const idDok = () => `${kas.tahun}-T${tahap.value}`

const h = computed(() => hitungMonev({
  tahun: kas.tahun, tahap: tahap.value, belanja: belanja.daftar, kas: kas.kas, baris: kas.baris, kewajiban: kas.kewajiban, tutup: kas.tutup, koran: kas.koran,
  uraian: rkas.uraian, nama: rkas.nama, pegawai: bahan.value?.pegawai || [], ruang: aset.ruang, aset: aset.aktif, persediaan: aset.persediaan, profil: bahan.value?.profil,
}))

async function muat() {
  memuat.value = true
  try {
    if (!bahan.value) bahan.value = await muatBahan()
    await aset.muat({ latar: true }).catch(() => {})
    const d = await muatSatu('monev', idDok())
    // Profil, rombel & tim diambil dari tahap lain bila tahap ini belum pernah diisi
    const lain = d ? null : await muatSatu('monev', `${kas.tahun}-T${tahap.value === 1 ? 2 : 1}`).catch(() => null) || await muatSatu('monev', `${kas.tahun - 1}-T2`).catch(() => null)
    const dasar = kosong()
    Object.keys(f).forEach((k) => delete f[k])
    Object.assign(f, dasar, d || {}, lain && !d ? { profil: { ...dasar.profil, ...lain.profil }, rombel: lain.rombel, siswa: lain.siswa, bank: lain.bank, no_rekening: lain.no_rekening, tim: lain.tim, sarpras_ubah: lain.sarpras_ubah || {} } : {}, { tahun: kas.tahun, tahap: tahap.value })
    f.bap = { ...dasar.bap, ...(f.bap || {}) }
    if (!d) isiOtomatis(false)
    await nextTick()
    berubah.value = !d
  } catch (e) { notif.kabari(e.message, 'galat') } finally { memuat.value = false }
}
onMounted(muat)
watch([tahap, () => kas.tahun], muat)
watch(f, () => { berubah.value = true }, { deep: true })

// Usulan otomatis: hanya mengisi butir yang belum dijawab (semua = timpa jawaban lama juga)
function isiOtomatis(semua = false) {
  let n = 0
  Object.entries(h.value.usulan).forEach(([k, v]) => { if (semua || !f.jawab[k]?.jawab) { f.jawab[k] = { ...v }; n++ } })
  if (semua || n) notif.kabari(`${n} butir diisi otomatis dari data SIBOS. Periksa kembali sebelum dicetak.`)
}
const jawab = (k, v) => { f.jawab[k] = { ...(f.jawab[k] || {}), jawab: f.jawab[k]?.jawab === v ? '' : v } }
const ket = (k, v) => { f.jawab[k] = { ...(f.jawab[k] || {}), ket: v } }
const semuaButir = [...KELENGKAPAN.map((x) => x.kode), ...PERIKSA.flatMap((g) => g.butir.map((x) => x.kode))]
const terjawab = computed(() => semuaButir.filter((k) => f.jawab[k]?.jawab).length)

async function simpan() {
  menyimpan.value = true
  try { await simpanSatu('monev', idDok(), JSON.parse(JSON.stringify(f)), `Menyimpan instrumen Monev BOSP ${idDok()}`); berubah.value = false; notif.kabari('Instrumen Monev tersimpan.') } catch (e) { notif.kabari(e.message, 'galat') } finally { menyimpan.value = false }
}
const jumlahRombel = computed(() => ['vii', 'viii', 'ix'].reduce((s, k) => s + (Number(f.rombel[k]) || 0), 0))
const jumlahSiswa = computed(() => ['vii', 'viii', 'ix'].reduce((s, k) => s + (Number(f.siswa[k].l) || 0) + (Number(f.siswa[k].p) || 0), 0))
const WARNA = { violet: 'bg-violet-100 text-violet-700 dark:bg-violet-900/40 dark:text-violet-200', amber: 'ikon-chip-peringatan', sky: 'ikon-chip', emerald: 'ikon-chip-sukses', rose: 'ikon-chip-bahaya', teal: 'ikon-chip-tosca' }
// Berita Acara Pemeriksaan: temuan disusun dari jawaban "Tidak" / "Tidak Ada", batas = 7 hari kerja setelah pemeriksaan
function tambahHariKerja(iso, n) { const d = new Date(`${iso || keIso()}T00:00:00`); while (n > 0) { d.setDate(d.getDate() + 1); if (d.getDay() !== 0 && d.getDay() !== 6) n-- } return keIso(d) }
function susunTemuan() {
  f.bap ||= {}
  const tidak = (b) => f.jawab[b.kode]?.jawab === 'tidak'
  const teks = (b) => `${b.teks}${f.jawab[b.kode]?.ket ? ' — ' + f.jawab[b.kode].ket : ''}`
  const adm = PERIKSA.filter((g) => g.kunci !== 'fisik').flatMap((g) => g.butir.filter(tidak))
  const fis = PERIKSA.find((g) => g.kunci === 'fisik').butir.filter(tidak)
  const dok = KELENGKAPAN.filter(tidak)
  f.bap.admin = adm.length ? adm.map(teks).join('\n') : 'Administrasi keuangan dan SPJ telah sesuai ketentuan Juknis BOSP.'
  f.bap.fisik = fis.length ? fis.map(teks).join('\n') : 'Barang/aset dan hasil pemeliharaan ada secara fisik dan sesuai SPJ.'
  f.bap.dokumen = dok.length ? dok.map((b) => `Belum tersedia: ${teks(b)}`).join('\n') : ''
  f.bap.rekomendasi = [...dok.map((b) => `Melengkapi ${b.teks.charAt(0).toLowerCase() + b.teks.slice(1)}`), ...adm.slice(0, 4).map((b) => `Memperbaiki/menindaklanjuti: ${b.teks.charAt(0).toLowerCase() + b.teks.slice(1)}`)].join('\n')
  if (!f.bap.batas) f.bap.batas = tambahHariKerja(f.tanggal, 7)
  notif.kabari('Temuan & rekomendasi disusun dari jawaban "Tidak". Periksa kembali sebelum dicetak.')
}
const tahapIni = computed(() => PILIHAN_TAHAP.find((x) => x.nilai === tahap.value))
</script>

<template>
  <div class="space-y-4">
    <!-- Kepala: tahap, tanggal, aksi -->
    <section class="kartu p-4 sm:p-5">
      <div class="flex flex-wrap items-center gap-3">
        <span class="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-violet-100 text-violet-700 dark:bg-violet-900/40 dark:text-violet-200"><Ikon nama="ClipboardCheck" :ukuran="22" /></span>
        <div class="min-w-0 flex-1">
          <h2 class="font-extrabold">Instrumen Monitoring &amp; Evaluasi Dana BOSP</h2>
          <p class="text-xs text-slate-500">Gabungan format Disdik Kota Makassar (Instrumen 2024 &amp; 2025, Kertas Kerja Pemeriksaan Lapangan). Angka terisi otomatis dari SIBOS.</p>
        </div>
        <div class="flex flex-wrap gap-2">
          <button class="tombol-garis" :disabled="memuat" title="Isi otomatis butir yang belum dijawab" @click="isiOtomatis(false)"><Ikon nama="WandSparkles" :ukuran="16" class="text-violet-600" /> Isi otomatis</button>
          <button class="tombol-garis" :disabled="menyimpan || memuat" @click="simpan"><Ikon :nama="menyimpan ? 'RefreshCw' : 'Save'" :ukuran="16" :class="['text-biru', menyimpan && 'animate-spin']" /> Simpan<span v-if="berubah" class="h-2 w-2 rounded-full bg-amber-500" /></button>
          <button class="tombol-garis" :disabled="memuat" title="Berita Acara Pemeriksaan Lapangan" @click="cetak = 'bap'"><Ikon nama="FileSignature" :ukuran="16" class="text-emerald-600" /> Cetak BAP</button>
          <button class="tombol-utama" :disabled="memuat" @click="cetak = 'instrumen'"><Ikon nama="Printer" :ukuran="16" /> Cetak Instrumen</button>
        </div>
      </div>
      <div class="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div><label class="label text-xs" for="mv-tahap">Tahap</label>
          <select id="mv-tahap" v-model.number="tahap" class="masukan"><option v-for="t in PILIHAN_TAHAP" :key="t.nilai" :value="t.nilai">{{ t.label }}</option></select></div>
        <div><label class="label text-xs" for="mv-tgl">Tanggal monitoring</label><input id="mv-tgl" v-model="f.tanggal" type="date" class="masukan" /></div>
        <div><label class="label text-xs" for="mv-st">Nomor surat tugas (opsional)</label><input id="mv-st" v-model="f.surat_tugas" class="masukan" /></div>
        <div><span class="label text-xs">Aspek</span>
          <div class="flex gap-3 pt-2 text-sm"><label class="flex items-center gap-1.5"><input v-model="f.aspek.reguler" type="checkbox" class="h-4 w-4 accent-biru" /> Reguler</label>
            <label class="flex items-center gap-1.5"><input v-model="f.aspek.kinerja" type="checkbox" class="h-4 w-4 accent-biru" /> Kinerja</label></div></div>
      </div>
      <div class="mt-4 grid gap-2 sm:grid-cols-4">
        <div class="rounded-xl bg-violet-50 p-3 dark:bg-violet-950/30"><p class="text-xs text-slate-500">Butir terjawab</p><p class="angka text-lg font-extrabold text-violet-700 dark:text-violet-300">{{ terjawab }}/{{ semuaButir.length }}</p></div>
        <div class="rounded-xl bg-sky-50 p-3 dark:bg-sky-950/30"><p class="text-xs text-slate-500">Penerimaan tahap {{ tahap === 1 ? 'I' : 'II' }}</p><p class="angka text-lg font-extrabold text-sky-700 dark:text-sky-300">{{ rupiah(h.keuangan.terima) }}</p></div>
        <div class="rounded-xl bg-emerald-50 p-3 dark:bg-emerald-950/30"><p class="text-xs text-slate-500">Realisasi BKU tahap ini</p><p class="angka text-lg font-extrabold text-emerald-700 dark:text-emerald-300">{{ rupiah(h.keuangan.realisasi) }}</p></div>
        <div class="rounded-xl bg-amber-50 p-3 dark:bg-amber-950/30"><p class="text-xs text-slate-500">Kelengkapan SPJ rata-rata</p><p class="angka text-lg font-extrabold text-amber-700 dark:text-amber-300">{{ h.ringkas.rataLengkap }}% <span class="text-xs font-normal">({{ h.ringkas.lunasTahap }} transaksi)</span></p></div>
      </div>
    </section>

    <!-- Profil sekolah -->
    <section class="kartu overflow-hidden">
      <button class="flex w-full items-center gap-3 p-4 text-left" :aria-expanded="buka.profil" @click="buka.profil = !buka.profil">
        <span class="grid h-9 w-9 place-items-center rounded-xl ikon-chip"><Ikon nama="School" :ukuran="18" /></span>
        <span class="flex-1"><b>I–II. Identitas &amp; Profil Sekolah</b><span class="block text-xs text-slate-500">Nama, NPSN, Kepala Sekolah &amp; Bendahara otomatis; data tanah, izin &amp; siswa diisi sekali (terbawa ke tahap berikutnya)</span></span>
        <Ikon :nama="buka.profil ? 'ChevronUp' : 'ChevronDown'" :ukuran="18" class="text-slate-400" />
      </button>
      <div v-if="buka.profil" class="space-y-4 border-t border-slate-100 p-4 dark:border-slate-800">
        <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div><label class="label text-xs" for="mv-kss">Status Kepala Sekolah</label><select id="mv-kss" v-model="f.profil.ks_status" class="masukan"><option>PNS</option><option>Plt.</option><option>Plh.</option><option>Definitif</option></select></div>
          <div><label class="label text-xs" for="mv-hp">No. HP Kepala Sekolah</label><input id="mv-hp" v-model="f.profil.ks_hp" class="masukan" inputmode="tel" /></div>
          <div><label class="label text-xs" for="mv-tmt">TMT Kepala Sekolah</label><input id="mv-tmt" v-model="f.profil.ks_tmt" type="date" class="masukan" /></div>
          <div><label class="label text-xs" for="mv-tmt2">TMT di sekolah ini</label><input id="mv-tmt2" v-model="f.profil.ks_tmt_sekolah" type="date" class="masukan" /></div>
          <div><label class="label text-xs" for="mv-ser">No. sertifikat tanah</label><input id="mv-ser" v-model="f.profil.sertifikat_tanah" class="masukan" /></div>
          <div class="grid grid-cols-2 gap-2"><div><label class="label text-xs" for="mv-lt">Luas tanah (m²)</label><input id="mv-lt" v-model="f.profil.luas_tanah" class="masukan angka" inputmode="decimal" /></div><div><label class="label text-xs" for="mv-lb">Luas bangunan (m²)</label><input id="mv-lb" v-model="f.profil.luas_bangunan" class="masukan angka" inputmode="decimal" /></div></div>
          <div class="grid grid-cols-2 gap-2"><div><label class="label text-xs" for="mv-lan">Jumlah lantai</label><input id="mv-lan" v-model="f.profil.lantai" class="masukan angka" inputmode="numeric" /></div>
            <div><label class="label text-xs" for="mv-stt">Status tanah</label><select id="mv-stt" v-model="f.profil.status_tanah" class="masukan"><option>Milik Pemda</option><option>Cagar Budaya</option><option>Hibah</option><option>Sewa/Pinjam</option></select></div></div>
          <div><label class="label text-xs" for="mv-akr">Akreditasi</label><input id="mv-akr" v-model="f.profil.akreditasi" class="masukan" placeholder="A (Unggul)" /></div>
          <div class="grid grid-cols-2 gap-2"><div><label class="label text-xs" for="mv-reh">Rehab sekolah</label><select id="mv-reh" v-model="f.profil.rehab" class="masukan"><option>Tidak ada</option><option>Ringan</option><option>Berat</option><option>Total</option></select></div>
            <div><label class="label text-xs" for="mv-thr">Tahun rehab</label><input id="mv-thr" v-model="f.profil.tahun_rehab" class="masukan angka" inputmode="numeric" /></div></div>
          <div><label class="label text-xs" for="mv-izn">No. sertifikat izin operasional</label><input id="mv-izn" v-model="f.profil.izin_nomor" class="masukan" /></div>
          <div><label class="label text-xs" for="mv-izb">Izin berlaku s.d.</label><input id="mv-izb" v-model="f.profil.izin_berlaku" type="date" class="masukan" /></div>
          <div><label class="label text-xs" for="mv-rg">Regrouping</label><select id="mv-rg" v-model="f.profil.regrouping" class="masukan"><option value="tidak">Tidak</option><option value="ya">Ya</option></select></div>
          <div class="sm:col-span-2 lg:col-span-4"><label class="label text-xs" for="mv-kur">Kurikulum &amp; kelas</label><input id="mv-kur" v-model="f.profil.kurikulum" class="masukan" /></div>
        </div>
        <div class="overflow-x-auto">
          <table class="w-full min-w-[30rem] text-sm">
            <thead class="text-xs text-slate-500"><tr><th class="p-2 text-left">Data siswa &amp; rombel</th><th class="p-2">Kelas VII</th><th class="p-2">Kelas VIII</th><th class="p-2">Kelas IX</th><th class="p-2">Jumlah</th></tr></thead>
            <tbody>
              <tr><td class="p-1.5">Rombongan belajar</td><td v-for="k in ['vii', 'viii', 'ix']" :key="k" class="p-1"><input v-model.number="f.rombel[k]" type="number" min="0" class="masukan angka py-1.5" :aria-label="`Rombel kelas ${k.toUpperCase()}`" /></td><td class="angka p-2 text-center font-bold">{{ jumlahRombel }}</td></tr>
              <tr v-for="jk in [['l', 'Siswa laki-laki'], ['p', 'Siswa perempuan']]" :key="jk[0]"><td class="p-1.5">{{ jk[1] }}</td><td v-for="k in ['vii', 'viii', 'ix']" :key="k" class="p-1"><input v-model.number="f.siswa[k][jk[0]]" type="number" min="0" class="masukan angka py-1.5" :aria-label="`${jk[1]} kelas ${k.toUpperCase()}`" /></td>
                <td class="angka p-2 text-center font-bold">{{ ['vii', 'viii', 'ix'].reduce((s, k) => s + (Number(f.siswa[k][jk[0]]) || 0), 0) }}</td></tr>
              <tr class="font-bold"><td class="p-2">Jumlah siswa</td><td v-for="k in ['vii', 'viii', 'ix']" :key="k" class="angka p-2 text-center">{{ (Number(f.siswa[k].l) || 0) + (Number(f.siswa[k].p) || 0) }}</td><td class="angka p-2 text-center">{{ jumlahSiswa }}</td></tr>
            </tbody>
          </table>
        </div>
      </div>
    </section>

    <!-- PTK & sarpras -->
    <section class="kartu overflow-hidden">
      <button class="flex w-full items-center gap-3 p-4 text-left" :aria-expanded="buka.data" @click="buka.data = !buka.data">
        <span class="grid h-9 w-9 place-items-center rounded-xl ikon-chip-tosca"><Ikon nama="Users" :ukuran="18" /></span>
        <span class="flex-1"><b>III–IV. PTK &amp; Sarana Prasarana</b><span class="block text-xs text-slate-500">Otomatis dari data Pegawai, Ruang &amp; Aset — {{ h.ptk.total.jumlah }} PTK aktif</span></span>
        <Ikon :nama="buka.data ? 'ChevronUp' : 'ChevronDown'" :ukuran="18" class="text-slate-400" />
      </button>
      <div v-if="buka.data" class="grid gap-4 border-t border-slate-100 p-4 lg:grid-cols-2 dark:border-slate-800">
        <div class="overflow-x-auto">
          <table class="w-full text-sm">
            <thead class="bg-slate-50 text-xs text-slate-500 dark:bg-slate-800/60"><tr><th class="p-2 text-left">PTK</th><th v-for="s in STATUS_PTK" :key="s.kunci" class="p-2">{{ s.nama }}</th><th class="p-2">Jml</th></tr></thead>
            <tbody class="divide-y divide-slate-100 dark:divide-slate-800">
              <tr v-for="k in KATEGORI_PTK" :key="k.kunci"><td class="p-2">{{ k.nama }}</td><td v-for="s in STATUS_PTK" :key="s.kunci" class="angka p-2 text-center">{{ h.ptk.tabel[k.kunci][s.kunci] || '-' }}</td><td class="angka p-2 text-center font-bold">{{ h.ptk.tabel[k.kunci].jumlah }}</td></tr>
            </tbody>
          </table>
          <p class="mt-2 text-xs text-slate-500">Kategori dibaca dari jabatan pegawai; perbaiki jabatan/status di Master Data → Pegawai bila tidak sesuai.</p>
        </div>
        <div class="grid grid-cols-2 gap-2 sm:grid-cols-3">
          <div v-for="s in SARPRAS" :key="s.kunci" class="rounded-lg bg-slate-50 p-2 dark:bg-slate-800/50">
            <label class="block truncate text-xs text-slate-500" :for="`sp-${s.kunci}`" :title="s.nama">{{ s.nama }}</label>
            <input :id="`sp-${s.kunci}`" :value="f.sarpras_ubah[s.kunci] ?? h.sarpras[s.kunci]" type="number" min="0" class="masukan angka mt-1 py-1" @input="f.sarpras_ubah[s.kunci] = $event.target.value === '' ? undefined : Number($event.target.value)" />
          </div>
        </div>
      </div>
    </section>

    <!-- Keuangan -->
    <section class="kartu overflow-hidden">
      <button class="flex w-full items-center gap-3 p-4 text-left" :aria-expanded="buka.uang" @click="buka.uang = !buka.uang">
        <span class="grid h-9 w-9 place-items-center rounded-xl ikon-chip-peringatan"><Ikon nama="Wallet" :ukuran="18" /></span>
        <span class="flex-1"><b>V–VIII. Penyaluran, Keuangan, Realisasi &amp; Pajak</b><span class="block text-xs text-slate-500">Otomatis dari BKU, belanja Lunas &amp; buku pajak — {{ tahapIni.label }}</span></span>
        <Ikon :nama="buka.uang ? 'ChevronUp' : 'ChevronDown'" :ukuran="18" class="text-slate-400" />
      </button>
      <div v-if="buka.uang" class="space-y-4 border-t border-slate-100 p-4 dark:border-slate-800">
        <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div><label class="label text-xs" for="mv-bank">Bank BOSP</label><input id="mv-bank" v-model="f.bank" class="masukan" placeholder="Bank Sulselbar" /></div>
          <div><label class="label text-xs" for="mv-rek">Nomor rekening BOSP</label><input id="mv-rek" v-model="f.no_rekening" class="masukan kode" inputmode="numeric" /></div>
          <div><label class="label text-xs" for="mv-koran">Saldo menurut rekening koran</label><InputAngka id="mv-koran" v-model="f.saldo_koran" class="masukan angka" placeholder="Saldo akhir di rek. koran" /></div>
          <div><label class="label text-xs" for="mv-utang">Utang pajak tahun lalu dibayar tahun ini</label><InputAngka id="mv-utang" v-model="f.utang_lalu" class="masukan angka" /></div>
          <div v-if="f.aspek.kinerja"><label class="label text-xs" for="mv-kin">Dana BOSP Kinerja</label><InputAngka id="mv-kin" v-model="f.kinerja_nilai" class="masukan angka" /></div>
          <div class="sm:col-span-2 lg:col-span-3"><label class="label text-xs" for="mv-sel">Keterangan selisih (bila ada)</label><input id="mv-sel" v-model="f.ket_selisih" class="masukan" placeholder="mis. pajak belum disetor, bunga bank belum dicatat" /></div>
        </div>
        <div class="grid gap-2 text-sm sm:grid-cols-2 lg:grid-cols-4">
          <div v-for="x in [['Saldo awal periode', h.keuangan.saldoAwal], ['Penerimaan tahap', h.keuangan.terima], ['Total tersedia', h.keuangan.tersedia], ['Realisasi BKU', h.keuangan.realisasi], ['Saldo akhir BKU', h.keuangan.saldoBku], ['Saldo bank (BKU)', h.keuangan.saldoBank], ['Saldo kas tunai', h.keuangan.saldoTunai], ['Pajak belum disetor', h.pajak.terutang]]" :key="x[0]" class="rounded-lg bg-slate-50 p-2.5 dark:bg-slate-800/50">
            <p class="text-xs text-slate-500">{{ x[0] }}</p><p class="angka font-bold">{{ rupiah(x[1]) }}</p></div>
        </div>
        <div class="overflow-x-auto">
          <table class="w-full min-w-[36rem] text-sm">
            <thead class="bg-slate-50 text-xs text-slate-500 dark:bg-slate-800/60"><tr><th class="p-2 text-left">Bulan</th><th v-for="j in h.jenisAda" :key="j.kunci" class="p-2 text-right">{{ j.nama.replace('Belanja ', '') }}</th><th class="p-2 text-right">Jumlah</th></tr></thead>
            <tbody class="divide-y divide-slate-100 dark:divide-slate-800">
              <tr v-for="x in h.bulanan" :key="x.bulan"><td class="p-2">{{ NAMA_BULAN[x.bulan] }}</td><td v-for="j in h.jenisAda" :key="j.kunci" class="angka p-2 text-right">{{ x[j.kunci] ? rupiah(x[j.kunci]) : '-' }}</td><td class="angka p-2 text-right font-bold">{{ rupiah(x.jumlah) }}</td></tr>
            </tbody>
          </table>
        </div>
      </div>
    </section>

    <!-- Kelengkapan dokumen -->
    <section class="kartu overflow-hidden">
      <button class="flex w-full items-center gap-3 p-4 text-left" :aria-expanded="buka.lengkap" @click="buka.lengkap = !buka.lengkap">
        <span class="grid h-9 w-9 place-items-center rounded-xl ikon-chip"><Ikon nama="FolderCheck" :ukuran="18" /></span>
        <span class="flex-1"><b>IX. Kelengkapan Dokumen Pelaporan</b><span class="block text-xs text-slate-500">{{ KELENGKAPAN.filter((x) => f.jawab[x.kode]?.jawab).length }}/{{ KELENGKAPAN.length }} dijawab · <Ikon nama="Sparkles" :ukuran="11" class="inline text-violet-500" /> = diusulkan dari data SIBOS</span></span>
        <Ikon :nama="buka.lengkap ? 'ChevronUp' : 'ChevronDown'" :ukuran="18" class="text-slate-400" />
      </button>
      <ol v-if="buka.lengkap" class="divide-y divide-slate-100 border-t border-slate-100 dark:divide-slate-800 dark:border-slate-800">
        <li v-for="(x, i) in KELENGKAPAN" :key="x.kode" class="grid gap-2 p-3 sm:grid-cols-[1fr_auto_16rem] sm:items-center">
          <p class="flex gap-2 text-sm"><span class="angka w-5 shrink-0 text-right text-xs text-slate-400">{{ i + 1 }}.</span><span>{{ x.teks }} <Ikon v-if="h.usulan[x.kode]" nama="Sparkles" :ukuran="12" class="inline text-violet-500" /></span></p>
          <div class="flex gap-1">
            <button v-for="v in [['ada', 'Ada', 'emerald'], ['tidak', 'Tidak', 'rose']]" :key="v[0]" type="button" :class="['rounded-lg border px-3 py-1.5 text-xs font-semibold', f.jawab[x.kode]?.jawab === v[0] ? (v[2] === 'emerald' ? 'border-emerald-600 bg-emerald-600 text-white' : 'border-rose-600 bg-rose-600 text-white') : 'border-slate-300 dark:border-slate-600']" :aria-pressed="f.jawab[x.kode]?.jawab === v[0]" @click="jawab(x.kode, v[0])">{{ v[1] }}</button>
          </div>
          <input :value="f.jawab[x.kode]?.ket || ''" class="masukan py-1.5 text-xs" :placeholder="h.usulan[x.kode]?.ket || 'Keterangan'" :aria-label="`Keterangan ${x.teks}`" @input="ket(x.kode, $event.target.value)" />
        </li>
      </ol>
    </section>

    <!-- Daftar periksa -->
    <section v-for="g in PERIKSA" :key="g.kunci" class="kartu overflow-hidden">
      <button class="flex w-full items-center gap-3 p-4 text-left" :aria-expanded="buka[g.kunci]" @click="buka[g.kunci] = !buka[g.kunci]">
        <span :class="['grid h-9 w-9 place-items-center rounded-xl', WARNA[g.warna] || 'ikon-chip']"><Ikon :nama="g.ikon" :ukuran="18" /></span>
        <span class="flex-1"><b>{{ g.judul }}</b><span class="block text-xs text-slate-500">{{ g.butir.filter((x) => f.jawab[x.kode]?.jawab).length }}/{{ g.butir.length }} dijawab</span></span>
        <Ikon :nama="buka[g.kunci] ? 'ChevronUp' : 'ChevronDown'" :ukuran="18" class="text-slate-400" />
      </button>
      <ol v-if="buka[g.kunci]" class="divide-y divide-slate-100 border-t border-slate-100 dark:divide-slate-800 dark:border-slate-800">
        <li v-for="(x, i) in g.butir" :key="x.kode" class="grid gap-2 p-3 sm:grid-cols-[1fr_auto_16rem] sm:items-center">
          <p class="flex gap-2 text-sm"><span class="angka w-5 shrink-0 text-right text-xs text-slate-400">{{ i + 1 }}.</span><span>{{ x.teks }} <Ikon v-if="h.usulan[x.kode]" nama="Sparkles" :ukuran="12" class="inline text-violet-500" /></span></p>
          <div class="flex gap-1">
            <button v-for="v in [['ya', 'Ya', 'emerald'], ['tidak', 'Tidak', 'rose']]" :key="v[0]" type="button" :class="['rounded-lg border px-3 py-1.5 text-xs font-semibold', f.jawab[x.kode]?.jawab === v[0] ? (v[2] === 'emerald' ? 'border-emerald-600 bg-emerald-600 text-white' : 'border-rose-600 bg-rose-600 text-white') : 'border-slate-300 dark:border-slate-600']" :aria-pressed="f.jawab[x.kode]?.jawab === v[0]" @click="jawab(x.kode, v[0])">{{ v[1] }}</button>
          </div>
          <input :value="f.jawab[x.kode]?.ket || ''" class="masukan py-1.5 text-xs" :placeholder="h.usulan[x.kode]?.ket || 'Keterangan / temuan'" :aria-label="`Keterangan ${x.teks}`" @input="ket(x.kode, $event.target.value)" />
        </li>
      </ol>
    </section>

    <!-- Catatan & tim -->
    <section class="kartu overflow-hidden">
      <button class="flex w-full items-center gap-3 p-4 text-left" :aria-expanded="buka.catatan" @click="buka.catatan = !buka.catatan">
        <span class="grid h-9 w-9 place-items-center rounded-xl bg-violet-100 text-violet-700 dark:bg-violet-900/40 dark:text-violet-200"><Ikon nama="NotebookPen" :ukuran="18" /></span>
        <span class="flex-1"><b>XI. Catatan, Masukan &amp; Tim Monitoring</b><span class="block text-xs text-slate-500">Kendala, manfaat, masalah, saran dan nama tim monitoring dinas</span></span>
        <Ikon :nama="buka.catatan ? 'ChevronUp' : 'ChevronDown'" :ukuran="18" class="text-slate-400" />
      </button>
      <div v-if="buka.catatan" class="grid gap-3 border-t border-slate-100 p-4 lg:grid-cols-2 dark:border-slate-800">
        <div v-for="c in CATATAN.filter((x) => !x.kinerja || f.aspek.kinerja)" :key="c.kunci"><label class="label text-xs" :for="`ct-${c.kunci}`">{{ c.judul }}</label><textarea :id="`ct-${c.kunci}`" v-model="f.catatan[c.kunci]" rows="3" class="masukan text-sm" /></div>
        <div class="lg:col-span-2">
          <p class="label text-xs">Tim monitoring/verifikasi Dinas Pendidikan (boleh dikosongkan — diisi tangan)</p>
          <div v-for="(t, i) in f.tim" :key="i" class="mb-1.5 flex gap-2">
            <span class="grid h-9 w-7 shrink-0 place-items-center rounded-lg bg-biru/10 text-xs font-bold text-biru">{{ i + 1 }}</span>
            <input v-model="t.nama" class="masukan flex-1 py-1.5" placeholder="Nama / NIP" :aria-label="`Nama tim ${i + 1}`" />
            <input v-model="t.peran" class="masukan w-36 py-1.5" placeholder="Peran" :aria-label="`Peran tim ${i + 1}`" />
            <button type="button" class="grid h-9 w-9 place-items-center rounded-lg text-rose-600 hover:bg-rose-50" :aria-label="`Hapus tim ${i + 1}`" @click="f.tim.splice(i, 1)"><Ikon nama="Trash2" :ukuran="15" /></button>
          </div>
          <button type="button" class="tombol-garis py-1.5 text-xs" @click="f.tim.push({ nama: '', peran: 'Anggota' })"><Ikon nama="Plus" :ukuran="14" /> Anggota tim</button>
        </div>
      </div>
    </section>

    <!-- Berita Acara Pemeriksaan Lapangan -->
    <section class="kartu overflow-hidden">
      <button class="flex w-full items-center gap-3 p-4 text-left" :aria-expanded="buka.bap" @click="buka.bap = !buka.bap">
        <span class="grid h-9 w-9 place-items-center rounded-xl ikon-chip-sukses"><Ikon nama="FileSignature" :ukuran="18" /></span>
        <span class="flex-1"><b>XII. Berita Acara Pemeriksaan (BAP) Lapangan</b><span class="block text-xs text-slate-500">Temuan &amp; rekomendasi bisa disusun otomatis dari jawaban "Tidak"; tim pemeriksa diambil dari bagian XI</span></span>
        <Ikon :nama="buka.bap ? 'ChevronUp' : 'ChevronDown'" :ukuran="18" class="text-slate-400" />
      </button>
      <div v-if="buka.bap" class="grid gap-3 border-t border-slate-100 p-4 lg:grid-cols-2 dark:border-slate-800">
        <div class="flex flex-wrap items-end gap-3 lg:col-span-2">
          <div><label class="label text-xs" for="bap-tst">Tanggal surat tugas</label><input id="bap-tst" v-model="f.bap.tgl_surat_tugas" type="date" class="masukan" /></div>
          <div><label class="label text-xs" for="bap-bts">Batas tindak lanjut</label><input id="bap-bts" v-model="f.bap.batas" type="date" class="masukan" /></div>
          <button type="button" class="tombol-garis" @click="f.bap.batas = tambahHariKerja(f.tanggal, 7)"><Ikon nama="CalendarClock" :ukuran="16" /> 7 hari kerja</button>
          <button type="button" class="tombol-garis ml-auto" @click="susunTemuan"><Ikon nama="WandSparkles" :ukuran="16" class="text-violet-600" /> Susun temuan otomatis</button>
        </div>
        <div><label class="label text-xs" for="bap-adm">1. Kesesuaian administrasi &amp; keuangan <span class="font-normal text-slate-400">(satu butir per baris)</span></label><textarea id="bap-adm" v-model="f.bap.admin" rows="5" class="masukan text-sm" /></div>
        <div><label class="label text-xs" for="bap-fis">2. Kesesuaian fisik barang &amp; pemeliharaan</label><textarea id="bap-fis" v-model="f.bap.fisik" rows="5" class="masukan text-sm" /></div>
        <div><label class="label text-xs" for="bap-dok">3. Temuan / kekurangan dokumen</label><textarea id="bap-dok" v-model="f.bap.dokumen" rows="5" class="masukan text-sm" /></div>
        <div><label class="label text-xs" for="bap-rek">Rekomendasi perbaikan</label><textarea id="bap-rek" v-model="f.bap.rekomendasi" rows="5" class="masukan text-sm" /></div>
      </div>
    </section>

    <CetakSurat v-if="cetak" :judul="`${cetak === 'bap' ? 'BAP Lapangan' : 'Instrumen Monev'} BOSP Tahap ${tahap === 1 ? 'I' : 'II'} ${kas.tahun}`" @tutup="cetak = ''">
      <template #default="{ profil, pejabat }">
        <DokBapMonev v-if="cetak === 'bap'" :f="f" :profil="profil" :pejabat="pejabat" />
        <DokMonev v-else :f="f" :h="h" :profil="profil" :pejabat="pejabat" />
      </template>
    </CetakSurat>
  </div>
</template>
