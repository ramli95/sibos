<script setup>
// Mengubah usulan tautan RKAS satu transaksi: pilih uraian lain, bagi ke beberapa uraian, atau pisahkan biaya admin.
import { ref, computed } from 'vue'
import { rupiah, tanggalPendek, NAMA_BULAN } from '@/utils/format'
import { tanggalRealisasi } from '@/utils/belanja'
import { barisUsulan } from '@/utils/tautRkas'
import Laci from '@/components/Laci.vue'
import Ikon from '@/components/Ikon.vue'
import InputAngka from '@/components/InputAngka.vue'

const props = defineProps({ usul: { type: Object, required: true }, uraian: { type: Array, default: () => [] }, sisa: { type: Array, default: () => [] }, namaKegiatan: { type: Function, required: true } })
const emit = defineEmits(['tutup', 'simpan'])

const b = props.usul.b
const namaItem = (id) => (b.item || []).find((i) => i.id === id)?.nama || ''
const adminTetap = b.biaya_admin?.ada && !props.usul.admin?.pisah // sudah dipisahkan pengguna di formulir
const pilihanAdmin = props.uraian.filter((u) => /admin.*(transfer|bank)/i.test(u.uraian) && u.harga < 10000)
const admin = ref(props.usul.admin?.pisah ? pilihanAdmin.findIndex((u) => u.uraian === props.usul.admin.u.uraian && u.harga === props.usul.admin.nilai) : -1)
const nilaiAdmin = computed(() => (admin.value >= 0 ? pilihanAdmin[admin.value].harga : 0))
const adminAwal = props.usul.admin?.pisah ? props.usul.admin.nilai : 0

const bagian = ref([
  ...props.usul.bagian.map((g) => ({ item: g.item, total: g.nilai, saran: g.lain || [], baris: g.baris.map((r) => ({ ...r })) })),
  ...(props.usul.belum || []).map((g) => ({ item: g.item, total: g.nilai, saran: g.saran || [], baris: [] })),
])
if (bagian.value[0]) bagian.value[0].total += adminAwal // nilai asli sebelum admin dipisahkan
const target = (g, i) => g.total - (i === 0 ? nilaiAdmin.value : 0)
const jumlah = (g) => g.baris.reduce((s, r) => s + (Number(r.jumlah) || 0), 0)
const selisih = (g, i) => target(g, i) - jumlah(g)

/* ---------- Mencari uraian ---------- */
const cari = ref({}) // indeks bagian → teks
const bulan = props.usul.bulan
const sisaDari = new Map(props.sisa.map((x) => [x.u, x]))
const kunci = (u) => `${u.kode_kegiatan}|${u.kode_rekening}|${u.uraian}|${u.harga}`
const sisaKunci = new Map([...sisaDari.values()].map((x) => [kunci(x.u), x]))
const daftar = (i) => {
  const kata = String(cari.value[i] || '').toLowerCase().split(/\s+/).filter(Boolean)
  const g = bagian.value[i]
  const semua = kata.length
    ? props.uraian.filter((u) => { const t = `${u.kode_kegiatan} ${props.namaKegiatan(u.kode_kegiatan)} ${u.kode_rekening} ${u.uraian}`.toLowerCase(); return kata.every((k) => t.includes(k)) })
    : g.saran
  const s = (u) => sisaKunci.get(kunci(u))?.bulan?.[bulan] || 0
  return [...semua].sort((x, y) => (s(y) > 0) - (s(x) > 0)).slice(0, 25).map((u) => ({ u, sisa: s(u) }))
}
function tambah(i, u) {
  const g = bagian.value[i], n = Math.max(0, selisih(g, i))
  const s = sisaKunci.get(kunci(u))?.bulan?.[bulan] || 0
  g.baris.push(barisUsulan(u, n && s ? Math.min(n, s) : n))
  cari.value[i] = ''
}
function ganti(g, k, n) { const r = g.baris[k]; g.baris[k] = barisUsulan({ ...r.u }, Number(n) || 0) }

const siap = computed(() => bagian.value.length && bagian.value.every((g, i) => g.baris.length && selisih(g, i) === 0))
function simpan() {
  emit('simpan', {
    ...props.usul, belum: [], yakin: 'tinggi', diubah: true, catatan: [],
    bagian: bagian.value.map((g, i) => ({ item: g.item, nilai: target(g, i), baris: g.baris.filter((r) => r.jumlah > 0), lain: g.saran, yakin: 'tinggi' })),
    admin: adminTetap ? props.usul.admin : admin.value >= 0 ? { u: pilihanAdmin[admin.value], nilai: nilaiAdmin.value, pisah: true } : null,
  })
}
</script>

<template>
  <Laci judul="Pilih uraian RKAS" :subjudul="b.nama_pekerjaan" ikon="Link2" lebar="max-w-2xl" @tutup="emit('tutup')">
    <div class="space-y-4 p-4 sm:p-5">
      <div class="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-xl bg-slate-50 p-3 text-sm dark:bg-slate-800/50">
        <span class="flex items-center gap-1.5"><Ikon nama="CalendarDays" :ukuran="15" class="text-sky-600" /> {{ tanggalPendek(tanggalRealisasi(b)) || NAMA_BULAN[bulan] }}</span>
        <span class="flex items-center gap-1.5"><Ikon nama="Banknote" :ukuran="15" class="text-emerald-600" /> <b class="angka">{{ rupiah(usul.nilai) }}</b></span>
        <label v-if="!adminTetap && usul.sebab === 'kosong'" class="ml-auto flex items-center gap-2 text-xs font-semibold">Biaya admin
          <select v-model.number="admin" class="masukan w-auto py-1.5 text-xs"><option :value="-1">Tidak ada</option><option v-for="(u, k) in pilihanAdmin" :key="k" :value="k">{{ rupiah(u.harga) }}</option></select>
        </label>
      </div>

      <section v-for="(g, i) in bagian" :key="i" class="space-y-2.5 rounded-2xl border border-slate-200 p-3.5 dark:border-slate-700">
        <p class="flex items-start justify-between gap-3 text-sm"><span class="min-w-0 font-semibold">{{ g.item.length === 1 ? namaItem(g.item[0]) : `${g.item.length} barang di nota ini` }}</span><b class="angka shrink-0">{{ rupiah(target(g, i)) }}</b></p>
        <div v-for="(r, k) in g.baris" :key="k" class="rounded-xl bg-slate-50 p-2.5 dark:bg-slate-800/50">
          <div class="flex items-start gap-2">
            <div class="min-w-0 flex-1"><p class="text-sm font-semibold">{{ r.u.uraian }}</p><p class="text-[11px] text-slate-500"><span class="kode">{{ r.u.kode_kegiatan }}</span> {{ namaKegiatan(r.u.kode_kegiatan) }}</p><p class="kode text-[11px] text-slate-500">{{ r.u.kode_rekening }}</p></div>
            <button type="button" class="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40" :aria-label="`Buang ${r.u.uraian}`" @click="g.baris.splice(k, 1)"><Ikon nama="Trash2" :ukuran="16" /></button>
          </div>
          <div class="mt-1.5 flex items-center gap-2"><InputAngka :model-value="r.jumlah" class="masukan angka w-40 py-1.5" :aria-label="`Jumlah ${r.u.uraian}`" @update:model-value="(n) => ganti(g, k, n)" /><span v-if="r.volume > 1" class="angka text-xs text-slate-500">{{ r.volume.toLocaleString('id-ID') }} {{ r.u.satuan }} × {{ rupiah(r.u.harga) }}</span></div>
        </div>
        <p v-if="selisih(g, i)" class="flex items-center gap-1.5 text-xs font-semibold text-amber-700 dark:text-amber-300"><Ikon nama="Scale" :ukuran="14" /> {{ selisih(g, i) > 0 ? 'Kurang' : 'Lebih' }} {{ rupiah(Math.abs(selisih(g, i))) }}</p>
        <p v-else class="flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300"><Ikon nama="CircleCheck" :ukuran="14" /> Jumlahnya pas</p>

        <div class="relative">
          <Ikon nama="Search" :ukuran="16" class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input v-model="cari[i]" type="search" class="masukan py-2 pl-9 text-sm" placeholder="Cari uraian, kegiatan, atau kode…" :aria-label="`Cari uraian RKAS bagian ${i + 1}`" />
        </div>
        <ul v-if="daftar(i).length" class="max-h-64 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-700">
          <li v-for="{ u, sisa: s } in daftar(i)" :key="kunci(u)">
            <button type="button" class="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-emerald-50 dark:hover:bg-emerald-950/30" @click="tambah(i, u)">
              <Ikon nama="Plus" :ukuran="15" class="shrink-0 text-emerald-600" />
              <span class="min-w-0 flex-1"><span class="block truncate font-medium">{{ u.uraian }}</span><span class="block truncate text-[11px] text-slate-500"><span class="kode">{{ u.kode_kegiatan }}</span> {{ namaKegiatan(u.kode_kegiatan) }}</span></span>
              <span v-if="s > 0" class="lencana shrink-0 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">Sisa {{ rupiah(s) }}</span>
            </button>
          </li>
        </ul>
        <p v-else-if="cari[i]" class="text-xs text-slate-500">Uraian tidak ditemukan di RKAS berlaku.</p>
      </section>
    </div>
    <template #kaki>
      <button class="tombol-utama" :disabled="!siap" @click="simpan"><Ikon nama="Check" :ukuran="17" /> Pakai uraian ini</button>
      <button class="tombol-garis" @click="emit('tutup')">Batal</button>
    </template>
  </Laci>
</template>
