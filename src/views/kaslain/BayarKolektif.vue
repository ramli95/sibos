<script setup>
// Bayar sekaligus: satu orang membayar beberapa tagihan (beda pos & bulan) dalam satu kali bayar → SATU kwitansi.
// Nilai yang dibayar dibagi otomatis ke tagihan paling lama lebih dulu (boleh diubah per baris); bisa dicicil.
// Tempat dana dicatat (kas tunai / rekening siapa) agar jelas di mana uangnya berada.
import InputAngka from '@/components/InputAngka.vue'
import { ref, computed, watch } from 'vue'
import { pakaiKasLain } from './pakaiKasLain'
import { useNotifikasi } from '@/stores/notifikasi'
import { CARA_BAYAR, labelPeriode, labelDompet, jumlah } from '@/utils/kasLain'
import { rupiah, tanggalPendek } from '@/utils/format'
import Ikon from '@/components/Ikon.vue'
import Lembar from './Lembar.vue'

const props = defineProps({ orangAwal: { type: Object, default: null }, tagihanAwal: { type: String, default: '' } })
const emit = defineEmits(['tutup', 'selesai'])
const notif = useNotifikasi()
const kl = pakaiKasLain()
const { tagihan, orang, namaPos, dompetAktif, dompetBawaan, hariIni } = kl

const kunciOrang = (t) => t.orang?.id || `nama:${t.orang?.nama}`
const penunggak = computed(() => {
  const m = new Map()
  tagihan.value.filter((t) => t.status !== 'lunas').forEach((t) => { const k = kunciOrang(t); if (!m.has(k)) m.set(k, { kunci: k, nama: t.orang?.nama, sisa: 0 }); m.get(k).sisa += t.sisa })
  return [...m.values()].sort((a, b) => a.nama.localeCompare(b.nama))
})
const pilihOrang = ref(props.orangAwal ? (props.orangAwal.id || `nama:${props.orangAwal.nama}`) : '')
const butir = ref([]) // [{ t, pilih, nilai }]
const bayar = ref(0)
watch(pilihOrang, (k) => {
  butir.value = tagihan.value.filter((t) => t.status !== 'lunas' && kunciOrang(t) === k)
    .sort((a, b) => String(a.periode).localeCompare(String(b.periode)) || namaPos(a.pos_id).localeCompare(namaPos(b.pos_id)))
    .map((t) => ({ t, pilih: !props.tagihanAwal || t.id === props.tagihanAwal || true, nilai: t.sisa }))
  bayar.value = jumlah(butir.value.filter((b) => b.pilih).map((b) => ({ nilai: b.t.sisa })))
}, { immediate: true })

const tanggal = ref(hariIni())
const cara = ref('tunai')
const dompetId = ref(dompetBawaan('tunai'))
watch(cara, (c) => { dompetId.value = dompetBawaan(c) })
const ket = ref('')
// Bagi otomatis: tagihan terlama dulu
function bagi() {
  let sisa = Number(bayar.value) || 0
  butir.value.forEach((b) => { if (!b.pilih) { b.nilai = 0; return } const n = Math.min(sisa, b.t.sisa); b.nilai = n; sisa -= n })
}
watch([bayar, () => butir.value.map((b) => b.pilih).join()], bagi)
const total = computed(() => jumlah(butir.value.map((b) => ({ nilai: b.pilih ? b.nilai : 0 }))))
const totalSisa = computed(() => jumlah(butir.value.filter((b) => b.pilih).map((b) => ({ nilai: b.t.sisa }))))

const menyimpan = ref(false)
async function simpan() {
  const isi = butir.value.filter((b) => b.pilih && Number(b.nilai) > 0)
  if (!isi.length) return notif.kabari('Isi nilai pembayaran.', 'galat')
  if (dompetAktif.value.length && !dompetId.value) return notif.kabari('Pilih tempat dana (kas tunai / rekening).', 'galat')
  menyimpan.value = true
  try {
    const h = await kl.bayarKolektif(isi.map((b) => ({ t: b.t, nilai: b.nilai })), { tanggal: tanggal.value, cara: cara.value, ket: ket.value, dompet_id: dompetId.value })
    notif.kabari(`Pembayaran ${h.no_kwitansi} tercatat (${isi.length} tagihan).`)
    emit('selesai', h)
  } catch (e) { notif.kabari(e.message, 'galat') } finally { menyimpan.value = false }
}
</script>

<template>
  <Lembar judul="Bayar sekaligus" sub="Beberapa tagihan · satu kwitansi" ikon="Layers" chip="ikon-chip-tosca" lebar="max-w-2xl" @tutup="emit('tutup')">
    <div><label class="label" for="bk-orang">Penyetor</label>
      <select id="bk-orang" v-model="pilihOrang" class="masukan"><option value="">Pilih orang…</option><option v-for="o in penunggak" :key="o.kunci" :value="o.kunci">{{ o.nama }} — sisa {{ rupiah(o.sisa) }}</option></select></div>

    <template v-if="pilihOrang">
      <div class="rounded-2xl border border-slate-200 dark:border-slate-700">
        <p class="flex items-center justify-between border-b border-slate-100 px-3 py-2 text-xs font-semibold text-slate-500 dark:border-slate-800"><span>Tagihan belum lunas (terlama di atas)</span><span>sisa {{ rupiah(totalSisa) }}</span></p>
        <ul class="max-h-64 divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800">
          <li v-for="b in butir" :key="b.t.id" class="flex items-center gap-2 px-3 py-2 text-sm">
            <input v-model="b.pilih" type="checkbox" class="h-4 w-4 shrink-0 accent-[#1A62E8]" :aria-label="`Pilih ${namaPos(b.t.pos_id)} ${labelPeriode(b.t.periode)}`" />
            <span class="min-w-0 flex-1"><b class="block truncate">{{ namaPos(b.t.pos_id) }}</b><span class="text-xs text-slate-500">{{ labelPeriode(b.t.periode) }} · sisa {{ rupiah(b.t.sisa) }}</span></span>
            <InputAngka v-model="b.nilai" :desimal="0" :disabled="!b.pilih" class="masukan w-32 shrink-0 py-1 text-right text-sm" :aria-label="`Nilai ${namaPos(b.t.pos_id)}`" />
          </li>
          <li v-if="!butir.length" class="p-4 text-center text-sm text-slate-500">Tidak ada tagihan belum lunas.</li>
        </ul>
      </div>
      <div class="grid gap-3 sm:grid-cols-2">
        <div><label class="label" for="bk-nilai">Jumlah dibayar (dibagi otomatis)</label><InputAngka id="bk-nilai" v-model="bayar" class="masukan" :desimal="0" /></div>
        <div><label class="label" for="bk-tgl">Tanggal</label><input id="bk-tgl" v-model="tanggal" type="date" class="masukan" /></div>
      </div>
      <div class="flex flex-wrap gap-2">
        <button v-for="(l, k) in CARA_BAYAR" :key="k" type="button" :class="['rounded-xl border px-3 py-1.5 text-xs font-semibold', cara === k ? 'border-biru bg-biru/10 text-biru dark:text-blue-300' : 'border-slate-200 dark:border-slate-700']" @click="cara = k">{{ l }}</button>
      </div>
      <div><label class="label" for="bk-dompet">Uang diterima di</label>
        <select id="bk-dompet" v-model="dompetId" class="masukan"><option value="">— belum ditentukan —</option><option v-for="d in dompetAktif" :key="d.id" :value="d.id">{{ d.nama }} · {{ labelDompet(d) }}</option></select>
        <p v-if="!dompetAktif.length" class="mt-1 text-xs text-amber-600">Belum ada tempat dana. Tambahkan di tab Tempat Dana (kas tunai, rekening pribadi penanggung jawab, dsb.).</p></div>
      <input v-model="ket" class="masukan" placeholder="Catatan (opsional), mis. dibayar untuk 3 bulan" aria-label="Catatan" />
      <p class="text-xs text-slate-500">Total dicatat <b class="angka">{{ rupiah(total) }}</b><template v-if="total < totalSisa"> · masih tersisa {{ rupiah(totalSisa - total) }} (boleh dicicil)</template> · {{ tanggalPendek(tanggal) }}</p>
    </template>
    <template #kaki>
      <button class="tombol-garis" @click="emit('tutup')">Batal</button>
      <button class="tombol-utama" :disabled="menyimpan || !total" @click="simpan"><Ikon :nama="menyimpan ? 'RefreshCw' : 'Save'" :ukuran="17" :class="menyimpan && 'animate-spin'" /> Simpan & buat kwitansi</button>
    </template>
  </Lembar>
</template>
