<script setup>
// Periksa & tutup buku satu bulan: daftar periksa → rekonsiliasi ARKAS–SIMAKDA–bank → tutup.
// Tanpa kunci periode: Bendahara tetap bisa membuka kembali; semuanya tercatat di Log Aktivitas.
import { ref, computed, watch } from 'vue'
import InputAngka from '@/components/InputAngka.vue'
import { useKas } from '@/stores/kas'
import { useAuth } from '@/stores/auth'
import { useNotifikasi } from '@/stores/notifikasi'
import { simpanTutupBuku } from '@/services/kas'
import { konfirmasi } from '@/utils/konfirmasi'
import { rupiah, tanggalPendek, tanggalPanjang, keIso } from '@/utils/format'
import { keCetak } from '@/config/pusatCetak'
import Ikon from '@/components/Ikon.vue'

const props = defineProps({ b: { type: Object, required: true } })
const kas = useKas()
const auth = useAuth()
const notif = useNotifikasi()
const tb = computed(() => props.b.tb)
const r = computed(() => props.b.r)
const luar = computed(() => props.b.luar)
const siap = computed(() => props.b.periksa.every((p) => p.ok))

// Saldo ARKAS & SIMAKDA: dari BKU yang diunggah di Rekonsiliasi; bulan tanpa dokumen diisi tangan
const isian = ref({ saldo_arkas: '', saldo_simakda: '', catatan: '' })
watch([() => kas.tutup, () => luar.value.arkas, () => luar.value.simakda], () => { isian.value = { saldo_arkas: luar.value.arkas ?? '', saldo_simakda: luar.value.simakda ?? '', catatan: tb.value.catatan || '' } }, { immediate: true })
const angka = (v) => (v === '' || v == null ? null : Number(v))
const selisih = (v) => (angka(v) == null ? null : angka(v) - r.value.saldo_akhir)
const SALDO = [{ kunci: 'arkas', nama: 'ARKAS' }, { kunci: 'simakda', nama: 'SIMAKDA' }]

const menyimpan = ref(false)
const dataIsian = () => ({ saldo_arkas: angka(isian.value.saldo_arkas), saldo_simakda: angka(isian.value.saldo_simakda), catatan: isian.value.catatan })
async function simpan(data, ket, pesan) {
  menyimpan.value = true
  try { await simpanTutupBuku(props.b.id, data, ket); await kas.segarkanTutup(); if (pesan) notif.kabari(pesan) } catch (e) { notif.kabari(e.message, 'galat') } finally { menyimpan.value = false }
}
const nama = computed(() => `${props.b.nama} ${kas.tahun}`)
const simpanIsian = () => simpan({ ...dataIsian(), status: tb.value.status || 'terbuka' }, `Memperbarui rekonsiliasi ${nama.value}`, 'Rekonsiliasi tersimpan.')
async function tutupBuku() {
  if (!siap.value && !(await konfirmasi('Masih ada daftar periksa yang belum beres. Tetap tutup buku bulan ini?', { judul: `Tutup buku ${nama.value}?`, ya: 'Tetap tutup', nada: 'peringatan' }))) return
  await simpan({ ...dataIsian(), status: 'ditutup', ringkasan: r.value, ditutup_pada: keIso(), peringatan: props.b.periksa.filter((p) => !p.ok).map((p) => `${p.judul}: ${p.ket}`) },
    `Menutup buku ${nama.value}: saldo bank ${rupiah(r.value.saldo_bank)}`, `Buku ${props.b.nama} ditutup. Laporannya siap dibundel.`)
}
async function bukaKembali() {
  const alasan = prompt('Alasan membuka kembali buku bulan ini (tercatat di log):')
  if (alasan != null) await simpan({ status: 'dibuka', alasan_buka: alasan }, `Membuka kembali buku ${nama.value}: ${alasan}`)
}
</script>

<template>
  <div class="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
    <section class="kartu min-w-0 space-y-4 p-4 sm:p-5">
      <div class="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <div v-for="[l, v] in [['Saldo awal', r.saldo_awal], ['Penerimaan', r.masuk], ['Pengeluaran', r.keluar], ['Saldo akhir', r.saldo_akhir]]" :key="l" class="rounded-xl bg-slate-50 p-2.5 dark:bg-slate-800/50"><p class="text-xs text-slate-500">{{ l }}</p><p class="angka text-sm font-bold">{{ rupiah(v) }}</p></div>
      </div>
      <div class="divide-y divide-slate-100 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-700">
        <component :is="p.ke ? 'RouterLink' : 'div'" v-for="p in b.periksa" :key="p.judul" :to="p.ke" :class="['flex items-center gap-3 p-3', p.ke && 'hover:bg-slate-50 dark:hover:bg-slate-800/40']">
          <span :class="['grid h-9 w-9 shrink-0 place-items-center rounded-lg', p.ok ? 'ikon-chip-sukses' : 'ikon-chip-peringatan']"><Ikon :nama="p.ok ? 'CircleCheck' : p.ikon" :ukuran="17" /></span>
          <div class="min-w-0 flex-1"><p class="text-sm font-semibold">{{ p.judul }}</p><p class="text-xs text-slate-500">{{ p.ket }}</p></div>
          <Ikon v-if="p.ke" nama="ChevronRight" :ukuran="16" class="text-slate-400" />
        </component>
      </div>
      <p v-if="tb.status === 'ditutup'" class="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
        Ditutup {{ tanggalPanjang(tb.ditutup_pada) }} dengan saldo bank {{ rupiah(tb.ringkasan?.saldo_bank) }}.
        <template v-if="tb.ringkasan && tb.ringkasan.saldo_bank !== r.saldo_bank"><b>Perhatian:</b> saldo sekarang {{ rupiah(r.saldo_bank) }}, ada perubahan setelah ditutup.</template>
      </p>
      <p v-if="tb.alasan_buka && tb.status === 'dibuka'" class="rounded-xl bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-950/40 dark:text-amber-300">Dibuka kembali: {{ tb.alasan_buka }}</p>
    </section>

    <section class="sorot nada-tosca space-y-4 p-4 sm:p-5">
      <h3 class="judul-bagian"><span class="grid h-8 w-8 place-items-center rounded-lg sorot-chip"><Ikon nama="Scale" :ukuran="17" /></span> Rekonsiliasi akhir bulan</h3>
      <div v-for="s in SALDO" :key="s.kunci">
        <label class="label" :for="`tb-${s.kunci}`">Saldo {{ s.nama }} per {{ tanggalPendek(b.akhir) }}</label><InputAngka :id="`tb-${s.kunci}`" v-model="isian[`saldo_${s.kunci}`]" class="masukan angka" :disabled="!auth.isAdmin || luar.dariDokumen[s.kunci]" />
        <p v-if="luar.dariDokumen[s.kunci]" class="mt-1 flex items-center gap-1 text-xs text-slate-500"><Ikon nama="FileCheck" :ukuran="13" class="text-emerald-600" /> Dari BKU {{ s.nama }} yang diunggah</p>
        <p v-if="selisih(isian[`saldo_${s.kunci}`]) != null" :class="['mt-1 text-xs font-semibold', selisih(isian[`saldo_${s.kunci}`]) ? 'text-rose-600' : 'text-emerald-600']">{{ selisih(isian[`saldo_${s.kunci}`]) ? `Selisih ${rupiah(selisih(isian[`saldo_${s.kunci}`]))}` : 'Sama dengan SIBOS' }}</p>
      </div>
      <div class="rounded-xl bg-white/70 p-3 text-sm dark:bg-slate-800/50">
        <p class="flex justify-between"><span class="text-slate-500">Saldo bank SIBOS</span><b class="angka">{{ rupiah(r.saldo_bank) }}</b></p>
        <p class="flex justify-between"><span class="text-slate-500">Kas tunai SIBOS</span><b class="angka">{{ rupiah(r.saldo_tunai) }}</b></p>
        <p class="flex justify-between"><span class="text-slate-500">Saldo rekening koran</span><b class="angka">{{ b.koran ? rupiah(b.koran.saldo_akhir) : b.koranLuar != null ? rupiah(b.koranLuar) : '—' }}</b></p>
      </div>
      <div><label class="label" for="tb-cat">Catatan</label><textarea id="tb-cat" v-model="isian.catatan" rows="2" class="masukan" :disabled="!auth.isAdmin" /></div>
      <div class="flex flex-wrap gap-2">
        <template v-if="auth.isAdmin">
          <button v-if="tb.status !== 'ditutup'" type="button" class="tombol-utama" :disabled="menyimpan || b.status === 'nanti'" @click="tutupBuku"><Ikon nama="Lock" :ukuran="17" /> Tutup buku</button>
          <button v-else type="button" class="tombol-garis" :disabled="menyimpan" @click="bukaKembali"><Ikon nama="LockOpen" :ukuran="16" class="text-amber-600" /> Buka kembali</button>
          <button type="button" class="tombol-garis" :disabled="menyimpan" @click="simpanIsian"><Ikon nama="Save" :ukuran="16" class="text-biru" /> Simpan</button>
        </template>
        <RouterLink class="tombol-garis" :to="keCetak('sekolah', 'penutupan', b.m)"><Ikon nama="Printer" :ukuran="16" class="text-biru" /> Penutupan Kas</RouterLink>
      </div>
    </section>
  </div>
</template>
