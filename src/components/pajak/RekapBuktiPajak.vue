<script setup>
// Rekap bukti setor pajak: semua berkas yang sudah diunggah (Bukti Bayar/NTPN, E-Billing, Bukti Potong, Faktur) — di menu Pajak
// maupun di Arsip ke Drive — disusun menurut tanggal setor, diambil dari Drive, lalu digabung menjadi SATU PDF F4 siap cetak,
// diawali halaman daftar. Pajak yang dipotong SIPLah memakai invoice sebagai bukti bayar, tanpa perlu diunggah lagi.
import { ref, computed, onBeforeUnmount } from 'vue'
import { useNotifikasi } from '@/stores/notifikasi'
import { ambilBerkas } from '@/services/penghubung'
import { modePratinjau } from '@/services/supabase'
import { useKas } from '@/stores/kas'
import { useBelanja } from '@/stores/belanja'
import { DOKUMEN_SETORAN } from '@/config/setoranPajak'
import { riwayatSetoran, idBerkas } from '@/utils/dokPajak'
import { gabungKePdf } from '@/utils/gabungBerkas'
import { rupiah, tanggalPendek, NAMA_BULAN } from '@/utils/format'
import Ikon from '@/components/Ikon.vue'
import Laci from '@/components/Laci.vue'

const props = defineProps({ tahun: { type: Number, required: true } })
const emit = defineEmits(['tutup'])
const notif = useNotifikasi()
const kas = useKas()
const belanja = useBelanja()

const dari = ref(0)
const sampai = ref(11)
const jenisDok = ref(['bukti_bayar'])
const jenisPajak = ref('semua')
const pengantar = ref(true)

const siplah = ref(true)
const riwayat = computed(() => riwayatSetoran(kas.setoran, kas.kewajiban, belanja.daftar))
const adaSiplah = computed(() => riwayat.value.some((r) => r.kelompok === 'siplah'))
const semuaJenis = computed(() => [...new Set(riwayat.value.flatMap((r) => r.jenis))].sort())
const idDrive = (x) => { const id = idBerkas(x); return id.startsWith('contoh') ? '' : id }
const terpilih = computed(() => riwayat.value
  .filter((r) => { const m = Number(r.tanggal.slice(5, 7)) - 1; return r.tanggal.startsWith(String(props.tahun)) && m >= dari.value && m <= sampai.value })
  .filter((r) => (siplah.value || r.kelompok !== 'siplah') && (jenisPajak.value === 'semua' || r.jenis.includes(jenisPajak.value)))
  .sort((a, b) => a.tanggal.localeCompare(b.tanggal) || a.ntpn.localeCompare(b.ntpn))
  .map((r) => {
    const mitra = r.kelompok === 'siplah'
    // SIPLah: bukti bayarnya invoice; e-billing & bukti potong memang tidak ada. Faktur hanya untuk PPN, bukti potong hanya untuk PPh.
    const perlu = (k) => (mitra ? k === 'bukti_bayar' : k === 'faktur' ? r.jenis.includes('PPN') : k === 'bupot' ? r.jenis.some((j) => !['PPN', 'PPh 22'].includes(j)) : true)
    const berkas = DOKUMEN_SETORAN.filter((x) => jenisDok.value.includes(x.kunci) && (perlu(x.kunci) || r.dokumen[x.kunci])).map((x) => ({ ...x, label: mitra && x.kunci === 'bukti_bayar' ? 'Invoice SIPLah' : x.label, f: r.dokumen[x.kunci], perlu: perlu(x.kunci) }))
    return { r, berkas, nama: r.transaksi.map((x) => x.nama).join('; ') || 'Transaksi sudah dihapus', jenis: r.jenis.join(', '), bukti: mitra ? `Invoice SIPLah ${r.nomor}`.trim() : r.ntpn || '-' }
  }))
const adaBerkas = computed(() => terpilih.value.flatMap((r) => r.berkas.filter((b) => idDrive(b.f)).map((b) => ({ r, b }))))
const kurang = computed(() => terpilih.value.filter((r) => r.berkas.some((b) => b.perlu && !idDrive(b.f))))
const total = computed(() => terpilih.value.reduce((t, x) => t + x.r.total, 0))

const proses = ref(null) // { i, n }
const hasil = ref(null) // { url, nama }
onBeforeUnmount(() => { if (hasil.value) URL.revokeObjectURL(hasil.value.url) })
const periode = computed(() => (dari.value === 0 && sampai.value === 11 ? `Tahun ${props.tahun}` : `${NAMA_BULAN[dari.value]}${dari.value !== sampai.value ? ` – ${NAMA_BULAN[sampai.value]}` : ''} ${props.tahun}`))

async function susun() {
  if (!adaBerkas.value.length) { notif.kabari('Tidak ada berkas terunggah pada pilihan ini.', 'galat'); return }
  if (modePratinjau) { notif.kabari('Mode Pratinjau: berkas Drive tidak bisa diambil.', 'galat'); return }
  proses.value = { i: 0, n: adaBerkas.value.length }
  try {
    const daftar = []
    for (const [i, { r, b }] of adaBerkas.value.entries()) {
      proses.value = { i, n: adaBerkas.value.length, tahap: 'Mengambil dari Drive' }
      const blob = await ambilBerkas(idDrive(b.f))
      const no = terpilih.value.indexOf(r) + 1
      daftar.push({ blob, kaki: `${no}. ${b.label} · ${r.nama.slice(0, 70)} · ${r.jenis} ${rupiah(r.r.total)} · ${tanggalPendek(r.r.tanggal)} · ${r.r.ntpn ? `NTPN ${r.r.ntpn}` : r.bukti}` })
    }
    const lembar = pengantar.value ? {
      judul: 'REKAPITULASI BUKTI SETOR PAJAK', sub: `Dana BOSP · ${periode.value}`,
      kolom: ['No', 'Tanggal Setor', 'Transaksi', 'Jenis Pajak', 'Kode Billing', 'NTPN / Bukti', 'Nilai (Rp)'], lebar: [8, 20, 52, 18, 29, 34, 22], kanan: [6], tebalAkhir: true,
      baris: [...terpilih.value.map((x, i) => [i + 1, tanggalPendek(x.r.tanggal), x.nama, x.jenis, x.r.kode_billing || '-', x.bukti, rupiah(x.r.total, { tanpaRp: true })]), ['', '', 'Jumlah', '', '', '', rupiah(total.value, { tanpaRp: true })]],
    } : null
    proses.value = { i: daftar.length, n: daftar.length, tahap: 'Menyusun PDF' }
    const blob = await gabungKePdf(daftar, { pengantar: lembar, kemajuan: (i, n) => { proses.value = { i, n, tahap: 'Menyusun PDF' } } })
    if (hasil.value) URL.revokeObjectURL(hasil.value.url)
    hasil.value = { url: URL.createObjectURL(blob), nama: `Rekap Bukti Setor Pajak ${periode.value}.pdf` }
  } catch (e) { notif.kabari(`Gagal menyusun: ${e.message}`, 'galat') } finally { proses.value = null }
}
function cetak() { const w = window.open(hasil.value.url, '_blank'); if (w) w.addEventListener('load', () => setTimeout(() => w.print(), 400)) }
</script>

<template>
  <Laci judul="Rekap bukti setor pajak" :subjudul="`Satu PDF, urut tanggal setor · ${periode}`" ikon="Files" lebar="max-w-3xl" @tutup="emit('tutup')">
    <div class="space-y-5 p-5">
      <section class="grid gap-3 sm:grid-cols-3">
        <div><label class="label" for="rb-dari">Dari bulan</label><select id="rb-dari" v-model.number="dari" class="masukan"><option v-for="(n, i) in NAMA_BULAN" :key="n" :value="i">{{ n }}</option></select></div>
        <div><label class="label" for="rb-sampai">Sampai bulan</label><select id="rb-sampai" v-model.number="sampai" class="masukan"><option v-for="(n, i) in NAMA_BULAN" :key="n" :value="i" :disabled="i < dari">{{ n }}</option></select></div>
        <div><label class="label" for="rb-jenis">Jenis pajak</label><select id="rb-jenis" v-model="jenisPajak" class="masukan"><option value="semua">Semua jenis</option><option v-for="j in semuaJenis" :key="j" :value="j">{{ j }}</option></select></div>
      </section>
      <section>
        <p class="label">Berkas yang digabung (urutan per setoran)</p>
        <div class="grid gap-2 sm:grid-cols-2">
          <label v-for="d in DOKUMEN_SETORAN" :key="d.kunci" :class="['flex cursor-pointer items-center gap-2 rounded-xl border p-2.5 text-sm', jenisDok.includes(d.kunci) ? 'border-biru bg-blue-50 dark:bg-blue-950/30' : 'border-slate-200 dark:border-slate-700']">
            <input v-model="jenisDok" type="checkbox" :value="d.kunci" class="h-4 w-4 accent-[#2F6FED]" /><Ikon :nama="d.ikon" :ukuran="16" class="text-biru" /> <b>{{ d.label }}</b>
          </label>
        </div>
        <label v-if="adaSiplah" class="mt-2 flex items-center gap-2 text-sm"><input v-model="siplah" type="checkbox" class="h-4 w-4 accent-[#22A08D]" /> Sertakan pajak yang dipotong SIPLah (buktinya invoice)</label>
        <label class="mt-2 flex items-center gap-2 text-sm"><input v-model="pengantar" type="checkbox" class="h-4 w-4 accent-[#22A08D]" /> Awali dengan halaman daftar (tanggal, transaksi, jenis, NTPN, nilai)</label>
      </section>

      <section class="rounded-2xl border border-slate-200 dark:border-slate-700">
        <div class="flex flex-wrap items-center gap-2 border-b border-slate-100 px-4 py-2.5 text-sm dark:border-slate-800">
          <b class="flex-1">{{ terpilih.length }} setoran · {{ adaBerkas.length }} berkas</b>
          <span class="angka font-semibold">{{ rupiah(total) }}</span>
        </div>
        <ol class="max-h-72 divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800">
          <li v-for="(x, i) in terpilih" :key="x.r.id" class="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2 text-xs sm:flex-nowrap">
            <span class="w-5 text-right text-slate-400">{{ i + 1 }}</span>
            <div class="min-w-0 flex-1 basis-3/4 sm:basis-auto"><p class="line-clamp-2 font-semibold">{{ x.nama }}</p><p class="truncate text-slate-500">{{ tanggalPendek(x.r.tanggal) }} · {{ x.jenis }} · {{ rupiah(x.r.total) }} · <span class="kode">{{ x.bukti }}</span></p></div>
            <span class="flex flex-wrap gap-1 pl-8 sm:pl-0"><span v-for="b in x.berkas" :key="b.kunci" :class="['lencana whitespace-nowrap', idDrive(b.f) ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40' : 'bg-rose-50 text-rose-600 dark:bg-rose-950/40']"><Ikon :nama="idDrive(b.f) ? 'CircleCheck' : 'CircleX'" :ukuran="12" /> {{ b.label }}</span></span>
          </li>
          <li v-if="!terpilih.length" class="p-6 text-center text-sm text-slate-500">Tidak ada setoran pada periode ini.</li>
        </ol>
      </section>
      <p v-if="kurang.length" class="flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-xs text-amber-800 dark:bg-amber-950/30 dark:text-amber-200"><Ikon nama="TriangleAlert" :ukuran="15" class="mt-0.5 shrink-0" /> {{ kurang.length }} setoran belum punya berkas yang dipilih; tetap tercantum di halaman daftar tetapi tidak ada lembar buktinya.</p>

      <div v-if="proses" class="rounded-xl bg-blue-50 p-3 text-sm text-biru dark:bg-blue-950/30">
        <p class="flex items-center gap-2"><Ikon nama="RefreshCw" :ukuran="15" class="animate-spin" /> {{ proses.tahap }} {{ Math.min(proses.i + 1, proses.n) }}/{{ proses.n }}…</p>
        <div class="mt-2 h-1.5 overflow-hidden rounded-full bg-blue-100 dark:bg-blue-900/40"><div class="h-full rounded-full bg-biru transition-all" :style="{ width: `${proses.n ? (proses.i / proses.n) * 100 : 0}%` }" /></div>
      </div>
      <div v-if="hasil" class="flex flex-wrap items-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 p-3 text-sm dark:border-emerald-800 dark:bg-emerald-950/30">
        <Ikon nama="FileCheck2" :ukuran="18" class="text-emerald-600" /><b class="min-w-0 flex-1 truncate">{{ hasil.nama }}</b>
        <button class="tombol-utama px-3 py-1.5 text-sm" @click="cetak"><Ikon nama="Printer" :ukuran="15" /> Cetak</button>
        <a :href="hasil.url" :download="hasil.nama" class="tombol-garis px-3 py-1.5 text-sm"><Ikon nama="Download" :ukuran="15" class="text-biru" /> Unduh PDF</a>
      </div>
    </div>
    <template #kaki>
      <button class="tombol-simpan" :disabled="!!proses || !adaBerkas.length" @click="susun"><Ikon :nama="proses ? 'RefreshCw' : 'Layers'" :ukuran="17" :class="proses && 'animate-spin'" /> Susun 1 PDF ({{ adaBerkas.length }} berkas)</button>
    </template>
  </Laci>
</template>
