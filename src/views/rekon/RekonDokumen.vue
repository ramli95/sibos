<script setup>
// Rekonsiliasi → Dokumen: unggah & kelola berkas (rekening koran, BKU ARKAS/SIMAKDA, RKAS, rekap BMD, catatan manual).
import { ref } from 'vue'
import { useRekon } from '@/stores/rekon'
import { useRkas } from '@/stores/rkas'
import { useNotifikasi } from '@/stores/notifikasi'
import { JENIS_DOK, ringkasDok } from '@/utils/rekon/muat'
import { tglPendek } from '@/utils/rekon/cocok'
import { WARNA_DOK } from '@/utils/rekon/tampil'
import { rupiahRingkas } from '@/utils/format'
import { konfirmasi } from '@/utils/konfirmasi'
import Ikon from '@/components/Ikon.vue'

const r = useRekon()
const rkasStore = useRkas()
const notif = useNotifikasi()
const masukan = ref(null)
const jenis = ref(null)
function pilih(j = null) { jenis.value = j; masukan.value?.click() }
async function unggah(e) {
  const files = [...(e.target.files || [])]
  e.target.value = ''
  await r.unggah(files, jenis.value, (f, tebak) => konfirmasi(`${f.name} terlihat seperti ${JENIS_DOK[tebak].judul}, bukan ${JENIS_DOK[jenis.value].judul}. Tetap simpan sebagai ${JENIS_DOK[jenis.value].judul}?`, { judul: 'Jenis dokumen berbeda', ya: 'Tetap simpan', nada: 'peringatan' }))
}
async function hapus(b) {
  if (!(await konfirmasi(`Hapus hasil baca ${b.nama} dari rekonsiliasi?`, { judul: 'Hapus dokumen?', ya: 'Hapus', nada: 'bahaya' }))) return
  try { await r.hapus(b) } catch (e) { notif.kabari(e.message, 'galat') }
}
</script>

<template>
  <div class="space-y-4">
    <section class="kartu flex flex-wrap items-center gap-3 p-4">
      <span class="grid h-11 w-11 place-items-center rounded-2xl bg-gradient-to-br from-indigo-500 to-fuchsia-500 text-white"><Ikon nama="FileUp" :ukuran="21" /></span>
      <div class="min-w-0 flex-1">
        <p class="text-sm font-bold">Unggah dokumen rekonsiliasi</p>
        <p class="text-xs text-slate-500">PDF boleh sekaligus — jenisnya dikenali otomatis. Per bulan dipakai satu versi: BKU bulanan diutamakan, lalu yang paling baru diunggah. Setelah memperbaiki ARKAS/SIMAKDA, cukup unggah ulang BKU-nya.</p>
      </div>
      <button class="tombol-utama" :disabled="!!r.sibuk" @click="pilih(null)"><Ikon :nama="r.sibuk ? 'RefreshCw' : 'Upload'" :ukuran="17" :class="r.sibuk && 'animate-spin'" /> Unggah dokumen</button>
      <input ref="masukan" type="file" accept=".pdf,.xlsx,.xls,.csv" multiple class="hidden" @change="unggah" />
      <p v-if="r.kemajuan" class="flex w-full items-center gap-2 text-xs text-indigo-700 dark:text-indigo-300"><Ikon nama="RefreshCw" :ukuran="13" class="animate-spin" /> {{ r.kemajuan }}</p>
    </section>

    <section class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      <div v-for="(j, kunci) in JENIS_DOK" :key="kunci" class="kartu flex flex-col overflow-hidden">
        <div :class="['flex items-center gap-2.5 bg-gradient-to-r p-3 text-white', WARNA_DOK[j.warna]]">
          <span class="grid h-9 w-9 place-items-center rounded-xl bg-white/20"><Ikon :nama="j.ikon" :ukuran="18" /></span>
          <div class="min-w-0 flex-1"><p class="truncate text-sm font-bold">{{ j.judul }}</p><p class="truncate text-[11px] text-white/85">{{ j.ket }}</p></div>
          <span class="rounded-full bg-white/25 px-2 py-0.5 text-[11px] font-bold">{{ r.berkasJenis(kunci).length }}</span>
        </div>
        <div class="flex flex-1 flex-col gap-2 p-3 text-xs">
          <p v-if="r.memuat" class="text-slate-400">Memuat…</p>
          <template v-else>
            <div class="max-h-56 space-y-1.5 overflow-y-auto">
              <div v-for="b in r.berkasJenis(kunci)" :key="b.id" class="rounded-lg bg-slate-50 p-2 dark:bg-slate-800/60">
                <div class="flex items-start gap-1.5">
                  <Ikon nama="FileCheck2" :ukuran="14" class="mt-0.5 shrink-0 text-emerald-600" />
                  <p class="min-w-0 flex-1 break-words font-semibold leading-snug">{{ b.nama }}</p>
                  <button type="button" class="grid h-6 w-6 shrink-0 place-items-center rounded text-slate-400 hover:bg-rose-50 hover:text-rose-600" :aria-label="`Hapus ${b.nama}`" @click="hapus(b)"><Ikon nama="Trash2" :ukuran="13" /></button>
                </div>
                <template v-for="rg in [ringkasDok(kunci, b.hasil)]" :key="rg.baris">
                  <p class="mt-1 text-slate-500"><template v-if="rg.dari">{{ tglPendek(rg.dari) }} – {{ tglPendek(rg.sampai) }} · </template>{{ rg.baris }} baris · <b class="angka text-slate-700 dark:text-slate-200">{{ rupiahRingkas(rg.saldo) }}</b>
                    <span v-if="b.hasil.bulan_cetak" class="lencana ml-1 bg-indigo-50 text-indigo-700 dark:bg-indigo-950/40 dark:text-indigo-300">bulanan</span></p>
                  <p v-if="rg.draft" class="mt-0.5 font-semibold text-amber-700 dark:text-amber-300">Bertanda "Draft"</p>
                  <p v-if="r.peran[b.id] && !r.peran[b.id].dipakai.length" class="mt-0.5 flex items-center gap-1 font-semibold text-slate-500"><Ikon nama="Archive" :ukuran="12" /> Tidak dipakai — digantikan BKU bulanan/unggahan lebih baru</p>
                  <p v-else-if="r.peran[b.id]?.diganti.length" class="mt-0.5 text-slate-500">Dipakai {{ r.peran[b.id].dipakai.length }} bulan; {{ r.peran[b.id].diganti.length }} bulan digantikan versi lebih baru</p>
                  <p v-if="rg.peringatan" class="mt-0.5 text-amber-700 dark:text-amber-300">{{ rg.peringatan }} catatan pembacaan</p>
                </template>
              </div>
            </div>
            <template v-if="!r.berkasJenis(kunci).length">
              <label v-if="kunci === 'koran' && r.koranBukuKas" class="flex items-start gap-2 rounded-lg bg-sky-50 p-2 text-sky-900 dark:bg-sky-950/30 dark:text-sky-200"><input v-model="r.pakaiBukuKas" type="checkbox" class="mt-0.5 h-4 w-4 accent-sky-600" /><span>Pakai rekening koran di Buku Kas ({{ r.koranBukuKas.dari_buku_kas.length }} bulan, {{ r.koranBukuKas.mutasi.length }} mutasi)</span></label>
              <label v-else-if="kunci === 'rkas' && r.rkasSibos" class="flex items-start gap-2 rounded-lg bg-violet-50 p-2 text-violet-900 dark:bg-violet-950/30 dark:text-violet-200"><input v-model="r.pakaiRkasSibos" type="checkbox" class="mt-0.5 h-4 w-4 accent-violet-600" /><span>Pakai RKAS di SIBOS ({{ rkasStore.versiBerlaku?.nama || 'versi aktif' }}, {{ r.rkasSibos.uraian.length }} uraian)</span></label>
              <p v-else class="text-slate-400">Belum diunggah.</p>
            </template>
            <button type="button" class="tombol-garis mt-auto justify-center py-1.5 text-xs" :disabled="!!r.sibuk" @click="pilih(kunci)"><Ikon nama="FileUp" :ukuran="14" /> {{ r.berkasJenis(kunci).length ? 'Tambah berkas' : 'Unggah PDF' }}</button>
          </template>
        </div>
      </div>
    </section>
  </div>
</template>
