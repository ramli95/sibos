<script setup>
// Pajak Terutang → Baca dari berkas: unggah e-billing, bukti bayar (NTPN), dan bukti potong sekaligus — PDF, tangkapan layar, atau foto.
// Isinya dibaca di perangkat, dikelompokkan per kode billing, dicocokkan ke kewajiban terutang, lalu disimpan sebagai setoran.
import { ref, computed, onBeforeUnmount } from 'vue'
import { useKas } from '@/stores/kas'
import { useBelanja } from '@/stores/belanja'
import { useNotifikasi } from '@/stores/notifikasi'
import { modePratinjau } from '@/services/supabase'
import { simpanSetoran } from '@/services/kas'
import { unggahBerkas, ambilBerkas } from '@/services/penghubung'
import { bacaDokumenPajak } from '@/services/bacaDokumenPajak'
import { cocokkanDokumen, rapiNtpn } from '@/utils/bacaPajak'
import { DOKUMEN_SETORAN, dokSetoran, asalDariCara } from '@/config/setoranPajak'
import { WARNA_PAJAK } from '@/config/pajak'
import { rupiah, tanggalPendek, keIso } from '@/utils/format'
import Laci from '@/components/Laci.vue'
import Ikon from '@/components/Ikon.vue'
import PilihBulan from '@/components/PilihBulan.vue'
import IsianNtpn from './IsianNtpn.vue'

const emit = defineEmits(['tutup', 'tersimpan'])
const kas = useKas()
const belanja = useBelanja()
const notif = useNotifikasi()

const dok = ref([]) // [{ id, nama, file, drive, status: baca|siap|galat, pesan, h, ntpn, sumber, pratinjau }]
const isi = ref([]) // kelompok hasil pencocokan (bisa diubah)
const sibuk = ref('')
const seret = ref(false)
const masukan = ref(null)
let nomor = 0
const LABEL = Object.fromEntries(DOKUMEN_SETORAN.map((d) => [d.kunci, d]))
onBeforeUnmount(() => dok.value.forEach((d) => d.pratinjau && URL.revokeObjectURL(d.pratinjau)))

/* ---------- Berkas e-billing/bukti setor yang sudah ada di arsip transaksi ---------- */
const RE_JUDUL = /billing|setor|ntpn|bukti\s*bayar|bukti\s*potong|bupot|bppu|bp\s?21/i
const RE_NAMA = /billing|ntpn|_BPU_|bppu|bp21|bukti[ _-]?(bayar|setor|potong)/i
const arsipPajak = computed(() => {
  const perlu = new Set(kas.kewajiban.filter((p) => p.cara !== 'mitra' && p.status === 'terutang').map((p) => p.id_belanja))
  const out = []
  belanja.daftar.filter((b) => perlu.has(b.id)).forEach((b) => {
    const judul = Object.fromEntries((b.arsip_lain || []).map((x) => [x.kunci, x.judul]))
    Object.entries(b.arsip || {}).forEach(([k, isiArsip]) => (Array.isArray(isiArsip) ? isiArsip : []).forEach((f) => {
      const id = f.id || f.id_berkas_drive
      if (id && (['e_billing', 'bukti_setor'].includes(k) || RE_JUDUL.test(judul[k] || '') || RE_NAMA.test(f.nama || ''))) out.push({ id, nama: f.nama, tautan: f.tautan, id_belanja: b.id })
    }))
  })
  return out.filter((f) => !dok.value.some((d) => d.drive?.id_berkas_drive === f.id))
})

async function baca(files) {
  const antre = [...files].map((f) => ({ id: `d${++nomor}`, nama: f.nama || f.name, file: f instanceof Blob ? f : null, drive: f instanceof Blob ? null : { id_berkas_drive: f.id, tautan: f.tautan, nama: f.nama }, status: 'baca', pesan: 'Menunggu…', h: null, ntpn: null, pratinjau: '' }))
  if (!antre.length) return
  dok.value = [...dok.value, ...antre]
  sibuk.value = 'baca'
  for (const a of antre) {
    const d = dok.value.find((x) => x.id === a.id)
    if (!d) continue
    try {
      if (!d.file) { d.pesan = 'Mengambil dari Drive…'; const b = await ambilBerkas(d.drive.id_berkas_drive); d.file = new File([b], d.nama || 'berkas', { type: b.type }) }
      if (d.file.type.startsWith('image/')) d.pratinjau = URL.createObjectURL(d.file)
      const r = await bacaDokumenPajak(d.file, { kemajuan: (t) => { d.pesan = t } })
      Object.assign(d, { h: r.h, ntpn: r.ntpn, sumber: r.sumber, status: r.h.jenis ? 'siap' : 'galat', pesan: r.h.jenis ? '' : 'Bukan e-billing, bukti bayar, atau bukti potong.' })
    } catch (e) { d.status = 'galat'; d.pesan = e.message }
  }
  sibuk.value = ''
  susun()
}
function pilih(e) { const f = [...(e.target.files || [])]; e.target.value = ''; baca(f) }
function jatuh(e) { seret.value = false; baca([...(e.dataTransfer?.files || [])]) }
function buang(d) { if (d.pratinjau) URL.revokeObjectURL(d.pratinjau); dok.value = dok.value.filter((x) => x.id !== d.id); susun() }

/** Susun ulang kelompok; isian yang sudah diubah Bendahara dipertahankan */
function susun() {
  const lama = new Map(isi.value.map((g) => [g.kunci, g]))
  isi.value = cocokkanDokumen(dok.value.filter((d) => d.status === 'siap').map((d) => ({ id: d.id, h: { ...d.h } })), kas.kewajiban, kas.setoran).map((g) => {
    const l = lama.get(g.kunci)
    const bb = dok.value.find((d) => d.id === g.dokumen.bukti_bayar)
    const s = g.setoran
    const butir = l?.diubah ? l.butir : g.butir
    const akhir = butir.map((p) => p.tgl_pungut).sort().at(-1) || ''
    return {
      ...g, butir, diubah: !!l?.diubah,
      ntpn: l?.ntpn || g.ntpn || s?.ntpn || '', info: bb?.ntpn || null, cocok: !!l?.cocok,
      kode_billing: l?.kode_billing || g.kode_billing || s?.kode_billing || '',
      tanggal: l?.tanggal || g.tanggal || s?.tanggal || '',
      masa: l?.masa || g.masa || s?.masa || akhir.slice(0, 7) || keIso().slice(0, 7),
    }
  })
}
const jml = (g) => g.butir.reduce((s, p) => s + p.nilai, 0)
const tersedia = (g) => kas.kewajiban.filter((p) => p.cara !== 'mitra' && p.status === 'terutang' && !g.butir.some((x) => x.id === p.id) && !isi.value.some((k) => k !== g && k.butir.some((x) => x.id === p.id)))
function tambahButir(g, id) { const p = kas.kewajiban.find((x) => x.id === id); if (p) { g.butir = [...g.butir, p]; g.diubah = true } }
function lepasButir(g, p) { g.butir = g.butir.filter((x) => x.id !== p.id); g.diubah = true }
const kurang = (g) => {
  if (!g.butir.length && (!g.setoran || g.lepas)) return 'Pilih kewajiban pajaknya'
  if (!g.dokumen.bukti_bayar && !g.setoran && !g.ntpn) return 'Belum ada bukti bayar'
  if (!g.tanggal) return 'Isi tanggal setor'
  if (rapiNtpn(g.ntpn).length !== 16 && (g.dokumen.bukti_bayar || g.ntpn)) return 'NTPN belum 16 karakter'
  if (g.info?.ragu?.length && !g.cocok && rapiNtpn(g.ntpn) === g.info.teks) return 'Cocokkan huruf kuning NTPN'
  return ''
}
const siap = computed(() => isi.value.filter((g) => !kurang(g)))

async function simpan() {
  sibuk.value = 'simpan'
  let n = 0
  try {
    for (const g of siap.value) {
      const lama = g.setoran ? JSON.parse(JSON.stringify(g.setoran)) : null
      const dokumen = { ...(lama ? dokSetoran(lama) : {}) }
      const ntpn = rapiNtpn(g.ntpn), kode = String(g.kode_billing || '').replace(/\D/g, '')
      for (const [k, idDok] of Object.entries(g.dokumen)) {
        const d = dok.value.find((x) => x.id === idDok)
        if (!d) continue
        if (d.drive) dokumen[k] = d.drive // sudah ada di Drive (arsip transaksi): tidak diunggah dua kali
        else if (!modePratinjau) {
          d.pesan = 'Mengunggah…'
          const h = await unggahBerkas(d.file, [g.tanggal.slice(0, 4), 'Pajak', LABEL[k].folder], `${LABEL[k].label} ${ntpn || kode} ${d.nama}`.replace(/\s+/g, ' ').trim())
          d.pesan = ''
          d.drive = { id_berkas_drive: h.id_berkas_drive, tautan: h.tautan, nama: h.nama || d.nama }
          dokumen[k] = d.drive
        }
      }
      const butirLama = lama?.butir || []
      const butir = g.setoran && !g.diubah && !g.lepas ? butirLama : g.butir.map((p) => ({ ...(butirLama.find((x) => x.id_pajak === p.id) || { id_pajak: p.id, id_belanja: p.id_belanja, no_bupot: '' }), jenis: p.jenis, nilai: p.nilai }))
      if (g.no_bupot) butir.forEach((x) => { if (!x.no_bupot && x.nilai === g.nominal && !['PPN', 'PPh 22'].includes(x.jenis)) x.no_bupot = g.no_bupot })
      const { id, ...sisa } = lama || {}
      await simpanSetoran(id || null, {
        bnu: '', no_terima_simakda: '', catatan: '', dari: asalDariCara(g.butir[0]?.cara_pajak), ...sisa,
        bukti: null, tanggal: g.tanggal, masa: g.masa, ntpn, kode_billing: kode, dokumen, butir,
      })
      n++
    }
    notif.kabari(`${n} setoran pajak tersimpan dari berkas.`)
    await kas.segarkan()
    emit('tersimpan')
    emit('tutup')
  } catch (e) { notif.kabari(e.message, 'galat'); if (n) await kas.segarkan() } finally { sibuk.value = '' }
}
const CARA = { setoran: ['Sudah tercatat — dilengkapi', 'CircleCheck', 'text-sky-600'], nilai: ['Nominal sama', 'CircleCheck', 'text-emerald-600'], gabungan: ['Gabungan, jumlahnya sama', 'Link2', 'text-emerald-600'], uraian: ['Uraian mirip', 'TriangleAlert', 'text-amber-600'] }
const NAMA_JENIS = { ebilling: 'E-Billing', bukti_bayar: 'Bukti Bayar', bupot: 'Bukti Potong', faktur: 'Faktur Pajak' }
</script>

<template>
  <Laci judul="Baca e-billing & NTPN dari berkas" subjudul="PDF, tangkapan layar, atau foto — dibaca di perangkat ini" ikon="ScanSearch" lebar="max-w-3xl" @tutup="emit('tutup')">
    <div class="space-y-4 p-4 sm:p-5">
      <label :class="['flex cursor-pointer flex-col items-center gap-2 rounded-2xl border-2 border-dashed p-6 text-center transition', seret ? 'border-biru bg-biru/5' : 'border-slate-300 hover:bg-slate-50 dark:border-slate-600 dark:hover:bg-slate-800/40', sibuk && 'pointer-events-none opacity-60']"
             data-tur="pajak-baca-berkas" @dragover.prevent="seret = true" @dragleave="seret = false" @drop.prevent="jatuh">
        <input ref="masukan" type="file" accept="application/pdf,.pdf,image/*" multiple class="sr-only" :disabled="!!sibuk" @change="pilih" />
        <span class="grid h-12 w-12 place-items-center rounded-2xl ikon-chip-kuning"><Ikon nama="FileUp" :ukuran="23" /></span>
        <p class="font-bold">Pilih e-billing, bukti bayar, dan bukti potong</p>
        <p class="text-xs text-slate-500">Boleh banyak sekaligus, dikelompokkan per kode billing</p>
      </label>
      <button v-if="arsipPajak.length && !sibuk" type="button" class="tombol-garis w-full justify-center" @click="baca(arsipPajak)"><Ikon nama="Archive" :ukuran="17" class="text-[#22A08D]" /> Baca {{ arsipPajak.length }} berkas pajak dari arsip transaksi</button>

      <!-- Berkas -->
      <ul v-if="dok.length" class="grid gap-2 sm:grid-cols-2">
        <li v-for="d in dok" :key="d.id" :class="['flex items-center gap-2.5 rounded-xl border p-2 text-xs', d.status === 'galat' ? 'border-rose-200 bg-rose-50/60 dark:border-rose-900 dark:bg-rose-950/20' : 'border-slate-200 dark:border-slate-700']">
          <img v-if="d.pratinjau" :src="d.pratinjau" alt="" class="h-11 w-9 shrink-0 rounded object-cover object-top" />
          <span v-else :class="['grid h-11 w-9 shrink-0 place-items-center rounded', d.status === 'galat' ? 'ikon-chip-bahaya' : 'ikon-chip']"><Ikon nama="FileText" :ukuran="17" /></span>
          <div class="min-w-0 flex-1">
            <p class="truncate font-semibold">{{ d.nama }}</p>
            <p v-if="d.status === 'baca'" class="flex items-center gap-1 text-biru"><Ikon nama="RefreshCw" :ukuran="12" class="animate-spin" /> {{ d.pesan }}</p>
            <p v-else-if="d.status === 'galat'" class="text-rose-600">{{ d.pesan }}</p>
            <p v-else class="text-slate-500"><b class="text-emerald-700 dark:text-emerald-300">{{ NAMA_JENIS[d.h.jenis] }}</b> · {{ rupiah(d.h.nominal) }}<template v-if="d.pesan"> · {{ d.pesan }}</template></p>
          </div>
          <button type="button" class="grid h-7 w-7 shrink-0 place-items-center rounded text-slate-400 hover:text-rose-600" :disabled="!!sibuk" :aria-label="`Buang ${d.nama}`" @click="buang(d)"><Ikon nama="X" :ukuran="15" /></button>
        </li>
      </ul>

      <!-- Setoran hasil baca -->
      <section v-for="(g, i) in isi" :key="g.kunci" :class="['space-y-3 rounded-2xl border p-3.5', kurang(g) ? 'border-amber-300 dark:border-amber-800' : 'border-emerald-300 dark:border-emerald-800']">
        <div class="flex flex-wrap items-center gap-2">
          <span :class="['grid h-9 w-9 place-items-center rounded-xl', kurang(g) ? 'ikon-chip-peringatan' : 'ikon-chip-sukses']"><Ikon :nama="kurang(g) ? 'Hourglass' : 'BadgeCheck'" :ukuran="18" /></span>
          <div class="min-w-0 flex-1"><p class="angka font-bold">{{ rupiah(g.nominal) }}<span v-if="g.jenis_pajak" class="ml-1.5 text-xs font-semibold text-slate-500">{{ g.jenis_pajak === 'Deposit' ? 'Deposit pajak' : g.jenis_pajak }}</span></p><p v-if="g.uraian" class="truncate text-xs text-slate-500">{{ g.uraian }}</p></div>
          <span v-for="k in ['ebilling', 'bukti_bayar', 'bupot', 'faktur'].filter((x) => g.dokumen[x])" :key="k" class="lencana bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300"><Ikon :nama="LABEL[k].ikon" :ukuran="12" /> {{ LABEL[k].label }}</span>
        </div>

        <div class="grid gap-3 sm:grid-cols-2">
          <IsianNtpn :id="`bb-ntpn-${i}`" v-model="g.ntpn" v-model:cocok="g.cocok" :info="g.info" />
          <div class="space-y-3">
            <div><label class="label" :for="`bb-bil-${i}`">Kode billing</label><input :id="`bb-bil-${i}`" v-model="g.kode_billing" inputmode="numeric" class="masukan kode" /></div>
            <div><label class="label" :for="`bb-tgl-${i}`">Tanggal setor</label><input :id="`bb-tgl-${i}`" v-model="g.tanggal" type="date" class="masukan" /></div>
            <div><label class="label" :for="`bb-masa-${i}`">Masa pajak</label><PilihBulan :id="`bb-masa-${i}`" v-model="g.masa" /></div>
            <p v-if="g.no_bupot" class="text-xs text-slate-500">Nomor bukti potong <b class="kode text-slate-700 dark:text-slate-200">{{ g.no_bupot }}</b></p>
          </div>
        </div>

        <div>
          <p class="label flex items-center gap-1.5">Kewajiban pajak <span v-if="g.cara && !g.diubah" :class="['flex items-center gap-1 text-[11px] font-semibold', CARA[g.cara][2]]"><Ikon :nama="CARA[g.cara][1]" :ukuran="12" /> {{ CARA[g.cara][0] }}</span></p>
          <div v-for="p in g.butir" :key="p.id" class="mb-1.5 flex items-center gap-2 rounded-xl bg-slate-50 p-2 text-sm dark:bg-slate-800/50">
            <span :class="['lencana shrink-0', WARNA_PAJAK[p.jenis]]">{{ p.jenis }}</span>
            <span class="min-w-0 flex-1"><span class="block truncate">{{ p.uraian }}</span><span class="block truncate text-[11px] text-slate-500">{{ tanggalPendek(p.tgl_pungut) }} · {{ p.pihak }}</span></span>
            <b class="angka shrink-0">{{ rupiah(p.nilai) }}</b>
            <button v-if="!g.setoran || g.lepas" type="button" class="grid h-7 w-7 place-items-center rounded text-slate-400 hover:text-rose-600" :aria-label="`Lepas ${p.uraian}`" @click="lepasButir(g, p)"><Ikon nama="X" :ukuran="14" /></button>
          </div>
          <select v-if="!g.setoran || g.lepas" class="masukan py-2 text-sm" :aria-label="g.butir.length ? 'Tambah kewajiban' : 'Pilih kewajiban'" @change="tambahButir(g, $event.target.value); $event.target.value = ''">
            <option value="">{{ g.butir.length ? '+ Tambah kewajiban' : 'Pilih kewajiban pajak…' }}</option>
            <option v-for="p in tersedia(g)" :key="p.id" :value="p.id">{{ p.jenis }} {{ rupiah(p.nilai) }} — {{ p.uraian }}</option>
          </select>
          <p v-if="g.butir.length && g.nominal && jml(g) !== g.nominal" class="mt-1.5 flex items-start gap-1.5 text-xs font-semibold text-amber-700 dark:text-amber-300"><Ikon nama="Scale" :ukuran="14" class="mt-px shrink-0" /> Dibayar {{ rupiah(g.nominal) }}, pajak di SIBOS {{ rupiah(jml(g)) }}.</p>
          <p v-for="c in g.catatan" :key="c" class="mt-1 flex items-start gap-1.5 text-xs text-amber-700 dark:text-amber-300"><Ikon nama="Info" :ukuran="14" class="mt-px shrink-0" /> {{ c }}</p>
        </div>
        <p v-if="kurang(g)" class="flex items-center gap-1.5 text-xs font-semibold text-amber-700 dark:text-amber-300"><Ikon nama="CircleAlert" :ukuran="14" /> {{ kurang(g) }}</p>
      </section>
    </div>
    <template #kaki>
      <button class="tombol-utama" :disabled="!!sibuk || !siap.length" @click="simpan"><Ikon :nama="sibuk ? 'RefreshCw' : 'Save'" :ukuran="17" :class="sibuk && 'animate-spin'" /> {{ sibuk === 'baca' ? 'Membaca…' : sibuk === 'simpan' ? 'Menyimpan…' : `Simpan ${siap.length || ''} setoran` }}</button>
      <button class="tombol-garis" @click="emit('tutup')">Batal</button>
    </template>
  </Laci>
</template>
