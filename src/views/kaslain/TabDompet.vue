<script setup>
// Tempat Dana: di mana uang kas lain berada — kas tunai (dipegang siapa) dan rekening (termasuk rekening pribadi
// penanggung jawab yang menerima transfer pegawai). Saldo per tempat = saldo awal + masuk − keluar ± pindah dana.
import InputAngka from '@/components/InputAngka.vue'
import { ref, reactive, computed } from 'vue'
import { pakaiKasLain } from './pakaiKasLain'
import { useAuth } from '@/stores/auth'
import { useNotifikasi } from '@/stores/notifikasi'
import { konfirmasi } from '@/utils/konfirmasi'
import { JENIS_DOMPET, labelDompet } from '@/utils/kasLain'
import { rupiah, tanggalPendek } from '@/utils/format'
import Ikon from '@/components/Ikon.vue'
import Lembar from './Lembar.vue'

const auth = useAuth()
const notif = useNotifikasi()
const kl = pakaiKasLain()
const { dompet, dompetAktif, transaksi, saldoTempat, cariDompet, hariIni, namaPos } = kl

const semua = computed(() => [...dompet.value].sort((a, b) => (a.aktif === false) - (b.aktif === false) || (a.jenis === 'tunai' ? 0 : 1) - (b.jenis === 'tunai' ? 0 : 1)))
const totalTempat = computed(() => dompetAktif.value.reduce((a, d) => a + saldoTempat(d), 0))
// Transaksi yang belum ditentukan tempatnya (data lama / lupa memilih)
const tanpaTempat = computed(() => transaksi.value.filter((t) => t.jenis !== 'pindah' && !t.dompet_id))
const nilaiTanpa = computed(() => tanpaTempat.value.reduce((a, t) => a + (t.jenis === 'masuk' ? 1 : -1) * (Number(t.nilai) || 0), 0))
const totalPos = computed(() => kl.posUrut.value.reduce((a, p) => a + kl.saldo(p), 0))

const f = ref(null)
const fd = reactive({})
function buka(d = null) {
  Object.assign(fd, { id: null, nama: '', jenis: 'tunai', pemegang: auth.pengguna?.nama || '', bank: '', no_rek: '', atas_nama: '', utama: false, saldo_awal: 0, aktif: true, ket: '' }, d ? { ...d } : {})
  f.value = true
}
async function simpan() {
  if (!fd.nama.trim()) return notif.kabari('Isi nama tempat dana.', 'galat')
  try {
    const { id, ...isi } = fd
    if (isi.utama) for (const d of dompet.value.filter((x) => x.utama && x.id !== id)) await kl.simpanDompet(d.id, { ...d, utama: false })
    await kl.simpanDompet(id, isi); f.value = null; notif.kabari('Tempat dana disimpan.')
  } catch (e) { notif.kabari(e.message, 'galat') }
}
async function hapus() {
  if (!(await konfirmasi(`Hapus tempat dana "${fd.nama}"?`))) return
  try { await kl.hapusDompet(fd); f.value = null } catch (e) { notif.kabari(e.message, 'galat') }
}

// Pindah dana
const pindah = ref(null)
const fp = reactive({ tanggal: '', nilai: 0, dari_dompet: '', ke_dompet: '', ket: '' })
function bukaPindah() { Object.assign(fp, { tanggal: hariIni(), nilai: 0, dari_dompet: dompetAktif.value[1]?.id || '', ke_dompet: dompetAktif.value[0]?.id || '', ket: '' }); pindah.value = true }
async function simpanPindah() {
  if (!(Number(fp.nilai) > 0) || !fp.dari_dompet || !fp.ke_dompet || fp.dari_dompet === fp.ke_dompet) return notif.kabari('Lengkapi asal, tujuan, dan nilai.', 'galat')
  try { await kl.pindahDana({ ...fp }); pindah.value = null; notif.kabari('Pindah dana tercatat.') } catch (e) { notif.kabari(e.message, 'galat') }
}
// Riwayat per tempat
const lihat = ref(null)
const riwayat = computed(() => !lihat.value ? [] : transaksi.value
  .filter((t) => (t.jenis === 'pindah' ? t.dari_dompet === lihat.value.id || t.ke_dompet === lihat.value.id : t.dompet_id === lihat.value.id))
  .map((t) => ({ ...t, efek: t.jenis === 'pindah' ? (t.ke_dompet === lihat.value.id ? 1 : -1) : t.jenis === 'masuk' ? 1 : -1 }))
  .sort((a, b) => String(b.tanggal).localeCompare(String(a.tanggal))).slice(0, 60))
async function tetapkanTempat(t, id) {
  try { const { id: tid, ...isi } = t; await kl.simpanTransaksi(tid, { ...isi, dompet_id: id }, false) } catch (e) { notif.kabari(e.message, 'galat') }
}
const bisa = computed(() => auth.bisa('kas_lain'))
</script>

<template>
  <div class="space-y-4">
    <div class="kartu flex flex-wrap items-center gap-3 p-4">
      <div class="min-w-0 flex-1">
        <p class="text-xs font-semibold uppercase tracking-wide text-slate-500">Uang tercatat di semua tempat</p>
        <p class="angka text-2xl font-extrabold text-[#167A6B] dark:text-teal-300">{{ rupiah(totalTempat) }}</p>
        <p class="text-xs text-slate-500">Saldo semua pos {{ rupiah(totalPos) }}<template v-if="nilaiTanpa"> · <b class="text-amber-600">{{ rupiah(nilaiTanpa) }} belum ditentukan tempatnya</b></template></p>
      </div>
      <template v-if="bisa">
        <button class="tombol-garis" :disabled="dompetAktif.length < 2" @click="bukaPindah"><Ikon nama="ArrowLeftRight" :ukuran="17" class="text-biru" /> Pindah dana</button>
        <button class="tombol-utama" @click="buka()"><Ikon nama="Plus" :ukuran="17" /> Tempat dana</button>
      </template>
    </div>

    <p v-if="!semua.length" class="kartu flex items-start gap-2 p-4 text-sm text-slate-600 dark:text-slate-300"><Ikon nama="Lightbulb" :ukuran="17" class="mt-0.5 shrink-0 text-[#E3A414]" />
      Tambahkan tempat uang disimpan, mis. <b>Kas tunai</b> (dipegang bendahara), <b>Rekening BSI a.n. penanggung jawab arisan</b>, atau rekening pribadi tempat pegawai mentransfer. Setiap setoran lalu dicatat masuk ke tempat mana.</p>

    <div class="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      <button v-for="d in semua" :key="d.id" :class="['kartu flex flex-col gap-2 p-4 text-left transition hover:shadow-md', d.aktif === false && 'opacity-55']" @click="lihat = d">
        <div class="flex items-start gap-3">
          <span :class="['grid h-10 w-10 shrink-0 place-items-center rounded-xl', JENIS_DOMPET[d.jenis].chip]"><Ikon :nama="JENIS_DOMPET[d.jenis].ikon" :ukuran="18" /></span>
          <div class="min-w-0 flex-1"><p class="truncate font-bold">{{ d.nama }}<span v-if="d.utama" class="lencana ml-1 bg-blue-50 text-biru">utama</span></p><p class="truncate text-xs text-slate-500">{{ labelDompet(d) }}</p></div>
          <button v-if="bisa" class="text-slate-400 hover:text-biru" :aria-label="`Ubah ${d.nama}`" @click.stop="buka(d)"><Ikon nama="Pencil" :ukuran="15" /></button>
        </div>
        <p class="angka text-xl font-extrabold">{{ rupiah(saldoTempat(d)) }}</p>
      </button>
    </div>

    <section v-if="tanpaTempat.length && bisa" class="kartu space-y-2 border-l-4 border-l-amber-500 p-4">
      <h3 class="flex items-center gap-2 text-sm font-bold"><Ikon nama="CircleHelp" :ukuran="17" class="text-amber-500" /> Transaksi belum ditentukan tempatnya ({{ tanpaTempat.length }})</h3>
      <div v-for="t in tanpaTempat.slice(0, 30)" :key="t.id" class="flex flex-wrap items-center gap-2 rounded-xl bg-slate-50 p-2 text-xs dark:bg-slate-800/50">
        <span class="min-w-0 flex-1 truncate">{{ tanggalPendek(t.tanggal) }} · {{ namaPos(t.pos_id) }} · {{ t.uraian }}</span>
        <b :class="['angka', t.jenis === 'masuk' ? 'text-emerald-600' : 'text-rose-600']">{{ t.jenis === 'masuk' ? '+' : '−' }}{{ rupiah(t.nilai) }}</b>
        <select class="masukan w-auto py-1 text-xs" aria-label="Tetapkan tempat" @change="tetapkanTempat(t, $event.target.value)"><option value="">Tetapkan…</option><option v-for="d in dompetAktif" :key="d.id" :value="d.id">{{ d.nama }}</option></select>
      </div>
    </section>

    <!-- Riwayat -->
    <Lembar v-if="lihat" :judul="lihat.nama" :sub="labelDompet(lihat)" :ikon="JENIS_DOMPET[lihat.jenis].ikon" :chip="JENIS_DOMPET[lihat.jenis].chip" @tutup="lihat = null">
      <p class="angka text-2xl font-extrabold">{{ rupiah(saldoTempat(lihat)) }}</p>
      <ul class="divide-y divide-slate-100 dark:divide-slate-800">
        <li v-for="t in riwayat" :key="t.id" class="flex items-center gap-2 py-2 text-sm">
          <span class="min-w-0 flex-1"><span class="block truncate">{{ t.uraian }}</span><span class="text-xs text-slate-500">{{ tanggalPendek(t.tanggal) }}<template v-if="t.jenis !== 'pindah'"> · {{ namaPos(t.pos_id) }}</template></span></span>
          <b :class="['angka shrink-0', t.efek > 0 ? 'text-emerald-600' : 'text-rose-600']">{{ t.efek > 0 ? '+' : '−' }}{{ rupiah(t.nilai) }}</b>
        </li>
        <li v-if="!riwayat.length" class="py-6 text-center text-sm text-slate-500">Belum ada transaksi di tempat ini.</li>
      </ul>
    </Lembar>

    <!-- Formulir tempat -->
    <Lembar v-if="f" :judul="fd.id ? 'Ubah tempat dana' : 'Tempat dana baru'" sub="Kas tunai atau rekening" ikon="Wallet" chip="ikon-chip-tosca" @tutup="f = null">
      <div class="flex gap-2">
        <label v-for="(j, k) in JENIS_DOMPET" :key="k" :class="['flex flex-1 cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-sm font-semibold', fd.jenis === k ? 'border-biru bg-biru/10 text-biru dark:text-blue-300' : 'border-slate-200 dark:border-slate-700']">
          <input v-model="fd.jenis" type="radio" :value="k" class="sr-only" /><Ikon :nama="j.ikon" :ukuran="16" /> {{ j.label }}</label>
      </div>
      <div><label class="label" for="d-nama">Nama</label><input id="d-nama" v-model="fd.nama" class="masukan" :placeholder="fd.jenis === 'tunai' ? 'Kas tunai bendahara' : 'Rekening arisan'" /></div>
      <div v-if="fd.jenis === 'tunai'"><label class="label" for="d-pg">Dipegang oleh</label><input id="d-pg" v-model="fd.pemegang" class="masukan" /></div>
      <div v-else class="grid gap-3 sm:grid-cols-3">
        <div><label class="label" for="d-bank">Bank</label><input id="d-bank" v-model="fd.bank" class="masukan" placeholder="BSI / Sulselbar / BRI" /></div>
        <div><label class="label" for="d-no">Nomor rekening</label><input id="d-no" v-model="fd.no_rek" class="masukan kode" inputmode="numeric" /></div>
        <div><label class="label" for="d-an">Atas nama</label><input id="d-an" v-model="fd.atas_nama" class="masukan" /></div>
      </div>
      <div class="grid grid-cols-2 gap-3">
        <div><label class="label" for="d-awal">Saldo awal</label><InputAngka id="d-awal" v-model="fd.saldo_awal" class="masukan" :desimal="0" /></div>
        <div><label class="label" for="d-ket">Keterangan</label><input id="d-ket" v-model="fd.ket" class="masukan" placeholder="opsional" /></div>
      </div>
      <label v-if="fd.jenis === 'rekening'" class="flex items-center gap-2 text-sm"><input v-model="fd.utama" type="checkbox" class="h-4 w-4 accent-[#1A62E8]" /> Rekening utama (bawaan untuk transfer & dicantumkan di surat tagihan)</label>
      <label class="flex items-center gap-2 text-sm"><input v-model="fd.aktif" type="checkbox" class="h-4 w-4 accent-[#1A62E8]" /> Aktif</label>
      <template #kaki>
        <button v-if="fd.id" class="tombol-garis mr-auto text-rose-600" aria-label="Hapus" @click="hapus"><Ikon nama="Trash2" :ukuran="16" /></button>
        <button class="tombol-garis" @click="f = null">Batal</button>
        <button class="tombol-utama" @click="simpan"><Ikon nama="Save" :ukuran="16" /> Simpan</button>
      </template>
    </Lembar>

    <!-- Pindah dana -->
    <Lembar v-if="pindah" judul="Pindah dana" sub="Antar tempat — saldo pos tidak berubah" ikon="ArrowLeftRight" chip="ikon-chip" @tutup="pindah = null">
      <div class="grid gap-3 sm:grid-cols-2">
        <div><label class="label" for="pd-dari">Dari</label><select id="pd-dari" v-model="fp.dari_dompet" class="masukan"><option v-for="d in dompetAktif" :key="d.id" :value="d.id">{{ d.nama }} ({{ rupiah(saldoTempat(d)) }})</option></select></div>
        <div><label class="label" for="pd-ke">Ke</label><select id="pd-ke" v-model="fp.ke_dompet" class="masukan"><option v-for="d in dompetAktif" :key="d.id" :value="d.id">{{ d.nama }}</option></select></div>
        <div><label class="label" for="pd-tgl">Tanggal</label><input id="pd-tgl" v-model="fp.tanggal" type="date" class="masukan" /></div>
        <div><label class="label" for="pd-n">Nilai</label><InputAngka id="pd-n" v-model="fp.nilai" class="masukan" :desimal="0" /></div>
      </div>
      <input v-model="fp.ket" class="masukan" placeholder="Keterangan, mis. ditarik tunai dari rekening pribadi" aria-label="Keterangan" />
      <template #kaki><button class="tombol-garis" @click="pindah = null">Batal</button><button class="tombol-utama" @click="simpanPindah"><Ikon nama="Save" :ukuran="16" /> Simpan</button></template>
    </Lembar>
  </div>
</template>
