<script setup>
// Publikasi Kas Lain & Iuran: ringkasan yang diterbitkan pengelola ke halaman publik (tanpa login) sebagai bentuk
// transparansi & akuntabilitas — saldo per pos, pemasukan/pengeluaran, capaian iuran, pengeluaran, dan (opsional) status per orang.
import { ref, computed, onMounted, watchEffect } from 'vue'
import QRCode from 'qrcode'
import { pakaiKasLain } from './pakaiKasLain'
import { useAuth } from '@/stores/auth'
import { useNotifikasi } from '@/stores/notifikasi'
import { konfirmasi } from '@/utils/konfirmasi'
import { muatSatu, simpanSatu, hapusSatu } from '@/services/catatan'
import { WARNA_POS, labelPeriode, jumlah } from '@/utils/kasLain'
import { rupiah, tanggalPanjang, formatWaktuRelatif } from '@/utils/format'
import Ikon from '@/components/Ikon.vue'

const auth = useAuth()
const notif = useNotifikasi()
const kl = pakaiKasLain()
const { posUrut, transaksi, tagihan, namaPos, saldo } = kl
const url = `${location.origin}${location.pathname}#/info-kas`
const qr = ref('')
watchEffect(async () => { qr.value = await QRCode.toDataURL(url, { margin: 1, width: 360, errorCorrectionLevel: 'M' }) })

const tahun = ref(new Date().getFullYear())
const posPilih = ref(posUrut.value.filter((p) => p.aktif !== false).map((p) => p.id))
const tampilNama = ref(false)
const tampilKeluar = ref(true)
const judul = ref('Laporan Kas Iuran Pegawai')
const terbit = ref(null)
const sibuk = ref(false)
onMounted(async () => { terbit.value = await muatSatu('publik', 'kas_lain').catch(() => null); if (terbit.value) { tampilNama.value = !!terbit.value.tampil_nama; judul.value = terbit.value.judul || judul.value } })

const th = computed(() => String(tahun.value))
function susun() {
  const pos = posUrut.value.filter((p) => posPilih.value.includes(p.id))
  const dlm = (t) => String(t.tanggal).startsWith(th.value) && t.jenis !== 'pindah'
  const bulan = Array.from({ length: 12 }, (_, i) => ({ masuk: 0, keluar: 0, i }))
  const isiPos = pos.map((p) => {
    const tr = transaksi.value.filter((t) => t.pos_id === p.id && dlm(t))
    tr.forEach((t) => { const m = Number(String(t.tanggal).slice(5, 7)) - 1; if (m >= 0) bulan[m][t.jenis === 'masuk' ? 'masuk' : 'keluar'] += Number(t.nilai) || 0 })
    const tg = tagihan.value.filter((t) => t.pos_id === p.id && String(t.periode).startsWith(th.value))
    return {
      nama: p.nama, ikon: p.ikon || 'WalletCards', warna: (WARNA_POS[p.warna] || WARNA_POS.biru).garis, ket: p.ket || '', pj: p.pj?.nama || '',
      saldo_awal: saldo(p, `${th.value - 1}-12-31`), masuk: jumlah(tr.filter((t) => t.jenis === 'masuk')), keluar: jumlah(tr.filter((t) => t.jenis === 'keluar')), saldo: saldo(p, `${th.value}-12-31`),
      tagihan: jumlah(tg, 'nominal'), terkumpul: jumlah(tg, 'dibayar'), orang: new Set(tg.map((t) => t.orang?.nama)).size, lunas: tg.filter((t) => t.status === 'lunas').length, jml_tagihan: tg.length,
      pengeluaran: tampilKeluar.value ? tr.filter((t) => t.jenis === 'keluar').sort((a, b) => String(a.tanggal).localeCompare(String(b.tanggal))).map((t) => ({ tanggal: t.tanggal, uraian: t.uraian, nilai: t.nilai })) : [],
    }
  })
  let orang = []
  if (tampilNama.value) {
    const m = new Map()
    tagihan.value.filter((t) => posPilih.value.includes(t.pos_id) && String(t.periode).startsWith(th.value)).forEach((t) => {
      const k = t.orang?.nama || '-'
      if (!m.has(k)) m.set(k, { nama: k, tagihan: 0, dibayar: 0 })
      const o = m.get(k); o.tagihan += t.nominal; o.dibayar += t.dibayar
    })
    orang = [...m.values()].sort((a, b) => a.nama.localeCompare(b.nama)).map((o) => ({ ...o, lunas: o.dibayar >= o.tagihan }))
  }
  return { judul: judul.value, tahun: tahun.value, pos: isiPos, bulan, orang, tampil_nama: tampilNama.value, sekolah: 'UPT SPF SMP Negeri 19 Makassar', pengelola: auth.pengguna?.nama || '' }
}
const calon = computed(susun)
async function terbitkan() {
  if (!(await konfirmasi(`Terbitkan ringkasan kas ${tahun.value} ke halaman publik?${tampilNama.value ? '\n\nNama & status setoran tiap orang IKUT tampil.' : '\n\nTanpa nama orang.'}`))) return
  sibuk.value = true
  try { const isi = { ...susun(), diterbitkan: new Date().toISOString() }; await simpanSatu('publik', 'kas_lain', isi, `Menerbitkan publikasi kas lain & iuran ${tahun.value}`); terbit.value = isi; notif.kabari('Halaman publik diperbarui.') } catch (e) { notif.kabari(e.message, 'galat') } finally { sibuk.value = false }
}
async function cabut() {
  if (!(await konfirmasi('Cabut halaman publik kas? Tautan yang tersebar akan menampilkan "belum diterbitkan".'))) return
  try { await hapusSatu('publik', 'kas_lain', 'Mencabut publikasi kas lain & iuran'); terbit.value = null } catch (e) { notif.kabari(e.message, 'galat') }
}
function salin() { navigator.clipboard?.writeText(url); notif.kabari('Tautan disalin.') }
</script>

<template>
  <div class="grid gap-4 lg:grid-cols-[1fr_20rem]">
    <section class="kartu space-y-4 p-4 sm:p-5">
      <div class="flex items-center gap-3">
        <span :class="['grid h-11 w-11 place-items-center rounded-xl', terbit ? 'ikon-chip-sukses' : 'ikon-chip']"><Ikon :nama="terbit ? 'Globe' : 'GlobeLock'" :ukuran="20" /></span>
        <div class="min-w-0 flex-1"><h2 class="judul-bagian">{{ terbit ? 'Halaman publik aktif' : 'Belum diterbitkan' }}</h2>
          <p class="text-xs text-slate-500">{{ terbit ? `Diterbitkan ${formatWaktuRelatif(new Date(terbit.diterbitkan))} · tahun ${terbit.tahun}${terbit.tampil_nama ? ' · dengan nama' : ''}` : 'Pegawai bisa melihat ringkasan kas lewat tautan/QR tanpa login.' }}</p></div>
      </div>
      <div class="grid gap-3 sm:grid-cols-[1fr_8rem]">
        <div><label class="label" for="pk-judul">Judul halaman</label><input id="pk-judul" v-model="judul" class="masukan" /></div>
        <div><label class="label" for="pk-th">Tahun</label><input id="pk-th" v-model.number="tahun" type="number" class="masukan" /></div>
      </div>
      <div><p class="label">Pos yang ditampilkan</p>
        <div class="flex flex-wrap gap-2"><label v-for="p in posUrut" :key="p.id" :class="['flex cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold', posPilih.includes(p.id) ? 'border-biru bg-biru/10 text-biru dark:text-blue-300' : 'border-slate-200 dark:border-slate-700']">
          <input v-model="posPilih" type="checkbox" :value="p.id" class="sr-only" /><Ikon :nama="p.ikon || 'WalletCards'" :ukuran="14" /> {{ p.nama }}</label></div></div>
      <label class="flex items-start gap-2 text-sm"><input v-model="tampilKeluar" type="checkbox" class="mt-0.5 h-4 w-4 accent-[#1A62E8]" /> <span>Tampilkan rincian pengeluaran (tanggal, uraian, nilai)</span></label>
      <label class="flex items-start gap-2 text-sm"><input v-model="tampilNama" type="checkbox" class="mt-0.5 h-4 w-4 accent-[#1A62E8]" /> <span>Tampilkan nama & status setoran per orang <span class="block text-xs text-slate-500">Pastikan sudah disepakati bersama; tanpa nomor WA atau rekening.</span></span></label>
      <div class="grid gap-2 rounded-xl bg-slate-50 p-3 text-sm dark:bg-slate-800/50 sm:grid-cols-3">
        <div><p class="text-xs text-slate-500">Pemasukan</p><b class="angka">{{ rupiah(jumlah(calon.pos, 'masuk')) }}</b></div>
        <div><p class="text-xs text-slate-500">Pengeluaran</p><b class="angka">{{ rupiah(jumlah(calon.pos, 'keluar')) }}</b></div>
        <div><p class="text-xs text-slate-500">Saldo</p><b class="angka">{{ rupiah(jumlah(calon.pos, 'saldo')) }}</b></div>
      </div>
      <div class="flex flex-wrap gap-2">
        <button class="tombol-utama" :disabled="sibuk || !posPilih.length" @click="terbitkan"><Ikon :nama="sibuk ? 'RefreshCw' : 'Megaphone'" :ukuran="17" :class="sibuk && 'animate-spin'" /> {{ terbit ? 'Terbitkan ulang' : 'Terbitkan' }}</button>
        <a :href="url" target="_blank" rel="noopener" class="tombol-garis"><Ikon nama="ExternalLink" :ukuran="16" class="text-biru" /> Buka halaman</a>
        <button v-if="terbit" class="tombol-garis text-rose-600" @click="cabut"><Ikon nama="EyeOff" :ukuran="16" /> Cabut</button>
      </div>
      <p class="flex gap-2 text-xs text-slate-500"><Ikon nama="Info" :ukuran="14" class="mt-0.5 shrink-0" /> Angka publik tidak berubah sendiri; terbitkan ulang setiap selesai pengumpulan bulanan.</p>
    </section>
    <section class="kartu flex flex-col items-center gap-3 p-4 text-center">
      <img v-if="qr" :src="qr" alt="QR halaman kas" class="h-48 w-48 rounded-xl bg-white p-2" />
      <p class="kode break-all text-xs text-slate-500">{{ url }}</p>
      <button class="tombol-garis w-full" @click="salin"><Ikon nama="Copy" :ukuran="16" class="text-biru" /> Salin tautan</button>
      <a v-if="qr" :href="qr" download="QR Kas Iuran.png" class="tombol-garis w-full"><Ikon nama="Download" :ukuran="16" class="text-biru" /> Unduh QR</a>
    </section>
  </div>
</template>
