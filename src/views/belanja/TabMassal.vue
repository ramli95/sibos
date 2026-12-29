<script setup>
// Cetak Massal Paket SPJ (Fase 7): pilih beberapa transaksi atau satu bulan, lalu gabungkan semua dokumennya
// menjadi satu berkas cetak / satu PDF F4 (urut tanggal lunas, lalu BNU).
import { ref, computed } from 'vue'
import { useBelanja } from '@/stores/belanja'
import { useRkas } from '@/stores/rkas'
import { useNotifikasi } from '@/stores/notifikasi'
import { muatBahan } from '@/services/bahanBelanja'
import { muatFoto } from '@/services/belanja'
import { NAMA_REKENING } from '@/services/rkas'
import { tanggalRealisasi, jumlahKeluar, bnuTransaksi, urutTglBnu, JENIS_PILIHAN, jenisTransaksi } from '@/utils/belanja'
import { rupiah, tanggalPendek, NAMA_BULAN } from '@/utils/format'
import Ikon from '@/components/Ikon.vue'
import { useBertahap } from '@/composables/bertahap'
import PemuatBertahap from '@/components/PemuatBertahap.vue'
import PaketSpj from '@/components/spj/PaketSpj.vue'

const belanja = useBelanja()
const rkas = useRkas()
const notif = useNotifikasi()
rkas.muat().catch(() => {})

const bulan = ref(new Date().getMonth())
const jenis = ref('')
const cara = ref('semua')
const hanyaLunas = ref(true)
const pilih = ref(new Set())
const bulanDari = (b) => { const t = tanggalRealisasi(b); return t ? Number(t.slice(5, 7)) - 1 : null }

const daftar = computed(() => belanja.daftar
  .filter((b) => (bulan.value === -1 || bulanDari(b) === bulan.value) && (!hanyaLunas.value || b.status === 'lunas'))
  .filter((b) => !jenis.value || jenisTransaksi(b) === jenis.value)
  .filter((b) => cara.value === 'semua' || (cara.value === 'siplah' ? b.cara === 'siplah' && b.jenis !== 'honor' : cara.value === 'honor' ? b.jenis === 'honor' : b.jenis !== 'honor' && b.cara !== 'siplah'))
  .sort(urutTglBnu))
const { tampil, sisa, lagi } = useBertahap(daftar, () => [bulan.value, jenis.value, cara.value, hanyaLunas.value])
const terpilih = computed(() => daftar.value.filter((b) => pilih.value.has(b.id)))
const total = computed(() => terpilih.value.reduce((s, b) => s + jumlahKeluar(b), 0))
const semuaTerpilih = computed(() => daftar.value.length > 0 && daftar.value.every((b) => pilih.value.has(b.id)))
function alih(id) { const s = new Set(pilih.value); s.has(id) ? s.delete(id) : s.add(id); pilih.value = s }
function alihSemua() { pilih.value = semuaTerpilih.value ? new Set() : new Set(daftar.value.map((b) => b.id)) }

const paket = ref(null)
const bahan = ref(null)
const memuat = ref(false)
const semuaDicetak = ref(false)
// Paket dibuka per bagian: ratusan lembar sekaligus membuat HP kehabisan memori dan halaman ditutup paksa oleh peramban
const PER_BAGIAN = matchMedia('(min-width: 1024px)').matches ? 60 : 15
const bagian = ref(0)
const jumlahBagian = computed(() => Math.max(1, Math.ceil(terpilih.value.length / PER_BAGIAN)))
async function muatBagian(n) {
  const isi = terpilih.value.slice(n * PER_BAGIAN, (n + 1) * PER_BAGIAN), foto = isi.map(() => []), antre = isi.map((_, i) => i).filter((i) => isi[i].jumlah_foto)
  // Foto diambil lima transaksi sekali jalan, dan hanya yang berfoto
  await Promise.all(Array.from({ length: 5 }, async () => { while (antre.length) { const i = antre.shift(); foto[i] = await muatFoto(isi[i].id).catch(() => []) } }))
  bagian.value = n
  paket.value = isi.map((b, i) => ({ b, foto: foto[i] }))
}
async function buka(semua = false) {
  if (!terpilih.value.length) return
  semuaDicetak.value = semua
  memuat.value = true
  try {
    bahan.value = await muatBahan()
    await muatBagian(0)
  } catch (e) { notif.kabari(e.message, 'galat') } finally { memuat.value = false }
}
async function pindahBagian(n) { try { await muatBagian(n) } catch (e) { notif.kabari(e.message, 'galat') } }
const namaRek = (k) => rkas.nama.rekening(k) || NAMA_REKENING[k] || ''
const namaKeg = (k) => rkas.nama.kegiatan(k)
const judulBerkas = computed(() => `${bulan.value === -1 ? `TA ${belanja.tahun}` : `${NAMA_BULAN[bulan.value]} ${belanja.tahun}`} (${terpilih.value.length} transaksi)${jumlahBagian.value > 1 ? ` - bagian ${bagian.value + 1} dari ${jumlahBagian.value}` : ''}`)
const STATUS = { lunas: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300', diterima: 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300', dipesan: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300', draf: 'bg-slate-100 text-slate-600 dark:bg-slate-800' }
</script>

<template>
  <div class="flex min-h-[calc(100dvh-11rem)] flex-col gap-4">
    <div class="kartu flex flex-wrap items-center gap-2 p-3" data-tur="massal-saring">
      <span class="grid h-10 w-10 place-items-center rounded-xl ikon-chip"><Ikon nama="Files" :ukuran="19" /></span>
      <select v-model.number="bulan" class="masukan w-auto py-2" aria-label="Bulan"><option :value="-1">Setahun</option><option v-for="(n, i) in NAMA_BULAN" :key="n" :value="i">{{ n }}</option></select>
      <select v-model="jenis" class="masukan w-auto py-2" aria-label="Jenis transaksi"><option value="">Semua jenis</option><option v-for="j in JENIS_PILIHAN" :key="j">{{ j }}</option></select>
      <select v-model="cara" class="masukan w-auto py-2" aria-label="Kelompok transaksi">
        <option value="semua">Semua kelompok</option><option value="nonsiplah">Belanja Non-SIPLah</option><option value="siplah">Belanja SIPLah</option><option value="honor">Honor & transpor</option>
      </select>
      <label class="flex items-center gap-2 px-1 text-sm"><input v-model="hanyaLunas" type="checkbox" class="h-4 w-4 accent-[#22A08D]" /> Hanya lunas</label>
      <button class="tombol-garis ml-auto px-3 py-2 text-sm" :disabled="!daftar.length" @click="alihSemua"><Ikon :nama="semuaTerpilih ? 'Square' : 'SquareCheck'" :ukuran="16" class="text-biru" /> {{ semuaTerpilih ? 'Batalkan semua' : 'Pilih semua' }}</button>
    </div>

    <section class="kartu overflow-hidden">
      <p v-if="!daftar.length" class="p-8 text-center text-sm text-slate-500"><Ikon nama="SearchX" class="mx-auto mb-2 text-slate-400" />Tidak ada transaksi pada pilihan ini.</p>
      <ul class="divide-y divide-slate-100 dark:divide-slate-800">
        <li v-for="b in tampil" :key="b.id">
          <label class="flex cursor-pointer items-center gap-3 px-4 py-3 hover:bg-slate-50 dark:hover:bg-slate-800/50">
            <input type="checkbox" :checked="pilih.has(b.id)" class="h-4 w-4 accent-[#1A62E8]" @change="alih(b.id)" />
            <Ikon :nama="b.jenis === 'honor' ? 'HandCoins' : b.cara === 'siplah' ? 'ShoppingBag' : 'ShoppingCart'" :ukuran="17" :class="b.jenis === 'honor' ? 'text-rose-500' : b.cara === 'siplah' ? 'text-[#22A08D]' : 'text-biru'" />
            <div class="min-w-0 flex-1">
              <p class="truncate text-sm font-semibold">{{ b.nama_pekerjaan }}</p>
              <p class="truncate text-xs text-slate-500">{{ tanggalPendek(tanggalRealisasi(b)) }} · {{ bnuTransaksi(b) || 'BNU belum diisi' }}</p>
            </div>
            <span :class="['lencana hidden sm:inline-flex', STATUS[b.status] || STATUS.draf]">{{ b.status }}</span>
            <span class="angka text-sm font-bold">{{ rupiah(jumlahKeluar(b)) }}</span>
          </label>
        </li>
      </ul>
      <PemuatBertahap :sisa="sisa" @lagi="lagi" />
    </section>

    <!-- Bilah aksi -->
    <div class="bilah-melayang nada-hijau sticky bottom-20 z-10 mt-auto flex flex-wrap items-center gap-3 p-3 lg:bottom-4">
      <div class="min-w-0 flex-1 text-sm"><b>{{ terpilih.length }}</b> transaksi · <span class="angka font-bold">{{ rupiah(total) }}</span>
        <span class="block text-xs text-slate-500">Satu berkas F4: sampul, kwitansi, dokumen pengadaan, BAST, foto, daftar penerimaan.<template v-if="jumlahBagian > 1"> Dibagi {{ jumlahBagian }} berkas agar tidak berat.</template></span></div>
      <button class="tombol-utama" :disabled="!terpilih.length || memuat" @click="buka(false)"><Ikon :nama="memuat && !semuaDicetak ? 'RefreshCw' : 'Printer'" :ukuran="17" :class="memuat && !semuaDicetak && 'animate-spin'" /> Gabungkan & cetak</button>
      <button class="tombol bg-emerald-600 text-white hover:bg-emerald-700" :disabled="!terpilih.length || memuat" title="Dokumen SIBOS + PDF SIPLah + arsip Drive tiap transaksi, dicetak sekaligus" @click="buka(true)"><Ikon :nama="memuat && semuaDicetak ? 'RefreshCw' : 'PrinterCheck'" :ukuran="17" :class="memuat && semuaDicetak && 'animate-spin'" /> Cetak Semua</button>
    </div>

    <PaketSpj v-if="paket && bahan" :massal="paket" :judul-massal="judulBerkas" :bagian="{ ke: bagian + 1, dari: jumlahBagian }" @bagian="pindahBagian($event - 1)" :bahan="bahan" :semua="belanja.daftar" :nama-keg="namaKeg" :nama-rek="namaRek" :cetak-semua-otomatis="semuaDicetak" @tutup="paket = null" />
  </div>
</template>
