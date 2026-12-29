<script setup>
// Status Pajak → Baca e-billing/NTPN: unggah e-billing, bukti bayar (NTPN), dan bukti potong sekaligus — PDF, tangkapan layar, atau foto.
// Satu PDF boleh memuat banyak halaman (e-billing + bukti setor digabung). Isinya dibaca di perangkat, dikelompokkan per kode billing,
// dicocokkan ke pajak di SIBOS (terutang, tercatat tanpa NTPN, atau belum tercatat), lalu disimpan sebagai setoran.
import { ref, computed, onBeforeUnmount } from 'vue'
import { useKas } from '@/stores/kas'
import { useBelanja } from '@/stores/belanja'
import { useNotifikasi } from '@/stores/notifikasi'
import { modePratinjau } from '@/services/supabase'
import { simpanSetoran, ubahBelanjaKas } from '@/services/kas'
import { unggahBerkas, ambilBerkas } from '@/services/penghubung'
import { bacaDokumenPajak } from '@/services/bacaDokumenPajak'
import { cocokkanDokumen, rapiNtpn, belumBerbukti } from '@/utils/bacaPajak'
import { ambilHalaman } from '@/utils/gabungPdf'
import { dokPajakTransaksi, idBerkas } from '@/utils/dokPajak'
import { bedaBulat, idPajak } from '@/utils/pajak'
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

const berkas = ref([]) // [{ id, nama, file, drive, status: baca|siap|galat, pesan, pratinjau, ringkas }]
const dok = ref([]) // [{ id, berkas, halaman, h, ntpn }] — satu berkas bisa berisi banyak dokumen
const isi = ref([]) // kelompok hasil pencocokan (bisa diubah)
const sibuk = ref('')
const seret = ref(false)
const masukan = ref(null)
let nomor = 0
let ditutup = false
const LABEL = Object.fromEntries(DOKUMEN_SETORAN.map((d) => [d.kunci, d]))
onBeforeUnmount(() => { ditutup = true; berkas.value.forEach((d) => d.pratinjau && URL.revokeObjectURL(d.pratinjau)) })

/* ---------- Berkas e-billing/bukti setor yang sudah ada di arsip transaksi ---------- */
const RE_NAMA = /billing|ntpn|_BPU_|bppu|bp21|bukti[ _-]?(bayar|setor|potong)/i
const tanpaBukti = computed(() => new Set(kas.setoran.filter(belumBerbukti).map((s) => s.id)))
const arsipPajak = computed(() => {
  const perlu = new Set(kas.kewajiban.filter((p) => p.cara !== 'mitra' && (p.status === 'terutang' || tanpaBukti.value.has(p.id_setoran))).map((p) => p.id_belanja))
  const out = []
  belanja.daftar.filter((b) => perlu.has(b.id)).forEach((b) => {
    const tambah = (f) => { const id = idBerkas(f); if (id && !out.some((x) => x.id === id)) out.push({ id, nama: f.nama, tautan: f.tautan, id_belanja: b.id }) }
    Object.entries(dokPajakTransaksi(b)).forEach(([j, d]) => { if (j !== 'faktur') d.forEach(tambah) })
    Object.entries(b.arsip || {}).forEach(([k, d]) => { if (k !== 'faktur_pajak') (Array.isArray(d) ? d : []).filter((f) => RE_NAMA.test(f.nama || '')).forEach(tambah) })
  })
  return out.filter((f) => !berkas.value.some((d) => d.drive?.id_berkas_drive === f.id))
})

const NAMA_JENIS = { ebilling: 'e-billing', bukti_bayar: 'bukti bayar', bupot: 'bukti potong', faktur: 'faktur pajak' }
/** "30 halaman · 30 e-billing, 29 bukti bayar" + halaman yang tidak terbaca */
function ringkas(r) {
  const n = r[0]?.jumlahHalaman || 1
  const jml = Object.entries(NAMA_JENIS).map(([k, l]) => [r.filter((x) => x.h.jenis === k).length, l]).filter(([x]) => x)
  const lewat = Array.from({ length: n }, (_, i) => i + 1).filter((i) => !r.some((x) => x.halaman === i))
  if (n === 1 && r.length === 1) return { teks: `${NAMA_JENIS[r[0].h.jenis]} · ${rupiah(r[0].h.nominal)}`, lewat: '' }
  return { teks: `${n > 1 ? `${n} halaman · ` : ''}${jml.map(([x, l]) => `${x} ${l}`).join(', ')}`, lewat: lewat.length ? `Halaman ${lewat.slice(0, 8).join(', ')}${lewat.length > 8 ? '…' : ''} tidak dikenali` : '' }
}
async function baca(files) {
  const antre = [...files].map((f) => ({ id: `d${++nomor}`, nama: f.nama || f.name, file: f instanceof Blob ? f : null, drive: f instanceof Blob ? null : { id_berkas_drive: f.id, tautan: f.tautan, nama: f.nama }, status: 'baca', pesan: 'Menunggu…', pratinjau: '', ringkas: null }))
  if (!antre.length) return
  berkas.value = [...berkas.value, ...antre]
  sibuk.value = 'baca'
  for (const a of antre) {
    const d = berkas.value.find((x) => x.id === a.id)
    if (!d || ditutup) continue
    try {
      if (!d.file) { d.pesan = 'Mengambil dari Drive…'; const b = await ambilBerkas(d.drive.id_berkas_drive); d.file = new File([b], d.nama || 'berkas', { type: b.type }) }
      if (d.file.type.startsWith('image/')) d.pratinjau = URL.createObjectURL(d.file)
      const r = await bacaDokumenPajak(d.file, { kemajuan: (t) => { d.pesan = t }, henti: () => ditutup })
      dok.value = [...dok.value, ...r.map((x, i) => ({ id: `${d.id}-${i}`, berkas: d.id, halaman: x.halaman, h: x.h, ntpn: x.ntpn }))]
      Object.assign(d, { status: r.length ? 'siap' : 'galat', pesan: r.length ? '' : 'Bukan e-billing, bukti bayar, atau bukti potong.', ringkas: r.length ? ringkas(r) : null })
    } catch (e) { d.status = 'galat'; d.pesan = e.message }
  }
  sibuk.value = ''
  susun()
}
function pilih(e) { const f = [...(e.target.files || [])]; e.target.value = ''; baca(f) }
function jatuh(e) { seret.value = false; baca([...(e.dataTransfer?.files || [])]) }
function buang(d) { if (d.pratinjau) URL.revokeObjectURL(d.pratinjau); berkas.value = berkas.value.filter((x) => x.id !== d.id); dok.value = dok.value.filter((x) => x.berkas !== d.id); susun() }

/** Setoran lama yang ikut arus kas BOSP: tanggalnya dipertahankan supaya BKU tidak bergeser */
const ikutKas = (s) => !['luar', 'titip', 'siplah'].includes(s?.dari)
/** Susun ulang kelompok; isian yang sudah diubah Bendahara dipertahankan */
function susun() {
  const lama = new Map(isi.value.map((g) => [g.kunci, g]))
  const baru = cocokkanDokumen(dok.value.map((d) => ({ id: d.id, h: { ...d.h } })), kas.kewajiban, kas.setoran, belanja.daftar).filter((g) => !lewati.has(g.kunci)).map((g) => {
    const l = lama.get(g.kunci)
    const bb = dok.value.find((d) => d.id === g.dokumen.bukti_bayar)
    const asal = l?.diubah ? { butir: l.butir, setoran: l.setoran, cara: l.cara, pisah: l.pisah, lepas: l.lepas } : {}
    const s = 'setoran' in asal ? asal.setoran : g.setoran
    const butir = asal.butir || g.butir, akhir = butir.map((p) => p.tgl_pungut).sort().at(-1) || ''
    const catatan = [...g.catatan]
    // NTPN yang sudah tercatat (diketik) menang bila hanya berbeda di huruf yang diragukan pembaca
    let ntpn = g.ntpn, info = bb?.ntpn || null
    const tercatat = rapiNtpn(s?.ntpn)
    if (tercatat.length === 16 && ntpn && ntpn !== tercatat) { if (info && [...tercatat].every((h, i) => h === info.teks[i] || info.ragu.includes(i))) { ntpn = tercatat; info = null } else catatan.push(`NTPN di SIBOS ${tercatat}, di berkas ${ntpn}.`) } else if (tercatat && ntpn === tercatat) info = null
    let tanggal = g.tanggal || s?.tanggal || ''
    if (s?.tanggal && g.tanggal && s.tanggal !== g.tanggal && ikutKas(s)) { tanggal = s.tanggal; catatan.push(`Bukti bayar bertanggal ${tanggalPendek(g.tanggal)}; di SIBOS ${tanggalPendek(s.tanggal)} (ikut BKU).`) }
    const masa = g.masa || s?.masa || akhir.slice(0, 7) || (tanggal || keIso()).slice(0, 7)
    return {
      ...g, ...asal, butir, diubah: !!l?.diubah, catatan, info, cocok: !!l?.cocok, bedaOke: !!l?.bedaOke,
      ntpn: l?.ntpn || ntpn || s?.ntpn || '', kode_billing: l?.kode_billing || g.kode_billing || s?.kode_billing || '', tanggal: l?.tanggal || tanggal,
      masa: l?.masa || masa, masaDuga: !g.masa && !s?.masa ? masa : '', buka: false,
    }
  })
  baru.forEach((g) => { g.buka = !!kurang(g) || (g.catatan.length > 0 && g.cara !== 'mitra' && g.cara !== 'lengkapi') })
  isi.value = baru.sort((a, b) => !!kurang(b) - !!kurang(a) || b.buka - a.buka)
}
const jml = (g) => g.butir.reduce((s, p) => s + p.nilai, 0)
/** Satu PPN yang dibayar beda Rp1 karena pembulatan: yang dicatat di setoran adalah nilai yang benar-benar dibayar */
const hanyaBulat = (g) => g.butir.length === 1 && bedaBulat(g.butir[0], g.nominal)
const bisaUbah = (g) => !g.setoran || g.lepas || g.cara === 'lengkapi'
/** Pilihan pajak untuk satu kelompok: belum tercatat → terutang → tercatat tanpa NTPN → dipotong SIPLah */
function pilihan(g) {
  const dipakai = new Set(isi.value.flatMap((k) => k.butir.map((p) => p.id)))
  const urut = (d) => d.filter((p) => !dipakai.has(p.id)).sort((a, b) => (b.nilai === g.nominal) - (a.nilai === g.nominal))
  const out = [{ label: 'Terutang', isi: urut(kas.kewajiban.filter((p) => p.cara !== 'mitra' && p.status === 'terutang')) }]
  if (!g.butir.length) {
    out.push({ label: 'Sudah dicatat, belum ada NTPN', isi: urut(kas.kewajiban.filter((p) => tanpaBukti.value.has(p.id_setoran))) })
    out.push({ label: 'Tercatat dipotong SIPLah', isi: urut(kas.kewajiban.filter((p) => p.cara === 'mitra' && p.nilai === g.nominal)) })
  }
  return out.filter((x) => x.isi.length)
}
/** Masa pajak dugaan mengikuti bulan pungut pajak yang dipilih */
function ikutiMasa(g, tgl) { if (g.masaDuga && g.masa === g.masaDuga) g.masa = g.masaDuga = tgl.slice(0, 7) }
function tambahButir(g, id) {
  const p = kas.kewajiban.find((x) => x.id === id)
  if (!p) return
  const s = tanpaBukti.value.has(p.id_setoran) ? kas.setoran.find((x) => x.id === p.id_setoran) : null
  g.butir = [...g.butir, p]
  ikutiMasa(g, p.tgl_pungut)
  if (s && !g.setoran) { g.setoran = s; g.cara = 'lengkapi'; g.pisah = s.butir.length > 1 }
  g.diubah = true
}
/** Pajak yang belum ada di transaksinya: dibuatkan saat disimpan */
function tambahPajak(g, u) {
  const isiPajak = { jenis: u.jenis, tarif: u.tarif, dasar: u.dasar, nilai: g.nominal, kap: u.kap, kjs: u.kjs, cara: 'luar', kunci: u.jenis.toLowerCase().replace(/[^a-z0-9]/g, ''), ket: 'Ditambahkan dari bukti setor' }
  const b = belanja.daftar.find((x) => x.id === u.id)
  g.butir = [{ id: idPajak(u.id, isiPajak), id_belanja: u.id, jenis: u.jenis, nilai: g.nominal, cara: 'luar', cara_pajak: 'luar', tgl_pungut: u.tanggal, uraian: u.uraian, pihak: b?.rekanan?.nama_usaha || '', tambah: isiPajak }]
  ikutiMasa(g, u.tanggal)
  g.diubah = true
}
function lepasButir(g, p) { g.butir = g.butir.filter((x) => x.id !== p.id); if (g.cara === 'lengkapi') { g.setoran = null; g.pisah = false } g.cara = null; g.diubah = true }
const kurang = (g) => {
  if (!g.butir.length && (!g.setoran || g.lepas)) return g.usulTransaksi?.length ? 'Pajaknya belum tercatat di transaksi' : 'Pilih kewajiban pajaknya'
  if (!g.dokumen.bukti_bayar && !g.ntpn) return 'Belum ada bukti bayar'
  if (!g.tanggal) return 'Isi tanggal setor'
  if (g.nominal && jml(g) !== g.nominal && !g.bedaOke && !hanyaBulat(g)) return 'Nominal berbeda dengan pajak di SIBOS'
  if (rapiNtpn(g.ntpn).length !== 16 && (g.dokumen.bukti_bayar || g.ntpn)) return 'NTPN belum 16 karakter'
  if (g.info?.ragu?.length && !g.cocok && rapiNtpn(g.ntpn) === g.info.teks) return 'Cocokkan huruf kuning NTPN'
  return ''
}
/** Setoran yang tidak ingin disimpan dari berkas ini */
const lewati = new Set()
function lewatkan(g) { lewati.add(g.kunci); isi.value = isi.value.filter((x) => x !== g) }
const siap = computed(() => isi.value.filter((g) => !kurang(g)))

/** Unggah dokumen satu kelompok. Halaman yang memuat e-billing sekaligus bukti bayarnya cukup diunggah sekali */
async function unggahDokumen(g, ntpn, kode) {
  const hasil = {}, perHalaman = new Map()
  for (const [k, idDok] of Object.entries(g.dokumen)) { const d = dok.value.find((x) => x.id === idDok); if (!d) continue; const kunci = `${d.berkas}|${d.halaman}`; perHalaman.set(kunci, [...(perHalaman.get(kunci) || []), [k, d]]) }
  for (const daftar of perHalaman.values()) {
    const [k, d] = daftar.find(([x]) => x === 'bukti_bayar') || daftar[0], f = berkas.value.find((x) => x.id === d.berkas)
    if (!d.drive) {
      if (f.drive) d.drive = f.drive // sudah ada di Drive (arsip transaksi): tidak diunggah dua kali
      else if (!modePratinjau) {
        f.pesan = 'Mengunggah…'
        const file = f.file.type === 'application/pdf' || /\.pdf$/i.test(f.nama) ? await ambilHalaman(f.file, d.halaman).catch(() => f.file) : f.file
        const h = await unggahBerkas(file, [g.tanggal.slice(0, 4), 'Pajak', LABEL[k].folder], `${daftar.map(([x]) => LABEL[x].label).reverse().join(' + ')} ${ntpn || kode} ${file.name || f.nama}`.replace(/\s+/g, ' ').trim())
        f.pesan = ''
        d.drive = { id_berkas_drive: h.id_berkas_drive, tautan: h.tautan, nama: h.nama || f.nama }
      }
    }
    if (d.drive) daftar.forEach(([x]) => { hasil[x] = d.drive })
  }
  return hasil
}
const ke = ref(0) // setoran yang sedang disimpan
async function simpan() {
  const daftar = [...siap.value]
  sibuk.value = 'simpan'
  let n = 0
  const terbaru = new Map() // setoran yang baru saja dipisah
  try {
    for (const g of daftar) {
      ke.value = n + 1
      const asal = g.setoran ? JSON.parse(JSON.stringify(terbaru.get(g.setoran.id) || g.setoran)) : null
      const lama = g.pisah ? null : asal
      const ntpn = rapiNtpn(g.ntpn), kode = String(g.kode_billing || '').replace(/\D/g, '')
      const dokumen = { ...(lama ? dokSetoran(lama) : {}), ...await unggahDokumen(g, ntpn, kode) }
      // pajak yang belum ada di transaksi, atau tercatat dipotong SIPLah padahal disetor sendiri → betulkan di transaksinya
      for (const p of g.butir.filter((x) => x.tambah || x.cara === 'mitra')) {
        const b = belanja.daftar.find((x) => x.id === p.id_belanja)
        const pajak = p.tambah ? [...(b.pajak || []), p.tambah] : b.pajak.map((x) => (idPajak(b.id, x) === p.id ? { ...x, cara: 'luar', ket: 'Disetor sendiri (ada bukti setor)' } : x))
        await ubahBelanjaKas(b, { pajak, pajak_manual: true }, p.tambah ? `Menambah ${p.jenis} ${rupiah(p.nilai)} dari bukti setor` : `${p.jenis} diubah dari dipotong SIPLah menjadi disetor sendiri`)
        belanja.ganti({ ...b, pajak, pajak_manual: true })
      }
      const butirLama = asal?.butir || []
      const butir = lama && !g.diubah && !g.lepas ? butirLama : g.butir.map((p) => ({ ...(butirLama.find((x) => [p.id, p.id_butir].includes(x.id_pajak)) || { no_bupot: '' }), id_pajak: p.id, id_belanja: p.id_belanja, jenis: p.jenis, nilai: hanyaBulat(g) ? g.nominal : p.nilai }))
      if (g.no_bupot) butir.forEach((x) => { if (!x.no_bupot && x.nilai === g.nominal && !['PPN', 'PPh 22'].includes(x.jenis)) x.no_bupot = g.no_bupot })
      const { id, ...sisa } = lama || {}
      const dari = asal?.dari || (g.butir.some((p) => p.tambah || ['mitra', 'luar'].includes(p.cara)) ? 'luar' : asalDariCara(g.butir[0]?.cara_pajak))
      await simpanSetoran(id || null, {
        bnu: g.pisah ? asal.bnu_jenis?.[g.butir[0].jenis] || asal.bnu || '' : '', no_terima_simakda: '', catatan: '', dari, ...sisa,
        bukti: null, tanggal: g.tanggal, masa: g.masa, ntpn, kode_billing: kode, dokumen, butir,
      })
      if (g.pisah) { const { id: idLama, ...isiLama } = asal; const baru = { ...isiLama, butir: butirLama.filter((x) => !g.butir.some((p) => [p.id, p.id_butir].includes(x.id_pajak))) }; await simpanSetoran(idLama, baru); terbaru.set(idLama, { id: idLama, ...baru }) }
      n++
    }
    notif.kabari(`${n} setoran pajak tersimpan dari berkas.`)
    await kas.segarkan()
    emit('tersimpan')
    emit('tutup')
  } catch (e) { notif.kabari(e.message, 'galat'); if (n) { await kas.segarkan(); susun() } } finally { sibuk.value = '' }
}
const CARA = { lengkapi: ['Sudah dicatat — NTPN dilengkapi', 'CircleCheck', 'text-sky-600'], mitra: ['Disetor sendiri, bukan SIPLah', 'HandCoins', 'text-violet-600'], setoran: ['Sudah tercatat — dilengkapi', 'CircleCheck', 'text-sky-600'], nilai: ['Nominal sama', 'CircleCheck', 'text-emerald-600'], gabungan: ['Gabungan, jumlahnya sama', 'Link2', 'text-emerald-600'], uraian: ['Uraian mirip', 'TriangleAlert', 'text-amber-600'] }
</script>

<template>
  <Laci judul="Baca e-billing & NTPN dari berkas" subjudul="PDF, tangkapan layar, atau foto — dibaca di perangkat ini" ikon="ScanSearch" lebar="max-w-3xl" @tutup="emit('tutup')">
    <div class="space-y-4 p-4 sm:p-5">
      <label :class="['flex cursor-pointer flex-col items-center gap-2 rounded-2xl border-2 border-dashed p-6 text-center transition', seret ? 'border-biru bg-biru/5' : 'border-slate-300 hover:bg-slate-50 dark:border-slate-600 dark:hover:bg-slate-800/40', sibuk && 'pointer-events-none opacity-60']"
             data-tur="pajak-baca-berkas" @dragover.prevent="seret = true" @dragleave="seret = false" @drop.prevent="jatuh">
        <input ref="masukan" type="file" accept="application/pdf,.pdf,image/*" multiple class="sr-only" :disabled="!!sibuk" @change="pilih" />
        <span class="grid h-12 w-12 place-items-center rounded-2xl ikon-chip-kuning"><Ikon nama="FileUp" :ukuran="23" /></span>
        <p class="font-bold">Pilih e-billing, bukti bayar, dan bukti potong</p>
        <p class="text-xs text-slate-500">Boleh banyak berkas, juga PDF gabungan e-billing + bukti setor</p>
      </label>
      <button v-if="arsipPajak.length && !sibuk" type="button" class="tombol-garis w-full justify-center" @click="baca(arsipPajak)"><Ikon nama="Archive" :ukuran="17" class="text-[#22A08D]" /> Baca {{ arsipPajak.length }} berkas pajak dari arsip transaksi</button>

      <!-- Berkas -->
      <ul v-if="berkas.length" class="grid gap-2 sm:grid-cols-2">
        <li v-for="d in berkas" :key="d.id" :class="['flex items-center gap-2.5 rounded-xl border p-2 text-xs', d.status === 'galat' ? 'border-rose-200 bg-rose-50/60 dark:border-rose-900 dark:bg-rose-950/20' : 'border-slate-200 dark:border-slate-700']">
          <img v-if="d.pratinjau" :src="d.pratinjau" alt="" class="h-11 w-9 shrink-0 rounded object-cover object-top" />
          <span v-else :class="['grid h-11 w-9 shrink-0 place-items-center rounded', d.status === 'galat' ? 'ikon-chip-bahaya' : 'ikon-chip']"><Ikon nama="FileText" :ukuran="17" /></span>
          <div class="min-w-0 flex-1">
            <p class="truncate font-semibold">{{ d.nama }}</p>
            <p v-if="d.status === 'baca'" class="flex items-center gap-1 text-biru"><Ikon nama="RefreshCw" :ukuran="12" class="animate-spin" /> {{ d.pesan }}</p>
            <p v-else-if="d.status === 'galat'" class="text-rose-600">{{ d.pesan }}</p>
            <p v-else class="font-semibold text-emerald-700 dark:text-emerald-300">{{ d.pesan || d.ringkas?.teks }}<span v-if="d.ringkas?.lewat" class="block font-normal text-amber-700 dark:text-amber-300">{{ d.ringkas.lewat }}</span></p>
          </div>
          <button type="button" class="grid h-7 w-7 shrink-0 place-items-center rounded text-slate-400 hover:text-rose-600" :disabled="!!sibuk" :aria-label="`Buang ${d.nama}`" @click="buang(d)"><Ikon nama="X" :ukuran="15" /></button>
        </li>
      </ul>
      <p v-if="isi.length > 1" class="flex flex-wrap gap-2 text-xs font-semibold">
        <span class="lencana bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300"><Ikon nama="BadgeCheck" :ukuran="13" /> {{ siap.length }} siap disimpan</span>
        <span v-if="isi.length > siap.length" class="lencana bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300"><Ikon nama="Hourglass" :ukuran="13" /> {{ isi.length - siap.length }} perlu dilihat</span>
      </p>

      <!-- Setoran hasil baca -->
      <section v-for="(g, i) in isi" :key="g.kunci" :class="['rounded-2xl border', kurang(g) ? 'border-amber-300 dark:border-amber-800' : 'border-emerald-300 dark:border-emerald-800']">
        <button type="button" class="flex w-full items-center gap-2.5 p-3 text-left" :aria-expanded="g.buka" @click="g.buka = !g.buka">
          <span :class="['grid h-9 w-9 shrink-0 place-items-center rounded-xl', kurang(g) ? 'ikon-chip-peringatan' : 'ikon-chip-sukses']"><Ikon :nama="kurang(g) ? 'Hourglass' : 'BadgeCheck'" :ukuran="18" /></span>
          <span class="min-w-0 flex-1">
            <span class="angka font-bold">{{ rupiah(g.nominal) }}</span><span v-if="g.butir[0]?.jenis || g.jenis_pajak" class="ml-1.5 text-xs font-semibold text-slate-500">{{ g.butir[0]?.jenis || (g.jenis_pajak === 'Deposit' ? 'Deposit pajak' : g.jenis_pajak) }}</span>
            <span class="block truncate text-xs text-slate-500">{{ g.uraian || g.butir[0]?.uraian || 'Tanpa uraian' }}</span>
            <span v-if="kurang(g)" class="block text-xs font-semibold text-amber-700 dark:text-amber-300">{{ kurang(g) }}</span>
            <span v-else-if="!g.buka" class="kode block truncate text-xs text-slate-600 dark:text-slate-300">{{ rapiNtpn(g.ntpn) }}</span>
          </span>
          <span class="hidden shrink-0 gap-1 sm:flex"><span v-for="k in ['ebilling', 'bukti_bayar', 'bupot', 'faktur'].filter((x) => g.dokumen[x])" :key="k" class="lencana bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300"><Ikon :nama="LABEL[k].ikon" :ukuran="12" /> {{ LABEL[k].label }}</span></span>
          <Ikon nama="ChevronDown" :ukuran="17" :class="['shrink-0 text-slate-400 transition', g.buka && 'rotate-180']" />
        </button>

        <div v-if="g.buka" class="space-y-3 px-3.5 pb-3.5">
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
            <p class="label flex items-center gap-1.5">Kewajiban pajak <span v-if="CARA[g.cara] && g.butir.length" :class="['flex items-center gap-1 text-[11px] font-semibold', CARA[g.cara][2]]"><Ikon :nama="CARA[g.cara][1]" :ukuran="12" /> {{ CARA[g.cara][0] }}</span></p>
            <div v-for="p in g.butir" :key="p.id" class="mb-1.5 flex items-center gap-2 rounded-xl bg-slate-50 p-2 text-sm dark:bg-slate-800/50">
              <span :class="['lencana shrink-0', WARNA_PAJAK[p.jenis]]">{{ p.jenis }}</span>
              <span class="min-w-0 flex-1"><span class="block truncate">{{ p.uraian }}</span><span class="block truncate text-[11px] text-slate-500"><b v-if="p.tambah" class="text-violet-600">Pajak baru · </b>{{ tanggalPendek(p.tgl_pungut) }}<template v-if="p.pihak"> · {{ p.pihak }}</template></span></span>
              <b class="angka shrink-0">{{ rupiah(p.nilai) }}</b>
              <button v-if="bisaUbah(g)" type="button" class="grid h-7 w-7 place-items-center rounded text-slate-400 hover:text-rose-600" :aria-label="`Lepas ${p.uraian}`" @click="lepasButir(g, p)"><Ikon nama="X" :ukuran="14" /></button>
            </div>
            <div v-if="!g.butir.length && g.usulTransaksi?.length" class="mb-2 space-y-1.5">
              <button v-for="u in g.usulTransaksi" :key="u.id" type="button" class="flex w-full items-center gap-2 rounded-xl border border-dashed border-violet-300 p-2 text-left text-sm hover:bg-violet-50 dark:border-violet-800 dark:hover:bg-violet-950/30" @click="tambahPajak(g, u)">
                <Ikon nama="CirclePlus" :ukuran="17" class="shrink-0 text-violet-600" />
                <span class="min-w-0 flex-1"><span class="block truncate">{{ u.uraian }}</span><span class="block text-[11px] text-slate-500">Tambah {{ u.jenis }} {{ String(u.tarif).replace('.', ',') }}% · {{ tanggalPendek(u.tanggal) }} · {{ rupiah(u.total) }}</span></span>
              </button>
            </div>
            <select v-if="bisaUbah(g) && g.cara !== 'lengkapi'" class="masukan py-2 text-sm" :aria-label="g.butir.length ? 'Tambah kewajiban' : 'Pilih kewajiban'" @change="tambahButir(g, $event.target.value); $event.target.value = ''">
              <option value="">{{ g.butir.length ? '+ Tambah kewajiban' : 'Pilih kewajiban pajak…' }}</option>
              <optgroup v-for="o in pilihan(g)" :key="o.label" :label="o.label"><option v-for="p in o.isi" :key="p.id" :value="p.id">{{ p.jenis }} {{ rupiah(p.nilai) }} — {{ p.uraian }}</option></optgroup>
            </select>
            <p v-if="hanyaBulat(g)" class="mt-1.5 flex items-start gap-1.5 text-xs text-slate-500"><Ikon nama="Info" :ukuran="14" class="mt-px shrink-0" /> Dibayar {{ rupiah(g.nominal) }}, beda Rp1 karena pembulatan PPN.</p>
            <p v-else-if="g.butir.length && g.nominal && jml(g) !== g.nominal" class="mt-1.5 flex items-start gap-1.5 text-xs font-semibold text-amber-700 dark:text-amber-300"><Ikon nama="Scale" :ukuran="14" class="mt-px shrink-0" /> Dibayar {{ rupiah(g.nominal) }}, pajak di SIBOS {{ rupiah(jml(g)) }}.
              <button v-if="!g.bedaOke" type="button" class="ml-auto shrink-0 rounded-lg bg-amber-100 px-2 py-1 hover:bg-amber-200 dark:bg-amber-900/40" @click="g.bedaOke = true">Tetap pakai</button></p>
            <p v-for="c in g.catatan" :key="c" class="mt-1 flex items-start gap-1.5 text-xs text-amber-700 dark:text-amber-300"><Ikon nama="Info" :ukuran="14" class="mt-px shrink-0" /> {{ c }}</p>
          </div>
          <button type="button" class="flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-rose-600" @click="lewatkan(g)"><Ikon nama="X" :ukuran="14" /> Lewati setoran ini</button>
        </div>
      </section>
    </div>
    <template #kaki>
      <button class="tombol-utama" :disabled="!!sibuk || !siap.length" @click="simpan"><Ikon :nama="sibuk ? 'RefreshCw' : 'Save'" :ukuran="17" :class="sibuk && 'animate-spin'" /> {{ sibuk === 'baca' ? 'Membaca…' : sibuk === 'simpan' ? `Menyimpan ${ke}…` : `Simpan ${siap.length || ''} setoran` }}</button>
      <button class="tombol-garis" @click="emit('tutup')">Batal</button>
    </template>
  </Laci>
</template>
